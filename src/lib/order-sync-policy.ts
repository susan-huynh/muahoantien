export function orderSyncDisabled() {
  return process.env.ORDER_SYNC_INTERVAL_SECONDS?.trim() === "0";
}
