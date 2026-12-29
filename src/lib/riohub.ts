import { createTrackingTag, readRioTrackingTag } from "./tiktok-attribution";
import { rioCommission } from "./riohub-commission";

const base = "https://riohub.vn/api/v1/partner/tiktok/affiliate/";

export function rioConfig() {
  const key = process.env.RIOHUB_API_KEY?.trim();
  const creator = process.env.RIOHUB_CREATOR_USERNAME?.trim().replace(/^@/, "");
  return key && creator ? { key, creator } : null;
}

type Config = NonNullable<ReturnType<typeof rioConfig>>;

// The directory only needs verified account IDs. Never use link counts as orders.
export async function rioLinkCustomers(config: Config) {
  const ids = new Set<string>();
  const signal = AbortSignal.timeout(6000);
  let received = 0;
  for (let page = 1; page <= 100; page++) {
    const url = new URL(base + "links");
    url.search = new URLSearchParams({
      creator_username: config.creator, page: String(page), page_size: "200",
    }).toString();
    const response = await fetch(url, {
      headers: { "X-Riohub-Api-Key": config.key }, cache: "no-store", redirect: "error", signal,
    });
    if (!response.ok) throw new Error("Link directory unavailable");
    const data = await response.json();
    if (data?.creator_username !== config.creator || data.page !== page || !Array.isArray(data.links) ||
        !Number.isSafeInteger(data.total) || data.total < 0) throw new Error("Invalid link directory");
    for (const row of data.links) {
      if (!row || typeof row.sub_id !== "string") continue;
      const id = readRioTrackingTag(row);
      if (id) ids.add(id);
    }
    received += data.links.length;
    if (received === data.total) return ids;
    if (!data.links.length || received > data.total) break;
  }
  throw new Error("Incomplete link directory");
}

export class RioLinkError extends Error {
  constructor(readonly reason: "configuration" | "ineligible" | "rate-limit" | "invalid-url") {
    super(reason);
  }
}

export async function rioLink(config: Config, url: string, customer: string) {
  const tag = createTrackingTag(customer)?.replace(".", "-");
  if (!tag) throw new RioLinkError("configuration");
  const response = await fetch(base + "links", {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { "X-Riohub-Api-Key": config.key, "Content-Type": "application/json" },
    body: JSON.stringify({ creator_username: config.creator, product_url: url, sub_id: tag }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 400) throw new RioLinkError("invalid-url");
    if (response.status === 422) throw new RioLinkError("ineligible");
    if (response.status === 429) throw new RioLinkError("rate-limit");
    if ([401, 403, 404].includes(response.status)) throw new RioLinkError("configuration");
    return;
  }
  const data = await response.json();
  const link = URL.parse(data?.affiliate_link);
  if (!link || link.protocol !== "https:" || link.username || link.password || link.port ||
      !/(^|\.)tiktok\.com$/.test(link.hostname) || data.sub_id !== tag || data.creator_username !== config.creator) return;
  return link.href;
}

type Item = ReturnType<typeof rioCommission> & {
  customer: string; id: string; date: string;
  productId?: string;
  productName?: string;
};

export async function rioProducts(config: Config, productIds: string[]) {
  const url = new URL(base + "products");
  url.search = new URLSearchParams({
    creator_username: config.creator, product_id: productIds.join(","),
  }).toString();
  const response = await fetch(url, {
    headers: { "X-Riohub-Api-Key": config.key }, cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) {
    await response.body?.cancel();
    return [];
  }
  const data = await response.json();
  if (data?.creator_username !== config.creator || !Array.isArray(data.products)) return [];
  return data.products as unknown[];
}

export async function rioOrders(config: Config, start: number, end: number, signal: AbortSignal) {
  const grouped = new Map<string, Item[]>();
  const unverified = new Set<string>();
  const seen = new Set<string>();
  let total: number | undefined;
  let received = 0;
  for (let page = 1; page <= 100; page++) {
    const url = new URL(base + "orders");
    url.search = new URLSearchParams({
      creator_username: config.creator, time_start: String(start / 1000), time_end: String(end / 1000),
      page: String(page), page_size: "200",
    }).toString();
    const response = await fetch(url, {
      headers: { "X-Riohub-Api-Key": config.key }, cache: "no-store", redirect: "error", signal,
    });
    if (!response.ok) throw new Error("RioHub report unavailable");
    const data = await response.json();
    if (data.creator_username !== config.creator || !Array.isArray(data.orders) || data.page !== page ||
        !Number.isSafeInteger(data.total) || data.total < 0 || (total !== undefined && data.total !== total)) {
      throw new Error("Invalid RioHub report");
    }
    total = data.total;
    for (const row of data.orders) {
      const id = row.order_id;
      const sku = id + ":" + row.sku_id;
      if (!/^\d{1,64}$/.test(id) || typeof id !== "string" || !row.sku_id || seen.has(sku) ||
          row.currency !== "VND" || !Number.isSafeInteger(row.create_time)) {
        throw new Error("Incomplete RioHub order");
      }
      seen.add(sku);
      // A missing tag on any page prevents a partial order from being credited.
      const customer = readRioTrackingTag(row);
      if (!customer || (row.creator_username != null && row.creator_username !== config.creator)) {
        unverified.add(id);
        continue;
      }
      const date = new Date((row.create_time + 7 * 3600) * 1000).toISOString().slice(0,10);
      const items = grouped.get(id) ?? [];
      const productId = typeof row.product_id === "string" && /^\d{1,32}$/.test(row.product_id)
        ? row.product_id : undefined;
      const productName = typeof row.product_name === "string" ? row.product_name.trim() : undefined;
      items.push({ customer, id, date, productId, productName, ...rioCommission(row) });
      grouped.set(id, items);
    }
    received += data.orders.length;
    if (received === total) {
      for (const id of unverified) grouped.delete(id);
      return grouped;
    }
    if (!data.orders.length) break;
  }
  throw new Error("Incomplete RioHub report");
}
