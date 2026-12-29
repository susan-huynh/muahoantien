import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

// Run the real server modules with isolated environment and database doubles.
function fixture(interval, frozen = false) {
  const sql = [];
  let calls = 0;
  const client = {
    release() {},
    async query(statement) {
      sql.push(statement.trim());
      if (statement.includes("FROM wallet_sync")) return { rows: [{ checked_at: "1", frozen }] };
      if (statement.includes("WITH funds")) return { rows: [{ available: "50000" }] };
      return { rows: [] };
    },
  };
  const deps = {
    "./wallet-db": { walletPool: () => ({ ...client, connect: async () => client }) },
    "./wallet-bank": { bankKey: () => true },
    "./wallet-mongo": { mongoBackendSelected: () => false },
    "./riohub": { rioConfig: () => ({}) },
    "./tiktok-attribution": { isCustomerTrackingId: () => true },
    "./order-report-cache": { createOrderReportCache: () => ({ refresh() { calls++; throw Error("Unexpected refresh"); } }) },
  };
  function load(name) {
    const source = readFileSync(new URL("../src/lib/" + name + ".ts", import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    });
    const exports = {};
    const env = { ORDER_SYNC_INTERVAL_SECONDS: interval, MOCK_MODE: "false" };
    runInNewContext(outputText, { exports, require: id => deps[id] ?? {}, process: { env } });
    return exports;
  }
  deps["./order-sync-policy"] = load("order-sync-policy");
  deps["./order-history"] = {
    getWalletOrderSnapshot() { calls++; return { checkedAt: 2, credits: [], disputed: [] }; },
  };
  return { sql, calls: () => calls, wallet: load("wallet"), history: load("order-history") };
}

test("zero interval reads saved wallet and history without refresh or row locks", async () => {
  for (const frozen of [false, true]) {
    const { sql, calls, wallet, history } = fixture(" 0 ", frozen);
    assert.equal(await wallet.syncWalletOrders(), false);
    const result = await wallet.readWallet("customer");
    assert.equal(result.available, "50000");
    assert.equal(result.canWithdraw, !frozen);
    assert.match(sql[0], /READ ONLY$/);
    assert.equal(sql.at(-1), "COMMIT");
    const orders = await history.getOrderHistory("customer", true);
    assert.equal(orders.kind, "available");
    assert.equal(orders.orders.length, 0);
    assert.equal(calls(), 0);
    assert.doesNotMatch(sql.join(" "), /\b(INSERT|UPDATE|DELETE|MERGE|CREATE)\b/i);
  }
});

test("positive interval still reconciles a newer snapshot on wallet open", async () => {
  const { sql, calls, wallet } = fixture("900");
  assert.equal((await wallet.readWallet("customer")).available, "50000");
  assert.equal(calls(), 1);
  assert.match(sql.join(" "), /UPDATE wallet_sync SET checked_at/);
});
