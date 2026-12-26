import {pdf} from "../documents";import {termDoc} from "../../../halo-documents"
import {Renew} from "./Renew";
import { useEffect, useState } from "react";
import { request } from "../api";

type Plan = { name: string; monthly: number; annual: number; enabled: boolean };
type Studio = {
  id: string;
  name: string;
  tenantCode: string;
  active: boolean;
  plan: string | null;
  ends: string | null;
  coveredUntil: string | null;
  status: string;
  cycle: string;
  amount: number;
};
type Receipt = {
  id: string;
  salon: string;
  plan: string;
  cycle: string;
  amount: number;
  reference: string | null;
  starts: string;
  ends: string;
  recorded: string;
};
type Statement = { salons: Studio[]; plans: Plan[]; history: Receipt[] };
const money = (value: number) =>
  value.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
export function Subscriptions({ platform }: { platform: boolean }) {
  const [data, setData] = useState<Statement>();
  const [salon, select] = useState("");
  const [plan, choose] = useState("");
  const [cycle, setCycle] = useState<"trial" | "monthly" | "annual">("trial");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, edit] = useState<Plan>();
  const [filter, show] = useState("");
  const reload = async () =>
    setData(await request<Statement>("/subscriptions"));
  useEffect(() => {
    void reload().catch(() => setMessage("Unable to load subscriptions."));
  }, []);
  async function post(route: string, body: unknown) {
    if (busy) return;
    setBusy(true);
    try {
      await request("/subscriptions/" + route, {
        method: "POST",
        body: JSON.stringify(body),
      });
      setMessage("Saved.");
      edit(undefined);
      select("");
      await reload().catch(() =>
        setMessage("Saved. Refresh to see the new statement."),
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Please retry.");
    } finally {
      setBusy(false);
    }
  }
  if (!data) return <p role="status">{message || "Loading subscriptions…"}</p>;
  const { plans, salons, history } = data;
  const current = salons.find((s) => s.id === salon);
  const selected = plans.find((p) => p.name === plan && p.enabled);
  const price = cycle === "trial" ? 0 : selected?.[cycle];
  const receipts = history.filter((r) => !salon || r.salon === salon);
  const active = salons.filter((s) => s.active && s.status === "Active");
  const recurring = active.reduce(
    (sum, s) => sum + s.amount / (s.cycle === "annual" ? 12 : 1),
    0,
  );
  return (
    <section className="business-page premium-screen premium-subscriptions-screen">
      <h1>{platform ? "Salon subscriptions" : "My subscription"}</h1>
      <p>
        Coverage ends at the start of the date shown, India time. An expired
        subscription pauses new bookings after the grace period. Existing
        appointments remain accessible.
      </p>
      <p role="status">{message}</p>
      {!platform&&<Renew plans={plans}/>}
      {platform && (
        <>
          <div className="business-grid subscription-metrics subscription-metrics-modern">
            {[
              ["Active plans", active.length],
              ["Trials", salons.filter((s) => s.status === "Trial").length],
              ["Monthly equivalent", money(recurring)],
              [
                "Total recorded",
                money(history.reduce((s, r) => s + r.amount, 0)),
              ],
            ].map(([label, value]) => (
              <article key={label}>
                <small>{label}</small>
                <h2>{value}</h2>
              </article>
            ))}
          </div>
          <details open={!plans.length}>
            <summary>Manage plans</summary>
            <div className="business-grid">
              {plans.map((p) => (
                <button key={p.name} onClick={() => edit(p)}>
                  {p.name} · {money(p.monthly)} / month · {money(p.annual)} /
                  year {p.enabled ? "" : "(disabled)"}
                </button>
              ))}
            </div>
            <form
              key={editing?.name || "new"}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void post("plans", {
                  name: f.get("name"),
                  monthly: Number(f.get("monthly")),
                  annual: Number(f.get("annual")),
                  enabled: f.has("enabled"),
                });
              }}
            >
              <label>
                Plan name
                <input
                  name="name"
                  required
                  pattern="[A-Za-z][A-Za-z0-9 \-]{1,39}"
                  defaultValue={editing?.name}
                  readOnly={!!editing}
                />
              </label>
              <label>
                Monthly ₹
                <input
                  type="number"
                  min={1}
                  name="monthly"
                  required
                  defaultValue={editing?.monthly}
                />
              </label>
              <label>
                Annual ₹
                <input
                  type="number"
                  min={1}
                  name="annual"
                  required
                  defaultValue={editing?.annual}
                />
              </label>
              <label>
                Available
                <input
                  name="enabled"
                  type="checkbox"
                  defaultChecked={editing?.enabled ?? true}
                />
              </label>
              <button disabled={busy}>Save plan</button>
              {editing && (
                <button type="button" onClick={() => edit(undefined)}>
                  Cancel
                </button>
              )}
            </form>
          </details>
          <label>
            Find a salon
            <input
              type="search"
              placeholder="Name, status or code"
              onChange={(e) => show(e.target.value.toLowerCase())}
            />
          </label>
        </>
      )}
      <div className="business-grid subscription-salon-grid">
        {salons
          .filter((s) =>
            [s.name, s.tenantCode, s.status]
              .join(" ")
              .toLowerCase()
              .includes(filter),
          )
          .map((s) => (
            <article key={s.id} className="subscription-salon-card">
              <small>
                {s.tenantCode} · {s.active ? s.status : "Inactive"}
              </small>
              <h3>{s.name}</h3>
              <p>
                {s.plan || "No subscription assigned"}{" "}
                {s.ends && " · ends " + s.ends}
              </p>
              {s.coveredUntil !== s.ends && (
                <p>Renewed until {s.coveredUntil}</p>
              )}
              {platform && (
                <button
                  aria-pressed={salon === s.id}
                  onClick={() => select(salon === s.id ? "" : s.id)}
                >
                  {salon === s.id ? "Show all" : "Manage"}
                </button>
              )}
            </article>
          ))}
      </div>
      {platform && current?.active && (
        <form className="subscription-term-form"
          key={salon}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              !selected ||
              price === undefined ||
              !window.confirm(
                (cycle === "trial"
                  ? "Start a 14-day trial"
                  : "Confirm payment already received of " + money(price)) +
                  " for " +
                  current.name +
                  "? This records a term without charging a card.",
              )
            )
              return;
            void post("terms", {
              id: crypto.randomUUID(),
              salon,
              plan,
              cycle,
              amount: price,
              grace: Number(f.get("grace")),
              reference: f.get("reference"),
            });
          }}
        >
          <h3>{current.name}</h3>
          <label>
            Plan
            <select
              required
              value={plan}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Choose plan</option>
              {plans
                .filter((p) => p.enabled)
                .map((p) => (
                  <option key={p.name}>{p.name}</option>
                ))}
            </select>
          </label>
          <label>
            Term
            <select
              value={cycle}
              onChange={(e) => setCycle(e.target.value as typeof cycle)}
            >
              <option value="trial">14-day trial</option>
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
            </select>
          </label>
          <label>
            Grace days
            <input
              type="number"
              name="grace"
              required
              min={0}
              max={30}
              defaultValue={3}
            />
          </label>
          {cycle !== "trial" && (
            <label>
              Payment reference
              <input name="reference" required pattern="[A-Za-z0-9_\-]{4,80}" />
            </label>
          )}
          <button disabled={!selected || busy}>
            {cycle === "trial" ? "Start trial" : "Record " + money(price || 0)}
          </button>
        </form>
      )}
      <p>Use Help → Plans to review limits and request an upgrade or downgrade. For automatic billing, stop the old renewal before authorizing the new plan. Paid coverage is preserved.</p>
      <div className="subscription-statement-heading">
        <div><span className="eyebrow">FINANCIAL RECORD</span><h2>Statement {current?.name || "Overview"}</h2></div>
        <span>{receipts.length} {receipts.length === 1 ? "entry" : "entries"}</span>
      </div>
      {!receipts.length && <p>No terms recorded.</p>}
      {receipts.map((r) => (
        <article key={r.id} className="subscription-receipt">
          <button onClick={()=>pdf(termDoc(r,salons.find(s=>s.id===r.salon)?.name))}>Print / save PDF</button>
          <strong>
            {money(r.amount)} · {r.plan} · {r.cycle}
          </strong>{" "}
          · {salons.find((s) => s.id === r.salon)?.name}
          <p>
            {r.starts} to {r.ends} · {r.reference || "Trial"} · Recorded{" "}
            {new Date(r.recorded).toLocaleDateString("en-IN")}
          </p>
        </article>
      ))}
    </section>
  );
}
