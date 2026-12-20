import { createContext, useEffect, useState } from "react";
import { AppState } from "react-native";
import { API_URL } from "./api";

const unavailable = { ai: false, onlinePayments: false, ready: false };
export const Features = createContext(unavailable);

export function useFeatureFlags() {
  const [flags, setFlags] = useState(unavailable);
  useEffect(() => {
    let controller: AbortController | undefined;
    async function load() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      try {
        const response = await fetch(API_URL + "/auth/features", { signal });
        if (!response.ok) throw new Error();
        const body = await response.json();
        if (!signal.aborted) setFlags({
          ai: body.ai === true, onlinePayments: body.onlinePayments === true,
          ready: typeof body.onlinePayments === "boolean",
        });
      } catch {
        if (!signal.aborted) setFlags(unavailable);
      }
    }
    void load();
    const listener = AppState.addEventListener("change", state => {
      if (state === "active") void load();
    });
    return () => { controller?.abort(); listener.remove(); };
  }, []);
  return flags;
}
