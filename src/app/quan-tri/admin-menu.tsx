"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

const destinations = [
  { id: "overview", href: "/quan-tri", label: "Tổng quan và đơn hàng", icon: "M3 3v18h18M8 16v-5m5 5V5m5 11V9" },
  { id: "withdrawals", href: "/quan-tri/rut-tien", label: "Yêu cầu rút tiền",
    icon: "M4 7V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v1M4 7h16v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Zm11 7h4" },
  { id: "accounts", href: "/quan-tri/tai-khoan", label: "Quản lý tài khoản",
    icon: "M14 19v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-3.9M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Zm4-3.4a3.5 3.5 0 0 1 0 6.8" },
] as const;

export function AdminMenu({ active }: { active: (typeof destinations)[number]["id"] }) {
  const menuRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;

    function dismissOutside(event: PointerEvent) {
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !menu?.open) return;
      menu.open = false;
      menu.querySelector("summary")?.focus();
    }

    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, []);

  return (
    <nav className="admin-navigation" aria-label="Điều hướng quản trị">
      <details ref={menuRef}>
        <summary className="action secondary-action admin-menu-toggle">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          Menu quản trị
          <svg className="admin-menu-chevron" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </summary>
        <ul>
          {destinations.map(({ id, href, label, icon }) => (
            <li key={id}>
              <Link href={href} aria-current={active === id ? "page" : undefined}
                onClick={() => { if (menuRef.current) menuRef.current.open = false; }}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                  <path d={icon} />
                </svg>
                {label}
                {active === id && (
                  <svg className="admin-menu-current" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="m5 12 4 4L19 6" />
                  </svg>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </nav>
  );
}
