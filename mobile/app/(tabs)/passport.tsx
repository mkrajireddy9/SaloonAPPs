import { useContext } from "react";
import { Features } from "../../src/features";
import { colors as palette, displayFace, radius, shadows } from "../../src/theme";
import { StudioHeader } from "../../src/components/StudioHeader";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { API_URL, api, getAccessToken } from "../../src/api";
import { useToast } from "../../src/components/ToastProvider";

type Passport = {
  guestName?: string;
  location?: string;
  texture?: string;
  length?: string;
  preferredStylist?: string;
  notes?: string;
  styles?: Record<string, string>[];
  history?: Record<string, string>[];
};

type PassportTab = "overview" | "looks" | "history" | "edit";

const TEXTURE_OPTIONS = ["Straight", "Wavy", "Curly", "Coily", "Fine", "Thick"];
const LENGTH_OPTIONS = ["Short", "Shoulder length", "Medium", "Long"];

export default function Passport() {
  const { ai } = useContext(Features);
  const { showToast } = useToast();
  const [passport, setPassport] = useState<Passport | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [tab, setTab] = useState<PassportTab>("overview");
  const [guestName, setGuestName] = useState("");
  const [texture, setTexture] = useState("");
  const [length, setLength] = useState("");
  const [preferredStylist, setPreferredStylist] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [token, result] = await Promise.all([
        getAccessToken(),
        api<Passport>("/passport"),
      ]);
      setAccessToken(token);
      setPassport(result);
      setGuestName(result.guestName || "");
      setTexture(result.texture || "");
      setLength(result.length || "");
      setPreferredStylist(result.preferredStylist || "");
      setNotes(result.notes || "");
      setMessage("");
    } catch (error) {
      const text =
        error instanceof Error ? error.message : "Unable to load your hair passport.";
      setMessage(text);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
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
      showToast({ type: "success", message: "Hair passport updated!" });
      setTab("overview");
    } catch (error) {
      const text =
        error instanceof Error ? error.message : "Could not save your hair passport.";
      setMessage(text);
      showToast({ type: "error", message: text });
    } finally {
      setBusy(false);
    }
  };

  const stylesList = useMemo(
    () => (Array.isArray(passport?.styles) ? passport.styles : []),
    [passport?.styles],
  );
  const historyList = useMemo(
    () => (Array.isArray(passport?.history) ? passport.history : []),
    [passport?.history],
  );

  const completion = useMemo(() => {
    const fields = [guestName, texture, length, preferredStylist, notes];
    const filled = fields.filter((value) => Boolean(value && value.trim())).length;
    return Math.round((filled / fields.length) * 100);
  }, [guestName, texture, length, preferredStylist, notes]);

  const initials = (guestName || passport?.guestName || "H")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  if (loading && !passport) {
    return (
      <SafeAreaView style={s.safeArea}>
        <View style={s.center}>
          <ActivityIndicator color={palette.text} />
          <Text style={s.muted}>Loading your hair passport...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView
        style={s.screen}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={() => void load()} tintColor={palette.text} />
        }
      >
        <StudioHeader
          icon="book-outline"
          label="PERSONAL PROFILE"
          title="Hair passport"
          subtitle="Your hair identity, saved looks, and visit history — ready for every salon visit."
        />

        {/* Digital Hair Passport Card */}
        <View style={s.passportCard}>
          <View style={s.passportTop}>
            <View style={s.passportAvatar}>
              <Text style={s.passportAvatarText}>{initials || "H"}</Text>
            </View>
            <View style={s.passportIdentity}>
              <View style={s.passportBadge}>
                <Ionicons name="sparkles" size={11} color={palette.accent} />
                <Text style={s.passportBadgeText}>HALO PASSPORT</Text>
              </View>
              <Text style={s.passportName} numberOfLines={1}>
                {passport?.guestName || guestName || "Your Hair Profile"}
              </Text>
              <Text style={s.passportSub} numberOfLines={1}>
                {preferredStylist
                  ? `Stylist: ${preferredStylist}`
                  : passport?.location || "Ready for your next salon visit"}
              </Text>
            </View>
          </View>

          <View style={s.statsStrip}>
            <View style={s.statCell}>
              <Text style={s.statValue} numberOfLines={1}>{texture || "—"}</Text>
              <Text style={s.statLabel}>Texture</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.statCell}>
              <Text style={s.statValue} numberOfLines={1}>{length || "—"}</Text>
              <Text style={s.statLabel}>Length</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.statCell}>
              <Text style={s.statValue}>{stylesList.length}</Text>
              <Text style={s.statLabel}>Looks</Text>
            </View>
            <View style={s.statDivider} />
            <View style={s.statCell}>
              <Text style={s.statValue}>{historyList.length}</Text>
              <Text style={s.statLabel}>Visits</Text>
            </View>
          </View>

          {/* Completion Progress Bar */}
          <View style={s.completionWrap}>
            <View style={s.completionTop}>
              <Text style={s.completionLabel}>Profile completeness</Text>
              <Text style={s.completionPct}>{completion}%</Text>
            </View>
            <View style={s.completionTrack}>
              <View style={[s.completionFill, { width: `${Math.max(completion, 6)}%` }]} />
            </View>
          </View>

          <View style={s.passportActions}>
            {ai && <Pressable
              style={s.passportPrimaryAction}
              onPress={() => router.push("/(tabs)/ai")}
            >
              <Ionicons name="sparkles-outline" size={15} color={palette.primary} />
              <Text style={s.passportPrimaryActionText}>Try AI look</Text>
            </Pressable>}
            <Pressable
              style={s.passportSecondaryAction}
              onPress={() => router.push({ pathname: "/(tabs)/appointments", params: { booking: "1" } })}
            >
              <Ionicons name="calendar-outline" size={15} color={palette.textOnDark} />
              <Text style={s.passportSecondaryActionText}>Book visit</Text>
            </Pressable>
          </View>
        </View>

        {/* Segmented Tabs */}
        <View style={s.tabsBar}>
          {(
            [
              ["overview", "Overview"],
              ["looks", `Looks (${stylesList.length})`],
              ["history", "History"],
              ["edit", "Edit"],
            ] as [PassportTab, string][]
          ).map(([key, label]) => {
            const active = tab === key;
            return (
              <Pressable
                key={key}
                style={[s.tabBtn, active && s.tabBtnActive]}
                onPress={() => setTab(key)}
              >
                <Text style={[s.tabText, active && s.tabTextActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        {tab === "overview" ? (
          <>
            <View style={s.sectionCard}>
              <View style={s.sectionHeader}>
                <Text style={s.sectionTitle}>Hair traits</Text>
                <Pressable onPress={() => setTab("edit")} style={s.inlineAction}>
                  <Ionicons name="create-outline" size={14} color={palette.accentDark} />
                  <Text style={s.inlineActionText}>Edit</Text>
                </Pressable>
              </View>
              <View style={s.traitGrid}>
                <ProfileItem icon="water-outline" label="Texture" value={texture || "Not added"} />
                <ProfileItem icon="resize-outline" label="Length" value={length || "Not added"} />
                <ProfileItem
                  icon="person-outline"
                  label="Preferred stylist"
                  value={preferredStylist || "Any stylist"}
                />
                <ProfileItem
                  icon="heart-outline"
                  label="Saved looks"
                  value={`${stylesList.length} saved`}
                />
              </View>
            </View>

            <View style={s.notesCard}>
              <View style={s.notesHeader}>
                <View style={s.notesIcon}>
                  <Ionicons name="document-text-outline" size={18} color={palette.accentDark} />
                </View>
                <Text style={s.notesTitle}>Stylist notes</Text>
              </View>
              <Text style={s.notesBody}>
                {notes?.trim()
                  ? notes
                  : "Add hair goals, colour sensitivities, or styling preferences so your stylist is prepared before you sit down."}
              </Text>
              {!notes?.trim() ? (
                <Pressable style={s.softBtn} onPress={() => setTab("edit")}>
                  <Text style={s.softBtnText}>Add stylist notes</Text>
                </Pressable>
              ) : null}
            </View>

            {stylesList.length > 0 ? (
              <View style={s.sectionCard}>
                <View style={s.sectionHeader}>
                  <Text style={s.sectionTitle}>Recent saved looks</Text>
                  <Pressable onPress={() => setTab("looks")} style={s.inlineAction}>
                    <Text style={s.inlineActionText}>View all</Text>
                    <Ionicons name="chevron-forward" size={13} color={palette.accentDark} />
                  </Pressable>
                </View>
                {stylesList.slice(0, 2).map((style, index) => (
                  <SavedLookRow
                    key={`${style.name || "look"}-${index}`}
                    style={style}
                    accessToken={accessToken}
                  />
                ))}
              </View>
            ) : null}
          </>
        ) : null}

        {tab === "looks" ? (
          <View style={s.sectionCard}>
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>Saved hairstyle looks</Text>
              <Text style={s.count}>{stylesList.length}</Text>
            </View>
            {stylesList.length ? (
              stylesList.map((style, index) => (
                <SavedLookRow
                  key={`${style.name || "look"}-${index}`}
                  style={style}
                  accessToken={accessToken}
                />
              ))
            ) : (
              <View style={s.emptyState}>
                <View style={s.emptyIcon}>
                  <Ionicons name="sparkles-outline" size={24} color={palette.accentDark} />
                </View>
                <Text style={s.emptyTitle}>No saved looks yet</Text>
                <Text style={s.emptyCopy}>
                  {ai ? "Discover and save hairstyles with the Style Assistant." : "Your saved styles will appear here."}
                </Text>
                {ai && <Pressable style={s.emptyBtn} onPress={() => router.push("/(tabs)/ai")}>
                  <Text style={s.emptyBtnText}>Open Style Assistant</Text>
                </Pressable>}
              </View>
            )}
          </View>
        ) : null}

        {tab === "history" ? (
          <View style={s.sectionCard}>
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>Visit timeline</Text>
              <Text style={s.count}>{historyList.length}</Text>
            </View>
            {historyList.length ? (
              historyList.map((visit, index) => (
                <View style={s.timelineRow} key={`${visit.id || "visit"}-${index}`}>
                  <View style={s.timelineRail}>
                    <View style={s.timelineDot} />
                    {index < historyList.length - 1 ? <View style={s.timelineLine} /> : null}
                  </View>
                  <View style={s.timelineCopy}>
                    <Text style={s.visitService}>{visit.service || "Salon appointment"}</Text>
                    <Text style={s.visitMeta}>
                      {visit.date || "Recent visit"}
                      {visit.stylist ? ` · ${visit.stylist}` : ""}
                    </Text>
                  </View>
                </View>
              ))
            ) : (
              <View style={s.emptyState}>
                <View style={s.emptyIcon}>
                  <Ionicons name="calendar-outline" size={24} color={palette.accentDark} />
                </View>
                <Text style={s.emptyTitle}>Your visit story starts here</Text>
                <Text style={s.emptyCopy}>
                  Completed salon appointments will automatically appear in your timeline.
                </Text>
                <Pressable
                  style={s.emptyBtn}
                  onPress={() => router.push({ pathname: "/(tabs)/directory" })}
                >
                  <Text style={s.emptyBtnText}>Find a salon</Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : null}

        {tab === "edit" ? (
          <View style={s.sectionCard}>
            <Text style={s.sectionTitle}>Edit hair profile</Text>
            <Text style={s.editHint}>
              Keep your profile up to date so stylists know what suits your hair best.
            </Text>

            <Text style={s.label}>Guest name</Text>
            <TextInput
              value={guestName}
              onChangeText={setGuestName}
              placeholder="Enter your name"
              placeholderTextColor={palette.textSubtle}
              style={s.input}
            />

            <Text style={s.label}>Hair texture</Text>
            <View style={s.chipWrap}>
              {TEXTURE_OPTIONS.map((option) => (
                <Pressable
                  key={option}
                  style={[s.chip, texture === option && s.chipActive]}
                  onPress={() => setTexture(option)}
                >
                  <Text style={[s.chipText, texture === option && s.chipTextActive]}>
                    {option}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={texture}
              onChangeText={setTexture}
              placeholder="Or type your hair texture"
              placeholderTextColor={palette.textSubtle}
              style={[s.input, { marginTop: 8 }]}
            />

            <Text style={s.label}>Hair length</Text>
            <View style={s.chipWrap}>
              {LENGTH_OPTIONS.map((option) => (
                <Pressable
                  key={option}
                  style={[s.chip, length === option && s.chipActive]}
                  onPress={() => setLength(option)}
                >
                  <Text style={[s.chipText, length === option && s.chipTextActive]}>
                    {option}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={length}
              onChangeText={setLength}
              placeholder="Or type your hair length"
              placeholderTextColor={palette.textSubtle}
              style={[s.input, { marginTop: 8 }]}
            />

            <Text style={s.label}>Preferred stylist</Text>
            <TextInput
              value={preferredStylist}
              onChangeText={setPreferredStylist}
              placeholder="Enter your preferred stylist"
              placeholderTextColor={palette.textSubtle}
              style={s.input}
            />

            <Text style={s.label}>Stylist notes</Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Goals, sensitivities, favourite products, or styling tips..."
              placeholderTextColor={palette.textSubtle}
              multiline
              style={[s.input, s.multiline]}
            />

            <Pressable disabled={busy} style={s.primary} onPress={() => void save()}>
              {busy ? (
                <ActivityIndicator color={palette.textOnDark} />
              ) : (
                <>
                  <Ionicons name="checkmark-circle-outline" size={18} color={palette.accent} />
                  <Text style={s.primaryText}>Save hair passport</Text>
                </>
              )}
            </Pressable>
          </View>
        ) : null}

        {message ? (
          <Text style={message.includes("saved") ? s.success : s.error}>{message}</Text>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function ProfileItem({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={s.traitItem}>
      <View style={s.traitIcon}>
        <Ionicons name={icon} size={15} color={palette.accentDark} />
      </View>
      <Text style={s.traitLabel}>{label}</Text>
      <Text style={s.traitValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function SavedLookRow({
  style,
  accessToken,
}: {
  style: Record<string, string>;
  accessToken: string | null;
}) {
  const rawImage = style.image;
  const imageUri =
    rawImage && (/^https?:\/\//i.test(rawImage) || rawImage.startsWith("/media/"))
      ? rawImage.startsWith("/")
        ? `${API_URL}${rawImage}`
        : rawImage
      : null;

  return (
    <View style={s.lookRow}>
      {imageUri ? (
        <Image
          source={{
            uri: imageUri,
            ...(imageUri.startsWith(API_URL) && accessToken
              ? { headers: { Authorization: `Bearer ${accessToken}` } }
              : {}),
          }}
          style={s.lookThumb}
        />
      ) : (
        <View style={s.lookIcon}>
          <Ionicons name="sparkles" size={18} color={palette.accent} />
        </View>
      )}
      <View style={s.lookCopy}>
        <Text style={s.lookName} numberOfLines={1}>
          {style.name || "Saved hairstyle"}
        </Text>
        <Text style={s.lookMeta} numberOfLines={1}>
          {style.meta || "Saved from Halo Style Studio"}
        </Text>
      </View>
      <Pressable
        style={s.lookBookBtn}
        onPress={() =>
          router.push({
            pathname: "/(tabs)/directory",
            params: { hairstyle: style.name || "" },
          })
        }
      >
        <Text style={s.lookBookText}>Book</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  screen: { flex: 1, backgroundColor: palette.background },
  content: { padding: 16, paddingBottom: 44 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.background,
  },
  // Digital Passport Card
  passportCard: {
    backgroundColor: palette.primary,
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
    ...shadows.elevated,
  },
  passportTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  passportAvatar: {
    width: 56,
    height: 56,
    borderRadius: 19,
    backgroundColor: "rgba(255,180,204,0.18)",
    borderWidth: 1,
    borderColor: "rgba(255,180,204,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  passportAvatarText: { color: palette.accent, fontSize: 21, fontWeight: "800" },
  passportIdentity: { flex: 1, minWidth: 0 },
  passportBadge: { flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 4 },
  passportBadgeText: {
    color: palette.accent,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  passportName: { color: palette.textOnDark, fontSize: 22, ...displayFace },
  passportSub: { color: palette.textMutedOnDark, fontSize: 12, marginTop: 2 },
  statsStrip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 6,
    marginTop: 18,
  },
  statCell: { flex: 1, alignItems: "center", paddingHorizontal: 4 },
  statValue: { color: palette.textOnDark, fontSize: 13, fontWeight: "800" },
  statLabel: { color: palette.textMutedOnDark, fontSize: 10, marginTop: 3 },
  statDivider: { width: 1, height: 26, backgroundColor: "rgba(255,255,255,0.14)" },
  completionWrap: { marginTop: 16 },
  completionTop: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  completionLabel: { color: palette.textMutedOnDark, fontSize: 11, fontWeight: "600" },
  completionPct: { color: palette.accent, fontSize: 11, fontWeight: "800" },
  completionTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(255,255,255,0.14)",
    overflow: "hidden",
  },
  completionFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.accent,
  },
  passportActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  passportPrimaryAction: {
    flex: 1,
    minHeight: 42,
    borderRadius: radius.pill,
    backgroundColor: palette.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  passportPrimaryActionText: { color: palette.primary, fontSize: 12, fontWeight: "800" },
  passportSecondaryAction: {
    flex: 1,
    minHeight: 42,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.12)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.2)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  passportSecondaryActionText: { color: palette.textOnDark, fontSize: 12, fontWeight: "700" },
  // Segmented tabs
  tabsBar: {
    flexDirection: "row",
    backgroundColor: palette.secondary,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 4,
    marginBottom: 14,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 9,
    borderRadius: 12,
  },
  tabBtnActive: { backgroundColor: palette.primary },
  tabText: { color: palette.textSecondary, fontSize: 11, fontWeight: "700" },
  tabTextActive: { color: palette.textOnDark },
  // Cards
  sectionCard: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    ...shadows.card,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: { color: palette.text, fontSize: 18, ...displayFace },
  inlineAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: palette.accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  inlineActionText: { color: palette.accentDark, fontSize: 11, fontWeight: "700" },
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
  traitGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  traitItem: {
    width: "48%",
    backgroundColor: palette.background,
    borderWidth: 1,
    borderColor: palette.borderLight,
    borderRadius: 16,
    padding: 13,
  },
  traitIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: palette.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  traitLabel: {
    color: palette.textMuted,
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  traitValue: { color: palette.text, fontWeight: "800", marginTop: 3, fontSize: 14 },
  notesCard: {
    backgroundColor: palette.accentSoft,
    borderWidth: 1,
    borderColor: palette.accentBorder,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
  },
  notesHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 },
  notesIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: palette.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  notesTitle: { color: palette.text, fontSize: 16, fontWeight: "800" },
  notesBody: { color: palette.textSecondary, fontSize: 13, lineHeight: 20 },
  softBtn: {
    alignSelf: "flex-start",
    backgroundColor: palette.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 12,
  },
  softBtnText: { color: palette.textOnDark, fontSize: 12, fontWeight: "700" },
  // Saved Looks
  lookRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: palette.borderLight,
    gap: 12,
  },
  lookThumb: { width: 50, height: 50, borderRadius: 14, backgroundColor: palette.secondary },
  lookIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: palette.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  lookCopy: { flex: 1, minWidth: 0 },
  lookName: { color: palette.text, fontSize: 14, fontWeight: "800" },
  lookMeta: { color: palette.textMuted, fontSize: 12, marginTop: 2 },
  lookBookBtn: {
    backgroundColor: palette.secondary,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  lookBookText: { color: palette.text, fontSize: 11, fontWeight: "800" },
  // Timeline
  timelineRow: { flexDirection: "row", minHeight: 58 },
  timelineRail: { width: 22, alignItems: "center" },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: palette.accentDark,
    marginTop: 5,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: palette.border,
    marginVertical: 4,
  },
  timelineCopy: { flex: 1, paddingBottom: 14, paddingLeft: 6 },
  visitService: { color: palette.text, fontSize: 14, fontWeight: "800" },
  visitMeta: { color: palette.textMuted, fontSize: 12, marginTop: 3 },
  // Empty state
  emptyState: { alignItems: "center", paddingVertical: 20, paddingHorizontal: 12 },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: palette.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: { color: palette.text, fontSize: 16, fontWeight: "800", textAlign: "center" },
  emptyCopy: {
    color: palette.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 6,
  },
  emptyBtn: {
    marginTop: 14,
    backgroundColor: palette.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  emptyBtnText: { color: palette.textOnDark, fontSize: 12, fontWeight: "700" },
  // Edit form
  editHint: { color: palette.textMuted, fontSize: 12, lineHeight: 18, marginTop: 4, marginBottom: 6 },
  label: {
    color: palette.text,
    fontWeight: "700",
    fontSize: 12,
    marginTop: 16,
    marginBottom: 7,
  },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.background,
  },
  chipActive: { backgroundColor: palette.primary, borderColor: palette.primary },
  chipText: { color: palette.textSecondary, fontSize: 12, fontWeight: "700" },
  chipTextActive: { color: palette.textOnDark },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 13,
    backgroundColor: palette.background,
    paddingHorizontal: 14,
    color: palette.text,
    fontSize: 14,
  },
  multiline: { height: 100, paddingTop: 13, textAlignVertical: "top" },
  primary: {
    backgroundColor: palette.primary,
    minHeight: 52,
    borderRadius: 15,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },
  primaryText: { color: palette.textOnDark, fontWeight: "700", fontSize: 14 },
  muted: { color: palette.textMuted, marginTop: 6 },
  success: { color: palette.success, textAlign: "center", marginTop: 12, fontWeight: "700" },
  error: { color: palette.danger, textAlign: "center", marginTop: 12 },
});
