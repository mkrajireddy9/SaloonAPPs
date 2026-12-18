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
            <Ionicons name="arrow-back" size={19} color="#18181B" />
          </Pressable>
          <Text style={s.navLabel}>HALO LEGAL</Text>
        </View>
        <View style={s.hero}>
          <View style={s.heroTop}><View style={s.heroIcon}><Ionicons name="shield-checkmark-outline" size={20} color="#C8A26A" /></View><Text style={s.eyebrow}>YOUR TRUST</Text></View>
          <Text style={s.title}>Privacy policy</Text>
          <Text style={s.subtitle}>
            A clear look at how Halo handles your information.
          </Text>
        </View>
        <View style={s.updatedPill}><Ionicons name="time-outline" size={13} color="#9A743E" /><Text style={s.updated}>Updated 10 November 2026</Text></View>
        <View style={s.card}>
          <Text style={s.cardTitle}>Your privacy matters</Text>
          <Text style={s.body}>
            Halo uses the information you provide to support salon discovery,
            appointments, your profile, and your hair passport. Your account
            data is sent securely to the Halo API and is not stored directly by
            this mobile application.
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
          <Text style={s.body}>Open My account, choose Delete account, and confirm your email and DELETE. Your profile, reviews, AI history and photos are removed. Photo storage failures are retried. Upcoming appointments and memberships are cancelled. Anonymized booking and payment records remain. Contact the salon about refunds or separately recorded consultations.</Text>
        </View>
        <Text style={s.footer}>
          Questions about your data? Contact the Halo team through your salon.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F8F7F4" },
  screen: { flex: 1, backgroundColor: "#F8F7F4" },
  content: { padding: 18, paddingBottom: 44 },
  nav: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E3DC",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  navLabel: {
    color: "#71717A",
    fontWeight: "700",
    letterSpacing: 1.4,
    fontSize: 10,
  },
  hero: {
    backgroundColor: "#18181B",
    borderRadius: 24,
    padding: 22,
    marginBottom: 14,
  },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 9 },
  heroIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(200,162,106,0.16)", alignItems: "center", justifyContent: "center" },
  eyebrow: {
    color: "#C8A26A",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  title: { color: "#FAFAFA", fontSize: 28, fontWeight: "800", marginTop: 14 },
  subtitle: { color: "#D4D4D8", fontSize: 14, lineHeight: 21, marginTop: 8 },
  updatedPill: { flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: 5, backgroundColor: "#FAF3E8", borderWidth: 1, borderColor: "#EAD8BC", borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, marginBottom: 14 },
  updated: {
    color: "#9A743E",
    fontSize: 11,
    fontWeight: "700",
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E3DC",
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    shadowColor: "#18181B",
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardTitle: {
    color: "#18181B",
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 8,
  },
  sectionNumber: { width: 32, height: 32, borderRadius: 10, backgroundColor: "#FAF3E8", borderWidth: 1, borderColor: "#EAD8BC", alignItems: "center", justifyContent: "center", marginBottom: 10 },
  sectionNumberText: {
    color: "#9A743E",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  heading: {
    color: "#18181B",
    fontSize: 17,
    fontWeight: "800",
    marginTop: 4,
    marginBottom: 6,
  },
  body: { color: "#52525B", fontSize: 14, lineHeight: 22 },
  footer: {
    color: "#71717A",
    textAlign: "center",
    fontSize: 12,
    lineHeight: 18,
    marginTop: 12,
  },
});
