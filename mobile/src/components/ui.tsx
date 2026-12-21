import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, shadows, spacing, typography } from "../theme";

type IconName = keyof typeof Ionicons.glyphMap;

export function ScreenHeader({
  eyebrow,
  title,
  subtitle,
  onBack,
  right,
  style,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ComponentProps<typeof View>["children"];
  style?: ViewStyle;
}) {
  return (
    <View style={[s.headerWrap, style]}>
      <View style={s.headerTop}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={onBack}
            style={({ pressed }) => [s.backBtn, pressed && s.pressed]}
          >
            <Ionicons name="arrow-back" size={19} color={colors.text} />
          </Pressable>
        ) : null}
        <View style={s.headerCopy}>
          {eyebrow ? <Text style={s.eyebrow}>{eyebrow}</Text> : null}
          <Text style={s.headerTitle} numberOfLines={2}>
            {title}
          </Text>
        </View>
        {right ? <View style={s.headerRight}>{right}</View> : null}
      </View>
      {subtitle ? <Text style={s.headerSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  actionIcon,
  style,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionIcon?: IconName;
  style?: ViewStyle;
}) {
  return (
    <View style={[s.sectionHeader, style]}>
      <View style={s.sectionCopy}>
        <Text style={s.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={s.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {actionLabel ? (
        onAction ? (
          <Pressable
            onPress={onAction}
            accessibilityRole="button"
            style={({ pressed }) => [s.sectionActionBtn, pressed && s.pressed]}
          >
            {actionIcon ? <Ionicons name={actionIcon} size={13} color={colors.primary} /> : null}
            <Text style={s.sectionActionText}>{actionLabel}</Text>
            {!actionIcon ? <Ionicons name="chevron-forward" size={13} color={colors.primary} /> : null}
          </Pressable>
        ) : (
          <Text style={s.sectionCount}>{actionLabel}</Text>
        )
      ) : null}
    </View>
  );
}

export function StatusBadge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "success" | "warning" | "danger" | "accent" | "dark";
}) {
  const map = {
    neutral: { bg: colors.secondary, text: colors.textSecondary, border: colors.border },
    success: { bg: colors.successBg, text: colors.success, border: colors.successBorder },
    warning: { bg: colors.warningBg, text: colors.warning, border: colors.warningBorder },
    danger: { bg: colors.dangerBg, text: colors.danger, border: colors.dangerBorder },
    accent: { bg: colors.accentSoft, text: colors.accentDark, border: colors.accentBorder },
    dark: { bg: colors.primary, text: colors.accent, border: colors.primary },
  }[tone];
  return (
    <View style={[s.badge, { backgroundColor: map.bg, borderColor: map.border }]}>
      <Text style={[s.badgeText, { color: map.text }]}>{label}</Text>
    </View>
  );
}

