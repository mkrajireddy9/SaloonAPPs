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
  safeArea: { flex: 1, backgroundColor: "#F8F7F4" },
  screen: { flex: 1, backgroundColor: "#F8F7F4", padding: 18, paddingTop: 28 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#E6E3DC",
    padding: 22,
  },
  eyebrow: {
    color: "#9A743E",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.6,
  },
  title: { color: "#18181B", fontSize: 27, fontWeight: "800", marginTop: 10 },
  message: { color: "#71717A", lineHeight: 22, marginTop: 14 },
  primary: {
    backgroundColor: "#18181B",
    borderRadius: 14,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },
  primaryText: { color: "#FAFAFA", fontWeight: "700" },
});
