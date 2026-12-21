import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { IsIn, IsObject, IsUUID } from "class-validator";
import { createHash, randomUUID } from "crypto";
import { DataSource, EntityManager } from "typeorm";
import { JwtAuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../auth/user.entity";
import { Salon } from "../salon/salon.entity";
import { importSheet, spreadsheet } from "./import";

class Entry {
  @IsUUID() id!: string;
  @IsIn([
    "settings",
    "customers",
    "services",
    "stock",
    "supplier",
    "use",
    "expense",
    "sale",
    "receipt",
    "void",
    "credit",
  ])
  kind!: string;
  @IsObject() data!: Record<string, any>;
}
type Owner = { user: { salonId: string; id: string } };
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new BadRequestException(message);
}
function str(v: unknown, key: string, optional = false) {
  const t = typeof v === "string" ? v.trim() : "";
  check((optional || t) && t.length <= 200, "Check " + key);
  return t;
}
function units(v: unknown, min = 0) {
  const raw = String(v);
  check(
    /^\d{1,6}$/.test(raw) && Number(v) >= min,
    "Use a valid whole quantity",
  );
  return Number(v);
}
function money(v: unknown) {
  check(
    /^\d{1,7}(\.\d{1,2})?$/.test(String(v)),
    "Use non-negative amounts with up to two decimal places",
  );
  return Math.round(Number(v) * 100);
}
function split(d: any) {
  const cash = money(d.cash || 0),
    upi = money(d.upi || 0),
    card = money(d.card || 0);
  return { cash, upi, card, paid: cash + upi + card };
}
async function take(
  m: EntityManager,
  salon: string,
  name: string,
  qty: number,
) {
  const [item] = await m.query(
    "WITH x AS (UPDATE shop_stock SET units=units-$3 WHERE salon=$1 AND name=$2 AND units>=$3 RETURNING *) SELECT * FROM x",
    [salon, name, qty],
  );
  check(item, "Insufficient stock for " + name);
  return item;
}
const today = "(now() AT TIME ZONE 'Asia/Kolkata')::date";
const balance = `coalesce((SELECT sum((r.details->>'paid')::bigint) FROM shop_journal r WHERE r.ref=j.id AND kind='receipt'),0)::text AS extra,EXISTS(SELECT 1 FROM shop_journal v WHERE v.ref=j.id AND v.kind='void') AS voided,EXISTS(SELECT 1 FROM shop_journal c WHERE c.ref=j.id AND c.kind='credit') AS credited`;
@Controller("register")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class RegisterController {
  constructor(private db: DataSource) {}
  @Get()
  async overview(
    @Req() { user }: Owner,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ) {
    const id = user.salonId;
    if (!id) throw new ForbiddenException();
    const [s] = await this.db.query(
      `SELECT name,location,branches,stylists,"serviceDetails" AS services,${today}::text AS today FROM salons WHERE id=$1`,
      [id],
    );
    if (!s) throw new ForbiddenException();
    from = from || s.today;
    to = to || s.today;
    check(
      [from, to].every(
        (v) =>
          typeof v === "string" &&
          /^\d{4}-\d\d-\d\d$/.test(v) &&
          Number.isFinite(Date.parse(v)) &&
          new Date(v).toISOString().startsWith(v),
      ) &&
        from! <= to! &&
        Date.parse(to!) - Date.parse(from!) <= 366 * 86400000,
      "Choose up to one year of dates",
    );
    const period = [id, from, to];
    const [
      settings,
      stock,
      contacts,
      entries,
      open,
      appointments,
      team,
      suppliers,
    ] = await Promise.all([
      this.db.query("SELECT settings FROM shop_settings WHERE salon=$1", [id]),
      this.db.query("SELECT * FROM shop_stock WHERE salon=$1 ORDER BY name", [
        id,
      ]),
      this.db.query(
        "SELECT * FROM shop_contacts WHERE salon=$1 ORDER BY name",
        [id],
      ),
      this.db.query(
        `SELECT j.id,j.number,j.day::text,j.kind,j.details,j.ref,${balance} FROM shop_journal j WHERE salon=$1 AND day BETWEEN $2 AND $3 ORDER BY recorded DESC`,
        period,
      ),
      this.db.query(
        `SELECT * FROM (SELECT j.id,j.number,j.day::text,j.details,${balance} FROM shop_journal j WHERE salon=$1 AND kind='sale') t WHERE NOT voided AND NOT credited AND (details->>'total')::bigint>(details->>'paid')::bigint+extra::bigint ORDER BY day`,
        [id],
      ),
      this.db.query(
        `SELECT coalesce(sum(total),0)*100 AS received,coalesce(sum(tax),0)*100 AS tax FROM payments WHERE "salonId"=$1 AND status='Paid' AND ("paidAt" AT TIME ZONE 'Asia/Kolkata')::date BETWEEN $2 AND $3`,
        period,
      ),
      this.db.query(
        "SELECT COUNT(*)::int n FROM halo_team WHERE salon=$1 AND enabled",
        [id],
      ),
      this.db.query(
        "SELECT name,contact,notes FROM shop_suppliers WHERE salon=$1 ORDER BY name",
        [id],
      ),
    ]);
    return {
      suppliers,
      ...s,
      from,
      to,
      nextId: randomUUID(),
      settings: settings[0]?.settings || {},
      stock,
      contacts,
      entries,
      open,
      appointments: appointments[0],
      team: team[0].n,
    };
  }
  @Post()
  async write(@Req() { user }: Owner, @Body() e: Entry) {
    if (!user.salonId) throw new ForbiddenException();
    const { id, kind, data: d } = e;
    const digest = createHash("sha256")
      .update(JSON.stringify([kind, d]))
      .digest("hex");
    const rows =
      kind === "customers" || kind === "services"
        ? await spreadsheet(d.file, kind)
        : undefined;
    return this.db.transaction(async (m) => {
      const s = await m.findOne(Salon, {
        where: { id: user.salonId },
        lock: { mode: "pessimistic_write" },
      });
      if (!s?.active) throw new ForbiddenException();
      const [prior] = await m.query(
        "SELECT fingerprint,salon FROM shop_journal WHERE id=$1",
        [id],
      );
      if (prior) {
        if (prior.salon !== s.id || prior.fingerprint !== digest)
          throw new ConflictException("Refresh before starting another entry");
        return { id };
      }
      let details: any,
        ref: string | null = null,
        number: string | null = null;
      if (rows) details = await importSheet(m, s, kind, rows);
      if (kind === "settings") {
        const gstin = str(d.gstin, "GSTIN", true).toUpperCase();
        const rate = money(d.rate || 0);
        check(
          !gstin || /^[0-9]{2}[A-Z0-9]{13}$/.test(gstin),
          "Check the supplier GSTIN",
        );
        check(
          rate <= 10000 && (!rate || gstin),
          "Tax needs a supplier GSTIN and a valid percentage",
        );
        const settings = {
          legal: str(d.legal, "business name"),
          address: str(d.address, "billing address"),
          gstin,
          rate,
          serviceCode: str(d.serviceCode, "SAC", !rate),
          productCode: str(d.productCode, "HSN", !rate),
        };
        if (rate)
          check(
            /^\d{4,8}$/.test(settings.serviceCode) &&
              /^\d{4,8}$/.test(settings.productCode),
            "Use numeric HSN and SAC codes",
          );
        await m.query(
          "INSERT INTO shop_settings VALUES($1,$2) ON CONFLICT(salon) DO UPDATE SET settings=excluded.settings",
          [s.id, settings],
        );
        details = settings;
      }
      if (kind === "supplier") {
        const name = str(d.name, "supplier name");
        if (d.remove === true) {
          await m.query(
            "DELETE FROM shop_suppliers WHERE salon=$1 AND name=$2",
            [s.id, name],
          );
        } else {
          const contact = str(d.contact, "contact", true),
            notes = str(d.notes, "supplier notes", true);
          await m.query(
            "INSERT INTO shop_suppliers(salon,name,contact,notes) VALUES($1,$2,$3,$4) ON CONFLICT(salon,name) DO UPDATE SET contact=excluded.contact,notes=excluded.notes",
            [s.id, name, contact, notes],
          );
        }
        details = { name, removed: d.remove === true };
      }
      if (kind === "stock") {
        const name = str(d.name, "product"),
          supplier = str(d.supplier, "supplier"),
          qty = units(d.qty, 1),
          price = money(d.price),
          cost = money(d.cost),
          threshold = units(d.threshold || 0);
        await m.query(
          "INSERT INTO shop_suppliers(salon,name) VALUES($1,$2) ON CONFLICT DO NOTHING",
          [s.id, supplier],
        );
        await m.query(
          `INSERT INTO shop_stock(salon,name,units,price,cost,threshold,supplier) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(salon,name) DO UPDATE SET
 cost=round((shop_stock.cost::numeric*shop_stock.units+$5::numeric*$3)/(shop_stock.units+$3)),units=shop_stock.units+$3,price=$4,threshold=$6,supplier=$7`,
          [s.id, name, qty, price, cost, threshold, supplier],
        );
        details = { name, supplier, qty, price, cost, threshold };
      }
      if (kind === "use") {
        const name = str(d.name, "product"),
          qty = units(d.qty, 1);
        const item = await take(m, s.id, name, qty);
        details = {
          name,
          qty,
          cost: qty * item.cost,
          note: str(d.note, "reason"),
        };
      }
      if (kind === "expense") {
        const cost = money(d.cost);
        check(cost > 0, "Enter an expense amount");
        details = {
          cost,
          note: str(d.note, "expense category"),
          method: str(d.method, "payment method"),
        };
        check(
          ["cash", "upi", "card"].includes(details.method),
          "Choose an expense payment method",
        );
      }
      if (kind === "sale") {
        const [config] = await m.query(
          "SELECT settings FROM shop_settings WHERE salon=$1",
          [s.id],
        );
        check(config, "Save your invoice settings first");
        const settings = config.settings;
        check(
          Array.isArray(d.lines) && d.lines.length > 0 && d.lines.length <= 50,
          "Add 1–50 items",
        );
        let subtotal = 0,
          cost = 0;
        const lines = [];
        for (const l of d.lines) {
          const name = str(l?.name, "item"),
            qty = units(l.qty, 1);
          let price = 0,
            code = "";
          if (l.type === "product") {
            const stock = await take(m, s.id, name, qty);
            price = stock.price;
            cost += stock.cost * qty;
            code = settings.productCode;
          } else {
            check(l.type === "service", "Choose service or product");
            const detail = s.serviceDetails.find(
              (v) => v.name === name && v.active !== false,
            );
            check(detail, "Refresh to select an available service");
            price = money(Number(detail.discountPrice ?? detail.price));
            code = settings.serviceCode;
          }
          check(price === l.price, "Price changed. Refresh and retry.");
          subtotal += qty * price;
          lines.push({ name, qty, price, type: l.type, code });
        }
        check(
          subtotal > 0 && subtotal <= 1000000000,
          "Use an invoice subtotal up to ₹1 crore",
        );
        const tax = Math.round((subtotal * settings.rate) / 10000),
          total = subtotal + tax;
        const payments = split(d);
        check(payments.paid <= total, "Payment exceeds total");
        const buyer =
          str(d.buyer, "buyer", payments.paid === total) || "Walk-in";
        const gstin = str(d.gstin, "buyer GSTIN", true).toUpperCase();
        check(
          !gstin || /^\d{2}[A-Z0-9]{13}$/.test(gstin),
          "Check the buyer GSTIN",
        );
        const place = str(d.place, "place of supply", !settings.rate);
        const address = str(d.address, "buyer address", !gstin);
        check(
          settings.rate === d.rate,
          "Billing settings changed. Refresh and retry.",
        );
        const [seq] = await m.query(
          `WITH fy AS (SELECT extract(year FROM ${today}-interval '3 months')::int AS y)
 SELECT y,(SELECT count(*)+1 FROM shop_journal WHERE salon=$1 AND kind='sale' AND day>=make_date(y,4,1)) AS n FROM fy`,
          [s.id],
        );
        number = "H" + seq.y + "-" + String(seq.n).padStart(6, "0");
        details = {
          buyer,
          gstin,
          address,
          place,
          interstate: d.interstate === true,
          settings,
          lines,
          subtotal,
          tax,
          total,
          cost,
          ...payments,
        };
      }
      if (kind === "receipt" || kind === "void" || kind === "credit") {
        ref = str(d.ref, "invoice");
        const [sale] = await m.query(
          `SELECT j.details,j.number,${balance} FROM shop_journal j WHERE j.salon=$1 AND j.id::text=$2 AND j.kind='sale'`,
          [s.id, ref],
        );
        check(sale && !sale.voided && !sale.credited, "Select an open sale");
        if (kind === "receipt") {
          const payments = split(d);
          check(
            payments.paid > 0 &&
              payments.paid <=
                sale.details.total - sale.details.paid - Number(sale.extra),
            "Check the outstanding balance",
          );
          details = { ...payments, invoice: sale.number };
        } else {
          if (kind === "credit") {
            const amount = sale.details.paid + Number(sale.extra);
            check(
              amount > 0 && d.refunded === amount,
              "Confirm the entire amount returned",
            );
            const [rest] = await m.query(
              `SELECT coalesce(sum((details->>'cash')::int),0) AS cash,coalesce(sum((details->>'upi')::int),0) AS upi,coalesce(sum((details->>'card')::int),0) AS card FROM shop_journal WHERE salon=$1 AND kind='receipt' AND ref=$2`,
              [s.id, ref],
            );
            number = "CN-" + id.slice(0, 12);
            details = {
              invoice: sale.number,
              note: str(d.note, "reason"),
              refunded: amount,
              subtotal: -sale.details.subtotal,
              tax: -sale.details.tax,
              cost: -sale.details.cost,
              cash: -sale.details.cash - Number(rest.cash),
              upi: -sale.details.upi - Number(rest.upi),
              card: -sale.details.card - Number(rest.card),
            };
          } else
            check(
              !sale.details.paid && !Number(sale.extra),
              "Only unpaid invoices can be voided",
            );
          for (const l of sale.details.lines)
            if (l.type === "product")
              await m.query(
                "UPDATE shop_stock SET units=units+$3 WHERE salon=$1 AND name=$2",
                [s.id, l.name, l.qty],
              );
          if (kind === "void")
            details = { invoice: sale.number, note: str(d.note, "reason") };
        }
      }
      await m.query(
        `INSERT INTO shop_journal(id,salon,actor,kind,day,ref,number,details,fingerprint) VALUES($1,$2,$3,$4,${today},$5,$6,$7,$8)`,
        [id, s.id, user.id, kind, ref, number, details, digest],
      );
      return { id, number, details };
    });
  }
}
