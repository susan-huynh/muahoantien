import assert from "node:assert/strict";
import test from "node:test";
import { parseSupportRequest, supportMessageLimit } from "../src/lib/support-request.ts";
import { getSupportDelivery, sendSupportMail, supportReplyEmail } from "../src/lib/support-mail.ts";

const formValues = {
  requestId: "eb70a223-956e-4cbe-8014-eb52fb76465c",
  topic: "missing", platform: "shopee", orderId: " ORDER-123 ", message: " Đơn chưa xuất hiện. ",
};

function formWith(values = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries({ ...formValues, ...values })) form.set(name, value);
  return form;
}

test("support accepts a contact address only when the signed-in account has no email", () => {
  const form = formWith({ replyEmail: "reply@example.com" });
  assert.equal(supportReplyEmail(null, form), "reply@example.com");
  assert.equal(supportReplyEmail("account@example.com", form), "account@example.com");
  assert.equal(supportReplyEmail(undefined, formWith()), null);
  assert.equal(supportReplyEmail("", formWith({ replyEmail: "a@b.vn\nBcc: x@y.vn" })), null);
});

test("support request accepts both issues and all three marketplaces", () => {
  for (const topic of ["missing", "delayed"]) {
    for (const platform of ["shopee", "lazada", "tiktok"]) {
      const request = parseSupportRequest(formWith({ topic, platform }));
      assert.equal(request?.topic, topic);
      assert.equal(request?.platform, platform);
      assert.equal(request?.orderId, "ORDER-123");
      assert.equal(request?.message, "Đơn chưa xuất hiện.");
    }
  }
});

test("support request rejects incomplete and invalid form submissions", () => {
  for (const values of [
    { topic: "other" }, { platform: "other" }, { orderId: "ORDER\n123" }, { orderId: " " },
    { message: " " }, { message: "x".repeat(supportMessageLimit + 1) }, { requestId: "not-a-uuid" },
  ]) {
    assert.equal(parseSupportRequest(formWith(values)), null);
  }
});

const mailEnv = {
  MOCK_MODE: "false", SUPPORT_EMAIL: "help@example.com", SUPPORT_FROM_EMAIL: "support@example.org", RESEND_API_KEY: "re_test_only",
};
const request = {
  ...formValues, orderId: "ORDER-123", message: "Đơn chưa xuất hiện.\nNhờ kiểm tra giúp.",
  topic: "Thiếu đơn hàng", marketplace: "Shopee", customerId: "test-customer", replyTo: "customer@example.net",
};

test("support delivery requires complete server configuration and simulation never sends email", async () => {
  assert.equal(getSupportDelivery({ ...mailEnv, RESEND_API_KEY: "" }), null);
  assert.equal(getSupportDelivery({ ...mailEnv, SUPPORT_EMAIL: "help@example.com,other@example.com" }), null);
  assert.equal(getSupportDelivery({ ...mailEnv, MOCK_MODE: "true", NODE_ENV: "production" }), null);
  const localLive = { ...mailEnv, MOCK_MODE: "true", NODE_ENV: "development", SUPPORT_EMAIL_MODE: "live" };
  assert.equal(getSupportDelivery(localLive)?.mode, "email");
  assert.equal(getSupportDelivery({ ...localLive, SUPPORT_FROM_EMAIL: "" }), null);
  assert.equal(getSupportDelivery({ ...localLive, NODE_ENV: "production" }), null);

  const delivery = getSupportDelivery({ ...mailEnv, MOCK_MODE: "true", NODE_ENV: "development" });
  assert.equal(delivery?.mode, "simulation");
  let called = false;
  assert.equal(await sendSupportMail(delivery, request, async () => { called = true; return new Response(); }), "simulated");
  assert.equal(called, false);
});

test("email goes to the configured inbox with order details and a stable key for retries", async () => {
  const delivery = getSupportDelivery(mailEnv);
  const calls = [];
  const send = async (url, options) => {
    calls.push({ url, headers: options.headers, body: JSON.parse(options.body) });
    return Response.json({ id: "email-test-id" });
  };
  assert.equal(await sendSupportMail(delivery, request, send), "sent");
  assert.equal(await sendSupportMail(delivery, request, send), "sent");
  const [first, retry] = calls;
  assert.equal(first.url, "https://api.resend.com/emails");
  assert.equal(first.headers["Idempotency-Key"], retry.headers["Idempotency-Key"]);
  assert.deepEqual(first.body.to, [mailEnv.SUPPORT_EMAIL]);
  assert.deepEqual(first.body.reply_to, [request.replyTo]);
  assert.match(first.body.subject, /Shopee.*ORDER-123/);
  assert.ok(first.body.text.includes(request.message));
  assert.equal(await sendSupportMail(delivery, request, async () => new Response(null, { status: 503 })), "failed");
  assert.equal(await sendSupportMail(delivery, request, async () => Response.json({})), "failed");
});
