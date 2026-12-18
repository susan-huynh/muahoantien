type RioCommission = {
  status: "confirmed" | "pending" | "rejected" | "refunded";
  amount: number;
};

export function rioCommission(row: Record<string, unknown>): RioCommission {
  if (row.status !== 1 && row.status !== 2 && row.status !== 3) {
    throw new Error("Invalid RioHub status");
  }
  // RioHub can mark a cancelled order REFUNDED before the item counters change.
  if (row.fully_refunded === 1 || (row.status === 3 &&
      (row.settlement_status === "REFUNDED" || row.payment_status === "REFUNDED"))) {
    return { status: "refunded", amount: 0 };
  }
  if (row.status === 3) return { status: "rejected", amount: 0 };
  const amount = row.status === 2 ? row.actual_commission : row.est_commission;
  if ((typeof amount !== "number" && typeof amount !== "string") ||
      !/^\d+(\.\d+)?$/.test(String(amount)) || Number(amount) > Number.MAX_SAFE_INTEGER) {
    throw new Error("Invalid commission");
  }
  return { status: row.status === 2 ? "confirmed" : "pending", amount: Number(amount) };
}
