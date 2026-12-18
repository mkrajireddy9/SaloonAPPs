import { colors as palette, displayFace } from "../../src/theme";
import { StudioHeader } from "../../src/components/StudioHeader";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { api } from "../../src/api";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

type Payment = {
  id?: string;
  appointmentId?: string;
  description?: string;
  amount?: number;
  total?: number;
  status?: string;
  createdAt?: string;
};

export default function Payments() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [appointmentId, setAppointmentId] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<Payment[]>("/payments")
      .then((result) => setPayments(Array.isArray(result) ? result : []))
      .catch((error) =>
        setMessage(
          error instanceof Error ? error.message : "Unable to load payments.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);
  const createIntent = async () => {
    if (!appointmentId.trim()) {
      setMessage("Enter the appointment ID you want to pay for.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const result = await api<any>("/payments/intent", {
        method: "POST",
        body: JSON.stringify({
          appointmentId: appointmentId.trim(),
          ...(couponCode.trim() ? { couponCode: couponCode.trim().toUpperCase() } : {}),
          idempotencyKey: `${appointmentId.trim()}-mobile-${Date.now()}`,
        }),
      });
      setMessage(
        result.message ||
          `Payment created: ${result.invoiceNumber || result.payment?.invoiceNumber || "ready for checkout"}`,
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not start payment.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <StudioHeader
          icon="wallet-outline"
          label="BILLING"
          title="Payments"
          subtitle="Pay for a visit or find an invoice."
        />
        <View style={s.card}>
          <Text style={s.cardTitle}>Pay for an appointment</Text>
          <Text style={s.cardCopy}>
            Enter your appointment ID to create a secure payment request.
          </Text>
          <TextInput
            value={appointmentId}
            onChangeText={setAppointmentId}
            placeholder="Enter your appointment ID"
            placeholderTextColor={palette.textSubtle}
            style={s.input}
          />
          <TextInput
            value={couponCode}
            onChangeText={setCouponCode}
            autoCapitalize="characters"
            placeholder="Enter a coupon code (optional)"
            placeholderTextColor={palette.textSubtle}
            style={s.input}
          />
          <Pressable
            disabled={busy}
            style={s.primary}
            onPress={() => void createIntent()}
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={s.primaryText}>Start payment</Text>
            )}
          </Pressable>
        </View>
        {message ? (
          <Text
            style={
              message.includes("created") || message.includes("ready")
                ? s.success
                : s.error
            }
          >
            {message}
          </Text>
        ) : null}
        <View style={s.historyHeader}>
          <View><Text style={s.sectionTitle}>Payment history</Text><Text style={s.historySubtitle}>{payments.length ? `${payments.length} transaction${payments.length === 1 ? "" : "s"}` : "Your completed payments will appear here"}</Text></View>
          <View style={s.historyIcon}><Ionicons name="receipt-outline" size={20} color={palette.accentDark} /></View>
        </View>
        {loading ? (
          <View style={s.center}>
            <ActivityIndicator color={palette.text} />
          </View>
        ) : payments.length ? (
          payments.map((item, index) => (
            <View
              style={s.paymentRow}
              key={item.id || `${item.appointmentId}-${index}`}
            >
              <View style={s.paymentIcon}><Ionicons name="card-outline" size={19} color={palette.accentDark} /></View>
              <View style={s.rowCopy}>
                <Text style={s.rowTitle}>
                  {item.description || item.appointmentId || "Salon payment"}
                </Text>
                <Text style={s.muted}>
                  {item.createdAt
                    ? new Date(item.createdAt).toLocaleDateString()
                    : "Date unavailable"}
                </Text>
              </View>
              <View>
                <Text style={s.amount}>₹{Number(item.amount || item.total || 0).toLocaleString("en-IN")}</Text>
                <Text style={[s.status, String(item.status || "Pending").toLowerCase() === "paid" ? s.statusPaid : s.statusPending]}>{item.status || "Pending"}</Text>
              </View>
            </View>
          ))
        ) : (
          <View style={s.emptyHistory}><View style={s.emptyHistoryIcon}><Ionicons name="receipt-outline" size={24} color={palette.accentDark} /></View><Text style={s.emptyEyebrow}>YOUR PAYMENT SPACE</Text><Text style={s.emptyTitle}>Nothing here yet</Text><Text style={s.emptyText}>Once you pay for a salon appointment, your invoice and payment status will appear here.</Text></View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  screen: { flex: 1, backgroundColor: palette.background },
  content: { padding: 18, paddingBottom: 44 },
  card: { backgroundColor: palette.text, borderRadius: 22, padding: 20 },
  cardTitle: { color: palette.textOnDark, fontSize: 19, fontWeight: "800" },
  cardCopy: { color: palette.textMutedOnDark, lineHeight: 20, marginTop: 6, fontSize: 13 },
  input: {
    height: 48,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    color: palette.text,
    marginTop: 14,
  },
  primary: {
    minHeight: 50,
    borderRadius: 13,
    backgroundColor: palette.accent,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  primaryText: { color: palette.text, fontWeight: "800", fontSize: 14 },
  success: { color: "#1F6E50", marginTop: 14 },
  error: { color: "#B53D32", marginTop: 14 },
  sectionTitle: {
    color: palette.text,
    fontSize: 20,
    ...displayFace,
    marginTop: 0,
    marginBottom: 3,
  },
  historyHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 26, marginBottom: 12 },
  historySubtitle: { color: palette.textMuted, fontSize: 12 },
  historyIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentBorder, alignItems: "center", justifyContent: "center" },
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
  },
  paymentIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentBorder, alignItems: "center", justifyContent: "center", marginRight: 12 },
  rowCopy: { flex: 1 },
  rowTitle: { color: palette.text, fontWeight: "700" },
  muted: { color: palette.textMuted, marginTop: 4, fontSize: 12 },
  amount: { color: palette.text, fontWeight: "800", textAlign: "right" },
  status: {
    fontSize: 11,
    fontWeight: "700",
    marginTop: 4,
    textAlign: "right",
  },
  statusPaid: { color: "#1F6E50" },
  statusPending: { color: "#9A6316" },
  emptyHistory: { width: "100%", alignSelf: "stretch", alignItems: "center", justifyContent: "center", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: palette.border, borderRadius: 22, paddingHorizontal: 24, paddingVertical: 28 },
  emptyHistoryIcon: { width: 56, height: 56, borderRadius: 18, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentBorder, alignItems: "center", justifyContent: "center", marginBottom: 12 },
  emptyEyebrow: { color: palette.accentDark, fontSize: 10, fontWeight: "700", letterSpacing: 1.5 },
  emptyTitle: { color: palette.text, fontSize: 17, fontWeight: "800", marginTop: 6, textAlign: "center", width: "100%" },
  emptyText: { color: palette.textMuted, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 6 },
  center: { alignItems: "center", padding: 28 },
});
