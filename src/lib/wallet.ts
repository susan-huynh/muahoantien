import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { walletPool } from "./wallet-db";
import { bankKey, decryptBankDetails, encryptBankDetails, type BankDetails } from "./wallet-bank";
import { getCustomer, isWalletAdmin } from "./auth";
import { getWalletOrderSnapshot } from "./order-history";
import { orderSyncDisabled } from "./order-sync-policy";
import { listMongoWithdrawals, mongoBackendSelected, readMongoWallet, readMongoWalletReview, requestMongoWithdrawal, reviewMongoWithdrawal, syncMongoWalletOrders } from "./wallet-mongo";
import { localWalletSimulationCustomer } from "./wallet-simulation";

type Snapshot = NonNullable<Awaited<ReturnType<typeof getWalletOrderSnapshot>>>;
type Withdrawal = {
  id: string;
  amount: string;
  bank_last4: string;
  status: "pending" | "paid" | "rejected";
  created_at: Date;
  approved_at: Date | null;
  simulation?: boolean;
};

export type WithdrawalFilter = "queue" | "paid" | "rejected";
type AdminWithdrawal = Withdrawal & { customer_id: string; customer_name: string | null; transfer_reference: string | null; resolved_at: Date | null };
type ReviewOperation = "approve" | "reject" | "paid" | "reveal";

