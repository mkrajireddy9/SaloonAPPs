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
    <section style={{ maxWidth: 760, padding: 20 }}>
      <h1>Notifications and integrations</h1>
      <p role="status">{message}</p>
      {data && (
        <>
          <p>
            Switches require configured providers and customer permission. Paid
            channels also need a spending cap.
          </p>
          {Object.entries(data.config).map(([key, v]) => (
            <label
              key={key}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px 0",
                gap: 12,
              }}
            >
              {labels[key]}
              <input
                style={{ width: 100 }}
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
            </label>
          ))}
          <button className="primary" onClick={() => void load(true)}>
            Save settings
          </button>
          <h2>Provider status and monthly usage</h2>
          {overview(data).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <h2>Recent deliveries</h2>
          <button onClick={() => void load()}>Refresh</button>
          {data.history.length === 0 && <p>No activity yet.</p>}
          {data.history.map((h, i) => (
            <p
              key={i}
              style={{ color: h.status === "Failed" ? "#a02b22" : undefined }}
            >
              {new Date(h.createdAt).toLocaleString()} · {h.channel} · {h.event}{" "}
              · {h.outcome}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
