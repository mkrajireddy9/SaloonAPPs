const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync(require.resolve("../src/servicePricing.ts"), "utf8");
const pricing = {};
vm.runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: pricing });
const { blankItem, numericValue, servicePrice, editNumber } = pricing;

test("new services use empty fields and explicit zero remains editable", () => {
  const blank = blankItem();
  for (const field of ["price","durationMinutes","discountPrice","discountPercent"])
    assert.equal(numericValue(blank, field), "");
  const free = editNumber(blank, "price", "0");
  assert.equal(numericValue(free, "price"), "0");
  assert.equal(numericValue(editNumber(free, "price", ""), "price"), "");
});

test("percentage survives price and duration edits without a stale offer", () => {
  let row = editNumber({ ...blankItem(), discountPrice: 300 }, "discountPercent", "12.5");
  row = editNumber(row, "price", "1000");
  row = editNumber(row, "durationMinutes", "45");
  assert.equal(numericValue(row, "discountPercent"), "12.5");
  assert.equal(numericValue(row, "discountPrice"), "875");
  assert.equal(servicePrice(row), 875);
  assert.equal(servicePrice(editNumber(row, "price", "800")), 700);
});

test("manual offer, clearing a discount and 100 percent off match booking prices", () => {
  const row = editNumber({ ...blankItem(), price: 1000, discountPercent: 10 }, "discountPrice", "750");
  assert.equal(numericValue(row, "discountPercent"), "25");
  assert.equal(servicePrice(row), 750);
  assert.equal(servicePrice(editNumber(row, "discountPrice", "")), 1000);
  assert.equal(servicePrice(editNumber(row, "discountPercent", "100")), 0);
});
