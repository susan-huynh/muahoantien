import { createHash } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { database, mongoBackendSelected } from "./wallet-mongo";
import { walletPool } from "./wallet-db";
import { MongoClient, type Collection } from "mongodb";
import type { Platform } from "@/types/affiliate";
import { isCustomerTrackingId, readTrackingTag } from "./tiktok-attribution";
import { rioConfig, rioOrders, rioProducts } from "./riohub";
import { summarizeRioOrder } from "./riohub-commission";
import { walletOrderKey } from "./wallet-order-key";
import { createOrderReportCache } from "./order-report-cache";

export const ORDER_HISTORY_DAYS = 90;

export const orderStatusLabels = {
  awaitingPayment: "Đã đặt · Chờ thanh toán",
  pending: "Đã đặt · Chờ duyệt",
  confirmed: "Đã duyệt",
  partial: "Đối soát một phần",
  cancelled: "Đã hủy",
  refunded: "TikTok đã hoàn tiền",
  rejected: "Không được duyệt",
  unknown: "Chưa rõ trạng thái",
};
export type ReconciliationStatus = keyof typeof orderStatusLabels;

export function awaitingApproval(status: ReconciliationStatus) {
  return status === "pending" || status === "awaitingPayment";
}

function reversed(status: ReconciliationStatus) {
  return status === "rejected" || status === "cancelled" || status === "refunded";
}

interface MarketplaceOrder {
  id: string;
  platform: Platform;
  merchant: string;
  date: string | null;
  status: ReconciliationStatus;
  cashback: number | null;
  image: string | null;
  productId?: string;
  productName?: string;
}

type History =
  | { kind: "available"; orders: MarketplaceOrder[]; partial: boolean; stale: boolean; updatedAt: number | null; simulation: boolean }
  | { kind: "unavailable" };

type Report = { ordersByCustomer: Map<string, MarketplaceOrder[]>; disputed: Set<string>; partial: boolean; checkedAt: number };
type ProviderFields = Record<string, unknown>;

const REPORT_URL = "https://api.accesstrade.vn/v1/order-list";
const REPORT_BATCH_DAYS = 30;
const PAGE_SIZE = 300;
const MAX_REQUESTS = 8;
const REQUEST_GAP_MS = 1100;
const DAY_MS = 86_400_000;
const CACHE_TTL_MS = 65_000;
const TRACKING_KEYS = new Set(["sub1", "sub_1", "sub_id1", "subid1", "sub_id_1"]);
const TRACKING_HOSTS = new Set([
  "go.isclix.com",
  "tracking.accesstrade.me",
  "tracking.accesstrade.vn",
]);

// Startup instrumentation and request handlers share the report and any in-flight request.
const runtime = globalThis as typeof globalThis & {
  mhtOrderReports?: Record<"rio" | "legacy" | "demo", ReturnType<typeof createOrderReportCache<Report>>>;
};
const reportCaches = runtime.mhtOrderReports ??= {
  rio: createOrderReportCache<Report>(CACHE_TTL_MS),
  legacy: createOrderReportCache<Report>(CACHE_TTL_MS),
  demo: createOrderReportCache<Report>(CACHE_TTL_MS),
};
let localOrderRows: Collection<ProviderFields> | undefined;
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
  if (reversed(status)) return 0;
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

export function orderSource(order: MarketplaceOrder) {
  if (order.merchant === "riohub") return "";
  return order.merchant === "archive" ? "Dữ liệu ví" : "AccessTrade";
}

const imageBatches = new Map<string, { expires: number; result: Promise<Map<string, string>> }>();

// Only cache thumbnails. Product lookups must never hold up wallet reconciliation.
function imageBatch(key: string, load: () => Promise<Map<string, string>>) {
  const cached = imageBatches.get(key);
  if (cached && cached.expires > Date.now()) return cached.result;
  const result = load().catch(() => new Map<string, string>());
  if (imageBatches.size >= 100) imageBatches.delete(imageBatches.keys().next().value!);
  imageBatches.set(key, { expires: Date.now() + 300_000, result });
  return result;
}

