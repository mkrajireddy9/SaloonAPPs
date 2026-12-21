import { api } from "./config";
import { fields, totals, type Plan, type Counts } from "./catalog";
type Limits = Plan["limits"];
async function read(path: string): Promise<unknown> {
  try {
    const r = await fetch(api + path, {
      next: { revalidate: 120 },
      signal: AbortSignal.timeout(4500),
      redirect: "error",
    });
    if (r.ok) return await r.json();
  } catch {
    /* The site stays usable if the API is unavailable. */
  }
  return null;
}
const count = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
export async function loadSite() {
  const [prices, stats, features] = await Promise.all([
    read("/launch/pricing"),
    read("/launch/stats"),
    read("/auth/features"),
  ]);
  const plans: Plan[] | null = Array.isArray(prices)
    ? prices.flatMap((p) => {
        if (
          !p ||
          typeof p.name !== "string" ||
          !p.name.trim() ||
          !count(p.monthly) ||
          !count(p.annual)
        )
          return [];
        const limits: Limits = {};
        for (const key of Object.keys(fields) as (keyof Limits)[]) {
          const value = p.limits?.[key];
          if (
            key === "branches" || key === "staff"
              ? count(value)
              : typeof value === "boolean"
          )
            limits[key] = value;
        }
        return [{ name: p.name, monthly: p.monthly, annual: p.annual, limits }];
      })
    : null;
  const counts = {} as Counts;
  const valid =
    stats &&
    typeof stats === "object" &&
    (Object.keys(totals) as (keyof Counts)[]).every((k) => {
      const value = (stats as Counts)[k];
      if (!count(value)) return false;
      counts[k] = value;
      return true;
    });
  const ai =
    !!features &&
    typeof features === "object" &&
    "ai" in features &&
    features.ai === true;
  return { plans, counts: valid ? counts : null, ai };
}
