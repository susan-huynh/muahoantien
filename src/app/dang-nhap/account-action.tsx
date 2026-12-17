"use client";

import { signIn, signOut } from "next-auth/react";
import { useState } from "react";

export function AccountAction({ signedIn, callbackUrl = "/" }: { signedIn?: boolean; callbackUrl?: string }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit() {
    setPending(true);
    setFailed(false);
    try {
      if (signedIn) {
        await signOut({ callbackUrl: "/" });
      } else {
        await signIn("google", { callbackUrl });
      }
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  const label = signedIn ? "Đăng xuất" : "Đăng nhập bằng Google";
  const pendingLabel = signedIn ? "Đang đăng xuất…" : "Đang mở Google…";
  return (
    <div className="account-action">
      <button type="button" disabled={pending} className={signedIn ? "action secondary-action" : "action primary-action"} onClick={() => void submit()}>
        {pending ? pendingLabel : label}
      </button>
      {failed && <p className="error-message" role="alert">Không kết nối được với dịch vụ. Vui lòng thử lại.</p>}
    </div>
  );
}
