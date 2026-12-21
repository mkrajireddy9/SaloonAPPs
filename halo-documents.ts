type Line = { amount: number; reason: string; recorded: string };
export type Invoice = {
  invoiceNumber?: string;
  status?: string;
  total?: number;
  received?: number;
  tax?: number;
  subtotal?: number;
  discount?: number;
  createdAt?: string;
  entries?: Line[];
};
const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
function doc(title: string, rows: [string, unknown][]) {
  return (
    '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>' +
    esc(title) +
    "</title><style>body{font:16px sans-serif;margin:8%;color:#233731}h2{letter-spacing:6px;color:#946822}table{width:100%;border-collapse:collapse}td{padding:12px 0;border-bottom:1px solid #ccc}td+td{text-align:right}</style></head><body><h2>HALO</h2><h1>" +
    esc(title) +
    "</h1><table>" +
    rows
      .map(
        ([a, b]) => "<tr><td>" + esc(a) + "</td><td>" + esc(b) + "</td></tr>",
      )
      .join("") +
    "</table></body></html>"
  );
}
export const termDoc = (
  t: {
    id: string;
    starts: string;
    ends: string;
    amount: number;
    cycle: string;
    plan: string;
    reference?: string | null;
    recorded?: string;
  },
  name?: string,
) =>
  doc("Subscription invoice", [
    ["Statement ID", t.id],
    ["Salon", name],
    ["Issued", t.recorded?.slice(0, 10)],
    ["Plan", t.plan + " · " + t.cycle],
    ["Coverage", t.starts + " to " + t.ends + " (exclusive)"],
    ["Reference", t.reference || "Trial"],
    ["Total received", "INR " + t.amount],
  ]);
export const visitDoc = (p: Invoice, service?: string) =>
  doc(
    p.status === "Refunded"
      ? "Credit note · CN-" + p.invoiceNumber
      : p.status === "Paid"
        ? "Payment receipt"
        : "Appointment invoice",
    [
      ["Invoice", p.invoiceNumber],
      ["Created", p.createdAt?.slice(0, 10)],
      ["Service", service],
      ["Subtotal", p.subtotal],
      ["Discount", p.discount],
      ["Tax", p.tax],
      ["Total", "INR " + p.total],
      ...(p.entries || []).map(
        (e) =>
          [e.recorded.slice(0, 10) + " · " + e.reason, "INR " + e.amount] as [
            string,
            string,
          ],
      ),
      ["Status", p.status],
      ["Net collected", "INR " + (p.received || 0)],
      [
        "Balance",
        "INR " +
          (p.status === "Refunded" ? 0 : (p.total || 0) - (p.received || 0)),
      ],
    ],
  );
