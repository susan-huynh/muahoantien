import Link from "next/link";

export function SiteHeader({ signedIn, home = false, accountPage = false }: {
  signedIn?: boolean; home?: boolean; accountPage?: boolean;
}) {
  return (
      <header className={home ? "site-header home-header nav" : "site-header"}>
        <div className="wrap site-header-inner">
          <a className="skip-link" href={home ? "#converter" : "#main-content"}>{home ? "Bỏ qua điều hướng, đến phần chuyển đổi" : "Bỏ qua điều hướng, đến nội dung chính"}</a>
          <Link href="/" className="brand" aria-label="Ví Vui, trang chủ" aria-current={home ? "page" : undefined}>
            <span className="brand-mark" aria-hidden="true" />
            Ví Vui
          </Link>
          {!accountPage && (
            <nav className="header-actions" aria-label="Điều hướng chính">
              {home && <a className="guide-link header-guide" href="#cach-su-dung">Cách sử dụng</a>}
              <Link className="action secondary-action account-link" href="/dang-nhap">{signedIn === false ? "Đăng nhập" : "Tài khoản"}</Link>
            </nav>
          )}
        </div>
      </header>
  );
}
