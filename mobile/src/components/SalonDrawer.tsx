import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, radius } from "../theme";
import { LaunchPanel } from "./LaunchPanel";

type Icon = keyof typeof Ionicons.glyphMap;
const groups = [
  { title: "Salon management", items: [
    ["Register", "register-sales", "receipt-outline"],
    ["Team access", "team-access", "people-outline"],
    ["My subscription", "subscriptions", "wallet-outline"],
    ["Notification settings","integrations","settings-outline"],
  ] },
  { title: "Guest services", items: [
    ["Consultations", "consultations", "chatbubbles-outline"],
    ["Hair passport", "passport", "book-outline"],
    ["Review moderation", "reviews", "star-outline"],
    ["Memberships", "memberships", "ribbon-outline"],
    ["Coupons & rewards", "rewards", "gift-outline"],
  ] },
  { title: "Catalog & branding", items: [
    ["Salon setup", "salon", "storefront-outline"],
    ["Prices & services", "prices", "cut-outline"],
    ["Products", "products", "bag-handle-outline"],
    ["Offers & banners", "banners", "megaphone-outline"],
    ["Branding", "theme", "color-palette-outline"],
    ["Private media", "media", "images-outline"],
  ] },
] as const;

function DrawerItem({ label, icon, onPress }: { label: string; icon: Icon; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.row, pressed && s.pressed]}>
      <Ionicons name={icon} size={20} color={colors.accentDark} />
      <Text style={s.label}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

export function SalonDrawer({ onSelect }: { onSelect: (section: string) => void }) {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const close = () => setVisible(false);
  const finish = () => {
    const action = pending.current;
    pending.current = null;
    action?.();
  };
  // iOS must dismiss this modal before presenting the support modal.
  const navigate = (action: () => void) => {
    pending.current = action;
    close();
    if (Platform.OS !== "ios") finish();
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open salon menu"
        accessibilityState={{ expanded: visible }}
        style={s.trigger}
        onPress={() => setVisible(true)}
      >
        <Ionicons name="menu-outline" size={26} color={colors.accent} />
      </Pressable>
      <LaunchPanel renderTrigger={(openHelp) => (
        <Modal transparent visible={visible} animationType="fade" onRequestClose={close} onDismiss={finish}>
          <View style={s.overlay}>
            <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
            <SafeAreaView style={s.drawer} accessibilityViewIsModal onAccessibilityEscape={close}>
              <View style={s.heading}>
                <Text accessibilityRole="header" style={s.title}>Salon Admin</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close salon menu" style={s.trigger} onPress={close}>
                  <Ionicons name="close" size={22} color={colors.accent} />
                </Pressable>
              </View>
              <ScrollView contentContainerStyle={s.links}>
                {groups.map(({ title, items }) => (
                  <View key={title}>
                    <Text accessibilityRole="header" style={s.group}>{title}</Text>
                    {items.map(([label, section, icon]) => (
                      <DrawerItem key={section} label={label} icon={icon} onPress={() => navigate(() => onSelect(section))} />
                    ))}
                  </View>
                ))}
                <Text accessibilityRole="header" style={s.group}>Account & support</Text>
                <DrawerItem label="Notifications" icon="notifications-outline" onPress={() => navigate(() => onSelect("notifications"))} />
                <DrawerItem label="Help & devices" icon="help-circle-outline" onPress={() => navigate(openHelp)} />
                <DrawerItem label="Transfer salon or delete account" icon="settings-outline" onPress={() => navigate(() => router.push("/(auth)/close-salon"))} />
              </ScrollView>
            </SafeAreaView>
          </View>
        </Modal>
      )} />
    </>
  );
}

const s = StyleSheet.create({
  trigger: { width: 44, height: 44, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft, borderRadius: radius.md },
  overlay: { flex: 1, backgroundColor: "rgba(10,22,18,0.45)" },
  drawer: { flex: 1, width: "86%", maxWidth: 360, backgroundColor: colors.primary },
  heading: { flexDirection: "row", alignItems: "center", padding: 16 },
  title: { flex: 1, color: colors.textOnDark, fontSize: 21, fontWeight: "600" },
  links: { backgroundColor: colors.surface, paddingHorizontal: 12, paddingBottom: 24, flexGrow: 1 },
  group: { color: colors.textMuted, fontSize: 13, fontWeight: "600", paddingHorizontal: 8, paddingTop: 20, paddingBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", minHeight: 48, padding: 8, gap: 12, borderRadius: radius.md },
  pressed: { backgroundColor: colors.accentSoft },
  label: { flex: 1, color: colors.text, fontSize: 15, fontWeight: "500" },
});
