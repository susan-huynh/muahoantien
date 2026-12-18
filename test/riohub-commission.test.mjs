import assert from "node:assert/strict";
import test from "node:test";
import { rioCommission } from "../src/lib/riohub-commission.ts";

test("RioHub refunds override estimates even if the refund counters are still zero", () => {
  const row = { status: 3, fully_refunded: 0, refunded_quantity: 0, est_commission: "10521.00", actual_commission: null };
  const refunded = { status: "refunded", amount: 0 };
  assert.deepEqual(rioCommission({ ...row, settlement_status: "REFUNDED" }), refunded);
  assert.deepEqual(rioCommission({ ...row, payment_status: "REFUNDED" }), refunded);
  assert.deepEqual(rioCommission({ ...row, status: 2, fully_refunded: 1 }), refunded);
  assert.deepEqual(rioCommission(row), { status: "rejected", amount: 0 });
});

test("RioHub settled orders use actual commissions and never fall back to estimates", () => {
  const row = { est_commission: "1500.50", actual_commission: "1020.00" };
  assert.deepEqual(rioCommission({ ...row, status: 1 }), { status: "pending", amount: 1500.5 });
  assert.deepEqual(rioCommission({ ...row, status: 2 }), { status: "confirmed", amount: 1020 });
  for (const amount of [null, "bad", -1, Infinity, "", [1000]]) {
    assert.throws(() => rioCommission({ ...row, status: 2, actual_commission: amount }));
  }
  assert.throws(() => rioCommission({ ...row, status: 4 }));
});
