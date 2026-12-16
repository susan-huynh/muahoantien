import { setTimeout as wait } from "node:timers/promises";
import { MongoClient, type Collection } from "mongodb";
import type { Platform } from "@/types/affiliate";
import { isCustomerTrackingId, readTrackingTag } from "./tiktok-attribution";
import { walletOrderKey } from "./wallet-order-key";
import { createOrderReportCache } from "./order-report-cache";

export const ORDER_HISTORY_DAYS = 90;

export type ReconciliationStatus = "pending" | "confirmed" | "partial" | "rejected" | "unknown";

interface MarketplaceOrder {
  id: string;
  platform: Platform;
  merchant: string;
  date: string | null;
  status: ReconciliationStatus;
  cashback: number | null;
  image: string | null;
}

type History =
  | { kind: "available"; orders: MarketplaceOrder[]; partial: boolean; stale: boolean; updatedAt: number | null; simulation: boolean }
  | { kind: "unavailable" };

type Report = { ordersByCustomer: Map<string, MarketplaceOrder[]>; disputed: Set<string>; partial: boolean; checkedAt: number };
type ProviderFields = Record<string, unknown>;

const REPORT_URL = "https://api.accesstrade.vn/v1/order-list";
const TRANSACTIONS_URL = "https://api.accesstrade.vn/v1/transactions";
const REPORT_BATCH_DAYS = 30;
const DAY_MS = 86_400_000;
const PAGE_SIZE = 300;
const MAX_REQUESTS = 8;
const MAX_IMAGE_REQUESTS = 8;
const REQUEST_GAP_MS = 1_100;
const CACHE_TTL_MS = 65_000;
const TRACKING_KEYS = new Set(["sub1", "sub_1", "sub_id1", "subid1", "sub_id_1"]);
const TRACKING_HOSTS = new Set([
  "go.isclix.com",
  "tracking.accesstrade.me",
  "tracking.accesstrade.vn",
]);

// Startup instrumentation and request handlers share the report and any in-flight request.
const runtime = globalThis as typeof globalThis & {
  mhtOrderReports?: Record<"live" | "demo", ReturnType<typeof createOrderReportCache<Report>>>;
};
const reportCaches = runtime.mhtOrderReports ??= {
  live: createOrderReportCache<Report>(CACHE_TTL_MS), demo: createOrderReportCache<Report>(CACHE_TTL_MS),
};
const imageReports = new Map<string, Promise<Map<string, string>>>();
let imageRequests = 0;
let localOrderRows: Collection<ProviderFields> | undefined;
let imagesRefreshAfter = 0;
const IMAGE_HOSTS = [
  "tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "ttcdn.com", "ttcdn-us.com",
  "byteimg.com", "ibyteimg.com", "ibytedtos.com", "accesstrade.vn", "accesstrade.me",
  "shopeemobile.com", "susercontent.com", "lazcdn.com",
];

function fields(value: unknown): ProviderFields {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as ProviderFields
    : {};
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function count(value: unknown): number | undefined {
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+$/.test(value))) {
    return;
  }
  const parsed = Number(value);
  if (Number.isSafeInteger(parsed) && parsed >= 0) return parsed;
}

export function cashbackPercent() {
  const configured = count(process.env.CASHBACK_COMMISSION_PERCENT?.trim());
  return configured !== undefined && configured <= 100 ? configured : 80;
}

function cashbackAmount(status: ReconciliationStatus, value: unknown): number | null {
  if (status === "rejected") return 0;
  if (status === "unknown" || status === "partial") return null;
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+(\.\d+)?$/.test(value))) return null;
  const commission = Number(value);
  return commission >= 0 && commission <= Number.MAX_SAFE_INTEGER
    ? Math.floor(commission * cashbackPercent() / 100)
    : null;
}

function imageUrl(value: unknown): string | null {
  const source = URL.parse(text(value));
  if (source?.protocol !== "https:" || source.username || source.password || source.port) return null;
  return IMAGE_HOSTS.some((host) => source.hostname === host || source.hostname.endsWith(`.${host}`))
    ? source.href
    : null;
}

