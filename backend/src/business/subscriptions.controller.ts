import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import {
  IsInt,
  Min,
  Max,
  IsBoolean,
  IsIn,
  IsUUID,
  Matches,
  ValidateIf,
} from "class-validator";
import { randomUUID } from "crypto";
import { DataSource } from "typeorm";
import { JwtAuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../auth/user.entity";

class Plan {
  @Matches(/^[A-Za-z][A-Za-z0-9 -]{1,39}$/) name!: string;
  @IsInt() @Min(1) @Max(10000000) monthly!: number;
  @IsInt() @Min(1) @Max(10000000) annual!: number;
  @IsBoolean() enabled!: boolean;
}
class Term {
  @IsUUID() id!: string;
  @IsUUID() salon!: string;
  @Matches(/^[A-Za-z][A-Za-z0-9 -]{1,39}$/) plan!: string;
  @IsIn(["trial", "monthly", "annual"]) cycle!: "trial" | "monthly" | "annual";
  @IsInt() @Min(0) @Max(30) grace!: number;
  @IsInt() @Min(0) @Max(10000000) amount!: number;
  @ValidateIf((t) => t.cycle !== "trial")
  @Matches(/^[a-zA-Z0-9_-]{4,80}$/)
  reference?: string;
}
type Actor = { user: { id: string; role: UserRole; salonId?: string } };
@Controller("subscriptions")
@UseGuards(JwtAuthGuard, RolesGuard)
export class SubscriptionsController {
  constructor(private db: DataSource) {}
  @Get()
  @Roles(UserRole.PLATFORM_ADMIN, UserRole.ADMIN)
  async list(@Req() { user }: Actor) {
    const all = user.role === UserRole.PLATFORM_ADMIN;
    if (!all && !user.salonId) throw new ForbiddenException();
    const params = [all ? null : user.salonId];
    const salons = await this.db.query(
      `SELECT s.id,s.name,s."tenantCode",s.active,t.plan,t.cycle,t.amount,t.ends::text,t.grace,
  coalesce(t.status,'Unmanaged') status,
  (SELECT max(ends)::text FROM halo_terms WHERE salon=s.id) AS "coveredUntil"
  FROM salons s LEFT JOIN halo_current_terms t ON t.salon=s.id
  WHERE ($1::uuid IS NULL OR s.id=$1) ORDER BY s.name,s.id`,
      params,
    );
    const history = await this.db.query(
      `SELECT id,salon,plan,cycle,amount,reference,starts::text,ends::text,recorded FROM halo_terms
  WHERE ($1::uuid IS NULL OR salon=$1) ORDER BY recorded DESC`,
      params,
    );
    const plans = await this.db.query(
      "SELECT * FROM halo_plans WHERE enabled OR $1 ORDER BY monthly",
      [all],
    );
    return { salons, plans, history, nextId: randomUUID() };
  }
  @Post("plans")
  @Roles(UserRole.PLATFORM_ADMIN)
  async configure(@Body() p: Plan) {
    await this.db.query(
      `INSERT INTO halo_plans(name,monthly,annual,enabled) VALUES($1,$2,$3,$4)
   ON CONFLICT(name) DO UPDATE SET monthly=excluded.monthly,annual=excluded.annual,enabled=excluded.enabled`,
      [p.name.trim(), p.monthly, p.annual, p.enabled],
    );
    return { saved: true };
  }
  @Post("terms")
  @Roles(UserRole.PLATFORM_ADMIN)
  async record(@Body() term: Term, @Req() { user }: Actor) {
    try {
      return await this.db.transaction(async (m) => {
        const [salon] = await m.query(
          "SELECT id FROM salons WHERE id=$1 AND active FOR UPDATE",
          [term.salon],
        );
        if (!salon) throw new NotFoundException("Select an active salon");
        const [prior] = await m.query("SELECT * FROM halo_terms WHERE id=$1", [
          term.id,
        ]);
        if (prior) {
          if (
            prior.salon !== term.salon ||
            prior.plan !== term.plan ||
            prior.cycle !== term.cycle ||
            prior.amount !== term.amount ||
            prior.grace !== term.grace ||
            prior.reference !== (term.cycle === "trial" ? null : term.reference)
          )
            throw new ConflictException("Receipt ID already used");
          return { id: term.id };
        }
        if ((await m.query("SELECT 1 FROM shop_autopay WHERE salon=$1 AND state NOT IN ('cancelled','completed','expired','failed')",[term.salon])).length)
          throw new ConflictException("Cancel the recurring subscription before adding a manual term");
        const [plan] = await m.query(
          "SELECT * FROM halo_plans WHERE name=$1 AND enabled FOR SHARE",
          [term.plan],
        );
        if (!plan) throw new ConflictException("Select an enabled plan");
        const trial = term.cycle === "trial";
        if (term.amount !== (trial ? 0 : plan[term.cycle]))
          throw new ConflictException(
            "Price changed. Refresh the plan before recording.",
          );
        if (
          trial &&
          (
            await m.query("SELECT 1 FROM halo_terms WHERE salon=$1 LIMIT 1", [
              term.salon,
            ])
          ).length
        )
          throw new ConflictException(
            "Trial is only available before the first term",
          );
        await m.query(
          `INSERT INTO halo_terms(id,salon,plan,cycle,amount,reference,operator,grace,starts,ends)
    SELECT $1,$2,$3,$4,$5,$6,$7,$8,d,(d+$9::interval)::date FROM (
      SELECT greatest((now() AT TIME ZONE 'Asia/Kolkata')::date,max(ends)) d FROM halo_terms WHERE salon=$2) dates`,
          [
            term.id,
            term.salon,
            term.plan,
            term.cycle,
            term.amount,
            trial ? null : term.reference,
            user.id,
            term.grace,
            trial ? "14 days" : term.cycle === "annual" ? "1 year" : "1 month",
          ],
        );
        return { id: term.id };
      });
    } catch (e) {
      if ((e as { code?: string }).code === "23505")
        throw new ConflictException("Payment reference already recorded");
      throw e;
    }
  }
}
