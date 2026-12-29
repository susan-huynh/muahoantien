import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCustomer, isWalletAdmin } from "@/lib/auth";
import { awaitingApproval, getOrderImages, getOrderReport, orderKey, orderSource, orderStatusLabels as statuses } from "@/lib/order-history";
import { orderReportMode, OrderReportMode } from "../order-report-mode";
import { OrderRefresh } from "../order-refresh";
import { OrderThumbnail } from "../order-thumbnail";
import { orderCustomers } from "@/lib/customer-accounts";
import { adminSearchTerm, displayCustomerCode } from "@/lib/customer-codes";
import { customerDirectory } from "@/lib/customer-directory";
import { isCustomerTrackingId } from "@/lib/tiktok-attribution";
import { PLATFORM_NAMES, type Platform } from "@/types/affiliate";
import { SiteHeader } from "../site-header";
import { AdminMenu } from "./admin-menu";
import { CustomerSearch } from "./customer-search";

export const metadata = { title: "Tổng quan quản trị | Ví Vui", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const colors = { shopee: "#df562b", lazada: "#6859bd", tiktok: "#137a68" };
const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const localDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
const dayLabel = (day: string) => day.slice(5).split("-").reverse().join("/");
const pageSize = 15;

export default async function Dashboard({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await getCustomer();
  if (!admin) redirect("/dang-nhap");
  if (!isWalletAdmin(admin.cashbackId)) notFound();

  const params = await searchParams;
  const days = params.days === "7" ? 7 : params.days === "90" ? 90 : 30;
  const query = typeof params.q === "string" ? await adminSearchTerm(params.q.trim().slice(0, 120)) : "";
  const search = query.toLowerCase();
  const status = typeof params.status === "string" && Object.hasOwn(statuses, params.status) ? params.status : "";
  const platform = typeof params.platform === "string" && Object.hasOwn(PLATFORM_NAMES, params.platform) ? params.platform : "";
  const { manual, storedOnly, reading } = orderReportMode(params.rio === "1");
  const [report, directory] = await Promise.all([
    getOrderReport(undefined, storedOnly).catch(() => null),
    isCustomerTrackingId(search) ? customerDirectory(1, search).catch(() => null) : null,
  ]);
  const match = directory?.accounts?.find(account => account.id === search);
  const now = new Date().getTime();
  const dates = Array.from({ length: days }, (_, index) => localDate.format(now - (days - index - 1) * 86400000));
  const daily = new Map(dates.map(date => [date, 0]));
  const rows = Array.from(report?.ordersByCustomer ?? []).flatMap(([customer, orders]) =>
    orders.filter(order => (order.date ? daily.has(order.date) : days === 90)
      && (!platform || order.platform === platform) && (!status || order.status === status))
      .map(order => ({ ...order, customer })));
  const profiles = await orderCustomers([...new Set(rows.map(row => row.customer))]).catch(() => null);
  const people = new Map(profiles?.map(person => [person.id, person]));
  const orders = rows.filter(row => {
    const person = people.get(row.customer);
    return !search || [row.id, row.customer, person?.name, person?.email].some(value => value?.toLowerCase().includes(search));
  }).sort((a,b) => (b.date ?? "").localeCompare(a.date ?? "") || b.id.localeCompare(a.id));
  let confirmed = 0;
  let pending = 0;
  let missingEstimate = 0;
  const counts = { shopee: 0, lazada: 0, tiktok: 0 };
  for (const order of orders) {
    counts[order.platform]++;
    if (order.date) daily.set(order.date, (daily.get(order.date) ?? 0) + 1);
    if (order.status === "confirmed") confirmed += order.cashback ?? 0;
    if (awaitingApproval(order.status)) {
      if (order.cashback === null) missingEstimate++;
      else pending += order.cashback;
    }
  }
  const peak = Math.max(1, ...daily.values());
  const pages = Math.max(1, Math.ceil(orders.length / pageSize));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(params.page)) || 1));
  const visibleOrders = orders.slice((page - 1) * pageSize, page * pageSize);
  const images = await getOrderImages(visibleOrders);
  const href = (n: number, live = reading) => "/quan-tri?" + new URLSearchParams({ ...(live ? { rio: "1" } : {}), days: String(days), q: query, platform, status, page: String(n) }) + "#orders";
  const share = (n: number) => orders.length ? n * 100 / orders.length + "%" : "0%";

  return <>
    {!manual && <OrderRefresh />}
    <SiteHeader signedIn />
    <main id="main-content" className="wrap member-main account-main dashboard">
      <div className="page-toolbar">
        <h1 className="page-title">Tổng quan đơn hàng</h1>
        <AdminMenu active="overview" />
      </div>
      {manual && <OrderReportMode reading={reading} href={href(1, !reading).split("#")[0]} />}
      <form className="report-filter" action="/quan-tri">
        {reading && <input type="hidden" name="rio" value="1" />}
        <CustomerSearch query={query} />
        <select name="days" aria-label="Thời gian" defaultValue={days}>
          {[7,30,90].map(n => <option value={n} key={n}>{n} ngày qua</option>)}
        </select>
        <select name="platform" aria-label="Sàn" defaultValue={platform}>
          <option value="">Tất cả sàn</option>
          {Object.entries(PLATFORM_NAMES).map(([id,name]) => <option value={id} key={id}>{name}</option>)}
        </select>
        <select name="status" aria-label="Trạng thái" defaultValue={status}>
          <option value="">Mọi trạng thái</option>
          {Object.entries(statuses).map(([id,name]) => <option value={id} key={id}>{name}</option>)}
        </select>
        <button className="action primary-action">Lọc đơn</button>
        <Link className="guide-link" href="/quan-tri">Đặt lại</Link>
      </form>
      {match ? (
        <p className="wallet-note">
          <Link className="guide-link" href={`/quan-tri/tai-khoan?customer=${match.id}`} prefetch={false}>
            Xem hồ sơ {match.name || match.email || await displayCustomerCode(match.id)}
          </Link>
          {report && !orders.length && " · Không có đơn phù hợp với bộ lọc hiện tại."}
        </p>
      ) : query && !orders.length ? (
        <p className="wallet-note">
          <Link className="guide-link" href={"/quan-tri/tai-khoan?" + new URLSearchParams({ q: query })}>
            Tìm trong danh sách tài khoản, kể cả khách chưa có đơn
          </Link>
        </p>
      ) : null}
      {!report ? <p role="status">Chưa tải được báo cáo đơn hàng. Vui lòng thử lại sau.</p> : <>
        <p className="report-time">
          {report.simulation && "Dữ liệu mô phỏng · "}
          {!storedOnly && report.partial && "Báo cáo chưa đầy đủ · "}
          {report.stale && "Đang dùng báo cáo gần nhất · "}
          {report.updatedAt && "Cập nhật " + new Date(report.updatedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
          {!profiles && " · Chưa tải được tên và email khách hàng"}
        </p>
        <dl className="report-stats">
          <div><dt>Đơn hàng</dt><dd>{orders.length.toLocaleString("vi-VN")}</dd></div>
          <div><dt>Khách có đơn</dt><dd>{new Set(orders.map(order => order.customer)).size}</dd></div>
          <div><dt>Tiền hoàn đã duyệt</dt><dd>{currency.format(confirmed)}</dd></div>
          <div><dt>Hoàn dự kiến chờ duyệt</dt><dd>{currency.format(pending)}</dd>
            {missingEstimate > 0 && <small>Chưa tính {missingEstimate} đơn đang cập nhật hoa hồng</small>}
          </div>
        </dl>
        <div className="report-charts">
          <section className="converter">
            <h2>Đơn theo ngày</h2>
            <p className="report-time">Cao nhất trong ngày · {Math.max(0, ...daily.values())} đơn</p>
            <div className="daily-chart">
              {dates.map(date => {
                const count = daily.get(date) ?? 0;
                return <div key={date} title={dayLabel(date) + " · " + count + " đơn"}>
                  <span style={{height: count * 100 / peak + "%"}} />
                  <small className={days > 7 ? "sr-only" : ""}><span className="sr-only">{dayLabel(date)} · </span>{count}</small>
                </div>;
              })}
            </div>
            <div className="chart-ticks">{dates.filter((_,i) => i === 0 || i === days-1 || i === Math.floor(days/2))
              .map(date => <span key={date}>{dayLabel(date)}</span>)}</div>
          </section>
          <section className="converter">
            <h2>Tỷ trọng theo sàn</h2>
            <div className="platform-breakdown">
              <div aria-hidden="true" className="report-ring" style={{background: orders.length ?
                `conic-gradient(${colors.shopee} ${share(counts.shopee)}, ${colors.lazada} 0 ${share(counts.shopee + counts.lazada)}, ${colors.tiktok} 0)` : "var(--line)"}}>
                <b>{orders.length}</b>
              </div>
              <ul>{(Object.keys(counts) as Platform[]).map(id => <li key={id}>
                <i style={{background: colors[id]}} />{PLATFORM_NAMES[id]} <b>{counts[id]} · {orders.length ? Math.round(counts[id] * 100 / orders.length) : 0}%</b>
              </li>)}</ul>
            </div>
          </section>
        </div>
        <section className="converter report-list" id="orders">
          <h2>Chi tiết đơn hàng</h2>
          {!orders.length ? <p>Không có đơn hàng phù hợp.</p> :
          <div className="report-scroll">
            <table>
              <thead><tr>{["Ảnh","Ngày đặt","Mã đơn","Khách hàng","Sàn","Trạng thái","Tiền hoàn"].map(text => <th key={text}>{text}</th>)}</tr></thead>
              <tbody>{visibleOrders.map(order => {
                const person = people.get(order.customer);
                const source = orderSource(order);
                return <tr key={orderKey(order)}>
                  <td><OrderThumbnail image={images.get(orderKey(order))} name={order.productName} /></td>
                  <td>{order.date?.split("-").reverse().join("/") ?? "—"}</td><td>{order.id}</td>
                  <td><Link className="guide-link" prefetch={false} href={"/quan-tri/tai-khoan?customer=" + order.customer + (reading ? "&rio=1" : "") + "#purchases"}>
                    {person?.name || person?.email || order.customer}</Link>
                    {person?.name && <small>{person.email}</small>}</td>
                  <td>{PLATFORM_NAMES[order.platform]}{source && <small>{source}</small>}</td>
                  <td><span className="order-status" data-status={order.status}>{statuses[order.status]}</span></td>
                  <td>{awaitingApproval(order.status) && <small>Dự kiến</small>}{order.cashback === null ? "Đang cập nhật" : currency.format(order.cashback)}</td>
                </tr>;
              })}</tbody>
            </table>
          </div>}
          {pages > 1 && <nav className="order-pagination">
            {page > 1 && <Link href={href(page-1)}>Trang trước</Link>}
            <span>Trang {page} / {pages}</span>
            {page < pages && <Link href={href(page+1)}>Trang sau</Link>}
          </nav>}
        </section>
      </>}
    </main>
  </>;
}
