import { randomUUID } from "node:crypto";
import { Long, type ClientSession } from "mongodb";
import { mongoBalances, mongoWalletTransaction, openMongoWallet, reconcileMongo, resolveMongoWithdrawal,
  type MongoWallet, type OrderSnapshot, type Withdrawal } from "./mongo-wallet-store";
import { bankKey, decryptBankDetails, encryptBankDetails, type BankDetails } from "./wallet-bank";
import { localWalletSimulationCustomer } from "./wallet-simulation";

let store: MongoWallet | undefined;

export function mongoBackendSelected() {
  return process.env.WALLET_DB_BACKEND?.trim() === "mongodb";
}

export function database() {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return null;
  store ??= openMongoWallet(uri, process.env.MONGODB_DATABASE?.trim() || undefined);
  return store;
}

function withdrawalSummary(row: Pick<Withdrawal, "_id" | "amount" | "bank_last4" | "status" | "created_at" | "approved_at" | "simulation">) {
  return { id: row._id, amount: row.amount.toString(), bank_last4: row.bank_last4, status: row.status,
    created_at: row.created_at, approved_at: row.approved_at, simulation: row.simulation === true };
}

const summaryFields = { _id: 1, amount: 1, bank_last4: 1, status: 1, created_at: 1, approved_at: 1, simulation: 1 } as const;

export async function syncMongoWalletOrders(snapshot: OrderSnapshot) {
  const db = database();
  if (!db) return false;
  return mongoWalletTransaction(db, async (session, state) => {
    if (!state.ready) return false;
    await reconcileMongo(db, session, snapshot, state.checked_at);
    return true;
  });
}

export async function readMongoWallet(customerId: string, snapshot: OrderSnapshot | null, readOnly = false) {
  try {
    const db = database();
    if (!db) return null;
    const simulation = localWalletSimulationCustomer() === customerId;
    const read = async (session: ClientSession) => {
      const totals = await mongoBalances(db, session, customerId, simulation);
      const rows = await db.withdrawals.find({ customer_id: customerId, ...(simulation ? {} : { simulation: { $ne: true } }) }, { session, projection: summaryFields })
        .sort({ created_at: -1, _id: -1 }).limit(10).toArray();
      return { ...totals, withdrawals: rows.map(withdrawalSummary), canWithdraw: Boolean((readOnly || snapshot || simulation) && bankKey()) };
    };
    if (readOnly) {
      // mongoWalletTransaction increments the shared revision even without a snapshot.
      return await db.client.withSession(session => session.withTransaction(async () => {
        const state = await db.state.findOne({ _id: "wallet", ready: true }, { session });
        return state ? read(session) : null;
      }, { readConcern: { level: "snapshot" } }));
    }
    return await mongoWalletTransaction(db, async (session, state) => {
      if (!state.ready) return null;
      if (snapshot) await reconcileMongo(db, session, snapshot, state.checked_at);
      return read(session);
    });
  } catch {
    return null;
  }
}

export async function listMongoWithdrawals(status: Withdrawal["status"], page: number) {
  const db = database();
  if (!db || !await db.state.findOne({ _id: "wallet", ready: true }, { projection: { _id: 1 } })) return null;
  const simulationCustomer = localWalletSimulationCustomer();
  const visibility = simulationCustomer ? { customer_id: simulationCustomer, simulation: true } : { simulation: { $ne: true } };
  const rows = await db.withdrawals.find({ status, ...visibility }, { projection: { ...summaryFields, customer_id: 1, customer_name: 1, transfer_reference: 1, resolved_at: 1 } })
    .sort({ created_at: -1, _id: -1 }).skip((page - 1) * 25).limit(26).toArray();
  return { entries: rows.slice(0, 25).map(row => ({ ...withdrawalSummary(row), customer_id: row.customer_id,
    customer_name: row.customer_name ?? null, transfer_reference: row.transfer_reference, resolved_at: row.resolved_at })), hasNext: rows.length > 25 };
}

