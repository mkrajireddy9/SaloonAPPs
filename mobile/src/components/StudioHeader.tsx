import { Ionicons } from "@expo/vector-icons";
import { Image, StyleSheet, Text, View } from "react-native";
import { colors, displayFace, typography } from "../theme";

export function HaloRings() {
  return (
    <View pointerEvents="none" style={styles.art}>
      {[0, 1, 2, 3].map(index => (
        <View key={index} style={[styles.ring, { right: index * 14 }]} />
      ))}
    </View>
  );
}

export function StudioHeader({ icon, label, title, subtitle }: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  title: string;
  subtitle: string;
}) {
  return (
    <View style={styles.panel}>
      <HaloRings />
      <View style={styles.row}>
        <Ionicons name={icon} size={18} color={colors.accent} />
        <Text style={styles.label}>{label}</Text>
      </View>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Text style={styles.subtitle}>{subtitle}</Text>
    </View>
  );
}

export function CampaignPhoto() {
  return <Image accessible={false} source={require("../../assets/halo.png")} resizeMode="cover" style={styles.photo} />;
}

const styles = StyleSheet.create({
  photo: { position: "absolute", width: "100%", height: "100%", top: 0, left: 0 },
  panel: { backgroundColor: colors.primary, borderRadius: 16, padding: 20, marginBottom: 16, overflow: "hidden" },
  art: { position: "absolute", left: 0, top: 0, bottom: 0, right: 0, overflow: "hidden", borderRadius: 22 },
  ring: { position: "absolute", top: -65, width: 114, height: 222, borderRadius: 120,
    borderWidth: 1, borderColor: colors.accent, opacity: 0.12, transform: [{ rotate: "34deg" }] },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { ...typography.eyebrow, color: colors.accent },
  title: { ...displayFace, fontSize: 30, color: colors.textOnDark, marginTop: 12 },
  subtitle: { color: colors.textMutedOnDark, fontSize: 14, lineHeight: 20, marginTop: 6, maxWidth: 310 },
});
