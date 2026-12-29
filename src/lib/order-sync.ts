import { orderReportSource, refreshDemoOrderHistory } from "./order-history";
import { syncWalletOrders } from "./wallet";
import { warmCustomerDirectory } from "./customer-directory";
import { orderSyncDisabled } from "./order-sync-policy";

const runtime = globalThis as typeof globalThis & { mhtOrderSyncStarted?: boolean };

export function startOrderSync() {
  const source = orderReportSource();
  const setting = process.env.ORDER_SYNC_INTERVAL_SECONDS?.trim();
  if (!source || runtime.mhtOrderSyncStarted || orderSyncDisabled()) return;

  const minimum = source === "demo" ? 10 : 120;
  const configured = Number(setting);
  const seconds = Number.isInteger(configured) && configured >= minimum && configured <= 86_400
    ? configured : source === "demo" ? 30 : 900;
  runtime.mhtOrderSyncStarted = true;

  async function run() {
    try {
      const complete = source === "demo" ? await refreshDemoOrderHistory() : await syncWalletOrders();
      if (!complete) console.warn("[order-sync] No complete order update applied; retrying on the next interval.");
      else console.info(`[order-sync] ${source === "demo" ? "Demo" : "Live"} orders updated`, new Date().toISOString());
    } catch {
      console.warn("[order-sync] Order update failed; retrying on the next interval.");
    } finally {
      setTimeout(run, seconds * 1000).unref();
    }
  }

  // Let the server finish starting before making provider or database requests.
  setTimeout(run, 0).unref();
  if (source === "live") {
    setTimeout(() => {
      void warmCustomerDirectory().catch(() => console.warn("[customer-directory] Initial lookup unavailable"));
    }, 0).unref();
  }
}
