import { selectApp } from "../../halo-app";

export const target = selectApp(process.env.EXPO_PUBLIC_HALO_APP);
export const home = target.role === "user" ? "/(tabs)/directory" : "/admin";
