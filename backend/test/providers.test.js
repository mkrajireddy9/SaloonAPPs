const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { CloudinaryService } = require("../dist/media/cloudinary.service");
const { ResendMail } = require("../dist/common/integrations");
const { WhatsAppService } = require("../dist/notifications/whatsapp.service");
const { productionProblems } = require("../dist/common/production-config");
test("mock provider configuration is rejected for production", () => {
  assert.ok(
    productionProblems({ INTEGRATIONS_MOCK: "true" }).some((s) =>
      s.includes("INTEGRATIONS_MOCK"),
    ),
  );
});
test("authenticated Cloudinary transport, Resend idempotency, and provider errors use no live requests", async (t) => {
  const original = global.fetch;
  t.after(() => {
    global.fetch = original;
  });
  Object.assign(process.env, {
    NODE_ENV: "test",
    MEDIA_STORAGE: "cloudinary",
    CLOUDINARY_CLOUD_NAME: "fixture",
    CLOUDINARY_API_KEY: randomUUID(),
    CLOUDINARY_API_SECRET: randomUUID(),
    WHATSAPP_ENABLED: "true",
    WHATSAPP_MAX_PAISE: "30",
    WHATSAPP_VERIFY_TOKEN: randomUUID(),
    WHATSAPP_APP_SECRET: randomUUID(),
    WHATSAPP_ACCESS_TOKEN: randomUUID(),
    WHATSAPP_PHONE_NUMBER_ID: "fixture",
  });
  const asset = new CloudinaryService(),
    mail = new ResendMail(),
    wa = new WhatsAppService();
  global.fetch = async (url, opts) => {
    if (url.includes("cloudinary.com")) {
      assert.equal(opts.body.get("type"), "authenticated");
      assert.ok(opts.body.get("signature"));
      return Response.json({
        public_id: opts.body.get("public_id"),
        secure_url:
          "https://res.cloudinary.com/fixture/image/authenticated/fixture",
      });
    }
    assert.equal(opts.headers["Idempotency-Key"], "same");
    return Response.json({ id: "accepted" });
  };
  const upload = () => asset.upload(__filename, "image/webp", "fixture.webp");
  const sent = await upload();
  assert.match(asset.signedUrl(sent.publicId, "webp"), /authenticated\/s--/);
  assert.equal(
    await mail.send("fixture@example.invalid", "Test", "Test", "same"),
    "accepted",
  );
  global.fetch = async () => new Response(null, { status: 429 });
  await assert.rejects(
    () => wa.sendAppointmentTemplate("+919111111111", ["fixture"], "booked"),
    /rate limited/,
  );
  await assert.rejects(upload, /failed/);
  await assert.rejects(
    () => mail.send("fixture@example.invalid", "Test", "Test"),
    /rejected/,
  );
});
