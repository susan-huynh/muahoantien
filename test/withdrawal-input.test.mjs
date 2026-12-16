import assert from "node:assert/strict";
import test from "node:test";
import { parseWithdrawalInput, withdrawalAvailability } from "../src/lib/withdrawal-input.ts";

const requestKey = "10000000-2000-4000-8000-300000000000";

function withdrawal(changes = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ requestKey, amount: "10000", accountNumber: " 000000008877 ",
    accountHolder: "  Nguyễn Văn Mẫu  ", ...changes })) {
    data.set(key, value);
  }
  return data;
}

test("withdrawal is available only when both funds and synchronization are ready", () => {
  assert.equal(withdrawalAvailability("16000", true), "ready");
  assert.equal(withdrawalAvailability("0", true), "empty");
  assert.equal(withdrawalAvailability("16000", false), "unavailable");
  assert.equal(withdrawalAvailability("0", false), "unavailable");
});

test("withdrawal normalization preserves the account number and Vietnamese account holder", () => {
  assert.deepEqual(parseWithdrawalInput(withdrawal(), "Vietcombank"), {
    requestKey, amount: 10000, bank: "Vietcombank", accountNumber: "000000008877", accountHolder: "Nguyễn Văn Mẫu",
  });
});

test("withdrawal rejects a missing bank, invalid amount, invalid account and invalid request key", () => {
  assert.equal(parseWithdrawalInput(withdrawal(), undefined), null);
  for (const changes of [{ amount: "0" }, { amount: "1.5" }, { amount: "1e4" }, { amount: "1000000000000000" },
    { accountNumber: "1122" }, { accountHolder: "Nguyen 123" }, { requestKey: "invalid" }]) {
    assert.equal(parseWithdrawalInput(withdrawal(changes), "Vietcombank"), null);
  }
});
