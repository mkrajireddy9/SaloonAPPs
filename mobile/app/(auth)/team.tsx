import { useRef, useState, useEffect } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Action, b, Field, Panel } from "../../src/components/BusinessPanel";
import { API_URL } from "../../src/api";
type Visit = {
  id: string;
  date: string;
  time: string;
  guestName: string;
  stylist: string;
  service: string;
  status: string;
};
type Diary = {
  name: string;
  job: string;
  studio: string;
  hours: { started: string; ended: string | null }[];
  visits: Visit[];
};

export default function Staff() {
  const router = useRouter();
  const [code, setCode] = useState(""),
    [email, setEmail] = useState(""),
    [token, setToken] = useState("");
  const [message, say] = useState(""),
    [diary, show] = useState<Diary>(),
    [busy, lock] = useState(false);
  const [pending, confirm] = useState<{ visit: Visit; status: string }>();
  const key = useRef("");
  const send = async (path: string, body?: unknown) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const r = await fetch(API_URL + "/team/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          ...(key.current ? { authorization: "Bearer " + key.current } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      if (r.status === 401) {
        key.current = "";
        show(undefined);
        confirm(undefined);
        throw new Error("Please request a new sign-in link.");
      }
      if (!r.ok)
        throw new Error("Unable to complete this action. Refresh and retry.");
      return await r.json();
    } finally {
      clearTimeout(timeout);
    }
  };
  const leave = () => {
    if (key.current) void send("logout", {}).catch(() => {});
    key.current = "";
  };
  useEffect(() => () => leave(), []);
  const run = async (path: string, body?: unknown) => {
    lock(true);
    say("");
    try {
      const result = await send(path, body);
      if (path === "link")
        return say(
          "If access is active, copy the one-time code from your email below.",
        );
      if (path === "redeem") {
        key.current = result.session;
        setToken("");
      }
      confirm(undefined);
      show(path === "schedule" ? result : await send("schedule"));
    } catch (e) {
      say(e instanceof Error ? e.message : "Unable to connect.");
    } finally {
      lock(false);
    }
  };
  const active = diary?.hours[0]?.ended === null;
  return (
    <Panel
      title={diary?.studio || "Staff sign in"}
      back={() => {
        leave();
        router.replace("/(auth)/login");
      }}
    >
      {!!message && (
        <Text style={b.text} accessibilityLiveRegion="polite">
          {message}
        </Text>
      )}
      {!diary ? (
        <View style={b.card}>
          <Field label="Salon code" value={code} change={setCode} />
          <Field label="Work email" value={email} change={setEmail} />
          <Action
            disabled={busy || !code || !email}
            label="Email sign-in link"
            run={() =>
              void run("link", { email: email.trim(), code: code.trim() })
            }
          />
          <Field
            label="Paste one-time code or email link"
            value={token}
            change={setToken}
          />
          <Action
            disabled={busy || !token}
            label="Open schedule"
            run={() =>
              void run("redeem", { token: token.trim().split("#login=").pop() })
            }
          />
          {key.current && (
            <Action
              label="Retry schedule"
              disabled={busy}
              run={() => void run("schedule")}
            />
          )}
        </View>
      ) : (
        <>
          <Text style={b.title}>
            {diary.name} · {diary.job}
          </Text>
          <View style={b.row}>
            <Action
              disabled={busy}
              label={active ? "Clock out" : "Clock in"}
              run={() => void run("clock/" + (active ? "out" : "in"), {})}
            />
            <Action
              disabled={busy}
              label="Refresh"
              run={() => void run("schedule")}
            />
            <Action
              label="Sign out"
              disabled={busy}
              run={() => {
                leave();
                show(undefined);
                confirm(undefined);
                say("");
              }}
            />
          </View>
          {pending ? (
            <View style={b.card}>
              <Text style={b.title}>
                Mark {pending.visit.guestName}’s {pending.visit.service} visit{" "}
                {pending.status}?
              </Text>
              <Action
                disabled={busy}
                label="Yes, update"
                run={() =>
                  void run("visits/" + pending.visit.id, {
                    status: pending.status,
                  })
                }
              />
              <Action
                label="Go back"
                disabled={busy}
                run={() => confirm(undefined)}
              />
            </View>
          ) : (
            <>
              <Text style={b.title}>Open appointments</Text>
              {!diary.visits.length && (
                <Text style={b.text}>No visits scheduled.</Text>
              )}
              {diary.visits.map((v) => (
                <View key={v.id} style={b.card}>
                  <Text style={b.text}>
                    {v.date} · {v.time} · {v.status}
                  </Text>
                  <Text style={b.title}>
                    {v.guestName} · {v.service}
                  </Text>
                  <Text style={b.text}>{v.stylist}</Text>
                  {diary.job === "reception" && (
                    <View style={b.row}>
                      {[
                        v.status === "Requested" ? "Confirmed" : "Completed",
                        "Cancelled",
                      ].map((status) => (
                        <Action
                          key={status}
                          disabled={busy}
                          label={
                            status === "Confirmed"
                              ? "Confirm"
                              : status === "Completed"
                                ? "Complete"
                                : "Cancel"
                          }
                          run={() => confirm({ status, visit: v })}
                        />
                      ))}
                    </View>
                  )}
                </View>
              ))}
              <Text style={b.title}>Recent shifts</Text>
              {diary.hours.map((h) => (
                <Text style={b.text} key={h.started}>
                  {new Date(h.started).toLocaleString()} –{" "}
                  {h.ended ? new Date(h.ended).toLocaleString() : "On shift"}
                </Text>
              ))}
            </>
          )}
        </>
      )}
    </Panel>
  );
}
