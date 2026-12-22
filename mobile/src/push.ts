import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { api,savedPushToken,savePushToken } from "./api";

// Importing the SDK initializes its native token emitter, even before registration.
export const Notifications: typeof import("expo-notifications") | null =
  Platform.OS !== "web" && !isRunningInExpoGo() && Constants.executionEnvironment !== "storeClient"
    ? require("expo-notifications")
    : null;

Notifications?.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications() {
  if (!Notifications) return false;
  const preferences = await api<{ push?: boolean }>("/auth/preferences");
  if (preferences.push === false) return false;
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Default",
      importance: Notifications.AndroidImportance.MAX,
      sound: "default",
    });
  }
  const permissions = await Notifications.getPermissionsAsync();
  let status = permissions.status;
  if (status !== "granted") {
    status = (await Notifications.requestPermissionsAsync()).status;
  }
  if (status !== "granted") {
    const old=await savedPushToken();
    if(old)await api("/notifications/mobile/unregister",{method:"POST",body:JSON.stringify({expoPushToken:old})});
    return false;
  }
  const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
  if (!projectId) return false;
  const expoPushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  await api("/notifications/mobile/register", {
    method: "POST",
    body: JSON.stringify({ expoPushToken, deviceType: Platform.OS }),
  });
  const old=await savedPushToken();
  await savePushToken(expoPushToken);
  if(old&&old!==expoPushToken)await api("/notifications/mobile/unregister",{method:"POST",body:JSON.stringify({expoPushToken:old})});
  return true;
}
