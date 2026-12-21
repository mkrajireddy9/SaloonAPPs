"use client";
import { useState, useEffect } from "react";
import { benefits } from "../../../halo-launch";
import { request } from "../../src/api";
import { target } from "../../src/target";
import styles from "./pricing.module.css";
export default function Pricing() {
  const [annual, setAnnual] = useState(false);
  const [plans, setPlans] = useState<Parameters<typeof benefits>[0][]>([]);
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [error, show] = useState("");
  useEffect(() => {
    request<typeof plans>("/launch/pricing")
      .then((rows) => {
        setPlans(rows);
        if (!rows.length) show("Contact us for current pricing.");
      })
      .catch(() =>
        show("Prices are temporarily unavailable. Please try again."),
      );
  }, []);
  const salon =
    target.role === "admin"
      ? "/"
      : process.env.NEXT_PUBLIC_SALON_ADMIN_WEB_URL ||
        "https://halo-salon-admin.onrender.com/";
  return (
    <main className={styles.page}>
      <div>
        <nav>
          <strong>H A L O</strong>
          <a href={salon}>Salon sign in ↗</a>
        </nav>
        <header>
          <small>HALO FOR SALONS</small>
          <h1>
            More time for
            <br />
            the chair.
          </h1>
          <p>
            Bring your appointments, front desk and daily collections together.
            Give each stylist a personal schedule.
          </p>
          <a href={salon + "?register=1"}>Apply for a 14-day trial</a>{" "}
          <a href="#demo">Request a demo ↓</a>
        </header>
        <section>
          <h2>Find your plan</h2>
          <button aria-pressed={!annual} onClick={() => setAnnual(false)}>
            Monthly
          </button>
          <button aria-pressed={annual} onClick={() => setAnnual(true)}>
            Annual
          </button>
          <p>{error}</p>
          <div className={styles.grid}>
            {plans.map((p) => (
              <article key={p.name}>
                <small>{p.name}</small>
                <h3>
                  ₹{(annual ? p.annual : p.monthly).toLocaleString("en-IN")}{" "}
                  <small>/ {annual ? "year" : "month"}</small>
                </h3>
                <p>Appointments · Customers · Billing</p>
                <p>{benefits(p)}</p>
                <a href={salon + "?register=1"}>Request access ↗</a>
              </article>
            ))}
          </div>
        </section>
        <form
          id="demo"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = e.currentTarget;
            setBusy(true);
            try {
              await request("/launch/demo", {
                method: "POST",
                body: JSON.stringify(Object.fromEntries(new FormData(form))),
              });
              form.reset();
              setMessage("Request received. Our team will follow up by email.");
            } catch {
              setMessage(
                "Could not send your request. Please try again later.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>See Halo in action</h2>
          <p>
            Tell us about your team and a convenient time for a walkthrough.
          </p>
          <label>
            Work email
            <input name="email" type="email" required maxLength={254} />
          </label>
          <label>
            Salon and preferred time
            <textarea name="message" required maxLength={1500} />
          </label>
          <button disabled={busy}>Request a demo</button>
          <p role="status">{message}</p>
        </form>
        <footer>
          <a href="/terms">Terms</a> · <a href="/privacy-policy">Privacy</a>
        </footer>
      </div>
    </main>
  );
}
