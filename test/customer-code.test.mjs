import assert from "node:assert/strict";
import test from "node:test";
import { customerCodeSearchTerm, formatCustomerCode } from "../src/lib/customer-code.ts";
import { isCustomerTrackingId } from "../src/lib/tiktok-attribution.ts";

test("the displayed code preserves all digits and searches the original tracking ID", () => {
  const id = "mht_00000001a2b3c4d500000000f1e2d3c4";
  const displayed = formatCustomerCode(id);
  assert.equal(displayed, "MHT-00000001-A2B3C4D5-00000000-F1E2D3C4");
  assert.equal(customerCodeSearchTerm(displayed), id);
  assert.equal(customerCodeSearchTerm(displayed.toLowerCase()), id);
  assert.equal(customerCodeSearchTerm("MHT-00000001-A2B3"), "mht_00000001a2b3");
  assert.equal(customerCodeSearchTerm(id), id);
  assert.equal(isCustomerTrackingId(displayed), false);
  assert.equal(isCustomerTrackingId(id), true);
});

test("names, emails, partial searches, and legacy values are preserved", () => {
  for (const value of ["Nguyễn An", "an@example.com", "mht_a2b3", "MHT-NEWHOUSE"]) {
    assert.equal(customerCodeSearchTerm(value), value);
    assert.equal(formatCustomerCode(value), value);
  }
});
