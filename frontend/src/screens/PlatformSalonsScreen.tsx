import { useQuestion } from "../components/ActionDialog";
import { useEffect, useState } from "react";
import { Building2, Check, CheckCircle2, Copy, RefreshCw, ShieldOff, X } from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import { useToast } from "../components/Toast";
import { request } from "../api";

type PlatformSalon = {
  id: string;
  name: string;
  location: string;
  tenantCode: string | null;
  active: boolean;
  ownerId: string | null;
  admin?: {
    name: string;
    email: string;
    active: boolean;
    approvalStatus: string;
    lastLoginAt: string | null;
  } | null;
};
type PlatformMetrics = {
  salon: { id: string; name: string; active: boolean; tenantCode: string };
  metrics: { totalBookings: number; confirmedBookings: number; revenue: number };
  consultations: number;
};
type AdminRequest = {
  id: string;
  name: string;
  email: string;
  adminApprovalStatus: "pending" | "approved" | "rejected";
  emailVerified: boolean;
  createdAt: string;
  salon: { id: string; name: string; location: string; tenantCode: string } | null;
};

export function PlatformSalonsScreen({ onBack }: { onBack: () => void }) {
  const ask = useQuestion();
  const { showToast } = useToast();
  const [salons, setSalons] = useState<PlatformSalon[]>([]);
  const [metrics, setMetrics] = useState<PlatformMetrics[]>([]);
  const [requests, setRequests] = useState<AdminRequest[]>([]);
  const [approvals, setApprovals] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [record, setRecord] = useState("");
  const directory = salons.filter(s =>
    (status === "All" || s.active === (status === "Active")) &&
    [s.name, s.location, s.admin?.name, s.admin?.email, s.tenantCode].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  );
  const refresh = () => {
    void request<PlatformSalon[]>("/salon/platform/salons")
      .then(setSalons)
      .catch(() => setSalons([]));
    void request<{ items: PlatformMetrics[] }>("/dashboard/platform")
      .then((result) => setMetrics(result.items))
      .catch(() => setMetrics([]));
    void request<AdminRequest[]>("/auth/admin-requests")
      .then(setRequests)
      .catch(() => setRequests([]));
  };

  useEffect(() => refresh(), []);

  const formatDate = (value: string | null) =>
    value
      ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(value))
      : "Never";

  const updateRequest = async (id: string, approved: boolean) => {
    try {
      await request(`/auth/admin-requests/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ approved }),
      });
      refresh();
      showToast(approved ? "Admin request approved." : "Admin request rejected.");
    } catch {
      showToast("Could not update the admin request.", "error");
    }
  };
  const updateStatus = async (salon: PlatformSalon) => {
    try {
      await request(`/salon/platform/salons/${salon.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ active: !salon.active }),
      });
      refresh();
      showToast(salon.active ? "Salon deactivated." : "Salon activated.");
    } catch {
      showToast("Could not update the salon.", "error");
    }
  };
  const rotateCode = async (salon: PlatformSalon) => {
    try {
      await request(`/salon/platform/salons/${salon.id}/rotate-tenant-code`, {
        method: "POST",
      });
      refresh();
      showToast("Tenant code rotated.");
    } catch {
      showToast("Could not rotate the tenant code.", "error");
    }
  };
  const copyCode = async (code: string | null) => {
    if (!code) return;
    await navigator.clipboard?.writeText(code);
    showToast("Tenant code copied.");
  };

  return (
    <section className="page platform-salons-page">
      <ShellTitle
        eyebrow="PLATFORM ADMINISTRATION"
        title={approvals ? "Approval requests" : "Salon management"}
        copy="Review salon access requests, approve admins, and control tenant availability."
        back="Back to overview"
        onBack={onBack}
      />
      <nav className="halo-operations-tabs" aria-label="Salon management">
        <button aria-pressed={!approvals} onClick={() => setApprovals(false)}>Salon directory · {salons.length}</button>
        <button aria-pressed={approvals} onClick={() => setApprovals(true)}>Approval requests · {requests.filter(r => r.adminApprovalStatus === "pending").length} pending</button>
      </nav>
      {approvals ? <section className="halo-operations-box panel">
        <div className="section-label">
          <span className="round-icon sage"><Building2 size={17} /></span>
          <div><b>Admin access requests</b><small>Approve a salon owner before they can sign in.</small></div>
        </div>
        <div className="halo-operations-grid">
          {requests.map((item) => <div className="halo-operations-request" key={item.id}>
            <div>
              <b>{item.salon?.name || "Salon request"}</b>
              <p>{item.name} · {item.email} · {item.salon?.location || "Location not provided"}</p>
              <small>Requested {formatDate(item.createdAt)} · Email {item.emailVerified ? "verified" : "not verified"}</small>
            </div>
            <div className="halo-operations-tools">
              <span className={`request-status ${item.adminApprovalStatus}`}>{item.adminApprovalStatus}</span>
              <button className="soft" onClick={async () => await ask({ title: "Approve admin access?", detail: item.email + " · " + (item.salon?.name || "Salon request"), action: "Approve", danger: false }) && void updateRequest(item.id, true)}><Check size={14} /> Approve</button>
              {item.adminApprovalStatus === "pending" && <button className="soft danger" onClick={async () => await ask({ title: "Reject admin access?", detail: item.email + " · " + (item.salon?.name || "Salon request"), action: "Reject", danger: true }) && void updateRequest(item.id, false)}><X size={14} /> Reject</button>}
            </div>
          </div>)}
          {!requests.length && <p className="admin-request-empty">No pending admin access requests.</p>}
        </div>
      </section> : <>
      <section className="panel halo-operations-box">
        <div className="halo-operations-tools">
          <label>Search directory<input type="search" placeholder="Salon, location, admin or code" value={query} onChange={e => setQuery(e.target.value)}/></label>
          <label>Salon status<select value={status} onChange={e => setStatus(e.target.value)}>{["All","Active","Inactive"].map(v => <option key={v}>{v}</option>)}</select></label>
        </div>
        <div className="halo-operations-scroll"><table>
          <thead><tr><th>Salon</th><th>Administrator</th><th>Status</th><th>Record</th></tr></thead>
          <tbody>{directory.map(s => <tr key={s.id}>
            <td><b>{s.name}</b><small>{s.location}</small></td>
            <td>{s.admin?.name || "Awaiting admin"}<small>{s.admin?.email}</small></td>
            <td><span className="halo-operations-tag">{s.active ? "Active" : "Inactive"}</span></td>
            <td><button className="soft" aria-expanded={record === s.id} onClick={() => {
              setRecord(record === s.id ? "" : s.id);
              if (record !== s.id) requestAnimationFrame(() => document.getElementById("halo-operations-record")?.focus());
            }}>{record === s.id ? "Close" : "Open"}</button></td>
          </tr>)}</tbody>
        </table></div>
        {!!salons.length && !directory.length && <p>No salons match these filters.</p>}
      </section>
      <div>
        {directory.filter(s => s.id === record).map((salon) => (
          <article id="halo-operations-record" tabIndex={-1} className="platform-salon-card panel" key={salon.id}>
            <div className="platform-salon-card-head">
              <div>
                <span className={salon.active ? "status-chip active" : "status-chip inactive"}>
                  {salon.active ? <CheckCircle2 size={13} /> : <ShieldOff size={13} />}
                  {salon.active ? "Active" : "Inactive"}
                </span>
                <h2>{salon.name}</h2>
                <p>{salon.location || "Location not set"}</p>
              </div>
              <span className="platform-salon-id">
                {salon.admin?.approvalStatus === "pending" ? "Pending approval" : salon.ownerId ? "Admin connected" : "Awaiting admin"}
              </span>
            </div>
            <div className="tenant-code-row">
              <div><small>TENANT LOGIN CODE</small><strong>{salon.tenantCode || "Not assigned"}</strong></div>
              {salon.tenantCode && <button className="icon-button" title="Copy tenant code" onClick={() => void copyCode(salon.tenantCode)}><Copy size={15} /></button>}
            </div>
            <div className="platform-salon-admin">
              <small>SALON ADMIN</small>
              {salon.admin ? (
                <div>
                  <span>{salon.admin.name} · {salon.admin.email}</span>
                  <small>{salon.admin.active ? "Active" : "Inactive"} · Last login {formatDate(salon.admin.lastLoginAt)}</small>
                </div>
              ) : (
                <span>Awaiting admin registration</span>
              )}
            </div>
            <div className="platform-salon-actions">
              <button className="soft" onClick={() => void updateStatus(salon)}>{salon.active ? "Deactivate" : "Activate"}</button>
              <button className="soft" onClick={() => void rotateCode(salon)}><RefreshCw size={14} /> Rotate code</button>
            </div>
            {metrics.find((item) => item.salon.id === salon.id) && (
              <div className="platform-salon-metrics">
                {(() => {
                  const item = metrics.find((entry) => entry.salon.id === salon.id)!;
                  return <span>{item.metrics.totalBookings} bookings · {item.metrics.confirmedBookings} confirmed · ₹{item.metrics.revenue.toLocaleString("en-IN")}</span>;
                })()}
              </div>
            )}
          </article>
        ))}
        {!salons.length && <div className="panel empty-platform-salons"><Building2 size={20} /><b>No platform salons yet</b><p>Approved access requests will appear here.</p></div>}
      </div>
      </>}
    </section>
  );
}
