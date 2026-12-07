import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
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
import { api, getAccessToken } from "../src/api";

type Recommendation = {
  id: string;
  styleId: string;
  name: string;
  description: string;
  reason: string;
  maintenance: string;
  serviceCategory: string;
  matchReasons: string[];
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

export default function HairstyleScreen({ showBack = true }: { showBack?: boolean }) {
  const { sessionId } = useLocalSearchParams<{ sessionId?: string }>();
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [selected, setSelected] = useState<Recommendation | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [stage, setStage] = useState("Ready when you are");
  const [resultSource, setResultSource] = useState<{
    uri: string;
    headers?: Record<string, string>;
  } | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    api<Session>(`/ai/hairstyle/sessions/${sessionId}`)
      .then((loaded) => {
        setSession(loaded);
        setStage(
          loaded.status === "recommendations-ready"
            ? "Choose a hairstyle"
            : loaded.status,
        );
        setJob(loaded.jobs?.[0] || null);
      })
      .catch((error) =>
        setMessage(
          error instanceof Error
            ? error.message
            : "Unable to open this session.",
        ),
      );
  }, [sessionId]);

  useEffect(() => {
    if (!job?.id || !session) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const next = await api<Job>(`/ai/hairstyle/jobs/${job.id}`);
        if (cancelled) return;
        setJob(next);
        if (next.status === "completed" && next.outputAssetId) {
          const token = await getAccessToken();
          setResultSource({
            uri: `${process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000"}/media/${next.outputAssetId}`,
            headers: token ? { Authorization: `Bearer ${token}` } : undefined,
          });
          setStage("Your preview is ready");
          setBusy(false);
        } else if (next.status === "failed") {
          setMessage(
            next.errorMessage ||
              "We could not create that preview. Please try again.",
          );
          setBusy(false);
        } else if (!cancelled) {
          setStage("Generating your preview");
          setTimeout(() => void poll(), 1500);
        }
      } catch (error) {
        if (!cancelled) {
          setMessage(
            error instanceof Error
              ? error.message
              : "Unable to check preview status.",
          );
          setBusy(false);
        }
      }
    };
    void poll();
    return () => {
      cancelled = true;
    };
  }, [job?.id, session]);

  async function choosePhoto(useCamera: boolean) {
    setMessage("");
    const permission = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setMessage("Photo permission is needed to create a hairstyle preview.");
      return;
    }
    const result = useCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          quality: 0.85,
          base64: true,
          allowsEditing: true,
          aspect: [3, 4],
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.85,
          base64: true,
          allowsEditing: true,
          aspect: [3, 4],
        });
    if (!result.canceled) {
      setAsset(result.assets[0]);
      setSession(null);
      setSelected(null);
      setJob(null);
      setResultSource(null);
      setConsent(false);
      setStage("Review your photo");
    }
  }

  async function analyze() {
    if (!asset || !consent) {
      setMessage("Please choose a photo and confirm the processing consent.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      setStage("Uploading photo");
      const mimeType =
        asset.mimeType?.toLowerCase() === "image/jpg"
          ? "image/jpeg"
          : asset.mimeType?.toLowerCase() || "image/jpeg";
      if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType))
        throw new Error("Only JPG, PNG, and WebP photos are supported.");
      if (!asset.base64)
        throw new Error("The selected photo could not be read.");
      const uploaded = await api<Session>("/ai/hairstyle/upload-base64", {
        method: "POST",
        body: JSON.stringify({
          imageBase64: asset.base64,
          mimeType,
          fileName:
            asset.fileName ||
            `hairstyle-photo.${mimeType.split("/")[1] || "jpg"}`,
          consentGiven: true,
        }),
      });
      setSession(uploaded);
      setStage("Analyzing visible hair characteristics");
      const analyzed = await api<Session>("/ai/hairstyle/analyze", {
        method: "POST",
        body: JSON.stringify({ sessionId: uploaded.id }),
      });
      setSession(analyzed);
      setStage("Choose a hairstyle");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "We could not analyze this photo.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function generate() {
    if (!session || !selected) return;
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
      setMessage(
        error instanceof Error
          ? error.message
          : "We could not start the preview.",
      );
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
            });
            setAsset(null);
            setSession(null);
            setJob(null);
            setResultSource(null);
            setStage("Photo deleted");
          },
        },
      ],
    );
  }

  async function uploadAnotherPhoto() {
    if (session) {
      await api(`/ai/hairstyle/sessions/${session.id}`, {
        method: "DELETE",
      }).catch(() => undefined);
    }
    setAsset(null);
    setSession(null);
    setSelected(null);
    setJob(null);
    setResultSource(null);
    setConsent(false);
    setMessage("");
    setStage("Ready when you are");
  }

  async function saveToPassport() {
    if (!selected || !resultSource || !job?.outputAssetId) return;
    try {
      const passport = await api<any>("/passport");
      const image = `/media/${job.outputAssetId}`;
      await api("/passport", {
        method: "PUT",
        body: JSON.stringify({
          ...passport,
          afterImage: image,
          styles: [
            ...(passport.styles || []),
            { name: selected.name, meta: "Style preview", tone: "blush", image },
          ],
        }),
      });
      setSaved(true);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not save this look.",
      );
    }
  }

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.content}>
        {showBack ? (
          <Pressable onPress={() => router.back()} style={s.backRow}>
            <Text style={s.back}>‹ Back</Text>
          </Pressable>
        ) : null}
        <View style={s.heroHeader}>
          <Text style={s.eyebrow}>HALO STYLE STUDIO</Text>
          <Text style={s.title}>Find your next look.</Text>
          <Text style={s.copy}>
            Get five salon-ready hairstyle ideas from one private photo, then see
            one selected look on you.
          </Text>
        </View>
        {asset || resultSource ? (
          <Image
            source={{
              uri: resultSource?.uri || asset?.uri || "",
              headers: resultSource?.headers,
            }}
            style={s.preview}
          />
        ) : (
          <View style={s.placeholder}>
            <View style={s.placeholderMark}>
              <Text style={s.placeholderIcon}>✦</Text>
            </View>
            <Text style={s.placeholderTitle}>Your photo stays private</Text>
            <Text style={s.placeholderCopy}>
              Use a clear front-facing photo with your face and hair visible.
            </Text>
          </View>
        )}
        {!asset ? (
          <View style={s.actions}>
            <Pressable
              style={s.primary}
              onPress={() => void choosePhoto(false)}
            >
              <Text style={s.primaryText}>Choose a photo</Text>
            </Pressable>
            <Pressable
              style={s.secondary}
              onPress={() => void choosePhoto(true)}
            >
              <Text style={s.secondaryText}>Take a photo</Text>
            </Pressable>
          </View>
        ) : null}
        {asset && !session ? (
          <View style={s.consent}>
            <Text style={s.cardTitle}>Before we begin</Text>
            <Text style={s.muted}>
              Halo will use this photo only to analyze visible hairstyle
              characteristics and create your requested preview. We do not
              diagnose medical conditions or train models with it.
            </Text>
            <View style={s.consentRow}>
                <Switch
                  style={s.consentSwitch}
                value={consent}
                onValueChange={setConsent}
                  trackColor={{ false: "#E6E3DC", true: "#18181B" }}
                  thumbColor={consent ? "#C8A26A" : "#71717A"}
                  ios_backgroundColor="#E6E3DC"
              />
              <Text style={[s.muted, s.consentText]}>
                I consent to photo processing for this session.
              </Text>
            </View>
            <Pressable
              style={[s.primary, !consent && s.disabled]}
              disabled={!consent || busy}
              onPress={() => void analyze()}
            >
              <Text style={s.primaryText}>Analyze my hair</Text>
            </Pressable>
            <Pressable onPress={() => setAsset(null)}>
              <Text style={s.link}>Choose another photo</Text>
            </Pressable>
          </View>
        ) : null}
        {busy ? (
          <View style={s.loading}>
            <ActivityIndicator color="#18181B" />
            <Text style={s.cardTitle}>{stage}</Text>
            <Text style={s.muted}>This may take a moment.</Text>
          </View>
        ) : null}
        {session?.recommendations?.length && !resultSource ? (
          <View>
            <Text style={s.sectionTitle}>Your recommendations</Text>
            <Text style={s.muted}>
              Choose one style to create a realistic preview.
            </Text>
            {session.recommendations.map((item) => (
              <Pressable
                key={item.id}
                style={[
                  s.recommendation,
                  selected?.id === item.id && s.selected,
                ]}
                onPress={() => setSelected(item)}
              >
                <View style={s.row}>
                  <Text style={s.cardTitle}>{item.name}</Text>
                  <Text style={s.badge}>{item.maintenance} upkeep</Text>
                </View>
                <Text style={s.muted}>{item.description}</Text>
                <Text style={s.reason}>{item.reason}</Text>
                <Text style={s.service}>
                  {item.serviceCategory} · See on me
                </Text>
              </Pressable>
            ))}
            <Pressable
              style={[s.primary, !selected && s.disabled]}
              disabled={!selected || busy}
              onPress={() => void generate()}
            >
              <Text style={s.primaryText}>See on me</Text>
            </Pressable>
            <Pressable
              style={s.secondary}
              onPress={() => void uploadAnotherPhoto()}
            >
              <Text style={s.secondaryText}>Upload another photo</Text>
            </Pressable>
          </View>
        ) : null}
        {resultSource ? (
          <View style={s.result}>
            <Text style={s.sectionTitle}>
              {selected?.name || "Your hairstyle preview"}
            </Text>
            <Text style={s.muted}>
              Preview generated from your uploaded photo.
            </Text>
            <Pressable
              style={s.primary}
              onPress={() =>
                router.push({
                  pathname: "/(tabs)/directory",
                  params: { hairstyle: selected?.name || "" },
                })
              }
            >
              <Text style={s.primaryText}>Find a salon to book</Text>
            </Pressable>
            <Pressable
              style={s.secondary}
              onPress={() => void saveToPassport()}
            >
              <Text style={s.secondaryText}>
                {saved ? "Saved to hair passport" : "Save this look"}
              </Text>
            </Pressable>
            <Pressable
              style={s.secondary}
              onPress={() =>
                void Share.share({
                  message: `I tried ${selected?.name || "a new hairstyle"} with Halo Style Studio.`,
                })
              }
            >
              <Text style={s.secondaryText}>Share this look</Text>
            </Pressable>
            <Pressable
              style={s.secondary}
              onPress={() => void uploadAnotherPhoto()}
            >
              <Text style={s.secondaryText}>Upload another photo</Text>
            </Pressable>
            <Pressable onPress={() => void removeSession()}>
              <Text style={s.delete}>Delete photos and session</Text>
            </Pressable>
          </View>
        ) : null}
        {message ? <Text style={s.error}>{message}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F8F7F4" },
  content: { padding: 18, paddingBottom: 48 },
  backRow: { alignSelf: "flex-start", marginBottom: 14 },
  back: { color: "#18181B", fontSize: 15, fontWeight: "700" },
  heroHeader: { marginBottom: 18 },
  eyebrow: {
    color: "#9A743E",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.6,
  },
  title: {
    color: "#18181B",
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginTop: 6,
  },
  copy: { color: "#71717A", fontSize: 14, lineHeight: 20, marginTop: 8 },
  placeholder: {
    minHeight: 260,
    borderRadius: 24,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  placeholderMark: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: "rgba(200,162,106,0.16)",
    borderWidth: 1,
    borderColor: "rgba(200,162,106,0.4)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  placeholderIcon: { color: "#C8A26A", fontSize: 28 },
  placeholderTitle: { color: "#FAFAFA", fontSize: 18, fontWeight: "800" },
  placeholderCopy: { color: "#D4D4D8", fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 6 },
  preview: {
    width: "100%",
    height: 350,
    borderRadius: 24,
    backgroundColor: "#EFECE6",
    resizeMode: "cover",
  },
  cardTitle: { color: "#18181B", fontSize: 16, fontWeight: "800" },
  muted: { color: "#71717A", fontSize: 13, lineHeight: 19, marginTop: 6 },
  actions: { gap: 10, marginTop: 6 },
  primary: {
    backgroundColor: "#18181B",
    minHeight: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    marginTop: 14,
  },
  primaryText: { color: "#FAFAFA", fontWeight: "700", fontSize: 14 },
  secondary: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E3DC",
    minHeight: 50,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    marginTop: 10,
  },
  secondaryText: { color: "#18181B", fontWeight: "700", fontSize: 14 },
  consent: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E3DC",
    borderRadius: 20,
    padding: 18,
    marginTop: 16,
  },
  consentRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 16,
  },
  consentSwitch: { flexShrink: 0, marginTop: -4 },
  consentText: { flex: 1, lineHeight: 19, marginTop: 0 },
  link: {
    color: "#9A743E",
    fontWeight: "700",
    textAlign: "center",
    marginTop: 16,
  },
  disabled: { opacity: 0.45 },
  loading: {
    alignItems: "center",
    padding: 24,
    marginTop: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E6E3DC",
  },
  sectionTitle: {
    color: "#18181B",
    fontSize: 22,
    fontWeight: "800",
    marginTop: 24,
  },
  recommendation: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E6E3DC",
    borderRadius: 20,
    padding: 16,
    marginTop: 12,
  },
  selected: { borderColor: "#18181B", borderWidth: 2, backgroundColor: "#FAF3E8" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  badge: { color: "#9A743E", fontSize: 11, fontWeight: "700", backgroundColor: "#FAF3E8", paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  reason: { color: "#18181B", lineHeight: 19, marginTop: 10, fontSize: 13 },
  service: { color: "#9A743E", fontWeight: "800", fontSize: 12, marginTop: 12 },
  result: { marginTop: 8 },
  delete: { color: "#B53D32", textAlign: "center", marginTop: 18, fontWeight: "600" },
  error: { color: "#B53D32", lineHeight: 20, marginTop: 16 },
});