function orderPlatform(merchant: unknown): Platform | undefined {
  const normalized = text(merchant).toLowerCase().replace(/[^a-z0-9]/g, "");
  if (/^(tiktok|tiktokvn|tiktokcps(vn)?|tiktokshop[a-z0-9]*)$/.test(normalized)) return "tiktok";
  if (/^shopee[a-z0-9]*$/.test(normalized)) return "shopee";
  if (/^lazada[a-z0-9]*$/.test(normalized)) return "lazada";
}

export function orderKey({ platform, id }: Pick<MarketplaceOrder, "platform" | "id">) {
  return `${platform}:${id}`;
}

function readCustomerId(row: ProviderFields): string | undefined {
  const values = new Set<string>();
  for (const source of [row, fields(row.tracking), fields(row._at), fields(row._utm)]) {
    const tagOwner = readTrackingTag(source.utm_content);
    if (tagOwner) values.add(tagOwner);
    for (const [key, value] of Object.entries(source)) {
      const candidate = text(value);
      if (TRACKING_KEYS.has(key.toLowerCase()) && candidate) values.add(candidate);
    }
  }

  // Only accept direct parameters on a provider tracking host. The nested
  // destination URL can contain input controlled by a customer.
  const link = URL.parse(text(row.at_product_link));
  if (link?.protocol === "https:" && TRACKING_HOSTS.has(link.hostname) && !link.username && !link.password && !link.port) {
    for (const [key, value] of link.searchParams) {
      if (TRACKING_KEYS.has(key.toLowerCase()) && value) values.add(value);
    }
  }

  if (values.size !== 1) return;
  const [candidate] = values;
  return isCustomerTrackingId(candidate) ? candidate : undefined;
}

function reconciliationStatus(row: ProviderFields): ReconciliationStatus {
  const pending = count(row.order_pending) ?? 0;
  const approved = count(row.order_approved);
  const rejected = count(row.order_reject) ?? 0;
  const products = count(row.products_count);
  const confirmation = count(row.is_confirmed);
  const status = count(row.status);

  if (pending > 0 || status === 0) return "pending";
  if (products && products > pending + (approved ?? 0) + rejected && approved !== undefined) {
    return "pending";
  }
  if ((rejected > 0 && approved === 0) || (status === 2 && !approved)) return "rejected";
  if ((approved ?? 0) > 0 || status === 1) {
    if (confirmation !== 1) return "pending";
    return rejected > 0 ? "partial" : "confirmed";
  }
  return "unknown";
}

function reportDate(value: unknown): string | null {
  const day = text(value).match(/^\d{4}-\d{2}-\d{2}(?=$|[T ])/u)?.[0];
  if (day) {
    const parsed = new Date(day);
    if (!Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === day) return day;
  }
  return null;
}

function parseOrder(value: unknown): { customerId: string; order: MarketplaceOrder; updated: string } | undefined {
  const row = fields(value);
  const platform = orderPlatform(row.merchant);
  if (!platform) return;
  const id = text(row.order_id) || String(count(row.order_id) ?? "");
  if (!/^[a-z0-9_-]{1,64}$/i.test(id)) return;
  const customerId = readCustomerId(row);
  if (!customerId) return;
  const status = reconciliationStatus(row);

  return {
    customerId,
    order: {
      id,
      platform,
      merchant: text(row.merchant),
      date: reportDate(row.sales_time),
      status,
      cashback: cashbackAmount(status, row.pub_commission),
      image: imageUrl(row.product_image),
    },
    updated: text(row.update_time),
  };
}

