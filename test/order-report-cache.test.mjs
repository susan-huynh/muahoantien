import assert from "node:assert/strict";
import test from "node:test";
import { createOrderReportCache } from "../src/lib/order-report-cache.ts";

test("scheduled and on-demand refreshes share the same in-flight report", async () => {
  let calls = 0;
  let clock = 1000;
  const cache = createOrderReportCache(100, () => clock);
  const report = { partial: false };
  const load = async () => {
    calls++;
    return report;
  };
  const scheduled = cache.refresh(load, true);
  const onDemand = cache.refresh(load);
  assert.equal(onDemand, scheduled);
  assert.equal(await scheduled, report);
  clock = 1050;
  assert.equal(await cache.refresh(load), report);
  assert.equal(calls, 1);
  assert.equal(cache.display(report).updatedAt, 1000);
});

test("an incomplete or failed report preserves the last complete display without returning stale data to the wallet", async () => {
  let clock = 1000;
  const cache = createOrderReportCache(100, () => clock);
  const complete = { partial: false };
  const partial = { partial: true };
  const fail = async () => { throw new Error("Unavailable"); };

  assert.deepEqual(cache.display(await cache.refresh(fail)), { report: null, updatedAt: null, stale: false });
  assert.equal(await cache.refresh(async () => complete, true), complete);
  for (const load of [async () => partial, fail]) {
    clock += 100;
    const report = await cache.refresh(load);
    assert.notEqual(report, complete);
    assert.deepEqual(cache.display(report), { report: complete, updatedAt: 1000, stale: true });
  }
  clock += 100;
  assert.equal(cache.display(await cache.refresh(async () => complete)).updatedAt, clock);
});
