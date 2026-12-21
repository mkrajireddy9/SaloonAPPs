const test = require("node:test");
const assert = require("node:assert/strict");
const { PaymentService } = require("../dist/payments/payment.service.js");
const { UserRole } = require("../dist/auth/user.entity.js");

test("payment creation rejects an appointment the guest does not own", async () => {
  const payments = { findOne: async () => null };
  const appointments = {
    findOne: async () => ({
      id: "appointment-1",
      guestEmail: "owner@example.com",
      status: "Requested",
    }),
  };
  const service = new PaymentService(payments, appointments);
  await assert.rejects(
    () =>
      service.create(
        { appointmentId: "appointment-1", idempotencyKey: "key-1" },
        { email: "other@example.com", role: UserRole.USER },
      ),
    /cannot pay for this appointment/,
  );
});

test("payment creation reports a missing appointment", async () => {
  const service = new PaymentService(
    { findOne: async () => null },
    { findOne: async () => null },
  );
  await assert.rejects(
    () =>
      service.create(
        { appointmentId: "missing", idempotencyKey: "key-2" },
        { email: "guest@example.com", role: UserRole.USER },
      ),
    /Appointment not found/,
  );
});

function paymentFixture(overrides = {}) {
  const payment = { id: "payment-123", provider: "razorpay", providerPaymentId: "pay_123", total: 250, currency: "INR", status: "Paid", ...overrides };
  const saved = [];
  const repo={ findOne: async () => payment, save: async value => { saved.push({ ...value }); return value; } };
  repo.manager={transaction:fn=>fn(repo)};
  const service = new PaymentService(repo, {}, { completeReferral: async () => {} });
  return { payment, saved, service };
}

test("webhook rejects missing and incorrect secrets before accessing payments", async t => {
  const service = new PaymentService({ findOne: () => assert.fail("must not query payments") }, {});
  const previous = process.env.PAYMENT_WEBHOOK_SECRET;
  t.after(() => { if (previous === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET; else process.env.PAYMENT_WEBHOOK_SECRET = previous; });
  delete process.env.PAYMENT_WEBHOOK_SECRET;
  await assert.rejects(() => service.webhook({ providerPaymentId: "pay_123", status: "paid" }), /Invalid payment webhook secret/);
  process.env.PAYMENT_WEBHOOK_SECRET = "configured-secret";
  await assert.rejects(() => service.webhook({ providerPaymentId: "pay_123", status: "paid" }, "wrong"), /Invalid payment webhook secret/);
});

function configureRazorpay(t) {
  for (const name of ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET"]) {
    const previous = process.env[name];
    t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
    process.env[name] = "test-secret";
  }
}

test("Razorpay refunds use stable retries and retain paid status until processing completes", async t => {
  configureRazorpay(t);
  const requests = [];
  let status = "pending";
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url, options });
    return { ok: true, json: async () => ({ id: "rfnd_123", payment_id: "pay_123", amount: 25000, status }) };
  });
  const { service, saved, payment } = paymentFixture();
  const pending = await service.refund(payment.id, { reason: "Cancelled" });
  assert.equal(pending.refundStatus, "pending");
  assert.equal(payment.status, "Paid");
  assert.equal(saved.length, 1);assert.equal(saved[0].refundPending,true);assert.equal(saved[0].status,"Paid");
  status = "processed";
  await service.refund(payment.id, { reason: "Changed reason" });
  assert.equal(saved.at(-1).status, "Refunded");
  assert.equal(requests[0].url, "https://api.razorpay.com/v1/payments/pay_123/refund");
  assert.equal(requests[0].options.body, requests[1].options.body);
  assert.equal(requests[0].options.headers["X-Refund-Idempotency"], requests[1].options.headers["X-Refund-Idempotency"]);
});

test("provider refund errors never mark a payment refunded", async t => {
  configureRazorpay(t);
  t.mock.method(globalThis, "fetch", async () => ({ ok: false }));
  const { service, payment, saved } = paymentFixture();
  await assert.rejects(() => service.refund(payment.id, {}), /could not refund/);
  assert.equal(payment.status, "Paid");
  assert.equal(saved.length, 0);
});

test("Razorpay webhook authenticates raw bytes and confirms full refunds", async t => {
  configureRazorpay(t);
  const { createHmac } = require("node:crypto");
  const { service, saved } = paymentFixture();
  const body = Buffer.from(JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { payment_id: "pay_123", amount: 25000, status: "processed" } } } }));
  await assert.rejects(() => service.razorpayWebhook(body, "bad-signature"), /Invalid Razorpay webhook signature/);
  assert.equal(saved.length, 0);
  const signature = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest("hex");
  await service.razorpayWebhook(body, signature);
  assert.equal(saved[0].status, "Refunded");
});

test("delayed webhook events cannot reverse completed refunds", async t => {
  const previous = process.env.PAYMENT_WEBHOOK_SECRET;
  process.env.PAYMENT_WEBHOOK_SECRET = "webhook-test-secret";
  t.after(() => { if (previous === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET; else process.env.PAYMENT_WEBHOOK_SECRET = previous; });
  const { service, saved } = paymentFixture({ status: "Refunded" });
  const result = await service.webhook({ providerPaymentId: "pay_123", status: "paid" }, "webhook-test-secret");
  assert.equal(result.status, "Refunded");
  assert.equal(saved.length, 0);
});

test("signed partial refund events do not mark a full payment refunded", async t => {
  configureRazorpay(t);
  const { createHmac } = require("node:crypto");
  const { service, saved } = paymentFixture();
  const body = Buffer.from(JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { payment_id: "pay_123", amount: 100, status: "processed" } } } }));
  const signature = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(body).digest("hex");
  await assert.rejects(() => service.razorpayWebhook(body, signature), /does not match the full payment/);
  assert.equal(saved.length, 0);
});
