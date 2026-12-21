import { colors, radius, spacing } from "../theme";
import { Pressable, Text, StyleSheet } from "react-native";
export const b = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  body: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 80 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  heading: { fontWeight: "700", fontSize: 24, color: colors.text, flexShrink: 1 },
  metric: { fontVariant: ["tabular-nums"], fontSize: 18, fontWeight: "700", color: colors.accentDark, flexShrink: 1 },
  metricRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, borderTopWidth: 1, borderColor: colors.border, paddingTop: 12 },
  notice: { backgroundColor: colors.accentSoft, color: colors.text, padding: 12, borderRadius: radius.md, lineHeight: 21 },
  option: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  selected: { backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accentDark },
  title: { fontWeight: "700", fontSize: 17, color: colors.text },
  text: { color: colors.textSecondary, lineHeight: 21 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    color: colors.text,
    backgroundColor: colors.surface,
    fontSize: 16,
  },
  button: {
    borderRadius: radius.md,
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 15,
    paddingVertical: 10,
    backgroundColor: colors.primary,
  },
  label: { color: "white", fontWeight: "700", textAlign: "center" },
});
export function Action({
  label,
  run,
  disabled = false,
  active,
}: {
  label: string;
  run: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      style={[
        b.button,
        active === undefined ? null : active ? b.selected : b.option,
        disabled && { opacity: 0.5 },
      ]}
      onPress={run}
    >
      <Text style={[b.label, active !== undefined && { color: active ? colors.accentDark : colors.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}
