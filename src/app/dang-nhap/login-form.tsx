"use client";

import { signIn } from "next-auth/react";
import { useState, type FormEvent } from "react";

export type LoginOptions = { google: boolean; facebook: boolean; email: boolean };

const linkKey = "vivui-link";
const resumeUrl = "/?resume=1#converter";

export function pendingLink(consume = false) {
  try {
    const link = sessionStorage.getItem(linkKey);
    if (consume) sessionStorage.removeItem(linkKey);
    return link;
  } catch {
    return null;
  }
}

export function LoginForm({ options, callbackUrl, productLink, retryLogin }: {
  options: LoginOptions; callbackUrl: string; productLink?: string; retryLogin?: boolean;
}) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function destination() {
    if (retryLogin && pendingLink()) return resumeUrl;
    if (productLink) {
      try {
        sessionStorage.setItem(linkKey, productLink);
      } catch {
        // Don't resume a previous link if the new one couldn't be saved.
        return callbackUrl;
      }
      return resumeUrl;
    }
    return callbackUrl;
  }

  async function submit(provider: "credentials" | "google" | "facebook", event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (provider !== "credentials") {
        await signIn(provider, { callbackUrl: destination() });
        return;
      }
      const fields = new FormData(event!.currentTarget);
      const result = await signIn(provider, {
        ...Object.fromEntries(fields), mode: register ? "register" : "login", redirect: false, callbackUrl,
      });
      if (result?.ok && !result.error) {
        window.location.assign(destination());
        return;
      }
      setError(register ? "Chưa tạo được tài khoản. Kiểm tra tên, email và mã giới thiệu hoặc thử đăng nhập."
        : "Không đăng nhập được. Kiểm tra tài khoản và mật khẩu hoặc thử lại sau.");
    } catch {
      setError("Không kết nối được dịch vụ đăng nhập. Vui lòng thử lại.");
    }
    setBusy(false);
  }

  return (
    <div className="login-box">
      <div className="login-tabs">
        {["Đăng nhập", "Đăng ký"].map((label, i) => (
          <button key={label} type="button" aria-pressed={register === Boolean(i)} disabled={busy}
            onClick={() => { setRegister(Boolean(i)); setError(""); }}>{label}</button>
        ))}
      </div>
      {options.email && (
        <form method="post" className="member-form" key={String(register)} onSubmit={event => void submit("credentials", event)}>
          {register && <label>Tên tài khoản
            <input name="username" autoComplete="username" required pattern="[a-zA-Z0-9_]{3,32}" placeholder="3–32 chữ cái không dấu, số hoặc _" />
          </label>}
          <label>{register ? "Email" : "Email hoặc tên tài khoản"}
            <input name="login" type={register ? "email" : "text"} required maxLength={254} autoComplete={register ? "email" : "username"} />
          </label>
          <label>Mật khẩu
            <input type="password" required minLength={10} maxLength={128} name="password"
              placeholder={register ? "Ít nhất 10 ký tự" : undefined} autoComplete={register ? "new-password" : "current-password"} />
          </label>
          {register && <label>Mã giới thiệu (nếu có)<input name="referral" pattern="[a-fA-F0-9]{10}" maxLength={10} /></label>}
          <button className="action primary-action" disabled={busy}>{busy ? "Đang xử lý…" : register ? "Tạo tài khoản" : "Đăng nhập"}</button>
        </form>
      )}
      {error && <p role="alert" className="error-message">{error}</p>}
      {options.email && (options.google || options.facebook) && <div className="login-divider">hoặc</div>}
      {options.google && <button type="button" className="action secondary-action" disabled={busy}
        onClick={() => void submit("google")}>Tiếp tục với Google</button>}
      {options.facebook && <button type="button" className="action facebook-login" disabled={busy}
        onClick={() => void submit("facebook")}>Tiếp tục với Facebook</button>}
      {!options.email && !options.google && !options.facebook && <p>Đăng nhập tạm thời chưa khả dụng.</p>}
    </div>
  );
}
