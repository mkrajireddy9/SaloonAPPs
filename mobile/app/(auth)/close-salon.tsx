import { useState } from "react";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { actionKeys, salonActions, type SalonAction } from "../../../halo-closure";
import { publicPost } from "../../src/publicPost";
import { colors } from "../../src/theme";
import { home } from "../../src/target";
import { getAccessToken } from "../../src/api";

export default function CloseSalon() {
  const [action, setAction] = useState<SalonAction>("transfer");
  const [email, setEmail] = useState("");
  const [successor, setSuccessor] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const choice = salonActions[action];
  const valid = email.trim() && password && (action !== "transfer" || successor.trim()) &&
    (action === "cancel-transfer" || confirmation === "DELETE");
  async function submit() {
    if (busy || !valid) return;
    setBusy(true);
    setMessage("");
    try {
      const result = await publicPost("/account/salon/close", {
        action, email: email.trim(), password, confirmation: action === "cancel-transfer" ? "CANCEL" : confirmation,
        successor: action === "transfer" ? successor.trim() : undefined,
      });
      setPassword(""); setConfirmation(""); setMessage(result.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Please try again.");
    } finally { setBusy(false); }
  }
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView contentContainerStyle={s.screen} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
      <Pressable onPress={async () => {
        if (router.canGoBack()) router.back();
        else router.replace(await getAccessToken() ? home : "/(auth)/login");
      }}><Text style={s.link}>‹ Back</Text></Pressable>
      <Text style={s.heading}>Salon account</Text>
      {actionKeys.map(key => <Pressable key={key} disabled={busy} accessibilityRole="radio"
        accessibilityState={{ checked: action === key }} style={[s.field, action === key && s.selected]}
        onPress={() => { setAction(key); setConfirmation(""); setMessage(""); }}>
        <Text style={s.link}>{salonActions[key].label}</Text>
      </Pressable>)}
      <Text style={s.body}>{choice.description}</Text>
      <Text style={s.body}>Your salon email</Text>
      <TextInput style={s.field} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} value={email} onChangeText={setEmail}/>
      <Text style={s.body}>Current password</Text>
      <TextInput style={s.field} autoCapitalize="none" secureTextEntry value={password} onChangeText={setPassword}/>
      {action === "transfer" && <>
        <Text style={s.body}>New owner’s email (unused in Halo)</Text>
        <TextInput style={s.field} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" value={successor} onChangeText={setSuccessor}/>
      </>}
      {action !== "cancel-transfer" && <>
        <Text style={s.body}>Type DELETE to confirm</Text>
        <TextInput style={s.field} autoCapitalize="characters" value={confirmation} onChangeText={setConfirmation}/>
      </>}
      <Pressable disabled={busy || !valid} style={[s.button, (busy || !valid) && { opacity: 0.55 }]} onPress={() => void submit()}>
        <Text style={s.buttonText}>{busy ? "Please wait…" : choice.button}</Text>
      </Pressable>
      {!!message && <Text accessibilityLiveRegion="polite" style={s.body}>{message}</Text>}
    </ScrollView>
  </SafeAreaView>;
}
const s = StyleSheet.create({
  screen: { padding: 22, gap: 12 },
  heading: { fontSize: 28, fontWeight: "700", color: colors.text },
  body: { color: colors.textSecondary, lineHeight: 21 },
  field: { color: colors.text, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 14, borderRadius: 12 },
  selected: { borderColor: colors.accentDark, backgroundColor: colors.accentSoft },
  link: { fontWeight: "600", color: colors.accentDark },
  button: { borderRadius: 14, padding: 16, backgroundColor: colors.primary },
  buttonText: { fontWeight: "700", color: colors.textOnDark, textAlign: "center" },
});