async function legacyImages(apiKey: string, orders: MarketplaceOrder[]) {
  const images = new Map<string, string>();
  const url = new URL("https://api.accesstrade.vn/v1/transactions");
  const until = Date.now();
  const since = Math.min(...orders.map(order => order.date ? Date.parse(order.date) - DAY_MS : until - ORDER_HISTORY_DAYS * DAY_MS));
  url.search = new URLSearchParams({
    since: new Date(since).toISOString(), until: new Date(until).toISOString(),
    transaction_id: orders.map(order => order.id).join(","), page: "1", limit: "100",
  }).toString();
  const response = await fetch(url, {
    headers: { Authorization: "Token " + apiKey, Accept: "application/json" },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) {
    await response.body?.cancel();
    return images;
  }
  const data = fields(await response.json());
  if (!Array.isArray(data.data) || data.success === false || data.status === false) return images;
  for (const value of data.data) {
    const row = fields(value);
    const id = text(row.transaction_id) || String(count(row.transaction_id) ?? "");
    const order = orders.find(item => item.id === id && item.merchant === text(row.merchant));
    const image = imageUrl(row.product_image);
    if (order && image && !images.has(orderKey(order))) images.set(orderKey(order), image);
  }
  return images;
}

// Call with one visible page. Each provider sees only IDs from its own report.
export async function getOrderImages(orders: MarketplaceOrder[]) {
  const images = new Map<string, string>();
  for (const order of orders) if (order.image) images.set(orderKey(order), order.image);
  if (orderReportSource() !== "live") return images;
  const config = rioConfig();
  const key = process.env.AFFILIATE_API_KEY?.trim();
  const missing = orders.filter(order => !order.image && order.merchant !== "archive");
  const current = missing.filter(order => order.merchant === "riohub");
  const legacy = missing.filter(order => order.merchant !== "riohub");
  const ids = [...new Set(current.flatMap(order => order.productId ? [order.productId] : []))].sort();
  const [catalog, previous] = await Promise.all([
    config && ids.length ? imageBatch("products:" + ids.join(","), async () => {
      const byId = new Map<string, string>();
      for (const value of await rioProducts(config, ids)) {
        const product = fields(value);
        const id = text(product.id) || text(product.product_id);
        const image = imageUrl(product.main_image_url) ?? imageUrl(product.cover_url) ?? imageUrl(product.image_url);
        if (image && ids.includes(id)) byId.set(id, image);
      }
      return byId;
    }) : null,
    key && legacy.length ? imageBatch("legacy:" + legacy.map(orderKey).sort().join(","), () => legacyImages(key, legacy)) : null,
  ]);
  for (const order of current) {
    const image = order.productId && catalog?.get(order.productId);
    if (image) images.set(orderKey(order), image);
  }
  for (const [id, image] of previous ?? []) images.set(id, image);
  return images;
}

// A verified order from another environment can be recognized without sharing its session secret.
const verifiedOrders = new Set(process.env.ACCESSTRADE_VERIFIED_ORDERS?.split(",").map(value => value.trim()));

function accessTagOwner(tag: unknown, orderId: string) {
  const owner = readTrackingTag(tag);
  if (owner) return owner;
  if (typeof tag !== "string" || !/^mht_[a-f0-9]{32}\.[a-f0-9]{32}$/.test(tag)) return;
  const digest = createHash("sha256").update(orderId + ":" + tag).digest("hex");
  if (verifiedOrders.has(digest)) return tag.split(".")[0];
}

function readCustomerId(row: ProviderFields, orderId: string): string | null | undefined {
  const values = new Set<string>();
  for (const source of [row, fields(row.tracking), fields(row._at), fields(row._utm)]) {
    const tagOwner = accessTagOwner(source.utm_content, orderId);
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
    for (const tag of link.searchParams.getAll("utm_content")) {
      const owner = accessTagOwner(tag, orderId);
      if (owner) values.add(owner);
    }
    for (const [key, value] of link.searchParams) {
      if (TRACKING_KEYS.has(key.toLowerCase()) && value) values.add(value);
    }
  }

  // A conflict between real accounts must also invalidate prior rows for this order.
  if (values.size > 1 && [...values].filter(isCustomerTrackingId).length > 1) return null;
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

function parseOrder(value: unknown, disputed?: Set<string>): { customerId: string; order: MarketplaceOrder; updated: string } | undefined {
  const row = fields(value);
  const platform = orderPlatform(row.merchant);
  if (!platform) return;
  const id = text(row.order_id) || String(count(row.order_id) ?? "");
  if (!/^[a-z0-9_-]{1,64}$/i.test(id)) return;
  const customerId = readCustomerId(row, id);
  if (customerId === null) disputed?.add(orderKey({ platform, id }));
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
      productName: text(row.product_name),
    },
    updated: text(row.update_time),
  };
}