async function readOrderImages(apiKey: string, orders: MarketplaceOrder[]): Promise<Map<string, string>> {
  const days = orders.flatMap(({ date }) => date ? [Date.parse(date)] : []).sort((a, b) => a - b);
  const until = Date.now();
  const since = days.length !== orders.length ? until - ORDER_HISTORY_DAYS * DAY_MS : days[0] - DAY_MS;
  const url = new URL(TRANSACTIONS_URL);
  const merchants = new Map(orders.map(order => [orderKey(order), order.merchant]));
  url.search = new URLSearchParams({
    since: new Date(Math.min(since, until)).toISOString(),
    until: new Date(until).toISOString(),
    transaction_id: [...new Set(orders.map(({ id }) => id))].sort().join(","),
    page: "1",
    limit: "100",
  }).toString();
  const response = await fetch(url, {
    headers: { Authorization: "Token " + apiKey, Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5_000),
  });
  const images = new Map<string, string>();
  if (!response.ok) {
    if (response.status === 429) imageRequests = MAX_IMAGE_REQUESTS;
    await response.body?.cancel();
    return images;
  }
  const payload = fields(await response.json());
  if (!Array.isArray(payload.data) || payload.success === false || payload.status === false) return images;
  for (const item of payload.data) {
    const row = fields(item);
    const id = text(row.transaction_id) || String(count(row.transaction_id) ?? "");
    const platform = orderPlatform(row.merchant);
    if (!platform) continue;
    const key = orderKey({ platform, id });
    if (merchants.get(key) !== text(row.merchant) || images.has(key)) continue;
    const image = imageUrl(row.product_image);
    if (image) images.set(key, image);
  }
  return images;
}

export async function getOrderImages(orders: MarketplaceOrder[]) {
  const images = new Map(orders.flatMap(order => order.image ? [[orderKey(order), order.image] as const] : []));
  const missing = orders.filter(({ image }) => !image);
  const apiKey = process.env.AFFILIATE_API_KEY?.trim();
  if (!apiKey || !missing.length || process.env.MOCK_MODE?.trim().toLowerCase() !== "false") return images;

  // Orders come from the active customer's report. Batch one visible page at a time.
  if (Date.now() >= imagesRefreshAfter) {
    imageReports.clear();
    imageRequests = 0;
    imagesRefreshAfter = Date.now() + CACHE_TTL_MS;
  }
  const cacheKey = JSON.stringify(missing.map(({ id, merchant, date }) => [id, merchant, date]));
  let report = imageReports.get(cacheKey);
  if (!report && imageRequests < MAX_IMAGE_REQUESTS) {
    imageRequests++;
    report = readOrderImages(apiKey, missing).catch(() => new Map<string, string>());
    imageReports.set(cacheKey, report);
  }
  if (report) for (const [id, image] of await report) images.set(id, image);
  return images;
}

async function readReport(apiKey: string): Promise<Report> {
  const until = Math.floor(Date.now() / 1000) * 1000;
  const signal = AbortSignal.timeout(18_000);
  const seen = new Map<string, NonNullable<ReturnType<typeof parseOrder>>>();
  const disputed = new Set<string>();
  let requests = 0;
  let completedPages = 0;
  let completedDays = 0;

  windows:
  for (let days = 0; days < ORDER_HISTORY_DAYS; days += REPORT_BATCH_DAYS) {
    const end = until - days * DAY_MS;
    const start = end - REPORT_BATCH_DAYS * DAY_MS;
    let windowComplete = false;
    let received = 0;

    for (let page = 1; requests < MAX_REQUESTS; page++) {
      if (requests > 0) await wait(REQUEST_GAP_MS, undefined, { signal });
      const url = new URL(REPORT_URL);
      url.search = new URLSearchParams({
        since: new Date(start).toISOString(),
        until: new Date(end).toISOString(),
        page: String(page),
        limit: String(PAGE_SIZE),
      }).toString();
      requests++;
      const response = await fetch(url, {
        headers: { Authorization: "Token " + apiKey, Accept: "application/json" },
        cache: "no-store",
        redirect: "error",
        signal,
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 429 && completedPages > 0) break windows;
        throw new Error("AccessTrade order report unavailable");
      }
      const payload = fields(await response.json());
      if (payload.success === false || payload.status === false || !Array.isArray(payload.data)) {
        throw new Error("Invalid AccessTrade order report");
      }
      const rows: unknown[] = payload.data;
      completedPages++;
      received += rows.length;
      for (const value of rows) {
        const result = parseOrder(value);
        if (!result) continue;
        const key = orderKey(result.order);
        const previous = seen.get(key);
        if (previous && previous.customerId !== result.customerId) disputed.add(key);
        if (!previous || result.updated > previous.updated) seen.set(key, result);
      }

      const total = count(payload.total);
      if (total === undefined ? rows.length < PAGE_SIZE : received >= total) {
        windowComplete = true;
        break;
      }
      if (!rows.length) break;
    }

    if (!windowComplete) break;
    completedDays += REPORT_BATCH_DAYS;
  }

  const ordersByCustomer = new Map<string, MarketplaceOrder[]>();
  for (const { customerId, order } of seen.values()) {
    if (disputed.has(orderKey(order))) continue;
    const orders = ordersByCustomer.get(customerId) ?? [];
    orders.push(order);
    ordersByCustomer.set(customerId, orders);
  }
  for (const orders of ordersByCustomer.values()) {
    orders.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || b.id.localeCompare(a.id));
  }
  return { ordersByCustomer, disputed, partial: completedDays < ORDER_HISTORY_DAYS, checkedAt: until };
}

