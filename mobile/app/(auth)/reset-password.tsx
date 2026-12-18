import { colors as palette, displayFace } from "../../src/theme";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { API_URL } from "../../src/api";
import { SafeAreaView } from "react-native-safe-area-context";

export default function ResetPassword() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const submit = async () => {
    setSubmitted(true);
    setError("");
    setMessage("");
    if (!token || password.length < 8)
      return setError(
        "Use a valid reset link and a password with at least 8 characters.",
      );
    try {
      const response = await fetch(`${API_URL}/auth/reset-password`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.message || "Unable to reset password.");
      setMessage(body.message || "Password reset successfully.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to reset password.");
    }
  };
  return (
    <SafeAreaView style={s.safeArea}>
      <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={s.card}>
        <Text style={s.eyebrow}>ACCOUNT SECURITY</Text>
        <Text style={s.title}>Choose a new password</Text>
        <Text style={s.copy}>
          Use at least 8 characters for your new password.
        </Text>
        <View style={s.passwordRow}>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Enter your new password"
            placeholderTextColor={palette.textSubtle}
            secureTextEntry={!showPassword}
            style={[s.input, s.passwordInput, submitted && password.length < 8 && s.inputError]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showPassword ? "Hide password" : "Show password"}
            onPress={() => setShowPassword((value) => !value)}
            style={s.passwordToggle}
          >
            <Text style={s.passwordToggleText}>{showPassword ? "Hide" : "Show"}</Text>
          </Pressable>
        </View>
        <Pressable style={s.primary} onPress={() => void submit()}>
          <Text style={s.primaryText}>Save new password</Text>
        </Pressable>
        {message ? <Text style={s.success}>{message}</Text> : null}
        {error ? <Text style={s.error}>{error}</Text> : null}
        <Pressable onPress={() => router.replace("/(auth)/login")}>
          <Text style={s.link}>Back to sign in</Text>
        </Pressable>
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
  passwordRow: { position: "relative", justifyContent: "center" },
  passwordInput: { paddingRight: 62 },
  passwordToggle: { position: "absolute", right: 12, padding: 6 },
  passwordToggleText: { color: palette.accentDark, fontWeight: "700", fontSize: 12 },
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
