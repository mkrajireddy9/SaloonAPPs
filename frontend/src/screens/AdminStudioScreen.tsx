import { useMemo, useState, type CSSProperties } from "react";
import {
  ArrowUpRight,
  Check,
  ClipboardList,
  Filter,
  Search,
  Settings2,
  Users,
  WalletCards,
  X,
} from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import { Dropdown } from "../components/Dropdown";
import { DatePicker } from "../components/DatePicker";
import type {
  DashboardFilters,
  DashboardGroup,
  DashboardSummary,
} from "../types";

type ServiceCategory = "All" | "Hair" | "Nails & spa" | "Other";

function getServiceCategory(name: string): Exclude<ServiceCategory, "All"> {
  const value = name.toLowerCase();
  if (value.includes("eyelash") || value.includes("eyebrow")) return "Other";
  if (
    value.includes("manicure") ||
    value.includes("pedicure") ||
    value.includes("nail") ||
    value.includes("massage") ||
    value.includes("foot")
  ) {
    return "Nails & spa";
  }
  return "Hair";
}

function ReportTable({
  title,
  items,
  value,
  searchPlaceholder,
}: {
  title: string;
  items: DashboardGroup[];
  value: "revenue" | "bookings";
  searchPlaceholder: string;
}) {
  const [term, setTerm] = useState("");
  const filtered = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      (item.date || item.name).toLowerCase().includes(q),
    );
  }, [items, term]);
  const maximum = Math.max(1, ...filtered.map((item) => item[value]));
  return (
    <section className="panel analytics-report">
      <div className="panel-head studio-card-head">
        <div>
          <label>OPERATIONAL REPORT</label>
          <h2>{title}</h2>
        </div>
        <span className="studio-count-pill">
          {filtered.length === items.length
            ? items.length
            : `${filtered.length} / ${items.length}`}
        </span>
      </div>
      {items.length > 0 && (
        <label className="studio-inline-search">
          <Search size={13} aria-hidden="true" />
          <input
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
          />
          {term && (
            <button
              type="button"
              className="studio-search-clear"
              aria-label={`Clear ${title} filter`}
              onClick={() => setTerm("")}
            >
              <X size={12} />
            </button>
          )}
        </label>
      )}
      <div className="studio-scroll-list">
        {filtered.map((item) => (
          <div className="analytics-row" key={item.date || item.name}>
            <div>
              <b>{item.date || item.name}</b>
              <small>
                {item.bookings} bookings · {item.cancelled} cancelled
              </small>
            </div>
            <strong>
              {value === "revenue"
                ? `₹${item.revenue.toLocaleString("en-IN")}`
                : item.bookings}
            </strong>
            <div className="halo-studio-bar" aria-hidden="true">
              <i style={{ width: `${(100 * item[value]) / maximum}%` }} />
            </div>
          </div>
        ))}
        {!filtered.length && (
          <p className="no-results">
            {items.length
              ? "No records match this name filter."
              : "No records match these filters."}
          </p>
        )}
      </div>
    </section>
  );
}

