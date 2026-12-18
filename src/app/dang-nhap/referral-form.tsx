"use client";

import { useActionState } from "react";

export function ReferralForm({ redeem, initial }: {
  redeem: (state: string, fields: FormData) => Promise<string>; initial: string;
}) {
  const [message, submit, pending] = useActionState(redeem, initial);
  if (/^[A-F0-9]{10}$/.test(message)) return <p role="status">Đã nhập mã giới thiệu <b>{message}</b></p>;
  return (
    <form action={submit} className="member-form">
      <label>Nhập mã người giới thiệu
        <input name="code" required pattern="[a-fA-F0-9]{10}" maxLength={10} placeholder="Mã gồm 10 ký tự" />
      </label>
      <button className="action secondary-action" disabled={pending}>Lưu mã</button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
