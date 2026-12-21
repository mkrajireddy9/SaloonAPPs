import { capacity } from "../business/limits";
import {
  Controller,
  Get,
  Post,
  Body,
  Req,
  Headers,
  Param,
  ParseUUIDPipe,
  UseGuards,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  IsEmail,
  IsIn,
  Matches,
  MaxLength,
  IsInt,
  Min,
  Max,
} from "class-validator";
import { createHash, randomBytes, randomUUID } from "crypto";
import { DataSource } from "typeorm";
import { AuthService } from "../auth/auth.service";
import { JwtAuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../auth/user.entity";
import { AppointmentService } from "../appointments/appointment.service";

class Member {
  @IsEmail() @MaxLength(254) email!: string;
  @Matches(/\S/) @MaxLength(100) name!: string;
  @IsIn(["stylist", "reception"]) job!: "stylist" | "reception";
  @IsInt() @Min(0) @Max(100) commission!: number;
}
class Login {
  @IsEmail() @MaxLength(254) email!: string;
  @Matches(/\S/) @MaxLength(100) code!: string;
}
class Redeem {
  @Matches(/^[a-f0-9]{64}$/) token!: string;
}
class Change {
  @IsIn(["Confirmed", "Completed", "Cancelled"]) status!:
    | "Confirmed"
    | "Completed"
    | "Cancelled";
}
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
type Owner = { user: { salonId: string } };
@Controller("team")
export class TeamController {
  constructor(
    private db: DataSource,
    private auth: AuthService,
    private appointments: AppointmentService,
  ) {}
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async list(@Req() { user }: Owner) {
    return this.db.query(
      `SELECT t.id,t.name,t.job,t.email,t.commission,t.enabled,
  (select max(started) from team_hours where member=t.id and ended is null) as "clockedIn",
  (select count(*)::int from appointments where "salonId"=t.salon and stylist=t.name and status='Completed' and t.job='stylist') as completed,
  (select coalesce(sum(p.total),0) from payments p join appointments a on a.id::text=p."appointmentId"::text
    where a."salonId"=t.salon and p."salonId"=t.salon and a.stylist=t.name and a.status='Completed' and p.status='Paid' and t.job='stylist') as collected
  FROM halo_team t WHERE salon=$1 ORDER BY name`,
      [user.salonId],
    );
  }
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async invite(@Req() { user }: Owner, @Body() dto: Member) {
    const name = dto.name.trim(),
      email = dto.email.trim().toLowerCase();
    const [member] = await this.db.transaction(async (m) => {
      await m.query("SELECT id FROM salons WHERE id=$1 AND active FOR UPDATE", [
        user.salonId,
      ]);
      await capacity(m, user.salonId, { invite: true });
      return m.query(
        `INSERT INTO halo_team(id,salon,name,email,job,commission)
    SELECT $1,id,$3,$4,$5,$6 FROM salons WHERE id=$2 AND active AND ($5='reception' OR stylists ? $3)
    ON CONFLICT(salon,email) DO UPDATE SET enabled=true, name=excluded.name,job=excluded.job,commission=excluded.commission,
    session_hash=null,link_hash=null WHERE NOT halo_team.enabled RETURNING id`,
        [randomUUID(), user.salonId, name, email, dto.job, dto.commission],
      );
    });
    if (!member)
      throw new ConflictException(
        "Use the configured stylist name and an email without active staff access",
      );
    const [salon] = await this.db.query(
      'SELECT "tenantCode" FROM salons WHERE id=$1',
      [user.salonId],
    );
    const delivered = await this.auth
      .sendEmail(
        email,
        "Your Halo staff invitation",
        "<p>Use Staff sign in with this email and salon code <b>" +
          salon.tenantCode.replace(/[^a-zA-Z0-9_-]/g, "") +
          "</b>.</p><a href='" +
          this.auth.webOrigin(UserRole.ADMIN) +
          "/team'>Staff sign in</a>",
      )
      .catch(() => false);
    return { ...member, delivered };
  }
  @Post(":id/revoke")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async revoke(@Req() { user }: Owner, @Param("id", ParseUUIDPipe) id: string) {
    await this.db.transaction(async (m) => {
      await m.query(
        "UPDATE halo_team SET enabled=false,link_hash=null,session_hash=null WHERE salon=$1 AND id=$2",
        [user.salonId, id],
      );
      await m.query(
        "UPDATE team_hours SET ended=now() WHERE ended is null AND member=$1 AND EXISTS(SELECT 1 FROM halo_team WHERE id=$1 AND salon=$2)",
        [id, user.salonId],
      );
    });
    return { ok: true };
  }
  @Post("link")
  async link(@Body() dto: Login) {
    const email = dto.email.trim().toLowerCase();
    const token = randomBytes(32).toString("hex");
    if (await this.auth.limited("staff-link:" + email, 5)) {
      const [row] = await this.db.query(
        `WITH changed AS (UPDATE halo_team t SET link_hash=$1,link_until=now()+interval '15 minutes'
   FROM salons s WHERE t.salon=s.id AND s.active AND t.enabled AND t.email=$2 AND s."tenantCode"=$3 RETURNING t.id) SELECT id FROM changed`,
        [hash(token), email, dto.code.toLowerCase().trim()],
      );
      if (row)
        await this.auth
          .sendEmail(
            email,
            "Your salon staff sign-in",
            '<p>Open this single-use link within 15 minutes.</p><a href="' +
              this.auth.webOrigin(UserRole.ADMIN) +
              "/team#login=" +
              token +
              '">Open my schedule</a><p>For the Halo Salon Admin app, copy this one-time code into Staff sign in.</p><code>' +
              token +
              "</code>",
          )
          .catch(() => false);
    }
    return {
      message: "If access is active, check your email for a sign-in link.",
    };
  }
  @Post("redeem")
  async redeem(@Body() dto: Redeem) {
    const session = randomBytes(32).toString("hex");
    const [ok] = await this.db.query(
      `WITH changed AS (UPDATE halo_team t SET link_hash=null,session_hash=$1,session_until=now()+interval '12 hours'
    FROM salons s WHERE t.salon=s.id AND s.active AND enabled AND link_hash=$2 AND link_until>now() RETURNING t.id) SELECT id FROM changed`,
      [hash(session), hash(dto.token)],
    );
    if (!ok) throw new UnauthorizedException("Link expired or already used");
    return { session };
  }
  private async actor(header: string) {
    if (!/^Bearer [a-f0-9]{64}$/.test(header || ""))
      throw new UnauthorizedException();
    const [t] = await this.db.query(
      `SELECT t.id,t.salon,t.name,t.job,s.name AS studio FROM halo_team t JOIN salons s ON s.id=t.salon
    WHERE t.enabled AND s.active AND session_hash=$1 AND session_until>now() AND (job='reception' OR s.stylists ? t.name)`,
      [hash(header.slice(7))],
    );
    if (!t) throw new UnauthorizedException();
    return t;
  }
  @Get("schedule")
  async schedule(@Headers("authorization") h: string) {
    const t = await this.actor(h);
    const visits = await this.db.query(
      `SELECT id,"guestName",date,time,service,stylist,status FROM appointments
   WHERE "salonId"=$1 AND ($2='reception' OR stylist=$3) AND status IN ('Requested','Confirmed')
   ORDER BY date,time`,
      [t.salon, t.job, t.name],
    );
    const hours = await this.db.query(
      "SELECT started,ended FROM team_hours WHERE member=$1 ORDER BY started DESC LIMIT 30",
      [t.id],
    );
    return { ...t, visits, hours };
  }
  @Post("visits/:id")
  async change(
    @Headers("authorization") h: string,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() change: Change,
  ) {
    const t = await this.actor(h);
    if (t.job !== "reception") throw new ForbiddenException();
    await this.appointments.updateStatus(id, change, t.salon);
    return { ok: true };
  }
  @Post("clock/:direction")
  async clock(
    @Headers("authorization") h: string,
    @Param("direction") direction: string,
  ) {
    const t = await this.actor(h);
    if (direction === "in")
      await this.db.query(
        "INSERT INTO team_hours(member) SELECT id FROM halo_team WHERE id=$1 AND enabled ON CONFLICT DO NOTHING",
        [t.id],
      );
    else if (direction === "out")
      await this.db.query(
        "UPDATE team_hours SET ended=now() WHERE member=$1 AND ended IS NULL",
        [t.id],
      );
    else throw new ConflictException("Invalid clock action");
    return { ok: true };
  }
  @Post("logout")
  async logout(@Headers("authorization") h: string) {
    const t = await this.actor(h);
    await this.db.query(
      "UPDATE halo_team SET session_hash=null WHERE id=$1 AND session_hash=$2",
      [t.id, hash(h.slice(7))],
    );
    return { ok: true };
  }
}
