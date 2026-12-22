import { EntityManager } from "typeorm";
import { ServiceUnavailableException } from "@nestjs/common";
const env = process.env;
export const mock = () =>
  env.NODE_ENV === "development" &&
  env.INTEGRATIONS_MOCK === "true" &&
  !env.RENDER;
export const defaults = {
  push: true,
  emailOtp: true,
  smsOtp: false,
  whatsapp: false,
  waBudget: 0,
  smsBudget: 0,
  mailLimit: 3000,
  storageMb: 500,
  salonMb: 50,
};
export const localDefaults = {
  whatsapp: false,
  push: true,
  email: true,
  bookings: true,
  reminders: true,
  changes: true,
  payments: true,
};
export const prices = () => ({
  whatsapp: Number(env.WHATSAPP_MAX_PAISE),
  sms: Number(env.SMS_MAX_PAISE),
});
export function ready() {
  const fake = mock();
  return {
    email:
      fake ||
      (env.EMAIL_DISABLED !== "true" &&
        !!(env.RESEND_API_KEY && env.EMAIL_FROM)),
    google: !!(env.GOOGLE_CLIENT_IDS || env.GOOGLE_CLIENT_ID),
    cloudinary: !!(
      env.MEDIA_STORAGE === "cloudinary" &&
      env.CLOUDINARY_CLOUD_NAME &&
      env.CLOUDINARY_API_KEY &&
      env.CLOUDINARY_API_SECRET
    ),
    whatsapp:
      fake ||
      !!(
        env.WHATSAPP_ENABLED === "true" &&
        env.WHATSAPP_ACCESS_TOKEN &&
        env.WHATSAPP_PHONE_NUMBER_ID &&
        env.WHATSAPP_VERIFY_TOKEN &&
        env.WHATSAPP_APP_SECRET &&
        prices().whatsapp > 0
      ),
    sms:
      !fake &&
      env.SMS_OTP_ENABLED === "true" &&
      !!(
        env.TWILIO_ACCOUNT_SID &&
        env.TWILIO_AUTH_TOKEN &&
        env.TWILIO_VERIFY_SERVICE_SID &&
        prices().sms > 0
      ),
    push: env.PUSH_ENABLED !== "false",
  };
}
export async function settings(db: EntityManager, scope = "platform") {
  const [row] = await db.query(
    "SELECT config FROM integration_settings WHERE scope=$1",
    [scope],
  );
  return {
    ...(scope === "platform" ? defaults : localDefaults),
    ...row?.config,
  };
}
export const month =
  "date_trunc('month',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'";
// Serialize concurrent allocations before reading totals. Unknown outcomes still consume budget.
export async function reserve(
  db: EntityManager,
  channel: "whatsapp" | "sms" | "email" | "push",
  count = 1,
) {
  return db.transaction(async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(2260001)");
    const config = await settings(tx);
    const paid = channel === "whatsapp" || channel === "sms";
    const unit = paid ? prices()[channel] : 0;
    const cap = channel === "whatsapp" ? config.waBudget : config.smsBudget;
    const [usage] = await tx.query(
      `SELECT coalesce(sum(cost) FILTER (WHERE created>=${month}),0)::bigint spent,count(*) FILTER (WHERE created>=${month})::int total,
 count(*) FILTER(WHERE created>=now()-interval '24 hours')::int recent FROM provider_usage WHERE channel=$1 AND created>=least(${month},now()-interval '24 hours')`,
      [channel],
    );
    if (
      !ready()[channel] ||
      (channel === "sms" && !config.smsOtp) ||
      (channel === "whatsapp" && !config.whatsapp) ||
      (channel === "push" && !config.push) ||
      (paid &&
        !mock() &&
        (!Number.isSafeInteger(unit) ||
          unit < 1 ||
          Number(usage.spent) + unit * count > cap * 100)) ||
      (channel === "email" &&
        (usage.total + count > Math.min(config.mailLimit, 3000) ||
          usage.recent + count > 100))
    )
      throw new ServiceUnavailableException(
        "Provider unavailable or pilot limit reached",
      );
    await tx.query(
      "INSERT INTO provider_usage(channel,cost) SELECT $1,$2 FROM generate_series(1,$3::int)",
      [channel, mock() ? 0 : unit, count],
    );
  });
}
export interface MailProvider {
  send(to: string, subject: string, html: string, id?: string): Promise<string>;
}
export class ResendMail implements MailProvider {
  async send(to: string, subject: string, html: string, id?: string) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(12000),
      headers: {
        authorization: "Bearer " + env.RESEND_API_KEY,
        "content-type": "application/json",
        ...(id ? { "Idempotency-Key": id } : {}),
      },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, html }),
    });
    if (!response.ok) {
      const details = await response.text();
      throw new Error(
        `Resend API error (${response.status}): ${details.slice(0, 1000)}`,
      );
    }
    const body = await response.json();
    if (!body.id) throw Error("Invalid mail response");
    return String(body.id);
  }
}
export async function mail(
  db: EntityManager,
  to: string,
  subject: string,
  html: string,
  id?: string,
  provider: MailProvider = new ResendMail(),
) {
  await reserve(db, "email");
  if (mock()) return "mock-email-" + (id || Date.now());
  return provider.send(to, subject, html, id);
}
