"use client";
import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import { ArrowUpRight, Check } from "lucide-react";
import { fields, totals, type Counts, type Plan } from "./catalog";
import { Dashboard, Phone } from "./Previews";

export function Stats({ counts }: { counts: Counts }) {
  const ref = useRef<HTMLDListElement>(null);
  const [pct, set] = useState(1);
  useEffect(() => {
    if (
      !ref.current ||
      !("IntersectionObserver" in window) ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let frame = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now: number) => {
        const ratio = Math.min(1, Math.max(0, (now - start) / 900));
        set(1 - (1 - ratio) ** 3);
        if (ratio < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    io.observe(ref.current);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return (
    <dl className="wrap stats" ref={ref}>
      {(Object.keys(totals) as (keyof Counts)[]).map((k) => (
        <div key={k}>
          <dt>{totals[k]}</dt>
          <dd aria-label={String(counts[k])}>
            <span aria-hidden>
              {Math.round(counts[k] * pct).toLocaleString("en-IN")}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Looks() {
  const [look, select] = useState("before");
  return (
    <div className="demo">
      <Image
        src={"/hair-" + look + ".svg"}
        alt={"Illustration of the " + look + " look"}
        width={640}
        height={440}
        unoptimized
      />
      <div className="switch">
        {[
          ["before", "Original"],
          ["lob", "Soft lob"],
          ["airy", "Air-dried"],
          ["gloss", "Gloss"],
        ].map(([k, label]) => (
          <button key={k} aria-pressed={look === k} onClick={() => select(k)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
export function Studio() {
  return (
    <section id="ai-studio" className="show">
      <div className="wrap block split reveal">
        <div>
          <div className="kicker">AI Studio</div>
          <h2>
            Try a look <em>before the cut.</em>
          </h2>
          <ol>
            {[
              "Upload a photo with your consent",
              "Explore recommendations",
              "Choose a hairstyle",
              "Preview it with your stylist",
            ].map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
          <p>
            Available on supported accounts. This demo switches between
            illustrations. It never uses your photos or runs AI.
          </p>
        </div>
        <Looks />
      </div>
    </section>
  );
}
export function Showcase({
  ai,
  customer,
  salon,
}: {
  ai: boolean;
  customer: string;
  salon: string;
}) {
  const [tab, set] = useState(0);
  const panes = [
    [
      "Customer app",
      "Your next visit",
      "Browse salons, compare services and request an appointment. Check the status or change the time from your phone.",
      "Find a salon",
      customer,
    ],
    [
      "Salon dashboard",
      "Today at a glance",
      "See the appointment queue, take payments and track confirmed revenue without leaving your workspace.",
      "Salon login",
      salon,
    ],
    [
      "Platform admin",
      "Across every salon",
      "Platform administrators review salon applications, manage subscription access and compare booking activity.",
      "How it works",
      "#how-it-works",
    ],
    ...(ai
      ? [
          [
            "AI Studio",
            "A new look",
            "Compare illustrated styles here. Personal recommendations and virtual previews are available in the app where enabled.",
            "Explore AI Studio",
            "#ai-studio",
          ],
        ]
      : []),
  ];
  const [, title, copy, action, href] = panes[tab];
  return (
    <section className="show" id="showcase">
      <div className="wrap block">
        <div className="kicker">Inside Halo</div>
        <h2>
          See Halo <em>in action.</em>
        </h2>
        <div className="switch" role="tablist" aria-label="Product previews">
          {panes.map(([label], i) => (
            <button
              key={label}
              id={"tab" + i}
              role="tab"
              aria-selected={tab === i}
              aria-controls="preview"
              tabIndex={tab === i ? 0 : -1}
              onClick={() => set(i)}
              onKeyDown={(e) => {
                const next = (
                  {
                    ArrowRight: (i + 1) % panes.length,
                    ArrowLeft: (i + panes.length - 1) % panes.length,
                    Home: 0,
                    End: panes.length - 1,
                  } as Record<string, number>
                )[e.key];
                if (next !== undefined) {
                  e.preventDefault();
                  set(next);
                  document.getElementById("tab" + next)?.focus();
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div
          className="split preview"
          role="tabpanel"
          tabIndex={0}
          id="preview"
          aria-labelledby={"tab" + tab}
          key={tab}
        >
          <div>
            <h3>{title}</h3>
            <p>{copy}</p>
            <a className="textLink" href={href}>
              {action}
              <ArrowUpRight />
            </a>
            <small>Illustrative preview · Sample data</small>
          </div>
          <div className="stage">
            {tab === 3 ? (
              <Looks />
            ) : (
              <div aria-hidden="true">
                {tab === 0 ? <Phone /> : <Dashboard platform={tab === 2} />}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

const keys = Object.keys(fields) as (keyof typeof fields)[];
const price = (v: number) => "₹" + v.toLocaleString("en-IN");
export function Pricing({
  plans,
  recommended,
  partner,
  demo,
}: {
  plans: Plan[] | null;
  recommended: string;
  partner: string;
  demo: string;
}) {
  const [annual, toggle] = useState(false);
  const cycle = annual ? "year" : "month";
  const amount = (p: Plan) => price(annual ? p.annual : p.monthly);
  return (
    <section className="wrap block reveal" id="pricing">
      <div className="kicker">Pricing for salons</div>
      <h2>
        Choose your <em>plan.</em>
      </h2>
      {plans?.length ? (
        <>
          <div className="switch">
            {["Monthly", "Yearly"].map((v, i) => (
              <button
                key={v}
                aria-pressed={annual === !!i}
                onClick={() => toggle(!!i)}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="plans" aria-live="polite">
            {plans.map((plan) => (
              <article
                className={plan.name === recommended ? "choice" : ""}
                key={plan.name}
              >
                <div className="line">
                  <h3>{plan.name}</h3>
                  {plan.name === recommended && <small>Recommended</small>}
                </div>
                <div key={cycle} className="price">
                  {amount(plan)} <small>/ {cycle}</small>
                </div>
                <ul>
                  {[
                    "Bookings, clients and billing",
                    ...keys.flatMap((k) => {
                      const val = plan.limits[k];
                      if (typeof val === "number")
                        return [fields[k] + ": " + val];
                      return val ? [fields[k]] : [];
                    }),
                  ].map((label) => (
                    <li key={label}>
                      <Check size={16} />
                      {label}
                    </li>
                  ))}
                </ul>
                <a
                  href={partner}
                  className="btn"
                  aria-label={"Apply for salon access · " + plan.name}
                >
                  Apply for access <ArrowUpRight />
                </a>
              </article>
            ))}
          </div>
          <p>
            Apply once for salon approval. Choose a paid plan in My subscription
            after onboarding. Messaging and AI depend on service availability.
          </p>
          <details>
            <summary>Compare plans</summary>
            <div
              className="table"
              tabIndex={0}
              role="region"
              aria-label="Plan comparison"
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">Plan</th>
                    {plans.map((p) => (
                      <th scope="col" key={p.name}>
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Per {cycle}</th>
                    {plans.map((p) => (
                      <td key={p.name}>{amount(p)}</td>
                    ))}
                  </tr>
                  {keys.map((k) => (
                    <tr key={k}>
                      <th scope="row">{fields[k]}</th>
                      {plans.map((p) => {
                        const v = p.limits[k];
                        return (
                          <td key={p.name}>
                            {typeof v === "boolean"
                              ? v
                                ? "Yes"
                                : "No"
                              : (v ?? "Ask us")}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <div className="notice">
          <p role="status">
            {plans
              ? "There are no published plans right now."
              : "Prices are temporarily unavailable."}
          </p>
          <a className="btn" href={demo}>
            Ask about pricing <ArrowUpRight />
          </a>
        </div>
      )}
    </section>
  );
}
