import { capacity } from "../business/limits";
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
class Change {
  @Matches(/^[A-Za-z][A-Za-z0-9 -]{1,39}$/) plan!: string;
  @IsIn(["monthly", "annual"]) cycle!: "monthly" | "annual";
  @IsInt() @Min(1) amount!: number;
}
class Reference {
  @Matches(/^[a-zA-Z0-9_-]{4,80}$/) reference!: string;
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
  (SELECT count(*)::int FROM halo_team WHERE salon=s.id AND enabled) staff,jsonb_array_length(s.branches) branches,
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
      "SELECT p.*,to_jsonb(l) AS limits FROM halo_plans p LEFT JOIN halo_limits l ON l.plan=p.name WHERE enabled OR $1 ORDER BY monthly",
      [all],
    );
    const changes = await this.db.query(
      "SELECT c.*,s.name FROM halo_changes c JOIN salons s ON s.id=c.salon WHERE ($1::uuid IS NULL OR c.salon=$1) AND c.state='requested' ORDER BY c.created",
      params,
    );
    return { salons, plans, history, changes, nextId: randomUUID() };
  }
  @Post("change")
  @Roles(UserRole.ADMIN)
  async change(@Body() input: Change, @Req() { user }: Actor) {
    return this.db.transaction(async (m) => {
      const [s] = await m.query(
        'SELECT id FROM salons WHERE id=$1 AND "ownerId"=$2 AND active FOR UPDATE',
        [user.salonId, user.id],
      );
      if (!s)
        throw new ForbiddenException(
          "Only the owner can change the subscription",
        );
      const [p] = await m.query(
        "SELECT * FROM halo_plans WHERE name=$1 AND enabled FOR SHARE",
        [input.plan],
      );
      if (!p || p[input.cycle] !== input.amount)
        throw new ConflictException("Refresh the current price");
      await capacity(m, s.id, { plan: p.name });
      if (
        (
          await m.query(
            "SELECT 1 FROM shop_autopay WHERE salon=$1 AND state NOT IN ('cancelled','completed','expired','failed')",
            [s.id],
          )
        ).length
      )
        throw new ConflictException("Stop automatic renewal first");
      const id = randomUUID();
      const [created] = await m.query(
        "INSERT INTO halo_changes(id,salon,owner,plan,cycle,amount) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id",
        [id, s.id, user.id, p.name, input.cycle, input.amount],
      );
      if (!created)
        throw new ConflictException("Withdraw the existing request first");
      return created;
    });
  }
  @Post("change/:id/withdraw")
  @Roles(UserRole.ADMIN, UserRole.PLATFORM_ADMIN)
  async withdraw(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() { user }: Actor,
  ) {
    const [r] = await this.db.query(
      "WITH c AS (UPDATE halo_changes SET state='withdrawn' WHERE id=$1 AND state='requested' AND ($2 OR (salon=$3 AND owner=$4)) RETURNING id) SELECT * FROM c",
      [id, user.role === UserRole.PLATFORM_ADMIN, user.salonId, user.id],
    );
    if (!r) throw new NotFoundException();
    return r;
  }
  @Post("change/:id/activate")
  @Roles(UserRole.PLATFORM_ADMIN)
  async activate(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Reference,
    @Req() actor: Actor,
  ) {
    const [r] = await this.db.query("SELECT * FROM halo_changes WHERE id=$1", [
      id,
    ]);
    if (!r) throw new NotFoundException();
    return this.record(
      {
        id,
        salon: r.salon,
        plan: r.plan,
        amount: r.amount,
        cycle: r.cycle,
        grace: 0,
        reference: body.reference,
      },
      actor,
    );
  }
  @Post("plans")
  @Roles(UserRole.PLATFORM_ADMIN)
  async configure(@Body() p: Plan) {
    await this.db.transaction(async (m) => {
      await m.query(
        `INSERT INTO halo_plans(name,monthly,annual,enabled) VALUES($1,$2,$3,$4)
   ON CONFLICT(name) DO UPDATE SET monthly=excluded.monthly,annual=excluded.annual,enabled=excluded.enabled`,
        [p.name.trim(), p.monthly, p.annual, p.enabled],
      );
      await m.query(
        "INSERT INTO halo_limits VALUES($1,1,3,false,false,false,false,false) ON CONFLICT DO NOTHING",
        [p.name.trim()],
      );
    });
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
        if (
          (
            await m.query(
              "SELECT 1 FROM shop_autopay WHERE salon=$1 AND state NOT IN ('cancelled','completed','expired','failed')",
              [term.salon],
            )
          ).length
        )
          throw new ConflictException(
            "Cancel the recurring subscription before adding a manual term",
          );
        const [change] = await m.query(
          "SELECT c.*,s.\"ownerId\" FROM halo_changes c JOIN salons s ON s.id=c.salon WHERE (c.id=$1 OR (c.salon=$2 AND c.state='requested')) ORDER BY (c.id=$1) DESC LIMIT 1 FOR UPDATE",
          [term.id, term.salon],
        );
        if (change) {
          if (
            change.id !== term.id ||
            change.owner !== change.ownerId ||
            change.salon !== term.salon ||
            change.state !== "requested" ||
            change.amount !== term.amount ||
            change.plan !== term.plan ||
            change.cycle !== term.cycle
          )
            throw new ConflictException(
              "Resolve the plan change request first",
            );
          await m.query(
            "UPDATE halo_changes SET state='activated' WHERE id=$1",
            [term.id],
          );
        }
        const [plan] = await m.query(
          "SELECT * FROM halo_plans WHERE name=$1 AND enabled FOR SHARE",
          [term.plan],
        );
        if (!plan) throw new ConflictException("Select an enabled plan");
        await capacity(m, term.salon, { plan: term.plan });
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
