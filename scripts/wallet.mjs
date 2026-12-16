import { readFile } from "node:fs/promises";
import { Pool } from "pg";

const [command, id, reference] = process.argv.slice(2);
const usage = "wallet migrate | list | show <id> | paid <id> <bank-reference> | reject <id> | atlas-check | atlas-init | atlas-freeze-source | atlas-copy";

async function manageRequest(db) {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const state = await client.query("SELECT checked_at, frozen FROM wallet_sync WHERE singleton FOR UPDATE");
    if (state.rows[0]?.frozen) throw new Error("PostgreSQL wallet is frozen for migration");
    const { rows: [row] } = await client.query(`
      SELECT id, customer_id, amount, bank_details, status, approved_at,
        COALESCE((SELECT sum(amount) FROM wallet_credits WHERE customer_id = w.customer_id), 0)
        >= COALESCE((SELECT sum(amount) FROM wallet_withdrawals WHERE customer_id = w.customer_id
          AND status IN ('pending', 'paid')), 0) AS covered
      FROM wallet_withdrawals w WHERE id = $1
    `, [id]);
    if (!row || row.status !== "pending") throw new Error("No pending request with this ID");
    if ((command === "show" || command === "paid") && !row.approved_at) throw new Error("Approve the request in the admin page first");

    if (command === "show") {
      if (!row.covered || Date.now() - Number(state.rows[0].checked_at) > 20 * 60_000) {
        throw new Error("Refresh the account page and verify the funds before reviewing bank details");
      }
      const { bankKey, decryptBankDetails } = await import("../src/lib/wallet-bank.ts");
      const key = bankKey();
      if (!key) throw new Error("WALLET_BANK_KEY is missing or invalid");
      const details = decryptBankDetails(key, `${row.customer_id}:${row.id}`, row.bank_details);
      console.log(JSON.stringify({ id: row.id, amount: row.amount, ...details }, null, 2));
    } else {
      // "paid" records the reference for a transfer already made by the operator.
      const transferReference = command === "paid" ? reference.toUpperCase() : null;
      if (transferReference) {
        const used = await client.query("SELECT 1 FROM wallet_withdrawals WHERE upper(transfer_reference) = $1", [transferReference]);
        if (used.rowCount) throw new Error("This bank transfer reference is already recorded");
      }
      await client.query(`
        UPDATE wallet_withdrawals SET status = $2, transfer_reference = $3,
          bank_details = NULL, resolved_at = now(), resolved_by = 'operator-cli'
        WHERE id = $1
      `, [id, command === "paid" ? "paid" : "rejected", transferReference]);
      console.log(command === "paid" ? "Recorded bank transfer" : "Rejected request and released held funds");
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

const atlasCommand = ["atlas-check", "atlas-init", "atlas-copy"].includes(command);
if (atlasCommand || (process.env.WALLET_DB_BACKEND?.trim() === "mongodb" && command !== "atlas-freeze-source")) {
  try {
    const { runAtlasWallet } = await import("./wallet-atlas.mjs");
    await runAtlasWallet(command, id, reference);
  } catch (error) {
    // Driver errors can contain hosts and credentials. Keep connection errors out of terminal output.
    const safe = /^(Set MONGODB_URI|Set DATABASE_URL|Invalid wallet database|PostgreSQL wallet must|Atlas wallet (contains|is not)|Atlas already|Atlas copy verification|Initialize or import|Unknown wallet|Invalid request|No pending request|Approve the request|Refresh the account|WALLET_BANK_KEY|This bank transfer)/;
    console.error(safe.test(error.message) ? error.message : `Atlas operation failed (${error.name}${typeof error.code === "number" ? `, code ${error.code}` : ""})`);
    process.exitCode = 1;
  }
} else if (command === "migrate-if-configured" && !process.env.DATABASE_URL?.trim()) {
  // Deployments without a wallet database can still run the link converter.
} else if (!process.env.DATABASE_URL?.trim()) {
  console.error("Set DATABASE_URL to the wallet database");
  process.exitCode = 1;
} else {
  const db = new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5_000 });
  try {
    if (command === "migrate" || command === "migrate-if-configured") {
      await db.query(await readFile(new URL("../db/wallet.sql", import.meta.url), "utf8"));
      console.log("Wallet schema ready");
    } else if (command === "atlas-freeze-source") {
      const outcome = await db.query("UPDATE wallet_sync SET frozen = true WHERE singleton");
      if (outcome.rowCount !== 1) throw new Error("Wallet migration required before freezing");
      console.log("PostgreSQL wallet writes frozen");
    } else if (command === "list") {
      const { rows } = await db.query(`
        SELECT id, amount, bank_last4, created_at, approved_at FROM wallet_withdrawals
        WHERE status = 'pending' ORDER BY created_at LIMIT 100
      `);
      console.table(rows);
    } else if (["show", "paid", "reject"].includes(command) && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id ?? "")
      && (command !== "paid" || /^[a-z0-9][a-z0-9._/-]{2,79}$/i.test(reference ?? ""))) {
      await manageRequest(db);
    } else {
      throw new Error(usage);
    }
  } catch (error) {
    console.error(error.code === "23505" ? "This bank transfer reference is already recorded" : error.message);
    process.exitCode = 1;
  } finally {
    await db.end();
  }
}
