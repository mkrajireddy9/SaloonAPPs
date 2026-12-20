import { API_URL } from "./api";

// Public verification requests must never rotate or clear an unrelated login.
export async function publicPost<T = { message: string; deleted?: boolean }>(path: string, data: object) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(API_URL + path, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(data), signal: controller.signal,
    });
    const result = await res.json().catch(() => null);
    if (!res.ok || !result) throw new Error(Array.isArray(result?.message)
      ? result.message.join(" ") : result?.message || "Unable to complete your request. Please retry.");
    return result as T;
  } catch (error) {
    if (controller.signal.aborted) throw new Error("Halo is taking longer than expected. Please retry.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
