import { useQuestion } from "../components/ActionDialog";
import { ShellTitle } from "../components/ShellTitle";
import { pdf } from "../documents";
import { termDoc } from "../../../halo-documents";
import { FileText, Printer, ReceiptText } from "lucide-react";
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
const dateLabel = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
});
const monthLabel = new Intl.DateTimeFormat("en-IN", {
  month: "long", year: "numeric", timeZone: "Asia/Kolkata",
});
const money = (value: number) =>
  value.toLocaleString("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  });
export function Subscriptions({ platform }: { platform: boolean }) {
  const ask = useQuestion();
  const [data, setData] = useState<Statement>();
  const [salon, select] = useState("");
  const [plan, choose] = useState("");
  const [cycle, setCycle] = useState<"" | "trial" | "monthly" | "annual">("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, edit] = useState<Plan>();
  const [filter, show] = useState("");
  const [section, navigate] = useState("Coverage");
  const [planFilter, filterPlan] = useState("");
  const [month, setMonth] = useState("");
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
      choose("");
      setCycle("");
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
  const price = !cycle ? undefined : cycle === "trial" ? 0 : selected?.[cycle];
  const receipts = history.filter((r) => (!salon || r.salon === salon) && (!month || r.starts.startsWith(month)));
  const months = [...new Set(history.filter(row => !salon || row.salon === salon)
    .map(row => row.starts.slice(0, 7)))].sort().reverse();
  const active = salons.filter((s) => s.active && s.status === "Active");
  const recurring = active.reduce(
    (sum, s) => sum + s.amount / (s.cycle === "annual" ? 12 : 1),
    0,
  );
  return (
    <section className="page halo-operations-billing">
      <ShellTitle eyebrow={platform ? "Platform admin" : "Salon admin"} title={platform ? "Subscriptions" : "My subscription"}
        copy={section === "Statements" ? "View subscription history and print or save a statement for each term." : "Coverage ends at the start of the date shown, India time. After the grace period, new bookings pause. Existing appointments remain accessible."}/>
      <nav className="halo-operations-tabs" aria-label="Billing">
        {["Coverage", platform ? "Plans" : "Manage renewal", "Statements"].map(name =>
          <button key={name} aria-pressed={section === name} onClick={() => navigate(name)}>{name}</button>)}
      </nav>
      <span role="status">{message}</span>
      {!platform && <div className="halo-operations-box panel" hidden={section !== "Manage renewal"}><Renew plans={plans}/>
        <p>Use Help → Plans to review limits and request an upgrade or downgrade. For automatic billing, stop the old renewal before authorizing the new plan. Paid coverage is preserved.</p>
      </div>}
      {platform && (
        <>
          <div className="halo-operations-stats" hidden={section !== "Coverage"}>
            {[
              ["Active plans", active.length],
              ["Trials", salons.filter((s) => s.status === "Trial").length],
              ["Monthly equivalent", money(recurring)],
              [
                "Total recorded",
                money(history.reduce((s, r) => s + r.amount, 0)),
              ],
            ].map(([label, value]) => (
              <article className="panel" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </article>
            ))}
          </div>
          <section hidden={section !== "Plans"} className="halo-operations-box">
            <h2>Plan catalogue</h2>
            <div className="halo-operations-grid">
              {plans.map(p => <button className="panel halo-operations-provider" key={p.name} aria-pressed={editing?.name === p.name} onClick={() => edit(p)}>
                <b>{p.name} · {p.enabled ? "Available" : "Disabled"}</b>
                <span>{money(p.monthly)} / month · {money(p.annual)} / year</span>
                <strong>Edit plan</strong>
              </button>)}
            </div>
            <form className="panel halo-operations-form"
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
              <h3>{editing ? "Edit " + editing.name : "Create plan"}</h3>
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
          </section>
        </>
      )}
      <section className="panel halo-operations-box" hidden={section !== "Coverage"}>
        {platform && <div className="halo-operations-tools">
          <label>Find a salon<input type="search" placeholder="Name, status or code" onChange={e => show(e.target.value.toLowerCase())}/></label>
          <label>Plan<select value={planFilter} onChange={e => filterPlan(e.target.value)}>
            <option value="">All plans</option>{plans.map(p => <option key={p.name}>{p.name}</option>)}
          </select></label>
        </div>}
        {platform ? <div className="halo-operations-scroll"><table>
          <thead><tr><th>Salon</th><th>Plan</th><th>Status</th><th>Ends</th><th>Subscription</th></tr></thead>
          <tbody>{salons.filter(s => (!planFilter || planFilter === s.plan) &&
            [s.name,s.tenantCode,s.status].join(" ").toLowerCase().includes(filter)).map(s =>
            <tr key={s.id}><td><b>{s.name}</b><small>{s.tenantCode}</small></td>
              <td>{s.plan || "Unassigned"}<small>{s.cycle}</small></td>
              <td><span className="halo-operations-tag">{s.active ? s.status : "Inactive"}</span></td>
              <td>{s.ends || "—"}{s.coveredUntil !== s.ends && <small>Renewed until {s.coveredUntil}</small>}</td>
              <td><button className="soft" aria-pressed={salon === s.id} onClick={() => {
                setMonth("");
                select(salon === s.id ? "" : s.id);
                if (salon !== s.id) requestAnimationFrame(() => document.getElementById("halo-operations-term")?.focus());
              }}>{salon === s.id ? "Show all" : "Manage"}</button></td>
            </tr>)}</tbody>
        </table></div> : salons.map(s => <div key={s.id} className="halo-operations-box">
          <h2>{s.name} · {s.tenantCode}</h2>
          <div className="halo-operations-grid">
            <article className="halo-operations-provider"><b>Current plan</b>{s.plan || "No subscription assigned"} · {s.active ? s.status : "Inactive"}</article>
            <article className="halo-operations-provider"><b>Billing cycle</b>{s.cycle || "—"} {s.plan && money(s.amount)}</article>
            <article className="halo-operations-provider"><b>Coverage ends</b>{s.ends || "—"}{s.coveredUntil !== s.ends && <small>Renewed until {s.coveredUntil}</small>}</article>
          </div>
        </div>)}
        {!salons.length && <p>No salons available.</p>}
        {platform && current && !current.active && <p>{current.name} is inactive. Statements are filtered to this salon.</p>}
      {platform && current?.active && (
        <form className="halo-operations-form" id="halo-operations-term" tabIndex={-1}
          key={salon}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              !selected ||
              price === undefined ||
              !(await ask({
                title: cycle === "trial" ? "Start a 14-day trial?" : "Record payment?",
                detail: current.name + " · " + plan + " · " + cycle + ". " +
                  (cycle === "trial" ? "" : "Confirm you received " + money(price) + ". ") +
                  "This records the term without charging a card.",
                action: cycle === "trial" ? "Start trial" : "Record payment",
              }))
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
              required value={cycle}
              onChange={(e) => setCycle(e.target.value as typeof cycle)}
            >
              <option value="" disabled>Choose term</option>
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
              placeholder="Grace days"
            />
          </label>
          {cycle && cycle !== "trial" && (
            <label>
              Payment reference
              <input name="reference" required pattern="[A-Za-z0-9_\-]{4,80}" />
            </label>
          )}
          <button disabled={!selected || !cycle || busy}>
            {!cycle || !selected ? "Record term" : cycle === "trial" ? "Start trial" : "Record " + money(price || 0)}
          </button>
        </form>
      )}
      </section>
      {platform && section === "Coverage" && <p>Use Help → Plans to review limits and request an upgrade or downgrade. For automatic billing, stop the old renewal before authorizing the new plan. Paid coverage is preserved.</p>}
      {section === "Statements" && (
        <section className="billing-statements" aria-label="Subscription statements">
          <div className="statement-summary">
            <div aria-live="polite">
              <span><ReceiptText size={18}/> Total recorded</span>
              <strong>{money(receipts.reduce((sum, row) => sum + row.amount, 0))}</strong>
              <small>{receipts.length} {receipts.length === 1 ? "statement" : "statements"} · {current?.name || (platform ? "All salons" : salons[0]?.name)}</small>
            </div>
            <div className="statement-filters">
              {platform && <label>Salon
                <select value={salon} onChange={event => { select(event.target.value); setMonth(""); }}>
                  <option value="">All salons</option>
                  {salons.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>}
              <label>Coverage starts in
                <select value={month} onChange={event => setMonth(event.target.value)}>
                  <option value="">All months</option>
                  {months.map(key => <option key={key} value={key}>{monthLabel.format(new Date(key + "-01"))}</option>)}
                </select>
              </label>
            </div>
          </div>
          <div className="statement-ledger">
            <h2>Statement history</h2>
            {!receipts.length && <p>No statements recorded for this selection.</p>}
            {receipts.map(row => {
              const name = salons.find(s => s.id === row.salon)?.name;
              return (
                <article key={row.id} className="statement-entry">
                  <div className="statement-plan">
                    <span><FileText size={21}/></span>
                    <div><strong>{platform ? name : row.plan}</strong>
                      <small>{platform && row.plan + " · "}{row.cycle}</small>
                    </div>
                  </div>
                  <div><small>Coverage period</small>
                    <b>{dateLabel.format(new Date(row.starts))} – {dateLabel.format(new Date(row.ends))}</b>
                  </div>
                  <div><small>Recorded {dateLabel.format(new Date(row.recorded))}</small>
                    <b>{row.reference || (row.cycle === "trial" ? "Free trial" : "No reference")}</b>
                  </div>
                  <strong className="statement-amount">{money(row.amount)}</strong>
                  <button onClick={() => pdf(termDoc(row, name), ask)}
                    aria-label={`Print or save PDF for ${name || row.plan}, ${row.starts}`}>
                    <Printer size={16}/> Print / save PDF
                  </button>
                </article>
              );
            })}
          </div>
          <p className="statement-note">Coverage ends at the start of the end date, India time.</p>
        </section>
      )}
    </section>
  );
}
