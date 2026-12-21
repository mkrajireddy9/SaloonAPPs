// Shared view model. All amounts received from the register are in paise.
type Line = {
  name: string;
  price: number;
  qty: number;
  type: "service" | "product";
  code?: string;
};
type Stock = {
  name: string;
  units: number;
  supplier: string;
  threshold: number;
  price: number;
  cost: number;
};
type Contact = { name: string; phone: string; email: string };
type Settings = {
  legal: string;
  address: string;
  rate: number;
  gstin: string;
  serviceCode: string;
  productCode: string;
};
type Entry = {
  id: string;
  day: string;
  number: string;
  kind: string;
  extra: string;
  voided: boolean;
  credited?: boolean;
  details: Record<string, any>;
};
export type RegisterData = {
  name: string;
  location: string;
  nextId: string;
  today: string;
  from: string;
  to: string;
  team: number;
  branches: { active?: boolean }[];
  stylists: string[];
  services: {
    name: string;
    active?: boolean;
    price: number;
    discountPrice?: number;
  }[];
  suppliers?: { name: string; contact: string; notes: string }[];
  stock: Stock[];
  contacts: Contact[];
  settings: Partial<Settings>;
  entries: Entry[];
  open: Entry[];
  appointments: { received: string; tax: string };
};
export type Section =
  | "Start"
  | "New bill"
  | "Invoices"
  | "Suppliers"
  | "Stock"
  | "Expenses"
  | "Report"
  | "Import";
