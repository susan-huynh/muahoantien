"use client";

import { signOut } from "next-auth/react";
import { useState } from "react";

export function AccountAction() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit() {
    setPending(true);
    setFailed(false);
    try {
      await signOut({ callbackUrl: "/" });
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="account-action">
      <button type="button" disabled={pending} className="action secondary-action" onClick={() => void submit()}>
        {pending ? "Đang đăng xuất…" : "Đăng xuất"}
      </button>
      {failed && <p className="error-message" role="alert">Không kết nối được với dịch vụ. Vui lòng thử lại.</p>}
    </div>
  );
}
