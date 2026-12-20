import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { colors } from "../theme";

export type Payment = {
  id?: string;
  appointmentId?: string;
  invoiceNumber?: string;
  description?: string;
  amount?: number;
  total?: number;
  status?: string;
  paymentMethod?: string;
  createdAt?: string;
};

function statusColors(status: string) {
  switch (status.toLowerCase()) {
    case "paid": return { color: colors.success, backgroundColor: colors.successBg };
    case "failed": return { color: colors.danger, backgroundColor: colors.dangerBg };
    case "refunded": return { color: colors.info, backgroundColor: colors.infoBg };
    case "pending": return { color: "#774709", backgroundColor: colors.warningBg };
    default: return { color: colors.text, backgroundColor: colors.secondary };
  }
}

function paymentDate(value?: string) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "Date unavailable";
}

export function PaymentHistory({ payments, loading = false }: {
  payments: Payment[];
  loading?: boolean;
}) {
  return (
    <View style={s.history}>
      <Text accessibilityRole="header" style={s.heading}>Payment history</Text>
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : payments.length ? (
        payments.map((item, index) => {
          const status = item.status || "Pending";
          const amount = item.amount ?? item.total;
          return (
            <View key={item.id || item.invoiceNumber || index} style={s.card}>
              <View style={s.line}>
                <Text style={s.title}>
                  {item.description || item.invoiceNumber || item.appointmentId || "Salon payment"}
                </Text>
                <Text style={s.amount}>
                  {amount == null ? "—" : `₹${Number(amount).toLocaleString("en-IN")}`}
                </Text>
              </View>
              <View style={s.line}>
                <Text style={s.detail}>
                  {item.description && item.invoiceNumber ? `${item.invoiceNumber} · ` : ""}
                  {paymentDate(item.createdAt)}
                </Text>
                <Text style={[s.badge, statusColors(status)]}>{status}</Text>
              </View>
            </View>
          );
        })
      ) : (
        <View style={s.card}>
          <Text style={s.title}>No payments yet</Text>
          <Text style={s.detail}>Invoices and payment updates will appear here.</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  history: { marginTop: 24, gap: 10 },
  heading: { color: colors.text, fontSize: 20, fontWeight: "700", marginBottom: 3 },
  card: {
    backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1,
    borderRadius: 16, padding: 16, gap: 10,
  },
  line: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  title: { color: colors.text, fontSize: 15, fontWeight: "700", lineHeight: 21, flexShrink: 1, minWidth: "45%" },
  amount: { marginLeft: "auto", color: colors.text, fontSize: 18, fontWeight: "800", fontVariant: ["tabular-nums"] },
  detail: { color: colors.textSecondary, fontSize: 14, fontWeight: "500", lineHeight: 20, flexShrink: 1 },
  badge: { marginLeft: "auto", fontSize: 13, fontWeight: "700", paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, overflow: "hidden" },
});
