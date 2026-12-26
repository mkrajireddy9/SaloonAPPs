import { useEffect, useState } from "react";
import { labels, overview, type Overview } from "../../../halo-integrations";
import { request } from "../api";
export function Integrations() {
  const [data, set] = useState<Overview>();
  const [message, status] = useState("");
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
    <section className="integrations-page premium-screen premium-integrations-screen">
      <div className="integrations-hero"><span className="eyebrow">PLATFORM CONTROL CENTER</span><h1>Notifications & integrations</h1>
      <p>Manage delivery channels, usage limits, and provider health from one place.</p></div>
      <p role="status">{message}</p>
      {data && (
        <>
          <p className="integrations-note">
            Switches require configured providers and customer permission. Paid
            channels also need a spending cap.
          </p>
          <div className="integration-settings">{Object.entries(data.config).map(([key, v]) => (
            <label key={key} className="integration-setting">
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
              </label>))}</div>
          <button className="primary" onClick={() => void load(true)}>
            Save settings
          </button>
          <div className="integration-section"><div className="integration-section-title"><h2>Provider health & usage</h2><button onClick={() => void load()}>Refresh</button></div>{overview(data).map((line) => (<p className="integration-health" key={line}>{line}</p>))}</div>
          <div className="integration-section"><h2>Recent deliveries</h2>
          {data.history.length === 0 && <p className="integrations-note">No activity yet.</p>}{data.history.map((h, i) => (<p className={`integration-delivery ${h.status === "Failed" ? "failed" : ""}`} key={i}>
              {new Date(h.createdAt).toLocaleString()} · {h.channel} · {h.event}{" "}
              · {h.outcome}
            </p>))}</div>
        </>
      )}
    </section>
  );
}
