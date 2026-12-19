import assert from "node:assert/strict";
import test from "node:test";
import { rioCommission, summarizeRioOrder } from "../src/lib/riohub-commission.ts";

test("placed orders remain visible before payment and before an estimate exists", () => {
  assert.deepEqual(rioCommission({ status: 1, settlement_status: "AWAITING PAYMENT", est_commission: null }),
    { status: "awaitingPayment", amount: null });
  assert.deepEqual(rioCommission({ status: 1, settlement_status: "To-SETTLE" }),
    { status: "pending", amount: null });
  assert.deepEqual(rioCommission({ status: 1, est_commission: "0.00" }), { status: "pending", amount: 0 });
});

test("cancellation is separate from a refund and neither pays commission", () => {
  for (const state of ["CANCELED", "cancelled"]) {
    assert.deepEqual(rioCommission({ status: 3, settlement_status: state, est_commission: "20" }),
      { status: "cancelled", amount: 0 });
  }
});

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
  for (const amount of [null, undefined, ""]) {
    assert.deepEqual(rioCommission({ ...row, status: 2, actual_commission: amount }), { status: "confirmed", amount: null });
  }
  for (const amount of ["bad", -1, Infinity, [1000]]) {
    assert.throws(() => rioCommission({ ...row, status: 2, actual_commission: amount }));
  }
  assert.throws(() => rioCommission({ ...row, status: 4 }));
});

test("all items settle before a multi-item order is approved and estimates cannot settle it", () => {
  const paid = rioCommission({ status: 2, actual_commission: "4250" });
  const pending = rioCommission({ status: 1 });
  const cancelled = rioCommission({ status: 3, payment_status: "CANCELLED" });
  const refunded = rioCommission({ status: 3, settlement_status: "REFUNDED" });
  assert.deepEqual(summarizeRioOrder([paid, pending]), { status: "pending", amount: null });
  assert.deepEqual(summarizeRioOrder([paid, cancelled]), { status: "confirmed", amount: 4250 });
  assert.deepEqual(summarizeRioOrder([paid, paid]), { status: "confirmed", amount: 8500 });
  assert.deepEqual(summarizeRioOrder([refunded, cancelled]), { status: "refunded", amount: 0 });
});
