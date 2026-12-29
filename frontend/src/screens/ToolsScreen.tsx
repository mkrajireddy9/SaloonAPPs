import { useQuestion } from "../components/ActionDialog";
import { policy } from "../../../halo-launch";
import { pdf } from "../documents";
import { visitDoc, type Invoice } from "../../../halo-documents";
import { useEffect, useMemo, useState } from "react";
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  FileText,
  LockKeyhole,
  MessageSquare,
  Printer,
  Save,
  Search,
  Star,
  X,
} from "lucide-react";
import { ShellTitle } from "../components/ShellTitle";
import { PaymentDialog } from "../components/PaymentDialog";
import { useToast } from "../components/Toast";
import { enablePushNotifications, request } from "../api";
import type { Appointment, Role } from "../types";

type Review = {
  id: string;
  guestName: string;
  rating: number;
  comment: string;
  status: "Pending" | "Published" | "Rejected";
  createdAt: string;
};
type Payment = Invoice & {
  refundPending?: boolean;
  orderAmount?: number;
  id: string;
  appointmentId: string;
  guestEmail: string;
  provider: string;
  paymentMethod?: "PAY_AT_SALON" | "ONLINE";
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  currency: string;
  status: "Pending" | "Paid" | "Failed" | "Refunded";
  invoiceNumber: string;
  createdAt: string;
};
type AdminRequest = {
  id: string;
  name: string;
  email: string;
  adminApprovalStatus: "pending" | "rejected";
  createdAt: string;
  salon?: {
    id: string;
    name: string;
    tenantCode: string | null;
  } | null;
};
function isPlatformAdmin() {
  try {
    const token = localStorage.getItem("halo-token");
    if (!token) return false;
    const payload = JSON.parse(atob(token.split(".")[1])) as { role?: Role };
    return payload.role === "platform_admin";
  } catch {
    return false;
  }
}

