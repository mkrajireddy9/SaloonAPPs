function site(value: string) {
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "Use an HTTP(S) base URL without credentials, query or fragment",
    );
  }
  return url.href.replace(/\/$/, "");
}
export const origin = site(
  process.env.HALO_SITE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    "http://localhost:5183",
);
const customer = site(process.env.HALO_CUSTOMER_URL || "http://localhost:5180");
const salon = site(process.env.HALO_SALON_URL || "http://localhost:5181");
export const links = {
  customer,
  salon,
  partner: salon + "/?register=1",
  demo: salon + "/pricing#demo",
  privacy: customer + "/privacy-policy",
  terms: customer + "/terms",
};
export const api = site(process.env.HALO_API_URL || "http://localhost:3000");
export const recommended = process.env.HALO_RECOMMENDED_PLAN ?? "Professional";
