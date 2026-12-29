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
  const deps = { mongodb: {}, "./wallet-db": {}, "./wallet-mongo": {} };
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
  return { env, orders, requests, history, customer, tag };
}

const endpoint = "https://riohub.vn/api/v1/partner/tiktok/affiliate/orders";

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
