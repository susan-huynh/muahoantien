import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCustomer, isWalletAdmin } from "@/lib/auth";
import { listWithdrawals, readWalletReview, type WithdrawalFilter } from "@/lib/wallet";
import { localWalletSimulationCustomer } from "@/lib/wallet-simulation";
import { ReviewControls } from "./review-controls";
import { AdminMenu } from "../admin-menu";
import { CustomerCodeLabel } from "../customer-code-label";
import { SiteHeader } from "../../site-header";

const route = "/quan-tri/rut-tien";
const tabs: Record<WithdrawalFilter, string> = { queue: "Cần xử lý", paid: "Đã chi trả", rejected: "Đã từ chối" };
const emptyTitle: Record<WithdrawalFilter, string> = {
  queue: "Không có yêu cầu cần xử lý",
  paid: "Chưa có yêu cầu đã chi trả",
  rejected: "Chưa có yêu cầu bị từ chối",
};
const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const time = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

export const metadata: Metadata = { title: "Quản trị rút tiền | Ví Vui", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

function listHref(filter: WithdrawalFilter, page = 1) {
  return `${route}?filter=${filter}${page > 1 ? `&page=${page}` : ""}`;
}

export default async function WithdrawalAdmin({ searchParams }: {
  searchParams: Promise<{ filter?: string | string[]; page?: string | string[]; review?: string | string[] }>;
}) {
  const customer = await getCustomer();
  if (!customer) redirect("/dang-nhap");
  if (!isWalletAdmin(customer.cashbackId)) notFound();

  const params = await searchParams;
  const filter = params.filter === "paid" || params.filter === "rejected" ? params.filter : "queue";
  const page = typeof params.page === "string" && /^[1-9][0-9]{0,3}$/.test(params.page) ? Number(params.page) : 1;
  const data = await listWithdrawals(filter, page).catch(() => null);
  const selected = data?.entries.find(entry => entry.id === params.review);
  const review = selected ? await readWalletReview(selected.customer_id).catch(() => null) : null;
  const simulation = Boolean(localWalletSimulationCustomer());

  return (
    <>
    <SiteHeader signedIn />
    <main className="account-main member-main admin-main wrap" id="main-content" tabIndex={-1}>
      <div className="page-toolbar">
        <h1 className="page-title">Quản trị rút tiền</h1>
        <AdminMenu active="withdrawals" />
      </div>
      {simulation && <p className="withdrawal-simulation">Chế độ mô phỏng · Chỉ hiển thị yêu cầu thử</p>}
      <section className="withdrawal-workspace" aria-label="Danh sách yêu cầu rút tiền">
        <nav className="segmented-nav" aria-label="Lọc yêu cầu rút tiền">
          {(Object.keys(tabs) as WithdrawalFilter[]).map((key) => (
            <Link key={key} href={listHref(key)} prefetch={false} aria-current={key === filter ? "page" : undefined}>{tabs[key]}</Link>
          ))}
        </nav>
        {!data ? (
          <div className="converter withdrawal-empty" role="alert">
            <h2>Chưa tải được yêu cầu rút tiền</h2>
            <a className="action secondary-action" href={listHref(filter, page)}>Tải lại danh sách</a>
          </div>
        ) : (
          <>
            {data.entries.length === 0 ? (
              <div className="converter withdrawal-empty">
                <span className="withdrawal-empty-icon" aria-hidden="true">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 8h14l2 5v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5l2-5Zm-2 5h6l1.5 2h3l1.5-2h6M8 4h8" />
                  </svg>
                </span>
                <h2>{emptyTitle[filter]}</h2>
              </div>
            ) : (
              <ul role="list" className="withdrawal-list">
                {data.entries.map((entry) => {
                  const approved = Boolean(entry.approved_at);
                  const label = entry.status === "paid" ? "Đã chi trả" : entry.status === "rejected" ? "Đã từ chối"
                    : approved ? (simulation ? "Chờ chi trả" : "Chờ chuyển khoản") : "Chờ duyệt";
                  const name = entry.customer_name || (entry.customer_id === customer.cashbackId ? customer.name?.trim() : null);
                  const expanded = entry.id === selected?.id;
                  const requestAnchor = `yeu-cau-${entry.id}`;
                  const reviewAnchor = `doi-soat-${entry.id}`;
                  return (
                    <li key={entry.id} id={requestAnchor} className="converter admin-request">
                      <div className="withdrawal-request-head">
                        <div className="withdrawal-identity">
                          <h2>{name || "Khách chưa lưu tên"}</h2>
                          <time dateTime={entry.created_at.toISOString()}>{time.format(entry.created_at)}</time>
                        </div>
                        <div className="withdrawal-value">
                          <p className="admin-amount">{money.format(BigInt(entry.amount))}</p>
                          <span className="order-status" data-status={entry.status === "paid" ? "confirmed" : entry.status}>
                            {label}{simulation && " · Mô phỏng"}
                          </span>
                        </div>
                      </div>
                      <div className="withdrawal-request-meta">
                        <CustomerCodeLabel id={entry.customer_id} href={`/quan-tri/tai-khoan?customer=${encodeURIComponent(entry.customer_id)}`} />
                        <dl className="withdrawal-reference">
                          <div><dt>Tài khoản nhận</dt><dd>•••• {entry.bank_last4}</dd></div>
                          <div><dt>Mã yêu cầu</dt><dd><code>{entry.id}</code></dd></div>
                          {entry.transfer_reference && <div><dt>Mã giao dịch</dt><dd><code>{entry.transfer_reference}</code></dd></div>}
                          {entry.resolved_at && <div><dt>Xử lý lúc</dt><dd><time dateTime={entry.resolved_at.toISOString()}>{time.format(entry.resolved_at)}</time></dd></div>}
                        </dl>
                      </div>
                      <div className="withdrawal-request-actions">
                        <Link className="guide-link withdrawal-review-link" href={expanded ? `${listHref(filter, page)}#${requestAnchor}` : `${listHref(filter, page)}&review=${encodeURIComponent(entry.id)}#${reviewAnchor}`} prefetch={false}>
                          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                            <path d={expanded ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
                          </svg>
                          {expanded ? "Ẩn đối soát ví" : "Xem đối soát ví"}
                        </Link>
                        {entry.status === "pending" && <ReviewControls key={`${entry.id}:${approved}`} id={entry.id} approved={approved} simulation={simulation} />}
                      </div>
                      {expanded && (
                        <section id={reviewAnchor} className="withdrawal-review" aria-labelledby={`${reviewAnchor}-title`}>
                          <h3 id={`${reviewAnchor}-title`}>Đối soát ví</h3>
                          {review ? (
                            <>
                              <dl className="admin-wallet-totals">
                                <div className="admin-wallet-available"><dt>Còn khả dụng</dt><dd>{money.format(BigInt(review.available))}</dd></div>
                                <div><dt>Hoàn tiền đã ghi nhận</dt><dd>{money.format(BigInt(review.total))}</dd></div>
                                <div><dt>Tổng đang giữ</dt><dd>{money.format(BigInt(review.pending))}</dd></div>
                                <div><dt>Đã chi trả</dt><dd>{money.format(BigInt(review.paid))}</dd></div>
                              </dl>
                              <div className="withdrawal-review-notes">
                                {entry.status === "pending" && <p>Yêu cầu này đang giữ <strong>{money.format(BigInt(entry.amount))}</strong>.</p>}
                                {entry.status === "pending" && <p className={review.covered ? undefined : "withdrawal-review-warning"}>{review.covered ? "Số tiền đã ghi nhận đủ để bảo đảm các khoản đã giữ và đã chi." : "Số tiền đã ghi nhận không đủ để bảo đảm các khoản đã giữ và đã chi."}</p>}
                                <p className="wallet-note">{review.checkedAt > 0 ? `Đồng bộ ví lần cuối ${time.format(review.checkedAt)}` : "Chưa có lần đồng bộ ví được ghi nhận."}</p>
                              </div>
                                {review.credits.length > 0 && (
                                  <details className="admin-review withdrawal-review-credits">
                                    <summary>Đơn đã ghi nhận gần đây, tối đa 10 đơn</summary>
                                    <ul>{review.credits.map(credit => (
                                      <li key={credit.id}><code>{credit.id}</code><strong>{money.format(BigInt(credit.amount))}</strong></li>
                                    ))}</ul>
                                  </details>
                                )}
                            </>
                          ) : <p className="error-message" role="alert">Chưa tải được số liệu đối soát ví.</p>}
                        </section>
                      )}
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
    </>
  );
}
