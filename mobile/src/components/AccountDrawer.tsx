import { router } from "expo-router";
import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { signOut } from "../api";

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
  const logout = async () => {
    setVisible(false);
    await signOut();
    setTimeout(() => router.replace("/(auth)/login"), 0);
  };
  return (
    <>
      <Pressable
        accessibilityLabel="Open account menu"
        style={s.trigger}
        onPress={() => setVisible(true)}
      >
        <Ionicons name="menu-outline" size={22} color="#18181B" />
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
                  {profile?.email || "Halo guest"}
                </Text>
              </View>
              <Pressable
                accessibilityLabel="Close account menu"
                style={s.closeButton}
                onPress={() => setVisible(false)}
              >
                <Ionicons name="close" size={20} color="#52525B" />
              </Pressable>
            </View>
              <View style={s.memberCard}>
              <View style={s.memberBadgeRow}>
                <Ionicons name="sparkles" size={14} color="#C8A26A" />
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
                    <Ionicons name={item.icon as any} size={19} color="#9A743E" />
                  </View>
                  <View style={s.copy}>
                    <Text style={s.itemTitle}>{item.label}</Text>
                    <Text style={s.itemDescription}>{item.description}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color="#A1A1AA" />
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
                    <Ionicons name={item.icon as any} size={19} color="#9A743E" />
                  </View>
                  <View style={s.copy}>
                    <Text style={s.itemTitle}>{item.label}</Text>
                    <Text style={s.itemDescription}>{item.description}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color="#A1A1AA" />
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
                      <View style={s.legalIcon}><Ionicons name={item.icon as any} size={16} color="#18181B" /></View>
                      <View style={s.legalCopy}><Text style={s.legalTitle}>{item.label}</Text><Text style={s.legalDescription}>{item.description}</Text></View>
                      <Ionicons name="chevron-forward" size={16} color="#A1A1AA" />
                    </Pressable>
                  ))}
                </View>
                <Pressable style={s.signOutButton} onPress={() => void logout()}>
                  <Ionicons name="log-out-outline" size={18} color="#B53D32" />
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
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E3DC",
    alignItems: "center",
    justifyContent: "center",
  },
  modalRoot: { flex: 1, flexDirection: "row" },
  scrim: { flex: 1, backgroundColor: "rgba(24,24,27,0.48)" },
  drawer: {
    width: "88%",
    height: "100%",
    flexDirection: "column",
    maxWidth: 390,
    backgroundColor: "#F8F7F4",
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
    borderBottomColor: "#E6E3DC",
  },
  drawerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  drawerAvatarText: { color: "#C8A26A", fontSize: 19, fontWeight: "800" },
  identity: { flex: 1 },
  drawerTitle: { color: "#18181B", fontSize: 16, fontWeight: "800" },
  drawerEmail: { color: "#71717A", fontSize: 12, marginTop: 3 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E3DC",
    alignItems: "center",
    justifyContent: "center",
  },
  eyebrow: {
    color: "#9A743E",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.5,
    marginTop: 24,
    marginBottom: 10,
  },
  item: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E3DC",
    borderRadius: 16,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: "#FAF3E8",
    borderWidth: 1,
    borderColor: "#EAD8BC",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  copy: { flex: 1 },
  itemTitle: { color: "#18181B", fontSize: 14, fontWeight: "700" },
  itemDescription: { color: "#71717A", fontSize: 11, marginTop: 2 },
  memberCard: {
    backgroundColor: "#18181B",
    borderRadius: 20,
    padding: 18,
    marginTop: 16,
    marginBottom: 20,
  },
  memberBadgeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  memberEyebrow: { color: "#C8A26A", fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  memberTitle: { color: "#FFFFFF", fontSize: 20, fontWeight: "800", marginTop: 8 },
  memberDescription: { color: "#D4D4D8", fontSize: 12, marginTop: 4 },
  divider: { height: 1, backgroundColor: "#E6E3DC", marginVertical: 18 },
  footer: { marginTop: 20 },
  footerLinks: {
    gap: 8,
    marginBottom: 12,
  },
  legalLink: { minHeight: 54, flexDirection: "row", alignItems: "center", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E6E3DC", borderRadius: 14, paddingHorizontal: 12 },
  legalIcon: { width: 32, height: 32, borderRadius: 10, backgroundColor: "#EFECE6", alignItems: "center", justifyContent: "center", marginRight: 10 },
  legalCopy: { flex: 1 },
  legalTitle: { color: "#18181B", fontSize: 13, fontWeight: "700" },
  legalDescription: { color: "#71717A", fontSize: 11, marginTop: 2 },
  signOutButton: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#F3C7C3",
    backgroundColor: "#FCECEB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  footerLink: {
    color: "#52525B",
    fontSize: 12,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  footerSignOut: { color: "#B53D32", fontSize: 13, fontWeight: "700" },
});