async function transaction<T>(db: Pool, run: (client: PoolClient, checkedAt: number, frozen: boolean) => Promise<T>, readOnly = false) {
  const client = await db.connect();
  try {
    await client.query(readOnly ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY" : "BEGIN");
    const state = await client.query<{ checked_at: string; frozen: boolean }>(
      readOnly ? "SELECT checked_at, frozen FROM wallet_sync WHERE singleton" : "SELECT checked_at, frozen FROM wallet_sync WHERE singleton FOR UPDATE",
    );
    if (!state.rows.length) throw new Error("Wallet migration required");
    const result = await run(client, Number(state.rows[0].checked_at), state.rows[0].frozen);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function reconcile(client: PoolClient, snapshot: Snapshot, checkedAt: number) {
  if (snapshot.checkedAt <= checkedAt) return;
  await client.query(`
    INSERT INTO wallet_credits (order_id, customer_id, sale_date, amount)
    SELECT order_id, customer_id, sale_date, amount
    FROM jsonb_to_recordset($1::jsonb) AS data(order_id text, customer_id text, sale_date date, amount bigint)
    WHERE data.amount > 0 OR EXISTS (SELECT 1 FROM wallet_credits WHERE order_id = data.order_id)
    ON CONFLICT (order_id) DO UPDATE SET
      disputed = wallet_credits.disputed OR wallet_credits.customer_id <> excluded.customer_id,
      amount = CASE WHEN wallet_credits.disputed OR wallet_credits.customer_id <> excluded.customer_id
        THEN 0 ELSE excluded.amount END,
      sale_date = LEAST(wallet_credits.sale_date, excluded.sale_date)
  `, [JSON.stringify(snapshot.credits)]);
  await client.query("UPDATE wallet_credits SET amount = 0, disputed = true WHERE order_id = ANY($1::text[])", [snapshot.disputed]);
  // Only explicit cancellations or disputes can reverse credits across providers.
  await client.query("UPDATE wallet_sync SET checked_at = $1 WHERE singleton", [snapshot.checkedAt]);
}

async function balances(client: PoolClient, customerId: string) {
  const { rows: [totals] } = await client.query<{ total: string; available: string; pending: string; paid: string; covered: boolean }>(`
    WITH funds AS (SELECT COALESCE(sum(amount), 0) AS total FROM wallet_credits WHERE customer_id = $1),
    used AS (
      SELECT COALESCE(sum(amount) FILTER (WHERE status = 'pending'), 0) AS pending,
        COALESCE(sum(amount) FILTER (WHERE status = 'paid'), 0) AS paid
      FROM wallet_withdrawals WHERE customer_id = $1
    ) SELECT GREATEST(funds.total - used.pending - used.paid, 0)::text AS available,
      funds.total::text, used.pending::text, used.paid::text,
      funds.total >= used.pending + used.paid AS covered FROM funds, used
  `, [customerId]);
  return totals;
}

export async function syncWalletOrders() {
  if (orderSyncDisabled()) return false;
  const snapshot = await getWalletOrderSnapshot(true);
  if (!snapshot) return false;
  if (mongoBackendSelected()) return syncMongoWalletOrders(snapshot);
  const db = walletPool();
  if (!db) return false;
  return transaction(db, async (client, checkedAt, frozen) => {
    if (frozen) return false;
    await reconcile(client, snapshot, checkedAt);
    return true;
  });
}

export async function readWallet(customerId: string) {
  const readOnly = orderSyncDisabled();
  if (mongoBackendSelected()) return readMongoWallet(customerId, readOnly ? null : await getWalletOrderSnapshot(), readOnly);
  const db = walletPool();
  if (!db) return null;
  try {
    const snapshot = readOnly ? null : await getWalletOrderSnapshot();
    return await transaction(db, async (client, checkedAt, frozen) => {
      if (snapshot && !frozen) await reconcile(client, snapshot, checkedAt);
      const totals = await balances(client, customerId);
      const { rows: withdrawals } = await client.query<Withdrawal>(`
        SELECT id, amount, bank_last4, status, created_at, approved_at FROM wallet_withdrawals
        WHERE customer_id = $1 ORDER BY created_at DESC, id DESC LIMIT 10
      `, [customerId]);
      // An explicit withdrawal still requires a fresh snapshot in requestWithdrawal.
      return { ...totals, withdrawals, canWithdraw: Boolean(!frozen && (readOnly || snapshot) && bankKey()) };
    }, readOnly);
  } catch {
    return null;
  }
}

export async function listWithdrawals(filter: WithdrawalFilter, page: number) {
  if (!isWalletAdmin((await getCustomer())?.cashbackId)) return null;
  const status = filter === "queue" ? "pending" : filter;
  if (mongoBackendSelected()) return listMongoWithdrawals(status, page);
  const db = walletPool();
  if (!db) return null;
  const { rows } = await db.query<AdminWithdrawal>(`
    SELECT id, customer_id, customer_name, amount, bank_last4, status, created_at, approved_at, transfer_reference, resolved_at
    FROM wallet_withdrawals WHERE status = $1
    ORDER BY created_at DESC, id DESC LIMIT 26 OFFSET $2
  `, [status, (page - 1) * 25]);
  return { entries: rows.slice(0, 25), hasNext: rows.length > 25 };
}

export async function readWalletReview(customerId: string, includeCredits = true) {
  if (!isWalletAdmin((await getCustomer())?.cashbackId)) return null;
  const started = performance.now();
  const mongo = mongoBackendSelected();
  try {
    if (mongo) return await readMongoWalletReview(customerId, includeCredits);
    const db = walletPool();
    if (!db) return null;
    return await transaction(db, async (client, checkedAt) => {
      const totals = await balances(client, customerId);
      if (!includeCredits) return { ...totals, checkedAt, credits: [], simulation: false };
      const { rows: credits } = await client.query<{ id: string; amount: string }>(`
        SELECT order_id AS id, amount::text FROM wallet_credits
        WHERE customer_id = $1 AND amount > 0 ORDER BY sale_date DESC, order_id DESC LIMIT 10
      `, [customerId]);
      return { ...totals, checkedAt, credits, simulation: false };
    }, true);
  } catch (error) {
    console.warn("Admin wallet read failed", { backend: mongo ? "mongodb" : "postgres", error: error instanceof Error ? error.name : "UnknownError" });
    throw error;
  } finally {
    const elapsedMs = Math.round(performance.now() - started);
    if (elapsedMs >= 2000) console.warn("Slow admin wallet read", { backend: mongo ? "mongodb" : "postgres", elapsedMs });
  }
}

export async function reviewWithdrawal(id: string, operation: ReviewOperation, reference: string) {
  const adminId = (await getCustomer())?.cashbackId;
  if (!adminId || !isWalletAdmin(adminId)) return { kind: "forbidden" } as const;
  const needsFunding = operation === "approve" || operation === "reveal";
  const snapshot = needsFunding ? await getWalletOrderSnapshot() : null;
  if (needsFunding && !snapshot && !localWalletSimulationCustomer()) return { kind: "sync" } as const;
  if (mongoBackendSelected()) return reviewMongoWithdrawal(adminId, id, operation, reference, snapshot);
  const db = walletPool();
  if (!db) return { kind: "unavailable" } as const;
  try {
    return await transaction(db, async (client, checkedAt, frozen) => {
      if (frozen) return { kind: "unavailable" } as const;
      if (snapshot) await reconcile(client, snapshot, checkedAt);
      const { rows: [row] } = await client.query<Pick<AdminWithdrawal, "customer_id" | "status" | "approved_at" | "transfer_reference"> & { bank_details: string | null }>(`
        SELECT customer_id, status, approved_at, bank_details, transfer_reference
        FROM wallet_withdrawals WHERE id = $1
      `, [id]);
      if (!row) return { kind: "changed" } as const;
      if (operation === "paid" && row.status === "paid" && row.transfer_reference?.toUpperCase() === reference) return { kind: "done" } as const;
      if (operation === "reject" && row.status === "rejected") return { kind: "done" } as const;
      if (row.status !== "pending") return { kind: "changed" } as const;

      if (snapshot) {
        const { rows: [result] } = await client.query<{ covered: boolean }>(`
          SELECT COALESCE((SELECT sum(amount) FROM wallet_credits WHERE customer_id = $1), 0)
          >= COALESCE((SELECT sum(amount) FROM wallet_withdrawals WHERE customer_id = $1
            AND status IN ('pending', 'paid')), 0) AS covered
        `, [row.customer_id]);
        if (!result.covered) return { kind: "insufficient" } as const;
      }

      if (operation === "approve") {
        await client.query(`UPDATE wallet_withdrawals SET approved_at = now(), approved_by = $2
          WHERE id = $1 AND approved_at IS NULL`, [id, adminId]);
        return { kind: "done" } as const;
      }
      if (operation === "reveal") {
        if (!row.approved_at || !row.bank_details) return { kind: "changed" } as const;
        const key = bankKey();
        if (!key) return { kind: "unavailable" } as const;
        return { kind: "bank", details: decryptBankDetails(key, `${row.customer_id}:${id}`, row.bank_details) } as const;
      }
      if (operation === "paid") {
        if (!row.approved_at) return { kind: "changed" } as const;
        const used = await client.query("SELECT 1 FROM wallet_withdrawals WHERE upper(transfer_reference) = $1", [reference]);
        if (used.rowCount) return { kind: "duplicate" } as const;
      }

      await client.query(`UPDATE wallet_withdrawals SET status = $2, transfer_reference = $3,
        bank_details = NULL, resolved_at = now(), resolved_by = $4 WHERE id = $1`,
      [id, operation === "paid" ? "paid" : "rejected", operation === "paid" ? reference : null, adminId]);
      return { kind: "done" } as const;
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") return { kind: "duplicate" } as const;
    return { kind: "unavailable" } as const;
  }
}

export async function requestWithdrawal(customer: { cashbackId: string; name?: string | null }, requestKey: string, amount: number, details: BankDetails) {
  const customerId = customer.cashbackId;
  const customerName = customer.name?.trim() || null;
  if (mongoBackendSelected()) return requestMongoWithdrawal(customerId, customerName, requestKey, amount, details, await getWalletOrderSnapshot());
  const db = walletPool();
  const key = bankKey();
  if (!db || !key) return "unavailable";
  const snapshot = await getWalletOrderSnapshot();
  try {
    return await transaction(db, async (client, checkedAt, frozen) => {
      const existing = await client.query("SELECT 1 FROM wallet_withdrawals WHERE customer_id = $1 AND request_key = $2", [customerId, requestKey]);
      if (existing.rowCount) return "received";
      if (frozen || !snapshot) return "unavailable";
      await reconcile(client, snapshot, checkedAt);
      const { available } = await balances(client, customerId);
      if (BigInt(amount) > BigInt(available)) return "insufficient";

      const id = randomUUID();
      const encrypted = encryptBankDetails(key, `${customerId}:${id}`, details);
      await client.query(`
        INSERT INTO wallet_withdrawals (id, customer_id, customer_name, request_key, amount, bank_last4, bank_details)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
      `, [id, customerId, customerName, requestKey, amount, details.accountNumber.slice(-4), encrypted]);
      return "received";
    });
  } catch {
    return "unavailable";
  }
}
