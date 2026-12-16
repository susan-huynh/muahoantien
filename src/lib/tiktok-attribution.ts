import { createHmac, timingSafeEqual } from "node:crypto";

export function isCustomerTrackingId(value: string) {
  return /^mht_[a-f0-9]{32}$/.test(value);
}

export function createTrackingTag(customerId: string): string | undefined {
  const secret = process.env.NEXTAUTH_SECRET?.trim();
  if (!secret || !isCustomerTrackingId(customerId)) return;

  // Retain the original signing context so existing purchase links stay valid.
  const signature = createHmac("sha256", secret)
    .update("mua-hoan-tien:tiktok-order:v1:" + customerId)
    .digest("hex")
    .slice(0, 32);
  return customerId + "." + signature;
}

export function readTrackingTag(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const match = /^(mht_[a-f0-9]{32})\.[a-f0-9]{32}$/.exec(value);
  if (!match) return;

  const expected = createTrackingTag(match[1]);
  if (expected && timingSafeEqual(Buffer.from(expected), Buffer.from(value))) return match[1];
}
