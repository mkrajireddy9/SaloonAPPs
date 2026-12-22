import { useEffect, useState } from "react";
import {
  Button,
  View,
  Text,
  Switch,
  ScrollView,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { labels, overview, type Overview } from "../../../halo-integrations";
import { api } from "../api";
export function Integrations({ back }: { back: () => void }) {
  const [data, set] = useState<Overview>();
  const [message, status] = useState("");
  async function load(save = false) {
    try {
      set(
        await api<Overview>(
          "/integrations",
          save ? { method: "PUT", body: JSON.stringify(data?.config) } : {},
        ),
      );
      status(save ? "Preferences saved." : "");
    } catch {
      status("Unable to load or save settings. Check the limits and retry.");
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#fffaf2" }}>
      <ScrollView
        contentContainerStyle={{ gap: 14, padding: 20 }}
        automaticallyAdjustKeyboardInsets
      >
        <Button title="Back" onPress={back} />
        <Text style={{ fontWeight: "700", fontSize: 22 }}>
          Notifications and integrations
        </Text>
        {data && (
          <>
            <Text>
              Switches require configured providers and customer permission.
              Paid channels also need a spending cap.
            </Text>
            {Object.entries(data.config).map(([key, v]) => {
              const update = (val: boolean | number) =>
                set({ ...data, config: { ...data.config, [key]: val } });
              return (
                <View
                  key={key}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <Text style={{ flex: 1 }}>{labels[key]}</Text>
                  {typeof v === "boolean" ? (
                    <Switch
                      accessibilityLabel={labels[key]}
                      value={v}
                      onValueChange={update}
                    />
                  ) : (
                    <TextInput
                      accessibilityLabel={labels[key]}
                      style={{
                        borderWidth: 1,
                        padding: 10,
                        width: 90,
                        borderRadius: 10,
                        color: "#222",
                      }}
                      keyboardType="number-pad"
                      value={String(v)}
                      onChangeText={(t) =>
                        update(Number(t.replace(/[^0-9]/g, "")))
                      }
                    />
                  )}
                </View>
              );
            })}
            <Button title="Save settings" onPress={() => void load(true)} />
          </>
        )}
        <Text accessibilityLiveRegion="polite">{message}</Text>
        {data && (
          <>
            <Text style={{ fontWeight: "700" }}>
              Provider status and monthly usage
            </Text>
            {overview(data).map((line) => (
              <Text key={line}>{line}</Text>
            ))}
            <Text style={{ fontWeight: "700" }}>Recent deliveries</Text>
            <Button title="Refresh" onPress={() => void load()} />
            {!data.history.length && <Text>No activity yet.</Text>}
            {data.history.map((h, i) => (
              <Text
                key={i}
                style={{ color: h.status === "Failed" ? "#a02b22" : "#222" }}
              >
                {new Date(h.createdAt).toLocaleString()} · {h.channel} ·{" "}
                {h.event} · {h.outcome}
              </Text>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
