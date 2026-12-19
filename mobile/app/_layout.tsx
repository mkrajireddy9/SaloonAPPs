import { target } from "../src/target";
import { Stack, useRouter, useSegments } from "expo-router";
import * as Notifications from "expo-notifications";
import { useEffect, useRef, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ToastProvider } from "../src/components/ToastProvider";
import { getAccessToken, subscribeToSession } from "../src/api";
import { registerForPushNotifications } from "../src/push";

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let initializing = true;
    const unsubscribe = subscribeToSession(value => {
      initializing = false;
      setSignedIn(value);
    });
    void getAccessToken().then(token => {
      if (initializing) setSignedIn(Boolean(token));
    }).catch(() => {
      if (initializing) setSignedIn(false);
    });
    return () => {
      initializing = false;
      unsubscribe();
    };
  }, []);

  const registeredForToken = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    void getAccessToken().then((token) => {
      if (!active || !token || registeredForToken.current === token || segments[0] === "(auth)") return;
      registeredForToken.current = token;
      void registerForPushNotifications().catch(() => undefined);
    });
    return () => { active = false; };
  }, [segments]);
  useEffect(() => {
    if (!signedIn) return;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const url = response.notification.request.content.data?.url;
      if (typeof url === "string") router.push(target.role === "user" ? url as never : "/admin");
    });
    return () => subscription.remove();
  }, [router, signedIn]);
  if (signedIn === null) return null;
  return (
    <SafeAreaProvider>
      <ToastProvider>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="terms" />
          <Stack.Screen name="privacy-policy" />
          {/* Expo removes these routes from history when the session ends. */}
          <Stack.Protected guard={signedIn && target.role !== "user"}>
            <Stack.Screen name="admin" />
          </Stack.Protected>
          <Stack.Protected guard={signedIn && target.role === "user"}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="account" />
            <Stack.Screen name="rewards" />
            <Stack.Screen name="hairstyle" />
            <Stack.Screen name="ai-history" />
            <Stack.Screen name="salon-details/[id]" />
          </Stack.Protected>
        </Stack>
      </ToastProvider>
    </SafeAreaProvider>
  );
}
