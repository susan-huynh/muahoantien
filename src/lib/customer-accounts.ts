import { walletPool } from "./wallet-db";
import { database, mongoBackendSelected } from "./wallet-mongo";
import { localWalletSimulationCustomer } from "./wallet-simulation";

type Account = { id: string; name: string | null; email: string; last_login: Date };
type HistoryEntry = { id: string; amount: string; status: "pending" | "paid" | "rejected"; created_at: Date; approved_at: Date | null };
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

export async function listCustomerAccounts(page: number, id?: string) {
  const offset = (page - 1) * accountPageSize;
  const limit = accountPageSize + 1;
  if (mongoBackendSelected()) {
    const db = database();
    if (!db) return null;
    const rows = await db.accounts.find(id ? { _id: id } : {}).sort({ _id: 1 }).skip(offset).limit(limit).toArray();
    return rows.map(({ _id, ...profile }): Account => ({ id: _id, ...profile }));
  }
  const db = walletPool();
  if (!db) return null;
  const result = id
    ? await db.query<Account>("SELECT id, name, email, last_login FROM wallet_accounts WHERE id = $1", [id])
    : await db.query<Account>("SELECT id, name, email, last_login FROM wallet_accounts ORDER BY id LIMIT $1 OFFSET $2", [limit, offset]);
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
      projection: { _id: 1, amount: 1, status: 1, created_at: 1, approved_at: 1 },
    }).sort({ created_at: -1, _id: -1 }).skip(offset).limit(limit).toArray();
    return rows.map(({ _id, amount, status, created_at, approved_at }): HistoryEntry => ({
      id: _id, amount: amount.toString(), status, created_at, approved_at,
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
