import { settings, ready, mail, mock, reserve } from "../common/integrations";
import { allowed } from "../business/limits";
import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { User, UserRole } from "../auth/user.entity";
import { Appointment } from "../appointments/appointment.entity";
import { Notification, NotificationChannel } from "./notification.entity";
import { Salon } from "../salon/salon.entity";
import { WhatsAppService } from "./whatsapp.service";

import { MobilePushService } from "./mobile-push.service";
import { PushService } from "./push.service";

@Injectable()
export class NotificationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationService.name);
  constructor(
    @InjectRepository(Notification)
    private readonly repo: Repository<Notification>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Salon) private readonly salons: Repository<Salon>,
    private readonly whatsapp: WhatsAppService,
    private readonly mobilePush: MobilePushService,
    private readonly webPush: PushService,
  ) {}

  private readonly pending = new Set<Promise<unknown>>();
  private track(work: Promise<unknown>) {
    this.pending.add(work);
    void work.then(
      () => this.pending.delete(work),
      () => this.pending.delete(work),
    );
  }
  async retryDue() {
    await this.mobilePush.processReceipts();
    await this.repo.query(
      `UPDATE notifications SET status='Failed',"lastError"='Retry limit reached' WHERE status='Queued' AND attempts>="maxAttempts" AND lease<now()`,
    );
    await this.repo.query(
      "DELETE FROM paid_alerts a WHERE NOT EXISTS(SELECT 1 FROM payments p WHERE p.id=a.payment AND p.status='Paid')",
    );
    const paid = await this.repo.query(
      "SELECT a.* FROM paid_alerts a JOIN payments p ON p.id=a.payment AND p.status='Paid' LIMIT 50",
    );
    for (const row of paid) {
      const a = await this.repo.manager
        .getRepository(Appointment)
        .createQueryBuilder("a")
        .where('a.id::text=:id AND a."salonId"=:salon', {
          id: row.appointment,
          salon: row.salon,
        })
        .getOne();
      if (a) await this.queueForAppointment(a, "payment.confirmed");
      await this.repo.query("DELETE FROM paid_alerts WHERE payment=$1", [
        row.payment,
      ]);
    }
    const due = await this.repo.query(
      `SELECT id FROM notifications WHERE status='Queued' AND attempts<"maxAttempts" AND (lease IS NULL OR lease<now()) AND "updatedAt"<now()-interval '1 minute' * (1+attempts*attempts) AND ("scheduledAt" IS NULL OR "scheduledAt"<=now()) ORDER BY "updatedAt" LIMIT 30`,
    );
    for (const row of due)
      await this.deliver(row.id).catch(() => this.logger.warn("Retry failed"));
  }
  private retryTimer?: NodeJS.Timeout;
  private reminderTimer?: NodeJS.Timeout;
  onModuleInit() {
    this.retryTimer = setInterval(
      () =>
        this.track(
          this.retryDue().catch(() => this.logger.warn("Retry sweep failed")),
        ),
      60000,
    );
    this.reminderTimer = setInterval(
      () =>
        this.track(
          this.queueUpcomingReminders().catch(() =>
            this.logger.warn("Reminder processing failed"),
          ),
        ),
      5 * 60 * 1000,
    );
  }
  async onModuleDestroy() {
    clearInterval(this.retryTimer);
    if (this.reminderTimer) clearInterval(this.reminderTimer);
    // Reminder jobs can enqueue further push work as they finish.
    while (this.pending.size) await Promise.allSettled([...this.pending]);
  }

  async queueForAppointment(a: Appointment, event: string) {
    const revision = a.updatedAt?.getTime() || 0;
    const key =
      event + "#" + (event === "payment.confirmed" ? "paid" : revision);
    const local = await settings(this.repo.manager, a.salonId);
    const config = await settings(this.repo.manager);
    const user = a.customerId
      ? await this.users.findOneBy({
          id: a.customerId,
          role: UserRole.USER,
          active: true,
        })
      : null;
    const prefs = user?.notificationPreferences;
    if (
      event.startsWith("appointment.reminder") &&
      prefs?.appointmentReminders === false
    )
      return [];
    const channels: NotificationChannel[] = [];
    if (config.push && local.push && ready().push) channels.push("push");
    if (
      user &&
      local.email &&
      prefs?.email !== false &&
      user.emailVerified &&
      !user.email.endsWith(".local") &&
      (mock() || process.env.EMAIL_REMINDERS_ENABLED === "true") &&
      ready().email
    )
      channels.push("email");
    if (
      config.whatsapp &&
      local.whatsapp &&
      this.selected(event, local) &&
      prefs?.whatsapp === true &&
      user?.phone &&
      this.whatsapp.isConfigured() &&
      this.template(event) &&
      (await allowed(this.repo.manager, a.salonId, "whatsapp"))
    )
      channels.push("whatsapp");
    const records: { id: string }[] = [];
    for (const channel of channels) {
      const rows = await this.repo.query(
        `INSERT INTO notifications("salonId","appointmentId","recipientEmail","recipientPhone",channel,event,payload)
      VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING RETURNING id`,
        [
          a.salonId,
          a.id,
          user?.email || "",
          channel === "whatsapp" ? user?.phone : null,
          channel,
          key,
          {
            date: a.date,
            time: a.time,
            status: a.status,
            customer: a.customerId,
          },
        ],
      );
      for (const row of rows) {
        records.push(row);
        this.track(
          this.deliver(row.id).catch(() =>
            this.logger.warn("Notification queued for recovery"),
          ),
        );
      }
    }
    return records;
  }
  private selected(event: string, local: Record<string, boolean>) {
    return event.startsWith("payment.")
      ? local.payments
      : event.includes("reminder")
        ? local.reminders
        : event.includes("rescheduled") || event.includes("cancelled")
          ? local.changes
          : local.bookings;
  }
  private template(event: string) {
    const key: Record<string, string> = {
      "appointment.created": "BOOKED",
      "appointment.confirmed": "CONFIRMED",
      "appointment.cancelled": "CANCELLED",
      "appointment.rescheduled": "RESCHEDULED",
      "appointment.reminder1h": "REMINDER",
      "appointment.reminder24h": "REMINDER",
      "payment.confirmed": "PAID",
    };
    const name = key[event.split("#")[0]];
    return name && (mock() ? name : process.env["WHATSAPP_TEMPLATE_" + name]);
  }
  private async dispatch(item: Notification) {
    const db = this.repo.manager;
    const event = item.event.split("#")[0];
    const local = await settings(db, item.salonId);
    const config = await settings(db);
    const legacy = process.env.NOTIFICATION_EMAIL_WEBHOOK_URL;
    if (!item.appointmentId && item.channel === "email" && legacy && !mock()) {
      const result = await fetch(legacy, {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        headers: {
          "content-type": "application/json",
          "Idempotency-Key": item.id,
        },
        body: JSON.stringify({
          to: item.recipientEmail,
          event,
          payload: item.payload,
        }),
      });
      if (!result.ok) throw Error("Delivery rejected");
      return item.id;
    }
    if (!item.appointmentId || !local[item.channel]) throw Error("Suppressed");
    const [row] = await db.query(
      `SELECT a.*,s.name,u.email,u.phone,u."emailVerified",u."waPhone",u."waConsent",u."notificationPreferences" AS prefs
    FROM appointments a JOIN salons s ON s.id=a."salonId" AND s.active LEFT JOIN users u ON u.id=a."customerId" AND u.active AND u.role='user'
    WHERE a.id=$1 AND a."salonId"=$2`,
      [item.appointmentId, item.salonId],
    );
    if (
      !row ||
      row.date !== item.payload.date ||
      row.time !== item.payload.time ||
      row.customerId !== item.payload.customer ||
      (event !== "payment.confirmed" && row.status !== item.payload.status) ||
      (event.includes("reminder") && row.prefs?.appointmentReminders === false)
    )
      throw Error("Suppressed");
    const reminder = event.includes("reminder");
    const title =
      event === "payment.confirmed"
        ? "Payment confirmed"
        : reminder
          ? "Appointment reminder"
          : "Appointment update";
    const message = "Open Halo to view your booking.";
    if (item.channel === "push") {
      if (!config.push || !ready().push) throw Error("Suppressed");
      const users =
        event === "appointment.created" ||
        event.includes("cancelled") ||
        event.includes("rescheduled") ||
        event.includes("completed") ||
        reminder
          ? await this.users.findBy({
              salonId: item.salonId,
              role: UserRole.ADMIN,
              active: true,
            })
          : [];
      const ids = users
        .filter((u) => u.notificationPreferences?.push !== false)
        .map((u) => u.id);
      if (row.email && row.prefs?.push !== false) ids.push(row.customerId);
      if (!ids.length) throw Error("Suppressed");
      const result = await this.mobilePush.notifyUsers({
        recipientUserIds: ids,
        salonId: item.salonId,
        notificationType: item.event,
        title,
        message,
        relatedEntityId: item.appointmentId,
        payload: {
          url: "/(tabs)/appointments",
          appointmentId: item.appointmentId,
          event,
        },
      });
      if (!mock())
        await Promise.allSettled(
          ids.map((id) =>
            this.webPush.send(id, title, message, "/appointments"),
          ),
        );
      return mock()
        ? "mock-" + item.id
        : result.sent
          ? "expo-" + item.id
          : "inbox-" + item.id;
    }
    if (
      !row.email ||
      row.email !== item.recipientEmail ||
      row.prefs?.[item.channel] === false
    )
      throw Error("Suppressed");
    if (item.channel === "email") {
      if (
        !row.emailVerified ||
        (!mock() && process.env.EMAIL_REMINDERS_ENABLED !== "true")
      )
        throw Error("Suppressed");
      return mail(
        db,
        row.email,
        title,
        "<p>" + title + ". " + message + "</p>",
        item.id,
      );
    }
    const template = this.template(event);
    if (
      !config.whatsapp ||
      !this.selected(event, local) ||
      !template ||
      !row.waConsent ||
      row.prefs?.whatsapp !== true ||
      !row.phone ||
      row.phone !== row.waPhone ||
      row.phone !== item.recipientPhone ||
      !(await allowed(db, item.salonId, "whatsapp"))
    )
      throw Error("Suppressed");
    await reserve(db, "whatsapp");
    // Persist before transport. A lost response cannot safely be replayed at Meta.
    const [claim] = await db.query(
      `WITH c AS (UPDATE notifications SET status='Failed',"lastError"='Delivery uncertain',"providerMessageId"='pending' WHERE id=$1 AND "providerMessageId" IS NULL RETURNING id) SELECT * FROM c`,
      [item.id],
    );
    if (!claim) throw Error("Suppressed");
    item.providerMessageId = "pending";
    try {
      const id = await this.whatsapp.sendAppointmentTemplate(
        row.phone,
        [row.name, row.service, row.date, row.time, row.stylist],
        template,
      );
      if (!id) throw Error("Missing provider ID");
      return id;
    } catch (err) {
      if (err instanceof Error && err.message === "Meta rate limited")
        item.providerMessageId = null;
      throw err;
    }
  }

  async list(email: string, isAdmin: boolean, salonId?: string) {
    return this.repo.find({
      where: isAdmin
        ? { salonId: salonId || undefined }
        : { recipientEmail: email },
      order: { createdAt: "DESC" },
      take: 100,
    });
  }
  async applyWhatsAppStatuses(
    statuses: Array<{ id?: string; status?: string }>,
  ) {
    for (const value of statuses) {
      const next = (
        {
          sent: "Sent",
          delivered: "Delivered",
          read: "Read",
          failed: "Failed",
        } as Record<string, string>
      )[String(value.status)];
      if (!value.id || !["Sent", "Delivered", "Read", "Failed"].includes(next))
        continue;
      await this.repo.query(
        `UPDATE notifications SET status=$2,"updatedAt"=now(),"lastError"=CASE WHEN $2='Failed' THEN 'Meta delivery failed' ELSE NULL END WHERE channel='whatsapp' AND "providerMessageId"=$1 AND (status='Sent' OR (status='Delivered' AND $2='Read'))`,
        [value.id, next],
      );
    }
  }
  async deliver(id: string, salonId?: string) {
    const item = await this.repo.findOneBy({
      id,
      ...(salonId ? { salonId } : {}),
    });
    if (!item) throw new NotFoundException();
    const [claimed] = await this.repo.query(
      `WITH c AS (UPDATE notifications SET lease=now()+interval '3 minutes',attempts=attempts+1 WHERE id=$1 AND (lease IS NULL OR lease<now()) AND (status='Queued' OR ($2 AND status='Failed')) AND attempts=$3 AND attempts<"maxAttempts" AND "providerMessageId" IS NULL RETURNING id) SELECT * FROM c`,
      [id, !!salonId, item.attempts],
    );
    if (!claimed) return item;
    item.attempts++;
    try {
      item.providerMessageId = await this.dispatch(item);
      item.status = "Sent";
      item.sentAt = new Date();
      item.lastError = null;
    } catch (e) {
      const suppressed = e instanceof Error && e.message === "Suppressed";
      item.status =
        suppressed ||
        item.providerMessageId ||
        item.attempts >= item.maxAttempts
          ? "Failed"
          : "Queued";
      item.lastError = suppressed
        ? "Preferences changed or booking outdated"
        : item.providerMessageId
          ? "Delivery uncertain"
          : "Provider unavailable or limit reached";
    }
    await this.repo.save(item);
    await this.repo.query("UPDATE notifications SET lease=null WHERE id=$1", [
      id,
    ]);
    return item;
  }

  private async queueUpcomingReminders() {
    const now = new Date();
    const timezone = process.env.SALON_TIMEZONE || "Asia/Kolkata";
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const value = (type: string) =>
      Number(parts.find((part) => part.type === type)?.value || 0);
    const currentMinutes = value("hour") * 60 + value("minute");
    const today = `${value("year")}-${String(value("month")).padStart(2, "0")}-${String(value("day")).padStart(2, "0")}`;
    const tomorrowDate = new Date(`${today}T12:00:00Z`);
    tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
    const tomorrow = tomorrowDate.toISOString().slice(0, 10);
    const appointments = await this.users.manager
      .getRepository(Appointment)
      .find({
        where: [
          { date: today, status: "Confirmed" },
          { date: tomorrow, status: "Confirmed" },
        ],
      });
    for (const appointment of appointments) {
      const match = String(appointment.time || "").match(
        /(\d{1,2}):(\d{2})\s*(AM|PM)?/i,
      );
      if (!match) continue;
      let hour = Number(match[1]);
      const minute = Number(match[2]);
      if (match[3]?.toUpperCase() === "PM" && hour < 12) hour += 12;
      if (match[3]?.toUpperCase() === "AM" && hour === 12) hour = 0;
      const appointmentMinutes = hour * 60 + minute;
      const minutesUntil =
        appointment.date === today
          ? appointmentMinutes - currentMinutes
          : appointmentMinutes - currentMinutes + 24 * 60;
      if (Math.abs(minutesUntil - 60) <= 5)
        await this.queueForAppointment(appointment, "appointment.reminder1h");
      if (Math.abs(minutesUntil - 24 * 60) <= 5)
        await this.queueForAppointment(appointment, "appointment.reminder24h");
    }
  }
}
