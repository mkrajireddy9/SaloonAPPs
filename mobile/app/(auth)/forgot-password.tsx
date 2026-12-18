import { colors as palette, displayFace } from "../../src/theme";
import { Link } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { API_URL } from "../../src/api";
import { SafeAreaView } from "react-native-safe-area-context";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const submit = async () => {
    setSubmitted(true);
    setMessage("");
    setError("");
    if (!email.trim()) {
      setError("Enter your email address.");
      return;
    }
    try {
      const response = await fetch(`${API_URL}/auth/forgot-password`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message || "Unable to send reset instructions.");
      setMessage(
        body.message ||
          "If the account exists, reset instructions have been sent.",
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to send reset instructions.",
      );
    }
  };
  return (
    <SafeAreaView style={s.safeArea}>
      <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={s.card}>
          <Text style={s.eyebrow}>ACCOUNT SECURITY</Text>
          <Text style={s.title}>Reset your password</Text>
          <Text style={s.copy}>
            Enter your email and we will send a reset link if an account exists.
          </Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Enter your email address"
            placeholderTextColor={palette.textSubtle}
            autoCapitalize="none"
            keyboardType="email-address"
            style={[s.input, submitted && !email.trim() && s.inputError]}
          />
          <Pressable style={s.primary} onPress={() => void submit()}>
            <Text style={s.primaryText}>Send reset link</Text>
          </Pressable>
          {message ? <Text style={s.success}>{message}</Text> : null}
          {error ? <Text style={s.error}>{error}</Text> : null}
          <Link href="/(auth)/login" style={s.link}>
            Back to sign in
          </Link>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  screen: { flex: 1, backgroundColor: palette.background },
  content: { padding: 18, paddingTop: 28, paddingBottom: 40 },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 22,
  },
  eyebrow: {
    color: palette.accentDark,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.6,
  },
  title: { color: palette.text, fontSize: 27, ...displayFace, marginTop: 10 },
  copy: { color: palette.textMuted, lineHeight: 20, marginVertical: 14 },
  input: {
    backgroundColor: palette.background,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 13,
    padding: 14,
    color: palette.text,
  },
  inputError: { borderColor: "#B53D32", backgroundColor: "#FCECEB" },
  primary: {
    backgroundColor: palette.text,
    borderRadius: 14,
    minHeight: 52,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  primaryText: { color: palette.textOnDark, fontWeight: "700" },
  success: { color: "#1F6E50", marginTop: 14 },
  error: { color: "#B53D32", marginTop: 14 },
  link: {
    color: palette.accentDark,
    textAlign: "center",
    marginTop: 22,
    fontWeight: "700",
  },
});
