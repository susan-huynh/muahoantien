import { orderReportSource } from "@/lib/order-history";
import { orderSyncDisabled } from "@/lib/order-sync-policy";

export function orderReportMode(requested: boolean) {
  const manual = orderSyncDisabled() && orderReportSource() !== "demo";
  const reading = manual && requested && orderReportSource() === "live";
  return { manual, reading, storedOnly: manual && !reading };
}

export function OrderReportMode({ reading, href }: { reading: boolean; href: string }) {
  if (orderReportSource() !== "live") {
    return <p className="order-footnote">Chưa kết nối RioHub. Chỉ hiển thị dữ liệu đã lưu trong ví.</p>;
  }
  return (
    <div className="order-month-filter">
      <a className="action secondary-action" href={href}>
        {reading ? "Xem dữ liệu đã lưu" : "Xem trạng thái từ RioHub"}
      </a>
      <span className="wallet-note">
        {reading ? "Đang xem báo cáo RioHub. Thao tác này không cập nhật số dư ví."
          : "Đồng bộ đang tắt. Hiện chỉ có dữ liệu đã lưu trong ví."}
      </span>
    </div>
  );
}
