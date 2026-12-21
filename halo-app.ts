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

// The two clients share these roles. Accent is for dark surfaces, accentDark for light.
export const design = {
  user: {
    primary: "#222220", primarySoft: "#373631", accent: "#E4C587", accentDark: "#78541D",
    accentSoft: "#F6ECD8", accentBorder: "#DCC6A0", background: "#F8F6F0",
    surfaceSubtle: "#F7F4ED", secondary: "#F0EDE5", text: "#242420",
    textSecondary: "#484740", textMuted: "#666258", textMutedOnDark: "#DCD7CB", border: "#DCD8CE",
  },
  admin: {
    primary: "#103E34", primarySoft: "#205548", accent: "#ACE4C7", accentDark: "#14624D",
    accentSoft: "#E0F1E8", accentBorder: "#B3D7C7", background: "#F7F7F1",
    surfaceSubtle: "#F3F6F1", secondary: "#E9EFE9", text: "#162F28",
    textSecondary: "#38534B", textMuted: "#55685F", textMutedOnDark: "#C3DBD2", border: "#D4DED6",
  },
  platform_admin: {
    primary: "#14263F", primarySoft: "#203A5A", accent: "#B5D3FA", accentDark: "#305D97",
    accentSoft: "#E5EFFC", accentBorder: "#BCCFE8", background: "#F3F6FA",
    surfaceSubtle: "#F5F8FC", secondary: "#E6ECF4", text: "#15263E",
    textSecondary: "#374E68", textMuted: "#52647D", textMutedOnDark: "#C9D6EA", border: "#D6DFEB",
  },
} as const;

export const geometry = { control: 12, card: 16, gutter: 20, touch: 48 } as const;

export const signIn = {
  user: {
    label: "Customer",
    headline: "Find your salon. Book your visit.",
    title: "Your appointments",
    action: "Sign in",
    color: design.user.primary,
  },
  admin: {
    label: "Salon Admin",
    headline: "Your salon, day by day.",
    title: "Salon admin sign in",
    action: "Open my salon",
    color: design.admin.primary,
  },
  platform_admin: {
    label: "Platform Admin",
    headline: "Every salon in one place.",
    title: "Platform admin sign in",
    action: "Open platform console",
    color: design.platform_admin.primary,
  },
};
