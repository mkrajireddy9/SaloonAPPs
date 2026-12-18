import { colors as palette, displayFace } from "../../src/theme";
import { StudioHeader } from "../../src/components/StudioHeader";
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
import { SafeAreaView } from "react-native-safe-area-context";

type Passport = {
  guestName?: string;
  texture?: string;
  length?: string;
  preferredStylist?: string;
  notes?: string;
  styles?: Record<string, string>[];
  history?: Record<string, string>[];
};

export default function Passport() {
  const [passport, setPassport] = useState<Passport | null>(null);
  const [guestName, setGuestName] = useState("");
  const [texture, setTexture] = useState("");
  const [length, setLength] = useState("");
  const [preferredStylist, setPreferredStylist] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    api<Passport>("/passport")
      .then((result) => {
        setPassport(result);
        setGuestName(result.guestName || "");
        setTexture(result.texture || "");
        setLength(result.length || "");
        setPreferredStylist(result.preferredStylist || "");
        setNotes(result.notes || "");
      })
      .catch((error) =>
        setMessage(
          error instanceof Error
            ? error.message
            : "Unable to load your hair passport.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);
  const save = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await api<Passport>("/passport", {
        method: "PUT",
        body: JSON.stringify({
          guestName,
          texture,
          length,
          preferredStylist,
          notes,
        }),
      });
      setPassport(result);
      setMessage("Hair passport saved.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not save your hair passport.",
      );
    } finally {
      setBusy(false);
    }
  };
  if (loading)
    return (
      <SafeAreaView style={s.safeArea}>
        <View style={s.center}>
          <ActivityIndicator color={palette.text} />
          <Text style={s.muted}>Loading your hair passport...</Text>
        </View>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <StudioHeader
          icon="book-outline"
          label="PERSONAL PROFILE"
          title="Hair passport"
          subtitle="Keep your hair history and preferences ready for your stylist."
        />
        <View style={s.card}>
          <Text style={s.cardTitle}>
            {passport?.guestName || guestName || "Your personal hair profile"}
          </Text>
          <Text style={s.cardCopy}>
            Your stylist can use these details to prepare for your next visit.
          </Text>
        </View>
        <View style={s.sectionCard}>
          <Text style={s.sectionTitle}>Your hair profile</Text>
          <View style={s.profileGrid}>
            <ProfileItem label="Texture" value={texture || "Not added"} />
            <ProfileItem label="Length" value={length || "Not added"} />
            <ProfileItem
              label="Preferred stylist"
              value={preferredStylist || "Not added"}
            />
            <ProfileItem
              label="Saved looks"
              value={String(passport?.styles?.length || 0)}
            />
          </View>
        </View>
        <View style={s.rebookCard}>
          <Text style={s.rebookEyebrow}>NEXT GOOD HAIR DAY</Text>
          <Text style={s.rebookTitle}>Ready to plan your next visit?</Text>
          <Text style={s.rebookCopy}>
            Your passport keeps your preferences ready for a smoother salon
            conversation.
          </Text>
        </View>
        <View style={s.sectionCard}>
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Saved looks</Text>
            <Text style={s.count}>{passport?.styles?.length || 0}</Text>
          </View>
          {passport?.styles?.length ? (
            passport.styles.map((style, index) => (
              <View style={s.lookRow} key={`${style.name || "look"}-${index}`}>
                <View style={s.lookIcon}>
                  <Text style={s.lookIconText}>✦</Text>
                </View>
                <View style={s.lookCopy}>
                  <Text style={s.lookName}>{style.name || "Saved hairstyle"}</Text>
                  <Text style={s.muted}>{style.meta || "Saved hairstyle look"}</Text>
                </View>
              </View>
            ))
          ) : (
            <Text style={s.muted}>
              Your saved looks will appear here after you choose a favorite.
            </Text>
          )}
        </View>
        <View style={s.sectionCard}>
          <View style={s.sectionHeader}>
            <Text style={s.sectionTitle}>Visit history</Text>
            <Text style={s.count}>{passport?.history?.length || 0}</Text>
          </View>
          {passport?.history?.length ? (
            passport.history.slice(0, 4).map((visit, index) => (
              <View style={s.visitRow} key={`${visit.id || "visit"}-${index}`}>
                <Text style={s.visitDate}>{visit.date || "Recent visit"}</Text>
                <Text style={s.visitService}>
                  {visit.service || "Salon appointment"}
                  {visit.stylist ? ` · ${visit.stylist}` : ""}
                </Text>
              </View>
            ))
          ) : (
            <Text style={s.muted}>
              Completed appointments will become part of your hair story here.
            </Text>
          )}
        </View>
        <Text style={s.label}>Guest name</Text>
        <TextInput
          value={guestName}
          onChangeText={setGuestName}
          placeholder="Enter your name"
          style={s.input}
        />
        <Text style={s.label}>Hair texture</Text>
        <TextInput
          value={texture}
          onChangeText={setTexture}
          placeholder="Describe your hair texture"
          style={s.input}
        />
        <Text style={s.label}>Hair length</Text>
        <TextInput
          value={length}
          onChangeText={setLength}
          placeholder="Describe your hair length"
          style={s.input}
        />
        <Text style={s.label}>Preferred stylist</Text>
        <TextInput
          value={preferredStylist}
          onChangeText={setPreferredStylist}
          placeholder="Enter your preferred stylist"
          style={s.input}
        />
        <Text style={s.label}>Stylist notes</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Add notes for your stylist"
          multiline
          style={[s.input, s.multiline]}
        />
        <Pressable
          disabled={busy}
          style={s.primary}
          onPress={() => void save()}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={s.primaryText}>Save hair passport</Text>
          )}
        </Pressable>
        {message ? (
          <Text style={message.includes("saved") ? s.success : s.error}>
            {message}
          </Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function ProfileItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.profileItem}>
      <Text style={s.profileLabel}>{label}</Text>
      <Text style={s.profileValue}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  screen: { flex: 1, backgroundColor: palette.background },
  content: { padding: 18, paddingBottom: 44 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.background,
  },
  card: {
    backgroundColor: palette.text,
    borderRadius: 22,
    padding: 20,
    marginBottom: 16,
  },
  cardTitle: { color: palette.textOnDark, fontSize: 20, fontWeight: "800" },
  cardCopy: { color: palette.textMutedOnDark, fontSize: 13, lineHeight: 20, marginTop: 6 },
  sectionCard: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: { color: palette.text, fontSize: 17, ...displayFace },
  count: {
    color: palette.text,
    backgroundColor: palette.accentSoft,
    borderWidth: 1,
    borderColor: palette.accentBorder,
    borderRadius: 99,
    minWidth: 28,
    paddingHorizontal: 9,
    paddingVertical: 4,
    textAlign: "center",
    fontWeight: "800",
    fontSize: 12,
  },
  profileGrid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 6 },
  profileItem: { width: "46%", backgroundColor: palette.background, borderRadius: 13, padding: 12 },
  profileLabel: { color: palette.accentDark, fontSize: 10, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
  profileValue: { color: palette.text, fontWeight: "700", marginTop: 4, fontSize: 13 },
  rebookCard: {
    backgroundColor: palette.accentSoft,
    borderWidth: 1,
    borderColor: palette.accentBorder,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
  },
  rebookEyebrow: {
    color: palette.accentDark,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  rebookTitle: { color: palette.text, fontSize: 18, fontWeight: "800", marginTop: 6 },
  rebookCopy: { color: palette.textSecondary, lineHeight: 19, marginTop: 5, fontSize: 13 },
  lookRow: { flexDirection: "row", alignItems: "center", marginTop: 12 },
  lookIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: palette.text,
    alignItems: "center",
    justifyContent: "center",
  },
  lookIconText: { color: palette.accent, fontSize: 18 },
  lookCopy: { flex: 1, marginLeft: 12 },
  lookName: { color: palette.text, fontWeight: "700" },
  visitRow: {
    borderTopWidth: 1,
    borderTopColor: palette.borderLight,
    paddingVertical: 11,
  },
  visitDate: { color: palette.text, fontWeight: "700" },
  visitService: { color: palette.textMuted, marginTop: 3, fontSize: 12 },
  label: {
    color: palette.text,
    fontWeight: "700",
    fontSize: 12,
    marginTop: 14,
    marginBottom: 6,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 14,
    color: palette.text,
  },
  multiline: { height: 96, paddingTop: 13, textAlignVertical: "top" },
  primary: {
    backgroundColor: palette.text,
    minHeight: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },
  primaryText: { color: palette.textOnDark, fontWeight: "700", fontSize: 14 },
  muted: { color: palette.textMuted, marginTop: 6 },
  success: { color: "#1F6E50", textAlign: "center", marginTop: 12, fontWeight: "700" },
  error: { color: "#B53D32", textAlign: "center", marginTop: 12 },
});
