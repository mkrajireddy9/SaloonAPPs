import { pdf } from "../documents";
import { visitDoc, type Invoice } from "../../../halo-documents";
import { policy } from "../../../halo-launch";
import { openBrowserAsync } from "expo-web-browser";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../api";
import { Features } from "../features";
import { target } from "../target";
import { colors } from "../theme";
import type { Appointment } from "../types";
import { type Payment as BasePayment } from "./PaymentHistory";

type Payment = BasePayment &
  Invoice & {
    orderAmount?: number;
    refundPending?: boolean;
    provider?: string;
    razorpay?: { orderId: string };
  };
type Visit = Appointment & { guestName?: string };
function label(v: Visit) {
  return [target.role === "admin" && v.guestName, v.service, v.date, v.time]
    .filter(Boolean)
    .join(" · ");
}

export function InvoicePanel() {
  const [advance, setAdvance] = useState(""),
    [chosen, choose] = useState(""),
    [amount, setAmount] = useState(""),
    [reason, setReason] = useState("");
  const [visits, setVisits] = useState<Visit[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [selected, setSelected] = useState("");
  const [coupon, setCoupon] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  const running = useRef(false);
  const { ready, onlinePayments } = useContext(Features);
  const run = useCallback(async (action?: () => Promise<string>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMessage("");
    try {
      const success = action ? await action() : "";
      const [invoices, bookings] = await Promise.all([
        api<Payment[]>("/payments"),
        api<Visit[]>("/appointments"),
      ]);
      setVisits(bookings);
      setPayments(invoices);
      setSelected("");
      choose("");
      setAdvance("");
      setAmount("");
      setReason("");
      setCoupon("");
      setMessage(success);
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Refresh to check your invoices.",
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void run();
  }, [run]);
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const history = payments
    .map((item, sourceIndex) => {
      const visit = visits.find((v) => v.id === item.appointmentId);
      const due =
        item.paymentMethod === "PAY_AT_SALON" && item.status === "Pending";
      const cancelled = visit && ["Cancelled", "Rejected"].includes(visit.status);
      return {
        ...item,
        sourceIndex,
        description: visit ? label(visit) : item.description,
        status: due ? (cancelled ? "Cancelled" : "Due at salon") : item.status,
      };
    })
    .filter((item) => {
      if (!normalizedQuery) return true;
      return [item.description, item.invoiceNumber, item.status]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery);
    });
  const available = visits.filter(
    (v) =>
      ["Requested", "Confirmed", "Completed"].includes(v.status) &&
      !payments.some((p) => p.appointmentId === v.id && p.status !== "Failed") &&
      (!normalizedQuery || label(v).toLowerCase().includes(normalizedQuery)),
  );
  const create = (visit = selected) =>
    run(async () => {
      const invoice = await api<Payment>("/payments/intent", {
        method: "POST",
        body: JSON.stringify({
          appointmentId: visit,
          advance: onlinePayments && advance ? Number(advance) : undefined,
          idempotencyKey: "salon-" + visit,
          couponCode: coupon.trim().toUpperCase() || undefined,
        }),
      });
      if (invoice.razorpay) {
        const base = process.env.EXPO_PUBLIC_WEB_APP_URL;
        if (!base) throw new Error("Configure the Halo website for checkout");
        await openBrowserAsync(
          base.replace(/[/]$/, "") +
            "/checkout#" +
            encodeURIComponent(invoice.razorpay.orderId),
        );
        return "Check the updated status below. Refresh if the payment is still processing.";
      }
      return invoice.status === "Pending"
        ? "Invoice ready. Pay at the salon."
        : "Invoice updated.";
    });
  function collect(invoice: Payment, kind: "collect" | "correct" | "refund") {
    const expected = invoice.received || 0;
    const n = kind === "refund" ? expected : Number(amount);
    if (
      !Number.isInteger(n) ||
      n < 1 ||
      (kind !== "collect" && reason.trim().length < 3)
    ) {
      setMessage("Check amount and include a reason for reversals.");
      return;
    }
    Alert.alert(
      invoice.invoiceNumber || "Payment",
      (kind === "refund"
        ? invoice.provider === "razorpay"
          ? "Request Razorpay refund"
          : "Confirm money returned"
        : kind === "collect"
          ? "Confirm receipt"
          : "Reverse collection") +
        " ₹" +
        n +
        "?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: () =>
            void run(async () => {
              const response = await api<{ refundStatus?: string }>(
                "/payments/" +
                  invoice.id +
                  "/" +
                  (kind === "refund" ? "refund" : "collect"),
                {
                  method: "POST",
                  body: JSON.stringify(
                    kind === "refund"
                      ? { reason }
                      : {
                          amount: n,
                          expected,
                          correction: kind === "correct" ? reason : undefined,
                        },
                  ),
                },
              );
              return response.refundStatus === "pending"
                ? "Awaiting provider refund."
                : "Invoice updated.";
            }),
        },
      ],
    );
  }
  return (
    <View style={s.panel}>
      <View style={s.row}>
        <Text style={s.title}>Invoices</Text>
        <Pressable disabled={busy} onPress={() => void run()}>
          <Text style={s.link}>Refresh</Text>
        </Pressable>
      </View>
      <Text style={s.body}>{policy}</Text>
      <View style={s.searchBox}>
        <TextInput
          style={s.searchInput}
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search guest, service, date or invoice #..."
          placeholderTextColor={colors.textMuted}
          returnKeyType="search"
          accessibilityLabel="Search invoices"
        />
        {searchQuery ? (
          <Pressable onPress={() => setSearchQuery("")} accessibilityLabel="Clear invoice search">
            <Text style={s.clearLink}>Clear</Text>
          </Pressable>
        ) : null}
      </View>
      {ready && available.length > 0 && (
        <>
          <Text style={s.body}>Choose a visit to create an invoice.</Text>
          {available.map((v) => (
            <Pressable
              key={v.id}
              disabled={busy}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected === v.id }}
              onPress={() => setSelected(v.id)}
              style={[s.visit, selected === v.id && s.chosen]}
            >
              <Text style={s.body}>{label(v)}</Text>
              <Text style={s.link}>
                ₹{v.price ?? 0} · {selected === v.id ? "Selected" : v.status}
              </Text>
            </Pressable>
          ))}
          {!!selected && (
            <>
              {onlinePayments && (
                <TextInput
                  style={s.visit}
                  keyboardType="number-pad"
                  placeholder="Online advance ₹ · blank for full amount"
                  placeholderTextColor={colors.textMuted}
                  value={advance}
                  onChangeText={setAdvance}
                />
              )}
              <TextInput
                style={s.visit}
                value={coupon}
                onChangeText={setCoupon}
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                placeholder="Coupon code (optional)"
                accessibilityLabel="Coupon code"
              />
              <Pressable
                disabled={busy}
                style={s.button}
                onPress={() => void create()}
              >
                <Text style={s.buttonText}>
                  {busy
                    ? "Updating…"
                    : onlinePayments
                      ? "Continue to Razorpay"
                      : "Create pay-at-salon invoice"}
                </Text>
              </Pressable>
            </>
          )}
        </>
      )}
      {history.map((item) => {
        const p = payments[item.sourceIndex],
          paid = p.received || 0,
          balance = (p.total || 0) - paid;
        return (
          <View key={p.id} style={s.visit}>
            <Text style={s.body}>
              {item.description} ·{" "}
              {p.refundPending ? "Refund pending" : item.status}
            </Text>
            <Text style={s.body}>
              {p.invoiceNumber} · ₹{paid} received{" "}
              {p.status === "Pending" ? "· ₹" + balance + " due" : ""}
            </Text>
            <Pressable onPress={() => void pdf(visitDoc(p, item.description))}>
              <Text style={s.link}>Save PDF</Text>
            </Pressable>
            {p.paymentMethod === "ONLINE" &&
              p.status === "Pending" &&
              visits.some(
                (v) => v.id === p.appointmentId && v.status !== "Cancelled",
              ) && (
                <Pressable
                  disabled={busy}
                  onPress={() => void create(p.appointmentId)}
                >
                  <Text style={s.link}>Resume checkout</Text>
                </Pressable>
              )}
            {target.role === "admin" &&
              (paid > 0 || item.status === "Due at salon") && (
                <>
                  <Pressable
                    onPress={() => {
                      choose(chosen === p.id ? "" : p.id || "");
                      setAmount(String(balance || paid));
                      setReason("");
                    }}
                  >
                    <Text style={s.link}>Manage payment</Text>
                  </Pressable>
                  {chosen === p.id && (
                    <>
                      <TextInput
                        style={s.visit}
                        keyboardType="number-pad"
                        placeholder="Amount ₹"
                        value={amount}
                        onChangeText={setAmount}
                      />
                      {!!paid && (
                        <TextInput
                          style={s.visit}
                          placeholder="Correction or refund reason"
                          placeholderTextColor={colors.textMuted}
                          value={reason}
                          onChangeText={setReason}
                        />
                      )}
                      {item.status === "Due at salon" && (
                        <Pressable
                          disabled={busy}
                          onPress={() => collect(p, "collect")}
                        >
                          <Text style={s.link}>Record receipt</Text>
                        </Pressable>
                      )}
                      {paid > (p.orderAmount || 0) && (
                        <Pressable
                          disabled={busy}
                          onPress={() => collect(p, "correct")}
                        >
                          <Text style={s.link}>Reverse collection</Text>
                        </Pressable>
                      )}
                      {!!paid && (
                        <Pressable
                          disabled={busy}
                          onPress={() => collect(p, "refund")}
                        >
                          <Text style={s.link}>Refund ₹{paid}</Text>
                        </Pressable>
                      )}
                    </>
                  )}
                </>
              )}
          </View>
        );
      })}
      {!!message && (
        <Text accessibilityLiveRegion="polite" style={s.body}>
          {message}
        </Text>
      )}
      {!history.length && (
        <Text style={s.body}>
          {busy
            ? "Loading invoices…"
            : normalizedQuery
              ? "No invoices match your search."
              : "No invoices yet."}
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  panel: { gap: 12 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 44,
    gap: 8,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 8 },
  clearLink: { color: colors.accentDark, fontWeight: "700", fontSize: 13 },
  title: { color: colors.text, fontSize: 24, fontWeight: "700" },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
    alignItems: "center",
  },
  visit: {
    color: colors.text,
    backgroundColor: colors.surface,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 6,
  },
  chosen: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accentDark,
  },
  body: { color: colors.text, fontVariant: ["tabular-nums"], lineHeight: 22 },
  link: { color: colors.accentDark, fontWeight: "700", paddingVertical: 12 },
  button: { backgroundColor: colors.primary, padding: 15, borderRadius: 14 },
  buttonText: {
    color: colors.textOnDark,
    fontWeight: "700",
    textAlign: "center",
  },
});
