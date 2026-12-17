import { createHash } from "node:crypto";
import { Long } from "mongodb";
import { Pool } from "pg";
import { ensureMongoWallet, mongoBalances, mongoWalletTransaction, openMongoWallet, resolveMongoWithdrawal } from "../src/lib/mongo-wallet-store.ts";

function sortedDigest(credits, withdrawals) {
  const hash = createHash("sha256");
  const byId = (a, b) => a._id.localeCompare(b._id, "en");
  for (const c of [...credits].sort(byId)) {
    hash.update(JSON.stringify([c._id, c.customer_id, c.sale_date, c.amount.toString(), c.disputed]));
  }
  for (const w of [...withdrawals].sort(byId)) {
    const entry = [w._id, w.customer_id, w.request_key, w.amount.toString(), w.bank_last4, w.bank_details,
      w.status, w.transfer_reference, w.transfer_reference_key, w.created_at, w.resolved_at, w.approved_at, w.approved_by, w.resolved_by];
    if (w.customer_name) entry.push(w.customer_name);
    hash.update(JSON.stringify(entry));
  }
  return hash.digest("hex");
}

async function readPostgres() {
  if (!process.env.DATABASE_URL?.trim()) throw new Error("Set DATABASE_URL for the PostgreSQL source");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5_000 });
  const client = await pool.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const { rows: [state] } = await client.query("SELECT checked_at, frozen FROM wallet_sync WHERE singleton");
    if (!state?.frozen) throw new Error("PostgreSQL wallet must be frozen before copying");
    const { rows: credits } = await client.query(`SELECT order_id AS "_id", customer_id, to_char(sale_date, 'YYYY-MM-DD') AS sale_date,
      amount, disputed FROM wallet_credits`);
    const { rows: withdrawals } = await client.query(`SELECT id AS "_id", customer_id, request_key, amount, bank_last4,
      bank_details, status, transfer_reference, upper(transfer_reference) AS transfer_reference_key, created_at,
      resolved_at, approved_at, approved_by, resolved_by, to_jsonb(wallet_withdrawals)->>'customer_name' AS customer_name
      FROM wallet_withdrawals`);
    const { rows: [schema] } = await client.query("SELECT to_regclass('wallet_accounts') IS NOT NULL AS has_accounts");
    const accounts = schema.has_accounts
      ? (await client.query('SELECT id AS "_id", name, email, last_login FROM wallet_accounts')).rows
      : [];
    await client.query("COMMIT");
    return {
      checkedAt: Number(state.checked_at),
      accounts,
      credits: credits.map(row => ({ ...row, amount: Long.fromString(row.amount) })),
      withdrawals: withdrawals.map(row => ({ ...row, amount: Long.fromString(row.amount) })),
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

async function initializeEmpty(store) {
  if (process.env.DATABASE_URL?.trim()) throw new Error("PostgreSQL is configured. Use atlas-copy to preserve the existing wallet");
  await ensureMongoWallet(store);
  await mongoWalletTransaction(store, async (session, state) => {
    if (state.ready) return;
    if (await store.credits.findOne({}, { session }) || await store.withdrawals.findOne({}, { session })) {
      throw new Error("Atlas wallet contains records already");
    }
    await store.state.updateOne({ _id: "wallet" }, { $set: { ready: true } }, { session });
  });
  console.log("Atlas wallet ready");
}

async function copyPostgres(store) {
  await ensureMongoWallet(store);
  const source = await readPostgres();
  const expected = sortedDigest(source.credits, source.withdrawals);
  await mongoWalletTransaction(store, async (session, state) => {
    if (state.ready && state.imported_hash !== expected) throw new Error("Atlas already serves a different wallet");
    if (!state.ready) {
      if (await store.credits.findOne({}, { session }) || await store.withdrawals.findOne({}, { session })) {
        throw new Error("Atlas wallet contains records already");
      }
      if (source.credits.length) await store.credits.insertMany(source.credits, { session });
      if (source.withdrawals.length) await store.withdrawals.insertMany(source.withdrawals, { session });
    }
    const credits = await store.credits.find({}, { session }).toArray();
    const withdrawals = await store.withdrawals.find({}, { session }).toArray();
    if (sortedDigest(credits, withdrawals) !== expected) throw new Error("Atlas copy verification failed");
    for (const { _id, ...profile } of source.accounts) {
      const current = await store.accounts.findOne({ _id }, { session });
      if (current && current.last_login > profile.last_login) continue;
      await store.accounts.updateOne({ _id }, { $set: profile }, { session, upsert: true });
      const copied = await store.accounts.findOne({ _id }, { session });
      if (copied?.name !== profile.name || copied?.email !== profile.email
        || copied?.last_login.getTime() !== profile.last_login.getTime()) throw new Error("Atlas account copy verification failed");
    }
    await store.state.updateOne({ _id: "wallet" }, { $set: { checked_at: source.checkedAt, ready: true, imported_hash: expected } }, { session });
  });
  console.log(JSON.stringify({ verified: true, credits: source.credits.length, withdrawals: source.withdrawals.length, accounts: source.accounts.length }));
}

async function manageRequest(store, command, id, reference) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id ?? "")
    || (command === "paid" && !/^[A-Z0-9][A-Z0-9._/-]{2,79}$/.test(reference ?? ""))) throw new Error("Invalid request ID or bank reference");
  const result = await mongoWalletTransaction(store, async (session, state) => {
    if (!state.ready) throw new Error("Atlas wallet is not ready");
    const row = await store.withdrawals.findOne({ _id: id, status: "pending", simulation: { $ne: true } }, { session });
    if (!row) throw new Error("No pending request with this ID");
    if ((command === "show" || command === "paid") && !row.approved_at) throw new Error("Approve the request in the admin page first");
    if (command === "show") {
      if (!row.bank_details || !(await mongoBalances(store, session, row.customer_id)).covered || Date.now() - state.checked_at > 20 * 60_000) {
        throw new Error("Refresh the account page and verify the funds before reviewing bank details");
      }
      const { bankKey, decryptBankDetails } = await import("../src/lib/wallet-bank.ts");
      const key = bankKey();
      if (!key) throw new Error("WALLET_BANK_KEY is missing or invalid");
      return { id, amount: row.amount.toString(), ...decryptBankDetails(key, `${row.customer_id}:${id}`, row.bank_details) };
    }
    if (!await resolveMongoWithdrawal(store, session, id, command === "paid" ? "paid" : "rejected", command === "paid" ? reference : null, "operator-cli")) {
      throw new Error("This bank transfer reference is already recorded");
    }
    return null;
  });
  if (result) console.log(JSON.stringify(result, null, 2));
  else console.log(command === "paid" ? "Recorded bank transfer" : "Rejected request and released held funds");
}

