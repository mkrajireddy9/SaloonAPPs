import { useEffect, useState } from "react";
import {
  BarChart3, BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight,
  Clock, IndianRupee, List, Plus, Search, Users,
} from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import type { Appointment, SalonConfig } from "../types";

const views = ["Today", "Appointments", "Calendar"] as const;
const periods = ["Day", "Week", "Month"] as const;
const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = (key: string) => new Date(key + "T12:00:00");
const shift = (d: Date, days: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + days, 12);
const money = (amount: number) => "₹" + amount.toLocaleString("en-IN");
const minutes = (time: string) => {
  const parts = time.match(/^(\d+):(\d+)/);
  if (!parts) return 0;
  const hour = Number(parts[1]);
  return (/[ap]m/i.test(time) ? hour % 12 + (/pm/i.test(time) ? 12 : 0) : hour) * 60 + Number(parts[2]);
};

export function TodayScreen({
  onNew, onPassport, onStudioData, appointments, onConfirmAppointment, salon,
}: {
  onNew: () => void;
  onPassport: () => void;
  onStudioData: () => void;
  appointments: Appointment[];
  onConfirmAppointment: (id: string) => void;
  salon?: SalonConfig;
}) {
  const [today, setToday] = useState(() => keyOf(new Date()));
  useEffect(() => {
    const timer = window.setInterval(() => setToday(keyOf(new Date())), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const [view, setView] = useState<typeof views[number]>("Today");
  const [period, setPeriod] = useState<typeof periods[number]>("Week");
  const [selected, select] = useState(today);
  const [query, search] = useState("");
  const [status, setStatus] = useState("");
  const [staff, setStaff] = useState("");
  const [service, setService] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const daily = view === "Today";
  const calendar = view === "Calendar";
  const date = dateOf(selected);
  const month = new Date(date.getFullYear(), date.getMonth(), 1, 12);
  const start = period === "Month" ? month : date;
  const offset = (start.getDay() + 6) % 7;
  const days = period === "Month"
    ? Math.ceil((offset + new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()) / 7) * 7
    : 7;
  function move(direction: number) {
    if (period !== "Month") {
      select(keyOf(shift(date, direction * (period === "Week" ? 7 : 1))));
      return;
    }
    const last = new Date(date.getFullYear(), date.getMonth() + direction + 1, 0);
    select(keyOf(new Date(last.getFullYear(), last.getMonth(), Math.min(date.getDate(), last.getDate()))));
  }

  const sorted = [...appointments].sort((a, b) =>
    a.date.localeCompare(b.date) || minutes(a.time) - minutes(b.time));
  const visits = sorted.filter(a => a.date === today && a.status !== "Cancelled");
  const confirmed = visits.filter(a => a.status === "Confirmed");
  const upcoming = Array.from({ length: 7 }, (_, index) => {
    const day = shift(dateOf(today), index);
    const key = keyOf(day);
    const count = sorted.filter(a => a.date === key && a.status !== "Cancelled").length;
    return { key, count, label: day.toLocaleDateString("en-IN", { weekday: "short" }) };
  });
  const peak = Math.max(1, ...upcoming.map(day => day.count));
  const pending = sorted.filter(a => a.status === "Requested");
  const branch = (a: Appointment) => salon?.branches?.find(b => b.id === a.branchId)?.name;
  const matches = sorted.filter(a =>
    (!status || status === a.status) && (!staff || staff === a.stylist) &&
    (!service || service === a.service) &&
    [a.guestName || "Guest", a.guestPhone, a.guestEmail, a.service, a.stylist,
      a.date, a.time, branch(a), a.status].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const rows = daily ? visits : calendar ? matches.filter(a => a.date === selected) : matches;
  const weekday = dateOf(today).toLocaleDateString("en-US", { weekday: "long" });
  const team = salon?.stylists || [];
  const heading = daily ? "Today’s appointments" : calendar
    ? date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })
    : "All appointments";

  async function confirm(id: string) {
    setBusy(id);
    setError("");
    try {
      await onConfirmAppointment(id);
    } catch {
      setError("Couldn’t confirm this appointment. Please try again.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="page halo-schedule">
      <ShellTitle
        eyebrow={dateOf(today).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
        title={view}
        copy={daily ? "Review today’s schedule and incoming requests." : calendar
          ? "Select a date to review its bookings." : "Find a booking and confirm guest requests."}
        action={<button className="primary" onClick={onNew}><Plus size={17}/>New consultation</button>}
      />
      <div className="halo-schedule-tabs" role="group" aria-label="Schedule view">
        {views.map((name, i) => {
          const Icon = [Clock, List, CalendarDays][i];
          return <button key={name} aria-pressed={view === name} onClick={() => setView(name)}>
            <Icon size={16}/>{name}
          </button>;
        })}
      </div>
      {daily ? (
        <div className="halo-schedule-stats">
          <article className="panel"><CalendarDays/><span>Today’s visits</span>
            <strong>{visits.length}</strong><small>{confirmed.length} confirmed</small>
          </article>
          <article className="panel"><IndianRupee/><span>Confirmed value</span>
            <strong>{confirmed.every(a => typeof a.price === "number")
              ? money(confirmed.reduce((sum, a) => sum + (a.price ?? 0), 0)) : "—"}</strong>
            <small>Across {confirmed.length} confirmed {confirmed.length === 1 ? "visit" : "visits"}</small>
          </article>
          <article className="panel"><Clock/><span>Awaiting confirmation</span>
            <strong>{pending.length}</strong>
            <button onClick={() => {
              search(""); setStaff(""); setService(""); setStatus("Requested"); setView("Appointments");
            }}>Review all dates <ChevronRight size={14}/></button>
          </article>
        </div>
      ) : (
        <div className="panel halo-schedule-tools">
          <label className="halo-schedule-search"><Search size={17} aria-hidden="true"/>
            <input type="search" aria-label="Search appointments" placeholder="Guest, phone, service or date"
              value={query} onChange={e => search(e.target.value)}/>
          </label>
          <select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {["Requested", "Confirmed", "Cancelled"].map(s => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="Stylist" value={staff} onChange={e => setStaff(e.target.value)}>
            <option value="">All stylists</option>
            {[...new Set(sorted.map(a => a.stylist).filter(Boolean))].sort().map(s => <option key={s}>{s}</option>)}
          </select>
          <select aria-label="Service" value={service} onChange={e => setService(e.target.value)}>
            <option value="">All services</option>
            {[...new Set(sorted.map(a => a.service))].sort().map(s => <option key={s}>{s}</option>)}
          </select>
          {(query || status || staff || service) && <button onClick={() => {
            search(""); setStatus(""); setStaff(""); setService("");
          }}>Clear filters</button>}
        </div>
      )}
      {calendar && (
        <section className="panel halo-schedule-calendar">
          <div className="halo-schedule-bar">
            <button aria-label={"Previous " + period} onClick={() => move(-1)}><ChevronLeft size={17}/></button>
            <input type="date" aria-label="Selected date" value={selected}
              onChange={e => e.target.value && select(e.target.value)}/>
            <button aria-label={"Next " + period} onClick={() => move(1)}><ChevronRight size={17}/></button>
            <button onClick={() => select(today)}>Today</button>
            <div className="halo-schedule-tabs">
              {periods.map(p => <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>{p}</button>)}
            </div>
          </div>
          {period !== "Day" && <div className="halo-schedule-grid">
            {["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(d => <small key={d}>{d}</small>)}
            {Array.from({ length: days }, (_, i) => {
              const d = shift(start, i - offset);
              const key = keyOf(d);
              const bookings = matches.filter(a => a.date === key);
              return <button key={key} aria-label={key + ", " + bookings.length + " bookings"}
                aria-pressed={key === selected} aria-current={key === today ? "date" : undefined}
                data-outside={d.getMonth() !== date.getMonth()} onClick={() => select(key)}>
                {d.getDate()}
                {bookings.length > 0 && <span>{bookings.length}<i>{bookings.length === 1 ? " booking" : " bookings"}</i></span>}
              </button>;
            })}
          </div>}
        </section>
      )}
      <div className={daily ? "halo-schedule-layout" : "halo-schedule-list"}>
        <section className="panel halo-schedule-agenda">
          <h2>{heading} <small>{rows.length}</small></h2>
          {error && <p role="alert">{error}</p>}
          {!rows.length && <div className="halo-schedule-empty"><CalendarDays size={30}/>
            {daily ? "No active appointments today." : "No bookings match this view."}
          </div>}
          {rows.map(a => (
            <article className="halo-schedule-row" key={a.id}>
              <time>{a.time}{view === "Appointments" && <small>{a.date}</small>}</time>
              <details>
                <summary><b>{a.guestName || "Guest"}</b>
                  <small>{a.service} · {a.stylist || "Unassigned"}</small>
                </summary>
                <div className="halo-schedule-info">
                  {branch(a) && <span>{branch(a)}</span>}
                  {a.guestPhone && <span>{a.guestPhone}</span>}
                  {a.guestEmail && <span>{a.guestEmail}</span>}
                  {!!a.durationMinutes && <span>{a.durationMinutes} min</span>}
                  {typeof a.price === "number" && <span>{money(a.price)}</span>}
                  {a.notes && <span>{a.notes}</span>}
                </div>
              </details>
              <span className="halo-schedule-status" data-state={a.status}>{a.status}</span>
              {a.status === "Requested" && <button className="primary" disabled={!!busy}
                onClick={() => confirm(a.id)}><Check size={15}/>{busy === a.id ? "Confirming…" : "Confirm"}</button>}
            </article>
          ))}
        </section>
        {daily && <aside className="halo-schedule-side">
          <section className="panel">
            <h2>Next seven days</h2>
            <div className="schedule-week">
              {upcoming.map(({ key, label, count }) => (
                <button key={key} aria-label={key + ", " + count + " active visits. Open calendar"}
                  aria-current={key === today ? "date" : undefined}
                  onClick={() => {
                    select(key); setPeriod("Week"); search(""); setStaff("");
                    setStatus(""); setService(""); setView("Calendar");
                  }}>
                  {count}
                  <span><i style={{ height: (100 * count / peak) + "%" }}/></span>
                  {label}
                </button>
              ))}
            </div>
          </section>
          <section className="panel">
            <h2>Quick actions</h2>
            <button onClick={onPassport}><BookOpen size={17}/>Hair passport<ChevronRight size={15}/></button>
            <button onClick={onStudioData}><BarChart3 size={17}/>Studio data<ChevronRight size={15}/></button>
          </section>
          {!!team.length && <section className="panel">
            <h2><Users size={18}/>Team today</h2>
            {team.map(name => {
              const schedule = salon?.stylistSchedules?.[name];
              const count = visits.filter(a => a.stylist === name).length;
              return <div className="halo-schedule-member" key={name}>
                <span aria-hidden="true">{name.trim().slice(0, 1)}</span>{name}
                <small>{schedule?.leaveDates.includes(today) ? "On leave" :
                  schedule && !schedule.workingDays.includes(weekday) ? "Day off" :
                  count + (count === 1 ? " visit" : " visits")}</small>
              </div>;
            })}
          </section>}
        </aside>}
      </div>
    </section>
  );
}