export function ToolsScreen({
  role,
  section,
  appointments,
}: {
  role: Role;
  section: "reviews" | "billing" | "reminders";
  appointments: Appointment[];
}) {
  const ask = useQuestion();
  const { showToast } = useToast();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewSearch, setReviewSearch] = useState("");
  const [online, setOnline] = useState(false);
  useEffect(() => {
    void request<{ onlinePayments: boolean }>("/auth/features")
      .then((flags) => setOnline(flags.onlinePayments))
      .catch(() => setOnline(false));
  }, []);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState("");
  const [preferences, setPreferences] = useState({
    whatsapp: false,push:true,
    rebooking: false,
    email: true,
    appointmentReminders: true,
  });
  const [pushStatus, setPushStatus] = useState<
    "idle" | "enabled" | "dismissed"
  >("idle");
  const [adminRequests, setAdminRequests] = useState<AdminRequest[]>([]);
  const refreshPayments = () =>
    void request<Payment[]>("/payments")
      .then(setPayments)
      .catch(() => setPayments([]));
  useEffect(() => {
    void request<Review[]>("/reviews")
      .then(setReviews)
      .catch(() => setReviews([]));
    void request<typeof preferences>("/auth/preferences")
      .then(setPreferences)
      .catch(() => undefined);
    if (isPlatformAdmin()) {
      void request<AdminRequest[]>("/auth/admin-requests")
        .then(setAdminRequests)
        .catch(() => setAdminRequests([]));
    }
    refreshPayments();
    if (localStorage.getItem("halo-push-dismissed") === "true")
      setPushStatus("dismissed");
    void (async () => {
      if (!("serviceWorker" in navigator)) return;
      const registration =
        await navigator.serviceWorker.getRegistration("/sw.js");
      const subscription = await registration?.pushManager.getSubscription();
      if (
        subscription ||
        ("Notification" in window && Notification.permission === "granted")
      )
        setPushStatus("enabled");
    })();
  }, [role]);
  const updateAdminRequest = async (id: string, approved: boolean) => {
    try {
      await request(`/auth/admin-requests/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ approved }),
      });
      setAdminRequests((items) => items.filter((item) => item.id !== id));
      showToast(
        approved ? "Admin access approved." : "Admin request rejected.",
      );
    } catch {
      showToast("Could not update admin access.", "error");
    }
  };
  const submitReview = async () => {
    if (!comment.trim()) return;
    try {
      const saved = await request<Review>("/reviews", {
        method: "POST",
        body: JSON.stringify({
          rating: Number(rating),
          comment: comment.trim(),
          appointmentId: appointments[0]?.id,
        }),
      });
      setReviews((items) => [
        saved,
        ...items.filter((item) => item.id !== saved.id),
      ]);
      setComment("");
      setRating(0);
      setMessage("");
      showToast("Review and rating saved for approval.");
    } catch {
      setMessage("Sign in to submit a review.");
      showToast("Could not submit the review.", "error");
    }
  };
  const updateReview = async (id: string, status: "Published" | "Rejected") => {
    try {
      const saved = await request<Review>(`/reviews/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setReviews((items) =>
        items.map((item) => (item.id === id ? saved : item)),
      );
      showToast(`Review ${status.toLowerCase()}.`);
    } catch {
      setMessage("Could not update this review.");
      showToast("Could not update this review.", "error");
    }
  };
  const savePreferences = async () => {
    try {
      setPreferences(
        await request<typeof preferences>("/auth/preferences", {
          method: "PUT",
          body: JSON.stringify(preferences),
        }),
      );
      setMessage("");
      showToast("Notification preferences saved.");
    } catch {
      setMessage("Could not save notification preferences.");
      showToast("Could not save notification preferences.", "error");
    }
  };
  const enableBrowserNotifications = async () => {
    try {
      await enablePushNotifications();
      setPushStatus("enabled");
      showToast("Browser notifications enabled.");
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not enable browser notifications.",
        "error",
      );
    }
  };
  const [paymentAction, setPaymentAction] = useState<
    | { kind: "collect" | "correct" | "refund"; invoice: Payment }
    | { kind: "checkout"; appointment: Appointment }
    | null
  >(null);
  async function submitPayment(amount?: number, reason?: string) {
    if (!paymentAction) return;
    if (paymentAction.kind === "checkout") {
      setPaymentAction(null);
      return createPayment(paymentAction.appointment, amount);
    }
    const { invoice, kind } = paymentAction;
    const response = await request<{ refundStatus?: string }>(
      "/payments/" + invoice.id + "/" + (kind === "refund" ? "refund" : "collect"),
      {
        method: "POST",
        body: JSON.stringify(kind === "refund"
          ? { reason }
          : { amount, expected: invoice.received || 0, correction: reason }),
      },
    );
    setPaymentAction(null);
    refreshPayments();
    showToast(response.refundStatus === "pending" ? "Awaiting provider refund." : "Invoice updated.");
  }
  const createPayment = async (appointment: Appointment, advance?: number) => {
    try {
      const result = await request<
        Payment & {
          razorpay?: {
            keyId: string;
            orderId: string;
            amount: number;
            currency: string;
          };
        }
      >("/payments/intent", {
        method: "POST",
        body: JSON.stringify({
          appointmentId: appointment.id,
          advance,
          idempotencyKey: `${appointment.id}-checkout-${Date.now()}`,
        }),
      });
      if (result.razorpay) {
        refreshPayments();
        const checkoutResult = result as Payment & {
          razorpay: {
            keyId: string;
            orderId: string;
            amount: number;
            currency: string;
          };
        };
        if (!window.Razorpay) {
          const script = document.createElement("script");
          script.src = "https://checkout.razorpay.com/v1/checkout.js";
          script.onerror = () =>
            showToast(
              "Checkout could not load. Use Resume checkout to retry.",
              "error",
            );
          script.onload = () => openRazorpay(checkoutResult);
          document.body.appendChild(script);
        } else openRazorpay(checkoutResult);
      } else {
        refreshPayments();
        showToast(
          result.status === "Paid"
            ? "Payment recorded."
            : "Invoice created. Payment is due at the salon.",
        );
      }
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Could not create the payment.",
        "error",
      );
    }
  };
  const openRazorpay = (
    result: Payment & {
      razorpay: {
        keyId: string;
        orderId: string;
        amount: number;
        currency: string;
      };
    },
  ) => {
    if (!window.Razorpay) {
      showToast("Razorpay checkout could not load.", "error");
      return;
    }
    const checkout = new window.Razorpay({
      key: result.razorpay.keyId,
      amount: result.razorpay.amount,
      currency: result.razorpay.currency,
      name: "Halo Salon",
      description: "Salon appointment",
      order_id: result.razorpay.orderId,
      handler: (response) => {
        void request<Payment>("/payments/razorpay/verify", {
          method: "POST",
          body: JSON.stringify({
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          }),
        })
          .then(() => {
            refreshPayments();
            showToast("Payment successful.");
          })
          .catch((error) =>
            showToast(
              error instanceof Error
                ? error.message
                : "Payment verification failed.",
              "error",
            ),
          );
      },
      modal: { ondismiss: () => showToast("Payment cancelled.") },
    });
    checkout.open();
  };
  const invoiceAppointment = (payment: Payment) =>
    appointments.find(
      (appointment) => appointment.id === payment.appointmentId,
    );
  const downloadInvoice = (payment: Payment) =>
    pdf(visitDoc(payment, invoiceAppointment(payment)?.service), ask);

  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [invoiceFilter, setInvoiceFilter] = useState<
    "all" | "invoiced" | "uninvoiced" | "balance" | "paid"
  >("all");
  const [invoicePage, setInvoicePage] = useState(1);
  const [invoicePageSize, setInvoicePageSize] = useState(10);

  const invoiceRows = useMemo(() => {
    const mappedAppointments = appointments
      .filter((appointment) => appointment.status !== "Cancelled")
      .map((appointment) => {
        const payment = payments.find(
          (item) => item.appointmentId === appointment.id,
        );
        return { kind: "appointment" as const, id: appointment.id, appointment, payment };
      });
    const orphanPayments =
      payments.length > appointments.length
        ? payments
            .filter((payment) => !invoiceAppointment(payment))
            .map((payment) => ({
              kind: "payment" as const,
              id: payment.id,
              appointment: undefined,
              payment,
            }))
        : [];
    return [...mappedAppointments, ...orphanPayments];
  }, [appointments, payments]);

  const invoiceStats = useMemo(() => {
    let invoiced = 0;
    let paid = 0;
    let balanceDue = 0;
    let balanceCount = 0;
    for (const row of invoiceRows) {
      if (row.payment) {
        invoiced += 1;
        if (row.payment.status === "Paid") paid += 1;
        if (row.payment.status === "Pending") {
          const bal = Math.max(0, row.payment.total - (row.payment.received || 0));
          balanceDue += bal;
          if (bal > 0) balanceCount += 1;
        }
      }
    }
    return { total: invoiceRows.length, invoiced, paid, balanceDue, balanceCount };
  }, [invoiceRows]);

  const filteredInvoiceRows = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    return invoiceRows.filter((row) => {
      if (invoiceFilter === "invoiced" && !row.payment) return false;
      if (invoiceFilter === "uninvoiced" && row.payment) return false;
      if (invoiceFilter === "paid" && row.payment?.status !== "Paid") return false;
      if (invoiceFilter === "balance") {
        if (!row.payment || row.payment.status !== "Pending") return false;
        if (row.payment.total - (row.payment.received || 0) <= 0) return false;
      }
      if (!q) return true;
      const haystack = [
        row.appointment?.service,
        row.appointment?.date,
        row.appointment?.status,
        row.payment?.invoiceNumber,
        row.payment?.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [invoiceRows, invoiceFilter, invoiceSearch]);

  const totalInvoicePages = Math.max(
    1,
    Math.ceil(filteredInvoiceRows.length / invoicePageSize),
  );
  const currentInvoicePage = Math.min(invoicePage, totalInvoicePages);
  const visibleInvoiceRows = useMemo(() => {
    const start = (currentInvoicePage - 1) * invoicePageSize;
    return filteredInvoiceRows.slice(start, start + invoicePageSize);
  }, [filteredInvoiceRows, currentInvoicePage, invoicePageSize]);

  useEffect(() => {
    setInvoicePage(1);
  }, [invoiceSearch, invoiceFilter, invoicePageSize]);

  return (
    <section className="page tools">
      {paymentAction && (
        <PaymentDialog
          kind={paymentAction.kind}
          invoice={paymentAction.kind === "checkout" ? undefined : paymentAction.invoice}
          service={paymentAction.kind === "checkout"
            ? paymentAction.appointment.service
            : invoiceAppointment(paymentAction.invoice)?.service}
          onCancel={() => setPaymentAction(null)}
          onSubmit={submitPayment}
        />
      )}
      <ShellTitle
        eyebrow={role === "admin" ? "STUDIO MANAGEMENT" : "YOUR ACCOUNT"}
        title={
          role === "admin"
            ? "Reviews, memberships and billing"
            : "Reviews and payments"
        }
        copy={
          role === "admin"
            ? "Review guest feedback and keep the studio experience consistent."
            : "Manage feedback, notifications, and appointment payment records."
        }
        action={
          <span className="guest-pill">
            {role === "admin" ? "ADMIN" : "GUEST"}
          </span>
        }
      />
      <div className="service-tools">
        <section className="panel form-panel">
          <div className="section-label">
            <span className="round-icon peach">
              <MessageSquare size={16} />
            </span>
            <div>
              <b>
                {role === "admin"
                  ? "Review moderation"
                  : "Share your experience"}
              </b>
              <small>
                {role === "admin"
                  ? "Publish or reject submitted feedback."
                  : "Your review is sent to the salon for approval."}
              </small>
            </div>
          </div>
          {role === "admin" ? (
            <>
              {reviews.length > 0 && (
                <label className="invoice-search" style={{ maxWidth: "none", marginBottom: 10 }}>
                  <Search size={14} aria-hidden="true" />
                  <input
                    type="search"
                    value={reviewSearch}
                    onChange={(event) => setReviewSearch(event.target.value)}
                    placeholder="Filter by guest name, comment or status..."
                    aria-label="Filter reviews"
                  />
                  {reviewSearch && (
                    <button
                      type="button"
                      className="invoice-search-clear"
                      aria-label="Clear review filter"
                      onClick={() => setReviewSearch("")}
                    >
                      <X size={13} />
                    </button>
                  )}
                </label>
              )}
              <div style={{ maxHeight: 320, overflowY: "auto", paddingRight: 4 }}>
                {reviews
                  .filter((review) => {
                    const q = reviewSearch.trim().toLowerCase();
                    if (!q) return true;
                    return `${review.guestName} ${review.comment} ${review.status}`
                      .toLowerCase()
                      .includes(q);
                  })
                  .map((review) => (
                    <div className="review-row" key={review.id}>
                      <div>
                        <b>
                          {review.guestName} · {"★".repeat(review.rating)}
                        </b>
                        <p>{review.comment}</p>
                        <small>{review.status}</small>
                      </div>
                      {review.status === "Pending" && (
                        <span>
                          <button
                            className="icon-button"
                            title="Publish review"
                            onClick={() => void updateReview(review.id, "Published")}
                          >
                            <Check size={16} />
                          </button>
                          <button
                            className="icon-button"
                            title="Reject review"
                            onClick={() => void updateReview(review.id, "Rejected")}
                          >
                            <X size={16} />
                          </button>
                        </span>
                      )}
                    </div>
                  ))}
              </div>
              {reviews.length > 0 &&
                !reviews.some((review) => {
                  const q = reviewSearch.trim().toLowerCase();
                  return (
                    !q ||
                    `${review.guestName} ${review.comment} ${review.status}`
                      .toLowerCase()
                      .includes(q)
                  );
                }) && <p className="no-results">No reviews match that filter.</p>}
            </>
          ) : (
            <>
              <div className="rating-picker">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    type="button"
                    key={value}
                    title={`${value} stars`}
                    onClick={() => setRating(value)}
                  >
                    <Star
                      size={24}
                      fill={value <= rating ? "currentColor" : "none"}
                    />
                  </button>
                ))}
              </div>
              <textarea
                className="appointment-notes"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Tell us about your visit..."
              />
              <button className="primary" disabled={!rating} onClick={() => void submitReview()}>
                <MessageSquare size={16} />
                Submit review
              </button>
            </>
          )}
        </section>
        <section className="panel form-panel">
            <div className="section-label">
              <span className="round-icon sage">
                <Bell size={16} />
              </span>
              <div>
                <b>Notification preferences</b>
                <small>Choose which reminders you want to receive.</small>
              </div>
            </div>
            <label className="preference-row"><input type="checkbox" checked={preferences.push!==false} onChange={e=>setPreferences({...preferences,push:e.target.checked})}/>Allow booking push notifications</label>
            <label className="preference-row">
              <input
                type="checkbox"
                checked={preferences.email}
                onChange={(event) =>
                  setPreferences((current) => ({
                    ...current,
                    email: event.target.checked,
                  }))
                }
              />
              <span>Email reminders</span>
            </label>
            <label className="preference-row">
              <input
                type="checkbox"
                checked={preferences.appointmentReminders}
                onChange={(event) =>
                  setPreferences((current) => ({
                    ...current,
                    appointmentReminders: event.target.checked,
                  }))
                }
              />
              <span>Appointment reminders</span>
            </label>
            {role === "user" && (
              <>
                <label className="preference-row">
                  <input
                    type="checkbox"
                    checked={!!preferences.whatsapp}
                    onChange={(e) =>
                      setPreferences({
                        ...preferences,
                        whatsapp: e.target.checked,
                        rebooking: false,
                      })
                    }
                  />
                  I agree to receive WhatsApp booking and payment updates on my saved number.
                </label>
                <label className="preference-row">
                  <input
                    type="checkbox"
                    disabled={!preferences.whatsapp}
                    checked={!!preferences.rebooking}
                    onChange={(e) =>
                      setPreferences({
                        ...preferences,
                        rebooking: e.target.checked,
                      })
                    }
                  />
                  Send a WhatsApp rebooking reminder 30 days after my visit
                  (verified mobile accounts)
                </label>
              </>
            )}
            <button className="soft wide" onClick={savePreferences}>
              <Save size={15} />
              Save preferences
            </button>
            {pushStatus !== "dismissed" && (
              <div className="push-opt-in">
                <b>Stay updated with Halo</b>
                <small>
                  Get appointment reminders and know when your hairstyle preview
                  is ready.
                </small>
                {pushStatus === "enabled" ? (
                  <span>Browser notifications enabled.</span>
                ) : (
                  <div>
                    <button
                      className="primary"
                      onClick={() => void enableBrowserNotifications()}
                    >
                      <Bell size={15} />
                      Enable notifications
                    </button>
                    <button
                      className="text-button"
                      onClick={() => {
                        localStorage.setItem("halo-push-dismissed", "true");
                        setPushStatus("dismissed");
                      }}
                    >
                      Not now
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
      </div>
      <section className="panel form-panel invoice-panel invoice-panel-full">
        <div className="invoice-header">
          <div className="section-label">
            <span className="round-icon butter">
              <CreditCard size={16} />
            </span>
            <div>
              <b>Payments and invoices</b>
              <p>{policy}</p>
              <small>
                {online
                  ? "Secure payments powered by Razorpay."
                  : "Online payments are disabled. Guests can pay at the salon."}
              </small>
            </div>
          </div>
          <div className="invoice-summary-grid">
            <div className="invoice-stat">
              <span>Records</span>
              <strong>{invoiceStats.total}</strong>
            </div>
            <div className="invoice-stat">
              <span>Invoiced</span>
              <strong>{invoiceStats.invoiced}</strong>
            </div>
            <div className="invoice-stat">
              <span>Paid</span>
              <strong>{invoiceStats.paid}</strong>
            </div>
            <div className="invoice-stat is-accent">
              <span>Balance due</span>
              <strong>₹{invoiceStats.balanceDue.toLocaleString("en-IN")}</strong>
            </div>
          </div>
        </div>

        <div className="invoice-toolbar">
          <label className="invoice-search">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              value={invoiceSearch}
              onChange={(event) => setInvoiceSearch(event.target.value)}
              placeholder="Search service, date or invoice #..."
              aria-label="Search payments and invoices"
            />
            {invoiceSearch && (
              <button
                type="button"
                className="invoice-search-clear"
                aria-label="Clear search"
                onClick={() => setInvoiceSearch("")}
              >
                <X size={13} />
              </button>
            )}
          </label>
          <div className="invoice-filters" role="group" aria-label="Filter invoices">
            {(
              [
                ["all", `All (${invoiceStats.total})`],
                ["invoiced", `Invoiced (${invoiceStats.invoiced})`],
                ["uninvoiced", `No invoice (${invoiceStats.total - invoiceStats.invoiced})`],
                ["balance", `Balance due (${invoiceStats.balanceCount})`],
                ["paid", `Paid (${invoiceStats.paid})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`invoice-filter-chip ${invoiceFilter === key ? "is-active" : ""}`}
                onClick={() => setInvoiceFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="invoice-table-wrap">
          {visibleInvoiceRows.length > 0 ? (
            <div className="invoice-table">
              <div className="invoice-table-head" aria-hidden="true">
                <span>Service & visit</span>
                <span>Invoice</span>
                <span>Status & amount</span>
                <span>Actions</span>
              </div>
              {visibleInvoiceRows.map((row) => {
                if (row.kind === "payment") {
                  const payment = row.payment;
                  return (
                    <div className="invoice-row-v2" key={payment.id}>
                      <div className="invoice-cell-service">
                        <b>{payment.invoiceNumber}</b>
                        <small>Payment record</small>
                      </div>
                      <div className="invoice-cell-id">
                        <span className="invoice-code">{payment.invoiceNumber}</span>
                      </div>
                      <div className="invoice-cell-status">
                        <span
                          className={`invoice-badge is-${payment.status.toLowerCase()}`}
                        >
                          {payment.status}
                        </span>
                        <strong className="invoice-amount">
                          ₹{payment.total.toLocaleString("en-IN")}
                        </strong>
                      </div>
                      <div className="invoice-cell-actions">
                        <button
                          className="icon-button"
                          title="Download invoice"
                          onClick={() => downloadInvoice(payment)}
                        >
                          <Download size={14} />
                        </button>
                        <button
                          className="icon-button"
                          title="Print invoice"
                          onClick={() => downloadInvoice(payment)}
                        >
                          <Printer size={14} />
                        </button>
                      </div>
                    </div>
                  );
                }

                const { appointment, payment } = row;
                const balance = payment
                  ? Math.max(0, payment.total - (payment.received || 0))
                  : 0;
                const statusLabel = payment
                  ? payment.status === "Pending" &&
                    payment.paymentMethod === "PAY_AT_SALON"
                    ? "Pay at salon"
                    : payment.status
                  : "Unbilled";
                return (
                  <div className="invoice-row-v2" key={appointment.id}>
                    <div className="invoice-cell-service">
                      <b>{appointment.service}</b>
                      <small>
                        {appointment.date} · {appointment.status}
                      </small>
                    </div>
                    <div className="invoice-cell-id">
                      {payment ? (
                        <span className="invoice-code">{payment.invoiceNumber}</span>
                      ) : (
                        <span className="invoice-none">No invoice yet</span>
                      )}
                    </div>
                    <div className="invoice-cell-status">
                      {payment ? (
                        <>
                          <span
                            className={`invoice-badge is-${payment.status.toLowerCase()}`}
                          >
                            {statusLabel}
                          </span>
                          <strong className="invoice-amount">
                            ₹{payment.total.toLocaleString("en-IN")}
                          </strong>
                          {payment.status === "Pending" && (
                            <span className="invoice-balance">
                              Balance ₹{balance.toLocaleString("en-IN")}
                            </span>
                          )}
                          {payment.refundPending && (
                            <span className="invoice-balance">Refund pending</span>
                          )}
                        </>
                      ) : (
                        <span className="invoice-none">—</span>
                      )}
                    </div>
                    <div className="invoice-cell-actions">
                      {payment ? (
                        <>
                          {payment.status === "Pending" &&
                            payment.paymentMethod === "ONLINE" &&
                            appointment.status !== "Cancelled" && (
                              <button
                                className="soft invoice-action-btn"
                                onClick={() => void createPayment(appointment)}
                              >
                                Resume checkout
                              </button>
                            )}
                          {role === "admin" &&
                            !isPlatformAdmin() &&
                            payment.status === "Pending" &&
                            payment.paymentMethod === "PAY_AT_SALON" &&
                            ["Confirmed", "Completed"].includes(
                              appointment.status,
                            ) && (
                              <button
                                className="soft invoice-action-btn"
                                onClick={() =>
                                  setPaymentAction({
                                    kind: "collect",
                                    invoice: payment,
                                  })
                                }
                              >
                                Record payment
                              </button>
                            )}
                          {role === "admin" &&
                            !isPlatformAdmin() &&
                            !!payment.received && (
                              <>
                                {payment.received >
                                  (payment.orderAmount || 0) && (
                                  <button
                                    className="soft invoice-action-btn"
                                    onClick={() =>
                                      setPaymentAction({
                                        kind: "correct",
                                        invoice: payment,
                                      })
                                    }
                                  >
                                    Correct
                                  </button>
                                )}
                                <button
                                  className="soft invoice-action-btn"
                                  onClick={() =>
                                    setPaymentAction({
                                      kind: "refund",
                                      invoice: payment,
                                    })
                                  }
                                >
                                  Refund
                                </button>
                              </>
                            )}
                          <button
                            className="icon-button"
                            title="Download invoice"
                            onClick={() => downloadInvoice(payment)}
                          >
                            <Download size={14} />
                          </button>
                          <button
                            className="icon-button"
                            title="Print invoice"
                            onClick={() => downloadInvoice(payment)}
                          >
                            <Printer size={14} />
                          </button>
                        </>
                      ) : (
                        <button
                          className="soft invoice-pay invoice-action-btn"
                          onClick={() =>
                            online
                              ? setPaymentAction({
                                  kind: "checkout",
                                  appointment,
                                })
                              : void createPayment(appointment)
                          }
                        >
                          <FileText size={14} />
                          {online ? "Pay online" : "Pay at salon / invoice"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="invoice-empty">
              <p>
                {invoiceRows.length === 0
                  ? "No appointment invoices yet."
                  : "No matching invoices found."}
              </p>
              {invoiceRows.length > 0 && (
                <button
                  type="button"
                  className="soft"
                  onClick={() => {
                    setInvoiceSearch("");
                    setInvoiceFilter("all");
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </div>

        {filteredInvoiceRows.length > 0 && (
          <div className="invoice-pagination">
            <div className="invoice-pagination-info">
              <span>
                Showing{" "}
                <strong>
                  {(currentInvoicePage - 1) * invoicePageSize + 1}–
                  {Math.min(
                    currentInvoicePage * invoicePageSize,
                    filteredInvoiceRows.length,
                  )}
                </strong>{" "}
                of <strong>{filteredInvoiceRows.length}</strong>
              </span>
              <label className="invoice-page-size">
                <span>Rows</span>
                <select
                  value={invoicePageSize}
                  onChange={(event) =>
                    setInvoicePageSize(Number(event.target.value))
                  }
                >
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
              </label>
            </div>
            <div className="invoice-pagination-controls">
              <button
                type="button"
                className="soft"
                disabled={currentInvoicePage <= 1}
                onClick={() => setInvoicePage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={14} />
                Prev
              </button>
              <span className="invoice-page-indicator">
                Page {currentInvoicePage} of {totalInvoicePages}
              </span>
              <button
                type="button"
                className="soft"
                disabled={currentInvoicePage >= totalInvoicePages}
                onClick={() =>
                  setInvoicePage((p) => Math.min(totalInvoicePages, p + 1))
                }
              >
                Next
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </section>
      {isPlatformAdmin() && adminRequests.length > 0 && (
        <section className="panel form-panel">
          <div className="section-label">
            <span className="round-icon butter">
              <LockKeyhole size={16} />
            </span>
            <div>
              <b>Admin access requests</b>
              <small>
                Approve trusted salon administrators before they can sign in.
              </small>
            </div>
          </div>
          {adminRequests.map((item) => (
            <div className="review-row" key={item.id}>
              <div>
                <b>{item.name}</b>
                <p>{item.email}</p>
                {item.salon && (
                  <small>
                    {item.salon.name} · tenant{" "}
                    {item.salon.tenantCode || "not assigned"}
                  </small>
                )}
                <small>{item.adminApprovalStatus}</small>
              </div>
              <span>
                <button
                  className="icon-button"
                  title="Approve admin"
                  onClick={() => void updateAdminRequest(item.id, true)}
                >
                  <Check size={16} />
                </button>
                <button
                  className="icon-button"
                  title="Reject admin"
                  onClick={() => void updateAdminRequest(item.id, false)}
                >
                  <X size={16} />
                </button>
              </span>
            </div>
          ))}
        </section>
      )}
      {message && <p className="save-error">{message}</p>}
    </section>
  );
}
