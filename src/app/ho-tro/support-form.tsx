"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { supportMessageLimit, supportPlatforms, supportTopics, type SupportResult } from "@/lib/support-request";
import { PLATFORM_NAMES } from "@/types/affiliate";
import { submitSupport } from "./action";

const messages: Record<Exclude<SupportResult, "idle" | "sent" | "simulated">, string> = {
  invalid: "Hãy kiểm tra thông tin đơn hàng và email nhận phản hồi rồi gửi lại.",
  "sign-in": "Phiên đã hết hạn. Hãy đăng nhập lại để gửi yêu cầu.",
  "rate-limited": "Bạn đã gửi nhiều yêu cầu. Hãy thử lại sau vài phút.",
  unavailable: "Kênh hỗ trợ chưa sẵn sàng. Hãy thử lại sau.",
  failed: "Chưa xác nhận được việc gửi. Nội dung vẫn ở trong form để bạn thử lại.",
};

export function SupportForm({ requestId, simulation, replyEmail }: {
  requestId: string; simulation: boolean; replyEmail?: string | null;
}) {
  const [result, action, pending] = useActionState(submitSupport, "idle" as SupportResult);
  const [topic, setTopic] = useState("");
  const [platform, setPlatform] = useState("");
  const [orderId, setOrderId] = useState("");
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");

  if (result === "sent" || result === "simulated") {
    return (
      <div className="converter-form support-content">
        <p className="success-message" role="status">{result === "sent"
          ? "Đã gửi yêu cầu. Bộ phận hỗ trợ sẽ phản hồi qua email của bạn."
          : "Đã kiểm tra yêu cầu mô phỏng. Chế độ thử không gửi email."}</p>
        <Link className="guide-link" href="/dang-nhap">Về Tài khoản</Link>
      </div>
    );
  }

  return (
    <form action={action} className="converter-form support-content support-form" aria-busy={pending}>
      <input type="hidden" name="requestId" value={requestId} />
      {simulation && <p className="wallet-note">Chế độ thử trên localhost. Yêu cầu được kiểm tra tại chỗ.</p>}
      <div className="withdraw-field">
        <label htmlFor="support-topic">Vấn đề cần hỗ trợ</label>
        <select id="support-topic" name="topic" required value={topic} onChange={event => setTopic(event.target.value)}>
          <option value="">Chọn vấn đề</option>
          {Object.entries(supportTopics).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="withdraw-field">
        <label htmlFor="support-platform">Sàn mua hàng</label>
        <select id="support-platform" name="platform" required value={platform} onChange={event => setPlatform(event.target.value)}>
          <option value="">Chọn sàn</option>
          {supportPlatforms.map(value => <option key={value} value={value}>{PLATFORM_NAMES[value]}</option>)}
        </select>
      </div>
      <div className="withdraw-field">
        <label htmlFor="support-order">Mã đơn hàng</label>
        <input id="support-order" name="orderId" autoComplete="off" maxLength={64} required value={orderId} aria-describedby="support-order-hint"
          onChange={event => setOrderId(event.target.value)} />
        <p id="support-order-hint" className="wallet-note">Bạn có thể tìm mã trong lịch sử đơn hàng của sàn mua hàng.</p>
      </div>
      <div className="withdraw-field">
        <label htmlFor="support-message">Nội dung</label>
        <textarea id="support-message" name="message" rows={5} maxLength={supportMessageLimit} required value={message} aria-describedby="support-message-limit"
          onChange={event => setMessage(event.target.value)} />
        <div className="support-input-meta">
          <span id="support-message-limit" className="wallet-note">Tối đa {supportMessageLimit.toLocaleString("vi-VN")} ký tự</span>
          <span className="wallet-note support-character-count" aria-hidden="true">{message.length.toLocaleString("vi-VN")} / {supportMessageLimit.toLocaleString("vi-VN")}</span>
        </div>
      </div>
      {!simulation && (replyEmail
        ? <p className="wallet-note support-reply">Phản hồi sẽ được gửi đến <strong>{replyEmail}</strong>.</p>
        : <div className="withdraw-field">
            <label htmlFor="support-reply-email">Email nhận phản hồi</label>
            <input id="support-reply-email" name="replyEmail" type="email" autoComplete="email" required maxLength={254}
              value={contact} onChange={event => setContact(event.target.value)} />
            <p className="wallet-note">Email này chỉ dùng cho yêu cầu hỗ trợ này.</p>
          </div>)}
      {result !== "idle" && <p className="error-message" role="alert">{messages[result]}</p>}
      <button type="submit" className="action primary-action" disabled={pending} aria-busy={pending}>{pending ? "Đang gửi…" : "Gửi yêu cầu hỗ trợ"}</button>
    </form>
  );
}