export async function readMongoWalletReview(customerId: string, includeCredits: boolean) {
  const db = database();
  if (!db) return null;
  const simulation = localWalletSimulationCustomer() === customerId;
  return db.client.withSession(session => session.withTransaction(async () => {
    const state = await db.state.findOne({ _id: "wallet", ready: true }, { session });
    if (!state) return null;
    const totals = await mongoBalances(db, session, customerId, simulation);
    if (!includeCredits) return { ...totals, checkedAt: state.checked_at, credits: [], simulation };
    const rows = await db.credits.find({ customer_id: customerId, amount: { $gt: Long.ZERO } },
      { session, projection: { _id: 1, amount: 1 } }).sort({ sale_date: -1, _id: -1 }).limit(10).toArray();
    return { ...totals, checkedAt: state.checked_at, simulation, credits: rows.map(row => ({ id: row._id, amount: row.amount.toString() })) };
  }, { readConcern: { level: "snapshot" } }));
}

export async function requestMongoWithdrawal(customerId: string, customerName: string | null, requestKey: string, amount: number, details: BankDetails,
  snapshot: OrderSnapshot | null) {
  try {
    const db = database();
    const key = bankKey();
    if (!db || !key) return "unavailable";
    const simulation = localWalletSimulationCustomer() === customerId;
    return await mongoWalletTransaction(db, async (session, state) => {
      if (!state.ready) return "unavailable";
      if (await db.withdrawals.findOne({ customer_id: customerId, request_key: requestKey }, { session, projection: { _id: 1 } })) return "received";
      if (!snapshot && !simulation) return "unavailable";
      if (snapshot) await reconcileMongo(db, session, snapshot, state.checked_at);
      const { available } = await mongoBalances(db, session, customerId, simulation);
      if (BigInt(amount) > BigInt(available)) return "insufficient";

      const id = randomUUID();
      await db.withdrawals.insertOne({ _id: id, customer_id: customerId, customer_name: customerName, request_key: requestKey,
        ...(simulation ? { simulation: true } : {}),
        amount: Long.fromNumber(amount), bank_last4: details.accountNumber.slice(-4),
        bank_details: encryptBankDetails(key, `${customerId}:${id}`, details), status: "pending",
        created_at: new Date(), resolved_at: null, approved_at: null, approved_by: null, resolved_by: null,
        transfer_reference: null, transfer_reference_key: null,
      }, { session });
      return "received";
    });
  } catch {
    return "unavailable";
  }
}

export async function reviewMongoWithdrawal(adminId: string, id: string, operation: "approve" | "reject" | "paid" | "reveal",
  reference: string, snapshot: OrderSnapshot | null) {
  try {
    const db = database();
    if (!db) return { kind: "unavailable" } as const;
    const simulationCustomer = localWalletSimulationCustomer();
    return await mongoWalletTransaction(db, async (session, state) => {
      if (!state.ready) return { kind: "unavailable" } as const;
      if (snapshot) await reconcileMongo(db, session, snapshot, state.checked_at);
      const visibility = simulationCustomer ? { customer_id: simulationCustomer, simulation: true } : { simulation: { $ne: true } };
      const row = await db.withdrawals.findOne({ _id: id, ...visibility }, { session });
      if (!row) return { kind: "changed" } as const;
      if (operation === "paid" && row.status === "paid" && row.transfer_reference_key === reference) return { kind: "done" } as const;
      if (operation === "reject" && row.status === "rejected") return { kind: "done" } as const;
      if (row.status !== "pending") return { kind: "changed" } as const;

      if ((snapshot || (simulationCustomer && operation !== "reject"))
        && !(await mongoBalances(db, session, row.customer_id, Boolean(simulationCustomer))).covered) return { kind: "insufficient" } as const;
      if (operation === "approve") {
        await db.withdrawals.updateOne({ _id: id, approved_at: null }, { $set: { approved_at: new Date(), approved_by: adminId } }, { session });
        return { kind: "done" } as const;
      }
      if (operation === "reveal") {
        if (simulationCustomer) return { kind: "forbidden" } as const;
        if (!row.approved_at || !row.bank_details) return { kind: "changed" } as const;
        const key = bankKey();
        if (!key) return { kind: "unavailable" } as const;
        return { kind: "bank", details: decryptBankDetails(key, `${row.customer_id}:${id}`, row.bank_details) } as const;
      }
      if (operation === "paid" && !row.approved_at) return { kind: "changed" } as const;
      const saved = await resolveMongoWithdrawal(db, session, id, operation === "paid" ? "paid" : "rejected",
        operation === "paid" ? reference : null, adminId);
      return { kind: saved ? "done" : "duplicate" } as const;
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === 11000) return { kind: "duplicate" } as const;
    return { kind: "unavailable" } as const;
  }
}
