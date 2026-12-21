import { File, Paths } from "expo-file-system";
import { printToFileAsync } from "expo-print";
import { shareAsync } from "expo-sharing";
import { Alert, Platform } from "react-native";
export async function download(content: string) {
  if (Platform.OS === "web") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([content], { type: "application/json" }),
    );
    a.download = "halo-export.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return;
  }
  const file = new File(Paths.cache, "halo-" + Date.now() + ".json");
  try {
    file.create();
    file.write(content);
    await shareAsync(file.uri, {
      mimeType: "application/json",
      UTI: "public.json",
    });
  } finally {
    if (file.exists) file.delete();
  }
}
export async function pdf(html: string) {
  try {
    if (Platform.OS === "web") {
      const win = window.open("", "_blank");
      if (!win) throw Error();
      win.opener = null;
      win.document.write(html);
      win.document.close();
      win.print();
      return;
    }
    const { uri } = await printToFileAsync({ html });
    try {
      await shareAsync(uri, {
        mimeType: "application/pdf",
        UTI: "com.adobe.pdf",
      });
    } finally {
      new File(uri).delete();
    }
  } catch {
    Alert.alert("Unable to share the document", "Please try again.");
  }
}