export const sections: Section[] = [
  "Start",
  "New bill",
  "Invoices",
  "Stock",
  "Suppliers",
  "Expenses",
  "Report",
  "Import",
];
export type Block = {
  title: string;
  text?: string;
  metrics?: [string, string][];
  fields?: [string, string, boolean?][];
  actions?: [string, () => void, boolean?][];
};
type IO = {
  request: (path: string, options?: RequestInit) => Promise<any>;
  file: () => Promise<string>;
  setup: (target: "salon" | "prices" | "team-access") => void;
  print: (html: string) => Promise<void>;
};
const rupees = (n: number) => "₹" + (n / 100).toFixed(2);
const escape = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const page = (title: string, body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${escape(title)}</title><style>body{font:16px sans-serif;color:#183833;margin:30px}table{width:100%;border-collapse:collapse}td,th{padding:9px 2px;text-align:left;border-bottom:1px solid #bbb}h1{font-size:24px}p{line-height:1.55;overflow-wrap:anywhere}</style></head><body><h1>${escape(title)}</h1>${body}</body></html>`;
function invoice(e: Entry) {
  const d = e.details,
    s = d.settings as Settings;
  const tax = d.interstate
    ? "IGST " + rupees(d.tax)
    : "CGST " +
      rupees(Math.floor(d.tax / 2)) +
      " · SGST " +
      rupees(Math.ceil(d.tax / 2));
  return page(
    (e.voided ? "VOID · " : "") +
      (s.gstin ? "Tax invoice " : "Invoice ") +
      e.number,
    `<h2>${escape(s.legal)}</h2><p>${escape(s.address)}<br>${s.gstin ? "GSTIN " + escape(s.gstin) : ""}</p>
 <p>Issued ${escape(e.day)} · Buyer ${escape(d.buyer)}<br>${escape(d.address)} ${escape(d.gstin)}<br>Place of supply ${escape(d.place)}</p>
 <table><tr><th>Item</th><th>HSN/SAC</th><th>Units</th><th>Rate</th><th>Value</th></tr>
 ${(d.lines as Line[]).map((l) => `<tr><td>${escape(l.name)}</td><td>${escape(l.code)}</td><td>${l.qty}</td><td>${rupees(l.price)}</td><td>${rupees(l.qty * l.price)}</td></tr>`).join("")}</table>
 <p>Subtotal ${rupees(d.subtotal)}<br>GST ${s.rate / 100}% · ${tax}</p><h2>Total ${rupees(d.total)}</h2>
 <p>Received ${rupees(d.paid + Number(e.extra))} · Remaining ${rupees(e.voided ? 0 : d.total - d.paid - Number(e.extra))}</p><p>Authorised signature ___________________</p>`,
  );
}
function totals(data: RegisterData): [string, string][] {
  let net = 0,
    tax = 0,
    cost = 0,
    expenses = 0,
    purchases = 0;
  const methods = { cash: 0, upi: 0, card: 0 };
  let cashSpent = 0;
  for (const { kind, details: d, voided } of data.entries) {
    if (voided) continue;
    if (kind === "sale" || kind === "credit") {
      net += d.subtotal;
      tax += d.tax;
      cost += d.cost;
    }
    if (kind === "expense") {
      expenses += d.cost;
      if (d.method === "cash") cashSpent += d.cost;
    }
    if (kind === "use") cost += d.cost;
    if (kind === "stock") purchases += d.cost * d.qty;
    if (kind === "sale" || kind === "receipt" || kind === "credit") {
      methods.cash += d.cash;
      methods.card += d.card;
      methods.upi += d.upi;
    }
  }
  const appointmentNet =
    Number(data.appointments.received) - Number(data.appointments.tax);
  return [
    ["Register sales before GST", rupees(net)],
    ["Register GST", rupees(tax)],
    ["Paid appointments before tax", rupees(appointmentNet)],
    ["Stock purchased", rupees(purchases)],
    ["Stock sold or used at cost", rupees(cost)],
    ["Expenses", rupees(expenses)],
    [
      "Estimated operating profit",
      rupees(net + appointmentNet - cost - expenses),
    ],
    ["Register cash", rupees(methods.cash)],
    ["UPI", rupees(methods.upi)],
    ["Card", rupees(methods.card)],
    ["Cash less cash expenses", rupees(methods.cash - cashSpent)],
    [
      "All outstanding",
      rupees(
        data.open.reduce(
          (n, e) => n + e.details.total - e.details.paid - Number(e.extra),
          0,
        ),
      ),
    ],
  ];
}
export class Register {
  data?: RegisterData;
  section: Section = "Start";
  form: Record<string, string> = {};
  lines: Line[] = [];
  message = "";
  busy = false;
  pending?: { title: string; kind: string; data: object };
  constructor(
    private io: IO,
    private update: () => void,
  ) {}
  async task(work: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.message = "";
    this.update();
    try {
      await work();
    } catch (e) {
      this.message = e instanceof Error ? e.message : "Please retry.";
    } finally {
      this.busy = false;
      this.update();
    }
  }
  set = (key: string, value: string) => {
    if (key === "ref" && this.form.ref !== value) this.clearPayment();
    this.form[key] = value;
    this.update();
  };
  async load(from = "", to = "") {
    const data: RegisterData = await this.io.request(
      "/register?from=" +
        encodeURIComponent(from) +
        "&to=" +
        encodeURIComponent(to),
    );
    this.data = data;
    this.form = {
      legal: data.settings.legal || data.name,
      address: data.settings.address || data.location,
      gstin: data.settings.gstin || "",
      rate: String((data.settings.rate || 0) / 100),
      serviceCode: data.settings.serviceCode || "",
      productCode: data.settings.productCode || "",
      from: data.from,
      to: data.to,
      method: "cash",
    };
    this.lines = [];
  }
  refresh = () => this.task(() => this.load());
  private clearPayment() {
    for (const key of ["cash", "upi", "card"]) delete this.form[key];
  }
  go = (section: Section) => {
    if (!this.busy && !this.pending) {
      if (section !== this.section) this.clearPayment();
      this.section = section;
      this.message = "";
      this.update();
    }
  };
  ask(kind: string, title: string, data: object) {
    this.pending = { kind, title, data };
    this.message = "";
    this.update();
  }
  cancel = () => {
    this.pending = undefined;
    this.message = "";
    this.update();
  };
  commit = () =>
    this.task(async () => {
      if (!this.data || !this.pending) return;
      const { kind, data } = this.pending;
      const result = await this.io.request("/register", {
        method: "POST",
        body: JSON.stringify({ kind, data, id: this.data.nextId }),
      });
      this.pending = undefined;
      this.data = undefined;
      this.section = kind === "sale" ? "Invoices" : this.section;
      try {
        await this.load();
      } catch {
        throw new Error("Saved. Refresh before continuing.");
      }
      this.message = result.number
        ? "Saved " + result.number
        : result.details?.added != null
          ? "Imported " +
            result.details.added +
            " · skipped " +
            result.details.skipped
          : "Saved.";
    });
  blocks(): Block[] {
    const data = this.data;
    if (!data) return [];
    const f = this.form;
    const action = (
      label: string,
      key: string,
      value: string,
    ): [string, () => void, boolean] => [
      label,
      () => this.set(key, value),
      f[key] === value,
    ];
    const pay: Block["fields"] = [
      ["cash", "Cash ₹", true],
      ["upi", "UPI ₹", true],
      ["card", "Card ₹", true],
    ];
    const payments = { cash: f.cash, upi: f.upi, card: f.card };
    const period: Block = {
      title: "Reporting dates",
      fields: [
        ["from", "From YYYY-MM-DD"],
        ["to", "To YYYY-MM-DD"],
      ],
      actions: [
        ["Apply dates", () => this.task(() => this.load(f.from, f.to))],
      ],
    };
    const blocks: Block[] = [];
    if (this.section === "Start") {
      const steps: [string, boolean][] = [
        ["Invoice settings", !!data.settings.legal],
        ["Published services", data.services.some((v) => v.active !== false)],
        ["Active branch", data.branches.some((v) => v.active !== false)],
        ["Stylists", !!data.stylists.length],
        ["Team access", data.team > 0],
      ];
      const next = steps.findIndex(([, done]) => !done);
      const stepsActions = [
        () => this.set("legal", f.legal),
        () => this.io.setup("prices"),
        () => this.io.setup("salon"),
        () => this.io.setup("salon"),
        () => this.io.setup("team-access"),
      ];
      blocks.push(
        {
          title:
            next < 0
              ? "Setup complete"
              : "Setup · " +
                steps.filter(([, done]) => done).length +
                " of 5 complete",
          text:
            next < 0
              ? "Create a walk-in bill or invite your first customer."
              : next === 0
                ? "Start with the invoice details below. Save to continue."
                : "Next · " + steps[next][0],
          actions: next > 0 ? [["Continue setup", stepsActions[next]]] : [],
        },
        {
          title: data.name,
          text: "Save billing details here. Add services in Import or Prices. Configure branches and stylists in Salon setup, then enable staff in Team access.",
          metrics: steps.map(([label, done]) => [
            label,
            done ? "Ready" : "To do",
          ]),
          actions: [
            ["Import services", () => this.go("Import")],
            ["Edit prices", () => this.io.setup("prices")],
            ["Branches & stylists", () => this.io.setup("salon")],
            ["Enable staff", () => this.io.setup("team-access")],
          ],
        },
        {
          title: "Invoice settings",
          text: "For walk-in sales. Prices exclude GST. This register supports a single tax rate and one classification per item type. Leave tax at zero when inapplicable.",
          fields: [
            ["legal", "Business name"],
            ["address", "Billing address"],
            ["gstin", "Supplier GSTIN"],
            ["rate", "GST %", true],
            ["serviceCode", "Service SAC"],
            ["productCode", "Product HSN"],
          ],
          actions: [
            [
              "Save settings",
              () =>
                this.ask("settings", "Save invoice settings?", {
                  legal: f.legal,
                  address: f.address,
                  gstin: f.gstin,
                  rate: f.rate,
                  serviceCode: f.serviceCode,
                  productCode: f.productCode,
                }),
            ],
          ],
        },
      );
    }
    if (this.section === "New bill") {
      if (!data.settings.legal)
        return [
          {
            title: "Set up billing first",
            actions: [["Invoice settings", () => this.go("Start")]],
          },
        ];
      const rate = data.settings.rate || 0;
      const subtotal = this.lines.reduce((sum, l) => sum + l.qty * l.price, 0),
        tax = Math.round((subtotal * rate) / 10000);
      const total = subtotal + tax;
      const paid = pay.reduce(
        (n, [k]) => n + Math.round(Number(f[k] || 0) * 100),
        0,
      );
      const add = (l: Line) => {
        const prior = this.lines.find(
          (i) => i.type === l.type && i.name === l.name,
        );
        if (prior) prior.qty++;
        else this.lines.push(l);
        this.update();
      };
      const catalog: Line[] = [
        ...data.services
          .filter((i) => i.active !== false)
          .map((i) => ({
            name: i.name,
            price: Math.round((i.discountPrice ?? i.price) * 100),
            qty: 1,
            type: "service" as const,
          })),
        ...data.stock
          .filter((i) => i.units > 0)
          .map((i) => ({
            name: i.name,
            price: i.price,
            qty: 1,
            type: "product" as const,
          })),
      ];
      blocks.push({
        title: "Walk-in sale",
        text: "Use appointment invoices for visits already booked. Tap an item again to increase quantity.",
        fields: [["query", "Find item"]],
        actions: catalog
          .filter((l) =>
            l.name.toLowerCase().includes((f.query || "").toLowerCase()),
          )
          .map((l) => [
            l.name + " · " + l.type + " · " + rupees(l.price),
            () => add(l),
          ]),
      });
      if (this.lines.length)
        blocks.push(
          {
            title: "Basket",
            actions: this.lines.map((l) => [
              "−  " + l.qty + " × " + l.name + " · " + rupees(l.qty * l.price),
              () => {
                this.lines = this.lines.filter((i) => i !== l || --l.qty > 0);
                this.update();
              },
            ]),
          },
          {
            title: "Buyer and supply",
            fields: [
              ["buyer", "Customer name"],
              ["buyerAddress", "Customer address"],
              ["buyerGST", "Customer GSTIN"],
              ["place", "Place of supply"],
            ],
            actions: [
              action("Local", "supply", "local"),
              action("Interstate", "supply", "inter"),
            ],
          },
          {
            title: "Collect payment",
            metrics: [
              ["Subtotal", rupees(subtotal)],
              ["GST", rupees(tax)],
              ["Total", rupees(total)],
              ["Balance", rupees(total - paid)],
            ],
            fields: pay,
            actions: [
              [
                "Review invoice",
                () =>
                  this.ask(
                    "sale",
                    "Issue " +
                      rupees(total) +
                      " invoice with " +
                      rupees(paid) +
                      " received?",
                    {
                      ...payments,
                      lines: this.lines,
                      rate,
                      place: f.place,
                      buyer: f.buyer,
                      address: f.buyerAddress,
                      gstin: f.buyerGST,
                      interstate: f.supply === "inter",
                    },
                  ),
              ],
            ],
          },
        );
    }
    if (this.section === "Invoices") {
      blocks.push(period, {
        title: "Unpaid balances · all dates",
        actions: data.open.map((e) =>
          action(
            e.number +
              " · " +
              e.details.buyer +
              " · " +
              rupees(e.details.total - e.details.paid - Number(e.extra)),
            "ref",
            e.id,
          ),
        ),
      });
      const selected = data.open.find((e) => e.id === f.ref);
      if (selected)
        blocks.push({
          title: "Collect on " + selected.number,
          fields: pay,
          actions: [
            [
              "Record payment",
              () =>
                this.ask(
                  "receipt",
                  "Confirm payment received on " + selected.number + "?",
                  { ref: f.ref, ...payments },
                ),
            ],
          ],
        });
      if (selected && !selected.details.paid && !Number(selected.extra))
        blocks.push({
          title: "Correct unpaid bill",
          fields: [["reason", "Void reason"]],
          actions: [
            [
              "Void invoice",
              () =>
                this.ask(
                  "void",
                  "Void " + selected.number + " and restore stock?",
                  { ref: f.ref, note: f.reason },
                ),
            ],
          ],
        });
      for (const e of data.entries.filter((e) => e.kind === "credit"))
        blocks.push({
          title: "Credit note " + e.number,
          text:
            e.details.invoice +
            " · " +
            rupees(e.details.refunded) +
            " returned",
          actions: [
            [
              "Print / save PDF",
              () =>
                this.task(() =>
                  this.io.print(
                    page(
                      "Credit note " + e.number,
                      "<p>" +
                        escape(data.name) +
                        " · " +
                        e.day +
                        "</p><p>Invoice " +
                        escape(e.details.invoice) +
                        " · " +
                        escape(e.details.note) +
                        "</p><p>Sales reversal " +
                        rupees(e.details.subtotal) +
                        " · GST " +
                        rupees(e.details.tax) +
                        " · Refunded " +
                        rupees(e.details.refunded) +
                        "</p>",
                    ),
                  ),
                ),
            ],
          ],
        });
      const credit = data.entries.find((e) => e.id === f.credit && !e.credited);
      if (credit)
        blocks.push({
          title: "Reverse invoice " + credit.number,
          fields: [["reason", "Reason for credit"]],
          actions: [
            [
              "Record full refund",
              () =>
                this.ask(
                  "credit",
                  "Confirm " +
                    rupees(credit.details.paid + Number(credit.extra)) +
                    " already returned by original methods and all products returned to stock?",
                  {
                    ref: credit.id,
                    note: f.reason,
                    refunded: credit.details.paid + Number(credit.extra),
                  },
                ),
            ],
          ],
        });
      for (const e of data.entries.filter((e) => e.kind === "sale"))
        blocks.push({
          title:
            e.number +
            " · " +
            (e.voided
              ? "Void"
              : e.credited
                ? "Credited"
                : rupees(e.details.total)),
          text: e.day + " · " + e.details.buyer,
          actions: [
            [
              "Print / save PDF",
              () => this.task(() => this.io.print(invoice(e))),
            ],
            ...(!e.credited && !e.voided && e.details.paid + Number(e.extra) > 0
              ? [action("Issue credit note", "credit", e.id)]
              : []),
          ],
        });
    }
    if (this.section === "Suppliers") {
      blocks.push(
        {
          title: "Supplier directory",
          text: "Use the existing supplier name to update contact details. Purchase history stays on file.",
          fields: [
            ["vendor", "Supplier name"],
            ["contact", "Phone or email"],
            ["vendorNotes", "Notes"],
          ],
          actions: [
            [
              "Save supplier",
              () =>
                this.ask("supplier", "Save supplier details?", {
                  name: f.vendor,
                  contact: f.contact,
                  notes: f.vendorNotes,
                }),
            ],
          ],
        },
        period,
      );
      for (const supplier of data.suppliers || []) {
        const purchases = data.entries.filter(
          (e) => e.kind === "stock" && e.details.supplier === supplier.name,
        );
        const value = purchases.reduce(
          (n, e) => n + e.details.qty * e.details.cost,
          0,
        );
        blocks.push({
          title: supplier.name,
          text: [
            supplier.contact,
            supplier.notes,
            purchases.length + " deliveries · " + rupees(value) + " in period",
          ]
            .filter(Boolean)
            .join(" · "),
          actions: [
            [
              "Edit",
              () => {
                Object.assign(f, {
                  vendor: supplier.name,
                  contact: supplier.contact,
                  vendorNotes: supplier.notes,
                });
                this.update();
              },
            ],
            [
              "Receive stock",
              () => {
                f.supplier = supplier.name;
                this.go("Stock");
              },
            ],
            [
              "Remove",
              () =>
                this.ask(
                  "supplier",
                  "Remove " + supplier.name + " from the directory?",
                  { name: supplier.name, remove: true },
                ),
            ],
          ],
        });
      }
    }
    if (this.section === "Stock") {
      blocks.push({
        title: "Receive stock",
        text: "Use the same product name to restock. Cost is averaged across available units.",
        fields: [
          ["name", "Product"],
          ["supplier", "Supplier"],
          ["qty", "Quantity", true],
          ["cost", "Unit cost ₹", true],
          ["price", "Sale price ₹", true],
          ["threshold", "Low stock at", true],
        ],
        actions: [
          [
            "Receive",
            () =>
              this.ask("stock", "Receive " + f.qty + " × " + f.name + "?", {
                name: f.name,
                supplier: f.supplier,
                qty: f.qty,
                cost: f.cost,
                price: f.price,
                threshold: f.threshold,
              }),
          ],
        ],
      });
      for (const item of data.stock)
        blocks.push({
          title:
            item.name +
            " · " +
            item.units +
            (item.units <= item.threshold ? " · Low stock" : ""),
          text:
            item.supplier +
            " · Unit cost " +
            rupees(item.cost) +
            " · Sell " +
            rupees(item.price),
          actions: [
            [
              "Restock",
              () => {
                Object.assign(f, {
                  name: item.name,
                  supplier: item.supplier,
                  cost: String(item.cost / 100),
                  price: String(item.price / 100),
                  threshold: String(item.threshold),
                });
                this.update();
              },
            ],
            action("Use in salon", "use", item.name),
          ],
        });
      if (f.use)
        blocks.push({
          title: "Use " + f.use,
          fields: [
            ["used", "Units", true],
            ["usage", "Service or reason"],
          ],
          actions: [
            [
              "Deduct",
              () =>
                this.ask("use", "Deduct stock?", {
                  name: f.use,
                  qty: f.used,
                  note: f.usage,
                }),
            ],
          ],
        });
    }
    if (this.section === "Expenses") {
      blocks.push(
        {
          title: "Record an expense",
          text: "Stock costs are recorded separately.",
          fields: [
            ["note", "Category and description"],
            ["expense", "Amount ₹", true],
          ],
          actions: [
            ...["cash", "upi", "card"].map((m) => action(m, "method", m)),
            [
              "Save expense",
              () =>
                this.ask(
                  "expense",
                  "Record ₹" + f.expense + " for " + f.note + "?",
                  { note: f.note, cost: f.expense, method: f.method },
                ),
            ],
          ],
        },
        period,
      );
      for (const e of data.entries.filter((e) => e.kind === "expense"))
        blocks.push({
          title: e.details.note,
          text:
            e.day + " · " + rupees(e.details.cost) + " · " + e.details.method,
        });
    }
    if (this.section === "Report") {
      const metrics = totals(data),
        title = "Closing report · " + data.from + " – " + data.to;
      blocks.push(period, {
        title,
        metrics,
        text: "Estimate includes walk-in sales billed and paid appointments, less product costs and entered expenses. Cash excludes appointment payments and supplier purchases.",
        actions: [
          [
            "Print / save PDF",
            () =>
              this.task(() =>
                this.io.print(
                  page(
                    title,
                    "<table>" +
                      metrics
                        .map(
                          ([k, v]) =>
                            "<tr><td>" + k + "</td><td>" + v + "</td></tr>",
                        )
                        .join("") +
                      "</table>",
                  ),
                ),
              ),
          ],
        ],
      });
      for (const e of data.entries)
        blocks.push({
          title:
            e.day +
            " · " +
            e.kind +
            " " +
            (e.number || e.details.invoice || ""),
          text: [
            e.details.note,
            e.details.name,
            e.details.supplier,
            e.details.qty && e.details.qty + " units",
            e.details.paid != null && rupees(e.details.paid) + " paid",
          ]
            .filter(Boolean)
            .join(" · "),
        });
    }
    if (this.section === "Import") {
      for (const kind of ["services", "customers"])
        blocks.push({
          title: "Import " + kind,
          text:
            "XLSX first sheet or UTF-8 CSV, up to 500 rows and 1 MB. Existing records are skipped. Header row\n" +
            (kind === "services" ? "name,price,minutes" : "name,phone,email"),
          actions: [
            [
              "Choose " + kind + " file",
              () =>
                this.task(async () => {
                  const file = await this.io.file();
                  if (file)
                    this.ask(kind, "Add " + kind + " from this file?", {
                      file,
                    });
                }),
            ],
          ],
        });
      blocks.push({
        title: "Local customer directory",
        text: "Importing contacts creates no login and sends no messages.",
        fields: [["search", "Find by name or phone"]],
      });
      for (const c of data.contacts.filter((c) =>
        (c.name + c.phone)
          .toLowerCase()
          .includes((f.search || "").toLowerCase()),
      ))
        blocks.push({
          title: c.name,
          text: c.phone + " · " + c.email,
          actions: [
            [
              "Start bill",
              () => {
                f.buyer = c.name;
                this.go("New bill");
              },
            ],
          ],
        });
    }
    return blocks;
  }
}
