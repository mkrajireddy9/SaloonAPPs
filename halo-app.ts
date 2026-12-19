import targets from "./halo-apps.json";

export type AppId = keyof typeof targets;
export type AppRole = "user" | "admin" | "platform_admin";

export function selectApp(id = "customer") {
  if (!Object.prototype.hasOwnProperty.call(targets, id)) {
    throw new Error("Expected a customer, salon or platform Halo app.");
  }
  const target = targets[id as AppId];
  const role = target.role as AppRole;
  return {
    ...target, id, role,
    checkRole(actual: unknown) {
      if (actual !== role) throw new Error(`This account cannot sign in to ${target.name}.`);
    },
  };
}

export const signIn = {
  user: {
    label: "Customer",
    headline: "Your next visit starts here.",
    title: "Welcome to Halo",
    action: "Sign in",
    color: "#252525",
  },
  admin: {
    label: "Salon Admin",
    headline: "Your day at the salon.",
    title: "Salon admin sign in",
    action: "Open my salon",
    color: "#173e34",
  },
  platform_admin: {
    label: "Platform Admin",
    headline: "One view of every salon.",
    title: "Platform admin sign in",
    action: "Open platform console",
    color: "#16243c",
  },
};
