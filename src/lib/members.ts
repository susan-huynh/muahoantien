import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { walletPool } from "./wallet-db";
import { database, mongoBackendSelected } from "./wallet-mongo";
import { createRateLimiter } from "./rate-limit";

export type Member = {
  _id: string;
  code: string;
  invitedBy?: string;
  username?: string;
  email?: string;
  passwordHash?: string;
};

function collection() {
  return mongoBackendSelected() ? database()?.members : undefined;
}

let ready: Promise<unknown> | undefined;
async function initialize() {
  const members = collection();
  if (members) {
    await members.createIndexes([
      { key: { code: 1 }, unique: true },
      { key: { username: 1 }, unique: true, sparse: true },
      { key: { email: 1 }, unique: true, sparse: true },
      { key: { invitedBy: 1 } },
    ]);
    return;
  }
  if (mongoBackendSelected() || !walletPool()) throw new Error("Missing account storage");
  await walletPool()!.query(
    'CREATE TABLE IF NOT EXISTS vivui_members (_id text PRIMARY KEY, code text UNIQUE NOT NULL, "invitedBy" text, username text UNIQUE, email text UNIQUE, "passwordHash" text)'
  );
}

async function storage() {
  ready ??= initialize().catch(error => {
    ready = undefined;
    throw error;
  });
  await ready;
  return collection();
}

async function findMember(field: "email" | "username" | "code" | "_id", value: string) {
  const members = await storage();
  if (members) return members.findOne({ [field]: value });
  const result = await walletPool()!.query<Member>('SELECT * FROM vivui_members WHERE "' + field + '" = $1', [value]);
  return result.rows[0];
}

async function insertMember(member: Member) {
  const members = await storage();
  if (members) return members.insertOne(member);
  return walletPool()!.query(
    'INSERT INTO vivui_members (_id,code,"invitedBy",username,email,"passwordHash") VALUES ($1,$2,$3,$4,$5,$6)',
    [member._id, member.code, member.invitedBy, member.username, member.email, member.passwordHash]
  );
}

function newCode() {
  return randomBytes(5).toString("hex").toUpperCase();
}

export async function ensureReferralMember(id: string) {
  let member = await findMember("_id", id);
  if (!member) {
    const entry = { _id: id, code: newCode() };
    try {
      await insertMember(entry);
      member = entry;
    } catch (error) {
      member = await findMember("_id", id);
      if (!member) throw error;
    }
  }
  return member;
}

export async function referralInfo(id: string, readOnly = false) {
  const members = readOnly ? collection() : await storage();
  const member = !readOnly ? await ensureReferralMember(id) : members
    ? await members.findOne({ _id: id })
    : (await walletPool()?.query<Member>('SELECT code, "invitedBy" FROM vivui_members WHERE _id=$1', [id]))?.rows[0];
  if (!member) return null;
  const total = members ? await members.countDocuments({ invitedBy: member.code })
    : Number((await walletPool()!.query('SELECT count(*) FROM vivui_members WHERE "invitedBy"=$1', [member.code])).rows[0].count);
  return { code: member.code, invitedBy: member.invitedBy, total };
}

export async function applyReferral(id: string, code: string) {
  if (!/^[A-F0-9]{10}$/.test(code)) return false;
  const inviter = await findMember("code", code);
  if (!inviter || inviter._id === id) return false;
  const members = await storage();
  if (members) {
    const result = await members.updateOne({ _id: id, invitedBy: { $exists: false } }, { $set: { invitedBy: code } });
    return result.modifiedCount === 1;
  }
  const result = await walletPool()!.query('UPDATE vivui_members SET "invitedBy"=$1 WHERE _id=$2 AND "invitedBy" IS NULL', [code, id]);
  return result.rowCount === 1;
}

const byAddress = createRateLimiter(20, 60_000);
const byLogin = createRateLimiter(10, 60_000);

// Limit concurrent 128 MiB scrypt allocations per server process.
let activeHashes = 0;
async function derive(password: string, salt: string) {
  if (activeHashes >= 2) throw new Error("Password service busy");
  activeHashes++;
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      scrypt(password, salt, 64, { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 },
        (error, key) => error ? reject(error) : resolve(key));
    });
  } finally {
    activeHashes--;
  }
}

export async function authenticate(input: Record<string, string>, ip: string) {
  const login = input.login?.trim().toLowerCase();
  const password = input.password;
  if (!login || login.length > 254 || !password || password.length < 10 || password.length > 128 ||
    !byAddress(ip).allowed || !byLogin(login).allowed) return null;

  if (input.mode === "register") {
    const username = input.username?.trim().toLowerCase();
    const code = input.referral?.trim().toUpperCase();
    if (!username || !/^[a-z0-9_]{3,32}$/.test(username) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login)) return null;
    if (code && (!/^[A-F0-9]{10}$/.test(code) || !await findMember("code", code))) return null;
    const salt = randomBytes(16).toString("hex");
    const key = await derive(password, salt);
    const id = "mht_" + randomBytes(16).toString("hex");
    await insertMember({ _id: id, code: newCode(), username, email: login,
      passwordHash: salt + ":" + key.toString("hex"), ...(code ? { invitedBy: code } : {}) });
    return { id, name: username, email: login };
  }

  const member = await findMember(login.includes("@") ? "email" : "username", login);
  const [salt, hash] = member?.passwordHash?.split(":") ?? ["missing", ""];
  const actual = await derive(password, salt);
  if (!member || !hash || !timingSafeEqual(actual, Buffer.from(hash, "hex"))) return null;
  return { id: member._id, name: member.username, email: member.email };
}
