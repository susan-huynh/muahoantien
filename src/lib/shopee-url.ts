const shortHosts = ["s.shopee.vn", "shope.ee", "vn.shp.ee"];
const productHosts = ["shopee.vn", "www.shopee.vn", "m.shopee.vn"];

function productIds(url: URL) {
  if (!productHosts.includes(url.hostname)) return;
  const match = /^\/(?:product|opaanlp|universal-link\/product)\/(\d+)\/(\d+)\/?$/.exec(url.pathname)
    ?? /^\/[^/]+-i\.(\d+)\.(\d+)\/?$/.exec(url.pathname);
  return match && match.slice(1);
}

export function isShopeeUrl(url: URL) {
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return false;
  if (shortHosts.includes(url.hostname)) return /^\/[a-zA-Z0-9_-]+\/?$/.test(url.pathname);
  return !!productIds(url);
}

export function pastedShopeeLink(text: string) {
  const match = text.match(/https?:\/\/[^\s"'<>]+/i);
  const url = match && URL.parse(match[0].replace(/[.,;!…。，)]+$/u, ""));
  return !!url && isShopeeUrl(url);
}

// Follow only known Shopee short hosts. Never fetch a product page or forward referral parameters.
export async function resolveShopeeProduct(input: string) {
  let url = URL.parse(input);
  const signal = AbortSignal.timeout(8000);
  for (let hop = 0; hop <= 3 && url && isShopeeUrl(url); hop++) {
    const ids = productIds(url);
    if (ids) return "https://shopee.vn/product/" + ids.join("/");
    if (hop === 3 || !shortHosts.includes(url.hostname)) return;
    if (url.pathname === "/an_redir") {
      url = URL.parse(url.searchParams.get("origin_link") ?? "");
      continue;
    }
    const response = await fetch("https://" + url.hostname + url.pathname, {
      redirect: "manual", signal, cache: "no-store", credentials: "omit",
    });
    await response.body?.cancel();
    const location = response.headers.get("location");
    if (!location || ![301, 302, 303, 307, 308].includes(response.status)) return;
    url = URL.parse(location, url);
  }
}
