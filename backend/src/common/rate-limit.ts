import { createHash } from "crypto";

type Query = (sql: string, parameters: unknown[]) => Promise<any>;
export async function sharedRateLimit(query: Query, key: string, maximum: number, windowMs: number) {
  const hashedKey = createHash("sha256").update(key).digest("hex");
  const [bucket] = await query(`INSERT INTO "request_rate_limits" ("key", "count", "expiresAt") VALUES ($1, 1, now() + $2 * interval '1 millisecond')
    ON CONFLICT ("key") DO UPDATE SET
    "count" = CASE WHEN "request_rate_limits"."expiresAt" <= now() THEN 1 ELSE "request_rate_limits"."count" + 1 END,
    "expiresAt" = CASE WHEN "request_rate_limits"."expiresAt" <= now() THEN now() + $2 * interval '1 millisecond' ELSE "request_rate_limits"."expiresAt" END
    RETURNING "count", "expiresAt"`, [hashedKey, windowMs]);
  return { allowed: Number(bucket.count) <= maximum, remaining: Math.max(0, maximum - Number(bucket.count)), retryAfter: Math.max(1, Math.ceil((new Date(bucket.expiresAt).getTime() - Date.now()) / 1000)) };
}
