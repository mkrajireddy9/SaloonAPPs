const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const vm = require("node:vm");
const exportsForTest = {};
const source = fs.readFileSync(
  require.resolve("../../halo-register.ts"),
  "utf8",
);
vm.runInNewContext(
  ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText,
  { exports: exportsForTest },
);
const { Register } = exportsForTest;

function fixture() {
  const output = {};
  const data = {
    settings: { legal: "Shop", rate: 1800 },
    today: "2026-12-21",
    from: "2026-12-21",
    to: "2026-12-21",
    services: [{ name: "Wash", price: 200 }],
    stock: [{ name: "Oil", units: 4, price: 10000, cost: 5000 }],
    contacts: [],
    open: [],
    branches: [],
    stylists: [],
    appointments: { received: "11800", tax: "1800" },
    entries: [],
    nextId: "once",
  };
  const r = new Register(
    {
      request: async (path, opts) => {
        if (opts) {
          output.body = JSON.parse(opts.body);
          return { number: "H0001" };
        }
        return data;
      },
      print: async (html) => {
        output.html = html;
      },
    },
    () => {},
  );
  return { data, r, output };
}
test("shared register totals, confirmation and tender reset on both clients", async () => {
  const { r, output } = fixture();
  await r.refresh();
  r.go("New bill");
  r.blocks()[0].actions[0][1]();
  r.blocks()[0].actions[1][1]();
  r.set("buyer", "Test");
  r.set("cash", "100");
  r.set("card", "254");
  assert.equal(r.blocks().at(-1).metrics[2][1], "₹354.00");
  assert.equal(r.blocks().at(-1).metrics[3][1], "₹0.00");
  r.blocks().at(-1).actions[0][1]();
  assert.equal(output.body, undefined);
  await r.commit();
  assert.equal(output.body.kind, "sale");
  assert.equal(output.body.data.lines.length, 2);
  assert.equal(r.section, "Invoices");
  r.set("cash", "100");
  r.go("New bill");
  assert.equal(r.form.cash, undefined);
});
test("printable tax invoices escape customer details and reports separate cost and cash", async () => {
  const { r, data, output } = fixture();
  data.entries = [
    {
      kind: "sale",
      number: "H0001",
      extra: "0",
      details: {
        buyer: "<b>Buyer</b>",
        settings: { legal: "Shop", gstin: "test", rate: 1800 },
        lines: [],
        subtotal: 30000,
        tax: 5400,
        total: 35400,
        cost: 5000,
        paid: 35400,
        cash: 35400,
        upi: 0,
        card: 0,
      },
    },
    { kind: "expense", details: { method: "cash", cost: 1000 } },
  ];
  await r.refresh();
  r.go("Invoices");
  await r.blocks().at(-1).actions[0][1]();
  assert.match(output.html, /&lt;b&gt;Buyer/);
  assert.match(output.html, /CGST ₹27.00 · SGST ₹27.00/);
  r.go("Report");
  const totals = Object.fromEntries(r.blocks()[1].metrics);
  assert.equal(totals["Estimated operating profit"], "₹340.00");
  assert.equal(totals["Cash less cash expenses"], "₹344.00");
});
