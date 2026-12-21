import { colors as palette } from "../src/theme";
import { StudioHeader } from "../src/components/StudioHeader";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { api } from "../src/api";

export default function Rewards() {
  const params = useLocalSearchParams<{ mode?: string | string[]; salonId?: string | string[] }>();
  const mode = Array.isArray(params.mode) ? params.mode[0] : params.mode;
  const salonId = Array.isArray(params.salonId) ? params.salonId[0] : params.salonId;
  const [coupon, setCoupon] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [referralInput, setReferralInput] = useState("");
  const [credits, setCredits] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const query = salonId ? `?salonId=${encodeURIComponent(salonId)}` : "";
    void api<{ referralCode: string | null; referralCredits: number; message?: string }>(`/rewards${query}`)
      .then((result) => {
        setReferralCode(result.referralCode || "");
        setCredits(result.referralCredits || 0);
      })
      .catch(() => setMessage("Rewards are temporarily unavailable."));
  }, []);
  const shareReferral = async () => {
    await Share.share({
      message:
        `Try Halo for better salon visits. Use my referral code ${referralCode} when you join: https://halo-salon.app`,
    });
  };
  const couponErrorMessage = (error: unknown) => {
    const raw = error instanceof Error ? error.message : "";
    if (/Cannot POST|Request failed|Network request failed/i.test(raw))
      return "Coupon service is temporarily unavailable. Please try again shortly.";
    if (/invalid|unavailable|not active|usage limit/i.test(raw))
      return "This coupon is invalid, expired, or no longer available.";
    return raw || "Unable to validate this coupon. Please try again.";
  };
  const applyCoupon = async () => {
    if (!coupon.trim()) return setMessage("Enter a coupon code first.");
    try {
      const result = await api<{ code: string; discountType: string; discountValue: number }>("/rewards/coupons/validate", {
        method: "POST",
        body: JSON.stringify({ code: coupon.trim().toUpperCase() }),
      });
      setMessage(`${result.code} is valid: ${result.discountType === "percent" ? `${result.discountValue}% off` : `₹${result.discountValue} off`} at checkout.`);
    } catch (e) {
      setMessage(couponErrorMessage(e));
    }
  };
  const claimReferral = async () => {
    if (!referralInput.trim()) return setMessage("Enter a referral code first.");
    try {
      const result = await api<{ message: string }>("/rewards/referral/claim", {
        method: "POST",
        body: JSON.stringify({
          code: referralInput.trim().toUpperCase(),
          ...(salonId ? { salonId } : {}),
        }),
      });
      setMessage(result.message);
      setReferralInput("");
    } catch (e) {
      const raw = e instanceof Error ? e.message : "";
      setMessage(/not found|invalid/i.test(raw)
        ? "Referral code not found. Use the HALO-XXXX code shared by your friend."
        : raw || "Unable to apply referral code. Please try again.");
    }
  };
  return (
    <SafeAreaView style={s.safeArea}>
      <ScrollView style={s.screen} contentContainerStyle={s.content}>
        <Pressable onPress={() => router.back()}>
          <Text style={s.back}>‹ Back</Text>
        </Pressable>
        <StudioHeader
          icon="gift-outline"
          label="HALO REWARDS"
          title="Your rewards"
          subtitle="Invite friends and find offers for your next visit."
        />
        {mode !== "coupons" ? (
          <View style={s.card}>
            <View style={s.icon}>
              <Text style={s.iconText}>↗</Text>
            </View>
            <Text style={s.cardTitle}>Refer a friend</Text>
            <Text style={s.cardCopy}>
              Share Halo with someone who deserves a better salon experience.
              Referral rewards can be applied to a future visit.
            </Text>
            <Text style={s.code}>Your code: {referralCode || (salonId ? "Loading..." : "Select a salon")}</Text>
            <Text style={s.balance}>Referral credits: ₹{credits}</Text>
            <Pressable style={s.primary} onPress={() => void shareReferral()}>
              <Text style={s.primaryText}>Share invitation</Text>
            </Pressable>
            <TextInput value={referralInput} onChangeText={setReferralInput} autoCapitalize="characters" placeholder="Enter a friend's referral code" placeholderTextColor={palette.textSubtle} style={s.input} />
            <Pressable style={s.secondary} onPress={() => void claimReferral()}>
              <Text style={s.secondaryText}>Apply referral code</Text>
            </Pressable>
          </View>
        ) : null}
        {mode !== "referral" ? (
          <View style={s.card}>
            <View style={s.icon}>
              <Text style={s.iconText}>%</Text>
            </View>
            <Text style={s.cardTitle}>Coupons</Text>
            <Text style={s.cardCopy}>
              Have a salon offer? Enter the code before your next booking.
            </Text>
            <TextInput
              value={coupon}
              onChangeText={setCoupon}
              autoCapitalize="characters"
              placeholder="Enter your coupon code"
              placeholderTextColor={palette.textSubtle}
              style={s.input}
            />
            <Pressable style={s.secondary} onPress={applyCoupon}>
              <Text style={s.secondaryText}>Apply coupon</Text>
            </Pressable>
          </View>
        ) : null}
        {message ? <Text style={s.message}>{message}</Text> : null}
        <Text style={s.note}>Coupons are checked live with the salon backend and applied securely during checkout.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: palette.background },
  screen: { flex: 1, backgroundColor: palette.background },
  content: { padding: 18, paddingBottom: 44 },
  back: { color: palette.text, fontWeight: "700", marginBottom: 20, fontSize: 15 },
  card: {
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 22,
    padding: 20,
    marginBottom: 16,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: palette.accentSoft,
    borderWidth: 1,
    borderColor: palette.accentBorder,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  iconText: { color: palette.accentDark, fontSize: 20, fontWeight: "700" },
  cardTitle: { color: palette.text, fontSize: 20, fontWeight: "700" },
  cardCopy: { color: palette.textMuted, lineHeight: 20, marginTop: 6, fontSize: 13 },
  primary: {
    backgroundColor: palette.text,
    minHeight: 50,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  primaryText: { color: palette.textOnDark, fontWeight: "700", fontSize: 14 },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 13,
    backgroundColor: palette.background,
    paddingHorizontal: 14,
    color: palette.text,
    marginTop: 16,
  },
  secondary: {
    minHeight: 48,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: palette.surface,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 10,
  },
  secondaryText: { color: palette.text, fontWeight: "700" },
  message: { color: palette.success, marginTop: 12, fontWeight: "600" },
  code: { color: palette.text, fontWeight: "700", marginTop: 14, letterSpacing: 0.6 },
  balance: { fontVariant: ["tabular-nums"], color: palette.accentDark, fontWeight: "700", marginTop: 6 },
  note: {
    color: palette.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 8,
  },
});
