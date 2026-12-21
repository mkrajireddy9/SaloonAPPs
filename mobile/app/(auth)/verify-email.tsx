import { colors as palette, displayFace } from "../../src/theme";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { API_URL } from "../../src/api";
import { SafeAreaView } from "react-native-safe-area-context";

export default function VerifyEmail() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [message, setMessage] = useState("Verifying your email...");
  useEffect(() => {
    if (!token) return setMessage("This verification link is missing a token.");
    fetch(`${API_URL}/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(
            body.message || "This verification link is invalid or expired.",
          );
        setMessage(body.message || "Email verified successfully.");
      })
      .catch((e) =>
        setMessage(e instanceof Error ? e.message : "Verification failed."),
      );
  }, [token]);
  return (
    <SafeAreaView style={s.safeArea}>
      <View style={s.screen}>
        <View style={s.card}>
          <Text style={s.eyebrow}>ACCOUNT SECURITY</Text>
          <Text style={s.title}>Email verification</Text>
          <Text style={s.message}>{message}</Text>
          <Pressable
            style={s.primary}
            onPress={() => router.replace("/(auth)/login")}
          >
            <Text style={s.primaryText}>Back to sign in</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  screen: { flex: 1, backgroundColor: palette.background, padding: 18, paddingTop: 28 },
  card: {
    backgroundColor: palette.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 22,
  },
  eyebrow: {
    color: palette.accentDark,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.35,
  },
  title: { color: palette.text, fontSize: 27, ...displayFace, marginTop: 10 },
  message: { color: palette.textMuted, lineHeight: 22, marginTop: 14 },
  primary: {
    backgroundColor: palette.text,
    borderRadius: 14,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },
  primaryText: { color: palette.textOnDark, fontWeight: "700" },
});
