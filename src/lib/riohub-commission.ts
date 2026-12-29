type RioCommission = {
  status: "confirmed" | "pending" | "awaitingPayment" | "rejected" | "cancelled" | "refunded";
  amount: number | null;
};

function normalize(value: unknown) {
  return typeof value === "string" ? value.trim().toUpperCase().replace(/[-_ ]+/g, " ") : "";
}

export function rioCommission(row: Record<string, unknown>): RioCommission {
  if (row.status !== 1 && row.status !== 2 && row.status !== 3) {
    throw new Error("Invalid RioHub status");
  }
  const states = [normalize(row.settlement_status), normalize(row.payment_status)];
  // Cancellation and refund share a status code. Refund counters can lag behind.
  if (row.fully_refunded === 1 || (row.status === 3 && states.includes("REFUNDED"))) {
    return { status: "refunded", amount: 0 };
  }
  if (row.status === 3) {
    const cancelled = states.some(value => value === "CANCELLED" || value === "CANCELED");
    return { status: cancelled ? "cancelled" : "rejected", amount: 0 };
  }
  // Do not credit an approval that contradicts the provider's settlement fields.
  if (row.status === 2 && states.some(state => state && state !== "SETTLED")) {
    return { status: "pending", amount: null };
  }
  const status = row.status === 2 ? "confirmed" :
    states.includes("AWAITING PAYMENT") ? "awaitingPayment" : "pending";
  const amount = row.status === 2 ? row.actual_commission : row.est_commission;
  // New orders may be visible before the first estimate. Never credit an estimate.
  if (amount == null || amount === "") return { status, amount: null };
  if ((typeof amount !== "number" && typeof amount !== "string") ||
      !/^\d+(\.\d+)?$/.test(String(amount)) || Number(amount) > Number.MAX_SAFE_INTEGER) {
    throw new Error("Invalid commission");
  }
  return { status, amount: Number(amount) };
}

export function summarizeRioOrder(items: RioCommission[]) {
  const has = (status: RioCommission["status"]) => items.some(item => item.status === status);
  const status = has("awaitingPayment") ? "awaitingPayment" : has("pending") ? "pending" :
    has("confirmed") ? "confirmed" : has("refunded") ? "refunded" :
    has("cancelled") ? "cancelled" : "rejected";
  const amount = items.reduce<number | null>((sum, item) =>
    sum === null || item.amount === null ? null : sum + item.amount, 0);
  return { status, amount } as const;
}
