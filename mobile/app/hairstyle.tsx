import { colors as palette, displayFace, radius, shadows } from "../src/theme";
import { StudioHeader } from "../src/components/StudioHeader";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { API_URL, api, getAccessToken } from "../src/api";
import { useToast } from "../src/components/ToastProvider";

type Recommendation = {
  id: string;
  styleId: string;
  name: string;
  description: string;
  reason: string;
  maintenance: string;
  serviceCategory: string;
  matchReasons: string[];
  source?: "ai" | "catalog";
};
type Session = {
  id: string;
  photoAssetId: string;
  status: string;
  profile?: Record<string, string> | null;
  recommendations: Recommendation[];
  jobs?: Job[];
};
type Job = {
  id: string;
  status: string;
  outputAssetId?: string | null;
  errorMessage?: string | null;
};

type CatalogStyle = {
  id: string;
  name: string;
  length: string;
  maintenance: string;
  worksWith: string[];
  goodFor: string[];
  goals: string[];
  description: string;
  serviceCategory: string;
};

const CURATED_STYLES: CatalogStyle[] = [
  {
    id: "face-framing-layers",
    name: "Long Face-Framing Layers",
    length: "long",
    maintenance: "medium",
    worksWith: ["straight", "wavy", "curly"],
    goodFor: ["oval", "round", "heart"],
    goals: ["face framing", "keep length", "more modern look"],
    description: "Soft cascading layers around the cheekbones and jaw that add movement while preserving length.",
    serviceCategory: "Haircut",
  },
  {
    id: "butterfly-layers",
    name: "Butterfly Layers",
    length: "long",
    maintenance: "medium",
    worksWith: ["straight", "wavy"],
    goodFor: ["oval", "round", "square"],
    goals: ["add volume", "face framing", "more modern look"],
    description: "Airy, feathered crown layers blended into long lengths for salon-blowout volume and bounce.",
    serviceCategory: "Haircut",
  },
  {
    id: "curtain-layers",
    name: "Curtain Layers",
    length: "medium",
    maintenance: "low",
    worksWith: ["straight", "wavy"],
    goodFor: ["oval", "heart", "long"],
    goals: ["face framing", "easier styling"],
    description: "Parted fringe that sweeps effortlessly into face-skimming layers with minimal daily heat styling.",
    serviceCategory: "Haircut",
  },
  {
    id: "soft-shag",
    name: "Soft Shag",
    length: "medium",
    maintenance: "medium",
    worksWith: ["wavy", "curly", "straight"],
    goodFor: ["oval", "round", "heart"],
    goals: ["reduce bulk", "more modern look", "add volume"],
    description: "Lived-in textured layers that lighten heavy ends and bring out natural wave and volume.",
    serviceCategory: "Haircut",
  },
  {
    id: "textured-lob",
    name: "Textured Lob",
    length: "medium",
    maintenance: "low",
    worksWith: ["straight", "wavy"],
    goodFor: ["oval", "round", "square"],
    goals: ["easier styling", "reduce bulk", "more modern look"],
    description: "A chic collarbone-grazing long bob with subtle point-cut ends that look polished straight or wavy.",
    serviceCategory: "Haircut",
  },
  {
    id: "collarbone-layers",
    name: "Collarbone Layers",
    length: "medium",
    maintenance: "low",
    worksWith: ["straight", "wavy", "curly"],
    goodFor: ["oval", "heart", "long"],
    goals: ["keep length", "face framing", "easier styling"],
    description: "Balanced shoulder-skimming layers designed for effortless wash-and-go styling every day.",
    serviceCategory: "Haircut",
  },
  {
    id: "blunt-bob",
    name: "Blunt Bob",
    length: "short",
    maintenance: "medium",
    worksWith: ["straight", "wavy"],
    goodFor: ["oval", "heart", "long"],
    goals: ["more modern look", "reduce bulk"],
    description: "A crisp, architectural bob with clean ends that creates instant thickness and editorial polish.",
    serviceCategory: "Haircut",
  },
  {
    id: "curly-bob",
    name: "Curly Bob",
    length: "short",
    maintenance: "medium",
    worksWith: ["curly", "wavy"],
    goodFor: ["oval", "heart", "square"],
    goals: ["add volume", "more modern look"],
    description: "Rounded, sculpted curl layers that frame the face softly and prevent triangle volume.",
    serviceCategory: "Haircut",
  },
  {
    id: "long-side-fringe",
    name: "Long Side-Swept Fringe",
    length: "long",
    maintenance: "low",
    worksWith: ["straight", "wavy"],
    goodFor: ["round", "square", "heart"],
    goals: ["face framing", "keep length"],
    description: "A flattering diagonal sweep that softens jawlines and grows out seamlessly with long hair.",
    serviceCategory: "Haircut",
  },
  {
    id: "textured-pixie",
    name: "Textured Pixie",
    length: "short",
    maintenance: "high",
    worksWith: ["straight", "wavy", "curly"],
    goodFor: ["oval", "heart"],
    goals: ["more modern look", "easier styling"],
    description: "A bold, sculptural short crop with soft piecey top layers for maximum expression.",
    serviceCategory: "Haircut",
  },
];

