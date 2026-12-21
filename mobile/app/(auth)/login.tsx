import { colors, displayFace, radius, spacing } from "../../src/theme";
import {Linking as BrowserLink} from "react-native"
import { publicPost } from "../../src/publicPost";
import { home, target } from "../../src/target";
import { signIn } from "../../../halo-app";
import { Link, router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { setSession } from "../../src/api";
import { SafeAreaView } from "react-native-safe-area-context";
import { useToast } from "../../src/components/ToastProvider";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const DEV_DEMO_CREDENTIALS = {
  admin: {
    tenantCode: process.env.EXPO_PUBLIC_DEMO_TENANT || "test",
    email: "test@example.com",
    password: "test",
  },
  platform_admin: {
    email: "platform@example.com",
    password: "test",
  },
} as const;

export default function Login() {
  const { showToast } = useToast();
  const role = target.role;
  const page = signIn[role];
  const demo = __DEV__ && process.env.EXPO_PUBLIC_DEMO_MODE === "true" && role !== "user"
    ? DEV_DEMO_CREDENTIALS[role] : undefined;
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState<string>(demo?.email ?? "");
  const [challenge,setChallenge]=useState(false);const [loginCode,setLoginCode]=useState("");
  const [password, setPassword] = useState<string>(demo?.password ?? "");
  const [otp, setOtp] = useState("");
  const [resending, setResending] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [tenantCode, setTenantCode] = useState(demo && role === "admin" ? DEV_DEMO_CREDENTIALS.admin.tenantCode : "");
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(n => Math.max(n - 1, 0)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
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
  const fillDemoCredentials = () => {
    if (role === "admin") {
      setTenantCode(DEV_DEMO_CREDENTIALS.admin.tenantCode);
      setEmail(DEV_DEMO_CREDENTIALS.admin.email);
      setPassword(DEV_DEMO_CREDENTIALS.admin.password);
      showToast({ type: "info", message: "Filled demo Salon Admin credentials." });
    } else if (role === "platform_admin") {
      setEmail(DEV_DEMO_CREDENTIALS.platform_admin.email);
      setPassword(DEV_DEMO_CREDENTIALS.platform_admin.password);
      showToast({ type: "info", message: "Filled demo Platform Admin credentials." });
    }
  };
  async function sendCode() {
    if (busy || cooldown) return;
    setBusy(true);
    try {
      await publicPost("/auth/user/request-otp", { phone: "+91" + phone });
      setCooldown(30);
      setOtp("");
      setSubmitted(false);
      setOtpSent(true);
      showToast({ type: "success", message: "Login code sent by SMS." });
    } catch (e) {
      showToast({ type: "error", message: e instanceof Error ? e.message : "Unable to send login code." });
    } finally { setBusy(false); }
  }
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
    if (role === "user" && !otpSent) return sendCode();
    if (role === "admin" && !tenantCode.trim()) {
      const message = "Enter the salon tenant code to continue as admin.";
      showToast({ type: "warning", message });
      return;
    }
    setBusy(true);
    try {
      const body = await publicPost<{secondStep?:boolean;accessToken: string; refreshToken: string; user: {role: string}}>(
        role === "user" ? "/auth/user/verify-otp" : "/auth/login",
        role === "user" ? { phone: indiaPhone, code: otp } : {
          email: email.trim(), password, role,loginCode:loginCode||undefined,
          tenantCode: role === "admin" ? tenantCode.trim() : undefined,
        },
      );
      if(body.secondStep){setChallenge(true);return}
      target.checkRole(body.user?.role);
      await setSession(body.accessToken, body.refreshToken);
      router.replace(home);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Unable to sign in.";
      showToast({ type: "error", message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={s.safeArea}>
      <View style={s.screen}>
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <Animated.View style={[s.hero, { opacity: heroOpacity, transform: [{ translateY: heroOffset }] }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Text accessible={false} style={s.mark}>H</Text>
              <Text style={s.brand}>{target.name}</Text>
            </View>
            <Text style={s.heroTitle}>{page.headline}</Text>
          </Animated.View>
          <Animated.View style={[s.formSurface, { opacity: formOpacity, transform: [{ translateY: formOffset }] }]}>
          <Text style={s.eyebrow}>{page.label}</Text>
          <Text style={s.title}>{page.title}</Text>
          <Text style={s.copy}>
            {role === "user"
              ? "Enter your mobile number to get a sign-in code."
              : role === "platform_admin" ? "Manage salons, platform access, and workspace approvals." : "Manage your salon, appointments, and customer relationships."}
          </Text>
          {role === "admin" && (
            <>
              <Text style={s.label}>Salon code</Text>
              <TextInput
                value={tenantCode}
                onChangeText={setTenantCode}
                placeholder="Enter your salon code"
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
                editable={!otpSent && !busy}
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
                onChangeText={(value) => setOtp(value.replace(/\D/g, "").slice(0, 10))}
                placeholder="SMS code"
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="sms-otp"
                maxLength={10}
                autoFocus
                style={[s.input, submitted && !/^\d{4,10}$/.test(otp) && s.inputError]}
              />
              <Pressable disabled={busy || cooldown > 0} onPress={() => void sendCode()}>
                <Text style={s.link}>{cooldown ? `Resend code in ${cooldown}s` : "Resend code"}</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => { setOtpSent(false); setOtp(""); setCooldown(0); setSubmitted(false); }}>
                <Text style={s.link}>Use a different number</Text>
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
            {busy ? <ActivityIndicator color="#fff" /> : <><Text style={s.primaryText}>{otpSent ? "Verify code" : "Send login code"}</Text><Ionicons name="arrow-forward" size={18} color="#fff" /></>}
          </AnimatedPressable> : (
            <>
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
                  {challenge&&<><Text style={s.label}>Check your email for a six-digit code. Valid for 5 minutes.</Text><TextInput style={s.input} value={loginCode} onChangeText={setLoginCode} maxLength={6} textContentType="oneTimeCode" placeholder="Leave blank to resend" keyboardType="number-pad"/></>}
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
                      <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={19} color={page.color} />
                    </Pressable>
                  </View>
                  <Pressable disabled={busy} style={s.primary} onPress={() => void submit()}>
                    {busy ? <ActivityIndicator color="#fff" /> : <><Text style={s.primaryText}>{page.action}</Text><Ionicons name="arrow-forward" size={18} color="#fff" /></>}
                  </Pressable>
                  {demo ? (
                    <View style={s.demoBox}>
                      <View style={s.demoCopy}>
                        <Text style={s.demoEyebrow}>DEV DEMO CREDENTIALS</Text>
                        <Text style={s.demoText}>
                          {role === "admin"
                            ? `Code: ${DEV_DEMO_CREDENTIALS.admin.tenantCode} · ${DEV_DEMO_CREDENTIALS.admin.email} · ${DEV_DEMO_CREDENTIALS.admin.password}`
                            : `${DEV_DEMO_CREDENTIALS.platform_admin.email} · ${DEV_DEMO_CREDENTIALS.platform_admin.password}`}
                        </Text>
                      </View>
                      <Pressable style={s.demoFillButton} onPress={fillDemoCredentials}>
                        <Text style={s.demoFillText}>Fill</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </Animated.View>
              <Link style={s.helperText} href="/(auth)/forgot-password">Forgot password?</Link>
              {role === "admin" && <>
                <Link style={s.helperText} href="/(auth)/team">Staff sign in</Link>
                <Pressable onPress={()=>void BrowserLink.openURL((process.env.EXPO_PUBLIC_WEB_APP_URL||"http://localhost:5173")+"/pricing")}><Text style={s.helperText}>Plans &amp; demo</Text></Pressable>
                <Link style={s.helperText} href="/(auth)/register">Request salon access</Link>
                <Pressable disabled={resending} onPress={async () => {
                  if (!email.trim()) return showToast({ type: "warning", message: "Enter your admin email first." });
                  setResending(true);
                  try {
                    await publicPost("/auth/resend-verification", { email: email.trim() });
                    showToast({ type: "info", message: "Check your inbox for verification or your approved salon code." });
                  } catch { showToast({ type: "error", message: "Unable to send email. Please retry." }); }
                  finally { setResending(false); }
                }}><Text style={s.helperText}>Resend verification or salon code</Text></Pressable>
                <Link style={s.helperText} href="/(auth)/close-salon">Withdraw registration or delete account</Link>
              </>}
            </>
          )}
          {role === "user" && <Text style={s.helperText}>New customers can sign in with their mobile number.</Text>}
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 22 }}>
            <Link style={s.helperText} href="/privacy-policy">Privacy policy</Link>
            <Link style={s.helperText} href="/terms">Terms of use</Link>
          </View>
          </Animated.View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingBottom: 32 },
  hero: {
    backgroundColor: signIn[target.role].color,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: 16,
    justifyContent: "space-between",
    marginBottom: 16,
  },
  mark: {
    color: colors.accent,
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: 20,
    width: 36,
    height: 44,
    ...displayFace,
    textAlign: "center",
    paddingTop: 5,
    fontSize: 26,
  },
  brand: { color: colors.textOnDark, fontSize: 18, fontWeight: "600" },
  heroTitle: { ...(target.role === "user" ? displayFace : { fontWeight: "600" as const }), color: colors.textOnDark, fontSize: 26, lineHeight: 32 },
  eyebrow: {
    color: colors.accentDark,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  formSurface: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: spacing.xl },
  title: { color: colors.text, fontSize: 24, fontWeight: "700", marginTop: 8 },
  copy: { color: colors.textSecondary, lineHeight: 20, marginTop: 8, marginBottom: 18 },
  label: {
    color: colors.text,
    fontWeight: "700",
    fontSize: 12,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    minHeight: 48,
    padding: 14,
    color: colors.text,
  },
  phoneRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  countryCode: {
    color: colors.text,
    fontWeight: "700",
    paddingLeft: 14,
  },
  phoneInput: {
    flex: 1,
    padding: 14,
    color: colors.text,
  },
  inputError: { borderColor: colors.danger, backgroundColor: colors.dangerBg },
  passwordRow: { position: "relative", justifyContent: "center" },
  passwordInput: { paddingRight: 62 },
  passwordToggle: { position: "absolute", right: 4, padding: 13 },
  passwordToggleText: { color: signIn[target.role].color, fontWeight: "700", fontSize: 12 },
  primary: {
    backgroundColor: signIn[target.role].color,
    borderRadius: radius.md,
    minHeight: 54,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 22,
  },
  primaryText: { color: "#fff", fontWeight: "700" },
  demoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    marginTop: 14,
  },
  demoCopy: { flex: 1, minWidth: 0 },
  demoEyebrow: { color: colors.accentDark, fontSize: 9, fontWeight: "800", letterSpacing: 1.1 },
  demoText: { color: colors.text, fontSize: 11, fontWeight: "600", marginTop: 3 },
  demoFillButton: {
    backgroundColor: colors.text,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  demoFillText: { color: colors.accent, fontSize: 11, fontWeight: "800" },
  error: { color: signIn[target.role].color, textAlign: "center", marginTop: 12 },
  link: {
    color: signIn[target.role].color,
    textAlign: "center",
    marginTop: 18,
    fontWeight: "700",
  },
  helperText: { color: colors.textSecondary, textAlign: "center", marginTop: 17, fontSize: 12, lineHeight: 18 },

});
