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

const DAY_MS = 86_400_000;
const CACHE_TTL_MS = 65_000;
const TRACKING_KEYS = new Set(["sub1", "sub_1", "sub_id1", "subid1", "sub_id_1"]);
// Startup instrumentation and request handlers share the report and any in-flight request.
const runtime = globalThis as typeof globalThis & {
  mhtOrderReports?: Record<"rio" | "demo", ReturnType<typeof createOrderReportCache<Report>>>;
};
const reportCaches = runtime.mhtOrderReports ??= {
  rio: createOrderReportCache<Report>(CACHE_TTL_MS),
  demo: createOrderReportCache<Report>(CACHE_TTL_MS),
};
let localOrderRows: Collection<ProviderFields> | undefined;
const IMAGE_HOSTS = [
  "tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "ttcdn.com", "ttcdn-us.com",
  "byteimg.com", "ibyteimg.com", "ibytedtos.com",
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
  return order.merchant === "archive" ? "Dữ liệu ví" : "Mô phỏng";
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

export async function getOrderImages(orders: MarketplaceOrder[]) {
  const images = new Map<string, string>();
  for (const order of orders) if (order.image) images.set(orderKey(order), order.image);
  if (orderReportSource() !== "live") return images;
  const config = rioConfig();
  const current = orders.filter(order => !order.image && order.merchant === "riohub");
  const ids = [...new Set(current.flatMap(order => order.productId ? [order.productId] : []))].sort();
  if (!config || !ids.length) return images;
  const catalog = await imageBatch("products:" + ids.join(","), async () => {
    const byId = new Map<string, string>();
    for (const value of await rioProducts(config, ids)) {
      const product = fields(value);
      const id = text(product.id) || text(product.product_id);
      const image = imageUrl(product.main_image_url) ?? imageUrl(product.cover_url) ?? imageUrl(product.image_url);
      if (image && ids.includes(id)) byId.set(id, image);
    }
    return byId;
  });
  for (const order of current) {
    const image = order.productId && catalog?.get(order.productId);
    if (image) images.set(orderKey(order), image);
  }
  return images;
}

// Only the local MongoDB demo uses this fixture format.
function demoCustomerId(row: ProviderFields) {
  const values = new Set<string>();
  for (const source of [row, fields(row.tracking), fields(row._at), fields(row._utm)]) {
    const tagOwner = readTrackingTag(source.utm_content);
    if (tagOwner) values.add(tagOwner);
    for (const [key, value] of Object.entries(source)) {
      const candidate = text(value);
      if (TRACKING_KEYS.has(key.toLowerCase()) && candidate) values.add(candidate);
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

function parseDemoOrder(value: unknown): { customerId: string; order: MarketplaceOrder } | undefined {
  const row = fields(value);
  const platform = orderPlatform(row.merchant);
  if (!platform) return;
  const id = text(row.order_id) || String(count(row.order_id) ?? "");
  if (!/^[a-z0-9_-]{1,64}$/i.test(id)) return;
  const customerId = demoCustomerId(row);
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
  };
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
  if (mock === "false" && rioConfig()) return "live";
  if (mock === "true" && process.env.NODE_ENV === "development" && process.env.WALLET_DB_BACKEND?.trim() === "mongodb"
    && process.env.MONGODB_URI?.trim() && process.env.MONGODB_DATABASE?.trim()) return "demo";
  return null;
}

async function getLiveReport(force = false, forDisplay = false) {
  if (orderReportSource() !== "live") return null;
  const latest = await reportCaches.rio.refresh(readRioHub, force);
  if (!forDisplay) return latest ? { ...latest, stale: false } : null;
  const { report, stale } = reportCaches.rio.display(latest);
  return report ? { ...report, stale } : null;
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
    const result = parseDemoOrder(row);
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
    if (!report) return null;
    const ordersByCustomer = new Map<string, MarketplaceOrder[]>();
    for (const [owner, orders] of report.ordersByCustomer) {
      const approved = orders.filter(order => order.status === "confirmed");
      if (approved.length) ordersByCustomer.set(owner, approved);
    }
    return { ordersByCustomer, partial: report.partial, stale, updatedAt, simulation: true };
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
      // Keep reversals in the wallet snapshot and suppress stale archive entries.
      if (order.status !== "confirmed") return false;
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