const GOALS = ["face framing", "add volume", "easier styling", "keep length", "more modern look", "reduce bulk"] as const;
const LENGTHS = ["short", "medium", "long"] as const;
const MAINTENANCE_OPTIONS = ["low", "medium", "high"] as const;

function buildCatalogRecommendations(
  goal: string,
  preferredLength: string,
  maintenance: string,
): Recommendation[] {
  const scored = CURATED_STYLES.map((style) => {
    let score = 0;
    const matchReasons: string[] = [];
    if (goal && style.goals.includes(goal)) {
      score += 3;
      matchReasons.push(`Matches goal: ${goal}`);
    }
    if (preferredLength && style.length === preferredLength) {
      score += 2;
      matchReasons.push(`${capitalize(style.length)} length`);
    }
    if (maintenance && style.maintenance === maintenance) {
      score += 2;
      matchReasons.push(`${capitalize(style.maintenance)} upkeep`);
    }
    if (!matchReasons.length) {
      matchReasons.push(`Works with ${style.worksWith.slice(0, 2).join(" & ")} hair`);
    }
    return { style, score, matchReasons };
  }).sort((a, b) => b.score - a.score);

  return scored.slice(0, 5).map(({ style, matchReasons }) => ({
    id: `catalog-${style.id}`,
    styleId: style.id,
    name: style.name,
    description: style.description,
    reason: `Ideal for ${style.goodFor.join(", ")} face shapes and ${style.worksWith.join(", ")} hair textures.`,
    maintenance: style.maintenance,
    serviceCategory: style.serviceCategory,
    matchReasons,
    source: "catalog",
  }));
}

