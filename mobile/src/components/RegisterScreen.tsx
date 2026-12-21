import { useEffect, useReducer, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScrollView, Text, View, Platform } from "react-native";
import { getDocumentAsync } from "expo-document-picker";
import { File } from "expo-file-system";
import { printAsync } from "expo-print";
import { Register, sections } from "../../../halo-register";
import { api } from "../api";
import { Action, Field, b } from "./BusinessPanel";
async function file() {
  const result = await getDocumentAsync({
    type: [
      "text/csv",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ],
    copyToCacheDirectory: true,
  });
  if (result.canceled) return "";
  const f = result.assets[0];
  if ((f.size || 0) > 1048576) throw new Error("Choose a file up to 1 MB.");
  if (Platform.OS === "web") return (f.base64 || f.uri).split(",").pop() || "";
  return new File(f.uri).base64();
}
async function print(html: string) {
  if (Platform.OS === "web") {
    const win = window.open("", "_blank");
    if (!win) throw new Error("Allow pop-ups to print.");
    win.opener = null;
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  } else await printAsync({ html });
}
export function RegisterScreen({ back,setup }: { back: () => void; setup:(target:string)=>void }) {
  const [, render] = useReducer((n: number) => n + 1, 0);
  const [r] = useState(
    () => new Register({ file, print, request: api, setup }, render),
  );
  useEffect(() => {
    void r.refresh();
  }, [r]);
  return (
    <SafeAreaView style={b.page}>
      <View style={{ paddingHorizontal: 16, paddingVertical: 8, gap: 10 }}>
        <View style={b.row}>
          <Action label="‹ Back" disabled={r.busy} run={back} />
          <Text style={b.heading}>Register</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6 }}
        >
          {sections.map((s) => (
            <Action
              key={s}
              active={r.section === s}
              label={s}
              disabled={r.busy || !!r.pending}
              run={() => r.go(s)}
            />
          ))}
        </ScrollView>
        {(r.busy || !!r.message) && (
          <Text style={b.text} accessibilityLiveRegion="polite">
            {r.busy ? "Working…" : r.message}
          </Text>
        )}
      </View>
      <ScrollView
        key={r.section + String(!!r.pending)}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={b.body}
      >
        {r.pending ? (
          <View style={b.card}>
            <Text style={b.title}>{r.pending.title}</Text>
            <Action disabled={r.busy} label="Confirm" run={r.commit} />
            <Action disabled={r.busy} label="Back" run={r.cancel} />
          </View>
        ) : (
          <>
            {!r.data && !r.busy && <Action label="Refresh" run={r.refresh} />}
            {r.blocks().map((block, i) => (
              <View key={i} style={b.card}>
                <Text style={b.title}>{block.title}</Text>
                {!!block.text && <Text style={b.text}>{block.text}</Text>}
                {block.metrics?.map(([name, value]) => (
                  <View
                    key={name}
                    style={[b.row, { justifyContent: "space-between" }]}
                  >
                    <Text style={b.text}>{name}</Text>
                    <Text style={b.title}>{value}</Text>
                  </View>
                ))}
                {block.fields?.map(([key, label, numeric]) => (
                  <Field
                    key={key}
                    numeric={numeric}
                    label={label}
                    value={r.form[key] || ""}
                    change={(v) => r.set(key, v)}
                  />
                ))}
                <View style={b.row}>
                  {block.actions?.map(([label, run, active], j) => (
                    <Action
                      disabled={r.busy}
                      key={j}
                      label={label}
                      run={run}
                      active={active}
                    />
                  ))}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
