import { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { API_URL, setSession } from "../api";
import { publicPost } from "../publicPost";
import { target, home } from "../target";
import { useToast } from "./ToastProvider";

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

export function supportsGoogleCustomer() {
  return target.role === "user" && !!webClientId;
}

export function GoogleCustomer() {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const { showToast } = useToast();

  useEffect(() => {
    if (!supportsGoogleCustomer()) return;

    void fetch(API_URL + "/auth/customer-options")
      .then((r) => r.json())
      .then((x) => setEnabled(x.google === true))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!enabled || !webClientId) return;

    const w = window as any;

    const renderGoogleButton = () => {
      const container = document.getElementById("halo-google-signin");
      if (!container || !w.google?.accounts?.id) return;

      container.innerHTML = "";

      w.google.accounts.id.initialize({
        client_id: webClientId,
        callback: async (response: { credential?: string }) => {
          if (!response.credential || busy) return;

          setBusy(true);
          try {
            const session = await publicPost<{
              accessToken: string;
              refreshToken: string;
              user: { role: string };
            }>("/auth/google", {
              credential: response.credential,
              role: "user",
            });

            target.checkRole(session.user.role);
            await setSession(session.accessToken, session.refreshToken);
            router.replace(home);
          } catch {
            showToast({
              type: "error",
              message: "Google sign-in failed. Please try again.",
            });
          } finally {
            setBusy(false);
          }
        },
      });

      w.google.accounts.id.renderButton(container, {
        type: "standard",
        theme: "outline",
        size: "large",
        text: "continue_with",
        shape: "rectangular",
        width: 280,
      });
    };

    if (w.google?.accounts?.id) {
      renderGoogleButton();
      return;
    }

    let script = document.getElementById(
      "google-identity-services"
    ) as HTMLScriptElement | null;

    if (!script) {
      script = document.createElement("script");
      script.id = "google-identity-services";
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = renderGoogleButton;
      document.head.appendChild(script);
    } else {
      script.addEventListener("load", renderGoogleButton);
      return () => script?.removeEventListener("load", renderGoogleButton);
    }
  }, [enabled]);

  if (!supportsGoogleCustomer() || !enabled) return null;

  return (
    <View
      nativeID="halo-google-signin"
      style={{
        alignItems: "center",
        marginVertical: 10,
        opacity: busy ? 0.6 : 1,
      }}
    />
  );
}
