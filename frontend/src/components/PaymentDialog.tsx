import { useState } from "react";
import { ArrowRight, CreditCard, Undo2 } from "lucide-react";
import { ActionDialog } from "./ActionDialog";

const rupees = (value: number) => "₹" + value.toLocaleString("en-IN");
const titles = {
  correct: "Correct payment",
  collect: "Record payment",
  refund: "Refund payment",
  checkout: "Pay online",
};

export function PaymentDialog({ kind, invoice, service, onCancel, onSubmit }: {
  kind: keyof typeof titles;
  invoice?: { invoiceNumber: string; received?: number; orderAmount?: number; total: number; provider: string };
  service?: string;
  onCancel: () => void;
  onSubmit: (amount?: number, reason?: string) => Promise<void>;
}) {
  const [input, setInput] = useState("");
  const [reason, setReason] = useState("");
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const received = invoice?.received || 0;
  const onlineRefund = kind === "refund" && invoice?.provider === "razorpay";
  const checkout = kind === "checkout";
  const reversal = kind === "correct" || kind === "refund";
  const limit = kind === "correct" ? received - (invoice?.orderAmount || 0)
    : kind === "collect" ? (invoice?.total || 0) - received : received;
  const amount = kind === "refund" ? received : Number(input);
  const label = kind === "correct" ? "Amount to reverse" : checkout ? "Amount to pay (optional)" : "Amount received";
  const action = kind === "correct" ? "Reverse payment" : kind === "collect" ? "Confirm receipt"
    : onlineRefund ? "Request refund" : "Record refund";
  const hint = kind === "correct" ? "This corrects the invoice record. No money is sent to the guest."
    : kind === "collect" ? "Record only the amount already received at the salon."
    : onlineRefund ? "Request a full refund through Razorpay to the original payment method."
    : "Confirm that you have already returned the full amount to the guest.";

  async function submit() {
    if (busy) return;
    if (!(checkout && !input) && ((kind !== "refund" && !/^\d+$/.test(input)) || !Number.isSafeInteger(amount) || amount < 1 || (!checkout && amount > limit))) {
      setError(checkout ? "Enter a positive amount in whole rupees." : "Enter a whole amount from ₹1 to " + rupees(limit) + ".");
      return;
    }
    if (reversal && reason.trim().length < 3) {
      setError("Enter at least 3 characters for the reason.");
      return;
    }
    setError("");
    if (!review && !checkout) {
      setReview(true);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(amount || undefined, reversal ? reason.trim() : undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check the invoice and try again.");
      setBusy(false);
    }
  }

  return (
    <ActionDialog title={review ? "Review payment" : titles[kind]} onDismiss={onCancel}
      busy={busy} danger={review && reversal} icon={reversal ? <Undo2 size={22}/> : <CreditCard size={22}/>}>
      <div className="action-invoice">
        <div><strong>{service || "Appointment"}</strong>{invoice && <small>{invoice.invoiceNumber}</small>}</div>
        {invoice && <div>
          <small>{review ? kind === "correct" ? "Reversal" : kind === "collect" ? "Receipt" : "Refund"
            : kind === "correct" ? "Reversible" : kind === "collect" ? "Balance due" : "Full refund"}</small>
          <b>{rupees(review ? amount : limit)}</b>
        </div>}
      </div>
      <form onSubmit={event => { event.preventDefault(); void submit(); }}>
        {!review && kind !== "refund" && (
          <label>{label}
            <span className="action-currency">
              <span aria-hidden="true">₹</span>
              <input inputMode="numeric" placeholder="Enter whole rupees" value={input}
                onChange={event => { setInput(event.target.value); setError(""); }}/>
            </span>
          </label>
        )}
        {reversal && (review ? <p><strong>Reason</strong> · {reason.trim()}</p> :
          <label>Reason for {kind === "refund" ? "refund" : "correction"}
            <input type="text" maxLength={160} placeholder="Enter a short reason" value={reason}
              onChange={event => { setReason(event.target.value); setError(""); }}/>
          </label>
        )}
        <p aria-live="polite">{checkout ? "Leave the amount blank to pay the full balance." : hint}</p>
        {error && <p role="alert">{error}</p>}
        <div className="action-buttons">
          <button type="button" disabled={busy} onClick={() => {
            if (review) { setReview(false); setError(""); }
            else onCancel();
          }}>{review ? "Edit" : "Cancel"}</button>
          <button className="action-submit" disabled={busy} type="submit">
            {busy ? "Processing…" : review ? action : checkout ? "Continue to checkout" : "Review"}
            {!review && <ArrowRight size={16}/>}
          </button>
        </div>
      </form>
    </ActionDialog>
  );
}
