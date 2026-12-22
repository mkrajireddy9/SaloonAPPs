import { target } from "../src/target";
import { Stack, useRouter, useSegments } from "expo-router";
import * as Notifications from "expo-notifications";
import { useEffect, useRef, useState } from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ToastProvider } from "../src/components/ToastProvider";
import { ActivityIndicator, AppState, Button, Platform, Text, View } from "react-native";
import { Features, useFeatureFlags } from "../src/features";
import { api, getAccessToken, signOut, subscribeToSession } from "../src/api";
import { registerForPushNotifications } from "../src/push";

export default function RootLayout() {
  const router = useRouter();
  const features = useFeatureFlags();
  const [offline, setOffline] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const segments = useSegments();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    let initializing = true;
    const unsubscribe = subscribeToSession(value => {
      initializing = false;
      setSignedIn(value);
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    async function restore() {
      setOffline(false);
      if (!await getAccessToken()) {
        if (initializing) setSignedIn(false);
        return;
      }
      const me = await api<{ role: string }>("/auth/me", { signal: controller.signal });
      if (!initializing) return;
      if (me.role !== target.role) return signOut();
      setSignedIn(true);
    }
    void restore().catch(() => {
      if (initializing) setOffline(true);
    }).finally(() => clearTimeout(timer));
    return () => {
      initializing = false;
      clearTimeout(timer);
      controller.abort();
      unsubscribe();
    };
  }, [attempt]);

  const registeredForToken = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    if (!signedIn || segments[0] === "(auth)") {
      registeredForToken.current = null;
      return;
    }
    const register = async () => {
      const token = await getAccessToken();
      if (!active || !token || registeredForToken.current === token) return;
      if (await registerForPushNotifications() && active) registeredForToken.current = token;
    };
    void register().catch(() => undefined);
    const listener = AppState.addEventListener("change", state => {
      if (state === "active"){registeredForToken.current=null;void register().catch(() => undefined);}
    });
    const refresh=Platform.OS==="web"?null:Notifications.addPushTokenListener(()=>{registeredForToken.current=null;void register().catch(()=>undefined)});
    return () => { active = false; listener.remove();refresh?.remove(); };
  }, [signedIn, segments[0]]);
  useEffect(() => {
    if (!signedIn || Platform.OS === "web") return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response) return;
      const url = response.notification.request.content.data?.url;
      if (url === "/(tabs)/appointments") {
        const id=response.notification.request.content.data?.appointmentId;
        if(typeof id==="string"&&/^[a-f0-9-]{36}$/i.test(id))router.navigate({pathname:target.role==="user"?"/(tabs)/appointments":"/admin",params:{focusBooking:id}});
      }
      Notifications.clearLastNotificationResponse();
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    open(Notifications.getLastNotificationResponse());
    return () => subscription.remove();
  }, [router, signedIn]);
  if (signedIn === null) return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", gap: 14 }}>
      {offline ? <>
        <Text>Unable to reach Halo. Check your connection.</Text>
        <Button title="Retry" onPress={() => setAttempt(value => value + 1)} />
        <Button title="Sign out" onPress={() => void signOut()} />
      </> : <ActivityIndicator accessibilityLabel="Opening Halo" />}
    </View>
  );
  return (
    <Features.Provider value={features}>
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
            <Stack.Protected guard={features.ai}>
              <Stack.Screen name="hairstyle" />
              <Stack.Screen name="ai-history" />
            </Stack.Protected>
            <Stack.Screen name="salon-details/[id]" />
          </Stack.Protected>
        </Stack>
      </ToastProvider>
    </SafeAreaProvider>
    </Features.Provider>
  );
}
