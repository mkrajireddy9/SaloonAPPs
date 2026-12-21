const assert = require("node:assert/strict");
const test = require("node:test");
const ts = require("typescript");
const fs = require("node:fs");
const vm = require("node:vm");
const targets = require("../../halo-apps.json");
const profiles = require("../eas.json").build;

function load(file, deps, env = {}) {
  const source = fs.readFileSync(require.resolve(file), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: name => deps[name], process: { env }, atob });
  return exports;
}
const common = load("../../halo-app.ts", { "./halo-apps.json": targets });
test("release identities are distinct and unknown targets fail", () => {
  for (const key of ["slug", "package", "scheme", "role", "webPort", "expoPort"])
    assert.equal(new Set(Object.values(targets).map(app => app[key])).size, 3);
  assert.throws(() => common.selectApp("unknown"));
});

for (const [id, app] of Object.entries(targets)) {
  test(id + " login and session restoration accept only the assigned role", () => {
    const { target, sessionRole } = load("../../frontend/src/target.ts", { "../../halo-app": common }, { NEXT_PUBLIC_HALO_APP: id });
    const { home } = load("../src/target.ts", { "../../halo-app": common }, { EXPO_PUBLIC_HALO_APP: id });
    assert.equal(home, id === "customer" ? "/(tabs)/directory" : "/admin");
    assert.equal(sessionRole("malformed"), null);
    for (const { role } of Object.values(targets)) {
      const token = exp => "header." + Buffer.from(JSON.stringify({ role, exp })).toString("base64url") + ".signature";
      assert.equal(sessionRole(token(1)), null);
      assert.equal(sessionRole(token(Date.now()/1000 + 60)), role === app.role ? role : null);
      if (role !== app.role) assert.throws(() => target.checkRole(role));
      else target.checkRole(role);
    }
  });
  test(id + " Expo profile uses its own native identifiers", () => {
    const env = profiles[id].env;
    const config = require.resolve("../app.config.js");
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync(config, "utf8"), {
      process: { env }, module, require: require("node:module").createRequire(config),
    });
    assert.equal(module.exports.android.package, app.package);
    assert.equal(module.exports.ios.bundleIdentifier, app.package);
    assert.equal(module.exports.scheme, app.scheme);
    const resolved = module.exports;
    assert.equal(resolved.icon, "./assets/" + id + "-icon.png");
    for (const name of [resolved.icon, resolved.splash.image]) {
      assert.ok(fs.existsSync(require("node:path").resolve(__dirname, "..", name)));
    }
    assert.equal(resolved.android.blockedPermissions.includes("android.permission.ACCESS_FINE_LOCATION"), id !== "customer");
    assert.equal(resolved.android.blockedPermissions.includes("android.permission.CAMERA"), id === "platform");
    if (id !== "customer") {
      assert.equal(module.exports.extra.eas, undefined);
      assert.equal(module.exports.android.googleServicesFile, undefined);
    }
  });
}

test("release config rejects mismatched profiles, demo mode, local hosts and shared projects", () => {
  const config = require.resolve("../app.config.js");
  function resolve(overrides) {
    const env = {
      EAS_BUILD_PROFILE: "salon", EXPO_PUBLIC_HALO_APP: "salon",
      EXPO_PUBLIC_API_URL: "https://api.example.org",
      EXPO_PUBLIC_WEB_APP_URL: "https://studio.example.org", ...overrides,
    };
    const module = { exports: {} };
    vm.runInNewContext(fs.readFileSync(config, "utf8"), {
      URL, process: { env }, module, require: require("node:module").createRequire(config),
    });
    return module.exports;
  }
  assert.throws(() => resolve({ EXPO_PUBLIC_DEMO_MODE: "true" }), /demo/);
  assert.throws(() => resolve({ EXPO_PUBLIC_HALO_APP: "customer" }), /identity/);
  assert.throws(() => resolve({ EAS_BUILD: "true" }), /project ID/);
  assert.throws(() => resolve({ HALO_SALON_EAS_PROJECT_ID: "same", HALO_PLATFORM_EAS_PROJECT_ID: "same" }), /own EAS/);
  for (const url of ["https://192.168.0.2","http://api.example.org","https://localhost","garbage"])
    assert.throws(() => resolve({ EXPO_PUBLIC_API_URL: url }), /public HTTPS/);
  assert.equal(resolve({ HALO_SALON_EAS_PROJECT_ID: "distinct" }).extra.eas.projectId, "distinct");
});

