import { customerForCode } from "./customer-codes";
import { walletPool } from "./wallet-db";
import { database, mongoBackendSelected } from "./wallet-mongo";

export type ShopeeEntry = {
  customer_id: string;
  product_url: string;
  sub_id: string;
  created_at: Date;
};

export async function recordShopeeLink(customer: string, affiliateUrl: string) {
  const params = new URL(affiliateUrl).searchParams;
  const product = params.get("origin_link");
  const subId = params.get("sub_id");
  if (!product || !/^https:\/\/shopee\.vn\/product\/\d+\/\d+$/.test(product)
    || !subId || (await customerForCode(subId)) !== customer) throw new Error("Invalid Shopee link");
  const entry = { customer_id: customer, product_url: product, sub_id: subId, created_at: new Date() };
  if (mongoBackendSelected()) {
    const db = database();
    if (!db) throw new Error("Missing MongoDB");
    await db.shopeeLinks.insertOne(entry);
    return;
  }
  const pool = walletPool();
  if (!pool) throw new Error("Missing PostgreSQL");
  await pool.query("INSERT INTO shopee_links (customer_id, product_url, sub_id, created_at) VALUES ($1,$2,$3,$4)",
    [customer, product, subId, entry.created_at]);
}

export const shopeePageSize = 10;

export async function shopeeHistory(customer: string, page: number) {
  const offset = (page - 1) * shopeePageSize;
  if (mongoBackendSelected()) {
    const collection = database()?.shopeeLinks;
    if (!collection) return null;
    const filter = { customer_id: customer };
    const [rows, total] = await Promise.all([
      collection.find(filter).sort({ created_at: -1, _id: -1 }).skip(offset).limit(shopeePageSize).toArray(),
      collection.countDocuments(filter),
    ]);
    return { rows, total };
  }
  const pool = walletPool();
  if (!pool) return null;
  const [entries, count] = await Promise.all([
    pool.query<ShopeeEntry>("SELECT * FROM shopee_links WHERE customer_id=$1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3",
      [customer, shopeePageSize, offset]),
    pool.query("SELECT count(*) FROM shopee_links WHERE customer_id=$1", [customer]),
  ]);
  return { rows: entries.rows, total: Number(count.rows[0].count) };
}
