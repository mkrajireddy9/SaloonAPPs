import { useState, useEffect } from "react";
import { Linking, Text, View } from "react-native";
import { api } from "../api";
import { Action, b } from "./BusinessControls";
type Plan = { name: string; enabled: boolean; monthly: number; annual: number };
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
export function Renew({ plans }: { plans: Plan[] }) {
  const [info, set] = useState<Status>(),
    [message, say] = useState(""),
    [busy, lock] = useState(false);
  const [pending, ask] = useState<{
    title: string;
    body: object;
    cancel?: boolean;
  }>();
  async function run(input?: object, cancel = false) {
    lock(true);
    say("");
    try {
      if (input)
        await api("/renewals" + (cancel ? "/cancel" : ""), {
          method: "POST",
          body: JSON.stringify(input),
        });
      ask(undefined);
      set(await api<Status>("/renewals"));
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
    <View style={b.card}>
      <Text style={b.title}>Automatic renewal</Text>
      {!!message && <Text style={b.text}>{message}</Text>}
      {pending ? (
        <>
          <Text style={b.text}>{pending.title}</Text>
          <Action
            disabled={busy}
            label="Confirm"
            run={() => void run(pending.body, pending.cancel)}
          />
          <Action disabled={busy} label="Back" run={() => ask(undefined)} />
        </>
      ) : current ? (
        <>
          <Text style={b.text}>
            {current.plan} · ₹{current.amount} · {current.cycle} ·{" "}
            {current.state}
          </Text>
          {!!current.link && (
            <Action
              label="Authorize at Razorpay"
              run={() =>
                void Linking.openURL(current.link!).catch(() =>
                  say("Unable to open Razorpay."),
                )
              }
            />
          )}
          <Action
            disabled={busy}
            label="Cancel automatic renewal"
            run={() =>
              ask({
                title:
                  "Stop recurring charges? Paid coverage remains available.",
                body: {},
                cancel: true,
              })
            }
          />
        </>
      ) : (
        info?.enabled && (
          <>
            <Text style={b.text}>
              Choose 12 monthly or 3 annual payments. Authorize on Razorpay.
              Existing coverage runs first.
            </Text>
            {plans
              .filter((p) => p.enabled)
              .flatMap((p) =>
                (["monthly", "annual"] as const).map((c) => (
                  <Action
                    key={p.name + c}
                    disabled={busy}
                    label={p.name + " · ₹" + p[c] + " " + c}
                    run={() =>
                      ask({
                        title:
                          "Prepare " + p.name + " at ₹" + p[c] + " " + c + "?",
                        body: { plan: p.name, cycle: c, amount: p[c] },
                      })
                    }
                  />
                )),
              )}
          </>
        )
      )}
      <Action
        disabled={busy}
        label="Refresh renewal status"
        run={() => void run()}
      />
    </View>
  );
}
