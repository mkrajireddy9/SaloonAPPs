import {reserve,settings} from "../common/integrations";
import {allowed} from "../business/limits";
import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { AuthService } from "../auth/auth.service";
import { WhatsAppService } from "../notifications/whatsapp.service";
import { UserRole } from "../auth/user.entity";

const day = "(now() AT TIME ZONE 'Asia/Kolkata')::date";
@Injectable()
export class Reminders implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  constructor(
    private db: DataSource,
    private auth: AuthService,
    private whatsapp: WhatsAppService,
  ) {}
  onModuleInit() {
    if (process.env.NODE_ENV === "test") return;
    const run = () => {
      if (this.running) return;
      this.running = this.scan()
        .catch(() => Logger.warn("Business reminder scan failed"))
        .finally(() => {
          this.running = undefined;
        });
    };
    this.timer = setInterval(run, 30 * 60 * 1000);
    this.timer.unref();
    run();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }
  private async once(
    salon: string,
    recipient: string,
    event: string,
    send: () => Promise<unknown>,
  ) {
    const [claim] = await this.db.query(
      `INSERT INTO shop_delivery(salon,recipient,event) VALUES($1,$2,$3)
 ON CONFLICT(salon,recipient,event) DO UPDATE SET attempts=shop_delivery.attempts+1,claimed=now()
 WHERE shop_delivery.sent IS NULL AND shop_delivery.attempts<3 AND shop_delivery.claimed<now()-interval '29 minutes' RETURNING attempts`,
      [salon, recipient, event],
    );
    if (!claim) return;
    try {
      if (!(await send())) throw new Error();
      await this.db.query(
        "UPDATE shop_delivery SET sent=now() WHERE salon=$1 AND recipient=$2 AND event=$3",
        [salon, recipient, event],
      );
    } catch {
      Logger.warn(
        "Business reminder delivery failed on attempt " + claim.attempts,
      );
    }
  }
  async scan() {
    if (
      process.env.RENEWAL_REMINDERS_ENABLED === "true" &&
      process.env.RESEND_API_KEY &&
      process.env.EMAIL_FROM
    ) {
      const due = await this.db
        .query(`SELECT t.salon,t.ends::text AS ends,u.id,u.email,t.ends-${day} AS days
 FROM halo_current_terms t JOIN salons s ON s.id=t.salon JOIN users u ON u.id=s."ownerId"
 WHERE s.active AND u.active AND u."emailVerified" AND u."notificationPreferences"->>'email' IS DISTINCT FROM 'false'
 AND t.ends-${day} IN (7,1,0) AND NOT EXISTS(SELECT 1 FROM halo_terms h WHERE h.salon=t.salon AND h.ends>t.ends)
 AND NOT EXISTS(SELECT 1 FROM shop_autopay a WHERE a.salon=t.salon AND a.state IN ('active','authenticated'))`);
      for (const row of due)
        await this.once(
          row.salon,
          row.id,
          "renewal:" + row.ends + ":" + row.days,
          () =>
            this.auth.sendEmail(
              row.email,
              "Halo subscription reminder",
              "<p>Your subscription term ends on " +
                row.ends +
                ' (India time).</p><p><a href="' +
                this.auth.webOrigin(UserRole.ADMIN) +
                '/subscriptions">Review renewal options</a></p>',
            ),
        );
    }
    if (
      !this.whatsapp.isConfigured() ||
      !process.env.WHATSAPP_RETURN_TEMPLATE ||
      process.env.REBOOKING_ENABLED !== "true"
    )
      return;
    const visits = await this.db
      .query(`SELECT s.id AS salon,s.name,u.id,u.phone,max(a.date) AS last
 FROM appointments a JOIN users u ON a."customerId"=u.id JOIN salons s ON s.id=a."salonId"
 WHERE s.active AND u.active AND u."waConsent" IS NOT NULL AND u."waPhone"=u.phone AND u."emailVerified" AND u.phone IS NOT NULL AND u.email LIKE 'phone-%@users.halo.local'
 AND u."notificationPreferences"->>'rebooking'='true' AND u."notificationPreferences"->>'whatsapp'='true'
 AND a.status='Completed' AND NOT EXISTS(SELECT 1 FROM appointments n WHERE n."salonId"=s.id AND n."customerId"=u.id AND n.status IN ('Requested','Confirmed') AND n.date>=${day}::text)
 GROUP BY s.id,u.id HAVING max(a.date)=(${day}-30)::text`);
    for (const row of visits)
      if((await settings(this.db.manager,row.salon)).whatsapp&&await allowed(this.db,row.salon,"whatsapp"))await this.once(row.salon, row.id, "return:" + row.last, async () => { await reserve(this.db.manager,"whatsapp");return this.whatsapp.sendAppointmentTemplate(
          row.phone,
          [row.name],
          process.env.WHATSAPP_RETURN_TEMPLATE,
        )},
      );
  }
}
