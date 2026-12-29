import { useQuestion } from "../components/ActionDialog";
import { useEffect, useState } from "react";
import { request } from "../api";
type Worker = {
  name: string;
  email: string;
  id: string;
  enabled: boolean;
  job: string;
  completed: number;
  collected: string;
  commission: number;
  clockedIn?: string;
};
export function Team() {
  const ask = useQuestion();
  const [rows, set] = useState<Worker[]>([]);
  const [search, setSearch] = useState("");
  const [loaded, setLoaded] = useState(false);
  const members = rows.filter(w =>
    [w.name, w.email, w.job].some(value => value.toLowerCase().includes(search.trim().toLowerCase()))
  );
  const [msg, say] = useState("");
  const [busy, lock] = useState(false);
  const reload = () => request<Worker[]>("/team").then(result => { set(result); setLoaded(true); });
  useEffect(() => {
    void reload().catch(() => say("Unable to load staff."));
  }, []);
  const change = async (path: string, body: unknown) => {
    lock(true);
    try {
      await request("/team" + path, {
        method: "POST",
        body: JSON.stringify(body),
      });
      say(
        path
          ? "Access revoked."
          : "Staff access enabled. Share the staff sign-in page and your salon code.",
      );
      await reload();
    } catch {
      say("Check the email, configured stylist name and connection.");
    } finally {
      lock(false);
    }
  };
  return (
    <section className="business-page halo-studio-team">
      <header className="halo-studio-heading"><div>
      <h1>Team access</h1>
      <p>
        Stylists see bookings assigned to their exact stylist name. Reception
        can manage appointments across this salon.
      </p>
      </div>
      <a href="/team" target="_blank" rel="noreferrer">
        Staff sign-in page
      </a>
      </header>
      <div className="halo-studio-team-layout">
      <aside>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void change("", {
            ...Object.fromEntries(f),
            commission: Number(f.get("commission")),
          });
        }}
      >
        <h2>Enable staff access</h2>
        <label>
          Name
          <input name="name" placeholder="Full name" required />
        </label>
        <label>
          Work email
          <input type="email" required name="email" placeholder="Work email" />
        </label>
        <label>
          Access
          <select name="job" defaultValue="" required>
            <option value="" disabled>Choose access</option>
            <option value="stylist">Stylist</option>
            <option value="reception">Reception</option>
          </select>
        </label>
        <label>
          Commission %
          <input
            type="number"
            name="commission"
            placeholder="Commission %"
            min={0}
            max={100}
            required
          />
        </label>
        <button disabled={busy}>Enable access</button>
      </form>
      <p role="status">{msg}</p>
      </aside>
      <section className="halo-studio-stack">
        <div className="panel halo-studio-tools">
          <input type="search" aria-label="Find staff" placeholder="Search name, email or role"
            value={search} onChange={e => setSearch(e.target.value)} />
          <span className="halo-studio-pill">{rows.filter(w => w.enabled && w.clockedIn).length} on shift</span>
        </div>
        {!loaded && !msg && <p role="status">Loading team…</p>}
        {loaded && !members.length && <p className="panel halo-studio-empty">{rows.length ? "No matching staff." : "No team members yet."}</p>}
        <div className="halo-studio-cards">
        {members.map((w) => (
          <article key={w.id}>
            <div className="halo-studio-heading">
            <span className="halo-studio-initial">{w.name.slice(0,1).toUpperCase()}</span>
            <small className="halo-studio-pill">
              {w.job} ·{" "}
              {!w.enabled ? "Revoked" : w.clockedIn ? "On shift" : "Off shift"}
            </small>
            </div>
            <h2>{w.name}</h2>
            <p>{w.email}</p>
            {w.job === "stylist" && (
              <p>
                {w.completed} completed · ₹{w.collected} collected · ₹
                {((Number(w.collected) * w.commission) / 100).toFixed(2)}{" "}
                estimated commission at {w.commission}% on all paid visits under
                this stylist name
              </p>
            )}
            {w.enabled && (
              <button
                disabled={busy}
                onClick={async () => {
                  if (await ask({ title: "Revoke access?", detail: w.name + " will lose staff access immediately.", action: "Revoke access", danger: true }))
                    void change("/" + w.id + "/revoke", {});
                }}
              >
                Revoke access
              </button>
            )}
          </article>
        ))}
        </div>
      </section>
      </div>
    </section>
  );
}
