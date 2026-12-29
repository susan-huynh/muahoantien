import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCustomer, isWalletAdmin } from "@/lib/auth";
import { accountPageSize, listCustomerWithdrawalHistory } from "@/lib/customer-accounts";
import { shopeeHistory, shopeePageSize } from "@/lib/shopee-history";
import { customerDirectory } from "@/lib/customer-directory";
import { adminSearchTerm } from "@/lib/customer-codes";
import { customerCodeSearchTerm } from "@/lib/customer-code";
import { awaitingApproval, getAdminOrderReport, getOrderImages, orderKey, orderSource, ORDER_HISTORY_DAYS, orderStatusLabels } from "@/lib/order-history";
import { orderSyncDisabled } from "@/lib/order-sync-policy";
import { OrderRefresh } from "../../order-refresh";
import { OrderThumbnail } from "../../order-thumbnail";
import { isCustomerTrackingId } from "@/lib/tiktok-attribution";
import { readWalletReview } from "@/lib/wallet";
import { PLATFORM_NAMES } from "@/types/affiliate";
import { AdminMenu } from "../admin-menu";
import { CustomerCodeLabel } from "../customer-code-label";
import { CustomerSearch } from "../customer-search";
import { SiteHeader } from "../../site-header";

const route = "/quan-tri/tai-khoan";
const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const time = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

function pageNumber(value: string | string[] | undefined) {
  return typeof value === "string" && /^[1-9][0-9]{0,3}$/.test(value) ? Number(value) : 1;
}

