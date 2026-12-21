import { useState, useEffect } from "react";
import { request } from "../api";

type Choice = {
  name: string;
  enabled: boolean;
  monthly: number;
  annual: number;
};
type Status = {
  enabled: boolean;
  current: null | {
    plan: string;
    cycle: string;
    amount: number;
    state: string;
    link?: string;
  };
};
export function Renew({ plans }: { plans: Choice[] }) {
  const [info, set] = useState<Status>(),
    [message, say] = useState(""),
    [busy, lock] = useState(false);
  async function run(input?: object, cancel = false) {
    lock(true);
    say("");
    try {
      if (input)
        await request("/renewals" + (cancel ? "/cancel" : ""), {
          method: "POST",
          body: JSON.stringify(input),
        });
      set(await request<Status>("/renewals"));
    } catch (e) {
      say(
        e instanceof Error ? e.message : "Refresh to check your subscription.",
      );
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  if (info && !info.enabled && !info.current) return null;
  const current = info?.current;
  return (
    <article>
      <h2>Automatic renewal</h2>
      <p role="status">{message}</p>
      {current ? (
        <>
          <p>
            {current.plan} · ₹{current.amount} · {current.cycle} ·{" "}
            {current.state}
          </p>
          {current.link && (
            <p>
              <a href={current.link} target="_blank" rel="noreferrer">
                Authorize at Razorpay
              </a>
            </p>
          )}
          <button
            disabled={busy}
            onClick={() => {
              if (
                confirm(
                  "Stop recurring charges? Paid coverage remains available.",
                )
              )
                void run({}, true);
            }}
          >
            Cancel automatic renewal
          </button>
        </>
      ) : (
        info?.enabled && (
          <>
            <p>
              Choose a monthly plan for 12 payments or an annual plan for 3
              payments. Authorize the recurring amount on Razorpay. Existing
              coverage runs first.
            </p>
            <div className="register-buttons">
              {plans
                .filter((p) => p.enabled)
                .flatMap((p) =>
                  (["monthly", "annual"] as const).map((c) => (
                    <button
                      key={p.name + c}
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            "Prepare " +
                              p.name +
                              " at ₹" +
                              p[c] +
                              " " +
                              c +
                              "?",
                          )
                        )
                          void run({ plan: p.name, cycle: c, amount: p[c] });
                      }}
                    >
                      {p.name} · ₹{p[c]} {c}
                    </button>
                  )),
                )}
            </div>
          </>
        )
      )}
      <button disabled={busy} onClick={() => void run()}>
        Refresh renewal status
      </button>
    </article>
  );
}
