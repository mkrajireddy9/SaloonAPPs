import { Platform, StyleSheet } from "react-native";

export const displayFace = {
  fontFamily: Platform.OS === "android" ? "serif" : "Georgia",
  fontWeight: "400" as const,
  letterSpacing: -0.5,
};

export const colors = {
  // Brand & Surfaces
  primary: "#321529",
  primarySoft: "#51243F",
  accent: "#FFB4CC",
  accentDark: "#932957",
  accentSoft: "#FCE7EE",
  accentBorder: "#EFBFD1",

  background: "#FFF9F8",
  surface: "#FFFFFF", // Pure white cards
  surfaceSubtle: "#F9F0F2",
  secondary: "#F5E8EE",

  // Typography
  text: "#321529",
  textSecondary: "#614958",
  textMuted: "#775E6D",
  textSubtle: "#866B79",
  textOnDark: "#FAFAFA",
  textMutedOnDark: "#ECD4E0",

  // Borders & Dividers
  border: "#ECDCE3",
  borderLight: "#F6EBEF",
  borderDark: "rgba(255,255,255,0.14)",

  // Semantic States
  success: "#1F6E50",
  successBg: "#EAF6F0",
  successBorder: "#C5E4D4",

  warning: "#9A6316",
  warningBg: "#FEF5E7",
  warningBorder: "#F5DCAC",

  danger: "#B53D32",
  dangerBg: "#FCECEB",
  dangerBorder: "#F3C7C3",

  info: "#2A5C6A",
  infoBg: "#EBF4F7",
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  xs: 8,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  xxl: 28,
  pill: 999,
} as const;

export const typography = {
  eyebrow: {
    fontSize: 10,
    fontWeight: "700" as const,
    letterSpacing: 1.6,
    textTransform: "uppercase" as const,
    color: colors.accentDark,
  },
  display: {
    fontSize: 30,
    lineHeight: 36,
    ...displayFace,
    letterSpacing: -0.6,
    color: colors.text,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    ...displayFace,
    letterSpacing: -0.4,
    color: colors.text,
  },
  heading: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700" as const,
    letterSpacing: -0.2,
    color: colors.text,
  },
  subheading: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "700" as const,
    color: colors.text,
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "400" as const,
    color: colors.textSecondary,
  },
  caption: {
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500" as const,
    color: colors.textMuted,
  },
  micro: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "700" as const,
    color: colors.textMuted,
  },
} as const;

export const shadows = {
  card: Platform.select({
    ios: {
      shadowColor: colors.primary,
      shadowOpacity: 0.05,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
    },
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: colors.primary,
      shadowOpacity: 0.05,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 4 },
    },
  }),
  elevated: Platform.select({
    ios: {
      shadowColor: colors.primary,
      shadowOpacity: 0.12,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 8 },
    },
    android: {
      elevation: 6,
    },
    default: {
      shadowColor: colors.primary,
      shadowOpacity: 0.12,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 8 },
    },
  }),
  floating: Platform.select({
    ios: {
      shadowColor: colors.primary,
      shadowOpacity: 0.2,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 10 },
    },
    android: {
      elevation: 10,
    },
    default: {
      shadowColor: colors.primary,
      shadowOpacity: 0.2,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 10 },
    },
  }),
} as const;

export const sharedStyles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: 36,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    ...shadows.card,
  },
  darkCard: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: spacing.xl,
    ...shadows.elevated,
  },
  input: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.text,
  },
  inputError: {
    borderColor: colors.danger,
    backgroundColor: colors.dangerBg,
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 18,
  },
  primaryButtonText: {
    color: colors.textOnDark,
    fontSize: 14,
    fontWeight: "700",
  },
  accentButton: {
    minHeight: 50,
    borderRadius: radius.md,
    backgroundColor: colors.accent,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 18,
  },
  accentButtonText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: "800",
  },
  secondaryButton: {
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    color: colors.text,
    fontSize: 14,
    fontWeight: "700",
  },
});
