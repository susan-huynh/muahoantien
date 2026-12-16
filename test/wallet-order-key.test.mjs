import assert from "node:assert/strict";
import test from "node:test";
import { walletOrderKey } from "../src/lib/wallet-order-key.ts";

test("the same order ID can exist on all three platforms without duplicating legacy TikTok credit", () => {
  const keys = ["tiktok:123", "shopee:123", "lazada:123"].map(walletOrderKey);
  assert.deepEqual(keys, ["123", "shopee:123", "lazada:123"]);
  assert.equal(new Set(keys).size, 3);
});
