import { ConflictException, ForbiddenException } from "@nestjs/common";
import { DataSource, EntityManager } from "typeorm";
import { randomUUID } from "crypto";
export async function startTrial(
  m: EntityManager,
  id: string,
  operator: string,
) {
  const [plan] = await m.query(
    "SELECT name FROM halo_plans WHERE enabled ORDER BY (name='Professional') DESC,monthly LIMIT 1 FOR SHARE",
  );
  if (!plan)
    throw new ConflictException(
      "Enable a subscription plan before onboarding a salon",
    );
  await m.query(
    `INSERT INTO halo_terms(id,salon,plan,cycle,amount,operator,grace,starts,ends)
 SELECT $1,$2,$3,'trial',0,$4,0,d,d+14 FROM (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date d) t WHERE NOT EXISTS(SELECT 1 FROM halo_terms WHERE salon=$2)`,
    [randomUUID(), id, plan.name, operator],
  );
}
type Db = DataSource | EntityManager;
// Existing plans without limits keep their previous access until configured.
export async function access(db: Db, id?: string | null) {
  if (!id) return;
  const [current] = await db.query(
    `SELECT t.status,t.plan AS name,l.* FROM halo_current_terms t LEFT JOIN halo_limits l ON l.plan=t.plan WHERE salon=$1`,
    [id],
  );
  return current;
}
export async function allowed(
  db: Db,
  id: string | undefined | null,
  key: string,
) {
  const tier = await access(db, id);
  return tier?.status !== "Expired" && tier?.[key] !== false;
}
export async function requireFeature(
  db: Db,
  id: string | undefined | null,
  key: string,
) {
  if (!id || !(await allowed(db, id, key)))
    throw new ForbiddenException(
      "Your subscription does not include " + key + ". Review My subscription.",
    );
}
// Call under the salon row lock. Reserve capacity for scheduled downgrades too.
export async function capacity(
  m: EntityManager,
  id: string,
  options: { plan?: string; branches?: number; invite?: boolean },
) {
  const [r] = await m.query(
    `SELECT jsonb_array_length(s.branches) AS used,
 (SELECT count(*)::int FROM halo_team WHERE salon=s.id AND enabled) AS employees,
 min(l.branches) AS branches,min(l.staff) AS staff FROM salons s LEFT JOIN halo_limits l ON
 l.plan=$2 OR ($2 IS NULL AND (l.plan IN (SELECT plan FROM halo_current_terms WHERE salon=$1 UNION SELECT plan FROM halo_terms WHERE salon=$1 AND ends>(now() AT TIME ZONE 'Asia/Kolkata')::date UNION SELECT plan FROM halo_changes WHERE salon=$1 AND state='requested' UNION SELECT plan FROM shop_autopay WHERE salon=$1 AND state NOT IN ('cancelled','completed','expired','failed'))))
 WHERE s.id=$1 GROUP BY s.id`,
    [id, options.plan || null],
  );
  if (!r) throw new ForbiddenException();
  if (!options.plan && (options.invite || (options.branches ?? 0) > r.used))
    await requireFeature(m, id, "capacity");
  if (
    r.branches != null &&
    ((options.branches ?? r.used) > r.branches ||
      r.employees + Number(!!options.invite) > r.staff)
  )
    throw new ConflictException(
      "Plan limit: " +
        r.branches +
        " branches and " +
        r.staff +
        " staff. Reduce usage or select another plan.",
    );
}
