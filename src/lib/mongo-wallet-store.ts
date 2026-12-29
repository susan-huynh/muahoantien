import { Long, MongoClient, type ClientSession } from "mongodb";

export interface Credit {
  _id: string;
  customer_id: string;
  sale_date: string;
  amount: Long;
  disputed: boolean;
}

export interface Withdrawal {
  _id: string;
  customer_id: string;
  customer_name?: string | null;
  simulation?: boolean;
  request_key: string;
  amount: Long;
  bank_last4: string;
  bank_details: string | null;
  status: "pending" | "paid" | "rejected";
  transfer_reference: string | null;
  transfer_reference_key: string | null;
  created_at: Date;
  resolved_at: Date | null;
  approved_at: Date | null;
  approved_by: string | null;
  resolved_by: string | null;
}

interface WalletState {
  _id: string;
  checked_at: number;
  revision: number;
  ready: boolean;
  imported_hash?: string;
}

export interface OrderSnapshot {
  checkedAt: number;
  disputed: string[];
  credits: { order_id: string; customer_id: string; sale_date: string; amount: number }[];
}

export function openMongoWallet(uri: string, database = "muahoantien") {
  if (!/^[a-z0-9_-]{1,63}$/i.test(database)) throw new Error("Invalid wallet database name");
  const client = new MongoClient(uri, { maxPoolSize: 8, serverSelectionTimeoutMS: 5_000, promoteLongs: false });
  const db = client.db(database);
  return {
    client,
    members: db.collection<import("./members").Member>("vivui_members"),
    accounts: db.collection<{ _id: string; name: string | null; email: string; last_login: Date }>("wallet_accounts"),
    customerCodes: db.collection<{ _id: string; code: string }>("customer_codes"),
    shopeeLinks: db.collection<import("./shopee-history").ShopeeEntry>("shopee_links"),
    credits: db.collection<Credit>("wallet_credits"),
    withdrawals: db.collection<Withdrawal>("wallet_withdrawals"),
    state: db.collection<WalletState>("wallet_sync"),
  };
}

export type MongoWallet = ReturnType<typeof openMongoWallet>;

export async function ensureMongoWallet(store: MongoWallet) {
  await store.state.updateOne({ _id: "wallet" }, { $setOnInsert: { checked_at: 0, revision: 0, ready: false } }, { upsert: true });
  await store.customerCodes.createIndex({ code: 1 }, { unique: true });
  await store.shopeeLinks.createIndex({ customer_id: 1, created_at: -1, _id: -1 });
  await store.credits.createIndex({ customer_id: 1 });
  await store.withdrawals.createIndexes([
    { key: { customer_id: 1, request_key: 1 }, unique: true },
    { key: { customer_id: 1, created_at: -1, _id: -1 } },
    { key: { status: 1, created_at: -1, _id: -1 } },
    { key: { transfer_reference_key: 1 }, unique: true, partialFilterExpression: { transfer_reference_key: { $type: "string" } } },
  ]);
}

export function mongoWalletTransaction<T>(store: MongoWallet, run: (session: ClientSession, state: WalletState) => Promise<T>) {
  // Write the shared lock before reading balances. Concurrent submissions retry on a write conflict.
  return store.client.withSession(session => session.withTransaction(async () => {
    const state = await store.state.findOneAndUpdate({ _id: "wallet" }, { $inc: { revision: 1 } }, { session, returnDocument: "after" });
    if (!state) throw new Error("Wallet migration required");
    return run(session, state);
  }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, timeoutMS: 10_000 }));
}

export async function reconcileMongo(store: MongoWallet, session: ClientSession, snapshot: OrderSnapshot, checkedAt: number) {
  if (snapshot.checkedAt <= checkedAt) return;
  if (snapshot.credits.length) {
    await store.credits.bulkWrite(snapshot.credits.map(credit => {
      const differentOwner = { $ne: [{ $ifNull: ["$customer_id", credit.customer_id] }, credit.customer_id] };
      const disputed = { $or: [{ $ifNull: ["$disputed", false] }, differentOwner] };
      return { updateOne: {
        filter: { _id: credit.order_id },
        update: [{ $set: {
          customer_id: { $ifNull: ["$customer_id", credit.customer_id] },
          sale_date: { $min: [{ $ifNull: ["$sale_date", credit.sale_date] }, credit.sale_date] },
          disputed,
          amount: { $cond: [disputed, Long.ZERO, Long.fromNumber(credit.amount)] },
        } }],
        upsert: credit.amount > 0,
      } };
    }), { session });
  }
  if (snapshot.disputed.length) {
    await store.credits.updateMany({ _id: { $in: snapshot.disputed } }, { $set: { amount: Long.ZERO, disputed: true } }, { session });
  }
  // RioHub only reports its own orders. Absence cannot reverse an earlier credit.
  await store.state.updateOne({ _id: "wallet" }, { $set: { checked_at: snapshot.checkedAt } }, { session });
}

export async function mongoBalances(store: MongoWallet, session: ClientSession, customerId: string, includeSimulation = false) {
  let total = BigInt(0);
  let pending = BigInt(0);
  let paid = BigInt(0);
  for await (const row of store.credits.find({ customer_id: customerId, amount: { $gt: Long.ZERO } }, { session, projection: { amount: 1 } })) {
    total += row.amount.toBigInt();
  }
  for await (const row of store.withdrawals.find({
    customer_id: customerId, status: { $in: ["pending", "paid"] },
    ...(includeSimulation ? {} : { simulation: { $ne: true } }),
  }, { session, projection: { status: 1, amount: 1 } })) {
    if (row.status === "pending") pending += row.amount.toBigInt();
    else paid += row.amount.toBigInt();
  }
  const remaining = total - pending - paid;
  return { total: total.toString(), available: remaining > BigInt(0) ? remaining.toString() : "0",
    pending: pending.toString(), paid: paid.toString(), covered: remaining >= BigInt(0) };
}

export async function resolveMongoWithdrawal(store: MongoWallet, session: ClientSession, id: string,
  status: "paid" | "rejected", reference: string | null, actor: string) {
  if (reference && await store.withdrawals.findOne({ transfer_reference_key: reference }, { session, projection: { _id: 1 } })) return false;
  await store.withdrawals.updateOne({ _id: id }, { $set: {
    status, transfer_reference: reference, transfer_reference_key: reference, bank_details: null,
    resolved_at: new Date(), resolved_by: actor,
  } }, { session });
  return true;
}