export function MetricTile({
  label,
  value,
  icon,
  hint,
  tone = "accent",
  style,
}: {
  label: string;
  value: string | number;
  icon: IconName;
  hint?: string;
  tone?: "accent" | "success" | "warning" | "neutral";
  style?: ViewStyle;
}) {
  const iconTone = {
    accent: { bg: colors.accentSoft, color: colors.accentDark },
    success: { bg: colors.successBg, color: colors.success },
    warning: { bg: colors.warningBg, color: colors.warning },
    neutral: { bg: colors.secondary, color: colors.primary },
  }[tone];
  return (
    <View style={[s.metricTile, style]}>
      <View style={[s.metricIcon, { backgroundColor: iconTone.bg }]}>
        <Ionicons name={icon} size={17} color={iconTone.color} />
      </View>
      <Text style={s.metricValue} numberOfLines={1}>
        {value}
      </Text>
      <Text style={s.metricLabel} numberOfLines={1}>
        {label}
      </Text>
      {hint ? (
        <Text style={s.metricHint} numberOfLines={1}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function Chip({
  label,
  active = false,
  icon,
  onPress,
  style,
}: {
  label: string;
  active?: boolean;
  icon?: IconName;
  onPress: () => void;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        s.chip,
        active && s.chipActive,
        pressed && s.pressed,
        style,
      ]}
    >
      {icon ? (
        <Ionicons
          name={icon}
          size={14}
          color={active ? colors.accent : colors.textSecondary}
        />
      ) : null}
      <Text style={[s.chipText, active && s.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function PrimaryButton({
  label,
  onPress,
  icon,
  busy = false,
  disabled = false,
  variant = "primary",
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  variant?: "primary" | "accent" | "secondary";
  style?: ViewStyle;
}) {
  const isAccent = variant === "accent";
  const isSecondary = variant === "secondary";
  return (
    <Pressable
      disabled={disabled || busy}
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        s.btnBase,
        isAccent ? s.btnAccent : isSecondary ? s.btnSecondary : s.btnPrimary,
        (disabled || busy) && s.btnDisabled,
        pressed && !disabled && !busy && s.pressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={isAccent || isSecondary ? colors.primary : colors.textOnDark} />
      ) : (
        <>
          <Text
            style={[
              s.btnText,
              isAccent ? s.btnTextAccent : isSecondary ? s.btnTextSecondary : s.btnTextPrimary,
            ]}
          >
            {label}
          </Text>
          {icon ? (
            <Ionicons
              name={icon}
              size={17}
              color={isAccent || isSecondary ? colors.primary : colors.accent}
            />
          ) : null}
        </>
      )}
    </Pressable>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  style,
}: {
  icon: IconName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: ViewStyle;
}) {
  return (
    <View style={[s.emptyCard, style]}>
      <View style={s.emptyIcon}>
        <Ionicons name={icon} size={24} color={colors.accentDark} />
      </View>
      <Text style={s.emptyTitle}>{title}</Text>
      <Text style={s.emptyMessage}>{message}</Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => [s.emptyAction, pressed && s.pressed]}
        >
          <Text style={s.emptyActionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  pressed: { opacity: 0.84 },
  headerWrap: {
    paddingTop: 6,
    paddingBottom: 14,
  },
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
  },
  headerRight: {
    flexShrink: 0,
  },
  eyebrow: {
    ...typography.eyebrow,
    marginBottom: 4,
  },
  headerTitle: {
    ...typography.title,
    fontSize: 27,
    lineHeight: 32,
  },
  headerSubtitle: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: 6,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 12,
  },
  sectionCopy: {
    flex: 1,
    minWidth: 0,
  },
  sectionTitle: {
    ...typography.heading,
    fontSize: 18,
  },
  sectionSubtitle: {
    ...typography.caption,
    marginTop: 2,
  },
  sectionActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.secondary,
    borderRadius: radius.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  sectionActionText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "700",
  },
  sectionCount: {
    ...typography.caption,
    fontWeight: "600",
  },
  badge: {
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    alignSelf: "flex-start",
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  metricTile: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md + 2,
    ...shadows.card,
  },
  metricIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.sm + 2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  metricValue: { fontVariant: ["tabular-nums"],
    color: colors.text,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  metricLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 3,
  },
  metricHint: {
    color: colors.accentDark,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 4,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: "700",
  },
  chipTextActive: {
    color: colors.textOnDark,
  },
  btnBase: {
    minHeight: 50,
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 18,
  },
  btnPrimary: {
    backgroundColor: colors.primary,
  },
  btnAccent: {
    backgroundColor: colors.accent,
  },
  btnSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnText: {
    fontSize: 14,
    fontWeight: "700",
  },
  btnTextPrimary: {
    color: colors.textOnDark,
  },
  btnTextAccent: {
    color: colors.primary,
    fontWeight: "700",
  },
  btnTextSecondary: {
    color: colors.text,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 22,
    ...shadows.card,
  },
  emptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    ...typography.subheading,
    fontSize: 16,
    textAlign: "center",
  },
  emptyMessage: {
    ...typography.caption,
    textAlign: "center",
    marginTop: 6,
    lineHeight: 19,
  },
  emptyAction: {
    marginTop: 16,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  emptyActionText: {
    color: colors.textOnDark,
    fontSize: 12,
    fontWeight: "700",
  },
});