async function readAccessTrade(apiKey: string): Promise<Report> {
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
        const result = parseOrder(value, disputed);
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
  return { ordersByCustomer, disputed, partial: completedDays < ORDER_HISTORY_DAYS, checkedAt: until };
}

async function readRioHub(): Promise<Report> {
  const config = rioConfig();
  if (!config) throw new Error("RioHub is not configured");
  const until = Math.floor(Date.now() / 1000) * 1000;
  const grouped = await rioOrders(config, until - ORDER_HISTORY_DAYS * DAY_MS, until, AbortSignal.timeout(18_000));
  const ordersByCustomer = new Map<string, MarketplaceOrder[]>();
  const disputed = new Set<string>();
  for (const [id, items] of grouped) {
    const { customer, date } = items[0];
    if (items.some(item => item.customer !== customer)) {
      disputed.add(orderKey({ platform: "tiktok", id }));
      continue;
    }
    const { status, amount } = summarizeRioOrder(items);
    const product = items.find(item => item.productId) ?? items[0];
    const orders = ordersByCustomer.get(customer) ?? [];
    orders.push({
      platform: "tiktok", id, merchant: "riohub", date, status,
      productId: product.productId, productName: product.productName,
      cashback: cashbackAmount(status, amount), image: null,
    });
    ordersByCustomer.set(customer, orders);
  }
  return { ordersByCustomer, disputed, partial: false, checkedAt: until };
}

export function orderReportSource() {
  const mock = process.env.MOCK_MODE?.trim().toLowerCase();
  if (mock === "false" && (rioConfig() || process.env.AFFILIATE_API_KEY?.trim())) return "live";
  if (mock === "true" && process.env.NODE_ENV === "development" && process.env.WALLET_DB_BACKEND?.trim() === "mongodb"
    && process.env.MONGODB_URI?.trim() && process.env.MONGODB_DATABASE?.trim()) return "demo";
  return null;
}