function luminance(hex) {
  const channels = hex.slice(1).match(/../g).map(pair => {
    const value = parseInt(pair, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

for (const { role } of Object.values(targets)) {
  test(role + " sign-in and dashboard text meet the normal text contrast threshold", () => {
    const palette = common.design[role];
    assert.equal(common.signIn[role].color, palette.primary);
    for (const [foreground, background] of [
      ["accent", "primary"], ["textMutedOnDark", "primary"],
      ["text", "background"], ["textMuted", "background"], ["accentDark", "background"],
    ]) {
      const a = luminance(palette[foreground]);
      const b = luminance(palette[background]);
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5,
        role + " " + foreground + " on " + background);
    }
  });
}

test("web salon directory respects AI availability and keeps login tokens off external images", () => {
  const web = require("node:module").createRequire(require.resolve("../../frontend/package.json"));
  const { renderToStaticMarkup } = web("react-dom/server");
  const { SalonDirectoryScreen } = load("../../frontend/src/screens/SalonDirectoryScreen.tsx", {
    "react/jsx-runtime": web("react/jsx-runtime"),
    "lucide-react": web("lucide-react"),
    "../api": { authenticatedImageUrl: path => path + "?token=fixture" },
  });
  function render(aiEnabled, galleryImages) {
    const salon = { id: "s", name: "Studio", branches: [], services: ["Cut"], stylists: ["Sam"], galleryImages };
    return renderToStaticMarkup(SalonDirectoryScreen({ aiEnabled, salons: [salon] }));
  }
  const disabled = render(false, ["https://example.invalid/media/photo"]);
  assert.doesNotMatch(disabled, /HALO AI STUDIO|token=fixture|0 branches|1 services|1 stylists/);
  assert.match(disabled, /1 service</);
  assert.match(disabled, /1 stylist</);
  assert.match(disabled, /https:\/\/example\.invalid\/media\/photo/);
  const enabled = render(true, ["/media/photo"]);
  assert.match(enabled, /HALO AI STUDIO/);
  assert.match(enabled, /\/media\/photo\?token=fixture/);
  assert.doesNotMatch(render(false, ["//example.invalid/media/photo"]), /<img/);
});

for (const OS of ["ios", "android"]) {
  test("Salon drawer closes before opening a destination on " + OS, () => {
    let visible = false;
    const pending = { current: null };
    const opened = [];
    const open = route => {
      assert.equal(visible, false);
      opened.push(route);
    };
    const { SalonDrawer } = load("../src/components/SalonDrawer.tsx", {
      "react/jsx-runtime": require("react/jsx-runtime"),
      react: { useState: () => [visible, v => { visible = v; }], useRef: () => pending },
      "react-native": { Platform: { OS }, StyleSheet: { create: s => s } },
      "expo-router": { useRouter: () => ({ push: open }) },
      "react-native-safe-area-context": {},
      "@expo/vector-icons": {},
      "../theme": { colors: {}, radius: {} },
      "./LaunchPanel": {},
    });
    const [trigger, support] = SalonDrawer({ onSelect: open }).props.children;
    const modal = support.props.renderTrigger(() => open("help"));
    const rows = new Map();
    function collect(node) {
      if (Array.isArray(node)) return node.forEach(collect);
      if (!node?.props) return;
      if (node.props.label) rows.set(node.props.label, node.props.onPress);
      collect(node.props.children);
    }
    collect(modal);
    for (const [label, route] of [
      ["Register", "register-sales"], ["My subscription", "subscriptions"],
      ["Team access", "team-access"], ["Notifications", "notifications"],
      ["Help & devices", "help"], ["Transfer salon or delete account", "/(auth)/close-salon"],
    ]) {
      trigger.props.onPress();
      assert.equal(visible, true);
      rows.get(label)();
      assert.equal(visible, false);
      if (OS === "ios") assert.equal(opened.length, 0);
      modal.props.onDismiss();
      assert.deepEqual(opened.splice(0), [route]);
    }
    trigger.props.onPress();
    modal.props.onRequestClose();
    modal.props.onDismiss();
    assert.equal(visible, false);
    assert.equal(opened.length, 0);
  });
}
