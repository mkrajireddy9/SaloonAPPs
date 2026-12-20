const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");

function loadApi(fetch, app, storage = new Map()) {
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
    process: { env: { EXPO_PUBLIC_HALO_APP: app } }, AbortController, setTimeout, clearTimeout,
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
    changes.push([signedIn, storage.has("halo-customer-access-token")]);
  });
  await api.setSession("access", "refresh");
  await api.signOut();
  unsubscribe();
  await api.setSession("next", "new-refresh");
  assert.deepEqual(changes, [[true, true], [false, false]]);
});

test("Expo Go keeps each app's session separate", async () => {
  const storage = new Map();
  const apps = ["customer", "salon", "platform"].map(id =>
    loadApi(async () => ({}), id, storage).api);
  for (const [index, api] of apps.entries()) {
    assert.equal(await api.getAccessToken(), null);
    await api.setSession(String(index), "refresh");
  }
  await apps[1].signOut();
  assert.deepEqual(await Promise.all(apps.map(api => api.getAccessToken())), ["0", null, "2"]);
});

test("parallel expired requests rotate once and both use the new token", async () => {
  let rotations = 0;
  const { api } = loadApi(async (url, options) => {
    if (url.endsWith("/auth/refresh")) {
      rotations++;
      await new Promise(resolve => setImmediate(resolve));
      return { ok: true, json: async () => ({ accessToken: "new", refreshToken: "rotated" }) };
    }
    const ok = options.headers.authorization === "Bearer new";
    return { status: ok ? 200 : 401, ok, json: async () => "ready" };
  });
  await api.setSession("expired", "refresh");
  assert.deepEqual(await Promise.all([api.api("/a"),api.api("/b")]), ["ready","ready"]);
  assert.equal(rotations,1);
});

test("revoked credentials clear the session once and transient failures preserve it", async () => {
  for (const status of [401,403,500]) {
    const { api, storage } = loadApi(async () => ({ status, ok:false }));
    await api.setSession("expired","refresh");
    const events = [];
    api.subscribeToSession(active => events.push(active));
    if (status === 500) {
      await assert.rejects(()=>api.refreshSession(),/try again/);
      assert.equal(await api.getAccessToken(),"expired");
      assert.equal(events.length,0);
    } else {
      assert.equal(await api.refreshSession(),false);
      assert.equal(storage.size,0);
      assert.deepEqual(events,[false]);
    }
  }
});

test("a late rejection cannot clear a newer login", async () => {
  let finish;
  const { api } = loadApi(() => new Promise(resolve => {finish=resolve}));
  await api.setSession("old","old-refresh");
  const rotating = api.refreshSession();
  await new Promise(resolve=>setImmediate(resolve));
  await api.setSession("new","new-refresh");
  finish({ok:false,status:401});
  assert.equal(await rotating,false);
  assert.equal(await api.getAccessToken(),"new");
});
