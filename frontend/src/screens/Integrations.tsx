import { ToolsScreen } from "./ToolsScreen";
import { ShellTitle } from "../components/ShellTitle";
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { labels, overview, type Overview } from "../../../halo-integrations";
import { request } from "../api";
export function Integrations({ salonAdmin }: { salonAdmin: boolean }) {
  const [data, set] = useState<Overview>();
  const [message, status] = useState("");
  const [section, navigate] = useState("Integrations");
  const [channel, filter] = useState("");
  const deliveries = data?.history.filter(h => !channel || h.channel === channel) ?? [];
  async function load(save = false) {
    try {
      set(
        await request<Overview>(
          "/integrations",
          save ? { method: "PUT", body: JSON.stringify(data?.config) } : {},
        ),
      );
      status(save ? "Preferences saved." : "");
    } catch {
      status(
        "Unable to load or save settings. Check the limits and try again.",
      );
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const refresh = (
    <button className="soft" type="button" onClick={() => void load()}>
      <RefreshCw size={16} aria-hidden="true" /> Refresh
    </button>
  );
  return (
    <section className="page">
      <ShellTitle eyebrow="Notifications" title={section} copy={section === "My reminders" ? "Choose how you receive booking updates." : "Manage notification channels, spending limits and delivery logs."}/>
      <nav className="halo-operations-tabs" aria-label="Notifications">
        {["Integrations", "Delivery history", ...(salonAdmin ? ["My reminders"] : [])].map(name => <button key={name} aria-pressed={section === name} onClick={() => navigate(name)}>{name}</button>)}
      </nav>
      {section === "My reminders" && salonAdmin && <ToolsScreen role="admin" section="reminders" appointments={[]} />}
      {section !== "My reminders" && (!data || message) && (
        <div className="integration-heading">
          <span role="status">{message || "Loading settings…"}</span>
          {!data && refresh}
        </div>
      )}
      {section !== "My reminders" && data && (
        <>
          <div className="halo-operations-box" hidden={section !== "Integrations"}>
          <div className="integration-heading">
            <h2>Provider health & usage</h2>
            {refresh}
          </div>
          <div className="halo-operations-grid">{overview(data).map((line,i) => {
            const [name, ...detail] = line.split(" · ");
            return <article className="panel halo-operations-provider" key={i}><b>{name}</b>{detail.length > 0 && <span>{detail.join(" · ")}</span>}</article>
          })}</div>
          <p className="halo-operations-note">
            Switches require configured providers and customer permission. Paid
            channels also need a spending cap.
          </p>
          <div className="halo-operations-grid">{["Channels", "Monthly limits & storage"].map((group,index) => (
            <section className="panel halo-operations-box" key={group}><h2>{group}</h2>
            {Object.entries(data.config).filter(([,v]) => (typeof v === "boolean") === (index === 0)).map(([key, v]) => (
            <label key={key} className="halo-operations-setting">
              <span>{labels[key]}<small>{typeof v === "boolean" ? "Enable or disable this channel" : "Monthly platform limit"}</small></span>
              <input
                type={typeof v === "boolean" ? "checkbox" : "number"}
                min={0}
                checked={typeof v === "boolean" ? v : undefined}
                value={typeof v === "number" ? v : undefined}
                onChange={(e) =>
                  set({
                    ...data,
                    config: {
                      ...data.config,
                      [key]:
                        typeof v === "boolean"
                          ? e.target.checked
                          : Number(e.target.value),
                    },
                  })
                }
              />
              </label>))}
            </section>))}</div>
          <button className="primary" onClick={() => void load(true)}>
            Save settings
          </button>
          </div>
          <section className="panel halo-operations-box" hidden={section !== "Delivery history"}>
            <div className="integration-heading">
              <h2>Recent deliveries</h2>
              <div className="delivery-actions">
                <select aria-label="Delivery channel" value={channel} onChange={e => filter(e.target.value)}>
                  <option value="">All channels</option>
                  {Array.from(new Set(data.history.map(h => h.channel))).map(c => <option key={c}>{c}</option>)}
                </select>
                {refresh}
              </div>
            </div>
            <div className="halo-operations-scroll"><table>
              <thead><tr><th>Time</th><th>Channel</th><th>Event</th><th>Status</th><th>Outcome</th></tr></thead>
              <tbody>{deliveries.map((h,i) => <tr key={i}>
                <td>{new Date(h.createdAt).toLocaleString()}</td><td>{h.channel}</td><td>{h.event}</td>
                <td><span className="halo-operations-tag" data-failed={h.status === "Failed"}>{h.status}</span></td><td>{h.outcome}</td>
              </tr>)}</tbody>
            </table></div>
            {!deliveries.length && <p>No deliveries to display.</p>}
          </section>
        </>
      )}
    </section>
  );
}
