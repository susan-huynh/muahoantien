"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import type { withdrawalAvailability } from "@/lib/withdrawal-input";
import { BankPicker } from "./bank-picker";
import { submitWithdrawal } from "./withdraw-action";

const messages = {
  received: "Đã gửi yêu cầu rút tiền. Khoản này đang chờ xử lý.",
  invalid: "Hãy kiểm tra số tiền, tên ngân hàng, số tài khoản và tên chủ tài khoản.",
  insufficient: "Số dư khả dụng đã thay đổi hoặc thấp hơn số tiền yêu cầu.",
  unavailable: "Chưa thể gửi yêu cầu lúc này. Bạn có thể thử lại sau.",
  "sign-in": "Hãy đăng nhập lại để gửi yêu cầu rút tiền.",
};

const availabilityHint = {
  ready: "Rút từ số dư khả dụng về tài khoản ngân hàng của bạn.",
  empty: "Bạn có thể rút khi tiền hoàn từ đơn đủ điều kiện đã vào ví.",
  unavailable: "Tạm thời chưa thể rút. Hãy thử lại sau khi số dư được cập nhật.",
};
const money = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });

export function WithdrawForm({ requestKey, available, availability, simulation }: {
  requestKey: string;
  available: string;
  availability: ReturnType<typeof withdrawalAvailability>;
  simulation: boolean;
}) {
  const [result, action, pending] = useActionState(submitWithdrawal, "idle");
  const [bankId, setBankId] = useState("");
  const [open, setOpen] = useState(false);
  const amount = useRef<HTMLInputElement>(null);
  const expanded = open && availability === "ready";
  useEffect(() => {
    if (expanded) amount.current?.focus();
  }, [expanded]);
  return (
    <div className="wallet-withdraw">
      <div className="wallet-withdraw-intro">
        <button type="button" className={`action ${expanded ? "secondary-action" : "primary-action"} wallet-withdraw-toggle`} aria-expanded={expanded}
          aria-controls={expanded ? "wallet-withdraw-form" : undefined} aria-describedby="wallet-withdraw-hint" disabled={availability !== "ready" || pending}
          onClick={() => setOpen(!open)}>
          {expanded ? "Thu gọn form rút tiền" : simulation ? "Rút tiền mô phỏng" : "Rút tiền về ngân hàng"}
        </button>
        <p id="wallet-withdraw-hint" className="wallet-note">{simulation
          ? "Chế độ thử trên localhost. Hệ thống dùng thông tin tài khoản ngân hàng giả."
          : <>{availabilityHint[availability]}{" "}<Link className="guide-link" href="/chinh-sach#rut-tien">Khi nào nhận tiền?</Link></>}
        </p>
      </div>
      {expanded && (
        <form action={action} id="wallet-withdraw-form" className="withdraw-form">
          <input type="hidden" name="requestKey" value={requestKey} />
          <div className="withdraw-field">
            <label htmlFor="withdraw-amount">Số tiền rút (₫)</label>
            <input ref={amount} id="withdraw-amount" name="amount" type="number" inputMode="numeric" min="1" max={available} step="1" required aria-describedby="withdraw-limit" />
            <p id="withdraw-limit" className="wallet-note">Tối đa {money.format(BigInt(available))}</p>
          </div>
          <BankPicker bankId={bankId} onChange={setBankId} />
          {!simulation && (
            <>
              <div className="withdraw-field">
                <label htmlFor="withdraw-account">Số tài khoản</label>
                <input id="withdraw-account" name="accountNumber" inputMode="numeric" pattern="[0-9]{6,24}" minLength={6} maxLength={24} required />
              </div>
              <div className="withdraw-field">
                <label htmlFor="withdraw-holder">Tên chủ tài khoản</label>
                <input id="withdraw-holder" name="accountHolder" minLength={2} maxLength={100} required />
              </div>
            </>
          )}
          <p className="wallet-note">Sau khi gửi, số tiền sẽ chuyển sang Đang chờ rút. Bạn có thể theo dõi đến khi yêu cầu hiện Đã chi trả.</p>
          <button className="action primary-action" type="submit" aria-busy={pending} disabled={pending || !bankId}>{pending ? "Đang gửi…" : simulation ? "Gửi yêu cầu thử" : "Gửi yêu cầu rút tiền"}</button>
        </form>
      )}
      {result !== "idle" && <p role={result === "received" ? "status" : "alert"} className={result === "received" ? "success-message wallet-feedback" : "error-message wallet-feedback"}>{messages[result]}</p>}
    </div>
  );
}
