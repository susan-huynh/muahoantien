import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { getCustomer, googleLoginEnabled } from "@/lib/auth";
import { getSupportDelivery, getSupportEmail } from "@/lib/support-mail";
import { AccountAction } from "../dang-nhap/account-action";
import { SupportForm } from "./support-form";

export const metadata: Metadata = { title: "Hỗ trợ đơn hàng | Mua Hoàn Tiền" };
export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const customer = await getCustomer();
  const delivery = getSupportDelivery();
  const email = getSupportEmail();

  return (
    <main className="account-main wrap">
      <Link className="guide-link account-back" href={customer ? "/dang-nhap" : "/"}>
        {customer ? "Về Tài khoản" : "Về trang chủ"}
      </Link>
      <section className="converter" aria-labelledby="support-title">
        <div className="converter-head"><h1 id="support-title">Hỗ trợ đơn hàng</h1></div>
        {customer && delivery ? <SupportForm requestId={randomUUID()} simulation={delivery.mode === "simulation"} /> : (
          <div className="converter-form account-content">
            {!delivery ? <p>Form hỗ trợ hiện chưa sẵn sàng.</p> : <p>Đăng nhập bằng Google để gửi yêu cầu về đơn bị thiếu hoặc khoản hoàn chậm.</p>}
            {!customer && delivery && googleLoginEnabled && <AccountAction callbackUrl="/ho-tro" />}
            {email && <p>Gửi email cho bộ phận hỗ trợ tại <a className="guide-link" href={`mailto:${email}`}>{email}</a>.</p>}
          </div>
        )}
      </section>
    </main>
  );
}
