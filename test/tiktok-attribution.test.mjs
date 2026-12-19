import assert from "node:assert/strict";
import test, { after } from "node:test";
import { createTrackingTag, readRioTrackingTag } from "../src/lib/tiktok-attribution.ts";

const previousSecret = process.env.NEXTAUTH_SECRET;
process.env.NEXTAUTH_SECRET = "test-rio-attribution";
after(() => {
  if (previousSecret === undefined) delete process.env.NEXTAUTH_SECRET;
  else process.env.NEXTAUTH_SECRET = previousSecret;
});

const customer = "mht_" + "1".repeat(32);
const other = "mht_" + "2".repeat(32);
const tag = createTrackingTag(customer).replace(".", "-");
const otherTag = createTrackingTag(other).replace(".", "-");
const [sub1, sub2] = tag.split("-");
const trace = { trace_type: "SPECIFIC", trace_id: tag };

test("RioHub accepts signed primary tags and their consistent representations", () => {
  assert.equal(readRioTrackingTag({ sub_id: tag }), customer);
  assert.equal(readRioTrackingTag({ sub_id: createTrackingTag(customer) }), customer);
  assert.equal(readRioTrackingTag({ sub_id: tag, ...trace, sub1, sub2, sub3: "", sub4: null }), customer);
});

test("RioHub recovers missing tags from a specific trace or a complete signed pair", () => {
  assert.equal(readRioTrackingTag({ sub_id: null, ...trace }), customer);
  assert.equal(readRioTrackingTag({ sub_id: "", sub1, sub2 }), customer);
  assert.equal(readRioTrackingTag({ sub1, sub2, trace_type: null, trace_id: null }), customer);
});

test("RioHub rejects invalid primary tags, unverified identifiers and general links", () => {
  for (const row of [
    { sub_id: "bad", ...trace, sub1, sub2 },
    { sub_id: 42, ...trace },
    { trace_id: tag },
    { trace_type: "GENERAL", sub_id: tag, trace_id: tag, sub1, sub2 },
    { sub1 }, { sub2 }, { sub1, sub2: "0".repeat(32) },
    { sub1, sub2, sub3: "extra" },
  ]) assert.equal(readRioTrackingTag(row), undefined);
});

test("RioHub rejects conflicting tracking information even when one tag is valid", () => {
  for (const row of [
    { sub_id: otherTag, ...trace },
    { sub_id: tag, sub1: other },
    { sub_id: tag, sub1, sub2: otherTag.split("-")[1] },
    { ...trace, sub1: other, sub2 },
  ]) assert.equal(readRioTrackingTag(row), undefined);
});
