import { ShellTitle } from "../components/ShellTitle";
import { useEffect, useState } from "react";
import { labels, overview, type Overview } from "../../../halo-integrations";
import { request } from "../api";
export function Integrations() {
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
  return (
    <section className="page">
      <ShellTitle eyebrow="Notifications" title={section} copy="Manage notification channels, spending limits and delivery logs."/>
      <nav className="halo-operations-tabs" aria-label="Notifications">
        {["Integrations", "Delivery history"].map(name => <button key={name} aria-pressed={section === name} onClick={() => navigate(name)}>{name}</button>)}
      </nav>
      <div className="halo-operations-tools">
        <span role="status">{message || (!data ? "Loading settings…" : "")}</span>
        <button className="soft" onClick={() => void load()}>Refresh</button>
      </div>
      {data && (
        <>
          <div className="halo-operations-box" hidden={section !== "Integrations"}>
          <h2>Provider health & usage</h2>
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
            <div className="halo-operations-tools"><h2>Recent deliveries</h2>
              <select aria-label="Delivery channel" value={channel} onChange={e => filter(e.target.value)}>
                <option value="">All channels</option>
                {Array.from(new Set(data.history.map(h => h.channel))).map(c => <option key={c}>{c}</option>)}
              </select>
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
