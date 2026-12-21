import { useContext } from "react";
import { Features } from "../../src/features";
import { colors } from "../../src/theme";
import { router, Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const visibleTabs = ["directory", "appointments", "ai", "passport", "more"];
const icons = {
  directory: ["home-outline", "home"],
  appointments: ["calendar-outline", "calendar"],
  ai: ["sparkles-outline", "sparkles"],
  passport: ["book-outline", "book"],
  more: ["person-outline", "person"],
} as const;

export default function TabsLayout() {
  const { ai } = useContext(Features);
  return (
    <Tabs
      tabBar={(props) => <HaloTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textSubtle,
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="directory"
        options={{
          title: "Home",
        }}
      />
      <Tabs.Screen
        name="appointments"
        options={{
          title: "Bookings",
        }}
      />
      <Tabs.Protected guard={ai}>
      <Tabs.Screen
        name="ai"
        options={{
          title: "Assistant",
        }}
      />
      </Tabs.Protected>
      <Tabs.Screen
        name="passport"
        options={{
          title: "Passport",
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "Profile",
        }}
      />
      <Tabs.Screen
        name="salon"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          tabBarButton: () => null,
          tabBarItemStyle: { display: "none" },
        }}
      />
    </Tabs>
  );
}

function HaloTabBar({ state, descriptors }: any) {
  const insets = useSafeAreaInsets();
  const [keyboardOpen, setKeyboardOpen] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  if (keyboardOpen) return null;
  const routes = state.routes.filter((route: { name: string }) => visibleTabs.includes(route.name));

  return (
    <View style={[s.tabBarOuter, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={s.tabBar}>
        {routes.map((route: { key: string; name: keyof typeof icons; params?: object }) => {
          const routeIndex = state.routes.findIndex((item: { key: string }) => item.key === route.key);
          const focused = state.index === routeIndex;
          const options = descriptors[route.key]?.options || {};
          const title = typeof options.tabBarLabel === "string" ? options.tabBarLabel : options.title || route.name;
          const iconName = focused ? icons[route.name][1] : icons[route.name][0];
          const color = focused ? colors.accentDark : colors.textMuted;

          const onPress = () => {
            if (!focused) router.navigate({ pathname: `/(tabs)/${route.name}` as any, params: route.params as any });
          };

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel || String(title)}
              testID={options.tabBarTestID}
              onPress={onPress}
              style={s.tabButton}
            >
              <View style={[s.icon, focused && s.selected, route.name === "ai" && s.studio]}>
                <Ionicons name={iconName} size={21} color={route.name === "ai" ? colors.accent : color} />
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[s.tabLabel, { color }]}>{title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  tabBarOuter: { backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border },
  tabBar: { flexDirection: "row", paddingVertical: 6, paddingHorizontal: 4 },
  tabButton: { flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", minHeight: 54 },
  icon: { width: 46, height: 32, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  selected: { backgroundColor: colors.accentSoft },
  studio: { backgroundColor: colors.primary },
  tabLabel: { fontSize: 12, fontWeight: "600", marginTop: 3 },
});