async function getLiveReport(force = false, forDisplay = false) {
  if (orderReportSource() !== "live") return null;
  const accessKey = process.env.AFFILIATE_API_KEY?.trim();
  const sources = [];
  if (rioConfig()) sources.push({ cache: reportCaches.rio, load: readRioHub });
  if (accessKey) sources.push({ cache: reportCaches.legacy, load: () => readAccessTrade(accessKey) });
  const results = await Promise.all(sources.map(async ({ cache, load }) => {
    const latest = await cache.refresh(load, force);
    return forDisplay ? cache.display(latest) : { report: latest, stale: false };
  }));
  const reports = results.flatMap(({ report }) => report ? [report] : []);
  if (!reports.length) return null;

  // RioHub takes precedence for duplicate marketplace IDs. Conflicting owners are excluded.
  const disputed = new Set(reports.flatMap(report => [...report.disputed]));
  const owners = new Map<string, string>();
  const ordersByCustomer = new Map<string, MarketplaceOrder[]>();
  for (const report of reports) {
    for (const [customer, orders] of report.ordersByCustomer) {
      const merged = ordersByCustomer.get(customer) ?? [];
      for (const order of orders) {
        const key = orderKey(order);
        const previous = owners.get(key);
        if (previous && previous !== customer) disputed.add(key);
        if (previous || disputed.has(key)) continue;
        owners.set(key, customer);
        merged.push(order);
      }
      ordersByCustomer.set(customer, merged);
    }
  }
  if (disputed.size) {
    for (const [customer, orders] of ordersByCustomer) {
      ordersByCustomer.set(customer, orders.filter(order => !disputed.has(orderKey(order))));
    }
  }
  return {
    ordersByCustomer, disputed,
    checkedAt: Math.min(...reports.map(report => report.checkedAt)),
    stale: results.some(result => result.stale),
    partial: reports.length < sources.length || reports.some(report => report.partial),
  };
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

async function savedCredits(customerId: string | undefined, liveIds: string[]) {
  const since = new Date(Date.now() - ORDER_HISTORY_DAYS * DAY_MS).toISOString().slice(0, 10);
  if (mongoBackendSelected()) {
    const db = database();
    if (!db) return [];
    const rows = await db.credits.find({
      ...(customerId ? { $or: [{ customer_id: customerId }, { _id: { $in: liveIds } }] } : {}),
      sale_date: { $gte: since },
    }).toArray();
    return rows.map(row => ({ id: row._id, customer: row.customer_id, date: row.sale_date,
      amount: row.amount.toString(), disputed: row.disputed }));
  }
  const result = await walletPool()?.query<{id: string; customer: string; date: string; amount: string; disputed: boolean}>(
    "SELECT order_id AS id, customer_id AS customer, sale_date::text AS date, amount::text, disputed FROM wallet_credits " +
    "WHERE sale_date >= $1::date AND ($2::text IS NULL OR customer_id = $2 OR order_id = ANY($3::text[]))",
    [since, customerId ?? null, liveIds]);
  return result?.rows ?? [];
}

export async function getOrderReport(customerId?: string, storedOnly = false) {
  const source = orderReportSource();
  if (source === "demo") {
    const latest = await reportCaches.demo.refresh(readDemoReport);
    const { report, updatedAt, stale } = reportCaches.demo.display(latest);
    return report ? { ordersByCustomer: report.ordersByCustomer, partial: report.partial, stale, updatedAt, simulation: true } : null;
  }
  const report = storedOnly ? null : await getLiveReport(false, true);
  const liveOrders = customerId ? report?.ordersByCustomer.get(customerId) : undefined;
  const liveIds = liveOrders?.map(order => walletOrderKey(orderKey(order))) ?? [];
  const credits = await savedCredits(customerId, liveIds).catch(() => null);
  if (!report && (!credits || (!storedOnly && !credits.length))) return null;
  // Keep archived credits out of the live reconciliation snapshot.
  const ordersByCustomer = new Map<string, MarketplaceOrder[]>();
  const known = new Set(report?.disputed);
  const archived = new Map(credits?.map(credit => [credit.id, credit]));
  for (const [owner, orders] of report?.ordersByCustomer ?? []) {
    for (const order of orders) known.add(orderKey(order));
    if (customerId && customerId !== owner) continue;
    const visible = orders.filter(order => {
      const saved = archived.get(walletOrderKey(orderKey(order)));
      return !saved || (!saved.disputed && saved.customer === owner);
    });
    if (visible.length) ordersByCustomer.set(owner, visible);
  }
  for (const credit of credits ?? []) {
    if (credit.disputed || (customerId && credit.customer !== customerId)) continue;
    const match = /^(?:(shopee|lazada|tiktok):)?([a-z0-9_-]+)$/i.exec(credit.id);
    if (!match || !(Number(credit.amount) > 0)) continue;
    const platform = (match[1] || "tiktok") as Platform;
    const id = match[2];
    if (known.has(orderKey({ platform, id }))) continue;
    const orders = ordersByCustomer.get(credit.customer) ?? [];
    orders.push({ platform, id, merchant: "archive", date: credit.date,
      status: "confirmed", cashback: Number(credit.amount), image: null });
    ordersByCustomer.set(credit.customer, orders);
  }
  for (const orders of ordersByCustomer.values()) {
    orders.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || b.id.localeCompare(a.id));
  }
  return { ordersByCustomer, partial: !report || report.partial || !credits, stale: report?.stale ?? false, updatedAt: report?.checkedAt ?? null, simulation: false };
}

export async function getOrderHistory(customerId: string, storedOnly = false): Promise<History> {
  if (!isCustomerTrackingId(customerId)) return { kind: "unavailable" };
  const report = await getOrderReport(customerId, storedOnly);
  if (!report) return { kind: "unavailable" };
  const { ordersByCustomer, ...metadata } = report;
  return { kind: "available", orders: ordersByCustomer.get(customerId) ?? [], ...metadata };
}

export async function getWalletOrderSnapshot(force = false) {
  const report = await getLiveReport(force);
  if (!report || report.partial) return null;
  const credits = [];
  for (const [customerId, orders] of report.ordersByCustomer) {
    for (const order of orders) {
      // Keep the order visible, but don't reconcile an incomplete settlement.
      if (order.merchant === "riohub" && order.status === "confirmed" && order.cashback === null) return null;
      if (order.date && order.cashback !== null && (order.status === "confirmed" || reversed(order.status))) {
        const amount = order.cashback;
        credits.push({ order_id: walletOrderKey(orderKey(order)), customer_id: customerId, sale_date: order.date, amount });
      }
    }
  }
  const disputed = [...report.disputed].map(walletOrderKey);
  return { credits, disputed, checkedAt: report.checkedAt };
}

