import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  MapPin,
  Plus,
  Scissors,
  Search,
  X,
} from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import { useToast } from "../components/Toast";
import { getApiErrorMessage, PHONE_PATTERN, request } from "../api";
import type { Appointment, SalonBranch, SalonConfig } from "../types";
import { BannerStrip } from "../components/BannerStrip";

const pad = (value: number) => String(value).padStart(2, "0");
const toDateValue = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
function removePastSlots(slots: string[], selectedDate: string) {
  const now = new Date();
  if (selectedDate !== toDateValue(now)) return slots;
  return slots.filter((slot) => {
    const match = slot.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return true;
    let hour = Number(match[1]);
    const minute = Number(match[2]);
    const meridiem = match[3].toUpperCase();
    if (meridiem === "PM" && hour !== 12) hour += 12;
    if (meridiem === "AM" && hour === 12) hour = 0;
    return hour * 60 + minute > now.getHours() * 60 + now.getMinutes();
  });
}
function calendarDays(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first);
  start.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    return date;
  });
}

function fallbackBranch(salon: SalonConfig): SalonBranch {
  return {
    id: "main",
    name: salon.name || "Main branch",
    location: salon.location,
    active: true,
    openingHours: salon.openingHours,
    closedDays: salon.closedDays,
    services: salon.services,
    stylists: salon.stylists,
  };
}

