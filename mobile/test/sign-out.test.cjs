const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function loadApi(fetch) {
  const storage = new Map();
  const modules = {
    "react-native": { Platform: { os: "android" } },
    "expo-secure-store": {
      getItemAsync: async key => storage.get(key) ?? null,
      setItemAsync: async (key, value) => { storage.set(key, value); },
      deleteItemAsync: async key => { storage.delete(key); },
    },
  };
  const source = fs.readFileSync(require.resolve("../src/api.ts"), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const api = {};
  vm.runInNewContext(outputText, {
    exports: api, require: name => modules[name], fetch,
    process: { env: {} }, AbortController, setTimeout, clearTimeout,
  });
  return { api, storage };
}

test("a stalled network cannot block local sign-out", { timeout: 1500 }, async () => {
  const calls = [];
  const pending = [];
  const { api, storage } = loadApi((url, options) => {
    calls.push(options.headers.authorization);
    return new Promise(resolve => { pending.push(resolve); });
  });
  await api.setSession("access", "refresh");
  await api.setUserLocation({ latitude: 1, longitude: 2 });
  await api.signOut();
  assert.equal(storage.size, 0);
  assert.equal(calls.length, 2);
  assert.ok(calls.every(header => header === "Bearer access"));
  pending.forEach(resolve => resolve());
});

test("a refresh finishing after sign-out cannot restore credentials", async () => {
  let finish;
  const { api, storage } = loadApi(async url => {
    if (url.endsWith("/auth/refresh")) {
      return new Promise(resolve => { finish = resolve; });
    }
    throw new Error("Offline");
  });
  await api.setSession("access", "refresh");
  const refreshing = api.refreshSession();
  await new Promise(resolve => setImmediate(resolve));
  await api.signOut();
  finish({ ok: true, json: async () => ({ accessToken: "late", refreshToken: "late" }) });
  assert.equal(await refreshing, false);
  assert.equal(storage.size, 0);
});

test("the router receives session changes after storage is updated", async () => {
  const { api, storage } = loadApi(async () => ({}));
  const changes = [];
  const unsubscribe = api.subscribeToSession(signedIn => {
    changes.push([signedIn, storage.has("halo-access-token")]);
  });
  await api.setSession("access", "refresh");
  await api.signOut();
  unsubscribe();
  await api.setSession("next", "new-refresh");
  assert.deepEqual(changes, [[true, true], [false, false]]);
});
