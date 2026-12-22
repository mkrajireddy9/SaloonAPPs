import { Platform, Pressable, Text } from "react-native";
import Constants from "expo-constants";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { API_URL, setSession } from "../api";
import { publicPost } from "../publicPost";
import { target, home } from "../target";
import { useToast } from "./ToastProvider";

export function GoogleCustomer() {
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const { showToast } = useToast();
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  useEffect(() => {
    if (webClientId && target.role === "user")
      void fetch(API_URL + "/auth/customer-options")
        .then((r) => r.json())
        .then((x) => setEnabled(x.google === true))
        .catch(() => {});
  }, []);
  if (
    !enabled ||
    !webClientId ||
    Platform.OS === "web" ||
    Constants.executionEnvironment === "storeClient" ||
    (Platform.OS === "ios" && !iosClientId)
  )
    return null;
  async function login() {
    setBusy(true);
    try {
      const { GoogleSignin, isSuccessResponse } =
        require("@react-native-google-signin/google-signin") as typeof import("@react-native-google-signin/google-signin");
      GoogleSignin.configure({ webClientId, iosClientId });
      if (Platform.OS === "android") await GoogleSignin.hasPlayServices();
      if (GoogleSignin.hasPreviousSignIn()) await GoogleSignin.signOut();
      const result = await GoogleSignin.signIn();
      if (!isSuccessResponse(result)) return;
      if (!result.data.idToken) throw Error();
      const session = await publicPost<{
        accessToken: string;
        refreshToken: string;
        user: { role: string };
      }>("/auth/google", { credential: result.data.idToken, role: "user" });
      target.checkRole(session.user.role);
      await setSession(session.accessToken, session.refreshToken);
      router.replace(home);
    } catch {
      showToast({
        type: "error",
        message: "Google sign-in unavailable. Try email.",
      });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={login}
      style={{
        backgroundColor: "white",
        borderWidth: 1,
        borderColor: "#cac6bd",
        borderRadius: 12,
        padding: 14,
        marginVertical: 10,
      }}
    >
      <Text style={{ textAlign: "center", fontWeight: "600", color: "#222" }}>
        {busy ? "Signing in…" : "Continue with Google"}
      </Text>
    </Pressable>
  );
}
