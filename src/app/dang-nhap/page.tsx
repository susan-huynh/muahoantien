import { displayCustomerCode } from "@/lib/customer-codes";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getCustomer, loginOptions, isWalletAdmin } from "@/lib/auth";
import { cashbackPercent, ORDER_HISTORY_DAYS } from "@/lib/order-history";
import { LoginForm } from "./login-form";
import { ReferralPanel } from "./referral-panel";
import { AccountAction } from "./account-action";
import { AccountSections } from "./account-sections";
import { ProfileAvatar } from "./profile-avatar";
import { OrderHistory } from "./order-history";
import { OrderRefresh } from "../order-refresh";
import { WalletPanel } from "./wallet-panel";
import { SiteHeader } from "../site-header";
import { orderSyncDisabled } from "@/lib/order-sync-policy";

export const metadata: Metadata = { title: "Tài khoản | Ví Vui", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; section?: string | string[]; ordersPage?: string | string[]; ordersMonth?: string | string[] }>;
}) {
  const [customer, params] = await Promise.all([getCustomer(), searchParams]);
  if (customer) {
    const displayName = customer.name?.trim() || "Thành viên Ví Vui";
    // URL fragments aren't sent to the server. Keep order reads off the wallet route.
    const showingOrders = params.section === "orders" || typeof params.ordersPage === "string" || typeof params.ordersMonth === "string";
    const ordersPage = typeof params.ordersPage === "string" && /^[1-9][0-9]{0,3}$/.test(params.ordersPage)
      ? Number(params.ordersPage)
      : 1;
    return (
      <>
      <SiteHeader accountPage />
      <main className="account-main member-main wrap" id="main-content" tabIndex={-1}>
        <Link className="guide-link account-back" href="/">Về trang tạo link</Link>
        <h1>Tài khoản của bạn</h1>
        <AccountSections showingOrders={showingOrders} panels={{
          "vi-hoan-tien": !showingOrders && (
            <Suspense fallback={<p id="vi-hoan-tien" className="wallet-loading" role="status" tabIndex={-1}>Đang tải số dư hoàn tiền…</p>}>
              <WalletPanel customerId={customer.cashbackId} />
            </Suspense>
          ),
          "lich-su-don": showingOrders && <section className="converter order-card" id="lich-su-don" aria-labelledby="orders-title" tabIndex={-1}>
            {!orderSyncDisabled() && <OrderRefresh />}
            <header className="converter-head order-card-header">
              <h2 id="orders-title">Lịch sử đơn hàng</h2>
              <p>{ORDER_HISTORY_DAYS} ngày gần đây</p>
            </header>
            <Suspense fallback={<p className="order-state" role="status">Đang tải lịch sử đơn hàng…</p>}>
              <OrderHistory customerId={customer.cashbackId} requestedPage={ordersPage}
                requestedMonth={typeof params.ordersMonth === "string" ? params.ordersMonth : undefined} />
            </Suspense>
            <p className="order-footnote">{!orderSyncDisabled() && "Trang tự cập nhật khi đang mở. "}Tiền hoàn dự kiến chưa được cộng vào ví. Chỉ đơn đã duyệt và xác minh đúng tài khoản mới đủ điều kiện nhận {cashbackPercent()}% hoa hồng thực tế.</p>
          </section>,
          "thong-tin-tai-khoan": !showingOrders && <section className="converter member-profile" id="thong-tin-tai-khoan" aria-labelledby="profile-title" tabIndex={-1}>
            <div className="profile-cover" aria-hidden="true" />
            <div className="profile-details">
              <ProfileAvatar name={displayName} image={customer.image} />
              <h2 id="profile-title">{displayName}</h2>
              {customer.email && <p>{customer.email}</p>}
              <p>Mã khách hàng <code>{await displayCustomerCode(customer.cashbackId, orderSyncDisabled())}</code></p>
              <nav className="account-links" aria-label="Tiện ích tài khoản">
                <Link className="action primary-action" href="/ho-tro">Hỗ trợ đơn hàng</Link>
                {isWalletAdmin(customer.cashbackId) && <Link className="action secondary-action" href="/quan-tri" prefetch={false}>Quản trị</Link>}
                <AccountAction />
              </nav>
              <ReferralPanel customerId={customer.cashbackId} />
            </div>
          </section>,
        }} />
      </main>
      </>
    );
  }

  const loginError = params.error === "AccessDenied"
    ? "Google chưa xác nhận email cho tài khoản này. Hãy thử một tài khoản Google có email đã xác minh."
    : "Không hoàn tất được đăng nhập. Vui lòng thử lại.";

  return (
    <>
    <SiteHeader accountPage />
    <main className="account-main access-main wrap" id="main-content" tabIndex={-1}>
      <Link className="guide-link account-back" href="/">Về trang tạo link</Link>
      <section className="access-layout" aria-labelledby="sign-in-title">
        <div className="access-intro">
          <h1 id="sign-in-title">Đăng nhập</h1>
          <p>Đăng nhập trước khi tạo link để theo dõi đơn hàng và tiền hoàn trong tài khoản.</p>
        </div>
        <div className="converter converter-form account-content access-card">
          {params.error && <p className="error-message" role="alert">{loginError}</p>}
          <LoginForm options={loginOptions} callbackUrl="/dang-nhap" retryLogin={Boolean(params.error)} />
        </div>
      </section>
    </main>
    </>
  );
}
