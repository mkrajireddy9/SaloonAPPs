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
  const [rows, set] = useState<Worker[]>([]);
  const [msg, say] = useState("");
  const [busy, lock] = useState(false);
  const reload = () => request<Worker[]>("/team").then(set);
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
    <section className="business-page premium-screen premium-team-screen">
      <h1>Team access</h1>
      <p>
        Stylists see bookings assigned to their exact stylist name. Reception
        can manage appointments across this salon.
      </p>
      <a href="/team" target="_blank" rel="noreferrer">
        Staff sign-in page
      </a>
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
        <label>
          Name
          <input name="name" required />
        </label>
        <label>
          Work email
          <input type="email" required name="email" />
        </label>
        <label>
          Access
          <select name="job">
            <option value="stylist">Stylist</option>
            <option value="reception">Reception</option>
          </select>
        </label>
        <label>
          Commission %
          <input
            type="number"
            name="commission"
            defaultValue={0}
            min={0}
            max={100}
            required
          />
        </label>
        <button disabled={busy}>Enable access</button>
      </form>
      <p role="status">{msg}</p>
      <div className="business-grid">
        {rows.map((w) => (
          <article key={w.id}>
            <small>
              {w.job} ·{" "}
              {!w.enabled ? "Revoked" : w.clockedIn ? "On shift" : "Off shift"}
            </small>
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
                onClick={() => {
                  if (confirm("End this staff member’s access immediately?"))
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
  );
}
