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
    compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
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
