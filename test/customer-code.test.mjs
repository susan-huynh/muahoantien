import assert from "node:assert/strict";
import test from "node:test";
import { customerCodeSearchTerm, formatCustomerCode, formatCustomerSearch } from "../src/lib/customer-code.ts";
import { isCustomerTrackingId } from "../src/lib/tiktok-attribution.ts";

test("short display codes search by prefix while old codes retain exact matching", () => {
  const id = "mht_00000001a2b3c4d500000000f1e2d3c4";
  const displayed = formatCustomerCode(id);
  assert.equal(displayed, "MHT-00000001-A2B3");
  assert.equal(customerCodeSearchTerm(displayed), "mht_00000001a2b3");
  assert.equal(customerCodeSearchTerm(displayed.toLowerCase()), "mht_00000001a2b3");
  assert.equal(formatCustomerSearch(customerCodeSearchTerm(displayed)), displayed);
  const legacy = "MHT-00000001-A2B3C4D5-00000000-F1E2D3C4";
  assert.equal(formatCustomerSearch(id), legacy);
  assert.equal(customerCodeSearchTerm(legacy), id);
  assert.equal(isCustomerTrackingId(customerCodeSearchTerm(displayed)), false);
  const other = id.slice(0, -1) + "5";
  assert.equal(formatCustomerCode(other), displayed);
  assert.notEqual(formatCustomerSearch(other), legacy);
  assert.equal(customerCodeSearchTerm(id), id);
  assert.equal(isCustomerTrackingId(displayed), false);
  assert.equal(isCustomerTrackingId(id), true);
});

test("admin search extracts the customer ID from a complete tracking tag", () => {
  const id = "mht_" + "12ab".repeat(8);
  const suffix = "cd34".repeat(8);
  for (const separator of ["-", "."]) {
    const tag = id + separator + suffix;
    assert.equal(customerCodeSearchTerm(tag), id);
    assert.equal(customerCodeSearchTerm(tag.toUpperCase()), id);
    assert.equal(isCustomerTrackingId(tag), false);
    assert.equal(formatCustomerCode(tag), tag);
  }
});

test("admin search leaves incomplete tags and unrelated text intact", () => {
  const id = "mht_" + "1".repeat(32);
  const suffix = "2".repeat(32);
  for (const query of [
    id + "-" + suffix.slice(1), id + "." + suffix + "a", id + "_" + suffix,
    id + "-" + suffix + "@example.org", id.slice(1) + "-" + suffix, id + "-" + "x".repeat(32),
  ]) {
    assert.equal(customerCodeSearchTerm(query), query);
  }
});

test("names, emails, partial searches, and legacy values are preserved", () => {
  for (const value of ["Nguyễn An", "an@example.com", "mht_a2b3", "MHT-NEWHOUSE"]) {
    assert.equal(customerCodeSearchTerm(value), value);
    assert.equal(formatCustomerCode(value), value);
  }
});
