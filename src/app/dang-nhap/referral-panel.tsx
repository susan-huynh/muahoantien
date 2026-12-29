import { revalidatePath } from "next/cache";
import { getCustomer } from "@/lib/auth";
import { applyReferral, referralInfo } from "@/lib/members";
import { ReferralForm } from "./referral-form";
import { orderSyncDisabled } from "@/lib/order-sync-policy";

async function redeem(previous: string, fields: FormData) {
  "use server";
  const user = await getCustomer();
  if (!user) return "Vui lòng đăng nhập lại.";
  const code = String(fields.get("code")).trim().toUpperCase();
  try {
    if (!await applyReferral(user.cashbackId, code)) return "Mã không hợp lệ hoặc bạn đã nhập mã trước đó.";
  } catch {
    return "Chưa lưu được mã. Vui lòng thử lại.";
  }
  revalidatePath("/dang-nhap");
  return code;
}

export async function ReferralPanel({ customerId }: { customerId: string }) {
  const info = await referralInfo(customerId, orderSyncDisabled()).catch(() => null);
  if (!info) return <p>Mã giới thiệu tạm thời chưa khả dụng.</p>;
  return (
    <section className="invite">
      <div>
        <h3>Mã giới thiệu của bạn</h3>
        <strong>{info.code}</strong>
        <p>Đã giới thiệu {info.total} người</p>
      </div>
      <ReferralForm redeem={redeem} initial={info.invitedBy || ""} />
    </section>
  );
}
