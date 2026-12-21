import { colors as palette, displayFace } from "../src/theme";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../src/api";

type HistoryItem = {
  id: string;
  status: string;
  createdAt: string;
  profile?: Record<string, string> | null;
  recommendations?: { name: string }[];
  jobs?: { status: string }[];
};

export default function AiHistoryScreen() {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api<HistoryItem[]>("/ai/hairstyle/history")
      .then(setItems)
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Unable to load AI history."),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.content}>
        <Pressable onPress={() => router.back()}>
          <Text style={s.back}>‹ Back</Text>
        </Pressable>
        <Text style={s.eyebrow}>HALO STYLE STUDIO</Text>
        <Text style={s.title}>Your look history</Text>
        <Text style={s.copy}>
          Your private hairstyle sessions and preview history.
        </Text>
        {loading ? <ActivityIndicator color={palette.text} /> : null}
        {error ? <Text style={s.error}>{error}</Text> : null}
        {!loading && !items.length ? (
          <View style={s.empty}>
            <Text style={s.cardTitle}>No sessions yet</Text>
            <Text style={s.muted}>
              Create your first hairstyle preview when you are ready.
            </Text>
            <Pressable
              style={s.primary}
              onPress={() => router.replace("/hairstyle")}
            >
              <Text style={s.primaryText}>Start a session</Text>
            </Pressable>
          </View>
        ) : null}
        {items.map((item) => (
          <View key={item.id} style={s.card}>
            <Text style={s.cardTitle}>
              {item.profile?.currentStyle || "Hairstyle preview"}
            </Text>
            <Text style={s.muted}>
              {new Date(item.createdAt).toLocaleDateString()} · {item.status}
            </Text>
            <Text style={s.muted}>
              {item.recommendations?.length || 0} recommendations ·{" "}
              {item.jobs?.[0]?.status || "No preview generated"}
            </Text>
            <Pressable
              style={s.secondary}
              onPress={() =>
                router.push({
                  pathname: "/hairstyle",
                  params: { sessionId: item.id },
                })
              }
            >
              <Text style={s.secondaryText}>Open session</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.background },
  content: { padding: 18, paddingBottom: 48 },
  back: { color: palette.text, fontSize: 15, fontWeight: "700", marginBottom: 18 },
  eyebrow: {
    color: palette.accentDark,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.35,
  },
  title: { color: palette.text, fontSize: 29, ...displayFace, marginTop: 6 },
  copy: { color: palette.textMuted, lineHeight: 20, marginTop: 8, marginBottom: 18 },
  empty: { backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.border, borderRadius: 20, padding: 22 },
  card: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 20,
    padding: 18,
    marginTop: 12,
  },
  cardTitle: { color: palette.text, fontSize: 17, fontWeight: "700" },
  muted: { color: palette.textMuted, lineHeight: 19, marginTop: 6 },
  primary: {
    backgroundColor: palette.text,
    minHeight: 48,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  primaryText: { color: palette.textOnDark, fontWeight: "700" },
  secondary: {
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.background,
    minHeight: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 14,
  },
  secondaryText: { color: palette.text, fontWeight: "700" },
  error: { color: palette.danger, marginTop: 16 },
});