function StatusPie({ items }: { items: { status: string; count: number }[] }) {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const colors = {
    Requested: "#d8b56c",
    Confirmed: "#72a18a",
    Cancelled: "#c36a54",
  } as Record<string, string>;
  let offset = 0;
  const segments = items.map((item) => {
    const start = offset;
    offset += total ? (item.count / total) * 100 : 0;
    return `${colors[item.status] || "#b8c1ba"} ${start}% ${offset}%`;
  });
  const style = {
    "--pie-chart": total
      ? `conic-gradient(${segments.join(", ")})`
      : "conic-gradient(#e5e2dc 0 100%)",
  } as CSSProperties;
  return (
    <section className="panel status-pie-panel">
      <div className="panel-head">
        <div>
          <label>BOOKING MIX</label>
          <h2>Status at a glance</h2>
        </div>
      </div>
      <div className="status-pie-content">
        <div className="status-pie" style={style}>
          <span>
            {total}
            <small>bookings</small>
          </span>
        </div>
        <div className="status-pie-legend">
          {items.map((item) => (
            <div key={item.status}>
              <i style={{ background: colors[item.status] || "#b8c1ba" }} />
              <span>{item.status}</span>
              <b>{total ? Math.round((item.count / total) * 100) : 0}%</b>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function AdminStudioScreen({
  data,
  onBack,
  onOpenPassport,
  onOpenSalon,
  onFilterChange,
}: {
  data: DashboardSummary;
  onBack: () => void;
  onOpenPassport: () => void;
  onOpenSalon: () => void;
  onFilterChange: (filters: DashboardFilters) => void;
}) {
  const sections = ["Performance", "Consultations", "Customers", "Services"];
  const [section, setSection] = useState(sections[0]);
  const [query, setQuery] = useState("");
  const [staffQuery, setStaffQuery] = useState("");
  const [consultationQuery, setConsultationQuery] = useState("");
  const [serviceQuery, setServiceQuery] = useState("");
  const [serviceCategory, setServiceCategory] =
    useState<ServiceCategory>("All");
  const [filters, setFilters] = useState<DashboardFilters>({
    dateFrom: "",
    dateTo: "",
    branchId: "",
    service: "",
    stylist: "",
    status: "",
  });
  const updateFilter = (key: keyof DashboardFilters, value: string) => {
    const next = { ...filters, [key]: value };
    setFilters(next);
    onFilterChange(next);
  };

  const filteredCustomers = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return data.customers;
    return data.customers.filter((customer) =>
      customer.name.toLowerCase().includes(value),
    );
  }, [data.customers, query]);

  const filteredStaff = useMemo(() => {
    const value = staffQuery.trim().toLowerCase();
    if (!value) return data.analytics.byStylist;
    return data.analytics.byStylist.filter((item) =>
      item.name.toLowerCase().includes(value),
    );
  }, [data.analytics.byStylist, staffQuery]);

  const filteredConsultations = useMemo(() => {
    const value = consultationQuery.trim().toLowerCase();
    if (!value) return data.recentConsultations;
    return data.recentConsultations.filter((item) =>
      `${item.guestName} ${item.goal} ${item.stylist} ${item.status}`
        .toLowerCase()
        .includes(value),
    );
  }, [data.recentConsultations, consultationQuery]);

  const filteredServices = useMemo(() => {
    const value = serviceQuery.trim().toLowerCase();
    return data.services.filter((service) => {
      const matchesText = !value || service.name.toLowerCase().includes(value);
      const matchesCategory =
        serviceCategory === "All" ||
        getServiceCategory(service.name) === serviceCategory;
      return matchesText && matchesCategory;
    });
  }, [data.services, serviceCategory, serviceQuery]);

  return (
    <section className="page studio-data">
      <ShellTitle
        eyebrow="Salon Admin"
        title="Business reports"
        copy="Track revenue, bookings, cancellations, service demand, and staff performance from your salon workspace."
        back="Back to today"
        onBack={onBack}
        action={
          <button className="soft" onClick={onOpenSalon}>
            {section === "Services" ? "Edit catalog" : "Set up salon"} <Settings2 size={15} />
          </button>
        }
      />

      <nav className="halo-studio-tabs" aria-label="Studio sections">
        {sections.map(name => (
          <button key={name} aria-pressed={section === name} onClick={() => setSection(name)}>
            {name}
          </button>
        ))}
      </nav>
      <section className="panel analytics-filter-panel">
        <div className="panel-head">
          <div>
            <h2>Report filters</h2>
          </div>
          <Filter size={18} />
        </div>
        <div className="analytics-filters">
          <DatePicker
            value={filters.dateFrom}
            onChange={(value) => updateFilter("dateFrom", value)}
            ariaLabel="Analytics start date"
          />
          <DatePicker
            value={filters.dateTo}
            onChange={(value) => updateFilter("dateTo", value)}
            ariaLabel="Analytics end date"
          />
          <Dropdown
            value={filters.branchId}
            options={[
              { value: "", label: "All branches" },
              ...data.analytics.byBranch.map((branch) => ({
                value: branch.id || branch.name,
                label: branch.name,
              })),
            ]}
            onChange={(value) => updateFilter("branchId", value)}
            ariaLabel="Filter by branch"
          />
          <Dropdown
            value={filters.service}
            options={[
              { value: "", label: "All services" },
              ...data.services.map((item) => ({
                value: item.name,
                label: item.name,
              })),
            ]}
            onChange={(value) => updateFilter("service", value)}
            ariaLabel="Filter by service"
          />
          <Dropdown
            value={filters.stylist}
            options={[
              { value: "", label: "All stylists" },
              ...data.analytics.byStylist.map((item) => ({
                value: item.name,
                label: item.name,
              })),
            ]}
            onChange={(value) => updateFilter("stylist", value)}
            ariaLabel="Filter by stylist"
          />
          <Dropdown
            value={filters.status}
            options={[
              { value: "", label: "All statuses" },
              { value: "Requested", label: "Requested" },
              { value: "Confirmed", label: "Confirmed" },
              { value: "Cancelled", label: "Cancelled" },
            ]}
            onChange={(value) => updateFilter("status", value)}
            ariaLabel="Filter by status"
          />
          <button
            className="text-button"
            onClick={() => {
              const next = {
                dateFrom: "",
                dateTo: "",
                branchId: "",
                service: "",
                stylist: "",
                status: "",
              };
              setFilters(next);
              onFilterChange(next);
            }}
          >
            Clear filters
          </button>
        </div>
      </section>

      {section === "Performance" && <>
      <div className="data-stats">
        <div className="panel data-stat">
          <Users size={18} />
          <span>Total bookings</span>
          <strong>{data.analytics.totalBookings}</strong>
          <small>
            <ArrowUpRight size={13} /> Live studio data
          </small>
        </div>
        <div className="panel data-stat">
          <Check size={18} />
          <span>Confirmed bookings</span>
          <strong>{data.analytics.confirmedBookings}</strong>
          <small>
            <ArrowUpRight size={13} /> Live studio data
          </small>
        </div>
        <div className="panel data-stat">
          <WalletCards size={18} />
          <span>Confirmed revenue</span>
          <strong>₹{data.analytics.revenue.toLocaleString("en-IN")}</strong>
          <small>
            <ArrowUpRight size={13} /> Live studio data
          </small>
        </div>
        <div className="panel data-stat">
          <span>Cancellations</span>
          <strong>{data.analytics.cancelledBookings}</strong>
          <small>
            <ArrowUpRight size={13} /> {data.analytics.cancellationRate}% of
            filtered bookings
          </small>
        </div>
      </div>

      <div className="analytics-report-grid">
        <ReportTable
          title="Revenue by service"
          items={data.analytics.byService}
          value="revenue"
          searchPlaceholder="Filter by service name..."
        />
        <ReportTable
          title="Bookings by branch"
          items={data.analytics.byBranch}
          value="bookings"
          searchPlaceholder="Filter by branch name..."
        />
        <ReportTable
          title="Daily operations"
          items={data.analytics.byDate}
          value="bookings"
          searchPlaceholder="Filter by date..."
        />
      </div>
      <div className="analytics-visual-grid">
        <StatusPie items={data.analytics.statusBreakdown} />
        <section className="panel staff-report">
          <div className="panel-head studio-card-head">
            <div>
              <label>TEAM PERFORMANCE</label>
              <h2>Staff performance and workload</h2>
            </div>
            <span className="studio-count-pill">
              {filteredStaff.length === data.analytics.byStylist.length
                ? data.analytics.byStylist.length
                : `${filteredStaff.length} / ${data.analytics.byStylist.length}`}
            </span>
          </div>
          {data.analytics.byStylist.length > 0 && (
            <label className="studio-inline-search">
              <Search size={13} aria-hidden="true" />
              <input
                type="search"
                value={staffQuery}
                onChange={(event) => setStaffQuery(event.target.value)}
                placeholder="Filter by staff name..."
                aria-label="Filter by staff name"
              />
              {staffQuery && (
                <button
                  type="button"
                  className="studio-search-clear"
                  aria-label="Clear staff filter"
                  onClick={() => setStaffQuery("")}
                >
                  <X size={12} />
                </button>
              )}
            </label>
          )}
          <div className="staff-report-list studio-scroll-list">
            {filteredStaff.map((item) => (
              <div className="staff-report-row" key={item.name}>
                <div>
                  <b>{item.name}</b>
                  <small>
                    {item.bookings} bookings ·{" "}
                    {item.averageDurationMinutes || 0} min average service
                  </small>
                </div>
                <span>
                  <b>{item.conversionRate || 0}%</b>
                  <small>confirmed</small>
                </span>
                <span>
                  <b>₹{item.revenue.toLocaleString("en-IN")}</b>
                  <small>revenue</small>
                </span>
                <span>
                  <b>{item.cancelled}</b>
                  <small>cancelled</small>
                </span>
              </div>
            ))}
            {!filteredStaff.length && (
              <p className="no-results">
                {data.analytics.byStylist.length
                  ? "No staff match that name filter."
                  : "Staff performance will appear after bookings are recorded."}
              </p>
            )}
          </div>
        </section>
      </div>

      </>}
      {section === "Consultations" && <section className="panel consultation-log">
        <div className="panel-head studio-card-head">
          <div>
            <label>THE CONSULTATION BOOK</label>
            <h2>Saved consultation details</h2>
          </div>
          <div className="studio-head-tools">
            <label className="studio-inline-search is-compact">
              <Search size={13} aria-hidden="true" />
              <input
                type="search"
                value={consultationQuery}
                onChange={(event) => setConsultationQuery(event.target.value)}
                placeholder="Filter guest, goal or stylist..."
                aria-label="Filter consultations"
              />
              {consultationQuery && (
                <button
                  type="button"
                  className="studio-search-clear"
                  aria-label="Clear consultation filter"
                  onClick={() => setConsultationQuery("")}
                >
                  <X size={12} />
                </button>
              )}
            </label>
            <span className="studio-count-pill">
              {filteredConsultations.length} / {data.recentConsultations.length}
            </span>
          </div>
        </div>
        <div className="studio-scroll-list is-tall">
          {filteredConsultations.map((item) => (
            <div className="consultation-log-row" key={item.id}>
              <div className="consultation-log-main">
                <b>{item.guestName}</b>
                <span>{item.goal}</span>
                <small>
                  {item.stylist} · {item.length} · {item.texture}
                </small>
              </div>
              <div className="consultation-log-meta">
                <em className={`consultation-status ${item.status}`}>
                  {item.status}
                </em>
                <small>
                  {new Date(item.createdAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </small>
              </div>
            </div>
          ))}
          {!filteredConsultations.length && (
            <p className="no-results">
              {data.recentConsultations.length
                ? "No consultations match that filter."
                : "Saved consultation details will appear here after the report is saved."}
            </p>
          )}
        </div>
      </section>}

      {section === "Customers" && <section className="panel customer-table">
          <div className="panel-head studio-card-head">
            <div>
              <label>THE CLIENT BOOK</label>
              <h2>Customer directory</h2>
            </div>
            <div className="studio-head-tools">
              <div className="search-field">
                <Search size={15} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search guests by name..."
                />
                {query && (
                  <button
                    type="button"
                    className="studio-search-clear"
                    aria-label="Clear customer search"
                    onClick={() => setQuery("")}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <span className="studio-count-pill">
                {filteredCustomers.length} / {data.customers.length}
              </span>
            </div>
          </div>
          <div className="studio-scroll-list is-tall">
            {filteredCustomers.map((customer) => (
              <div className="customer-row" key={customer.name}>
                <span className="avatar sage">
                  {customer.name
                    .split(" ")
                    .map((part) => part[0])
                    .join("")}
                </span>
                <div>
                  <b>{customer.name}</b>
                  <small>{customer.profile}</small>
                </div>
                <span>
                  <small>Last visit</small>
                  <b>{customer.last}</b>
                </span>
                <span>
                  <small>Visits</small>
                  <b>{customer.visits}</b>
                </span>
                <button className="text-button" onClick={onOpenPassport}>
                  Open passport
                </button>
              </div>
            ))}
            {filteredCustomers.length === 0 && (
              <p className="no-results">
                No database customers match that search.
              </p>
            )}
          </div>
        </section>}

        {section === "Services" && <section className="panel catalog">
          <div className="panel-head studio-card-head">
            <div>
              <label>SERVICE CATALOG</label>
              <h2>What guests choose</h2>
            </div>
            <span className="studio-count-pill">
              {filteredServices.length} / {data.services.length}
            </span>
          </div>
          <div className="studio-catalog-filter">
            <div className="search-field">
              <Search size={15} />
              <input
                value={serviceQuery}
                onChange={(event) => setServiceQuery(event.target.value)}
                placeholder="Search services by name..."
              />
              {serviceQuery && (
                <button
                  type="button"
                  className="studio-search-clear"
                  aria-label="Clear service search"
                  onClick={() => setServiceQuery("")}
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <Dropdown
              value={serviceCategory}
              options={[
                { value: "All", label: "All" },
                { value: "Hair", label: "Hair" },
                { value: "Nails & spa", label: "Nails & spa" },
                { value: "Other", label: "Other" },
              ]}
              onChange={(value) => setServiceCategory(value as ServiceCategory)}
              ariaLabel="Filter services by category"
            />
          </div>
          <div className="studio-catalog-list studio-scroll-list is-tall">
            {filteredServices.map((service) => (
              <div className="service-row" key={service.name}>
                <div>
                  <b>{service.name}</b>
                  <small>{service.bookings} bookings</small>
                </div>
                <strong>{service.revenue}</strong>
                <Check size={15} />
              </div>
            ))}
            {!filteredServices.length && (
              <p className="catalog-empty">No services match this filter.</p>
            )}
          </div>
        </section>}
    </section>
  );
}
