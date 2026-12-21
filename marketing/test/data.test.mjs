import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import fs from "node:fs";
import vm from "node:vm";

function load(file, deps, fetch) {
  const source = fs.readFileSync(
    new URL("../app/" + file + ".ts", import.meta.url),
    "utf8",
  );
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require: (key) => deps[key],
    fetch,
    AbortSignal,
  });
  return exports;
}
const catalog = load("catalog", {});
async function run(responses) {
  const requested = [];
  const { loadSite } = load(
    "data",
    { "./catalog": catalog, "./config": { api: "" } },
    async (path) => {
      requested.push(path);
      if (!(path in responses)) throw Error("Offline");
      return { ok: responses[path] !== null, json: () => responses[path] };
    },
  );
  const result = await loadSite();
  assert.deepEqual(requested.sort(), [
    "/auth/features",
    "/launch/pricing",
    "/launch/stats",
  ]);
  return JSON.parse(JSON.stringify(result));
}
test("read public data only and allowlist fields before passing them to the browser", async () => {
  const counts = { customers: 0, appointments: 2, partners: 3, active: 1 };
  const plan = {
    name: "Business",
    monthly: 5,
    annual: 55,
    limits: { staff: 3, reports: false },
  };
  assert.deepEqual(
    await run({
      "/auth/features": { ai: true },
      "/launch/pricing": [
        { ...plan, admin: "example", limits: { ...plan.limits, private: 42 } },
      ],
      "/launch/stats": { ...counts, email: "hidden" },
    }),
    { counts, plans: [plan], ai: true },
  );
});
test("hide incomplete statistics and handle empty or unreachable pricing", async () => {
  assert.deepEqual(await run({}), { plans: null, counts: null, ai: false });
  assert.deepEqual(
    await run({
      "/auth/features": { ai: false },
      "/launch/stats": { customers: 4 },
      "/launch/pricing": [],
    }),
    { plans: [], counts: null, ai: false },
  );
  assert.deepEqual(
    await run({
      "/launch/stats": null,
      "/launch/pricing": [{ name: "Bad", monthly: -1, annual: 0 }],
    }),
    { plans: [], counts: null, ai: false },
  );
});
