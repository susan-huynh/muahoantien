import test from "node:test";
import { allocateCode, compactCode } from "../src/lib/code-allocation.ts";
import assert from "node:assert/strict";
import { isShopeeUrl, pastedShopeeLink, resolveShopeeProduct } from "../src/lib/shopee-url.ts";
import { shopeeLink, shopeeMockMode } from "../src/lib/shopee.ts";

const product = "https://shopee.vn/product/1285646046/40181513510";
const slug = "https://shopee.vn/-COMBO-3-T%C3%9AI-i.1285646046.40181513510?utm_source=old";
const customer = "mht_" + "ab".repeat(16);

test("Shopee shares, product URLs and affiliate links normalize without network", async t => {
  t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected request"));
  assert.ok(pastedShopeeLink("Xem https://s.shopee.vn/Ab123!"));
  assert.ok(pastedShopeeLink("Xem " + slug));
  assert.equal(await resolveShopeeProduct(slug), product);
  assert.equal(await resolveShopeeProduct(product), product);
  for (const value of ["https://shopee.vn.evil.com/product/12/34", "https://a@s.shopee.vn/abc", "https://shopee.vn/login", "https://vt.tiktok.com/123"]) {
    assert.equal(isShopeeUrl(new URL(value)), false);
  }
  const code = "MHTABCD1234FADE";
  const link = new URL(shopeeLink(product, code));
  assert.equal(link.origin + link.pathname, "https://s.shopee.vn/an_redir");
  assert.equal(link.searchParams.get("affiliate_id"), "17389270316");
  assert.equal(link.searchParams.get("origin_link"), product);
  assert.equal(await resolveShopeeProduct(link.href), product);
  assert.equal(link.searchParams.get("sub_id"), code);
  assert.equal(shopeeLink(product, customer), undefined);
  assert.equal(shopeeLink(product, "guest"), undefined);
});
test("Short links strip previous tracking and stop at unexpected hosts", async t => {
  let target = slug;
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://s.shopee.vn/BWKOkkyAr");
    assert.equal(options.redirect, "manual");
    return Response.redirect(target, 301);
  });
  const short = "https://s.shopee.vn/BWKOkkyAr?utm_source=other";
  assert.equal(await resolveShopeeProduct(short), product);
  target = "https://example.org/product/12/34";
  assert.equal(await resolveShopeeProduct(short), undefined);
  assert.equal(mock.mock.callCount(), 2);
});

test("Shopee can run independently of the TikTok mock setting", async t => {
  t.mock.property(process, "env", {});
  assert.equal(shopeeMockMode(true), true);
  assert.equal(shopeeMockMode(false), false);
  process.env.SHOPEE_MOCK_MODE = "false";
  assert.equal(shopeeMockMode(true), false);
  process.env.SHOPEE_MOCK_MODE = "true";
  assert.equal(shopeeMockMode(false), true);
  const url = "https://shopee.vn/4.5KG-Th%E1%BB%A9c-Dr.Healmedix-Petmall-i.11019051.46422258388?extraParams=%7B%7D&incoming_source=dd";
  assert.ok(pastedShopeeLink(url));
  assert.equal(await resolveShopeeProduct(url), "https://shopee.vn/product/11019051/46422258388");
});

test("admin lookup accepts legacy tags and normalizes only complete short codes", async () => {
  const { customerCodeSearchTerm } = await import("../src/lib/customer-code.ts");
  const tag = "vivui-abcd1234fade4567-abcd1234fade4567-1111111111111111-2222222222222222";
  assert.equal(customerCodeSearchTerm(tag), "mht_abcd1234fade4567abcd1234fade4567");
  assert.equal(compactCode(tag), undefined);
  for (const input of ["MHT-ABCD1234-FADE", "mhtabcd1234fade", "MHTABCD1234FADE----"]) {
    assert.equal(compactCode(input), "MHTABCD1234FADE");
  }
  for (const input of ["MHTABCD1234FAD", "MHTABCD1234FADE0", "vivui-testauto01---"]) {
    assert.equal(compactCode(input), undefined);
  }
});

test("parallel claims keep one code per customer even for matching prefixes", async () => {
  const ids = new Map();
  const codes = new Map();
  const store = {
    lookup: async id => ids.get(id),
    claim: async (id, code) => {
      if (ids.has(id) || codes.has(code)) return false;
      ids.set(id, code);
      codes.set(code, id);
      return true;
    },
  };
  const other = customer.slice(0, -1) + "c";
  const requests = Array.from({ length: 40 }, (_, i) => i % 2 ? other : customer);
  const results = await Promise.all(requests.map(id => allocateCode(id, store)));
  assert.equal(ids.size, 2);
  assert.equal(codes.size, 2);
  assert.equal(results[0], "MHTABABABABABAB");
  for (const [i, code] of results.entries()) {
    assert.equal(codes.get(code), requests[i]);
    assert.equal(new URL(shopeeLink(product, code)).searchParams.get("sub_id"), code);
  }
  assert.equal(await allocateCode(other, store), results[1]);
  await assert.rejects(allocateCode(customer, {lookup: async () => undefined, claim: async () => false}));
});
