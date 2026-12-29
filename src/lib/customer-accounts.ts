import { walletPool } from "./wallet-db";
import { database, mongoBackendSelected } from "./wallet-mongo";
import { localWalletSimulationCustomer } from "./wallet-simulation";

type Account = { id: string; name: string | null; email: string | null; last_login: Date | null };
type HistoryEntry = { id: string; amount: string; status: "pending" | "paid" | "rejected"; created_at: Date; approved_at: Date | null; simulation?: boolean };
export const accountPageSize = 25;

export async function recordCustomerLogin(id: string, name: string | null, email: string) {
  const profile = { name, email, last_login: new Date() };
  if (mongoBackendSelected()) {
    await database()?.accounts.updateOne({ _id: id }, { $set: profile }, { upsert: true });
    return;
  }
  await walletPool()?.query(`
    INSERT INTO wallet_accounts (id, name, email, last_login) VALUES ($1, $2, $3, $4)
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, last_login = EXCLUDED.last_login
  `, [id, name, email, profile.last_login]);
}

export async function orderCustomers(ids: string[]) {
  if (!ids.length) return [];
  if (mongoBackendSelected()) {
    const accounts = await database()?.accounts.find({ _id: { $in: ids } }, { projection: { name: 1, email: 1 } }).toArray();
    return accounts?.map(row => ({ id: row._id, name: row.name, email: row.email })) ?? [];
  }
  const result = await walletPool()?.query<Pick<Account, "id" | "name" | "email">>(
    "SELECT id,name,email FROM wallet_accounts WHERE id = ANY($1::text[])", [ids]);
  return result?.rows ?? [];
}

export async function listCustomerAccounts(page: number, id?: string, search = "", additionalIds: string[] = []) {
  // A detail lookup must never inherit a different customer's external record.
  const externalIds = id ? additionalIds.filter(value => value === id) : additionalIds;
  const offset = (page - 1) * accountPageSize;
  const limit = accountPageSize + 1;
  if (mongoBackendSelected()) {
    const db = database();
    if (!db) return null;
    const skip = id ? 0 : offset;
    // An ID outside the first skip + limit distinct IDs in a source cannot
    // appear in that range after merging the sources in the same ID order.
    const window = [{ $sort: { _id: 1 } }, { $limit: skip + limit }];
    const customer = id ? { customer_id: id } : {};
    const simulationCustomer = localWalletSimulationCustomer();
    const literal = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    return db.accounts.aggregate<Account>([
      { $match: id ? { _id: id } : search ? { $or: [{ _id: literal }, { name: literal }, { email: literal }] } : {} },
      ...window,
      { $project: { name: 1, email: 1, last_login: 1, priority: { $literal: 0 } } },
      { $unionWith: { coll: db.withdrawals.collectionName, pipeline: [
        { $match: { ...customer, $or: [{ simulation: { $ne: true } }, { simulation: true, customer_id: simulationCustomer ?? "" }] } },
        { $group: { _id: "$customer_id", name: {
          $top: { sortBy: { created_at: -1, _id: -1 }, output: "$customer_name" },
        } } },
        ...(search ? [
          { $match: { $or: [{ _id: literal }, { name: literal }] } },
          // Registered profiles already matched against their current name, email and ID.
          { $lookup: { from: db.accounts.collectionName, localField: "_id", foreignField: "_id",
            pipeline: [{ $project: { _id: 1 } }], as: "registered" } },
          { $match: { "registered.0": { $exists: false } } },
        ] : []),
        ...window,
        { $set: { email: null, last_login: null, priority: 1 } },
      ] } },
      { $unionWith: { coll: db.credits.collectionName, pipeline: [
        { $match: search ? { customer_id: literal } : customer },
        { $group: { _id: "$customer_id" } },
        ...window,
        { $set: { name: null, email: null, last_login: null, priority: 2 } },
      ] } },
      { $unionWith: { coll: db.shopeeLinks.collectionName, pipeline: [
        { $match: search ? { customer_id: literal } : customer },
        { $group: { _id: "$customer_id" } },
        ...window,
        { $set: { name: null, email: null, last_login: null, priority: 3 } },
      ] } },
      ...(externalIds.length ? [{
        $unionWith: { pipeline: [
          { $documents: externalIds.filter(value => literal.test(value)).map(_id => ({ _id, priority: 3 })) },
          ...window,
        ] },
      }] : []),
      { $sort: { priority: 1 } },
      { $group: { _id: "$_id", profile: { $first: "$$ROOT" } } },
      { $project: { _id: 0, id: "$_id", name: "$profile.name", email: "$profile.email", last_login: "$profile.last_login" } },
      { $sort: { id: 1 } }, { $skip: skip }, { $limit: limit },
    ], { maxTimeMS: 6000 }).toArray();
  }
  const db = walletPool();
  if (!db) return null;
  const result = await db.query<Account>(`
    WITH customers AS (
      SELECT id FROM wallet_accounts WHERE $1::text IS NULL OR id = $1
      UNION SELECT customer_id FROM wallet_withdrawals WHERE $1 IS NULL OR customer_id = $1
      UNION SELECT customer_id FROM wallet_credits WHERE $1 IS NULL OR customer_id = $1
      UNION SELECT customer_id FROM shopee_links WHERE $1 IS NULL OR customer_id = $1
      UNION SELECT unnest($5::text[])
    )
    SELECT c.id, COALESCE(a.name, w.customer_name) AS name, a.email, a.last_login
    FROM customers c LEFT JOIN wallet_accounts a ON a.id = c.id
    LEFT JOIN LATERAL (
      SELECT customer_name FROM wallet_withdrawals WHERE customer_id = c.id AND customer_name IS NOT NULL
      ORDER BY created_at DESC, id DESC LIMIT 1
    ) w ON a.name IS NULL
    WHERE $2 = '' OR strpos(lower(c.id), lower($2)) > 0
      OR strpos(lower(COALESCE(a.name, w.customer_name)), lower($2)) > 0
      OR strpos(lower(a.email), lower($2)) > 0
    ORDER BY c.id LIMIT $3 OFFSET $4
  `, [id ?? null, search, limit, id ? 0 : offset, externalIds]);
  return result.rows;
}

export async function listCustomerWithdrawalHistory(id: string, page: number) {
  const offset = (page - 1) * accountPageSize;
  const limit = accountPageSize + 1;
  if (mongoBackendSelected()) {
    const db = database();
    if (!db) return null;
    const visibility = localWalletSimulationCustomer() === id ? {} : { simulation: { $ne: true } };
    const rows = await db.withdrawals.find({ customer_id: id, ...visibility }, {
      projection: { _id: 1, amount: 1, status: 1, created_at: 1, approved_at: 1, simulation: 1 },
    }).sort({ created_at: -1, _id: -1 }).skip(offset).limit(limit).toArray();
    return rows.map(({ _id, amount, status, created_at, approved_at, simulation }): HistoryEntry => ({
      id: _id, amount: amount.toString(), status, created_at, approved_at, simulation,
    }));
  }
  const db = walletPool();
  if (!db) return null;
  const result = await db.query<HistoryEntry>(`
    SELECT id, amount::text, status, created_at, approved_at FROM wallet_withdrawals
    WHERE customer_id = $1 ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3
  `, [id, limit, offset]);
  return result.rows;
}
