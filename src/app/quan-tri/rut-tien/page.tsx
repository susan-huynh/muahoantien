import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCustomer, isWalletAdmin } from "@/lib/auth";
import { listWithdrawals, type WithdrawalFilter } from "@/lib/wallet";
import { localWalletSimulationCustomer } from "@/lib/wallet-simulation";
import { ReviewControls } from "./review-controls";

const route = "/quan-tri/rut-tien";
const tabs: Record<WithdrawalFilter, string> = { queue: "Cần xử lý", paid: "Đã chi trả", rejected: "Đã từ chối" };
const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const time = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export const metadata: Metadata = { title: "Quản trị rút tiền | Mua Hoàn Tiền", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function listHref(filter: WithdrawalFilter, page = 1) {
  return `${route}?filter=${filter}${page > 1 ? `&page=${page}` : ""}`;
}

export default async function WithdrawalAdmin({ searchParams }: {
  searchParams: Promise<{ filter?: string | string[]; page?: string | string[] }>;
}) {
  const customer = await getCustomer();
  if (!customer) redirect("/dang-nhap");
  if (!isWalletAdmin(customer.cashbackId)) notFound();

  const params = await searchParams;
  const filter = params.filter === "paid" || params.filter === "rejected" ? params.filter : "queue";
  const page = typeof params.page === "string" && /^[1-9][0-9]{0,3}$/.test(params.page) ? Number(params.page) : 1;
  const data = await listWithdrawals(filter, page).catch(() => null);
  const simulation = Boolean(localWalletSimulationCustomer());

  return (
    <main className="account-main member-main admin-main wrap">
      <Link className="guide-link account-back" href="/dang-nhap">Về Tài khoản</Link>
      <h1>Quản trị rút tiền</h1>
      {simulation && <p className="wallet-note">Chế độ mô phỏng trên localhost. Trang chỉ hiển thị yêu cầu thử.</p>}
      <section className="converter" aria-label="Danh sách yêu cầu rút tiền">
        <nav className="admin-tabs" aria-label="Lọc yêu cầu rút tiền">
          {(Object.keys(tabs) as WithdrawalFilter[]).map((key) => (
            <Link key={key} href={listHref(key)} prefetch={false} aria-current={key === filter ? "page" : undefined}>{tabs[key]}</Link>
          ))}
        </nav>
        {!data ? <p className="order-state" role="alert">Chưa tải được yêu cầu rút tiền. Hãy thử tải lại trang.</p> : (
          <>
            {data.entries.length === 0 ? <p className="order-state">Chưa có yêu cầu trong mục này.</p> : (
              <ul role="list" className="admin-list">
                {data.entries.map((entry) => {
                  const approved = Boolean(entry.approved_at);
                  const label = entry.status === "paid" ? "Đã chi trả" : entry.status === "rejected" ? "Đã từ chối"
                    : approved ? (simulation ? "Chờ chi trả" : "Chờ chuyển khoản") : "Chờ duyệt";
                  const name = entry.customer_name || (entry.customer_id === customer.cashbackId ? customer.name?.trim() : null);
                  return (
                    <li key={entry.id} className="admin-request">
                      <div className="admin-request-meta">
                        <p className="admin-amount">{money.format(BigInt(entry.amount))}</p>
                        <p><time dateTime={entry.created_at.toISOString()}>{time.format(entry.created_at)}</time></p>
                        <p>Mã yêu cầu <code>{entry.id}</code></p>
                        <p>Khách {name || "chưa lưu tên"} · TK •••• {entry.bank_last4}</p>
                        <span className="order-status" data-status={entry.status === "paid" || approved && entry.status === "pending" ? "confirmed" : entry.status}>
                          {label}{simulation && " · Mô phỏng"}
                        </span>
                        {entry.transfer_reference && <p>Mã giao dịch <code>{entry.transfer_reference}</code></p>}
                        {entry.resolved_at && <p>Xử lý lúc {time.format(entry.resolved_at)}</p>}
                      </div>
                      {entry.status === "pending" && <ReviewControls key={`${entry.id}:${approved}`} id={entry.id} approved={approved} simulation={simulation} />}
                    </li>
                  );
                })}
              </ul>
            )}
            {(page > 1 || data.hasNext) && (
              <nav className="order-pagination" aria-label="Trang yêu cầu rút tiền">
                <span>Trang {page}</span>
                <div>
                  {page > 1 && <Link className="action secondary-action" prefetch={false} href={listHref(filter, page - 1)}>Trang trước</Link>}
                  {data.hasNext && <Link className="action secondary-action" prefetch={false} href={listHref(filter, page + 1)}>Trang sau</Link>}
                </div>
              </nav>
            )}
          </>
        )}
      </section>
    </main>
  );
}
