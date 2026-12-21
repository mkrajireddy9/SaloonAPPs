const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { spreadsheet } = require("../dist/business/import");
test("XLSX and CSV normalize to identical service rows", async () => {
  const file = readFileSync(__dirname + "/fixtures/services.xlsx").toString(
    "base64",
  );
  const result = await spreadsheet(file, "services");
  assert.deepEqual(result, [
    { name: "Classic cut", price: 350, durationMinutes: 45, active: true },
  ]);
  assert.deepEqual(
    await spreadsheet(
      Buffer.from("name,price,minutes\nClassic cut,350,45").toString("base64"),
      "services",
    ),
    result,
  );
  await assert.rejects(() => spreadsheet(file, "customers"), /columns/);
  await assert.rejects(
    () =>
      spreadsheet(
        Buffer.from("name,price,minutes\nCut,1,45\nCut,2,15").toString(
          "base64",
        ),
        "services",
      ),
    /row 3/,
  );
});
