const test = require("node:test");
const assert = require("node:assert/strict");
const { LaunchController } = require("../dist/business/launch.controller");

test("public stats are opt-in, aggregate-only and coalesce concurrent calls", async (t) => {
  const old = process.env.HALO_PUBLIC_STATS;
  t.after(() => {
    if (old === undefined) delete process.env.HALO_PUBLIC_STATS;
    else process.env.HALO_PUBLIC_STATS = old;
  });
  let calls = 0;
  const totals = { customers: 10, appointments: 0, active: 1, partners: 2 };
  const controller = new LaunchController({
    query: async () => {
      calls++;
      return [{ ...totals, email: "private@example.invalid" }];
    },
  });
  delete process.env.HALO_PUBLIC_STATS;
  await assert.rejects(controller.stats(), (e) => e.getStatus() === 404);
  assert.equal(calls, 0);
  process.env.HALO_PUBLIC_STATS = "true";
  assert.deepEqual(
    await Promise.all([controller.stats(), controller.stats()]),
    [totals, totals],
  );
  assert.equal(calls, 1);
});
