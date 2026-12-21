import { capacity } from "../business/limits";
import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { IsIn, IsInt, Matches } from "class-validator";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { DataSource } from "typeorm";
import { JwtAuthGuard } from "../auth/auth.guard";
import { RolesGuard } from "../auth/roles.guard";
import { Roles } from "../auth/roles.decorator";
import { UserRole } from "../auth/user.entity";

type Owner = { user: { salonId: string; id: string } };
class Enrol {
  @Matches(/^[A-Za-z][A-Za-z0-9 -]{1,39}$/) plan!: string;
  @IsIn(["monthly", "annual"]) cycle!: "monthly" | "annual";
  @IsInt() amount!: number;
}
const done = ["completed", "cancelled", "expired", "failed"];
const enabled = () =>
  process.env.SUBSCRIPTIONS_ENABLED === "true" &&
  !!process.env.SUBSCRIPTION_WEBHOOK_SECRET &&
  !!process.env.RAZORPAY_KEY_SECRET &&
  !!process.env.RAZORPAY_KEY_ID &&
  (process.env.NODE_ENV !== "production" ||
    process.env.RAZORPAY_KEY_ID.startsWith("rzp_live_"));
async function provider(path: string, body: object) {
  const r = await fetch("https://api.razorpay.com/v1/" + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization:
        "Basic " +
        Buffer.from(
          process.env.RAZORPAY_KEY_ID + ":" + process.env.RAZORPAY_KEY_SECRET,
        ).toString("base64"),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok)
    throw new ServiceUnavailableException(
      "Provider request failed. Check subscription status before retrying.",
    );
  return (await r.json()) as { id: string; short_url?: string; status: string };
}
@Controller("renewals")
export class RenewalsController {
  constructor(private db: DataSource) {}
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async info(@Req() { user }: Owner) {
    const [current] = await this.db.query(
      "SELECT plan,cycle,amount,state,link FROM shop_autopay WHERE salon=$1 AND actor=$3 AND NOT(state=ANY($2::text[]))",
      [user.salonId, done, user.id],
    );
    return {
      enabled: enabled(),
      current: current
        ? {
            ...current,
            link: current.state === "created" ? current.link : null,
          }
        : null,
    };
  }
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async enrol(@Req() { user }: Owner, @Body() input: Enrol) {
    if (!enabled())
      throw new ServiceUnavailableException("Recurring payments unavailable");
    // Authorizing the hosted mandate is a separate, explicit action by the owner.
    return this.db.transaction(async (m) => {
      const [salon] = await m.query(
        'SELECT id FROM salons WHERE id=$1 AND "ownerId"=$2 AND active FOR UPDATE',
        [user.salonId, user.id],
      );
      if (!salon)
        throw new ForbiddenException(
          "Only the active owner may enable renewals",
        );
      if (
        (
          await m.query(
            "SELECT 1 FROM shop_autopay WHERE salon=$1 AND NOT(state=ANY($2::text[]))",
            [salon.id, done],
          )
        ).length
      )
        throw new ConflictException("Refresh the existing subscription");
      if (
        (
          await m.query(
            "SELECT 1 FROM halo_changes WHERE salon=$1 AND state='requested'",
            [salon.id],
          )
        ).length
      )
        throw new ConflictException("Withdraw the manual plan change first");
      const [plan] = await m.query(
        "SELECT * FROM halo_plans WHERE name=$1 AND enabled FOR SHARE",
        [input.plan],
      );
      if (!plan || plan[input.cycle] !== input.amount)
        throw new ConflictException("Refresh plan pricing");
      await capacity(m, salon.id, { plan: input.plan });
      const [coverage] = await m.query(
        "SELECT extract(epoch FROM (max(ends)::timestamp AT TIME ZONE 'Asia/Kolkata'))::bigint AS starts FROM halo_terms WHERE salon=$1",
        [salon.id],
      );
      const starts = Number(coverage.starts);
      const id = randomUUID();
      const remotePlan = await provider("plans", {
        period: input.cycle === "annual" ? "yearly" : "monthly",
        interval: 1,
        item: {
          name: "Halo " + input.plan,
          amount: input.amount * 100,
          currency: "INR",
        },
      });
      const sub = await provider("subscriptions", {
        plan_id: remotePlan.id,
        total_count: input.cycle === "annual" ? 3 : 12,
        customer_notify: 1,
        quantity: 1,
        notes: { halo: id },
        ...(starts > Date.now() / 1000 ? { start_at: starts } : {}),
      });
      if (
        !/^sub_[a-zA-Z0-9]+$/.test(sub.id) ||
        !sub.short_url ||
        !/^https:\/\/(rzp\.io|rzp\.in|[a-z0-9-]+\.razorpay\.com)\//.test(
          sub.short_url,
        )
      )
        throw new ServiceUnavailableException("No valid payment link returned");
      await m.query(
        "INSERT INTO shop_autopay(id,salon,actor,plan,cycle,amount,provider,link,state) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'created')",
        [
          id,
          salon.id,
          user.id,
          input.plan,
          input.cycle,
          input.amount,
          sub.id,
          sub.short_url,
        ],
      );
      return { link: sub.short_url };
    });
  }
  @Post("cancel")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async cancel(@Req() { user }: Owner) {
    const [current] = await this.db.query(
      'SELECT a.provider FROM shop_autopay a JOIN salons s ON s.id=a.salon WHERE a.salon=$1 AND s."ownerId"=$2 AND NOT(a.state=ANY($3::text[]))',
      [user.salonId, user.id, done],
    );
    if (
      !current ||
      !process.env.RAZORPAY_KEY_SECRET ||
      !process.env.RAZORPAY_KEY_ID
    )
      throw new ConflictException("No cancellable subscription");
    const result = await provider(
      "subscriptions/" + current.provider + "/cancel",
      { cancel_at_cycle_end: false },
    );
    if (result.status !== "cancelled")
      throw new ConflictException("Awaiting cancellation confirmation");
    await this.db.query(
      "UPDATE shop_autopay SET state='cancelled',link=null WHERE provider=$1",
      [current.provider],
    );
    return { cancelled: true };
  }
  @Post("webhook")
  async receive(
    @Req() req: { rawBody?: Buffer },
    @Headers("x-razorpay-signature") sig: string,
  ) {
    const secret = process.env.SUBSCRIPTION_WEBHOOK_SECRET;
    if (
      !secret ||
      !req.rawBody ||
      !/^[a-f0-9]{64}$/i.test(sig) ||
      !timingSafeEqual(
        createHmac("sha256", secret).update(req.rawBody).digest(),
        Buffer.from(sig, "hex"),
      )
    )
      throw new UnauthorizedException();
    const event = JSON.parse(req.rawBody.toString());
    const remote = event.payload?.subscription?.entity,
      payment = event.payload?.payment?.entity;
    if (!remote?.id || !String(event.event).startsWith("subscription."))
      return { ignored: true };
    return this.db.transaction(async (m) => {
      const [sub] = await m.query(
        "SELECT * FROM shop_autopay WHERE provider=$1 FOR UPDATE",
        [remote.id],
      );
      if (!sub) return { ignored: true };
      if (event.event === "subscription.charged") {
        if (
          !/^pay_[a-zA-Z0-9]+$/.test(payment?.id || "") ||
          payment.status !== "captured" ||
          payment.amount !== sub.amount * 100 ||
          payment.currency !== "INR" ||
          !Number.isInteger(remote.current_start) ||
          !Number.isInteger(remote.current_end) ||
          remote.current_end <= remote.current_start
        )
          throw new ConflictException("Charge does not match subscription");
        await m.query(
          `INSERT INTO halo_terms(id,salon,plan,cycle,amount,reference,operator,grace,starts,ends)
 VALUES($1,$2,$3,$4,$5,$6,$7,3,(to_timestamp($8) AT TIME ZONE 'Asia/Kolkata')::date,(to_timestamp($9) AT TIME ZONE 'Asia/Kolkata')::date)
 ON CONFLICT(reference) DO NOTHING`,
          [
            randomUUID(),
            sub.salon,
            sub.plan,
            sub.cycle,
            sub.amount,
            "razorpay:" + payment.id,
            sub.actor,
            remote.current_start,
            remote.current_end,
          ],
        );
      }
      if (
        !done.includes(sub.state) &&
        [
          "active",
          "authenticated",
          "pending",
          "halted",
          "paused",
          "cancelled",
          "completed",
          "expired",
        ].includes(remote.status)
      ) {
        await m.query(
          "UPDATE shop_autopay SET state=$1,link=null,updated=$2 WHERE id=$3 AND (updated<=$2 OR $1 IN ('cancelled','completed','expired'))",
          [remote.status, Number(event.created_at) || 0, sub.id],
        );
      }
      return { received: true };
    });
  }
}
