import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export interface BankDetails {
  bank: string;
  accountNumber: string;
  accountHolder: string;
}

export function bankKey() {
  const value = process.env.WALLET_BANK_KEY?.trim() ?? "";
  return /^[A-Za-z0-9+/]{43}=$/.test(value) ? Buffer.from(value, "base64") : null;
}

export function encryptBankDetails(key: Buffer, context: string, data: BankDetails) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((value) => value.toString("base64")).join(".");
}

export function decryptBankDetails(key: Buffer, context: string, data: string): BankDetails {
  const [iv, tag, encrypted] = data.split(".").map((value) => Buffer.from(value, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8"));
}
