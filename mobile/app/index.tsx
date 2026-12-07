import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { getAccessToken } from "../src/api";

export default function Index() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    getAccessToken().then((token) => {
      setSignedIn(Boolean(token));
      setReady(true);
    });
  }, []);
  if (!ready)
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F8F7F4" }}>
        <ActivityIndicator color="#18181B" />
      </View>
    );
  return <Redirect href={signedIn ? "/(tabs)/directory" : "/(auth)/login"} />;
}
