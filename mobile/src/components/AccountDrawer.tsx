import {LaunchPanel} from "./LaunchPanel"
import { colors as palette } from "../theme";
import { router } from "expo-router";
import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSignOut } from "../useSignOut";

type Props = { profile?: { name?: string; email?: string } | null };
const items = [
  {
    label: "My account",
    description: "Personal details and history",
    icon: "person-outline",
    section: "account",
  },
];
const rewardItems = [
  {
    label: "Refer a friend",
    description: "Share Halo and earn rewards",
    icon: "gift-outline",
    section: "rewards-referral",
  },
  {
    label: "Coupons",
    description: "Apply a salon offer",
    icon: "pricetag-outline",
    section: "rewards-coupons",
  },
];
const legalItems = [
  {
    label: "Privacy policy",
    description: "How Halo uses your information",
    icon: "shield-checkmark-outline",
    route: "/privacy-policy",
  },
  {
    label: "Terms of use",
    description: "Rules for using Halo",
    icon: "document-text-outline",
    route: "/terms",
  },
];

export function AccountDrawer({ profile }: Props) {
  const [visible, setVisible] = useState(false);
  const insets = useSafeAreaInsets();
  const open = (section: string) => {
    setVisible(false);
    setTimeout(() => {
      if (section.startsWith("route:"))
        router.push(section.replace("route:", "") as any);
      else if (section === "account")
        router.push({
          pathname: "/(tabs)/account",
          params: { fromDrawer: "1" },
        });
      else if (section.startsWith("rewards-"))
        router.push({
          pathname: "/rewards",
          params: { mode: section.replace("rewards-", ""), fromDrawer: "1" },
        });
      else
        router.push({
          pathname: "/(tabs)/more",
          params: { section, drawer: Date.now().toString(), fromDrawer: "1" },
        });
    }, 0);
  };
  const openLegal = (route: string) => {
    router.push(route as any);
    setVisible(false);
  };
  const { logout, signingOut } = useSignOut();
  return (
    <>
      <Pressable
        accessibilityLabel="Open account menu"
        style={s.trigger}
        onPress={() => setVisible(true)}
      >
        <Ionicons name="menu-outline" size={22} color={palette.text} />
      </Pressable>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <View style={s.modalRoot}>
          <Pressable style={s.scrim} onPress={() => setVisible(false)} />
          <View
            style={[
              s.drawer,
              {
                paddingTop: insets.top + 24,
                paddingBottom: Math.max(insets.bottom, 24),
              },
            ]}
          >
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={s.drawerContent}
            >
              <View style={s.drawerHeader}>
              <View style={s.drawerAvatar}>
                <Text style={s.drawerAvatarText}>
                  {(profile?.name || profile?.email || "H")
                    .slice(0, 1)
                    .toUpperCase()}
                </Text>
              </View>
              <View style={s.identity}>
                <Text style={s.drawerTitle}>
                  {profile?.name || "Your account"}
                </Text>
                <Text style={s.drawerEmail}>
                  {profile?.email?.endsWith("@users.halo.local") ? "Mobile account" : profile?.email || "Halo guest"}
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Close account menu"
                style={s.closeButton}
                onPress={() => setVisible(false)}
              >
                <Ionicons name="close" size={20} color={palette.textSecondary} />
              </Pressable>
            </View>
              <View style={s.memberCard}>
              <View style={s.memberBadgeRow}>
                <Ionicons name="sparkles" size={14} color={palette.accent} />
                <Text style={s.memberEyebrow}>HALO MEMBER</Text>
              </View>
              <Text style={s.memberTitle}>
                Your salon space
              </Text>
              <Text style={s.memberDescription}>
                Everything you need for your next visit.
              </Text>
              </View>
              <Text style={[s.eyebrow, { marginTop: 0 }]}>ACCOUNT</Text>
              {items.map((item) => (
                <Pressable
                  key={item.section}
                  style={s.item}
                  onPress={() => open(item.section)}
                >
                  <View style={s.icon}>
                    <Ionicons name={item.icon as any} size={19} color={palette.accentDark} />
                  </View>
                  <View style={s.copy}>
                    <Text style={s.itemTitle}>{item.label}</Text>
                    <Text style={s.itemDescription}>{item.description}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={palette.textSubtle} />
                </Pressable>
              ))}
              <Text style={[s.eyebrow, { marginTop: 22 }]}>REWARDS</Text>
              {rewardItems.map((item) => (
                <Pressable
                  key={item.section}
                  style={s.item}
                  onPress={() => open(item.section)}
                >
                  <View style={s.icon}>
                    <Ionicons name={item.icon as any} size={19} color={palette.accentDark} />
                  </View>
                  <View style={s.copy}>
                    <Text style={s.itemTitle}>{item.label}</Text>
                    <Text style={s.itemDescription}>{item.description}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={palette.textSubtle} />
                </Pressable>
              ))}
              <View style={s.footer}>
                <View style={s.footerLinks}>
                  {legalItems.map((item) => (
                    <Pressable
                      key={item.route}
                      style={s.legalLink}
                      onPress={() => openLegal(item.route)}
                    >
                      <View style={s.legalIcon}><Ionicons name={item.icon as any} size={16} color={palette.text} /></View>
                      <View style={s.legalCopy}><Text style={s.legalTitle}>{item.label}</Text><Text style={s.legalDescription}>{item.description}</Text></View>
                      <Ionicons name="chevron-forward" size={16} color={palette.textSubtle} />
                    </Pressable>
                  ))}
                </View>
                <LaunchPanel/>
                <Pressable style={s.signOutButton} disabled={signingOut} accessibilityRole="button"
                  onPress={() => { setVisible(false); void logout(); }}>
                  <Ionicons name="log-out-outline" size={18} color={palette.danger} />
                  <Text style={s.footerSignOut}>Sign out</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  trigger: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: "center",
    justifyContent: "center",
  },
  modalRoot: { flex: 1, flexDirection: "row" },
  scrim: { flex: 1, backgroundColor: "rgba(15,22,29,0.48)" },
  drawer: {
    width: "88%",
    height: "100%",
    flexDirection: "column",
    maxWidth: 390,
    backgroundColor: palette.background,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 18,
    borderTopLeftRadius: 28,
    borderBottomLeftRadius: 28,
    overflow: "hidden",
  },
  drawerContent: { paddingBottom: 8 },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: palette.border,
  },
  drawerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: palette.text,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  drawerAvatarText: { color: palette.accent, fontSize: 19, fontWeight: "700" },
  identity: { flex: 1 },
  drawerTitle: { color: palette.text, fontSize: 16, fontWeight: "700" },
  drawerEmail: { color: palette.textMuted, fontSize: 12, marginTop: 3 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: {
    color: palette.accentDark,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.35,
    marginTop: 24,
    marginBottom: 10,
  },
  item: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 16,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: palette.accentSoft,
    borderWidth: 1,
    borderColor: palette.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  copy: { flex: 1 },
  itemTitle: { color: palette.text, fontSize: 14, fontWeight: "700" },
  itemDescription: { color: palette.textMuted, fontSize: 12, marginTop: 2 },
  memberCard: {
    backgroundColor: palette.text,
    borderRadius: 20,
    padding: 18,
    marginTop: 16,
    marginBottom: 20,
  },
  memberBadgeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  memberEyebrow: { color: palette.accent, fontSize: 12, fontWeight: "700", letterSpacing: 0.35 },
  memberTitle: { color: palette.surface, fontSize: 20, fontWeight: "700", marginTop: 8 },
  memberDescription: { color: palette.textMutedOnDark, fontSize: 12, marginTop: 4 },
  divider: { height: 1, backgroundColor: palette.border, marginVertical: 18 },
  footer: { marginTop: 20 },
  footerLinks: {
    gap: 8,
    marginBottom: 12,
  },
  legalLink: { minHeight: 54, flexDirection: "row", alignItems: "center", backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 14, paddingHorizontal: 12 },
  legalIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: palette.secondary, alignItems: "center", justifyContent: "center", marginRight: 10 },
  legalCopy: { flex: 1 },
  legalTitle: { color: palette.text, fontSize: 13, fontWeight: "700" },
  legalDescription: { color: palette.textMuted, fontSize: 12, marginTop: 2 },
  signOutButton: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: palette.dangerBorder,
    backgroundColor: palette.dangerBg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  footerLink: {
    color: palette.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  footerSignOut: { color: palette.danger, fontSize: 13, fontWeight: "700" },
});
