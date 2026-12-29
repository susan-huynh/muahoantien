// Public publisher ID from the verified Ví Vui click report.
const affiliateId = "17389270316";

// Keep the global setting unless Shopee has an explicit override.
export function shopeeMockMode(globalMock: boolean) {
  const mode = process.env.SHOPEE_MOCK_MODE?.trim().toLowerCase();
  return mode === "false" ? false : mode === "true" ? true : globalMock;
}

export function shopeeLink(product: string, code: string) {
  if (!/^MHT[A-F0-9]{12}$/.test(code)) return;
  if (!/^https:\/\/shopee\.vn\/product\/\d+\/\d+$/.test(product)) return;
  const link = new URL("https://s.shopee.vn/an_redir");
  link.searchParams.set("origin_link", product);
  link.searchParams.set("affiliate_id", affiliateId);
  link.searchParams.set("sub_id", code);
  return link.href;
}
