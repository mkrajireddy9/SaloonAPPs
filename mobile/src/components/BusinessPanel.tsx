import {pdf} from "../documents";import {termDoc} from "../../../halo-documents"
import { useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  StyleSheet,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../api";
import { target } from "../target";

import {Renew} from "./Renew";
import {Action,b} from "./BusinessControls";
export {Action,b};
export function Field({
  label,
  value,
  change,
  numeric = false,
}: {
  label: string;
  value: string;
  change: (s: string) => void;
  numeric?: boolean;
}) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={b.text}>{label}</Text>
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={label}
        value={value}
        onChangeText={change}
        style={b.input}
        keyboardType={numeric ? "decimal-pad" : "default"}
      />
    </View>
  );
}
export function Panel({
  title,
  back,
  children,
}: {
  title: string;
  back: () => void;
  children: (React.JSX.Element | false | null | undefined)[];
}) {
  return (
    <SafeAreaView style={b.page}>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={b.body}
      >
        <View style={b.row}>
          <Action label="‹ Back" run={back} />
        </View>
        <Text accessibilityRole="header" style={b.heading}>{title}</Text>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}
type Plan = { name: string; monthly: number; annual: number; enabled: boolean };
type Studio = {
  id: string;
  name: string;
  tenantCode: string;
  status: string;
  active: boolean;
  plan: string | null;
  ends: string | null;
  coveredUntil: string | null;
  cycle: string;
  amount: number;
};
type Data = {
  nextId: string;
  salons: Studio[];
  plans: Plan[];
  history: {
    id: string;
    salon: string;
    cycle: string;
    plan: string;
    amount: number;
    starts: string;
    ends: string;
    reference?: string;
  }[];
};
type Worker = {
  id: string;
  name: string;
  email: string;
  enabled: boolean;
  commission: number;
  job: string;
  clockedIn?: string;
  completed: number;
  collected: string;
};
export function BusinessPanel({
  team,
  back,
}: {
  team: boolean;
  back: () => void;
}) {
  const platform = target.role === "platform_admin";
  const [data, set] = useState<Data>(),
    [workers, list] = useState<Worker[]>([]);
  const [message, say] = useState(""),
    [busy, lock] = useState(false);
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [rate, setRate] = useState("0"),
    [job, setJob] = useState("stylist");
  const [monthly, setMonthly] = useState(""),
    [annual, setAnnual] = useState(""),
    [enabled, toggle] = useState(true);
  const [salon, select] = useState(""),
    [plan, choose] = useState(""),
    [cycle, setCycle] = useState<"trial" | "monthly" | "annual">("trial");
  const [reference, ref] = useState(""),
    [grace, days] = useState("3"),
    [filter, search] = useState("");
  const [pending, confirm] = useState<{
    title: string;
    path: string;
    body: object;
  }>();
  async function load() {
    if (team) list(await api<Worker[]>("/team"));
    else set(await api<Data>("/subscriptions"));
  }
  async function run() {
    lock(true);
    say("");
    try {
      if (pending) {
        await api(pending.path, {
          method: "POST",
          body: JSON.stringify(pending.body),
        });
        confirm(undefined);
        ref("");
        select("");
        say("Saved.");
      }
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : "Unable to load. Please retry.");
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  const current = data?.plans.find((p) => p.enabled && p.name === plan);
  const price = cycle === "trial" ? 0 : current?.[cycle];
  const studio = data?.salons.find((s) => s.id === salon);
  const active =
    data?.salons.filter((s) => s.active && s.status === "Active") || [];
  const reset = () => {
    setName("");
    setMonthly("");
    setAnnual("");
    toggle(true);
  };
  return (
    <Panel
      title={
        team ? "Team access" : platform ? "Subscriptions" : "My subscription"
      }
      back={back}
    >
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={b.notice}>
          {message}
        </Text>
      )}
      {pending ? (
        <View style={b.card}>
          <Text style={b.title}>{pending.title}</Text>
          <Action label="Confirm" disabled={busy} run={() => void run()} />
          <Action
            label="Cancel"
            disabled={busy}
            run={() => {
              confirm(undefined);
              say("");
            }}
          />
        </View>
      ) : (
        <>
          <Action
            label={busy ? "Loading…" : "Refresh"}
            disabled={busy}
            run={() => void run()}
          />
          {team ? (
            <>
              <View style={b.card}>
                <Text style={b.text}>
                  Use the exact configured stylist name. Reception can update
                  appointments. Staff sign in with their own email and the salon
                  code.
                </Text>
                <Field label="Name" value={name} change={setName} />
                <Field label="Work email" value={email} change={setEmail} />
                <View style={b.row}>
                  {["stylist", "reception"].map((j) => (
                    <Action
                      key={j}
                      label={j}
                      active={job === j}
                      run={() => setJob(j)}
                    />
                  ))}
                </View>
                <Field
                  label="Commission %"
                  numeric
                  value={rate}
                  change={setRate}
                />
                <Action
                  label="Enable access"
                  disabled={!name.trim() || !email.trim()}
                  run={() =>
                    confirm({
                      title: "Give " + email + " " + job + " access?",
                      path: "/team",
                      body: {
                        name,
                        email: email.trim(),
                        commission: Number(rate),
                        job,
                      },
                    })
                  }
                />
              </View>
              {workers.map((w) => (
                <View key={w.id} style={b.card}>
                  <Text style={b.title}>
                    {w.name} · {w.job}
                  </Text>
                  <Text style={b.text}>
                    {w.email} ·{" "}
                    {!w.enabled
                      ? "Revoked"
                      : w.clockedIn
                        ? "On shift"
                        : "Off shift"}
                  </Text>
                  {w.job === "stylist" && (
                    <Text style={b.text}>
                      {w.completed} completed · ₹{w.collected} collected · ₹
                      {((Number(w.collected) * w.commission) / 100).toFixed(2)}{" "}
                      estimated commission on all paid visits under this name (
                      {w.commission}%)
                    </Text>
                  )}
                  {w.enabled && (
                    <Action
                      label="Revoke access"
                      run={() =>
                        confirm({
                          title: "End access for " + w.email + "?",
                          path: "/team/" + w.id + "/revoke",
                          body: {},
                        })
                      }
                    />
                  )}
                </View>
              ))}
            </>
          ) : (
            data && (
              <>
                <Text style={b.text}>
                  Coverage ends at the start of the date shown in India. New
                  bookings pause after the grace period.
                </Text>
                {!platform&&<Renew plans={data.plans}/>}
                {platform && (
                  <>
                    <View style={b.card}>
                      <Text style={b.title}>
                        {active.length} active ·{" "}
                        {data.salons.filter((s) => s.status === "Trial").length}{" "}
                        trials
                      </Text>
                      <Text style={b.text}>
                        Monthly equivalent ₹
                        {Math.round(
                          active.reduce(
                            (n, s) =>
                              n + s.amount / (s.cycle === "annual" ? 12 : 1),
                            0,
                          ),
                        )}{" "}
                        · Total recorded ₹
                        {data.history.reduce((n, r) => n + r.amount, 0)}
                      </Text>
                      <Text style={b.title}>Manage plans</Text>
                      {data.plans.map((p) => (
                        <Action
                          key={p.name}
                          label={
                            p.name +
                            " · ₹" +
                            p.monthly +
                            " / ₹" +
                            p.annual +
                            (p.enabled ? "" : " · disabled")
                          }
                          run={() => {
                            setName(p.name);
                            setMonthly(String(p.monthly));
                            setAnnual(String(p.annual));
                            toggle(p.enabled);
                          }}
                        />
                      ))}
                      <Field label="Plan name" value={name} change={setName} />
                      <Field
                        label="Monthly ₹"
                        numeric
                        value={monthly}
                        change={setMonthly}
                      />
                      <Field
                        label="Annual ₹"
                        numeric
                        value={annual}
                        change={setAnnual}
                      />
                      <Action
                        label={
                          enabled
                            ? "Available · tap to disable"
                            : "Disabled · tap to enable"
                        }
                        run={() => toggle(!enabled)}
                      />
                      <Action
                        label="Save plan"
                        disabled={
                          !name || !(Number(monthly) > 0 && Number(annual) > 0)
                        }
                        run={() =>
                          confirm({
                            path: "/subscriptions/plans",
                            title:
                              "Save " +
                              name +
                              " at ₹" +
                              monthly +
                              " monthly and ₹" +
                              annual +
                              " annually?",
                            body: {
                              name,
                              monthly: Number(monthly),
                              annual: Number(annual),
                              enabled,
                            },
                          })
                        }
                      />
                      <Action label="Clear form" run={reset} />
                    </View>
                    <Field
                      label="Search salons or status"
                      value={filter}
                      change={search}
                    />
                  </>
                )}
                {data.salons
                  .filter((s) =>
                    [s.name, s.tenantCode, s.status]
                      .join(" ")
                      .toLowerCase()
                      .includes(filter.toLowerCase()),
                  )
                  .map((s) => (
                    <View key={s.id} style={b.card}>
                      <Text style={b.title}>
                        {s.name} · {s.active ? s.status : "Inactive"}
                      </Text>
                      <Text style={b.text}>
                        {s.tenantCode} · {s.plan || "No plan"}{" "}
                        {s.ends && "ends " + s.ends}{" "}
                        {s.ends !== s.coveredUntil &&
                          " · renewed until " + s.coveredUntil}
                      </Text>
                      {platform && (
                        <Action
                          label={salon === s.id ? "Show all" : "Manage"}
                          run={() => select(salon === s.id ? "" : s.id)}
                        />
                      )}
                      {platform && studio?.active && salon === s.id && (
                        <>
                          <View style={b.row}>
                            {data.plans
                              .filter((p) => p.enabled)
                              .map((p) => (
                                <Action
                                  key={p.name}
                                  label={p.name}
                                  active={plan === p.name}
                                  run={() => choose(p.name)}
                                />
                              ))}
                          </View>
                          <View style={b.row}>
                            {(["trial", "monthly", "annual"] as const).map(
                              (c) => (
                                <Action
                                  key={c}
                                  label={c === "trial" ? "14-day trial" : c}
                                  active={cycle === c}
                                  run={() => setCycle(c)}
                                />
                              ),
                            )}
                          </View>
                          <Field
                            label="Grace days"
                            numeric
                            value={grace}
                            change={days}
                          />
                          {cycle !== "trial" && (
                            <Field
                              label="Payment reference"
                              value={reference}
                              change={ref}
                            />
                          )}
                          <Action
                            label={
                              cycle === "trial"
                                ? "Start trial"
                                : "Record ₹" + (price || 0)
                            }
                            disabled={
                              !current ||
                              !grace ||
                              (cycle !== "trial" && !reference)
                            }
                            run={() =>
                              confirm({
                                title:
                                  (cycle === "trial"
                                    ? "Start trial"
                                    : "Confirm receipt of ₹" + price) +
                                  " for " +
                                  s.name +
                                  " on " +
                                  plan +
                                  "? No card will be charged.",
                                path: "/subscriptions/terms",
                                body: {
                                  id: data.nextId,
                                  salon,
                                  cycle,
                                  plan,
                                  amount: price,
                                  grace: Number(grace),
                                  reference,
                                },
                              })
                            }
                          />
                        </>
                      )}
                    </View>
                  ))}
                <Text style={b.title}>Statement</Text>
                <Text style={b.text}>Review limits in Help &amp; devices → Plans. Stop automatic renewal before changing plans. Paid coverage is preserved.</Text>
                {data.history
                  .filter((r) => !salon || salon === r.salon)
                  .map((r) => (
                    <View key={r.id} style={b.card}>
                    <Action label="Save invoice PDF" run={()=>void pdf(termDoc(r,data.salons.find(s=>s.id===r.salon)?.name))}/>
                      <Text style={b.title}>
                        ₹{r.amount} · {r.plan} · {r.cycle}
                      </Text>
                      <Text style={b.text}>
                        {data.salons.find((s) => s.id === r.salon)?.name} ·{" "}
                        {r.starts} to {r.ends} · {r.reference || "Trial"}
                      </Text>
                    </View>
                  ))}
              </>
            )
          )}
        </>
      )}
    </Panel>
  );
}
