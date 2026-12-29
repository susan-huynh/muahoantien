import { allocateCode, compactCode } from "./code-allocation";
import { customerCodeSearchTerm, formatCustomerSearch } from "./customer-code";
import { database, mongoBackendSelected } from "./wallet-mongo";
import { walletPool } from "./wallet-db";

let indexReady: Promise<string> | undefined;

export async function customerSubId(id: string) {
  if (mongoBackendSelected()) {
    const codes = database()?.customerCodes;
    if (!codes) throw new Error("MongoDB unavailable");
    // Dev servers can run without the prestart migration.
    indexReady ??= codes.createIndex({ code: 1 }, { unique: true }).catch(error => {
      indexReady = undefined;
      throw error;
    });
    await indexReady;
    return allocateCode(id, {
      lookup: async key => (await codes.findOne({ _id: key }))?.code,
      claim: async (key, code) => {
        try {
          await codes.insertOne({ _id: key, code });
          return true;
        } catch (error) {
          if (error instanceof Error && "code" in error && error.code === 11000) return false;
          throw error;
        }
      },
    });
  }
  const pool = walletPool();
  if (!pool) throw new Error("PostgreSQL unavailable");
  return allocateCode(id, {
    lookup: async key => (await pool.query("SELECT code FROM customer_codes WHERE customer_id=$1", [key])).rows[0]?.code,
    claim: async (key, code) => (await pool.query(
      "INSERT INTO customer_codes (customer_id,code) VALUES ($1,$2) ON CONFLICT DO NOTHING", [key, code],
    )).rowCount === 1,
  });
}

export async function customerForCode(input: string): Promise<string | undefined> {
  const code = compactCode(input);
  if (!code) return;
  if (mongoBackendSelected()) return (await database()?.customerCodes.findOne({ code }))?._id;
  return (await walletPool()?.query("SELECT customer_id FROM customer_codes WHERE code=$1", [code]))?.rows[0]?.customer_id;
}

export async function adminSearchTerm(input: string) {
  const code = compactCode(input);
  if (!code) return customerCodeSearchTerm(input);
  // Never interpret a missing compact SubID as an internal ID prefix.
  return (await customerForCode(code)) ?? code;
}

export async function displayCustomerCode(id: string, readOnly = false) {
  try {
    const code = !readOnly ? await customerSubId(id) : mongoBackendSelected()
      ? (await database()?.customerCodes.findOne({ _id: id }))?.code
      : (await walletPool()?.query("SELECT code FROM customer_codes WHERE customer_id=$1", [id]))?.rows[0]?.code;
    if (!code) return "Chưa có mã";
    return "MHT-" + code.slice(3, 11) + "-" + code.slice(11);
  } catch {
    return formatCustomerSearch(id);
  }
}