function capitalize(value?: string) {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatStageStep(stage: string) {
  if (/upload/i.test(stage)) return "Step 1 of 2 · Preparing photo";
  if (/analyz/i.test(stage)) return "Step 2 of 2 · Matching best hairstyles";
  if (/preview|prepar|generat/i.test(stage)) return "Creating your try-on preview";
  return stage;
}

export default function HairstyleScreen({ showBack = true }: { showBack?: boolean }) {
  const { showToast } = useToast();
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();
  const [asset, setAsset] = useState<{ uri: string; base64?: string | null; mimeType?: string; fileName?: string } | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [selected, setSelected] = useState<Recommendation | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [consent, setConsent] = useState(false);
  const [goal, setGoal] = useState<string>("face framing");
  const [preferredLength, setPreferredLength] = useState<string>("medium");
  const [maintenance, setMaintenance] = useState<string>("low");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errorKind, setErrorKind] = useState<"error" | "info">("error");
  const [stage, setStage] = useState("Ready when you are");
  const [catalogFallback, setCatalogFallback] = useState<Recommendation[]>([]);
  const [resultSource, setResultSource] = useState<{
    uri: string;
    headers?: Record<string, string>;
  } | null>(null);
  const [compareMode, setCompareMode] = useState<"after" | "before">("after");
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    void getAccessToken().then(setAccessToken);
    return () => {
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    setBusy(true);
    setMessage("");
    api<Session>(`/ai/hairstyle/sessions/${sessionId}`)
      .then((loaded) => {
        setSession(loaded);
        setCatalogFallback([]);
        setStage(
          loaded.status === "recommendations-ready"
            ? "Choose a hairstyle"
            : loaded.status,
        );
        const latestJob = loaded.jobs?.[0] || null;
        setJob(latestJob);
        if (latestJob?.status === "completed" && latestJob.outputAssetId) {
          void getAccessToken().then((token) => {
            setResultSource({
              uri: `${API_URL}/media/${latestJob.outputAssetId}`,
              headers: token ? { Authorization: `Bearer ${token}` } : undefined,
            });
          });
        }
      })
      .catch((error) => {
        const text = error instanceof Error ? error.message : "Unable to open this session.";
        setErrorKind("error");
        setMessage(text);
        showToast({ type: "error", message: text });
      })
      .finally(() => setBusy(false));
  }, [sessionId]);

  useEffect(() => {
    if (!job?.id || !session) return;
    if (job.status === "completed" || job.status === "failed") return;
    let cancelled = false;

    const poll = async () => {
      try {
        const next = await api<Job>(`/ai/hairstyle/jobs/${job.id}`);
        if (cancelled) return;
        setJob(next);
        if (next.status === "completed" && next.outputAssetId) {
          const token = await getAccessToken();
          setResultSource({
            uri: `${API_URL}/media/${next.outputAssetId}`,
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          });
          setCompareMode("after");
          setStage("Your preview is ready");
          setBusy(false);
          showToast({ type: "success", message: "Your hairstyle preview is ready!" });
        } else if (next.status === "failed") {
          const text = next.errorMessage || "We could not create that preview. You can still save or book any recommended style below.";
          setErrorKind("error");
          setMessage(text);
          setBusy(false);
          showToast({ type: "error", message: text });
        } else if (!cancelled) {
          setStage("Generating your preview");
          pollTimer.current = setTimeout(() => void poll(), 1600);
        }
      } catch (error) {
        if (!cancelled) {
          const text = error instanceof Error ? error.message : "Unable to check preview status.";
          setErrorKind("error");
          setMessage(text);
          setBusy(false);
        }
      }
    };
    void poll();
    return () => {
      cancelled = true;
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, [job?.id, job?.status, session?.id]);

  async function choosePhoto(useCamera: boolean) {
    setMessage("");
    setCatalogFallback([]);
    const permission = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      const text = "Photo permission is needed to analyze your hair.";
      setErrorKind("error");
      setMessage(text);
      showToast({ type: "warning", message: text });
      return;
    }
    const result = useCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          quality: 0.85,
          allowsEditing: true,
          aspect: [3, 4],
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.85,
          allowsEditing: true,
          aspect: [3, 4],
        });

    if (result.canceled || !result.assets?.[0]) return;

    try {
      const raw = result.assets[0];
      // Normalize to JPEG <= 1024px wide so iOS HEIC and large camera files always upload cleanly
      const manipulated = await ImageManipulator.manipulateAsync(
        raw.uri,
        raw.width && raw.width > 1024 ? [{ resize: { width: 1024 } }] : [],
        { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG, base64: true },
      );
      setAsset({
        uri: manipulated.uri,
        base64: manipulated.base64,
        mimeType: "image/jpeg",
        fileName: raw.fileName?.replace(/\.[^.]+$/, ".jpg") || "hairstyle-photo.jpg",
      });
      setSession(null);
      setSelected(null);
      setJob(null);
      setResultSource(null);
      setConsent(true);
      setStage("Review your photo");
    } catch {
      const raw = result.assets[0];
      setAsset({
        uri: raw.uri,
        base64: raw.base64,
        mimeType: raw.mimeType || "image/jpeg",
        fileName: raw.fileName || "hairstyle-photo.jpg",
      });
      setSession(null);
      setSelected(null);
      setJob(null);
      setResultSource(null);
      setConsent(true);
      setStage("Review your photo");
    }
  }

  async function analyze() {
    if (!asset) {
      showToast({ type: "warning", message: "Please choose or take a photo first." });
      return;
    }
    if (!consent) {
      const text = "Please turn on photo processing consent to analyze your hair.";
      setErrorKind("error");
      setMessage(text);
      showToast({ type: "warning", message: text });
      return;
    }
    setBusy(true);
    setMessage("");
    setCatalogFallback([]);
    try {
      setStage("Uploading photo");
      const mimeType =
        asset.mimeType?.toLowerCase() === "image/jpg"
          ? "image/jpeg"
          : asset.mimeType?.toLowerCase() || "image/jpeg";
      if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) {
        throw new Error("Only JPG, PNG, and WebP photos are supported.");
      }
      if (!asset.base64) {
        throw new Error("The selected photo could not be read. Please try another photo.");
      }
      const uploaded = await api<Session>("/ai/hairstyle/upload-base64", {
        method: "POST",
        body: JSON.stringify({
          imageBase64: asset.base64,
          mimeType,
          fileName: asset.fileName || "hairstyle-photo.jpg",
          consentGiven: true,
        }),
      });
      setSession(uploaded);
      setStage("Analyzing visible hair characteristics");
      const analyzed = await api<Session>("/ai/hairstyle/analyze", {
        method: "POST",
        body: JSON.stringify({
          sessionId: uploaded.id,
          goal,
          preferredLength,
          maintenance,
        }),
      });
      setSession(analyzed);
      if (analyzed.recommendations?.length) {
        setSelected(analyzed.recommendations[0]);
        setStage("Choose a hairstyle");
        showToast({ type: "success", message: "5 personalized hairstyles ready!" });
      } else {
        throw new Error("No recommendations were returned. Please try again.");
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : "We could not analyze this photo.";
      setErrorKind("info");
      setMessage(
        `${text} Showing curated Halo hairstyle matches based on your preferences below.`,
      );
      const fallback = buildCatalogRecommendations(goal, preferredLength, maintenance);
      setCatalogFallback(fallback);
      setSelected(fallback[0] || null);
      setStage("Curated styles ready");
      showToast({ type: "warning", message: text });
    } finally {
      setBusy(false);
    }
  }

  function showCuratedStyles() {
    const fallback = buildCatalogRecommendations(goal, preferredLength, maintenance);
    setCatalogFallback(fallback);
    setSelected(fallback[0] || null);
    setErrorKind("info");
    setMessage("Showing curated hairstyle matches for your selected goal, length, and upkeep.");
    setStage("Curated styles ready");
  }

  async function generate() {
    if (!selected) return;
    if (!session || selected.source === "catalog") {
      showToast({
        type: "info",
        message: "Live try-on previews require a completed AI photo session. You can save or book this style right away!",
      });
      return;
    }
    setBusy(true);
    setMessage("");
    setStage("Preparing selected hairstyle");
    try {
      const created = await api<Job>("/ai/hairstyle/generate", {
        method: "POST",
        body: JSON.stringify({
          sessionId: session.id,
          recommendationId: selected.id,
          idempotencyKey: `${session.id}:${selected.id}`,
        }),
      });
      setJob(created);
    } catch (error) {
      setBusy(false);
      const text = error instanceof Error ? error.message : "We could not start the preview.";
      setErrorKind("error");
      setMessage(text);
      showToast({ type: "error", message: text });
    }
  }

  async function removeSession() {
    if (!session) return;
    Alert.alert(
      "Delete photo and session?",
      "This permanently deletes the uploaded and generated images.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            await api(`/ai/hairstyle/sessions/${session.id}`, {
              method: "DELETE",
            }).catch(() => undefined);
            resetAll();
            setStage("Photo deleted");
            showToast({ type: "success", message: "Session deleted." });
          },
        },
      ],
    );
  }

  function resetAll() {
    setAsset(null);
    setSession(null);
    setSelected(null);
    setJob(null);
    setResultSource(null);
    setCatalogFallback([]);
    setConsent(false);
    setMessage("");
    setSavedIds([]);
    setCompareMode("after");
    setStage("Ready when you are");
  }

  async function uploadAnotherPhoto() {
    if (session) {
      await api(`/ai/hairstyle/sessions/${session.id}`, {
        method: "DELETE",
      }).catch(() => undefined);
    }
    resetAll();
  }

  async function saveToPassport(style: Recommendation) {
    try {
      const passport = await api<any>("/passport");
      const image =
        job?.outputAssetId && selected?.id === style.id
          ? `/media/${job.outputAssetId}`
          : undefined;
      await api("/passport", {
        method: "PUT",
        body: JSON.stringify({
          ...passport,
          ...(image ? { afterImage: image } : {}),
          styles: [
            ...(Array.isArray(passport.styles) ? passport.styles : []),
            {
              name: style.name,
              meta: `${capitalize(style.maintenance)} upkeep · ${style.serviceCategory}`,
              tone: "blush",
              ...(image ? { image } : {}),
            },
          ],
        }),
      });
      setSavedIds((current) => [...current, style.id]);
      showToast({ type: "success", message: `${style.name} saved to your Hair Passport.` });
    } catch (error) {
      const text = error instanceof Error ? error.message : "Could not save this look.";
      showToast({ type: "error", message: text });
    }
  }

  const recommendations = session?.recommendations?.length
    ? session.recommendations
    : catalogFallback;
  const sessionPhotoSource = session?.photoAssetId
    ? {
        uri: `${API_URL}/media/${session.photoAssetId}`,
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      }
    : undefined;
  const originalSource = asset?.uri ? { uri: asset.uri } : sessionPhotoSource;
  const displayedImage =
    resultSource && compareMode === "after" ? resultSource : originalSource;
  const isCatalogOnly = Boolean(catalogFallback.length && !session?.recommendations?.length);
  const profile = session?.profile;

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.topRow}>
          {showBack ? (
            <Pressable onPress={() => router.back()} style={s.backBtn} accessibilityLabel="Go back">
              <Ionicons name="arrow-back" size={19} color={palette.text} />
            </Pressable>
          ) : (
            <View />
          )}
          <Pressable
            style={s.historyChip}
            onPress={() => router.push("/ai-history")}
            accessibilityRole="button"
          >
            <Ionicons name="time-outline" size={14} color={palette.text} />
            <Text style={s.historyChipText}>History</Text>
          </Pressable>
        </View>

        <StudioHeader
          icon="sparkles"
          label="HALO STYLE ASSISTANT"
          title="Find your best look"
          subtitle="Upload a clear photo or pick your preferences to get 5 salon-ready hairstyle recommendations."
        />

        {/* Hero Photo / Before-After Canvas */}
        <View style={s.canvasCard}>
          {displayedImage ? (
            <View style={s.previewWrap}>
              <Image source={displayedImage} style={s.preview} resizeMode="cover" />
              {resultSource ? (
                <View style={s.compareToggle}>
                  <Pressable
                    style={[s.compareBtn, compareMode === "before" && s.compareBtnActive]}
                    onPress={() => setCompareMode("before")}
                  >
                    <Text style={[s.compareText, compareMode === "before" && s.compareTextActive]}>
                      Before
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[s.compareBtn, compareMode === "after" && s.compareBtnActive]}
                    onPress={() => setCompareMode("after")}
                  >
                    <Text style={[s.compareText, compareMode === "after" && s.compareTextActive]}>
                      After
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              <Pressable
                style={s.changePhotoPill}
                onPress={() => void choosePhoto(false)}
                accessibilityLabel="Change photo"
              >
                <Ionicons name="camera-outline" size={14} color={palette.text} />
                <Text style={s.changePhotoText}>Change</Text>
              </Pressable>
            </View>
          ) : (
            <View style={s.placeholder}>
              <View style={s.placeholderMark}>
                <Ionicons name="sparkles" size={28} color={palette.accent} />
              </View>
              <Text style={s.placeholderTitle}>Your photo stays private</Text>
              <Text style={s.placeholderCopy}>
                Use a front-facing photo in good lighting with your face and hair clearly visible.
              </Text>
              <View style={s.placeholderTips}>
                <View style={s.tipPill}><Text style={s.tipText}>Front-facing</Text></View>
                <View style={s.tipPill}><Text style={s.tipText}>Good light</Text></View>
                <View style={s.tipPill}><Text style={s.tipText}>Hair down</Text></View>
              </View>
            </View>
          )}
        </View>

        {/* Inline Status / Error Banner (visible right below the photo!) */}
        {message ? (
          <View style={[s.noticeCard, errorKind === "error" ? s.noticeError : s.noticeInfo]}>
            <Ionicons
              name={errorKind === "error" ? "alert-circle-outline" : "information-circle-outline"}
              size={18}
              color={errorKind === "error" ? palette.danger : palette.accentDark}
            />
            <Text style={[s.noticeText, errorKind === "error" ? s.noticeTextError : s.noticeTextInfo]}>
              {message}
            </Text>
          </View>
        ) : null}

        {/* Loading Card */}
        {busy ? (
          <View style={s.loading}>
            <ActivityIndicator color={palette.accentDark} size="small" />
            <View style={s.loadingCopy}>
              <Text style={s.loadingTitle}>{formatStageStep(stage)}</Text>
              <Text style={s.loadingSub}>Analyzing hair traits & tailoring your 5 best matches...</Text>
            </View>
          </View>
        ) : null}

        {/* Upload Actions */}
        {!originalSource && !recommendations.length ? (
          <View style={s.uploadActions}>
            <Pressable style={s.primary} onPress={() => void choosePhoto(false)}>
              <Ionicons name="images-outline" size={18} color={palette.accent} />
              <Text style={s.primaryText}>Choose from gallery</Text>
            </Pressable>
            <Pressable style={s.secondary} onPress={() => void choosePhoto(true)}>
              <Ionicons name="camera-outline" size={18} color={palette.text} />
              <Text style={s.secondaryText}>Take a selfie</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Style Preferences Card */}
        {!recommendations.length ? (
          <View style={s.prefCard}>
            <Text style={s.prefEyebrow}>PERSONALIZE YOUR MATCHES</Text>
            <Text style={s.prefTitle}>What are you looking for?</Text>

            <Text style={s.prefLabel}>Hair goal</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
              {GOALS.map((item) => (
                <Pressable
                  key={item}
                  style={[s.chip, goal === item && s.chipActive]}
                  onPress={() => setGoal(item)}
                >
                  <Text style={[s.chipText, goal === item && s.chipTextActive]}>{capitalize(item)}</Text>
                </Pressable>
              ))}
            </ScrollView>

            <Text style={s.prefLabel}>Preferred length</Text>
            <View style={s.chipGrid}>
              {LENGTHS.map((item) => (
                <Pressable
                  key={item}
                  style={[s.chip, s.chipFlex, preferredLength === item && s.chipActive]}
                  onPress={() => setPreferredLength(item)}
                >
                  <Text style={[s.chipText, preferredLength === item && s.chipTextActive]}>
                    {capitalize(item)}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={s.prefLabel}>Daily upkeep</Text>
            <View style={s.chipGrid}>
              {MAINTENANCE_OPTIONS.map((item) => (
                <Pressable
                  key={item}
                  style={[s.chip, s.chipFlex, maintenance === item && s.chipActive]}
                  onPress={() => setMaintenance(item)}
                >
                  <Text style={[s.chipText, maintenance === item && s.chipTextActive]}>
                    {capitalize(item)}
                  </Text>
                </Pressable>
              ))}
            </View>

            {asset ? (
              <>
                <View style={s.consentDivider} />
                <View style={s.consentRow}>
                  <Switch
                    value={consent}
                    onValueChange={setConsent}
                    trackColor={{ false: palette.border, true: palette.primary }}
                    thumbColor={consent ? palette.accent : palette.surface}
                    ios_backgroundColor={palette.border}
                  />
                  <Text style={s.consentText}>
                    I consent to processing this photo solely for hairstyle analysis and preview.
                  </Text>
                </View>
                <Pressable
                  style={[s.primary, (!consent || busy) && s.disabled]}
                  disabled={!consent || busy}
                  onPress={() => void analyze()}
                >
                  <Ionicons name="sparkles" size={17} color={palette.accent} />
                  <Text style={s.primaryText}>Analyze & recommend hairstyles</Text>
                </Pressable>
              </>
            ) : (
              <Pressable style={[s.secondary, { marginTop: 18 }]} onPress={showCuratedStyles}>
                <Ionicons name="compass-outline" size={17} color={palette.text} />
                <Text style={s.secondaryText}>Explore matched styles without a photo</Text>
              </Pressable>
            )}
          </View>
        ) : null}

        {/* AI Hair Profile Summary Card */}
        {profile ? (
          <View style={s.profileCard}>
            <View style={s.profileHeader}>
              <Ionicons name="scan-outline" size={18} color={palette.accent} />
              <Text style={s.profileTitle}>Your AI hair analysis</Text>
            </View>
            <View style={s.profileGrid}>
              {profile.faceShape ? <TraitPill label="Face shape" value={capitalize(profile.faceShape)} /> : null}
              {profile.hairLength ? <TraitPill label="Length" value={capitalize(profile.hairLength)} /> : null}
              {profile.hairTexture ? <TraitPill label="Texture" value={capitalize(profile.hairTexture)} /> : null}
              {profile.hairDensity ? <TraitPill label="Density" value={capitalize(profile.hairDensity)} /> : null}
            </View>
            {profile.currentStyle ? (
              <Text style={s.currentStyleText}>Current style: {profile.currentStyle}</Text>
            ) : null}
          </View>
        ) : null}

        {/* Hairstyle Recommendations */}
        {recommendations.length > 0 ? (
          <View style={s.resultsWrap}>
            <View style={s.resultsHeader}>
              <View style={{ flex: 1 }}>
                <Text style={s.resultsEyebrow}>
                  {isCatalogOnly ? "CURATED STYLE MATCH" : "TOP 5 MATCHES FOR YOU"}
                </Text>
                <Text style={s.sectionTitle}>Best hairstyles for you</Text>
              </View>
              <Pressable onPress={() => void uploadAnotherPhoto()} style={s.restartBtn}>
                <Ionicons name="refresh-outline" size={15} color={palette.text} />
                <Text style={s.restartText}>Start over</Text>
              </Pressable>
            </View>

            {recommendations.map((item, index) => {
              const isSelected = selected?.id === item.id;
              const isSaved = savedIds.includes(item.id);
              return (
                <Pressable
                  key={item.id}
                  style={[s.recCard, isSelected && s.recCardSelected]}
                  onPress={() => setSelected(item)}
                >
                  <View style={s.recTop}>
                    <View style={[s.rankBadge, isSelected && s.rankBadgeSelected]}>
                      <Text style={[s.rankText, isSelected && s.rankTextSelected]}>#{index + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.recTitle}>{item.name}</Text>
                      <Text style={s.recCategory}>
                        {item.serviceCategory} · {capitalize(item.maintenance)} upkeep
                      </Text>
                    </View>
                    <Pressable
                      style={s.saveIconBtn}
                      onPress={(event) => {
                        event.stopPropagation();
                        void saveToPassport(item);
                      }}
                      accessibilityLabel={`Save ${item.name} to Hair Passport`}
                    >
                      <Ionicons
                        name={isSaved ? "bookmark" : "bookmark-outline"}
                        size={18}
                        color={isSaved ? palette.accentDark : palette.textSecondary}
                      />
                    </Pressable>
                  </View>
                  <Text style={s.recDesc}>{item.description}</Text>
                  <Text style={s.recReason}>{item.reason}</Text>
                  {item.matchReasons?.length ? (
                    <View style={s.reasonRow}>
                      {item.matchReasons.slice(0, 3).map((tag) => (
                        <View key={tag} style={s.reasonChip}>
                          <Text style={s.reasonChipText}>{tag}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  <View style={s.recActions}>
                    <Pressable
                      style={s.recBookBtn}
                      onPress={(event) => {
                        event.stopPropagation();
                        router.push({
                          pathname: "/(tabs)/directory",
                          params: { hairstyle: item.name },
                        });
                      }}
                    >
                      <Text style={s.recBookText}>Find salon</Text>
                      <Ionicons name="arrow-forward" size={13} color={palette.accent} />
                    </Pressable>
                    <Pressable
                      style={s.recShareBtn}
                      onPress={(event) => {
                        event.stopPropagation();
                        void Share.share({
                          message: `I discovered ${item.name} on Halo Style Studio!`,
                        });
                      }}
                    >
                      <Ionicons name="share-outline" size={16} color={palette.text} />
                    </Pressable>
                  </View>
                </Pressable>
              );
            })}

            {!isCatalogOnly && !resultSource ? (
              <Pressable
                style={[s.primary, (!selected || busy) && s.disabled]}
                disabled={!selected || busy}
                onPress={() => void generate()}
              >
                <Ionicons name="eye-outline" size={18} color={palette.accent} />
                <Text style={s.primaryText}>
                  {selected ? `Preview "${selected.name}" on me` : "Select a style to preview"}
                </Text>
              </Pressable>
            ) : null}

            {resultSource && selected ? (
              <View style={s.afterActions}>
                <Pressable
                  style={s.primary}
                  onPress={() =>
                    router.push({
                      pathname: "/(tabs)/directory",
                      params: { hairstyle: selected.name },
                    })
                  }
                >
                  <Ionicons name="calendar-outline" size={18} color={palette.accent} />
                  <Text style={s.primaryText}>Book "{selected.name}" at a salon</Text>
                </Pressable>
                <Pressable
                  style={s.secondary}
                  onPress={() => void saveToPassport(selected)}
                >
                  <Ionicons
                    name={savedIds.includes(selected.id) ? "checkmark-circle" : "bookmark-outline"}
                    size={18}
                    color={palette.text}
                  />
                  <Text style={s.secondaryText}>
                    {savedIds.includes(selected.id) ? "Saved to Hair Passport" : "Save preview to Passport"}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {session ? (
              <Pressable onPress={() => void removeSession()} style={s.deleteWrap}>
                <Ionicons name="trash-outline" size={14} color={palette.danger} />
                <Text style={s.delete}>Delete photo and session</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function TraitPill({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.traitPill}>
      <Text style={s.traitLabel}>{label}</Text>
      <Text style={s.traitValue}>{value}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.background },
  content: { padding: 16, paddingBottom: 48 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: "center",
    justifyContent: "center",
  },
  historyChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  historyChipText: { color: palette.text, fontSize: 12, fontWeight: "700" },
  canvasCard: {
    borderRadius: 24,
    overflow: "hidden",
    ...shadows.card,
  },
  placeholder: {
    minHeight: 248,
    borderRadius: 24,
    backgroundColor: palette.primary,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  placeholderMark: {
    width: 58,
    height: 58,
    borderRadius: 19,
    backgroundColor: "rgba(255,180,204,0.16)",
    borderWidth: 1,
    borderColor: "rgba(255,180,204,0.4)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  placeholderTitle: { color: palette.textOnDark, fontSize: 18, fontWeight: "800" },
  placeholderCopy: {
    color: palette.textMutedOnDark,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 6,
    maxWidth: 280,
  },
  placeholderTips: { flexDirection: "row", gap: 8, marginTop: 16 },
  tipPill: {
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  tipText: { color: palette.textOnDark, fontSize: 11, fontWeight: "600" },
  previewWrap: { position: "relative" },
  preview: {
    width: "100%",
    height: 330,
    borderRadius: 24,
    backgroundColor: palette.secondary,
  },
  compareToggle: {
    position: "absolute",
    bottom: 12,
    left: 12,
    flexDirection: "row",
    backgroundColor: "rgba(50,21,41,0.82)",
    borderRadius: radius.pill,
    padding: 3,
  },
  compareBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  compareBtnActive: { backgroundColor: palette.accent },
  compareText: { color: palette.textOnDark, fontSize: 11, fontWeight: "700" },
  compareTextActive: { color: palette.primary },
  changePhotoPill: {
    position: "absolute",
    top: 12,
    right: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  changePhotoText: { color: palette.text, fontSize: 11, fontWeight: "700" },
  noticeCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    marginTop: 14,
  },
  noticeError: { backgroundColor: palette.dangerBg, borderColor: palette.dangerBorder },
  noticeInfo: { backgroundColor: palette.accentSoft, borderColor: palette.accentBorder },
  noticeText: { flex: 1, fontSize: 12, lineHeight: 18, fontWeight: "600" },
  noticeTextError: { color: palette.danger },
  noticeTextInfo: { color: palette.text },
  loading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    marginTop: 14,
    backgroundColor: palette.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: palette.border,
  },
  loadingCopy: { flex: 1 },
  loadingTitle: { color: palette.text, fontSize: 14, fontWeight: "800" },
  loadingSub: { color: palette.textMuted, fontSize: 12, marginTop: 2 },
  uploadActions: { gap: 10, marginTop: 14 },
  primary: {
    backgroundColor: palette.primary,
    minHeight: 52,
    borderRadius: 15,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    marginTop: 12,
  },
  primaryText: { color: palette.textOnDark, fontWeight: "700", fontSize: 14 },
  secondary: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    minHeight: 48,
    borderRadius: 15,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  secondaryText: { color: palette.text, fontWeight: "700", fontSize: 14 },
  disabled: { opacity: 0.45 },
  prefCard: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 22,
    padding: 18,
    marginTop: 16,
    ...shadows.card,
  },
  prefEyebrow: { color: palette.accentDark, fontSize: 10, fontWeight: "700", letterSpacing: 1.4 },
  prefTitle: { color: palette.text, fontSize: 19, ...displayFace, marginTop: 4 },
  prefLabel: { color: palette.text, fontSize: 12, fontWeight: "700", marginTop: 14, marginBottom: 8 },
  chipRow: { gap: 8, paddingRight: 12 },
  chipGrid: { flexDirection: "row", gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.background,
    alignItems: "center",
  },
  chipFlex: { flex: 1 },
  chipActive: { backgroundColor: palette.primary, borderColor: palette.primary },
  chipText: { color: palette.textSecondary, fontSize: 12, fontWeight: "700" },
  chipTextActive: { color: palette.textOnDark },
  consentDivider: { height: 1, backgroundColor: palette.borderLight, marginVertical: 16 },
  consentRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 6 },
  consentText: { flex: 1, color: palette.textMuted, fontSize: 12, lineHeight: 17 },
  profileCard: {
    backgroundColor: palette.primary,
    borderRadius: 22,
    padding: 18,
    marginTop: 16,
  },
  profileHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  profileTitle: { color: palette.textOnDark, fontSize: 15, fontWeight: "800" },
  profileGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  traitPill: {
    width: "48%",
    backgroundColor: "rgba(255,255,255,0.09)",
    borderRadius: 13,
    padding: 11,
  },
  traitLabel: { color: palette.accent, fontSize: 10, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.7 },
  traitValue: { color: palette.textOnDark, fontSize: 13, fontWeight: "700", marginTop: 3 },
  currentStyleText: { color: palette.textMutedOnDark, fontSize: 12, marginTop: 12 },
  resultsWrap: { marginTop: 22 },
  resultsHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  resultsEyebrow: { color: palette.accentDark, fontSize: 10, fontWeight: "700", letterSpacing: 1.4 },
  sectionTitle: { color: palette.text, fontSize: 22, ...displayFace, marginTop: 2 },
  restartBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: palette.secondary,
    borderRadius: radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  restartText: { color: palette.text, fontSize: 11, fontWeight: "700" },
  recCard: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 20,
    padding: 16,
    marginTop: 10,
    ...shadows.card,
  },
  recCardSelected: { borderColor: palette.primary, borderWidth: 1.5, backgroundColor: palette.accentSoft },
  recTop: { flexDirection: "row", alignItems: "center", gap: 11 },
  rankBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: palette.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  rankBadgeSelected: { backgroundColor: palette.primary },
  rankText: { color: palette.text, fontSize: 12, fontWeight: "800" },
  rankTextSelected: { color: palette.accent },
  recTitle: { color: palette.text, fontSize: 16, fontWeight: "800" },
  recCategory: { color: palette.textMuted, fontSize: 11, fontWeight: "600", marginTop: 2 },
  saveIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: palette.surfaceSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  recDesc: { color: palette.textSecondary, fontSize: 13, lineHeight: 19, marginTop: 10 },
  recReason: { color: palette.text, fontSize: 12, lineHeight: 18, fontWeight: "600", marginTop: 8 },
  reasonRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  reasonChip: {
    backgroundColor: palette.surfaceSubtle,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  reasonChipText: { color: palette.accentDark, fontSize: 10, fontWeight: "700" },
  recActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: palette.borderLight,
  },
  recBookBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: palette.primary,
    borderRadius: radius.pill,
    minHeight: 38,
  },
  recBookText: { color: palette.textOnDark, fontSize: 12, fontWeight: "700" },
  recShareBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: palette.secondary,
    alignItems: "center",
    justifyContent: "center",
  },
  afterActions: { gap: 10, marginTop: 12 },
  deleteWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 18,
    paddingVertical: 8,
  },
  delete: { color: palette.danger, fontSize: 12, fontWeight: "700" },
});
