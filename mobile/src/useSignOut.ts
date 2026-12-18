import { useState } from "react";
import { signOut } from "./api";
import { useToast } from "./components/ToastProvider";

export function useSignOut() {
  const { showToast } = useToast();
  const [signingOut, setSigningOut] = useState(false);

  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      showToast({ type: "error", message: "Could not sign out on this device. Please try again." });
    } finally {
      setSigningOut(false);
    }
  }

  return { logout, signingOut };
}
