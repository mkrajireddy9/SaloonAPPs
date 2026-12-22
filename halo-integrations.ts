export type Options = Record<string, boolean | number>;
export type Overview = {
  config: Options;
  mock?: boolean;
  ready?: Record<string, boolean>;
  usage: Array<{ channel: string; total: number; cost?: number }>;
  history: Array<{
    channel: string;
    status: string;
    outcome: string;
    event: string;
    createdAt: string;
  }>;
  bytes: number;
  credits?: number | null;
  prices?: Record<string, number | null>;
};
export const labels: Record<string, string> = {
  bookings: "WhatsApp booking confirmations",
  reminders: "WhatsApp reminders",
  changes: "WhatsApp changes and cancellations",
  payments: "WhatsApp payment confirmations",
  push: "Push notifications",
  emailOtp: "Email sign-in codes",
  smsOtp: "SMS sign-in codes",
  whatsapp: "Transactional WhatsApp",
  email: "Booking emails",
  waBudget: "WhatsApp monthly cap (₹)",
  smsBudget: "SMS monthly cap (₹)",
  mailLimit: "Emails per month (max 3,000)",
  storageMb: "Total storage (MB)",
  salonMb: "Storage per salon (MB)",
};
export function overview(data: Overview) {
  return [
    ...(data.mock ? ["Development simulation. No outbound messages."] : []),
    ...Object.entries(data.ready || {}).map(
      ([k, v]) => k + " · " + (v ? "configured" : "unavailable"),
    ),
    ...Object.entries(data.prices || {}).map(
      ([k, v]) =>
        k + " · " + (v ? "₹" + v / 100 + " per attempt" : "no rate set"),
    ),
    "Storage · " + (data.bytes / 1000000).toFixed(2) + " MB",
    ...(data.ready
      ? [
          "Cloudinary credits · " +
            (data.credits == null
              ? "unavailable"
              : data.credits + " / 25 on Free"),
        ]
      : []),
    ...data.usage.map(
      (u) =>
        u.channel +
        " · " +
        u.total +
        (u.cost == null
          ? " queued"
          : " attempts · ₹" + u.cost.toFixed(2) + " estimated"),
    ),
  ];
}