function BookingSelect({
  label,
  value,
  options,
  getLabel,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  getLabel?: (option: string) => string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(
    Math.max(0, options.indexOf(value)),
  );
  const wrapperRef = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(0, options.indexOf(value));
  const selectedLabel = options[selectedIndex]
    ? getLabel
      ? getLabel(options[selectedIndex])
      : options[selectedIndex]
    : "Select an option";
  useEffect(() => setHighlighted(selectedIndex), [selectedIndex]);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const choose = (option: string) => {
    onChange(option);
    setOpen(false);
  };
  const move = (direction: number) =>
    setHighlighted((current) =>
      Math.min(options.length - 1, Math.max(0, current + direction)),
    );
  return (
    <div className="field booking-select-field" ref={wrapperRef}>
      <label>{label}</label>
      <div className={`booking-select${open ? " is-open" : ""}`}>
        <button
          type="button"
          className="booking-select-trigger"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setOpen(true);
              move(1);
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              move(-1);
            }
            if (event.key === "Enter" && open) {
              event.preventDefault();
              if (options[highlighted]) choose(options[highlighted]);
            }
            if (event.key === "Escape") setOpen(false);
          }}
        >
          <span>{selectedLabel}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
        {open && (
          <div
            className="booking-select-menu"
            role="listbox"
            aria-label={label}
          >
            {options.map((option, index) => (
              <button
                type="button"
                role="option"
                aria-selected={option === value}
                className={`booking-select-option${index === highlighted ? " is-highlighted" : ""}${option === value ? " is-selected" : ""}`}
                key={option}
                onMouseEnter={() => setHighlighted(index)}
                onClick={() => choose(option)}
              >
                {getLabel ? getLabel(option) : option}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const steps = ["Services", "Staff & time", "Review"];
const titles = ["Choose services", "Choose staff & time", "Booking review", "Request sent", "My appointments"];
const formatDate = (value: string) =>
  new Date(value + "T00:00:00").toLocaleDateString("en-IN", {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  });
const money = (value: number) => "₹" + value.toLocaleString("en-IN");
function category(name: string) {
  if (/eyelash|eyebrow/i.test(name)) return "Other";
  return /manicure|pedicure|nail|massage|foot/i.test(name) ? "Nails & spa" : "Hair";
}

export function AppointmentsScreen({
  appointments,
  onCreate,
  onCancel,
  onReschedule,
  salon,
  onNavigate,
}: {
  appointments: Appointment[];
  onCreate: (appointment: Appointment) => void;
  onCancel: (id: string) => void;
  onReschedule: (id: string, date: string, time: string) => void;
  salon: SalonConfig;
  onNavigate?: (path: string) => void;
}) {
  const { showToast } = useToast();
  const [step, setStep] = useState(0);
  const [search, setSearch] = useState("");
  const [budget, setBudget] = useState("");
  const [minutes, setMinutes] = useState("");
  function resetFilters() {
    setSearch(""); setBudget(""); setMinutes(""); setFilter("All");
  }
  const [filter, setFilter] = useState("All");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [moving, setMoving] = useState(false);
  const [slotError, setSlotError] = useState("");
  const [moveError, setMoveError] = useState("");
  const [receipt, setReceipt] = useState<Appointment | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const page = useRef<HTMLElement>(null);
  const changeStep = (next: number) => {
    setStep(next);
    page.current?.focus({ preventScroll: true });
    page.current?.scrollIntoView({ block: "start" });
  };
  const today = new Date();
  const branches = useMemo(
    () =>
      (salon.branches?.length
        ? salon.branches
        : [fallbackBranch(salon)]
      ).filter((branch) => branch.active !== false),
    [salon],
  );
  const [month, setMonth] = useState(
    () => new Date(today.getTime() + 7 * 86400000),
  );
  const [branchId, setBranchId] = useState(branches[0]?.id || "main");
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [date, setDate] = useState(
    toDateValue(new Date(today.getTime() + 7 * 86400000)),
  );
  const [time, setTime] = useState("");
  const [availableTimes, setAvailableTimes] = useState<string[]>([]);
  const [stylist, setStylist] = useState("");
  const [notes, setNotes] = useState("");
  const [phone, setPhone] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [rescheduling, setRescheduling] = useState<Appointment | null>(null);
  const [rescheduleMonth, setRescheduleMonth] = useState(
    new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");
  const [rescheduleTimes, setRescheduleTimes] = useState<string[]>([]);
  const days = useMemo(() => calendarDays(month), [month]);
  const rescheduleDays = useMemo(
    () => calendarDays(rescheduleMonth),
    [rescheduleMonth],
  );
  const branch = branches.find((item) => item.id === branchId) || branches[0];
  const services = branch?.services?.length ? branch.services : salon.services;
  const stylists = branch?.stylists?.length ? branch.stylists : salon.stylists;
  const stylistSchedule = salon.stylistSchedules?.[stylist];
  const rescheduleBranch = rescheduling
    ? branches.find((item) => item.id === rescheduling.branchId) || branch
    : branch;
  const rescheduleSchedule = rescheduling
    ? salon.stylistSchedules?.[rescheduling.stylist]
    : undefined;

  useEffect(() => {
    if (!branches.some((item) => item.id === branchId))
      setBranchId(branches[0]?.id || "main");
  }, [branchId, branches]);
  useEffect(() => {
    void request<{ phone?: string }>("/customers/me")
      .then((profile) => setPhone(profile.phone || ""))
      .catch(() => undefined);
  }, []);
  const service = selectedServices.join(", ");
  useEffect(() => {
    setSelectedServices((current) =>
      current.filter((item) => services.includes(item)).length
        ? current.filter((item) => services.includes(item))
        : services[0]
          ? [services[0]]
          : [],
    );
    setStylist((current) =>
      stylists.includes(current) ? current : stylists[0] || "",
    );
  }, [branchId, services, stylists]);
  useEffect(() => {
    let active = true;
    setSlotError("");
    setAvailableTimes([]);
    setLoading(Boolean(branch && service && stylist));
    if (!branch || !service || !stylist) return undefined;
    void request<string[]>(
      `/appointments/slots?date=${encodeURIComponent(date)}&salonId=${encodeURIComponent(salon.id || "")}&branchId=${encodeURIComponent(branch.id)}&stylist=${encodeURIComponent(stylist)}&service=${encodeURIComponent(service)}`,
    )
      .then((slots) => {
        if (!active) return;
        const usable = removePastSlots(slots, date);
        setLoading(false);
        setAvailableTimes(usable);
        setTime((current) =>
          usable.includes(current) ? current : usable[0] || "",
        );
      })
      .catch(() => {
        if (active) {
          setLoading(false);
          setSlotError("Could not load times. Select a date to try again.");
          setAvailableTimes([]);
          setTime("");
        }
      });
    return () => {
      active = false;
    };
  }, [branch, date, service, stylist]);
  useEffect(() => {
    let active = true;
    if (!rescheduling || !rescheduleBranch || !rescheduleDate) return undefined;
    dialog.current?.showModal();
    setMoving(true);
    setMoveError("");
    setRescheduleTimes([]);
    void request<string[]>(
      `/appointments/slots?date=${encodeURIComponent(rescheduleDate)}&salonId=${encodeURIComponent(salon.id || "")}&branchId=${encodeURIComponent(rescheduleBranch.id)}&stylist=${encodeURIComponent(rescheduling.stylist)}&service=${encodeURIComponent(rescheduling.service)}`,
    )
      .then((slots) => {
        if (!active) return;
        const usable = removePastSlots(slots, rescheduleDate);
        setMoving(false);
        setRescheduleTimes(usable);
        setRescheduleTime((current) =>
          usable.includes(current) ? current : usable[0] || "",
        );
      })
      .catch(() => {
        if (active) {
          setMoving(false);
          setMoveError("Could not load times. Select another date to try again.");
          setRescheduleTimes([]);
          setRescheduleTime("");
        }
      });
    return () => {
      active = false;
    };
  }, [rescheduleBranch, rescheduleDate, rescheduling]);

  const selectDate = (value: string) => {
    setDate(value);
    const next = new Date(`${value}T00:00:00`);
    setMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  };
  const selectRescheduleDate = (value: string) => {
    setRescheduleDate(value);
    const next = new Date(`${value}T00:00:00`);
    setRescheduleMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  };
  const submit = async () => {
    if (saving || !time || !branch || !availableTimes.includes(time)) return;
    const normalizedPhone = phone.trim();
    if (normalizedPhone && !PHONE_PATTERN.test(normalizedPhone)) {
      setPhoneError(
        "Enter a valid mobile number, for example +91 98450 12345.",
      );
      return;
    }
    setPhoneError("");
    setSaving(true);
    try {
      if (normalizedPhone)
        await request("/customers/me", {
          method: "PATCH",
          body: JSON.stringify({ phone: normalizedPhone }),
        });
      const draft: Appointment = {
        id: `appointment-${Date.now()}`,
        salonId: salon.id,
        service,
        branchId: branch.id,
        date,
        time,
        stylist,
        notes,
        guestPhone: normalizedPhone,
        status: "Requested",
      };
      await onCreate(draft);
      setReceipt(draft);
      changeStep(3);
      setNotes("");
      showToast("Appointment request sent to the salon.");
    } catch (error) {
      showToast(
        getApiErrorMessage(
          error,
          "Could not create the appointment. Please try again.",
        ),
        "error",
      );
    } finally {
      setSaving(false);
    }
  };
  const openReschedule = (appointment: Appointment) => {
    const next = new Date(`${appointment.date}T00:00:00`);
    setRescheduling(appointment);
    setRescheduleDate(appointment.date);
    setRescheduleMonth(new Date(next.getFullYear(), next.getMonth(), 1));
    setRescheduleTime("");
  };
  const submitReschedule = async () => {
    if (saving || !rescheduling || !rescheduleDate || !rescheduleTime) return;
    setSaving(true);
    try {
      await onReschedule(rescheduling.id, rescheduleDate, rescheduleTime);
      setRescheduling(null);
      showToast("Appointment rescheduled and sent for confirmation.");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not reschedule the appointment.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };
  const isClosed = (
    value: string,
    selectedBranch: SalonBranch | undefined,
    selectedSchedule:
      | { workingDays: string[]; leaveDates: string[] }
      | undefined,
  ) => {
    const weekday = new Date(`${value}T00:00:00`).toLocaleDateString("en-US", {
      weekday: "long",
    });
    return Boolean(
      selectedBranch &&
        (selectedBranch.closedDays.includes(weekday) ||
          Boolean(
            selectedSchedule &&
              (!selectedSchedule.workingDays.includes(weekday) ||
                selectedSchedule.leaveDates.includes(value)),
          )),
    );
  };
  const renderSchedule = (move: boolean) => {
    const current = move ? rescheduleMonth : month;
    const setCurrent = move ? setRescheduleMonth : setMonth;
    const selected = move ? rescheduleDate : date;
    const select = move ? selectRescheduleDate : selectDate;
    const slots = move ? rescheduleTimes : availableTimes;
    const error = move ? moveError : slotError;
    const busy = move ? moving : loading;
    const shift = (offset: number) =>
      setCurrent(new Date(current.getFullYear(), current.getMonth() + offset, 1));
    return (
      <>
        <div className="calendar-panel">
          <div className="calendar-header">
            <button className="icon-button" aria-label="Previous month" onClick={() => shift(-1)}>
              <ChevronLeft size={16} />
            </button>
            <b>{current.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</b>
            <button className="icon-button" aria-label="Next month" onClick={() => shift(1)}>
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="calendar-weekdays">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => <span key={day}>{day}</span>)}
          </div>
          <div className="calendar-grid">
            {(move ? rescheduleDays : days).map(day => {
              const value = toDateValue(day);
              const closed = isClosed(value, move ? rescheduleBranch : branch,
                move ? rescheduleSchedule : stylistSchedule);
              return (
                <button key={value} aria-label={formatDate(value)} aria-pressed={selected === value}
                  className={["calendar-day", selected === value && "selected",
                    day.getMonth() !== current.getMonth() && "outside"].filter(Boolean).join(" ")}
                  disabled={saving || value < toDateValue(today) || closed}
                  onClick={() => select(value)}>
                  <b>{day.getDate()}</b>
                  {closed && <small>Closed</small>}
                </button>
              );
            })}
          </div>
        </div>
        <b className="visit-line"><Clock3 size={16}/> {formatDate(selected)}</b>
        <div className="visit-slots" aria-live="polite">
          {busy ? "Checking availability…" : error || (slots.length ? slots.map(slot => (
            <button key={slot} disabled={saving} aria-pressed={(move ? rescheduleTime : time) === slot}
              onClick={() => move ? setRescheduleTime(slot) : setTime(slot)}>{slot}</button>
          )) : "No slots available for this date.")}
        </div>
      </>
    );
  };

  const catalog = services.map(name => {
    const item = salon.serviceDetails?.find(entry => entry.active !== false && entry.name === name);
    const price = item?.discountPrice && item.discountPrice > 0 && item.discountPrice < item.price
      ? item.discountPrice : item?.price;
    return { name, price, savings: (item?.price ?? 0) - (price ?? 0), minutes: item?.durationMinutes, offer: item?.offerText };
  });
  const chosen = catalog.filter(item => selectedServices.includes(item.name));
  const savings = chosen.reduce((sum, item) => sum + item.savings, 0);
  const filtered = catalog.filter(item =>
    (filter === "All" || category(item.name) === filter) &&
    item.name.toLowerCase().includes(search.trim().toLowerCase()) &&
    (!budget || (item.price != null && item.price <= Number(budget))) &&
    (!minutes || (item.minutes != null && item.minutes <= Number(minutes)))
  );
  const total = chosen.length && chosen.every(item => item.price != null)
    ? money(chosen.reduce((sum, item) => sum + (item.price ?? 0), 0)) : null;
  const duration = chosen.every(item => item.minutes)
    ? chosen.reduce((sum, item) => sum + (item.minutes ?? 0), 0) : 0;
  const ready = Boolean(branch && service && stylist && time && availableTimes.includes(time) && !loading);
  const saved = receipt && appointments.find(item =>
    item.id === receipt.id || (item.date === receipt.date && item.time === receipt.time &&
      item.branchId === receipt.branchId && item.stylist === receipt.stylist &&
      item.service === receipt.service && item.salonId === receipt.salonId && item.status !== "Cancelled"));
  const visit = saved || receipt;
  const upcoming = (item: Appointment) => item.status !== "Cancelled" &&
    item.date >= toDateValue(today) && removePastSlots([item.time], item.date).length > 0;
  const groups = [
    { title: "Upcoming", items: appointments.filter(upcoming).sort((a,b) => a.date.localeCompare(b.date)) },
    { title: "Past & cancelled", items: appointments.filter(item => !upcoming(item)).sort((a,b) => b.date.localeCompare(a.date)) },
  ];

  return (
    <section className="page visit-flow" ref={page} tabIndex={-1}>
      <ShellTitle eyebrow={step < 3 ? salon.name : "Appointments"} title={titles[step]}
        copy={["Select one or more services for your visit.", "Choose a stylist and an available time.",
          "Check the details before sending your request.", "The salon will confirm your appointment.",
          "Review your visits and manage upcoming bookings."][step]}
        action={step < 3 ? (
          <button className="soft" disabled={saving} onClick={() => changeStep(4)}>
            <CalendarDays size={16}/> My appointments
          </button>
        ) : step === 4 ? (
          <button className="primary" onClick={() => changeStep(0)}><Plus size={16}/> Book a visit</button>
        ) : undefined}
      />
      <BannerStrip onNavigate={onNavigate} collapsible />
      {step < 3 && <>
        <ol className="visit-steps" aria-label="Booking progress">
          {steps.map((name, index) => (
            <li key={name} aria-current={index === step ? "step" : undefined}>
              <button disabled={saving || index >= step} onClick={() => changeStep(index)}>
                <span>{index < step ? <Check size={15}/> : pad(index + 1)}</span>{name}
              </button>
            </li>
          ))}
        </ol>
        <div className="visit-layout">
          <section className="panel visit-stack">
            {step === 0 && <>
              <BookingSelect label="Choose a branch" value={branch?.id || ""}
                options={branches.map(item => item.id)}
                getLabel={id => {
                  const item = branches.find(entry => entry.id === id);
                  return [item?.name, item?.location].filter(Boolean).join(" · ");
                }}
                onChange={id => { setBranchId(id); resetFilters(); }} />
              <div className="visit-row visit-menu-head">
                <h2>Service menu</h2>
                <span className="visit-caption" aria-live="polite">{chosen.length} selected</span>
              </div>
              {(catalog.length > 1 || search || budget || minutes) && <div className="service-finder">
                <label><Search size={16}/> Find a service
                  <input type="search" placeholder="Search by name" value={search} onChange={e => setSearch(e.target.value)}/>
                </label>
                <label>Max price (₹)
                  <input type="number" min="0" placeholder="Any price" value={budget} onChange={e => setBudget(e.target.value)}/>
                </label>
                <label>Max time
                  <select value={minutes} onChange={e => setMinutes(e.target.value)}>
                    <option value="">Any duration</option>
                    {[15,30,45,60,90,120].map(n => <option key={n} value={n}>{n} min</option>)}
                  </select>
                </label>
              </div>}
              <div className="visit-slots visit-filters" role="group" aria-label="Service category">
                {new Set(services.map(category)).size > 1 && ["All", ...new Set(services.map(category))].map(name =>
                  <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>)}
              </div>
                {(search || budget || minutes || filter !== "All") &&
                  <button onClick={resetFilters}>Clear filters <X size={14}/></button>}
              <div className="visit-menu">
              {!branch || !catalog.length ? <p>No services available.</p> :
                !filtered.length ? <p role="status">No services match these filters.</p> : filtered.map(item => {
                  const active = selectedServices.includes(item.name);
                  return (
                    <button className="visit-service" key={item.name} aria-pressed={active}
                      onClick={() => setSelectedServices(active
                        ? selectedServices.filter(name => name !== item.name) : [...selectedServices, item.name])}>
                      <span><b>{item.name}</b>
                        {item.minutes != null && <small><Clock3 size={13}/> {item.minutes} min</small>}
                        {item.offer && <small className="visit-offer">{item.offer}</small>}
                      </span>
                      <strong>{item.price == null ? "Ask salon" : money(item.price)}</strong>
                      {active ? <Check size={18}/> : <Plus size={18}/>}
                    </button>
                  );
                })}
              </div>
            </>}
            {step === 1 && <>
              <BookingSelect label="Preferred stylist" value={stylist} options={stylists} onChange={setStylist}/>
              {salon.stylistProfiles?.[stylist]?.bio && <p>{salon.stylistProfiles[stylist].bio}</p>}
              {renderSchedule(false)}
            </>}
            {step === 2 && <>
              <h2>Visit details</h2>
              <b className="visit-line"><CalendarDays size={17}/> {formatDate(date)} · {time}</b>
              <div className="visit-line"><Scissors size={17}/> {stylist}</div>
              {!ready && <p role="alert">Check availability in Staff &amp; time before sending.</p>}
              <h2>Contact & preferences</h2>
              <div className={`field${phoneError ? " has-error" : ""}`}>
                <label htmlFor="visit-phone">Mobile number</label>
                <input id="visit-phone" type="tel" disabled={saving}
                  value={phone}
                  onChange={(event) => {
                    setPhone(event.target.value);
                    if (phoneError) setPhoneError("");
                  }}
                  onBlur={() => {
                    const value = phone.trim();
                    if (value && !PHONE_PATTERN.test(value))
                      setPhoneError(
                        "Enter a valid mobile number, for example +91 98450 12345.",
                      );
                  }}
                  placeholder="+91 98450 12345"
                  aria-invalid={Boolean(phoneError)}
                />
                {phoneError && <small className="field-error">{phoneError}</small>}
              </div>
              <div className="field">
                <label htmlFor="visit-notes">Anything you’d like us to know?</label>
                <textarea id="visit-notes" disabled={saving} value={notes}
                  onChange={event => setNotes(event.target.value)} placeholder="Tell us about your hair goals…"/>
              </div>
            </>}
          </section>
          <aside className="panel visit-stack visit-summary">
            <header>
              <span className="visit-caption">Booking summary</span>
              <h2>{salon.name}</h2>
              <div className="visit-line"><MapPin size={16}/> {[branch?.name, branch?.location || salon.location].filter(Boolean).join(" · ")}</div>
            </header>
            {step > 0 && <button className="edit-visit" disabled={saving} onClick={() => changeStep(0)}>Edit services</button>}
            {chosen.map(item => <div className="visit-row visit-item" key={item.name}>
              <span>{item.name}</span><b>{item.price == null ? "Ask salon" : money(item.price)}</b>
              {step === 0 && <button aria-label={`Remove ${item.name}`} onClick={() => setSelectedServices(selectedServices.filter(name => name !== item.name))}><X size={15}/></button>}
            </div>)}
            {savings > 0 && <span className="visit-saving">You save {money(savings)} on this visit</span>}
            {!chosen.length && <p>Select a service to continue.</p>}
            {step > 0 && <div className="visit-itinerary">
              <div className="visit-line"><Scissors size={16}/> {stylist}</div>
              <div className="visit-line"><CalendarDays size={16}/> {formatDate(date)} {ready && time}</div>
            </div>}
            {!!chosen.length && <div className="visit-row visit-total">
              <b>Estimate {duration > 0 && "· " + duration + " min"}</b>
              <strong>{total ?? "Ask salon"}</strong>
            </div>}
            <button className="primary" disabled={saving || !branch || !service || (step > 0 && !ready)}
              onClick={() => step === 2 ? void submit() : changeStep(step + 1)}>
              {saving ? "Sending…" : ["Continue", "Review booking", "Request appointment"][step]}
              <ChevronRight size={16}/>
            </button>
          </aside>
        </div>
      </>}
      {step === 3 && visit && (
        <section className="panel visit-stack visit-success" role="status">
          <Check size={44}/>
          <h2>{visit.service}</h2>
          <b>{formatDate(visit.date)} · {visit.time}</b>
          <div>{salon.name} · {branch?.name} · {visit.stylist}</div>
          {saved && <small>Booking reference · {saved.id}</small>}
          <button className="primary" onClick={() => changeStep(4)}>View my appointments</button>
        </section>
      )}
      {step === 4 && groups.map(group => (
        <section className="panel visit-stack visit-history" key={group.title}>
          <div className="visit-row">
            <h2>{group.title}</h2>
            <span className="visit-caption">{group.items.length} {group.items.length === 1 ? "visit" : "visits"}</span>
          </div>
          {!group.items.length && <p className="visit-empty">No {group.title.toLowerCase()} visits.</p>}
          {group.items.map(item => (
            <article key={item.id} className="visit-entry">
              <time dateTime={item.date} aria-hidden="true">
                {new Date(item.date + "T00:00:00").toLocaleDateString("en-IN", {month: "short"})}
                <strong>{item.date.slice(-2)}</strong>
              </time>
              <div className="visit-info">
                <b>{item.service}</b>
                <p>{formatDate(item.date)} · {item.time} · {item.stylist}</p>
                <details>
                  <summary>View details</summary>
                  <p>{branches.find(entry => entry.id === item.branchId)?.name || branch?.name || "Main branch"}</p>
                  <p>Reference · {item.id}</p>
                  {item.price != null && <p>{money(item.price)}</p>}
                  {item.notes && <p>{item.notes}</p>}
                </details>
              </div>
              <span className="visit-badge" data-status={item.status}>{item.status}</span>
              {["Requested", "Confirmed"].includes(item.status) &&
                <div className="visit-line">
                  <button className="soft" onClick={() => openReschedule(item)}>Reschedule</button>
                  <button className="text-button" onClick={() => onCancel(item.id)}>Cancel</button>
                </div>}
            </article>
          ))}
        </section>
      ))}
      {rescheduling && (
        <dialog ref={dialog} className="visit-dialog" aria-label="Reschedule appointment"
          onCancel={event => saving ? event.preventDefault() : setRescheduling(null)}
          onClick={event => { if (!saving && event.target === event.currentTarget) setRescheduling(null); }}>
          <section className="panel visit-stack">
            <div className="visit-row">
              <h2>Choose a new time</h2>
              <button className="icon-button" aria-label="Close" disabled={saving}
                onClick={() => setRescheduling(null)}><X size={17}/></button>
            </div>
            <b>{rescheduling.service} · {rescheduling.stylist} · {rescheduleBranch?.name}</b>
            <div>Current visit · {formatDate(rescheduling.date)} · {rescheduling.time}</div>
            {renderSchedule(true)}
            <div className="visit-row">
              <button className="soft" disabled={saving} onClick={() => setRescheduling(null)}>Keep current time</button>
              <button className="primary" disabled={saving || moving || !rescheduleTimes.includes(rescheduleTime)}
                onClick={() => void submitReschedule()}>{saving ? "Saving…" : "Save new time"}</button>
            </div>
          </section>
        </dialog>
      )}
    </section>
  );
}
