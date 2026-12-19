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

function hasValue(value: unknown) {
  return value !== null && value !== undefined && value !== "";
}

export function readRioTrackingTag(row: Record<string, unknown>): string | undefined {
  const { sub_id, trace_type, trace_id, sub1, sub2, sub3, sub4 } = row;
  if (hasValue(trace_type) && trace_type !== "SPECIFIC") return;
  if (hasValue(sub3) || hasValue(sub4)) return;

  // Only recover a missing tag. A supplied but invalid primary tag must fail verification.
  let tag = sub_id;
  if (!hasValue(tag)) {
    if (trace_type === "SPECIFIC" && hasValue(trace_id)) {
      tag = trace_id;
    } else if (typeof sub1 === "string" && typeof sub2 === "string") {
      tag = sub1 + "-" + sub2;
    }
  }
  if (typeof tag !== "string") return;
  const canonical = tag.replace("-", ".");
  const owner = readTrackingTag(canonical);
  if (!owner) return;

  // The full tag, click trace and split fields describe the same link.
  if (hasValue(trace_id) && (typeof trace_id !== "string" || trace_id.replace("-", ".") !== canonical)) return;
  if (hasValue(sub1) && sub1 !== owner) return;
  if (hasValue(sub2) && sub2 !== canonical.slice(owner.length + 1)) return;
  return owner;
}
