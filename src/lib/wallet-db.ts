import { Pool } from "pg";

let pool: Pool | undefined;

export function walletPool() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) return;
  if (!pool) {
    pool = new Pool({ connectionString, max: 5, connectionTimeoutMillis: 4_000, statement_timeout: 6_000 });
    pool.on("error", () => console.warn("Wallet database connection interrupted"));
  }
  return pool;
}
