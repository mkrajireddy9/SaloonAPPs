import * as NativeSecureStore from "expo-secure-store";
import { Platform } from "react-native";

const scope = process.env.EXPO_PUBLIC_HALO_APP || "customer";
const SecureStore = {
  getItemAsync: (key: string) =>
    Platform.OS === "web"
      ? Promise.resolve(globalThis.localStorage?.getItem(key) ?? null)
      : NativeSecureStore.getItemAsync(key),
  setItemAsync: (key: string, value: string) =>
    Platform.OS === "web"
      ? Promise.resolve(globalThis.localStorage?.setItem(key, value))
      : NativeSecureStore.setItemAsync(key, value),
  deleteItemAsync: (key: string) =>
    Platform.OS === "web"
      ? Promise.resolve(globalThis.localStorage?.removeItem(key))
      : NativeSecureStore.deleteItemAsync(key),
};

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000"
).replace(/\/$/, "");

export type UserLocation = { latitude: number; longitude: number };

export async function getAccessToken() {
  return SecureStore.getItemAsync(`halo-${scope}-access-token`);
}
const sessionListeners = new Set<(signedIn: boolean) => void>();

export function subscribeToSession(listener: (signedIn: boolean) => void) {
  sessionListeners.add(listener);
  return () => { sessionListeners.delete(listener); };
}

// Keep a late refresh from overwriting a logout or a new login.
let sessionVersion = 0;
let pendingWrite = Promise.resolve();
function updateStorage(write: () => Promise<void>) {
  const result = pendingWrite.then(write);
  pendingWrite = result.catch(() => undefined);
  return result;
}

function saveTokens(accessToken: string, refreshToken?: string) {
  return updateStorage(async () => {
    await SecureStore.setItemAsync(`halo-${scope}-access-token`, accessToken);
    if (refreshToken)
      await SecureStore.setItemAsync(`halo-${scope}-refresh-token`, refreshToken);
  });
}

export function setSession(accessToken: string, refreshToken?: string) {
  sessionVersion++;
  return saveTokens(accessToken, refreshToken).then(() => {
    sessionListeners.forEach(listener => listener(true));
  });
}
export async function setUserLocation(location: UserLocation) {
  await SecureStore.setItemAsync(`halo-${scope}-user-location`, JSON.stringify(location));
}
export async function getUserLocation(): Promise<UserLocation | null> {
  const value = await SecureStore.getItemAsync(`halo-${scope}-user-location`);
  if (!value) return null;
  try {
    const location = JSON.parse(value) as UserLocation;
    return Number.isFinite(location.latitude) && Number.isFinite(location.longitude)
      ? location
      : null;
  } catch {
    return null;
  }
}
export async function refreshSession(version = sessionVersion) {
  if (version !== sessionVersion) return false;
  const refreshToken = await SecureStore.getItemAsync(`halo-${scope}-refresh-token`);
  if (!refreshToken) return false;
  const response = await fetch(`${API_URL}/auth/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!response.ok) return false;
  const result = (await response.json()) as {
    accessToken: string;
    refreshToken?: string;
  };
  if (version !== sessionVersion) return false;
  await saveTokens(result.accessToken, result.refreshToken);
  return version === sessionVersion;
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const version = sessionVersion;
  const token = await getAccessToken();
  const isMultipart =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(isMultipart ? {} : { "content-type": "application/json" }),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (response.status === 401 && retry && token && (await refreshSession(version)))
    return api<T>(path, options, false);
  const body = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      Array.isArray(body.message)
        ? body.message.join(" ")
        : body.message || "Request failed",
    );
  return body as T;
}

async function notifyServer(token: string, path: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    await fetch(API_URL + path, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
  } catch {
    // Offline devices must still be able to end the local session.
  } finally {
    clearTimeout(timeout);
  }
}

export function signOut() {
  sessionVersion++;
  return updateStorage(async () => {
    const token = await getAccessToken().catch(() => null);
    if (token) {
      void notifyServer(token, "/notifications/mobile/unregister");
      void notifyServer(token, "/auth/logout");
    }
    await Promise.all([
      SecureStore.deleteItemAsync(`halo-${scope}-access-token`),
      SecureStore.deleteItemAsync(`halo-${scope}-refresh-token`),
      SecureStore.deleteItemAsync(`halo-${scope}-user-location`),
    ]);
    sessionListeners.forEach(listener => listener(false));
  });
}
