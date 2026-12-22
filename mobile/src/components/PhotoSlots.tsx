import { useEffect, useState } from "react";
import { Alert, Button, Image, Text, View } from "react-native";
import * as Picker from "expo-image-picker";
import { api, API_URL, getAccessToken } from "../api";
export function PhotoSlots({ salon = false }: { salon?: boolean }) {
  const [rows, set] = useState<Array<{ id: string; purpose: string }>>([]);
  const [token, auth] = useState<string | null>(null);
  const [busy, working] = useState(false);
  const [message, status] = useState("");
  async function load() {
    set(await api<typeof rows>("/media/mine"));
    auth(await getAccessToken());
  }
  useEffect(() => {
    void load().catch(() => status("Unable to load images."));
  }, []);
  async function change(kind: string, id?: string) {
    try {
      working(true);
      if (id) await api("/media/" + id, { method: "DELETE" });
      else {
        const result = await Picker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.8,
        });
        if (result.canceled) return;
        const photo = result.assets[0];
        const body = new FormData();
        body.append("purpose", kind);
        body.append("consentGiven", "true");
        body.append("file", {
          uri: photo.uri,
          type: photo.mimeType || "application/octet-stream",
          name: "photo",
        } as any);
        await api("/media/upload", { method: "POST", body });
      }
      await load();
      status("Saved. Reopen the page to refresh the salon details.");
    } catch {
      status("Check image format, size and storage allowance.");
    } finally {
      working(false);
    }
  }
  function confirm(kind: string, id?: string) {
    Alert.alert(
      id
        ? "Delete photo?"
        : salon
          ? "Publish to Halo customers?"
          : "Store private photo?",
      id
        ? "This removes the image."
        : salon
          ? "Confirm you have permission to publish this photo."
          : "Halo stores it until deleted or the retention period expires.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Confirm", onPress: () => void change(kind, id) },
      ],
    );
  }
  return (
    <View style={{ padding: 12, backgroundColor: "#fff", borderRadius: 14 }}>
      <Text style={{ fontWeight: "700" }}>
        {salon ? "Salon branding" : "Private photos"}
      </Text>
      {(salon ? ["logo", "cover"] : ["profile", "reference"]).map((kind) => (
        <View key={kind}>
          {rows
            .filter((r) => r.purpose === kind)
            .map((r) => (
              <View
                key={r.id}
                style={{ flexDirection: "row", alignItems: "center" }}
              >
                <Image
                  style={{ width: 84, height: 84 }}
                  source={{
                    uri: API_URL + "/media/" + r.id + "?thumb=1",
                    headers: { authorization: "Bearer " + token },
                  }}
                />
                <Button
                  disabled={busy}
                  title="Remove"
                  onPress={() => confirm(kind, r.id)}
                />
              </View>
            ))}
          <Button
            disabled={busy}
            title={"Choose " + kind + " photo"}
            onPress={() => confirm(kind)}
          />
        </View>
      ))}
      {!!message && <Text>{message}</Text>}
    </View>
  );
}
