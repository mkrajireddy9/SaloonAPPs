import { colors as palette, displayFace } from "../../src/theme";
import { Link, router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { API_URL, setSession } from "../../src/api";
import { SafeAreaView } from "react-native-safe-area-context";

export default function Register() {
  const params = useLocalSearchParams<{ role?: "user" | "admin" }>();
  const [role, setRole] = useState<"user" | "admin">(
    params.role === "admin" ? "admin" : "user",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [salonName, setSalonName] = useState("");
  const [salonLocation, setSalonLocation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const submit = async () => {
    setSubmitted(true);
    setError("");
    setMessage("");
    if (!name.trim() || !email.trim() || password.length < 8)
      return setError(
        "Enter your name, email, and a password with at least 8 characters.",
      );
    if (
      role === "admin" &&
      (salonName.trim().length < 2 || salonLocation.trim().length < 2)
    )
      return setError("Enter the salon name and location for the admin request.");
    setBusy(true);
    try {
      const response = await fetch(`${API_URL}/auth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
          role,
          salonName: role === "admin" ? salonName.trim() : undefined,
          salonLocation: role === "admin" ? salonLocation.trim() : undefined,
        }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          Array.isArray(body.message)
            ? body.message.join(" ")
            : body.message || "Unable to create account.",
        );
      if (body.pendingApproval) {
        setMessage(
          body.message ||
            "Your admin request was submitted for platform approval.",
        );
        return;
      }
      await setSession(body.accessToken, body.refreshToken);
      router.replace("/(tabs)/directory");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to create account.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={s.safeArea}>
      <KeyboardAvoidingView
        style={s.screen}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
      >
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <View style={s.heroCard}>
            <Text style={s.heroEyebrow}>GET STARTED</Text>
            <Text style={s.title}>
              {role === "admin" ? "Request admin access" : "Create your guest account"}
            </Text>
            <Text style={s.copy}>
              {role === "admin"
                ? "Submit your salon details. The platform administrator must approve access before you can sign in."
                : "Your appointments, preferences, and salon history in one refined space."}
            </Text>
          </View>
          <View style={s.formCard}>
          <View style={s.roles}>
            <Pressable
              style={[s.role, role === "user" && s.selected]}
              onPress={() => setRole("user")}
            >
              <Text style={[s.roleTitle, role === "user" && s.roleTitleSelected]}>Guest</Text>
            </Pressable>
            <Pressable
              style={[s.role, role === "admin" && s.selected]}
              onPress={() => setRole("admin")}
            >
              <Text style={[s.roleTitle, role === "admin" && s.roleTitleSelected]}>Admin</Text>
            </Pressable>
          </View>
          <Text style={s.label}>Full name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Enter your full name"
            placeholderTextColor={palette.textSubtle}
            style={[s.input, submitted && !name.trim() && s.inputError]}
          />
          {role === "admin" ? (
            <>
              <Text style={s.label}>Salon name</Text>
              <TextInput
                value={salonName}
                onChangeText={setSalonName}
                placeholder="Enter your salon name"
                placeholderTextColor={palette.textSubtle}
                style={[s.input, submitted && !salonName.trim() && s.inputError]}
              />
              <Text style={s.label}>Salon location</Text>
              <TextInput
                value={salonLocation}
                onChangeText={setSalonLocation}
                placeholder="Enter your salon location"
                placeholderTextColor={palette.textSubtle}
                style={[s.input, submitted && !salonLocation.trim() && s.inputError]}
              />
            </>
          ) : null}
          <Text style={s.label}>Email address</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Enter your email address"
            placeholderTextColor={palette.textSubtle}
            autoCapitalize="none"
            keyboardType="email-address"
            style={[s.input, submitted && !email.trim() && s.inputError]}
          />
          <Text style={s.label}>Password</Text>
          <View style={s.passwordRow}>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Create a password (8+ characters)"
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
          <Pressable
            disabled={busy}
            style={s.primary}
            onPress={() => void submit()}
          >
            {busy ? (
              <ActivityIndicator color={palette.textOnDark} />
            ) : (
              <Text style={s.primaryText}>
                {role === "admin" ? "Request admin access" : "Create account"}
              </Text>
            )}
          </Pressable>
          {error ? <Text style={s.error}>{error}</Text> : null}
          {message ? <Text style={s.success}>{message}</Text> : null}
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
  content: { padding: 18, paddingTop: 20, paddingBottom: 40 },
  heroCard: {
    backgroundColor: palette.text,
    borderRadius: 24,
    padding: 22,
    marginBottom: 16,
  },
  heroEyebrow: {
    color: palette.accent,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.6,
  },
  title: { color: palette.textOnDark, fontSize: 27, ...displayFace, letterSpacing: -0.4, marginTop: 8 },
  copy: { color: palette.textMutedOnDark, fontSize: 13, lineHeight: 20, marginTop: 8 },
  formCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 20,
    shadowColor: palette.text,
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  roles: { flexDirection: "row", gap: 10, marginBottom: 8 },
  role: {
    flex: 1,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    padding: 12,
    alignItems: "center",
    backgroundColor: palette.background,
  },
  selected: { borderColor: palette.text, backgroundColor: palette.accentSoft },
  roleTitle: { color: palette.textSecondary, fontWeight: "700" },
  roleTitleSelected: { color: palette.text },
  label: {
    color: palette.text,
    fontWeight: "700",
    fontSize: 12,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: palette.background,
    borderColor: palette.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    color: palette.text,
    fontSize: 14,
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
    marginTop: 22,
  },
  primaryText: { color: palette.textOnDark, fontWeight: "700", fontSize: 14 },
  error: { color: "#B53D32", textAlign: "center", marginTop: 12 },
  success: { color: "#1F6E50", textAlign: "center", marginTop: 12 },
  link: {
    color: palette.accentDark,
    textAlign: "center",
    marginTop: 18,
    fontWeight: "700",
  },
});
