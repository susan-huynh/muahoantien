import { accountPageSize, listCustomerAccounts, orderCustomers } from "./customer-accounts";
import { createOrderReportCache } from "./order-report-cache";
import { rioConfig, rioLinkCustomers } from "./riohub";

type LinkDirectory = { ids: Set<string>; partial: boolean };
const runtime = globalThis as typeof globalThis & {
  mhtLinkDirectory?: ReturnType<typeof createOrderReportCache<LinkDirectory>>;
};
const cache = runtime.mhtLinkDirectory ??= createOrderReportCache<LinkDirectory>(5 * 60_000);

async function linkedCustomers() {
  const config = rioConfig();
  if (!config || process.env.MOCK_MODE?.trim().toLowerCase() !== "false") {
    return { ids: new Set<string>(), incomplete: false };
  }
  const latest = await cache.refresh(async () => ({ ids: await rioLinkCustomers(config), partial: false }));
  const { report, stale } = cache.display(latest);
  return { ids: report?.ids ?? new Set<string>(), incomplete: stale || !report };
}

export async function customerDirectory(page: number, id?: string, search = "", buyers: string[] = []) {
  const { ids, incomplete } = await linkedCustomers();
  const extra = [...new Set([...buyers, ...ids])];
  const accounts = await listCustomerAccounts(page, id, search, extra);
  return { accounts, linked: ids, incomplete };
}

// Warm the same lookup used by admin. Log totals only, never IDs or personal details.
export async function warmCustomerDirectory() {
  const { ids, incomplete } = await linkedCustomers();
  if (incomplete) throw new Error("Link directory unavailable");
  if (!ids.size) return;
  const accounts = await listCustomerAccounts(1, undefined, "", [...ids]);
  if (!accounts) throw new Error("Account directory unavailable");
  const profiles = accounts.length > accountPageSize
    ? await orderCustomers([...ids])
    : accounts.filter(row => ids.has(row.id) && row.last_login);
  console.info(`[customer-directory] verified=${ids.size} registered=${profiles.length} fallback=${ids.size - profiles.length}`);
}
