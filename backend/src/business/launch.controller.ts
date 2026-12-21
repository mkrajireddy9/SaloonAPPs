import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  IsBoolean,
  IsEmail,
  IsInt,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { randomUUID } from "crypto";
import { DataSource } from "typeorm";
import { JwtAuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../auth/user.entity";
import { MediaService } from "../media/media.service";
import { AuthService } from "../auth/auth.service";
type Actor = {
  user: { id: string; role: UserRole; email: string; salonId: string };
};
class Note {
  @Matches(/\S/) @MaxLength(1500) message!: string;
}
class Demo extends Note {
  @IsEmail() @MaxLength(254) email!: string;
}
class Limits {
  @Matches(/^[A-Za-z][A-Za-z0-9 -]{1,39}$/) plan!: string;
  @IsInt() @Min(1) @Max(1000) branches!: number;
  @IsInt() @Min(1) @Max(10000) staff!: number;
  @IsBoolean() memberships!: boolean;
  @IsBoolean() reports!: boolean;
  @IsBoolean() whatsapp!: boolean;
  @IsBoolean() branding!: boolean;
  @IsBoolean() ai!: boolean;
}
@Controller("launch")
export class LaunchController {
  constructor(
    private db: DataSource,
    private auth: AuthService,
    private media: MediaService,
  ) {}
  private counts?: { until: number; result: Promise<Record<string, number>> };

  @Get("stats")
  async stats() {
    if (process.env.HALO_PUBLIC_STATS !== "true") throw new NotFoundException();
    if (!this.counts || Date.now() >= this.counts.until) {
      const result = this.db.query(`
        SELECT (SELECT count(*)::float8 FROM users WHERE role = 'user') AS customers,
               count(*)::float8 AS partners,
               (SELECT count(*)::float8 FROM appointments) AS appointments,
               (count(*) FILTER (WHERE active))::float8 AS active
        FROM salons
      `).then(([row]) => ({
        customers: row.customers, partners: row.partners,
        appointments: row.appointments, active: row.active,
      }));
      this.counts = { until: Date.now() + 60_000, result };
      result.catch(() => {
        if (this.counts?.result === result) this.counts = undefined;
      });
    }
    return this.counts.result;
  }

  @Get("pricing") pricing() {
    return this.db.query(
      "SELECT p.name,p.monthly,p.annual,to_jsonb(l) AS limits FROM halo_plans p LEFT JOIN halo_limits l ON l.plan=p.name WHERE enabled ORDER BY monthly",
    );
  }
  @Post("demo")
  async demo(@Body() input: Demo, @Req() req: { ip: string }) {
    if (!(await this.auth.limited("demo:" + req.ip, 4)))
      throw new ConflictException("Please try later");
    return this.open(null, input.email, "Demo request", input.message);
  }
  private async open(
    salon: string | null,
    email: string,
    subject: string,
    message: string,
  ) {
    const id = randomUUID();
    await this.db.query(
      "INSERT INTO halo_cases(id,salon,sender,subject,message) VALUES($1,$2,$3,$4,$5)",
      [id, salon, email, subject, message],
    );
    return { id };
  }
  @Post("help")
  @UseGuards(JwtAuthGuard)
  help(@Body() input: Note, @Req() { user }: Actor) {
    return this.open(user.salonId, user.email, "Support", input.message);
  }
  @Get("cases")
  @UseGuards(JwtAuthGuard)
  cases(@Req() { user }: Actor) {
    return this.db.query(
      `SELECT * FROM halo_cases WHERE $1 OR (subject='Support' AND sender=$2 AND salon IS NOT DISTINCT FROM $3) ORDER BY created DESC`,
      [user.role === UserRole.PLATFORM_ADMIN, user.email, user.salonId || null],
    );
  }
  @Post("reply/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PLATFORM_ADMIN)
  async reply(@Param("id", ParseUUIDPipe) id: string, @Body() input: Note) {
    const [row] = await this.db.query(
      "WITH r AS (UPDATE halo_cases SET reply=$1 WHERE id=$2 RETURNING sender) SELECT sender FROM r",
      [input.message, id],
    );
    if (!row) throw new NotFoundException();
    const delivered = await this.auth
      .sendEmail(
        row.sender,
        "Halo support",
        input.message
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;"),
      )
      .catch(() => false);
    return { delivered };
  }
  @Post("limits")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PLATFORM_ADMIN)
  async limits(@Body() input: Limits) {
    return this.db.transaction(async (m) => {
      const [p] = await m.query(
        "SELECT name FROM halo_plans WHERE name=$1 FOR UPDATE",
        [input.plan],
      );
      if (!p) throw new NotFoundException();
      const [over] = await m.query(
        `SELECT s.id FROM salons s WHERE s.id IN (SELECT salon FROM halo_terms WHERE plan=$1 AND ends+grace>=(now() AT TIME ZONE 'Asia/Kolkata')::date UNION SELECT salon FROM halo_changes WHERE plan=$1 AND state='requested' UNION SELECT salon FROM shop_autopay WHERE plan=$1 AND state NOT IN ('cancelled','failed','expired','completed'))
 AND (jsonb_array_length(s.branches)>$2 OR (SELECT count(*) FROM halo_team WHERE salon=s.id AND enabled)>$3) LIMIT 1`,
        [input.plan, input.branches, input.staff],
      );
      if (over)
        throw new ConflictException("Existing salons exceed these limits");
      const {
        plan,
        branches,
        staff,
        memberships,
        reports,
        whatsapp,
        branding,
        ai,
      } = input;
      await m.query(
        `INSERT INTO halo_limits VALUES($1,$2,$3,$4,$5,$6,$7,$8)
 ON CONFLICT(plan) DO UPDATE SET branches=$2,staff=$3,memberships=$4,reports=$5,whatsapp=$6,branding=$7,ai=$8`,
        [plan, branches, staff, memberships, reports, whatsapp, branding, ai],
      );
      return { saved: true };
    });
  }
  @Get("media/:id/:asset")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.PLATFORM_ADMIN)
  async image(
    @Param("id", ParseUUIDPipe) id: string,
    @Param("asset", ParseUUIDPipe) asset: string,
    @Req() { user }: Actor,
  ) {
    const [row] = await this.db.query(
      'SELECT a.id,a."ownerEmail" FROM media_assets a JOIN salons s ON s.id=a."salonId" WHERE s.id=$1 AND a.id=$2 AND ($3 OR (s."ownerId"=$4 AND s.id=$5))',
      [id, asset, user.role === UserRole.PLATFORM_ADMIN, user.id, user.salonId],
    );
    if (!row) throw new NotFoundException();
    const { bytes } = await this.media.readPrivate(row.id, row.ownerEmail);
    return { content: bytes.toString("base64") };
  }
  @Get("export/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.PLATFORM_ADMIN)
  async export(@Param("id", ParseUUIDPipe) id: string, @Req() { user }: Actor) {
    if (user.role !== UserRole.PLATFORM_ADMIN && user.salonId !== id)
      throw new ForbiddenException();
    return this.db.transaction("REPEATABLE READ", async (m) => {
      const [salon] = await m.query("SELECT * FROM salons WHERE id=$1", [id]);
      if (!salon) throw new NotFoundException();
      if (user.role === UserRole.ADMIN && salon.ownerId !== user.id)
        throw new ForbiddenException();
      const data: Record<string, unknown> = { salon, exported: new Date() };
      // Static allowlist only. Never copy authentication secrets, push tokens or provider links.
      for (const table of [
        "appointments",
        "consultations",
        "passports",
        "payments",
        "membership_plans",
        "memberships",
        "membership_usages",
        "referrals",
        "coupons",
        "reviews",
        "banners",
        "audit_logs",
        "notifications",
        "user_notifications",
        "salon_wishlists",
      ])
        data[table] = await m.query(
          "SELECT * FROM " + table + ' WHERE "salonId"=$1',
          [id],
        );
      for (const table of [
        "shop_journal",
        "shop_contacts",
        "shop_stock",
        "shop_suppliers",
        "shop_settings",
        "shop_delivery",
        "halo_changes",
        "halo_cases",
        "halo_terms",
        "halo_exit",
      ])
        data[table] = await m.query(
          "SELECT * FROM " + table + " WHERE salon=$1",
          [id],
        );
      data.users = await m.query(
        'SELECT id,name,email,role,phone,location,active,"createdAt" FROM users WHERE "salonId"=$1',
        [id],
      );
      data.media = await m.query(
        'SELECT id,filename,"originalName","mimeType",size,"createdAt" FROM media_assets WHERE "salonId"=$1',
        [id],
      );
      data.staff = await m.query(
        "SELECT id,name,email,enabled,job,commission FROM halo_team WHERE salon=$1",
        [id],
      );
      data.hours = await m.query(
        "SELECT h.* FROM team_hours h JOIN halo_team t ON t.id=h.member WHERE salon=$1",
        [id],
      );
      data.collections = await m.query(
        'SELECT e.* FROM halo_entries e JOIN payments p ON p.id=e.payment WHERE p."salonId"=$1',
        [id],
      );
      data.renewals = await m.query(
        "SELECT id,plan,cycle,amount,state,created FROM shop_autopay WHERE salon=$1",
        [id],
      );
      return data;
    });
  }
  @Post("offboard/:id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.PLATFORM_ADMIN)
  async offboard(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: Note,
    @Req() { user }: Actor,
  ) {
    return this.db.transaction(async (m) => {
      const [s] = await m.query(
        "SELECT * FROM salons WHERE id=$1 AND active FOR UPDATE",
        [id],
      );
      if (!s || dto.message !== s.tenantCode)
        throw new ConflictException("Confirm the active salon code");
      if (
        (
          await m.query(
            `SELECT 1 FROM shop_autopay WHERE salon=$1 AND state NOT IN ('cancelled','completed','expired','failed') UNION ALL SELECT 1 FROM appointments WHERE "salonId"=$1 AND status IN ('Requested','Confirmed')`,
            [id],
          )
        ).length
      )
        throw new ConflictException(
          "Stop renewals and resolve open appointments first",
        );
      await m.query(
        "UPDATE halo_changes SET state='withdrawn' WHERE salon=$1 AND state='requested'",
        [id],
      );
      await m.query("UPDATE salons SET active=false WHERE id=$1", [id]);
      await m.query(
        'DELETE FROM halo_devices WHERE account IN (SELECT id FROM users WHERE "salonId"=$1)',
        [id],
      );
      await m.query(
        "UPDATE team_hours SET ended=now() WHERE ended IS NULL AND member IN (SELECT id FROM halo_team WHERE salon=$1)",
        [id],
      );
      await m.query(
        "UPDATE halo_team SET enabled=false,session_hash=null,link_hash=null WHERE salon=$1",
        [id],
      );
      await m.query(
        "INSERT INTO halo_exit VALUES($1,$2,now()) ON CONFLICT(salon) DO UPDATE SET actor=$2,recorded=now()",
        [id, user.id],
      );
      return { archived: true };
    });
  }
}
