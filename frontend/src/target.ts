import { selectApp } from "../../halo-app";

export const target = selectApp(process.env.NEXT_PUBLIC_HALO_APP);

export function sessionRole(token: string | null) {
  if (!token) return null;
  try {
    const encoded = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(encoded));
    return payload.role === target.role && payload.exp * 1000 > Date.now() ? target.role : null;
  } catch {
    return null;
  }
}
