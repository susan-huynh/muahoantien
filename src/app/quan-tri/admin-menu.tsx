import Link from "next/link";

export function AdminMenu({ active }: { active: "withdrawals" | "accounts" }) {
  return (
    <nav className="admin-navigation" aria-label="Điều hướng quản trị">
      <details>
        <summary className="action secondary-action">
          <span className="admin-menu-icon" aria-hidden="true" />
          Menu quản trị
        </summary>
        <ul>
          <li><Link href="/quan-tri/rut-tien" aria-current={active === "withdrawals" ? "page" : undefined}>Yêu cầu rút tiền</Link></li>
          <li><Link href="/quan-tri/tai-khoan" aria-current={active === "accounts" ? "page" : undefined}>Quản lý tài khoản</Link></li>
          <li><Link href="/dang-nhap">Về tài khoản của tôi</Link></li>
        </ul>
      </details>
    </nav>
  );
}
