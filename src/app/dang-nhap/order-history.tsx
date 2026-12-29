import Link from "next/link";
import { awaitingApproval, getOrderHistory, getOrderImages, orderKey, ORDER_HISTORY_DAYS, orderSource, orderStatusLabels } from "@/lib/order-history";
import { PLATFORM_NAMES } from "@/types/affiliate";
import { OrderThumbnail } from "../order-thumbnail";
import { OrderReportMode, orderReportMode } from "../order-report-mode";

const PAGE_SIZE = 12;
const DAY_MS = 86_400_000;
const monthParts = new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" });
const dateLabel = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const updatedLabel = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
});
const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

function monthStart(timestamp: number) {
  const parts = monthParts.formatToParts(timestamp);
  const year = Number(parts.find(({ type }) => type === "year")?.value);
  const month = Number(parts.find(({ type }) => type === "month")?.value);
  return new Date(Date.UTC(year, month - 1, 1));
}

function historyMonths() {
  const now = Date.now();
  const oldest = monthStart(now - ORDER_HISTORY_DAYS * DAY_MS);
  const options = [];
  for (const month = monthStart(now); month >= oldest; month.setUTCMonth(month.getUTCMonth() - 1)) {
    options.push({ value: month.toISOString().slice(0, 7), label: `Tháng ${month.getUTCMonth() + 1}/${month.getUTCFullYear()}` });
  }
  return options;
}

function pageHref(page: number, month?: string, reading = false) {
  const params = new URLSearchParams();
  if (reading) params.set("rio", "1");
  if (month) params.set("ordersMonth", month);
  if (page > 1) params.set("ordersPage", String(page));
  return `/dang-nhap${params.size ? `?${params}` : ""}#lich-su-don`;
}

export async function OrderHistory({ customerId, requestedPage, requestedMonth, manualReport }: {
  manualReport: boolean;
  customerId: string;
  requestedPage: number;
  requestedMonth?: string;
}) {
  const { storedOnly, manual, reading } = orderReportMode(manualReport);
  const history = await getOrderHistory(customerId, storedOnly);
  const months = historyMonths();
  const selectedMonth = months.find(({ value }) => value === requestedMonth);

  const mode = manual && <OrderReportMode reading={reading} href={pageHref(1, selectedMonth?.value, !reading)} />;
  if (history.kind === "unavailable") {
    return (
      <div className="order-state">
        {mode}
        <p role="status">Chưa tải được lịch sử đơn hàng. Vui lòng thử lại sau.</p>
        <form action="/dang-nhap#lich-su-don" method="get">
          {reading && <input type="hidden" name="rio" value="1" />}
          {selectedMonth && <input type="hidden" name="ordersMonth" value={selectedMonth.value} />}
          <button type="submit" className="action secondary-action">Thử lại</button>
        </form>
      </div>
    );
  }

  const filteredOrders = selectedMonth
    ? history.orders.filter(({ date }) => date?.slice(0, 7) === selectedMonth.value)
    : history.orders;
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const offset = (page - 1) * PAGE_SIZE;
  const orders = filteredOrders.slice(offset, offset + PAGE_SIZE);
  const images = storedOnly ? new Map<string, string>() : await getOrderImages(orders);

  return (
    <>
      {mode}
      {!storedOnly && <p className="order-footnote">
        {history.updatedAt === null ? "Chưa có lần đồng bộ đầy đủ." : (
          <>Cập nhật{history.simulation ? " mô phỏng" : ""} lần cuối lúc <time dateTime={new Date(history.updatedAt).toISOString()}>{updatedLabel.format(history.updatedAt)}</time>.</>
        )}
      </p>}
      <form action="/dang-nhap#lich-su-don" method="get" className="order-month-filter">
        {reading && <input type="hidden" name="rio" value="1" />}
        <label htmlFor="orders-month">Tháng đặt hàng</label>
        <select id="orders-month" name="ordersMonth" key={selectedMonth?.value ?? "all"} defaultValue={selectedMonth?.value ?? ""}>
          <option value="">Tất cả các tháng</option>
          {months.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button type="submit" className="action secondary-action">Xem đơn</button>
      </form>
      {history.stale && (
        <p className="order-state order-notice" role="status">Đang hiển thị đơn từ lần đồng bộ thành công gần nhất.</p>
      )}
      {history.partial && !storedOnly && (
        <p className="order-state order-notice" role="status">Lịch sử đơn hàng đang cập nhật. Một số đơn có thể chưa hiển thị.</p>
      )}
      {orders.length ? (
        <>
          <ul className="order-list" role="list" aria-label="Đơn hàng gắn với tài khoản">
            {orders.map((order) => {
              const key = orderKey(order);
              const source = orderSource(order);
              return (
                <li key={key} className="order-line">
                  <OrderThumbnail image={images.get(key)} name={order.productName} />
                  <div className="order-info">
                    <p className="order-platform">{PLATFORM_NAMES[order.platform]}{source && order.merchant !== "archive" ? " · " + source : ""}</p>
                    {order.productName && <p className="order-product-name" title={order.productName}>{order.productName}</p>}
                    <p><span className="sr-only">Mã đơn </span><code>{order.id}</code></p>
                    {order.date && <time dateTime={order.date}>{dateLabel.format(new Date(order.date))}</time>}
                    <p><span className="order-status" data-status={order.status}>{orderStatusLabels[order.status]}</span></p>
                  </div>
                  <dl className="order-cashback">
                    <dt>{awaitingApproval(order.status) ? "Hoàn dự kiến" : "Tiền hoàn Ví Vui"}</dt>
                    <dd>{order.cashback === null ? "Đang cập nhật" : currency.format(order.cashback)}</dd>
                  </dl>
                </li>
              );
            })}
          </ul>
          {totalPages > 1 && (
            <nav className="order-pagination" aria-label="Trang lịch sử đơn">
              <span>Trang {page} / {totalPages}</span>
              <div>
                {page > 1 && <Link prefetch={false} href={pageHref(page - 1, selectedMonth?.value, reading)} className="action secondary-action">Trang trước</Link>}
                {page < totalPages && <Link prefetch={false} href={pageHref(page + 1, selectedMonth?.value, reading)} className="action secondary-action">Trang sau</Link>}
              </div>
            </nav>
          )}
        </>
      ) : (
        <div className="order-state">
          <p className="order-state-title">{storedOnly ? "Chưa có đơn đã lưu trong khoảng thời gian này" : history.partial ? "Chưa thấy đơn trong phần đã tải" : selectedMonth ? "Chưa có đơn hàng trong tháng này" : "Chưa có đơn hàng được ghi nhận"}</p>
          {selectedMonth ? (
            <Link prefetch={false} href={pageHref(1, undefined, reading)} className="action secondary-action">Xem tất cả các tháng</Link>
          ) : storedOnly ? null : (
            <p>Chỉ hiển thị đơn có mã theo dõi khớp với tài khoản của bạn.</p>
          )}
          {!selectedMonth && !history.partial && <Link href="/" className="action secondary-action">Tạo link hoàn tiền</Link>}
        </div>
      )}
    </>
  );
}
