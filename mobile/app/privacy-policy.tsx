import { colors as palette, displayFace } from "../src/theme";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

export default function PrivacyPolicy() {
  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <View style={s.nav}>
          <Pressable style={s.backButton} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={19} color={palette.text} />
          </Pressable>
          <Text style={s.navLabel}>HALO LEGAL</Text>
        </View>
        <View style={s.hero}>
          <View style={s.heroTop}><View style={s.heroIcon}><Ionicons name="shield-checkmark-outline" size={20} color={palette.accent} /></View><Text style={s.eyebrow}>YOUR TRUST</Text></View>
          <Text style={s.title}>Privacy policy</Text>
          <Text style={s.subtitle}>
            A clear look at how Halo handles your information.
          </Text>
        </View>
        <View style={s.updatedPill}><Ionicons name="time-outline" size={13} color={palette.accentDark} /><Text style={s.updated}>Updated 21 December 2026</Text></View>
        <View style={s.card}>
          <Text style={s.cardTitle}>Salon records and reminders</Text>
          <Text style={s.body}>Salons can import contacts, record staff shifts and keep invoices and payment references. Imported contacts do not create accounts or enroll people in messaging. Contact the salon to correct its records. Razorpay handles recurring payment authorization when enabled.</Text>
          <Text style={s.body}>Verified phone users can opt into WhatsApp reminders 30 days after a completed visit at each salon. Turn them off in notification preferences.</Text>
        </View>
        <View style={s.card}>
          <Text style={s.cardTitle}>Your privacy matters</Text>
          <Text style={s.body}>
            Halo uses the information you provide to support salon discovery,
            appointments, your profile, and your hair passport. Your account
            data is sent securely to the Halo API. The app keeps sign-in tokens and, if you allow location access, your saved location in secure device storage until you sign out.
          </Text>
        </View>
        <View style={s.card}>
          <View style={s.sectionNumber}><Text style={s.sectionNumberText}>01</Text></View>
          <Text style={s.heading}>Images and consent</Text>
          <Text style={s.body}>
            Only upload images when you understand how they will be used for
            your consultation. The app will request explicit consent for
            supported image workflows.
          </Text>
        </View>
        <View style={s.card}>
          <Text style={s.heading}>Delete your account</Text>
          <Text style={s.body}>Open My account, choose Delete account, and confirm with a fresh SMS code or your account email and type DELETE. Your profile, reviews, AI history and photos are removed. Photo storage failures are retried. Upcoming appointments and memberships are cancelled. Anonymized booking and payment records remain. Contact the salon about refunds or separately recorded consultations.</Text>
        </View>
        <Text style={s.footer}>
          Salon owners can transfer ownership and delete their login from the salon account screen. Pending applicants can withdraw from sign-in. Questions about your data? Contact the Halo team through your salon.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  screen: { flex: 1, backgroundColor: palette.background },
  content: { padding: 18, paddingBottom: 44 },
  nav: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  navLabel: {
    color: palette.textMuted,
    fontWeight: "700",
    letterSpacing: 0.35,
    fontSize: 12,
  },
  hero: {
    backgroundColor: palette.text,
    borderRadius: 24,
    padding: 22,
    marginBottom: 14,
  },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 9 },
  heroIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: palette.primarySoft, alignItems: "center", justifyContent: "center" },
  eyebrow: {
    color: palette.accent,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.35,
  },
  title: { color: palette.textOnDark, fontSize: 28, ...displayFace, marginTop: 14 },
  subtitle: { color: palette.textMutedOnDark, fontSize: 14, lineHeight: 21, marginTop: 8 },
  updatedPill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentBorder, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 14 },
  updated: {
    color: palette.accentDark,
    fontSize: 12,
    fontWeight: "700",
  },
  card: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    shadowColor: palette.text,
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardTitle: {
    color: palette.text,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
  },
  sectionNumber: { width: 32, height: 32, borderRadius: 10, backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.accentBorder, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  sectionNumberText: {
    color: palette.accentDark,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.35,
  },
  heading: {
    color: palette.text,
    fontSize: 17,
    fontWeight: "700",
    marginTop: 4,
    marginBottom: 6,
  },
  body: { color: palette.textSecondary, fontSize: 14, lineHeight: 22 },
  footer: {
    color: palette.textMuted,
    textAlign: "center",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
});
