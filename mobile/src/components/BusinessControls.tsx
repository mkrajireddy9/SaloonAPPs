import { Pressable, Text, StyleSheet } from "react-native";
export const b = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#f6f6f1" },
  body: { padding: 18, gap: 14, paddingBottom: 80 },
  card: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: "#e0e4de",
  },
  heading: { fontWeight: "800", fontSize: 24, color: "#19342e" },
  title: { fontWeight: "700", fontSize: 17, color: "#1b362f" },
  text: { color: "#344b45", lineHeight: 21 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#b4c2bb",
    padding: 12,
    color: "#1b362f",
    backgroundColor: "white",
    fontSize: 16,
  },
  button: {
    borderRadius: 10,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 15,
    paddingVertical: 10,
    backgroundColor: "#1b4036",
  },
  label: { color: "white", fontWeight: "700", textAlign: "center" },
});
export function Action({
  label,
  run,
  disabled = false,
  active = false,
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
        active && { backgroundColor: "#875719" },
        disabled && { opacity: 0.5 },
      ]}
      onPress={run}
    >
      <Text style={b.label}>{label}</Text>
    </Pressable>
  );
}
