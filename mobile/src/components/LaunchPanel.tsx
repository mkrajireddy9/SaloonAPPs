import { useReducer, useState } from "react";
import {
  Modal,
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Launch } from "../../../halo-launch";
import { api, signOut } from "../api";
import { target } from "../target";
import { Action, b } from "./BusinessControls";
import { download } from "../documents";
export function LaunchPanel() {
  const [visible, show] = useState(false);
  const [, render] = useReducer((n) => n + 1, 0);
  const [model] = useState(
    () =>
      new Launch(
        target.role,
        {
          api,
          logout: () => {
            show(false);
            void signOut();
          },
          download,
        },
        render,
      ),
  );
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          show(true);
          void model.open("Help");
        }}
        style={{ padding: 12 }}
      >
        <Text style={{ color: "#95641d", fontWeight: "700" }}>
          Help & devices
        </Text>
      </Pressable>
      <Modal
        visible={visible}
        onRequestClose={() => show(false)}
        animationType="slide"
      >
        <SafeAreaView style={b.page}>
          <View style={{ padding: 16, gap: 12 }}>
            <View style={{ ...b.row, justifyContent: "space-between" }}>
              <Text style={b.heading}>Account & support</Text>
              <Action label="Close" run={() => show(false)} />
            </View>
            <View style={b.row}>
              {model.tabs.map((t) => (
                <Action
                  key={t}
                  label={t}
                  disabled={model.busy}
                  active={model.tab === t}
                  run={() => void model.open(t)}
                />
              ))}
            </View>
            {(model.busy || !!model.message) && (
              <Text style={b.text}>
                {model.busy ? "Working…" : model.message}
              </Text>
            )}
          </View>
          <ScrollView
            key={model.tab + String(!!model.pending)}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={b.body}
          >
            {model.blocks().map((item, i) => (
              <View key={i} style={b.card}>
                <Text style={b.title}>{item.title}</Text>
                {!!item.text && (
                  <Text style={b.text} selectable>
                    {item.text}
                  </Text>
                )}
                {item.fields?.map(([k, label, n]) => (
                  <View key={k}>
                    <Text style={b.text}>{label}</Text>
                    <TextInput
                      style={b.input}
                      autoCapitalize="none"
                      keyboardType={n ? "number-pad" : "default"}
                      value={model.fields[k] || ""}
                      onChangeText={(v) => model.set(k, v)}
                    />
                  </View>
                ))}
                <View style={b.row}>
                  {item.actions?.map(([label, run, active]) => (
                    <Action
                      key={label}
                      label={label}
                      disabled={model.busy}
                      active={active}
                      run={run}
                    />
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </>
  );
}
