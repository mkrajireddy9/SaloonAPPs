"use client";
import { useQuestion } from "../../src/components/ActionDialog";
import { useState, useEffect, useRef } from "react";
import { target } from "../../src/target";
type Diary = {
  name: string;
  job: string;
  studio: string;
  hours: { started: string; ended: string | null }[];
  visits: {
    id: string;
    date: string;
    time: string;
    guestName: string;
    stylist: string;
    service: string;
    status: string;
  }[];
};
export default function Team() {
  const ask = useQuestion();
  const [diary, show] = useState<Diary>();
  const [message, set] = useState("");
  const [busy, lock] = useState(false);
  const started = useRef(false);
  const send = async (path: string, body?: unknown) => {
    const key = sessionStorage.getItem("halo-staff");
    const r = await fetch(
      (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000") +
        "/team/" +
        path,
      {
        cache: "no-store",
        method: body ? "POST" : "GET",
        headers: {
          "Content-Type": "application/json",
          ...(key ? { authorization: "Bearer " + key } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      },
    );
    if (r.status === 401) {
      sessionStorage.removeItem("halo-staff");
      show(undefined);
      throw new Error("Please request a new sign-in link.");
    }
    if (!r.ok)
      throw new Error("Unable to complete this action. Refresh and retry.");
    return r.json();
  };
  const run = async (path: string, body?: unknown) => {
    lock(true);
    set("");
    try {
      const result = await send(path, body);
      if (path === "link") return set(result.message);
      if (path === "redeem")
        sessionStorage.setItem("halo-staff", result.session);
      if (path !== "logout")
        show(path === "schedule" ? result : await send("schedule"));
    } catch (e) {
      set(e instanceof Error ? e.message : "Connection unavailable.");
    } finally {
      if (path === "logout") {
        sessionStorage.removeItem("halo-staff");
        show(undefined);
      }
      lock(false);
    }
  };
  useEffect(() => {
    if (started.current || target.role !== "admin") return;
    started.current = true;
    const token = new URLSearchParams(location.hash.slice(1)).get("login");
    if (token) {
      window.history.replaceState(null, "", "/team");
      void run("redeem", { token });
    } else if (sessionStorage.getItem("halo-staff")) void run("schedule");
  }, []);
  if (target.role !== "admin") return <a href="/">Return to {target.name}</a>;
  const active = diary?.hours[0]?.ended === null;
  return (
    <main className="business-page" style={{ maxWidth: 880, margin: "auto" }}>
      <h1>{diary?.studio || "Salon staff sign in"}</h1>
      <p role="status">{message}</p>
      {!diary ? (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                "link",
                Object.fromEntries(new FormData(e.currentTarget)),
              );
            }}
          >
            <label>
              Salon code
              <input required name="code" />
            </label>
            <label>
              Work email
              <input required type="email" name="email" />
            </label>
            <button disabled={busy}>Email sign-in link</button>
          </form>
          <a href="/login">Salon owner sign in</a>
        </>
      ) : (
        <>
          <h2>
            {diary.name} · {diary.job}
          </h2>
          <div className="business-grid">
            <button
              disabled={busy}
              onClick={() => void run("clock/" + (active ? "out" : "in"), {})}
            >
              {active ? "Clock out" : "Clock in"}
            </button>
            <button disabled={busy} onClick={() => void run("schedule")}>
              Refresh
            </button>
            <button disabled={busy} onClick={() => void run("logout", {})}>
              Sign out
            </button>
          </div>
          <details>
            <summary>Recent shifts</summary>
            {diary.hours.map((h) => (
              <p key={h.started}>
                {new Date(h.started).toLocaleString()} –{" "}
                {h.ended ? new Date(h.ended).toLocaleString() : "On shift"}
              </p>
            ))}
          </details>
          <h2>Open appointments</h2>
          {!diary.visits.length && <p>No visits scheduled.</p>}
          {diary.visits.map((v) => (
            <article key={v.id}>
              <strong>
                {v.date} · {v.time} · {v.status}
              </strong>
              <h3>
                {v.guestName} · {v.service}
              </h3>
              <p>{v.stylist}</p>
              {diary.job === "reception" && (
                <div className="business-grid">
                  {[
                    v.status === "Requested" ? "Confirmed" : "Completed",
                    "Cancelled",
                  ].map((status) => (
                    <button
                      key={status}
                      disabled={busy}
                      onClick={async () => {
                        const action = status === "Cancelled" ? "Cancel visit" : status === "Confirmed" ? "Confirm visit" : "Complete visit";
                        if (await ask({ title: action + "?", detail: [v.guestName, v.service, v.date, v.time].join(" · "), action, danger: status === "Cancelled" }))
                          void run("visits/" + v.id, { status });
                      }}
                    >
                      {status === "Confirmed"
                        ? "Confirm"
                        : status === "Completed"
                          ? "Complete"
                          : "Cancel"}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </>
      )}
    </main>
  );
}
