"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
import { pastedShopeeLink } from "@/lib/shopee-url";
import { PLATFORM_NAMES as platforms, type ConvertRequest, type ConvertResult } from "@/types/affiliate";
import { LoginForm, pendingLink, type LoginOptions } from "./dang-nhap/login-form";
import { SiteHeader } from "./site-header";

const steps = [
  ["link", "Tạo link hoàn tiền", "Đăng nhập, dán link sản phẩm và lấy link hoàn tiền của bạn."],
  ["external", "Mua qua link mới", "Đặt hàng qua link vừa tạo. Xem tiến độ trong mục Đơn hàng."],
  ["check", "Nhận tiền vào ví", "Sau khi đối soát, tiền được cộng vào ví. Bạn có thể yêu cầu rút về ngân hàng."],
] as const;
const iconPaths = {
  link: "M10 13a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1.5 1.5M14 11a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1.5-1.5",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  external: "M13 5h6v6m0-6-8 8m6 0v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h5",
  copy: "M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1Zm6-3V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h1",
  check: "m5 12 4 4L19 6",
  info: "M12 11v5m0-8h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
};

function Icon({ name, className }: { name: keyof typeof iconPaths; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} width="20" height="20" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={iconPaths[name]} />
    </svg>
  );
}

export function Converter({ signedIn, options, shopeeEnabled }: { shopeeEnabled: boolean; signedIn: boolean; options: LoginOptions }) {
  const [input, setInput] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [invalidInput, setInvalidInput] = useState(false);
  const [result, setResult] = useState<ConvertResult | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const requestInFlight = useRef(false);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  function resetFeedback() {
    clearTimeout(copyTimer.current);
    setError("");
    setInvalidInput(false);
    setResult(null);
    setCopyState("idle");
  }

  function startNewLink() {
    setInput("");
    resetFeedback();
    inputRef.current?.focus();
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void convertLink(input.trim());
  }

  async function convertLink(url: string) {
    if (requestInFlight.current) return;
    resetFeedback();
    if (!url) {
      setInvalidInput(true);
      setError("Hãy dán link sản phẩm hoặc đoạn chia sẻ để tiếp tục.");
      inputRef.current?.focus();
      return;
    }

    if (!shopeeEnabled && pastedShopeeLink(url)) {
      setError("Ví Vui chưa được cấu hình để gắn mã khách hàng vào link Shopee.");
      return;
    }
    if (!signedIn) {
      dialog.current?.showModal();
      return;
    }
    requestInFlight.current = true;
    setPending(true);
    try {
      const body: ConvertRequest = { url, requireAccount: signedIn };
      const response = await fetch("/api/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status === 401) {
        dialog.current?.showModal();
        return;
      }
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setInvalidInput(response.status === 400);
        setError(typeof payload?.error === "string" ? payload.error : "Chưa tạo được link. Vui lòng thử lại.");
        return;
      }
      const converted: ConvertResult = await response.json();
      setResult(converted);
    } catch {
      setError("Không kết nối được với dịch vụ. Hãy kiểm tra mạng và thử lại.");
    } finally {
      requestInFlight.current = false;
      setPending(false);
    }
  }

  const resumeConversion = useEffectEvent(() => {
    const link = pendingLink(true);
    history.replaceState(history.state, "", "/#converter");
    if (input || requestInFlight.current) return;
    if (link) {
      setInput(link);
      void convertLink(link);
    } else {
      inputRef.current?.focus();
    }
  });

  useEffect(() => {
    if (signedIn && new URLSearchParams(location.search).get("resume") === "1") {
      const timer = window.setTimeout(() => resumeConversion(), 0);
      return () => window.clearTimeout(timer);
    }
  }, [signedIn]);

  async function copyLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      clearTimeout(copyTimer.current);
      setCopyState("copied");
      copyTimer.current = setTimeout(() => setCopyState("idle"), 2_000);
    } catch {
      setCopyState("manual");
      const linkText = document.getElementById("affiliate-url");
      const selection = window.getSelection();
      if (linkText && selection) {
        const range = document.createRange();
        range.selectNodeContents(linkText);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  }

  return (
    <>
      <SiteHeader signedIn={signedIn} home />

      <dialog ref={dialog} className="login-dialog" aria-labelledby="login-title">
        <div className="login-heading">
          <h2 id="login-title">Tạo link với Ví Vui</h2>
          <button type="button" aria-label="Đóng" onClick={() => dialog.current?.close()}>×</button>
        </div>
        <LoginForm options={options} callbackUrl="/#converter" productLink={input.trim()} />
      </dialog>
      <main className="home-main">
        <section className="hero" aria-labelledby="page-title" data-enter>
          <div className="wrap">
            <div className="hero-text">
              <div className="intro">
                <h1 id="page-title">Mua sắm thả ga, <span>tiền về vui ví.</span></h1>
                <p className="intro-copy">{shopeeEnabled ? "Dán link Shopee để tạo link tự động. Với TikTok Shop, bấm “Lấy link hoàn tiền”." : "Dán link sản phẩm TikTok Shop để tạo link hoàn tiền."} Theo dõi đơn TikTok Shop và tiền hoàn trong Tài khoản.</p>
                <p className="marketplaces">
                  Sàn được hỗ trợ
                  <strong>{shopeeEnabled && "Shopee · "}{platforms.tiktok}</strong>
                </p>
                <a href="#cach-su-dung" className="guide-link mobile-guide">Cách sử dụng</a>
              </div>

              <div className="converter app-frame" id="converter" role="region" aria-labelledby="converter-title" tabIndex={-1}>
                <div className="converter-head flex items-center gap-3" data-ui>
                  <Icon name="link" />
                  <p className="converter-title" id="converter-title">Chuyển đổi link</p>
                </div>
                <form className="booking-form converter-form" onSubmit={convert} aria-busy={pending} noValidate>
                  <div className="converter-input" data-ui>
                    <label htmlFor="product-link">Link sản phẩm hoặc đoạn chia sẻ</label>
                    <textarea
                      ref={inputRef}
                      id="product-link"
                      name="url"
                      rows={3}
                      maxLength={8192}
                      autoComplete="off"
                      spellCheck={false}
                      readOnly={pending}
                      required
                      aria-invalid={invalidInput}
                      aria-describedby={error ? "convert-error" : undefined}
                      placeholder="https://…"
                      value={input}
                      onChange={(event) => {
                        const value = event.target.value;
                        setInput(value);
                        resetFeedback();
                        if ((event.nativeEvent as InputEvent).inputType === "insertFromPaste" && pastedShopeeLink(value)) {
                          void convertLink(value.trim());
                        }
                      }}
                    />
                  </div>
                  {error && <p className="error-message" id="convert-error" role="alert"><Icon name="info" />{error}</p>}
                  <button type="submit" disabled={pending} aria-busy={pending} className="action primary-action">
                    {pending ? <span className="spinner" aria-hidden="true" /> : null}
                    {pending ? "Đang xử lý..." : "Lấy link hoàn tiền"}
                    {!pending && <Icon name="arrow" />}
                  </button>
                  <p className="account-hint">
                    {signedIn
                      ? "Link thật sẽ gắn mã tài khoản của bạn."
                      : <><Link href="/dang-nhap">Đăng nhập</Link> trước khi tạo link để gắn mã tài khoản.</>}
                  </p>
                </form>
                <p className="sr-only" role="status">{pending ? "Đang xử lý link" : result ? "Đã tạo link" : ""}</p>

                {result && (
                  <div className="result" aria-labelledby="result-title" role="region">
                    <div className="result-heading">
                      <div>
                        <h3 id="result-title">Link đã tạo</h3>
                        <p className="result-context">
                          {platforms[result.platform]}{!result.isMock && (result.accountLinked ? " · Đã gắn tài khoản" : " · Link khách")}
                        </p>
                      </div>
                      {result.isMock && <span className="mock-label">Chế độ thử nghiệm</span>}
                    </div>
                    {result.platform === "shopee" && (
                      <p className="result-context">Ví Vui chưa tự động cập nhật đơn và tiền hoàn Shopee.</p>
                    )}
                    <code id="affiliate-url">{result.affiliateUrl}</code>
                    {result.isMock && <p className="mock-note">Link thử nghiệm chỉ dùng để kiểm tra. Nút Mua ngay sẽ mở link gốc.</p>}
                    <div className="result-actions">
                      <button type="button" className="action secondary-action" onClick={() => void copyLink(result.affiliateUrl)}>
                        <Icon name={copyState === "copied" ? "check" : "copy"} />
                        {copyState === "copied" ? "Đã sao chép!" : "Sao chép link"}
                      </button>
                      <a className="action primary-action" href={result.isMock ? result.originalUrl : result.affiliateUrl} target="_blank" rel="noopener noreferrer">
                        Mua ngay <Icon name="external" />
                      </a>
                    </div>
                    <p className={copyState === "manual" ? "copy-note" : "sr-only"} role="status">
                      {copyState === "manual" ? "Hãy sao chép phần link đã được chọn." : copyState === "copied" ? "Đã sao chép link." : ""}
                    </p>
                    <button type="button" className="guide-link result-reset" onClick={startNewLink}>Tạo link khác</button>
                  </div>
                )}
            </div>
            </div>
          </div>
        </section>

        <section className="guide" id="cach-su-dung" aria-labelledby="guide-title">
          <div className="wrap guide-content">
            <h2 id="guide-title">Cách sử dụng và nhận hoàn tiền</h2>
            <ol className="steps" data-scroll-moment="cashback-path">
              {steps.map(([icon, title, description]) => (
                <li key={title}>
                  <span className="step-icon"><Icon name={icon} /></span>
                  <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="guide-timing">Nếu đơn vừa được duyệt, hãy kiểm tra ví sau khoảng 1 phút. Thời gian nhận chuyển khoản tùy ngân hàng và lịch xử lý.</p>
          </div>
        </section>
      </main>

      <footer className="site-footer closing">
        <div className="wrap footer-content">
          <div className="footer-call">
            <div className="footer-invite">
              <p className="footer-title">Đã có link sản phẩm?</p>
              <a className="action primary-action" href="#converter">Lấy link hoàn tiền <Icon name="arrow" /></a>
            </div>
            <nav className="footer-links" aria-label="Trợ giúp và chính sách">
              <Link href="/ho-tro">
                <strong>Hỗ trợ đơn hàng</strong>
                <span>Gửi thông tin đơn hàng để được hỗ trợ.</span>
                <Icon name="arrow" />
              </Link>
              <Link href="/chinh-sach">
                <strong>Chính sách hoàn tiền và bảo mật</strong>
                <span>Xem điều kiện nhận tiền và cách dữ liệu được sử dụng.</span>
                <Icon name="arrow" />
              </Link>
            </nav>
          </div>
          <div className="footer-legal">
            <Link href="/" className="guide-link footer-brand">Ví Vui</Link>
          </div>
        </div>
      </footer>
    </>
  );
}
