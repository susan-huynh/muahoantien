import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCustomer, googleLoginEnabled, isWalletAdmin } from "@/lib/auth";
import { cashbackPercent, ORDER_HISTORY_DAYS } from "@/lib/order-history";
import { AccountAction } from "./account-action";
import { OrderHistory } from "./order-history";
import { WalletPanel } from "./wallet-panel";

export const metadata: Metadata = { title: "Tài khoản | Mua Hoàn Tiền", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ordersPage?: string | string[]; ordersMonth?: string | string[] }>;
}) {
  const [customer, params] = await Promise.all([getCustomer(), searchParams]);
  if (customer) {
    const ordersPage = typeof params.ordersPage === "string" && /^[1-9][0-9]{0,3}$/.test(params.ordersPage)
      ? Number(params.ordersPage)
      : 1;
    return (
      <main className="account-main member-main wrap">
        <Link className="guide-link account-back" href="/">Về trang tạo link</Link>
        <h1>Tài khoản của bạn</h1>
        <Suspense fallback={<p className="wallet-loading" role="status">Đang tải số dư hoàn tiền…</p>}>
          <WalletPanel customerId={customer.cashbackId} />
        </Suspense>
        <div className="member-layout">
          <section className="converter order-card" id="lich-su-don" aria-labelledby="orders-title">
            <header className="converter-head order-card-header">
              <h2 id="orders-title">Lịch sử đơn hàng</h2>
              <p>{ORDER_HISTORY_DAYS} ngày gần đây</p>
            </header>
            <Suspense fallback={<p className="order-state" role="status">Đang tải lịch sử đơn hàng…</p>}>
              <OrderHistory customerId={customer.cashbackId} requestedPage={ordersPage}
                requestedMonth={typeof params.ordersMonth === "string" ? params.ordersMonth : undefined} />
            </Suspense>
            <p className="order-footnote">Đơn đủ điều kiện từ Shopee, Lazada và TikTok Shop được hoàn {cashbackPercent()}% hoa hồng ghi nhận. Số tiền dự kiến có thể thay đổi sau khi đối soát.</p>
          </section>
          <section className="converter member-profile" aria-labelledby="profile-title">
            <div className="converter-head flex items-center">
              <h2 id="profile-title">Thông tin tài khoản</h2>
            </div>
            <div className="converter-form account-content">
              <p className="account-name">{customer.name?.trim() || "Tài khoản Google"}</p>
              <nav className="account-links" aria-label="Tiện ích tài khoản">
                <Link className="guide-link" href="/ho-tro">Hỗ trợ đơn hàng</Link>
                {isWalletAdmin(customer.cashbackId) && <Link className="guide-link" href="/quan-tri/rut-tien" prefetch={false}>Quản trị rút tiền</Link>}
              </nav>
              <AccountAction signedIn />
            </div>
          </section>
        </div>
      </main>
    );
  }

  const loginError = params.error === "AccessDenied"
    ? "Google chưa xác nhận email cho tài khoản này. Hãy thử một tài khoản Google có email đã xác minh."
    : "Không hoàn tất được đăng nhập Google. Vui lòng thử lại.";

  return (
    <main className="account-main wrap">
      <Link className="guide-link account-back" href="/">Về trang tạo link</Link>
      <div className="converter account-card">
        <div className="converter-head flex items-center">
          <h1>Đăng nhập</h1>
        </div>
        <div className="converter-form account-content">
          <p>Đăng nhập trước khi tạo link để theo dõi đơn hàng và tiền hoàn trong tài khoản.</p>
          {params.error && googleLoginEnabled && <p className="error-message" role="alert">{loginError}</p>}
          {googleLoginEnabled
            ? <AccountAction />
            : <p className="error-message" role="status">Đăng nhập Google chưa sẵn sàng. Bạn vẫn có thể tạo link với tư cách khách.</p>}
        </div>
      </div>
    </main>
  );
}
