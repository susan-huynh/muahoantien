"use client";

import { useActionState, useState, useTransition } from "react";
import type { BankDetails } from "@/lib/wallet-bank";
import { submitReview } from "./action";

const messages = {
  done: "Đã cập nhật yêu cầu.",
  invalid: "Hãy kiểm tra xác nhận và mã giao dịch.",
  forbidden: "Phiên đăng nhập này không có quyền quản trị.",
  unavailable: "Chưa xử lý được yêu cầu. Hãy thử lại.",
  sync: "Chưa đối soát được số dư. Hãy thử lại sau.",
  changed: "Yêu cầu đã đổi trạng thái. Hãy tải lại trang.",
  insufficient: "Số dư đối soát hiện không đủ để xử lý khoản này.",
  duplicate: "Mã giao dịch ngân hàng đã được dùng cho yêu cầu khác.",
};

export function ReviewControls({ id, approved, simulation }: { id: string; approved: boolean; simulation: boolean }) {
  const [result, dispatch, pending] = useActionState(submitReview, { kind: "idle" });
  const [bank, setBank] = useState<BankDetails | null>(null);
  const [bankError, setBankError] = useState("");
  const [revealing, startReveal] = useTransition();

  function reveal() {
    if (bank) {
      setBank(null);
      return;
    }
    setBankError("");
    startReveal(async () => {
      const form = new FormData();
      form.set("id", id);
      form.set("operation", "reveal");
      const response = await submitReview({ kind: "idle" }, form).catch(() => ({ kind: "unavailable" } as const));
      if (response.kind === "bank") setBank(response.details);
      else if (response.kind !== "idle") setBankError(messages[response.kind]);
    });
  }

  return (
    <div className="admin-controls">
      {approved && !simulation && (
        <div><button className="action secondary-action" type="button" onClick={reveal} disabled={revealing || pending} aria-expanded={Boolean(bank)}>
          {revealing ? "Đang tải…" : bank ? "Ẩn thông tin ngân hàng" : "Xem thông tin ngân hàng"}
        </button></div>
      )}
      {!approved && (
        <form action={dispatch}>
          <input type="hidden" name="id" value={id} />
          <button className="action primary-action" type="submit" name="operation" value="approve" disabled={pending} aria-busy={pending}>
            {pending ? "Đang xử lý…" : "Duyệt yêu cầu"}
          </button>
        </form>
      )}
      {bankError && <p className="error-message" role="alert">{bankError}</p>}
      {bank && (
        <dl className="admin-bank">
          <div><dt>Ngân hàng</dt><dd>{bank.bank}</dd></div>
          <div><dt>Số tài khoản</dt><dd>{bank.accountNumber}</dd></div>
          <div><dt>Chủ tài khoản</dt><dd>{bank.accountHolder}</dd></div>
        </dl>
      )}
      {approved && (
        <details className="admin-review">
          <summary>{simulation ? "Ghi nhận chi trả mô phỏng" : "Ghi nhận đã chi trả"}</summary>
          <form action={dispatch}>
            <input type="hidden" name="id" value={id} />
            {!simulation && <div className="withdraw-field">
              <label htmlFor={`reference-${id}`}>Mã giao dịch ngân hàng</label>
              <input id={`reference-${id}`} name="reference" autoComplete="off" minLength={3} maxLength={80} required />
            </div>}
            <label className="admin-check"><input name="transferred" type="checkbox" value="yes" required /> {simulation ? "Tôi xác nhận chi trả mô phỏng." : "Tôi đã chuyển khoản thành công."}</label>
            <button type="submit" name="operation" value="paid" className="action primary-action" disabled={pending || revealing}>Đánh dấu đã chi trả</button>
          </form>
        </details>
      )}
      <details className="admin-review admin-review-reject">
        <summary>Từ chối yêu cầu</summary>
        <form action={dispatch}>
          <input type="hidden" name="id" value={id} />
          <p>Khoản tiền đang giữ sẽ trở về số dư của khách.</p>
          <label className="admin-check"><input name="notTransferred" type="checkbox" value="yes" required /> {simulation ? "Tôi xác nhận từ chối yêu cầu thử." : "Tôi xác nhận chưa chuyển khoản."}</label>
          <button type="submit" name="operation" value="reject" className="action secondary-action" disabled={pending || revealing}>Xác nhận từ chối</button>
        </form>
      </details>
      {result.kind !== "idle" && result.kind !== "bank" && (
        <p role={result.kind === "done" ? "status" : "alert"} className={result.kind === "done" ? "success-message" : "error-message"}>{messages[result.kind]}</p>
      )}
    </div>
  );
}
