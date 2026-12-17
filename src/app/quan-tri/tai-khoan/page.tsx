import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCustomer, isWalletAdmin } from "@/lib/auth";
import { accountPageSize, listCustomerAccounts, listCustomerWithdrawalHistory } from "@/lib/customer-accounts";
import { isCustomerTrackingId } from "@/lib/tiktok-attribution";
import { readWalletReview } from "@/lib/wallet";
import { AdminMenu } from "../admin-menu";

const route = "/quan-tri/tai-khoan";
const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const time = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export const metadata: Metadata = { title: "Quản lý tài khoản | Mua Hoàn Tiền", robots: { index: false, follow: false } };

export default async function CustomerAccounts({ searchParams }: {
  searchParams: Promise<{ customer?: string | string[]; page?: string | string[]; listPage?: string | string[]; q?: string | string[] }>;
}) {
  const admin = await getCustomer();
  if (!admin) redirect("/dang-nhap");
  if (!isWalletAdmin(admin.cashbackId)) notFound();

  const params = await searchParams;
  const id = typeof params.customer === "string" ? params.customer : undefined;
  if (params.customer !== undefined && (!id || !isCustomerTrackingId(id))) notFound();
  const page = typeof params.page === "string" && /^[1-9][0-9]{0,3}$/.test(params.page) ? Number(params.page) : 1;
  const listPage = typeof params.listPage === "string" && /^[1-9][0-9]{0,3}$/.test(params.listPage) ? Number(params.listPage) : 1;
  const search = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const [accounts, wallet, history] = await Promise.all([
    listCustomerAccounts(page, id, id ? "" : search).catch(() => null),
    id ? readWalletReview(id, false).catch(() => null) : null,
    id ? listCustomerWithdrawalHistory(id, page).catch(() => null) : null,
  ]);
  const account = accounts?.[0];
  if (id && accounts && !account) notFound();
  const hasNext = (id ? history?.length ?? 0 : accounts?.length ?? 0) > accountPageSize;
  const query: Record<string, string> = search ? { q: search } : {};
  const pageLink = (n: number) => `${route}?${new URLSearchParams({
    ...query, ...(id ? { customer: id, listPage: String(listPage) } : {}), page: String(n),
  })}`;
  const listQuery = new URLSearchParams({ ...query, ...(listPage > 1 ? { page: String(listPage) } : {}) });
  const listLink = listQuery.size ? `${route}?${listQuery}` : route;

  return (
    <main className="account-main member-main admin-main wrap">
      <AdminMenu active="accounts" />
      <h1>{id ? "Hồ sơ khách hàng" : "Quản lý tài khoản"}</h1>
      {id ? (
        <>
          <Link className="guide-link account-back" href={listLink}>Về danh sách tài khoản</Link>
          <section className="converter admin-account-section" aria-labelledby="customer-wallet">
            <h2 id="customer-wallet">{account?.name || account?.email || "Tài khoản khách hàng"}</h2>
            {account?.name && account.email && <p>{account.email}</p>}
            <p>Mã khách hàng <code>{id}</code></p>
            <p>{account?.last_login ? `Đăng nhập gần nhất ${time.format(account.last_login)}` : "Chưa ghi nhận lần đăng nhập."}</p>
            {wallet ? (
              <>
              <p className="wallet-note">
                {wallet.simulation && "Số dư mô phỏng. "}
                {wallet.checkedAt > 0 ? `Đồng bộ ví lần cuối ${time.format(wallet.checkedAt)}` : "Chưa ghi nhận lần đồng bộ ví."}
              </p>
              <dl className="admin-wallet-totals">
                <div><dt>Còn khả dụng</dt><dd className="admin-amount">{money.format(BigInt(wallet.available))}</dd></div>
                <div><dt>Hoàn tiền đã ghi nhận</dt><dd>{money.format(BigInt(wallet.total))}</dd></div>
                <div><dt>Đang giữ</dt><dd>{money.format(BigInt(wallet.pending))}</dd></div>
                <div><dt>Đã chi trả</dt><dd>{money.format(BigInt(wallet.paid))}</dd></div>
              </dl>
              </>
            ) : <p role="alert">Chưa tải được số dư ví. Hãy thử tải lại trang.</p>}
          </section>
          <section className="converter admin-account-section" aria-labelledby="customer-history">
            <h2 id="customer-history">Lịch sử rút tiền</h2>
            {!history ? <p role="alert">Chưa tải được lịch sử. Hãy thử tải lại trang.</p> : history.length === 0 ? <p>Không có yêu cầu rút tiền trên trang này.</p> : (
              <ul className="admin-account-list">
                {history.slice(0, accountPageSize).map(entry => (
                  <li key={entry.id}>
                    <strong>{money.format(BigInt(entry.amount))}</strong>
                    <span>{entry.status === "paid" ? "Đã chi trả" : entry.status === "rejected" ? "Đã từ chối" : entry.approved_at ? "Chờ chuyển khoản" : "Chờ duyệt"}{entry.simulation && " · Mô phỏng"}</span>
                    <time dateTime={entry.created_at.toISOString()}>{time.format(entry.created_at)}</time>
                    <code>{entry.id}</code>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : (
        <section className="converter admin-account-section" aria-label="Danh sách tài khoản">
          <form action={route} role="search" className="admin-account-search">
            <div className="withdraw-field">
              <label htmlFor="customer-search">Tìm theo tên, email hoặc mã khách hàng</label>
              <input id="customer-search" type="search" name="q" defaultValue={search} maxLength={120} />
            </div>
            <button className="action secondary-action" type="submit">Tìm kiếm</button>
            {search && <Link className="guide-link" href={route}>Xóa bộ lọc</Link>}
          </form>
          {!accounts ? <p role="alert">Chưa tải được danh sách tài khoản. Hãy thử tải lại trang.</p> : accounts.length === 0 ? <p>{search ? "Không tìm thấy khách hàng phù hợp." : "Chưa có tài khoản được ghi nhận trên trang này."}</p> : (
            <ul className="admin-account-list">
              {accounts.slice(0, accountPageSize).map(entry => (
                <li key={entry.id}>
                  <Link className="guide-link admin-customer-link" href={`${route}?${new URLSearchParams({ customer: entry.id, ...query, listPage: String(page) })}`}>{entry.name || entry.email || entry.id}</Link>
                  {entry.name && entry.email && <span>{entry.email}</span>}
                  {(entry.name || entry.email) && <code>{entry.id}</code>}
                  <span>{entry.last_login ? `Đăng nhập gần nhất ${time.format(entry.last_login)}` : "Chưa ghi nhận lần đăng nhập."}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {(page > 1 || hasNext) && (
        <nav className="order-pagination" aria-label="Phân trang">
          <span>Trang {page}</span>
          <div>
            {page > 1 && <Link className="action secondary-action" href={pageLink(page - 1)}>Trang trước</Link>}
            {hasNext && <Link className="action secondary-action" href={pageLink(page + 1)}>Trang sau</Link>}
          </div>
        </nav>
      )}
    </main>
  );
}