export function orderReportSource() {
  const mock = process.env.MOCK_MODE?.trim().toLowerCase();
  if (mock === "false" && process.env.AFFILIATE_API_KEY?.trim()) return "live";
  if (mock === "true" && process.env.NODE_ENV === "development" && process.env.WALLET_DB_BACKEND?.trim() === "mongodb"
    && process.env.MONGODB_URI?.trim() && process.env.MONGODB_DATABASE?.trim()) return "demo";
  return null;
}

async function getLiveReport(force = false) {
  const apiKey = process.env.AFFILIATE_API_KEY?.trim();
  if (!apiKey || orderReportSource() !== "live") return null;
  return reportCaches.live.refresh(() => readReport(apiKey), force);
}

async function readDemoReport(): Promise<Report> {
  const uri = process.env.MONGODB_URI?.trim();
  const database = process.env.MONGODB_DATABASE?.trim();
  if (!uri || !database) throw new Error("Demo order history is not configured");
  localOrderRows ??= new MongoClient(uri, { maxPoolSize: 4, serverSelectionTimeoutMS: 5_000 })
    .db(database).collection<ProviderFields>("order_history_demo");
  const checkedAt = Date.now();
  const since = new Date(checkedAt - ORDER_HISTORY_DAYS * DAY_MS).toISOString().slice(0, 10);
  const rows = await localOrderRows.find({ sales_time: { $gte: since } })
    .sort({ sales_time: -1, order_id: -1 }).toArray();
  const ordersByCustomer = new Map<string, MarketplaceOrder[]>();
  for (const row of rows) {
    const result = parseOrder(row);
    if (!result) continue;
    const orders = ordersByCustomer.get(result.customerId) ?? [];
    orders.push(result.order);
    ordersByCustomer.set(result.customerId, orders);
  }
  return { ordersByCustomer, disputed: new Set(), partial: false, checkedAt };
}

export async function refreshDemoOrderHistory() {
  return orderReportSource() === "demo" && Boolean(await reportCaches.demo.refresh(readDemoReport, true));
}

export async function getOrderHistory(customerId: string): Promise<History> {
  if (!isCustomerTrackingId(customerId)) return { kind: "unavailable" };
  const source = orderReportSource();
  if (!source) return { kind: "unavailable" };
  const latest = source === "demo" ? await reportCaches.demo.refresh(readDemoReport) : await getLiveReport();
  const { report, updatedAt, stale } = reportCaches[source].display(latest);
  return report
    ? { kind: "available", orders: report.ordersByCustomer.get(customerId) ?? [], partial: report.partial, stale, updatedAt, simulation: source === "demo" }
    : { kind: "unavailable" };
}

export async function getWalletOrderSnapshot(force = false) {
  const report = await getLiveReport(force);
  if (!report || report.partial) return null;
  const credits = [];
  for (const [customerId, orders] of report.ordersByCustomer) {
    for (const order of orders) {
      if (order.date) {
        const amount = order.status === "confirmed" ? order.cashback ?? 0 : 0;
        credits.push({ order_id: walletOrderKey(orderKey(order)), customer_id: customerId, sale_date: order.date, amount });
      }
    }
  }
  // Only clear days completely covered by the rolling report, accounting for VN sale dates.
  const completeFrom = new Date(report.checkedAt - (ORDER_HISTORY_DAYS - 2) * DAY_MS).toISOString().slice(0, 10);
  const disputed = [...report.disputed].map(walletOrderKey);
  return { credits, disputed, checkedAt: report.checkedAt, completeFrom };
}

