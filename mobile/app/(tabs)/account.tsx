import {PhotoSlots} from "../../src/components/PhotoSlots";
import { publicPost } from "../../src/publicPost";
import { useSignOut } from "../../src/useSignOut";
import { colors as palette, displayFace } from "../../src/theme";
import { router } from "expo-router";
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
import { AccountDrawer } from "../../src/components/AccountDrawer";
import { SafeAreaView } from "react-native-safe-area-context";

type Profile = {
  name?: string;
  email?: string;
  phone?: string;
  location?: string;
  texture?: string;
  length?: string;
  preferredStylist?: string;
};
type HistoryItem = {
  id: string;
  service: string;
  date: string;
  time: string;
  stylist?: string;
  status: string;
  price?: number;
};
export default function Account() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [deleting, setDeleting] = useState(false);
  const mobileLogin = profile?.email?.endsWith("@users.halo.local");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const load = async () => {
    try {
      const [nextProfile, nextHistory] = await Promise.all([
        api<Profile>("/customers/me"),
        api<{ items: HistoryItem[] }>(
          "/customers/me/history?page=1&pageSize=20",
        ),
      ]);
      setProfile(nextProfile);
      setHistory(nextHistory.items || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load account.");
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const update = (key: keyof Profile, value: string) =>
    setProfile((current) => ({ ...(current || {}), [key]: value }));
  const save = async () => {
    if (!profile) return;
    setBusy(true);
    setMessage("");
    try {
      const saved = await api<Profile>("/customers/me", {
        method: "PATCH",
        body: JSON.stringify(profile),
      });
      setProfile(saved);
      setEditing(false);
      setMessage("Profile saved.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to save profile.");
    } finally {
      setBusy(false);
    }
  };
  const { logout } = useSignOut();
  const deleteAccount = async () => {
    setBusy(true);
    setError("");
    try {
      if (mobileLogin) {
        const result = await publicPost("/account/phone/delete", { phone: profile?.phone, code, confirmation });
        if (!result.deleted) throw new Error(result.message);
      } else await api("/account/me", { method: "DELETE", body: JSON.stringify({ email: deleteEmail, confirmation }) });
      await logout();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to delete your account.");
    } finally { setBusy(false); }
  };
  if (!profile && !error)
    return (
      <View style={s.center}>
        <ActivityIndicator color={palette.text} />
      </View>
    );
  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <View style={s.accountHeader}>
          <View style={s.headerStart}>
            <Pressable onPress={() => router.back()} style={s.backButton}>
              <Text style={s.backText}>‹</Text>
            </Pressable>
            <View>
              <Text style={s.eyebrow}>YOUR PROFILE</Text>
              <Text style={s.title}>{profile?.name || "Your account"}</Text>
            </View>
          </View>
          <AccountDrawer profile={profile} />
        </View>
        {error ? <Text style={s.error}>{error}</Text> : null}
        <PhotoSlots/>
        <View style={s.card}>
          {(
            [
              "name",
              "email",
              "phone",
              "location",
              "texture",
              "length",
              "preferredStylist",
            ] as (keyof Profile)[]
          ).filter(key => !mobileLogin || key !== "email").map((key) => (
            <View key={key}>
              <Text style={s.label}>
                {key === "preferredStylist"
                  ? "Preferred stylist"
                  : key[0].toUpperCase() + key.slice(1)}
              </Text>
              {editing && key !== "email" && !(mobileLogin && key === "phone") ? (
                <TextInput
                  value={profile?.[key] || ""}
                  onChangeText={(value) => update(key, value)}
                  style={s.input}
                />
              ) : (
                <Text style={s.value}>{profile?.[key] || "Not added"}</Text>
              )}
            </View>
          ))}
        </View>
        <Pressable
          disabled={busy}
          style={s.primary}
          onPress={() => (editing ? void save() : setEditing(true))}
        >
          <Text style={s.primaryText}>
            {editing ? (busy ? "Saving..." : "Save profile") : "Edit profile"}
          </Text>
        </Pressable>
        {message ? (
          <Text style={message === "Profile saved." ? s.success : s.error}>
            {message}
          </Text>
        ) : null}
        <View style={s.card}>
          <Text style={s.cardTitle}>Delete account</Text>
          <Text style={s.muted}>Permanently remove your profile, reviews, AI history and photos. Upcoming appointments and memberships will be cancelled. Anonymized booking and payment records remain. Deletion does not issue refunds; contact the salon about any money owed.</Text>
          {!deleting ? <Pressable style={s.logout} onPress={() => setDeleting(true)}><Text style={s.logoutText}>Delete my account</Text></Pressable> : <>
            {mobileLogin ? <>
              <Text style={s.label}>Confirm with a text to {profile?.phone}</Text>
              <Pressable disabled={busy} style={s.primary} onPress={async () => {
                setBusy(true); setError(""); setCode("");
                try {
                  await publicPost("/auth/user/request-otp", {phone: profile?.phone});
                  setSent(true);
                } catch (e) { setError(e instanceof Error ? e.message : "Could not send a code."); }
                finally { setBusy(false); }
              }}><Text style={s.primaryText}>{sent ? "Resend code" : "Send code"}</Text></Pressable>
              {sent && <TextInput accessibilityLabel="SMS code" placeholder="SMS code" keyboardType="number-pad" textContentType="oneTimeCode" value={code} onChangeText={setCode} style={s.input} maxLength={10} />}
            </> : <>
            <Text style={s.label}>Confirm your account email</Text>
            <TextInput accessibilityLabel="Account email for deletion" autoCapitalize="none" keyboardType="email-address" value={deleteEmail} onChangeText={setDeleteEmail} style={s.input} /></>}
            <Text style={s.label}>Type DELETE to confirm</Text>
            <TextInput accessibilityLabel="Type DELETE to confirm" autoCapitalize="characters" value={confirmation} onChangeText={setConfirmation} style={s.input} />
            <Pressable disabled={busy || confirmation !== "DELETE" || (mobileLogin ? !sent || !/^\d{4,10}$/.test(code) : deleteEmail.trim().toLowerCase() !== profile?.email?.toLowerCase())} style={s.logout} onPress={() => void deleteAccount()}><Text style={s.logoutText}>{busy ? "Deleting…" : "Permanently delete account"}</Text></Pressable>
            <Pressable disabled={busy} onPress={() => { setDeleting(false); setConfirmation(""); setCode(""); setSent(false); setDeleteEmail(""); }}><Text style={s.muted}>Keep my account</Text></Pressable>
          </>}
        </View>
        <Text style={s.sectionTitle}>Appointment history</Text>
        {history.map((item) => (
          <View style={s.history} key={item.id}>
            <Text style={s.cardTitle}>{item.service}</Text>
            <Text style={s.muted}>
              {item.date} · {item.time} ·{" "}
              {item.stylist || "Stylist to be confirmed"}
            </Text>
            <Text style={s.status}>
              {item.status}
              {item.price ? ` · ₹${item.price}` : ""}
            </Text>
          </View>
        ))}
        {!history.length ? (
          <Text style={s.muted}>No appointment history yet.</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  screen: { flex: 1, backgroundColor: palette.background },
  content: { padding: 18, paddingBottom: 40 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.background,
  },
  accountHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerStart: { flexDirection: "row", alignItems: "center", flex: 1 },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  backText: { color: palette.text, fontSize: 26, lineHeight: 28 },
  eyebrow: {
    color: palette.accentDark,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.35,
  },
  title: { color: palette.text, fontSize: 26, ...displayFace, marginTop: 4 },
  card: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    marginTop: 20,
  },
  label: { color: palette.textMuted, fontSize: 12, fontWeight: "700", marginTop: 12,  letterSpacing: 0.5 },
  value: { color: palette.text, fontSize: 15, fontWeight: "600", marginTop: 4 },
  input: {
    backgroundColor: palette.background,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 4,
    color: palette.text,
  },
  primary: {
    backgroundColor: palette.text,
    borderRadius: 14,
    minHeight: 50,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 16,
  },
  primaryText: { color: palette.textOnDark, fontWeight: "700", fontSize: 14 },
  sectionTitle: {
    color: palette.text,
    fontSize: 20,
    ...displayFace,
    marginTop: 28,
    marginBottom: 4,
  },
  history: {
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginTop: 10,
  },
  cardTitle: { color: palette.text, fontSize: 16, fontWeight: "700" },
  muted: { color: palette.textMuted, marginTop: 5, fontSize: 12 },
  status: { color: palette.success, fontWeight: "700", marginTop: 7, fontSize: 12 },
  success: { color: palette.success, textAlign: "center", marginTop: 10, fontWeight: "700" },
  error: { color: palette.danger, marginTop: 12 },
  logout: {
    borderColor: palette.danger,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    alignItems: "center",
    marginTop: 28,
  },
  logoutText: { color: palette.danger, fontWeight: "700" },
});
