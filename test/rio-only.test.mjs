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
    "./wallet-db": { walletPool: () => ({ query: async sql => {
      assert.match(sql, /^SELECT .* FROM wallet_credits /);
      return { rows: saved };
    } }) },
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
  return { env, orders, requests, history, customer, tag, saved, tracking: load("./tiktok-attribution") };
}

const endpoint = "https://riohub.vn/api/v1/partner/tiktok/affiliate/orders";

function appModule(path, deps) {
  const text = readFileSync(new URL("../src/app/" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(text, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  runInNewContext(outputText, { exports, URLSearchParams, require: id => deps[id] ?? {} });
  return exports;
}

function adminPage(path, deps) {
  const page = appModule("quan-tri/" + path, deps).default;
  return params => page({ searchParams: Promise.resolve(params) });
}

test("both admin pages check the session before requesting any provider data", async () => {
  for (const customer of [null, { cashbackId: "ordinary" }]) {
    let calls = 0;
    const deps = {
      "@/lib/auth": { getCustomer: async () => customer, isWalletAdmin: id => id === "admin" },
      "next/navigation": {
        redirect(path) { throw Error("redirect " + path); },
        notFound() { throw Error("not found"); },
      },
      "@/lib/order-history": { getAdminOrderReport: async () => { calls++; } },
    };
    for (const path of ["page.tsx", "tai-khoan/page.tsx"]) {
      await assert.rejects(adminPage(path, deps)({ customer: "mht_" + "b".repeat(32) }),
        customer ? /not found/ : /redirect \/dang-nhap/);
    }
    assert.equal(calls, 0);
  }
});

test("the orders tab uses only the session owner and never mounts the wallet or sync", async () => {
  const { customer, history } = fixture();
  let signedIn = false;
  const renders = [];
  const jsx = (type, props) => {
    if (typeof type === "function") renders.push([type.name, props.customerId]);
    return props.children;
  };
  const page = appModule("dang-nhap/page.tsx", {
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "@/lib/auth": { getCustomer: async () => signedIn ? { cashbackId: customer } : null, isWalletAdmin: () => false },
    "@/lib/order-sync-policy": { orderSyncDisabled: () => true },
    "@/lib/order-history": history,
    "@/lib/customer-codes": { displayCustomerCode: async () => "test" },
    "./order-history": { OrderHistory() {} },
    "./wallet-panel": { WalletPanel() {} },
    "../order-refresh": { OrderRefresh() {} },
  }).default;
  const params = { section: "orders", customer: "mht_" + "b".repeat(32), customerId: "other" };
  await page({ searchParams: Promise.resolve(params) });
  assert.deepEqual(renders, []);
  signedIn = true;
  await page({ searchParams: Promise.resolve({ rio: "1" }) });
  assert.deepEqual(renders.splice(0), [["WalletPanel", customer]]);
  for (const query of [params, { ordersMonth: "2026-12" }, { ordersPage: "2" }]) {
    await page({ searchParams: Promise.resolve(query) });
    assert.deepEqual(renders.splice(0), [["OrderHistory", customer]]);
  }
});

test("personal status matches admin while only confirmed actual commission yields a positive credit", async () => {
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
  assert.equal((await history.getOrderHistory("")).kind, "unavailable");
  assert.deepEqual(requests, []);
  const personal = await history.getOrderHistory(customer);
  assert.equal(personal.kind, "available");
  assert.equal(Object.hasOwn(personal, "ordersByCustomer"), false);
  const admin = await history.getAdminOrderReport();
  const visible = admin.ordersByCustomer.get(customer);
  assert.deepEqual(personal.orders, visible);
  assert.equal(visible.length, 5);
  assert.deepEqual(Object.fromEntries(visible.map(o => [o.id, history.orderStatusLabels[o.status]])), {
    1: "Đã duyệt", 2: "Chờ duyệt", 3: "Hoàn trả", 4: "Chờ duyệt", 5: "Đã hủy",
  });
  assert.ok(visible.filter(o => ["3", "5"].includes(o.id)).every(o => o.cashback === 0));
  assert.equal((await history.getOrderHistory("mht_" + "b".repeat(32))).orders.length, 0);
  assert.deepEqual(requests, [endpoint]);
  const snapshot = await history.getWalletOrderSnapshot(true);
  assert.deepEqual(Array.from(snapshot.credits, c => [c.order_id, c.amount]), [["1", 800], ["3", 0], ["5", 0]]);
});

test("account counts and profiles match the dashboard without wallet credits or cross-account leaks", async () => {
  const { history, orders, customer, tag, tracking, requests } = fixture();
  const other = "mht_" + "b".repeat(32);
  const row = { sub_id: tag, sku_id: "7", create_time: 1798000000, currency: "VND",
    status: 3, settlement_status: "REFUNDED" };
  orders.push({ ...row, order_id: "10001" }, { ...row, order_id: "10002" },
    { ...row, order_id: "10003", status: 1, settlement_status: "TO_SETTLE",
      sub_id: tracking.createTrackingTag(other).replace(".", "-") },
    { ...row, order_id: "10004", sub_id: "" });
  const dashboard = await history.getAdminOrderReport();
  assert.equal(dashboard.ordersByCustomer.get(customer).length, 2);
  assert.equal(dashboard.ordersByCustomer.get(other).length, 1);

  // Render the account page's text without mounting unrelated UI components.
  const text = (_, props) => [props.children].flat(Infinity).filter(Boolean).join("");
  const accounts = adminPage("tai-khoan/page.tsx", {
    "react/jsx-runtime": { jsx: text, jsxs: text },
    "@/lib/auth": { getCustomer: async () => ({ cashbackId: "admin" }), isWalletAdmin: id => id === "admin" },
    "@/lib/order-history": history,
    "@/lib/order-sync-policy": { orderSyncDisabled: () => true },
    "@/lib/tiktok-attribution": tracking,
    "@/lib/customer-code": { customerCodeSearchTerm: value => value },
    "@/lib/customer-directory": {
      customerDirectory: async (page, id, search, buyers) => ({
        accounts: buyers.map(key => ({ id: key, name: key, last_login: new Date() })), linked: new Set(),
      }),
    },
    "@/lib/customer-accounts": { accountPageSize: 25, listCustomerWithdrawalHistory: async () => [] },
    "@/lib/shopee-history": { shopeeHistory: async () => ({ total: 0 }) },
    "@/lib/wallet": { readWalletReview: async () => null },
    "@/types/affiliate": { PLATFORM_NAMES: { tiktok: "TikTok Shop" } },
  });
  const list = await accounts({});
  assert.match(list, /Lịch sử mua sắm \(2\)/);
  assert.match(list, /Lịch sử mua sắm \(1\)/);
  const detail = await accounts({ customer });
  assert.match(detail, /10001TikTok ShopHoàn trả/);
  assert.match(detail, /10002TikTok ShopHoàn trả/);
  assert.doesNotMatch(detail, /10003|10004/);
  const second = await accounts({ customer: other });
  assert.match(second, /10003TikTok ShopChờ duyệt/);
  assert.doesNotMatch(second, /10001|10002|10004/);
  const { OrderHistory } = appModule("dang-nhap/order-history.tsx", {
    "react/jsx-runtime": { jsx: text, jsxs: text },
    "@/lib/order-history": history,
    "@/types/affiliate": { PLATFORM_NAMES: { tiktok: "TikTok Shop" } },
  });
  const firstHistory = await OrderHistory({ customerId: customer, requestedPage: 1 });
  assert.match(firstHistory, /10001.*Hoàn trả/);
  assert.match(firstHistory, /10002.*Hoàn trả/);
  assert.doesNotMatch(firstHistory, /10003|10004|RioHub/);
  const secondHistory = await OrderHistory({ customerId: other, requestedPage: 1 });
  assert.match(secondHistory, /10003.*Chờ duyệt.*Hoàn dự kiến/);
  assert.doesNotMatch(secondHistory, /10001|10002|10004|RioHub/);
  assert.deepEqual(requests, [endpoint]);
});

test("provider outage never fabricates a status or returns another customer's saved credits", async () => {
  const { history, customer, saved, env } = fixture();
  delete env.RIOHUB_API_KEY;
  assert.equal((await history.getOrderHistory(customer)).kind, "unavailable");
  saved.push({ id: "42", customer, amount: "150" },
    { id: "43", customer: "mht_" + "b".repeat(32), amount: "200" },
    { id: "44", customer, amount: "300", disputed: true });
  const result = await history.getOrderHistory(customer);
  assert.equal(result.partial, true);
  assert.deepEqual(Array.from(result.orders, o => o.id), ["42"]);
  assert.equal(await history.getWalletOrderSnapshot(), null);
});

test("conflicting signed owners cannot see the same order or receive credit for it", async () => {
  const { history, orders, customer, tag, tracking, saved } = fixture();
  const other = "mht_" + "b".repeat(32);
  const row = { order_id: "42", create_time: 1798000000, currency: "VND", status: 2, actual_commission: "1000" };
  orders.push({ ...row, sku_id: "1", sub_id: tag },
    { ...row, sku_id: "2", sub_id: tracking.createTrackingTag(other).replace(".", "-") });
  saved.push({ id: "42", customer, amount: "800" });
  for (const id of [customer, other]) assert.equal((await history.getOrderHistory(id)).orders.length, 0);
  const snapshot = await history.getWalletOrderSnapshot();
  assert.equal(snapshot.credits.length, 0);
  assert.deepEqual(Array.from(snapshot.disputed), ["42"]);
});

test("one unverified SKU blocks the whole order in either row order", async () => {
  const { history, orders, customer, tag } = fixture();
  const row = { sub_id: tag, sku_id: "1", order_id: "42", create_time: 1798000000,
    currency: "VND", status: 2, actual_commission: "1000" };
  orders.push(row, { ...row, sku_id: "2", status: 1, sub_id: "" });
  for (let i = 0; i < 2; i++) {
    assert.equal((await history.getWalletOrderSnapshot(true)).credits.length, 0);
    assert.equal((await history.getAdminOrderReport()).ordersByCustomer.has(customer), false);
    assert.equal((await history.getOrderHistory(customer)).orders.length, 0);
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
