import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { api } from "../api";
import { Features } from "../features";
import { target } from "../target";
import { colors } from "../theme";
import type { Appointment } from "../types";
import { PaymentHistory, type Payment } from "./PaymentHistory";

type Visit = Appointment & { guestName?: string };
function label(v: Visit) {
  return [target.role === "admin" && v.guestName, v.service, v.date, v.time].filter(Boolean).join(" · ");
}

export function InvoicePanel() {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [selected, setSelected] = useState("");
  const [coupon, setCoupon] = useState("");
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
        api<Payment[]>("/payments"), api<Visit[]>("/appointments"),
      ]);
      setVisits(bookings);
      setPayments(invoices);
      setSelected("");
      setCoupon("");
      setMessage(success);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Refresh to check your invoices.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  useEffect(() => { void run(); }, [run]);
  const history = payments.map(item => {
    const visit = visits.find(v => v.id === item.appointmentId);
    const due = item.paymentMethod === "PAY_AT_SALON" && item.status === "Pending";
    const cancelled = visit && ["Cancelled", "Rejected"].includes(visit.status);
    return { ...item, description: visit ? label(visit) : item.description,
      status: due ? cancelled ? "Cancelled" : "Due at salon" : item.status };
  });
  const available = visits.filter(v =>
    ["Requested", "Confirmed", "Completed"].includes(v.status) &&
    !payments.some(p => p.appointmentId === v.id && p.status !== "Failed"));
  const create = () => run(async () => {
    const invoice = await api<Payment>("/payments/intent", {
      method: "POST",
      body: JSON.stringify({ appointmentId: selected, idempotencyKey: "salon-" + selected,
        couponCode: coupon.trim().toUpperCase() || undefined }),
    });
    return invoice.status === "Pending" ? "Invoice ready. Pay at the salon." : "Invoice updated.";
  });
  function collect(invoice: Payment) {
    Alert.alert("Confirm payment received", `Have you received ₹${invoice.total} for ${invoice.description}?`, [
      { text: "Cancel", style: "cancel" },
      { text: "Mark paid", onPress: () => void run(async () => {
        await api("/payments/" + invoice.id + "/collect", { method: "POST" });
        return "Payment recorded.";
      }) },
    ]);
  }
  return <View style={s.panel}>
    <View style={s.row}>
      <Text style={s.title}>Invoices</Text>
      <Pressable disabled={busy} onPress={() => void run()}><Text style={s.link}>Refresh</Text></Pressable>
    </View>
    {ready && !onlinePayments && available.length > 0 && <>
      <Text style={s.body}>Choose a visit to create an invoice. Payment is collected at the salon.</Text>
      {available.map(v => <Pressable key={v.id} disabled={busy} accessibilityRole="radio"
        accessibilityState={{ checked: selected === v.id }} onPress={() => setSelected(v.id)}
        style={[s.visit, selected === v.id && s.chosen]}>
        <Text style={s.body}>{label(v)}</Text>
        <Text style={s.link}>₹{v.price ?? 0} · {selected === v.id ? "Selected" : v.status}</Text>
      </Pressable>)}
      {!!selected && <>
        <TextInput style={s.visit} value={coupon} onChangeText={setCoupon} placeholderTextColor={colors.textMuted}
          autoCapitalize="characters" placeholder="Coupon code (optional)" accessibilityLabel="Coupon code" />
        <Pressable disabled={busy} style={s.button} onPress={() => void create()}>
          <Text style={s.buttonText}>{busy ? "Updating…" : "Create pay-at-salon invoice"}</Text>
        </Pressable>
      </>}
    </>}
    {target.role === "admin" && history.filter(item => item.status === "Due at salon" &&
      visits.some(v => v.id === item.appointmentId && ["Confirmed","Completed"].includes(v.status)))
      .map(item => <Pressable key={item.id} disabled={busy} style={s.visit} onPress={() => collect(item)}>
        <Text style={s.body}>{item.description}</Text><Text style={s.link}>Record ₹{item.total} received</Text>
      </Pressable>)}
    {!!message && <Text accessibilityLiveRegion="polite" style={s.body}>{message}</Text>}
    <PaymentHistory payments={history} loading={busy} />
  </View>;
}

const s = StyleSheet.create({
  panel: { gap: 12 },
  title: { color: colors.text, fontSize: 24, fontWeight: "700" },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  visit: { color: colors.text, backgroundColor: colors.surface, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border, gap: 6 },
  chosen: { backgroundColor: colors.accentSoft, borderColor: colors.accentDark },
  body: { color: colors.text, lineHeight: 21 },
  link: { color: colors.accentDark, fontWeight: "700", paddingVertical: 6 },
  button: { backgroundColor: colors.primary, padding: 15, borderRadius: 14 },
  buttonText: { color: colors.textOnDark, fontWeight: "700", textAlign: "center" },
});
