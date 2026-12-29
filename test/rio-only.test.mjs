import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

function fixture() {
  const env = {
    MOCK_MODE: "false", NEXTAUTH_SECRET: "fixture", AFFILIATE_API_KEY: "obsolete",
    RIOHUB_API_KEY: "fixture", RIOHUB_CREATOR_USERNAME: "fixture",
  };
  const orders = [];
  const requests = [];
  const saved = [];
  const deps = {
    mongodb: {},
    "./wallet-db": { walletPool: () => ({ query: async () => ({ rows: saved }) }) },
    "./wallet-mongo": { mongoBackendSelected: () => false },
  };
  function load(id) {
    if (id.startsWith("node:")) return createRequire(import.meta.url)(id);
    if (deps[id]) return deps[id];
    const text = readFileSync(new URL("../src/lib/" + id + ".ts", import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(text, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const exports = deps[id] = {};
    runInNewContext(outputText, {
      exports, require: load, process: { env }, URL, URLSearchParams, AbortSignal, Buffer,
      async fetch(url) {
        requests.push(url.origin + url.pathname);
        return {
          ok: env.RIOHUB_API_KEY === "fixture",
          json: async () => ({ orders, total: orders.length, page: 1, creator_username: "fixture" }),
        };
      },
    });
    return exports;
  }
  const history = load("./order-history");
  const customer = "mht_" + "a".repeat(32);
  const tag = load("./tiktok-attribution").createTrackingTag(customer).replace(".", "-");
  return { env, orders, requests, history, customer, tag, saved };
}

const endpoint = "https://riohub.vn/api/v1/partner/tiktok/affiliate/orders";

test("dashboard checks the session before requesting any provider data", async () => {
  const text = readFileSync(new URL("../src/app/quan-tri/page.tsx", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(text, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  for (const customer of [null, { cashbackId: "ordinary" }]) {
    let calls = 0;
    const deps = {
      "@/lib/auth": { getCustomer: async () => customer, isWalletAdmin: id => id === "admin" },
      "next/navigation": {
        redirect(path) { throw Error("redirect " + path); },
        notFound() { throw Error("not found"); },
      },
      "@/lib/order-history": { getDashboardOrderReport: async () => { calls++; } },
    };
    const exports = {};
    runInNewContext(outputText, { exports, require: id => deps[id] ?? {} });
    await assert.rejects(exports.default({ searchParams: Promise.resolve({ rio: "1" }) }),
      customer ? /not found/ : /redirect \/dang-nhap/);
    assert.equal(calls, 0);
  }
});

test("only the dashboard loads RioHub statuses, even after a customer requests the former live mode", async () => {
  const { history, orders, customer, tag, saved, requests } = fixture();
  const row = { sub_id: tag, sku_id: "7", create_time: 1798000000, currency: "VND",
    status: 2, settlement_status: "SETTLED", payment_status: "SETTLED", actual_commission: "1000" };
  orders.push(
    { ...row, order_id: "1" },
    { ...row, order_id: "2", status: 1 },
    { ...row, order_id: "3", status: 3, settlement_status: "REFUNDED" },
    { ...row, order_id: "4", payment_status: "AWAITING PAYMENT" },
    { ...row, order_id: "5", status: 3, settlement_status: "CANCELLED" },
    { ...row, order_id: "6", creator_username: "someone_else" },
  );
  saved.push({ id: "3", customer, amount: "800", disputed: false });
  const stored = await history.getOrderHistory(customer);
  assert.equal(stored.orders.length, 1);
  assert.equal(stored.orders[0].merchant, "archive");
  assert.equal((await history.getOrderHistory(customer, false)).orders.length, 1);
  await history.getSavedOrderReport();
  assert.deepEqual(requests, []);
  const admin = await history.getDashboardOrderReport();
  const visible = admin.ordersByCustomer.get(customer);
  assert.equal(visible.length, 5);
  assert.deepEqual(Object.fromEntries(visible.map(o => [o.id, history.orderStatusLabels[o.status]])), {
    1: "Đã duyệt", 2: "Chờ duyệt", 3: "Hoàn trả", 4: "Chờ duyệt", 5: "Đã hủy",
  });
  assert.ok(visible.filter(o => ["3", "5"].includes(o.id)).every(o => o.cashback === 0));
  assert.equal((await history.getOrderHistory("mht_" + "b".repeat(32))).orders.length, 0);
  assert.equal((await history.getOrderHistory(customer)).orders.length, 1);
  assert.deepEqual(requests, [endpoint]);
  const snapshot = await history.getWalletOrderSnapshot(true);
  assert.deepEqual(Array.from(snapshot.credits, c => [c.order_id, c.amount]), [["1", 800], ["3", 0], ["5", 0]]);
});

test("one unverified SKU blocks the whole order in either row order", async () => {
  const { history, orders, customer, tag } = fixture();
  const row = { sub_id: tag, sku_id: "1", order_id: "42", create_time: 1798000000,
    currency: "VND", status: 2, actual_commission: "1000" };
  orders.push(row, { ...row, sku_id: "2", status: 1, sub_id: "" });
  for (let i = 0; i < 2; i++) {
    assert.equal((await history.getWalletOrderSnapshot(true)).credits.length, 0);
    assert.equal((await history.getDashboardOrderReport()).ordersByCustomer.has(customer), false);
    orders.reverse();
  }
});

test("missing RioHub configuration or failed GET never selects a fallback", async () => {
  const { env, history, requests } = fixture();
  delete env.RIOHUB_API_KEY;
  assert.equal(history.orderReportSource(), null);
  assert.equal(await history.getWalletOrderSnapshot(true), null);
  assert.deepEqual(requests, []);
  env.RIOHUB_API_KEY = "unavailable";
  assert.equal(await history.getWalletOrderSnapshot(true), null);
  assert.deepEqual(requests, [endpoint]);
});

test("only signed RioHub orders enter the snapshot even with a stale legacy key", async () => {
  const { history, customer, requests, orders, tag } = fixture();
  const row = { sku_id: "8", create_time: 1798000000, currency: "VND", status: 2, actual_commission: "1000" };
  orders.push({ ...row, order_id: "1", sub_id: tag }, { ...row, order_id: "2", sub1: customer },
    { ...row, order_id: "3", sub_id: "" });
  const snapshot = await history.getWalletOrderSnapshot(true);
  assert.equal(snapshot.credits.length, 1);
  assert.equal(snapshot.credits[0].order_id, "1");
  assert.equal(snapshot.credits[0].customer_id, customer);
  assert.equal(snapshot.credits[0].amount, 800);
  await history.getOrderImages([{ merchant: "archive", id: "2", platform: "tiktok" }]);
  assert.deepEqual(requests, [endpoint]);
});
