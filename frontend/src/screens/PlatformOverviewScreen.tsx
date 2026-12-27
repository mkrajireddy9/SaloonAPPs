import { useEffect, useState } from "react";
import { BarChart3, Building2, CalendarDays, CheckCircle2, Search, SlidersHorizontal } from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import { request } from "../api";

type PlatformItem = {
  salon: { id: string; name: string; active: boolean };
  metrics: { totalBookings: number; confirmedBookings: number; revenue: number };
  consultations: number;
};
type StatusFilter = "all" | "active" | "inactive";
type BookingFilter = "all" | "with-bookings" | "without-bookings";

export function PlatformOverviewScreen({ onManage }: { onManage: () => void }) {
  const [items, setItems] = useState<PlatformItem[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [bookingFilter, setBookingFilter] = useState<BookingFilter>("all");
  const [section, setSection] = useState("Performance");
  const [state, setState] = useState("Loading salons…");
  useEffect(() => {
    void request<{ items: PlatformItem[] }>("/dashboard/platform")
      .then((result) => { setItems(result.items); setState(""); })
      .catch(() => setState("Unable to load salon performance."));
  }, []);
  const visibleItems = items.filter((item) => {
    const matchesSearch = !search.trim() || item.salon.name.toLowerCase().includes(search.trim().toLowerCase());
    const matchesStatus = status === "all" || (status === "active" ? item.salon.active : !item.salon.active);
    const hasBookings = item.metrics.totalBookings > 0;
    const matchesBookings = bookingFilter === "all" || (bookingFilter === "with-bookings" ? hasBookings : !hasBookings);
    return matchesSearch && matchesStatus && matchesBookings;
  });
  const active = visibleItems.filter((item) => item.salon.active).length;
  const inactive = visibleItems.length - active;
  const bookings = visibleItems.reduce((sum, item) => sum + item.metrics.totalBookings, 0);
  const confirmed = visibleItems.reduce((sum, item) => sum + item.metrics.confirmedBookings, 0);
  const revenue = visibleItems.reduce((sum, item) => sum + item.metrics.revenue, 0);
  const activeShare = visibleItems.length ? Math.round((active / visibleItems.length) * 100) : 0;
  const chartItems = [...visibleItems]
    .sort((a, b) => b.metrics.totalBookings - a.metrics.totalBookings)
    .slice(0, 6);
  const maxBookings = Math.max(...chartItems.map((item) => item.metrics.totalBookings), 1);
  const maxRevenue = Math.max(...chartItems.map((item) => item.metrics.revenue), 1);
  return (
    <section className="page platform-overview-page">
      <ShellTitle
        eyebrow="Platform Admin"
        title="Overview"
        copy="Compare bookings and confirmed revenue across salons."
        back="Manage salons"
        onBack={onManage}
      />
      {state ? <p role="status" className="panel halo-operations-note">{state}</p> : <>
      <section className="platform-overview-filters panel">
        <div className="platform-filter-heading">
          <span className="round-icon sage"><SlidersHorizontal size={16} /></span>
          <div><b>Filter salons</b><small>Update the metrics and charts below.</small></div>
        </div>
        <div className="platform-filter-controls">
          <label className="platform-filter-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search salons" placeholder="Search salons" /></label>
          <label><span>Salon status</span><select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)}><option value="all">All salons</option><option value="active">Active only</option><option value="inactive">Inactive only</option></select></label>
          <label><span>Booking activity</span><select value={bookingFilter} onChange={(event) => setBookingFilter(event.target.value as BookingFilter)}><option value="all">All booking activity</option><option value="with-bookings">With bookings</option><option value="without-bookings">No bookings</option></select></label>
          {(search || status !== "all" || bookingFilter !== "all") && <button className="text-button platform-filter-clear" onClick={() => { setSearch(""); setStatus("all"); setBookingFilter("all"); }}>Clear filters</button>}
        </div>
        <small className="platform-filter-result">Showing {visibleItems.length} of {items.length} salons</small>
      </section>
      <div className="overview-metrics">
        {[
          {icon: Building2, label: "Total salons", value: items.length, detail: "Across the platform"},
          {icon: CheckCircle2, label: "Active salons", value: active, detail: inactive + " inactive in view"},
          {icon: CalendarDays, label: "Total bookings", value: bookings, detail: confirmed + " confirmed"},
          {icon: BarChart3, label: "Confirmed revenue", value: "₹" + revenue.toLocaleString("en-IN"),
            detail: confirmed ? "₹" + Math.round(revenue / confirmed).toLocaleString("en-IN") + " per confirmed booking" : "No confirmed bookings"},
        ].map(({icon: Icon, label, value, detail}) => <article className="panel" key={label}>
          <span><Icon size={17}/>{label}</span><strong>{value}</strong>
          <small>{detail}</small>
        </article>)}
      </div>
      <nav className="halo-operations-tabs" aria-label="Platform reports">
        {["Performance", "Salon activity"].map(name => <button key={name} aria-pressed={section === name} onClick={() => setSection(name)}>{name}</button>)}
      </nav>
      {section === "Performance" ? <div className="halo-operations-charts">
        <section className="panel platform-chart-card">
          <div className="chart-heading"><div><b>Salon health</b><small>Active salons in this view</small></div><BarChart3 size={18} /></div>
          <div className="health-chart">
            <div className="overview-gauge">
              <svg viewBox="0 0 220 118" aria-hidden="true">
                <path d="M12 108 A98 98 0 0 1 208 108" />
                {!!active && <path d="M12 108 A98 98 0 0 1 208 108" pathLength="100"
                  strokeDasharray={100 * active / visibleItems.length + " 100"} />}
              </svg>
              <b>{visibleItems.length ? activeShare + "%" : "—"}</b>
            </div>
            <div className="health-legend">
              <span><i className="legend-dot active" />Active <strong>{active}</strong></span>
              <span><i className="legend-dot inactive" />Inactive <strong>{inactive}</strong></span>
              <small>{items.length ? `${items.length} total salons` : "No salons yet"}</small>
            </div>
          </div>
        </section>
        <section className="panel platform-chart-card">
          <div className="chart-heading"><div><b>Bookings by salon</b><small>Top salons by volume · Confirmed / total</small></div><CalendarDays size={18} /></div>
          {chartItems.length ? <div className="bar-chart" aria-label="Bookings by salon">
            {chartItems.map((item) => <div className="bar-row" key={item.salon.id}>
              <div className="bar-label"><span title={item.salon.name}>{item.salon.name}</span><b>{item.metrics.confirmedBookings} / {item.metrics.totalBookings}</b></div>
              <div className="bar-track"><i style={{ width: `${(item.metrics.totalBookings / maxBookings) * 100}%` }}>
                <em style={{ width: 100 * item.metrics.confirmedBookings / (item.metrics.totalBookings || 1) + "%" }}/>
              </i></div>
            </div>)}
          </div> : <p className="chart-empty">No booking data is available yet.</p>}
        </section>
      <section className="panel platform-chart-card revenue-chart-card">
        <div className="chart-heading"><div><b>Revenue by salon</b><small>Confirmed revenue for the top salons by booking volume</small></div><BarChart3 size={18} /></div>
        {chartItems.length ? <div className="revenue-bars" aria-label="Revenue by salon">
          {chartItems.map((item) => <div className="revenue-bar-item" key={item.salon.id}>
            <div className="revenue-bar-value">₹{item.metrics.revenue.toLocaleString("en-IN")}</div>
            <div className="revenue-bar-track"><i style={{ height: `${(item.metrics.revenue / maxRevenue) * 100}%` }} /></div>
            <span title={item.salon.name}>{item.salon.name}</span>
          </div>)}
        </div> : <p className="chart-empty">No revenue data is available yet.</p>}
      </section>
      </div> : <section className="panel halo-operations-box">
        <div className="section-label"><span className="round-icon sage"><Building2 size={16} /></span><div><b>Salon activity</b><small>Aggregated platform metrics by salon.</small></div></div>
        <div className="halo-operations-scroll"><table>
          <thead><tr>{["Salon", "Status", "Bookings", "Confirmed", "Consultations", "Revenue"].map(h => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{visibleItems.map(({salon, metrics, consultations}) => <tr key={salon.id}>
            <td><b>{salon.name}</b></td><td><span className="halo-operations-tag">{salon.active ? "Active" : "Inactive"}</span></td>
            <td>{metrics.totalBookings}</td><td>{metrics.confirmedBookings}</td><td>{consultations}</td><td>₹{metrics.revenue.toLocaleString("en-IN")}</td>
          </tr>)}</tbody>
        </table></div>
        {!visibleItems.length && <p>No salons match the selected filters.</p>}
      </section>}
      </>}
    </section>
  );
}
