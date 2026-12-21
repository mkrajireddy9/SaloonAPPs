export const fields = {
  branches: "Branches",
  staff: "Staff accounts",
  memberships: "Memberships",
  reports: "Advanced reports",
  branding: "Custom branding",
  whatsapp: "WhatsApp automation",
  ai: "AI Studio access",
};
type Limits = Partial<Record<keyof typeof fields, boolean | number>>;
export type Plan = {
  name: string;
  monthly: number;
  annual: number;
  limits: Limits;
};
export const totals = {
  customers: "Registered customers",
  partners: "Salon partners",
  appointments: "Bookings made",
  active: "Active salons",
};
export type Counts = Record<keyof typeof totals, number>;