export const metadata: Metadata = { title: "Quản lý tài khoản | Ví Vui", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CustomerAccounts({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await getCustomer();
  if (!admin) redirect("/dang-nhap");
  if (!isWalletAdmin(admin.cashbackId)) notFound();

  const params = await searchParams;
  const id = typeof params.customer === "string" ? customerCodeSearchTerm(params.customer.trim()) : undefined;
  if (params.customer !== undefined && (!id || !isCustomerTrackingId(id))) notFound();
  const page = pageNumber(params.page);
  const listPage = pageNumber(params.listPage);
  const search = typeof params.q === "string" ? await adminSearchTerm(params.q.trim().slice(0, 120)) : "";
  const report = await getAdminOrderReport(id).catch(() => null);
  const buyerIds = Array.from(report?.ordersByCustomer.keys() ?? []);
  const linksPage = pageNumber(params.linksPage);
  const [links, directory, wallet, history] = await Promise.all([
    id ? shopeeHistory(id, linksPage).catch(() => null) : null,
    customerDirectory(page, id ?? (isCustomerTrackingId(search) ? search : undefined),
      id || isCustomerTrackingId(search) ? "" : search, buyerIds).catch(() => null),
    id ? readWalletReview(id, false).catch(() => null) : null,
    id ? listCustomerWithdrawalHistory(id, page).catch(() => null) : null,
  ]);
  const accounts = directory?.accounts;
  const orders = id ? report?.ordersByCustomer.get(id) ?? [] : [];
  const orderPages = Math.max(1, Math.ceil(orders.length / accountPageSize));
  const ordersPage = Math.min(pageNumber(params.ordersPage), orderPages);
  const orderOffset = (ordersPage - 1) * accountPageSize;
  const visibleOrders = orders.slice(orderOffset, orderOffset + accountPageSize);
  const images = await getOrderImages(visibleOrders);
  const account = accounts?.[0];
  const incomplete = !report || report.partial || report.stale;
  if (id && accounts && !account && !orders.length && !directory.incomplete && !incomplete) notFound();
  const name = account?.name?.trim();
  const profileName = name || account?.email || "Hồ sơ khách hàng";
  const initials = name
    ? name.split(/\s+/).filter((_, index, parts) => index === 0 || index === parts.length - 1)
      .map(part => Array.from(part)[0]).join("").toLocaleUpperCase("vi")
    : account?.email?.slice(0, 1).toLocaleUpperCase("vi") || "KH";
  const hasNext = (id ? history?.length ?? 0 : accounts?.length ?? 0) > accountPageSize;
  const query: Record<string, string> = search ? { q: search } : {};
  const pageLink = (n: number, orderPage = ordersPage, linkPage = linksPage) => `${route}?${new URLSearchParams({
    ...query, ...(id ? { customer: id, listPage: String(listPage) } : {}), page: String(n),
    ...(id && linkPage > 1 ? { linksPage: String(linkPage) } : {}),
    ...(id && orderPage > 1 ? { ordersPage: String(orderPage) } : {}),
  })}`;
  const listQuery = new URLSearchParams({ ...query, ...(listPage > 1 ? { page: String(listPage) } : {}) });
  const listLink = listQuery.size ? `${route}?${listQuery}` : route;

  return (
    <>
    {!orderSyncDisabled() && <OrderRefresh />}
    <SiteHeader signedIn />
    <main className="account-main member-main admin-main wrap" id="main-content" tabIndex={-1}>
      <div className="page-toolbar">
        {id ? (
          <Link className="guide-link admin-profile-back" href={listLink}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="m12 5-7 7 7 7M5 12h14" />
            </svg>
            Danh sách tài khoản
          </Link>
        ) : <h1 className="page-title">Quản lý tài khoản</h1>}
        <AdminMenu active="accounts" />
      </div>
      {id && !account && !orders.length && (!accounts || directory?.incomplete || incomplete) ? (
        <p role="alert">Chưa thể kiểm tra hồ sơ khách hàng. Vui lòng tải lại trang.</p>
      ) : id ? (
        <>
          <section className="converter admin-profile" aria-labelledby="customer-name">
            <div className="admin-profile-identity">
              <span className="admin-profile-initials" aria-hidden="true">{initials}</span>
              <div>
                <h1 id="customer-name">{profileName}</h1>
                {name && account?.email && <p>{account.email}</p>}
                {!account?.last_login && directory?.linked.has(id) && <p>Đã tạo link · Chưa có thông tin đăng nhập</p>}
              </div>
            </div>
            <div className="admin-profile-details">
              <CustomerCodeLabel id={id} />
              <dl>
                <dt>Đăng nhập gần nhất</dt>
                <dd>{account?.last_login
                  ? <time dateTime={account.last_login.toISOString()}>{time.format(account.last_login)}</time>
                  : "Chưa ghi nhận"}</dd>
              </dl>
            </div>
          </section>
          <section className="converter admin-account-section" aria-labelledby="customer-wallet">
            <h2 id="customer-wallet">Ví hoàn tiền</h2>
            {wallet ? (
              <>
                <p className="wallet-note">
                  {wallet.simulation && "Số dư mô phỏng. "}
                  {wallet.checkedAt > 0 ? `Đồng bộ ví lần cuối ${time.format(wallet.checkedAt)}` : "Chưa ghi nhận lần đồng bộ ví."}
                </p>
                <dl className="admin-wallet-totals">
                  <div className="admin-wallet-available"><dt>Còn khả dụng</dt><dd>{money.format(BigInt(wallet.available))}</dd></div>
                  <div><dt>Hoàn tiền đã ghi nhận</dt><dd>{money.format(BigInt(wallet.total))}</dd></div>
                  <div><dt>Đang giữ</dt><dd>{money.format(BigInt(wallet.pending))}</dd></div>
                  <div><dt>Đã chi trả</dt><dd>{money.format(BigInt(wallet.paid))}</dd></div>
                </dl>
              </>
            ) : <p role="alert">Chưa tải được số dư ví. Hãy thử tải lại trang.</p>}
          </section>
          <section className="converter admin-account-section report-list" id="shopee-links" aria-labelledby="customer-links">
            <h2 id="customer-links">Lịch sử tạo link Shopee{links && " (" + links.total + ")"}</h2>
            {!links ? <p role="status">Chưa tải được lịch sử link Shopee.</p> :
              links.total === 0 ? <p>Chưa ghi nhận lần tạo link Shopee nào.</p> : (
                <>
                  <p className="wallet-note">Mỗi dòng là một lần tạo link, chưa xác nhận khách đã mua hàng.</p>
                  <div className="report-scroll">
                    <table aria-labelledby="customer-links">
                      <thead><tr><th>Thời gian tạo</th><th>Sản phẩm</th><th>SubID Shopee</th></tr></thead>
                      <tbody>{links.rows.map((row, index) => (
                        <tr key={index}>
                          <td><time dateTime={row.created_at.toISOString()}>{time.format(row.created_at)}</time></td>
                          <td><a className="guide-link" href={row.product_url} target="_blank" rel="noopener noreferrer">Xem #{row.product_url.split("/").pop()}</a></td>
                          <td><code style={{ whiteSpace: "normal", overflowWrap: "anywhere", userSelect: "all" }}>{row.sub_id}</code></td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                  {(linksPage > 1 || links.total > shopeePageSize) && (
                    <nav className="order-pagination" aria-label="Phân trang link Shopee">
                      <span>Trang {linksPage} / {Math.ceil(links.total / shopeePageSize)}</span>
                      <div>
                        {linksPage > 1 && <Link className="action secondary-action" prefetch={false} href={pageLink(page, ordersPage, linksPage - 1) + "#shopee-links"}>Trang trước</Link>}
                        {linksPage * shopeePageSize < links.total && <Link className="action secondary-action" prefetch={false} href={pageLink(page, ordersPage, linksPage + 1) + "#shopee-links"}>Trang sau</Link>}
                      </div>
                    </nav>
                  )}
                </>
              )}
          </section>
          <section className="converter admin-account-section report-list" id="purchases" aria-labelledby="customer-purchases">
            <div className="page-toolbar">
              <h2 id="customer-purchases">Lịch sử mua sắm</h2>
              <Link href={`/quan-tri?days=${ORDER_HISTORY_DAYS}&q=${id}`} prefetch={false} className="guide-link">
                Xem biểu đồ và bộ lọc
              </Link>
            </div>
            {!report ? (
              <p role="alert">Chưa tải được lịch sử mua sắm. Hãy thử tải lại trang.</p>
            ) : (
              <>
                <p className="wallet-note">
                  {report.simulation && "Dữ liệu mô phỏng · "}
                  {orders.length} đơn trong {ORDER_HISTORY_DAYS} ngày gần đây
                  {report.updatedAt !== null && ` · Cập nhật lúc ${time.format(report.updatedAt)}`}
                </p>
                {report.stale && <p role="status">Đang hiển thị báo cáo gần nhất.</p>}
                {report.partial && <p role="status">Báo cáo chưa đầy đủ. Một số đơn có thể chưa hiển thị.</p>}
                {orders.length > 0 && (
                  <div className="report-scroll">
                    <table aria-labelledby="customer-purchases">
                      <thead>
                        <tr>
                          <th>Ảnh</th><th>Ngày đặt</th><th>Mã đơn</th><th>Sàn</th><th>Trạng thái</th><th>Tiền hoàn</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleOrders.map(order => (
                          <tr key={orderKey(order)}>
                            <td><OrderThumbnail image={images.get(orderKey(order))} name={order.productName} /></td>
                            <td>{order.date ? <time dateTime={order.date}>{order.date.split("-").reverse().join("/")}</time> : "—"}</td>
                            <td><code>{order.id}</code></td>
                            <td>{PLATFORM_NAMES[order.platform]}{orderSource(order) && <small>{orderSource(order)}</small>}</td>
                            <td><span className="order-status" data-status={order.status}>{orderStatusLabels[order.status]}</span></td>
                            <td>{awaitingApproval(order.status) && <small>Dự kiến</small>}{order.cashback === null ? "Đang cập nhật" : money.format(order.cashback)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {orderPages > 1 && (
                  <nav className="order-pagination" aria-label="Phân trang lịch sử mua sắm">
                    <span>Trang {ordersPage} / {orderPages}</span>
                    <div>
                      {ordersPage > 1 && <Link className="action secondary-action" prefetch={false}
                        href={`${pageLink(page, ordersPage - 1)}#purchases`}>Trang trước</Link>}
                      {ordersPage < orderPages && <Link className="action secondary-action" prefetch={false}
                        href={`${pageLink(page, ordersPage + 1)}#purchases`}>Trang sau</Link>}
                    </div>
                  </nav>
                )}
              </>
            )}
          </section>
          <section className="converter admin-account-section" id="withdrawals" aria-labelledby="customer-history">
            <h2 id="customer-history">Lịch sử rút tiền</h2>
            {!history ? <p role="alert">Chưa tải được lịch sử. Hãy thử tải lại trang.</p> : history.length === 0 ? <p>Không có yêu cầu rút tiền trên trang này.</p> : (
              <ul className="admin-account-list admin-withdrawal-history">
                {history.slice(0, accountPageSize).map(entry => (
                  <li key={entry.id}>
                    <div className="admin-history-reference">
                      <time dateTime={entry.created_at.toISOString()}>{time.format(entry.created_at)}</time>
                      <p>Mã yêu cầu <code>{entry.id}</code></p>
                    </div>
                    <div className="admin-history-result">
                      <strong className="admin-amount">{money.format(BigInt(entry.amount))}</strong>
                      <span className="order-status" data-status={entry.status === "paid" ? "confirmed" : entry.status}>
                        {entry.status === "paid" ? "Đã chi trả" : entry.status === "rejected" ? "Đã từ chối" : entry.approved_at ? "Chờ chuyển khoản" : "Chờ duyệt"}{entry.simulation && " · Mô phỏng"}
                      </span>
                    </div>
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
              <label htmlFor="customer-search">Tìm theo tên, email, mã khách hàng, SubID Shopee hoặc mã theo dõi TikTok</label>
              <CustomerSearch query={search} directory />
            </div>
            <button className="action secondary-action" type="submit">Tìm kiếm</button>
            {search && <Link className="guide-link" href={route}>Xóa bộ lọc</Link>}
          </form>
          <p className="wallet-note" role="status">
            {!report ? "Chưa tải được số đơn theo tài khoản." : <>
              Số đơn trong {ORDER_HISTORY_DAYS} ngày gần đây
              {report.updatedAt !== null && ` · Cập nhật lúc ${time.format(report.updatedAt)}`}
              {report.stale && " · Đang dùng báo cáo gần nhất"}
              {report.partial && " · Báo cáo chưa đầy đủ"}
            </>}
          </p>
          {directory?.incomplete && <p className="wallet-note" role="status">Danh sách khách đã tạo link có thể chưa đầy đủ.</p>}
          {!accounts ? (
            <div className="account-list-feedback">
              <p role="alert">Chưa tải được danh sách tài khoản.</p>
              <a className="action secondary-action" href={pageLink(page)}>Tải lại danh sách</a>
            </div>
          ) : accounts.length === 0 ? (
            <div className="account-list-feedback">
              <p>{search ? "Không tìm thấy khách hàng phù hợp." : "Chưa có tài khoản được ghi nhận trên trang này."}</p>
              {search && <p className="wallet-note">Thử tìm theo một phần tên, email hoặc mã khách hàng.</p>}
            </div>
          ) : (
            <ul className="admin-account-list admin-customer-directory">
              {accounts.slice(0, accountPageSize).map(entry => (
                <li key={entry.id}>
                  <div>
                    <Link className="guide-link admin-customer-link" href={`${route}?${new URLSearchParams({ customer: entry.id, ...query, listPage: String(page) })}`}>{entry.name || entry.email || "Xem hồ sơ khách hàng"}</Link>
                    {entry.name && entry.email && <p>{entry.email}</p>}
                    {!entry.last_login && directory?.linked.has(entry.id) && <p>Đã tạo link · Chưa có thông tin đăng nhập</p>}
                    <Link className="guide-link" prefetch={false}
                      href={`${route}?${new URLSearchParams({ customer: entry.id, ...query, listPage: String(page) })}#purchases`}>
                      Lịch sử mua sắm{report && (!incomplete || report.ordersByCustomer.has(entry.id)) && ` (${report.ordersByCustomer.get(entry.id)?.length ?? 0})`}
                    </Link>
                  </div>
                  <CustomerCodeLabel id={entry.id} />
                  <dl className="admin-customer-login">
                    <dt>Đăng nhập gần nhất</dt>
                    <dd>{entry.last_login ? <time dateTime={entry.last_login.toISOString()}>{time.format(entry.last_login)}</time> : "Chưa ghi nhận"}</dd>
                  </dl>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {(page > 1 || hasNext) && (
        <nav className="order-pagination" aria-label={id ? "Phân trang lịch sử rút tiền" : "Phân trang danh sách tài khoản"}>
          <span>Trang {page}</span>
          <div>
            {page > 1 && <Link className="action secondary-action" href={pageLink(page - 1) + (id ? "#withdrawals" : "")}>Trang trước</Link>}
            {hasNext && <Link className="action secondary-action" href={pageLink(page + 1) + (id ? "#withdrawals" : "")}>Trang sau</Link>}
          </div>
        </nav>
      )}
    </main>
    </>
  );
}
