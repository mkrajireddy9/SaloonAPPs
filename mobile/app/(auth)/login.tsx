import { Link, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useIdTokenAuthRequest } from "expo-auth-session/providers/google";
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Linking,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { API_URL, getUserLocation, setSession, setUserLocation } from "../../src/api";
import * as Location from "expo-location";
import { SafeAreaView } from "react-native-safe-area-context";
import { useToast } from "../../src/components/ToastProvider";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function Login() {
  const { showToast } = useToast();
  const [role, setRole] = useState<"user" | "admin" | "platform_admin">("user");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState(__DEV__ ? "test@example.com" : "");
  const [password, setPassword] = useState(__DEV__ ? "test" : "");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [tenantCode, setTenantCode] = useState(__DEV__ ? "test" : "");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const googleClientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || "not-configured.apps.googleusercontent.com";
  const googleConfigured = Boolean(process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID);
  const [googleRequest, googleResponse, promptGoogleAsync] = useIdTokenAuthRequest({
    clientId: googleClientId,
    selectAccount: true,
    scopes: ["openid", "profile", "email"],
  });
  const [locationPrompt, setLocationPrompt] = useState<{
    title: string;
    message: string;
    action: "request" | "settings";
  } | null>(null);
  const heroOpacity = useRef(new Animated.Value(0)).current;
  const heroOffset = useRef(new Animated.Value(18)).current;
  const formOpacity = useRef(new Animated.Value(0)).current;
  const formOffset = useRef(new Animated.Value(12)).current;
  const otpTransition = useRef(new Animated.Value(0)).current;
  const buttonScale = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.stagger(110, [
      Animated.parallel([
        Animated.timing(heroOpacity, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(heroOffset, { toValue: 0, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(formOpacity, { toValue: 1, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(formOffset, { toValue: 0, duration: 500, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]),
    ]).start();
  }, [formOpacity, formOffset, heroOffset, heroOpacity]);

  useEffect(() => {
    Animated.timing(otpTransition, {
      toValue: otpSent ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [otpSent, otpTransition]);
  useEffect(() => {
    if (!googleResponse) return;
    if (googleResponse.type !== "success") {
      setBusy(false);
      return;
    }
    const response = googleResponse as any;
    const credential = response.params?.id_token || response.authentication?.idToken;
    if (!credential) {
      setBusy(false);
      showToast({ type: "error", message: "Google sign-in did not return a valid account token." });
      return;
    }
    void completeGoogleLogin(credential);
  }, [googleResponse]);
  const selectRole = (nextRole: "user" | "admin" | "platform_admin") => {
    setRole(nextRole);
    setOtpSent(false);
    setOtp("");
    setSubmitted(false);
  };
  const captureUserLocation = async () => {
    if (await getUserLocation()) return;
    setLocationPrompt({
      title: "Find salons near you",
      message: "Allow Halo to use your location so we can show salons and services close to you.",
      action: "request",
    });
  };
  const requestLocationAccess = async () => {
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      let permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== Location.PermissionStatus.GRANTED) {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (!servicesEnabled || permission.status !== Location.PermissionStatus.GRANTED) {
        setLocationPrompt({
          title: "Turn on location",
          message: "Halo uses your current location to show salons near you. Please enable location access in Settings.",
          action: "settings",
        });
        return;
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      await setUserLocation({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
    } catch {
      setLocationPrompt({
        title: "Location unavailable",
        message: "Please turn on location services in Settings so Halo can show nearby salons.",
        action: "settings",
      });
    }
  };
  const completeGoogleLogin = async (credential: string) => {
    try {
      const response = await fetch(`${API_URL}/auth/google`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ credential, role: "admin", tenantCode: tenantCode.trim() }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(Array.isArray(body.message) ? body.message.join(" ") : body.message || "Unable to sign in with Google.");
      if (body.pendingApproval) {
        showToast({ type: "info", message: body.message || "Your admin access is waiting for approval." });
        return;
      }
      await setSession(body.accessToken, body.refreshToken);
      router.replace("/admin");
    } catch (e) {
      showToast({ type: "error", message: e instanceof Error ? e.message : "Unable to sign in with Google." });
    } finally {
      setBusy(false);
    }
  };
  const startGoogleSignIn = async () => {
    if (!tenantCode.trim()) {
      setSubmitted(true);
      showToast({ type: "warning", message: "Enter the salon tenant code to continue as admin." });
      return;
    }
    if (!googleConfigured || !googleRequest) {
      showToast({ type: "error", message: "Google sign-in is not configured for this app yet." });
      return;
    }
    setBusy(true);
    try {
      const result = await promptGoogleAsync();
      if (result.type !== "success") setBusy(false);
    } catch (e) {
      setBusy(false);
      showToast({ type: "error", message: e instanceof Error ? e.message : "Unable to open Google sign-in." });
    }
  };
  const submit = async () => {
    setSubmitted(true);
    const indiaPhone = `+91${phone.replace(/\D/g, "")}`;
    if ((role === "user" ? !/^\d{10}$/.test(phone) : !email.trim()) || (role === "user" ? (otpSent ? !/^\d{4,10}$/.test(otp) : false) : !password)) {
      const message = role === "user"
        ? otpSent ? "Enter the SMS code." : "Enter your 10-digit mobile number."
        : role === "platform_admin" ? "Enter the platform admin email and password." : "Enter your admin email and password.";
      showToast({ type: "warning", message });
      return;
    }
    if (role === "user" && !otpSent) {
      setBusy(true);
      try {
        const response = await fetch(`${API_URL}/auth/user/request-otp`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ phone: indiaPhone }),
        });
        const body = await response.json();
        if (!response.ok)
          throw new Error(Array.isArray(body.message) ? body.message.join(" ") : body.message || "Unable to send login code.");
        setOtpSent(true);
        showToast({ type: "success", message: "Login code sent by SMS." });
      } catch (e) {
        showToast({ type: "error", message: e instanceof Error ? e.message : "Unable to send login code." });
      } finally {
        setBusy(false);
      }
      return;
    }
    if (role === "admin" && !tenantCode.trim()) {
      const message = "Enter the salon tenant code to continue as admin.";
      showToast({ type: "warning", message });
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`${API_URL}${role === "user" ? "/auth/user/verify-otp" : "/auth/login"}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...(role === "user" ? { phone: indiaPhone } : { email: email.trim() }),
          ...(role === "user" ? { code: otp } : { password, role }),
          ...(role !== "user" ? { role } : {}),
          tenantCode: role === "admin" ? tenantCode.trim() : undefined,
        }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(
          Array.isArray(body.message)
            ? body.message.join(" ")
            : body.message || "Unable to sign in.",
        );
      await setSession(body.accessToken, body.refreshToken);
      if (body.user?.role === "user") {
        await captureUserLocation();
      }
      router.replace(body.user?.role === "user" ? "/(tabs)/directory" : "/admin");
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unable to sign in.";
      showToast({ type: "error", message });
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
          <Animated.View style={[s.hero, { opacity: heroOpacity, transform: [{ translateY: heroOffset }] }]}>
            <Text style={s.mark}>h</Text>
            <Text style={s.brand}>halo</Text>
            <Text style={s.heroTitle}>
              A better conversation{`\n`}starts here.
            </Text>
          </Animated.View>
          <Animated.View style={[s.formSurface, { opacity: formOpacity, transform: [{ translateY: formOffset }] }]}>
          <Text style={s.eyebrow}>{role === "user" ? "WELCOME TO HALO" : role === "platform_admin" ? "PLATFORM OPERATIONS" : "SALON TEAM"}</Text>
          <Text style={s.title}>{role === "user" ? "Welcome to halo" : role === "platform_admin" ? "Platform admin sign in" : "Admin sign in"}</Text>
          <Text style={s.copy}>
            {role === "user"
              ? "Choose a salon, request a visit, and keep your hair story close."
              : role === "platform_admin" ? "Manage salons, platform access, and workspace approvals." : "Manage your salon, appointments, and customer relationships."}
          </Text>
          {role === "admin" && (
            <>
              <Text style={s.label}>Salon tenant code</Text>
              <TextInput
                value={tenantCode}
                onChangeText={setTenantCode}
                placeholder="Enter your salon tenant code"
                autoCapitalize="none"
                autoCorrect={false}
                style={[s.input, submitted && !tenantCode.trim() && s.inputError]}
              />
            </>
          )}
          {role === "user" ? <>
            <Text style={s.label}>Mobile number</Text>
            <View style={[s.phoneRow, submitted && !/^\d{10}$/.test(phone) && s.inputError]}>
              <Text style={s.countryCode}>+91</Text>
              <TextInput
                value={phone}
                onChangeText={(value) => setPhone(value.replace(/\D/g, "").slice(0, 10))}
                placeholder="Enter your mobile number"
                autoCapitalize="none"
                keyboardType="phone-pad"
                maxLength={10}
                style={s.phoneInput}
              />
            </View>
          </> : null}
          {role === "user" && otpSent ? (
            <Animated.View style={{ opacity: otpTransition, transform: [{ translateY: otpTransition.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }] }}>
              <Text style={s.label}>Login code</Text>
              <TextInput
                value={otp}
                onChangeText={(value) => setOtp(value.replace(/\D/g, "").slice(0, 6))}
                placeholder="SMS code"
                keyboardType="number-pad"
                maxLength={6}
                autoFocus
                style={[s.input, submitted && !/^\d{4,10}$/.test(otp) && s.inputError]}
              />
              <Pressable onPress={() => { setOtpSent(false); setOtp(""); }}>
                <Text style={s.link}>Use a different number or resend code</Text>
              </Pressable>
            </Animated.View>
          ) : null}
          {role === "user" ? <AnimatedPressable
            disabled={busy}
            style={[s.primary, { transform: [{ scale: buttonScale }] }]}
            onPressIn={() => Animated.spring(buttonScale, { toValue: 0.97, useNativeDriver: true, speed: 24, bounciness: 4 }).start()}
            onPressOut={() => Animated.spring(buttonScale, { toValue: 1, useNativeDriver: true, speed: 20, bounciness: 5 }).start()}
            onPress={() => void submit()}
          >
            {busy ? <ActivityIndicator color="#FAFAFA" /> : <><Text style={s.primaryText}>{otpSent ? "Verify code" : "Send login code"}</Text><Ionicons name="arrow-forward" size={18} color="#C8A26A" /></>}
          </AnimatedPressable> : (
            <>
              {role === "admin" && !tenantCode.trim() ? (
                <View style={s.adminHint}>
                  <Ionicons name="key-outline" size={18} color="#9A743E" />
                  <Text style={s.adminHintText}>Enter your salon tenant code to unlock admin sign in.</Text>
                </View>
              ) : (
                <Animated.View style={{ opacity: formOpacity }}>
                  <Text style={s.label}>{role === "platform_admin" ? "Platform admin email" : "Admin email"}</Text>
                  <TextInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder={role === "platform_admin" ? "Enter your platform email" : "Enter your admin email"}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    style={[s.input, submitted && !email.trim() && s.inputError]}
                  />
                  <Text style={s.label}>Password</Text>
                  <View style={s.passwordRow}>
                    <TextInput
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Enter your password"
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[s.input, s.passwordInput, submitted && !password && s.inputError]}
                    />
                    <Pressable style={s.passwordToggle} onPress={() => setShowPassword((value) => !value)}>
                      <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={19} color="#9A743E" />
                    </Pressable>
                  </View>
                  <Pressable disabled={busy} style={s.primary} onPress={() => void submit()}>
                    {busy ? <ActivityIndicator color="#FAFAFA" /> : <><Text style={s.primaryText}>{role === "platform_admin" ? "Open platform workspace" : "Sign in as admin"}</Text><Ionicons name="arrow-forward" size={18} color="#C8A26A" /></>}
                  </Pressable>
                </Animated.View>
              )}
            </>
          )}
          {role === "user" ? (
            <>
              <Text style={s.helperText}>New customers can sign in with their mobile number.</Text>
              <Pressable style={s.roleSwitch} onPress={() => selectRole("admin")}>
                <View style={s.roleSwitchIcon}><Ionicons name="storefront-outline" size={18} color="#9A743E" /></View>
                <View style={s.roleSwitchCopy}><Text style={s.roleSwitchTitle}>Salon team</Text><Text style={s.roleSwitchDescription}>Sign in to manage your salon</Text></View>
                <Ionicons name="chevron-forward" size={17} color="#A1A1AA" />
              </Pressable>
              <Pressable style={s.platformSwitch} onPress={() => selectRole("platform_admin")}>
                <View style={s.platformSwitchIcon}><Ionicons name="shield-checkmark-outline" size={18} color="#C8A26A" /></View>
                <View style={s.roleSwitchCopy}><Text style={s.platformSwitchTitle}>Platform admin</Text><Text style={s.platformSwitchDescription}>Restricted Halo operations workspace</Text></View>
                <Ionicons name="chevron-forward" size={17} color="#A1A1AA" />
              </Pressable>
            </>
          ) : role === "admin" ? (
            <Pressable style={s.roleSwitch} onPress={() => selectRole("user")}>
              <View style={s.roleSwitchIcon}><Ionicons name="person-outline" size={18} color="#9A743E" /></View>
              <View style={s.roleSwitchCopy}><Text style={s.roleSwitchTitle}>Customer sign in</Text><Text style={s.roleSwitchDescription}>Book and manage salon visits</Text></View>
              <Ionicons name="chevron-forward" size={17} color="#A1A1AA" />
            </Pressable>
          ) : (
            <>
              <Pressable style={s.roleSwitch} onPress={() => selectRole("user")}>
                <View style={s.roleSwitchIcon}><Ionicons name="person-outline" size={18} color="#9A743E" /></View>
                <View style={s.roleSwitchCopy}><Text style={s.roleSwitchTitle}>Customer sign in</Text><Text style={s.roleSwitchDescription}>Book and manage salon visits</Text></View>
                <Ionicons name="chevron-forward" size={17} color="#A1A1AA" />
              </Pressable>
              <Pressable style={s.roleSwitch} onPress={() => selectRole("admin")}>
                <View style={s.roleSwitchIcon}><Ionicons name="storefront-outline" size={18} color="#9A743E" /></View>
                <View style={s.roleSwitchCopy}><Text style={s.roleSwitchTitle}>Salon team sign in</Text><Text style={s.roleSwitchDescription}>Manage one salon workspace</Text></View>
                <Ionicons name="chevron-forward" size={17} color="#A1A1AA" />
              </Pressable>
            </>
          )}
          </Animated.View>
        </ScrollView>
        <Modal
          visible={Boolean(locationPrompt)}
          transparent
          animationType="fade"
          onRequestClose={() => setLocationPrompt(null)}
        >
          <View style={s.modalBackdrop}>
            <View style={s.locationCard}>
              <View style={s.locationIcon}>
                <Ionicons name="location" size={24} color="#C8A26A" />
              </View>
              <Text style={s.locationEyebrow}>NEARBY SALONS</Text>
              <Text style={s.locationTitle}>{locationPrompt?.title}</Text>
              <Text style={s.locationMessage}>{locationPrompt?.message}</Text>
              <Pressable style={s.locationPrimary} onPress={() => {
                const action = locationPrompt?.action;
                setLocationPrompt(null);
                if (action === "request") void requestLocationAccess();
                else void Linking.openSettings();
              }}>
                <Ionicons name={locationPrompt?.action === "request" ? "location-outline" : "settings-outline"} size={17} color="#FAFAFA" />
                <Text style={s.locationPrimaryText}>{locationPrompt?.action === "request" ? "Allow location" : "Open Settings"}</Text>
              </Pressable>
              <Pressable style={s.locationSecondary} onPress={() => setLocationPrompt(null)}>
                <Text style={s.locationSecondaryText}>Not now</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#F8F7F4" },
  screen: { flex: 1, backgroundColor: "#F8F7F4" },
  content: { padding: 18, paddingBottom: 36 },
  hero: {
    backgroundColor: "#18181B",
    borderRadius: 26,
    padding: 24,
    minHeight: 220,
    justifyContent: "space-between",
    marginBottom: 16,
    shadowColor: "#18181B",
    shadowOpacity: 0.14,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  mark: {
    color: "#C8A26A",
    borderWidth: 1.5,
    borderColor: "#C8A26A",
    borderRadius: 14,
    width: 42,
    height: 42,
    textAlign: "center",
    paddingTop: 5,
    fontSize: 24,
    fontWeight: "700",
  },
  brand: { color: "#FAFAFA", fontSize: 18, fontWeight: "700", letterSpacing: 1.2, marginTop: 12 },
  heroTitle: { color: "#FAFAFA", fontSize: 30, lineHeight: 36, fontWeight: "800", letterSpacing: -0.6, marginTop: 8 },
  eyebrow: {
    color: "#9A743E",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.6,
  },
  formSurface: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E6E3DC", borderRadius: 24, padding: 20, shadowColor: "#18181B", shadowOpacity: 0.05, shadowRadius: 14, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  title: { color: "#18181B", fontSize: 26, fontWeight: "800", letterSpacing: -0.4, marginTop: 6 },
  copy: { color: "#71717A", fontSize: 14, lineHeight: 20, marginTop: 6, marginBottom: 18 },
  roles: { flexDirection: "row", gap: 10, marginTop: 4, marginBottom: 8 },
  role: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#E6E3DC",
    borderRadius: 14,
    padding: 12,
    backgroundColor: "#FFFFFF",
  },
  selected: { borderColor: "#18181B", backgroundColor: "#FAF3E8" },
  roleTitle: { color: "#18181B", fontWeight: "700" },
  roleCopy: { color: "#71717A", fontSize: 11, marginTop: 4 },
  label: {
    color: "#18181B",
    fontWeight: "700",
    fontSize: 12,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: "#F8F7F4",
    borderColor: "#E6E3DC",
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    color: "#18181B",
    fontSize: 14,
  },
  phoneRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8F7F4",
    borderColor: "#E6E3DC",
    borderWidth: 1,
    borderRadius: 14,
  },
  countryCode: {
    color: "#18181B",
    fontWeight: "700",
    paddingLeft: 14,
  },
  phoneInput: {
    flex: 1,
    padding: 14,
    color: "#18181B",
    fontSize: 14,
  },
  inputError: { borderColor: "#B53D32", backgroundColor: "#FCECEB" },
  passwordRow: { position: "relative", justifyContent: "center" },
  passwordInput: { paddingRight: 62 },
  passwordToggle: { position: "absolute", right: 12, padding: 6 },
  passwordToggleText: { color: "#9A743E", fontWeight: "700", fontSize: 12 },
  primary: {
    backgroundColor: "#18181B",
    borderRadius: 14,
    minHeight: 52,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },
  primaryText: { color: "#FAFAFA", fontWeight: "700", fontSize: 14 },
  google: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E6E3DC",
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 50,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
  },
  googleText: { color: "#18181B", fontWeight: "700" },
  adminHint: { flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: "#FAF3E8", borderWidth: 1, borderColor: "#EAD8BC", borderRadius: 14, padding: 12, marginTop: 14 },
  adminHintText: { flex: 1, color: "#52525B", fontSize: 12, lineHeight: 18 },
  error: { color: "#B53D32", textAlign: "center", marginTop: 12 },
  link: {
    color: "#9A743E",
    textAlign: "center",
    marginTop: 16,
    fontWeight: "700",
    fontSize: 13,
  },
  helperText: { color: "#71717A", textAlign: "center", marginTop: 16, fontSize: 12, lineHeight: 18 },
  roleSwitch: { minHeight: 60, flexDirection: "row", alignItems: "center", backgroundColor: "#F8F7F4", borderWidth: 1, borderColor: "#E6E3DC", borderRadius: 16, paddingHorizontal: 12, marginTop: 16 },
  roleSwitchIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: "#FAF3E8", borderWidth: 1, borderColor: "#EAD8BC", alignItems: "center", justifyContent: "center", marginRight: 12 },
  roleSwitchCopy: { flex: 1 },
  roleSwitchTitle: { color: "#18181B", fontSize: 13, fontWeight: "700" },
  roleSwitchDescription: { color: "#71717A", fontSize: 11, marginTop: 2 },
  platformSwitch: { minHeight: 60, flexDirection: "row", alignItems: "center", backgroundColor: "#18181B", borderWidth: 1, borderColor: "#18181B", borderRadius: 16, paddingHorizontal: 12, marginTop: 10 },
  platformSwitchIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(200,162,106,0.18)", alignItems: "center", justifyContent: "center", marginRight: 12 },
  platformSwitchTitle: { color: "#FAFAFA", fontSize: 13, fontWeight: "700" },
  platformSwitchDescription: { color: "#D4D4D8", fontSize: 11, marginTop: 2 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(24, 24, 27, 0.56)",
    justifyContent: "center",
    padding: 24,
  },
  locationCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: "#E6E3DC",
    shadowColor: "#18181B",
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  locationIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: "#18181B",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  locationEyebrow: {
    color: "#9A743E",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  locationTitle: {
    color: "#18181B",
    fontSize: 24,
    fontWeight: "800",
    marginTop: 6,
  },
  locationMessage: {
    color: "#71717A",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    marginBottom: 22,
  },
  locationPrimary: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: "#18181B",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  locationPrimaryText: { color: "#FAFAFA", fontWeight: "700" },
  locationSecondary: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    marginTop: 8,
  },
  locationSecondaryText: { color: "#71717A", fontWeight: "700" },
});