export async function runAtlasWallet(command, id, reference) {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) throw new Error("Set MONGODB_URI in the server environment");
  const store = openMongoWallet(uri, process.env.MONGODB_DATABASE?.trim() || undefined);
  try {
    if (command === "atlas-check") {
      await store.client.db("admin").command({ ping: 1 });
      const state = await store.state.findOne({ _id: "wallet" }, { projection: { ready: 1 } });
      console.log(JSON.stringify({ connected: true, ready: state?.ready ?? false }));
    } else if (command === "atlas-init") {
      await initializeEmpty(store);
    } else if (command === "atlas-copy") {
      await copyPostgres(store);
    } else if (command === "migrate" || command === "migrate-if-configured") {
      await ensureMongoWallet(store);
      if (!await store.state.findOne({ _id: "wallet", ready: true }, { projection: { _id: 1 } })) {
        throw new Error("Initialize or import the Atlas wallet before switching the backend");
      }
      console.log("Atlas wallet ready");
    } else if (command === "list") {
      const rows = await store.withdrawals.find({ status: "pending", simulation: { $ne: true } }, {
        projection: { _id: 1, amount: 1, bank_last4: 1, created_at: 1, approved_at: 1 },
      }).sort({ created_at: 1 }).limit(100).toArray();
      console.table(rows.map(({ _id, amount, ...row }) => ({ id: _id, amount: amount.toString(), ...row })));
    } else if (["show", "paid", "reject"].includes(command)) {
      await manageRequest(store, command, id, reference?.toUpperCase());
    } else {
      throw new Error("Unknown wallet command");
    }
  } finally {
    await store.client.close();
  }
}
