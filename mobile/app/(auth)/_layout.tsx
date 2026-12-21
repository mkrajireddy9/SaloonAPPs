import { target } from "../../src/target";
import { Stack } from "expo-router";

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="login" />
      <Stack.Protected guard={target.role === "admin"}>
        <Stack.Screen name="close-salon" />
        <Stack.Screen name="team" />
      </Stack.Protected>
      <Stack.Protected guard={target.role !== "platform_admin"}>
        <Stack.Screen name="register" />
      </Stack.Protected>
    </Stack>
  );
}
