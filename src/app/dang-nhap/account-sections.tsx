"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const sections = [
  { id: "vi-hoan-tien", label: "Ví hoàn tiền" },
  { id: "lich-su-don", label: "Đơn hàng" },
  { id: "thong-tin-tai-khoan", label: "Thông tin tài khoản" },
] as const;

type SectionId = (typeof sections)[number]["id"];

function subscribe(update: () => void) {
  window.addEventListener("hashchange", update);
  return () => window.removeEventListener("hashchange", update);
}

function readFragment() {
  return window.location.hash.slice(1);
}

function readInitialFragment() {
  return "";
}

export function AccountSections({ panels, manualReport }: { panels: Record<SectionId, ReactNode>; manualReport: boolean }) {
  const fragment = useSyncExternalStore(subscribe, readFragment, readInitialFragment);
  const active = sections.find(section => section.id === fragment) ?? sections[0];

  return (
    <>
      <nav className="segmented-nav account-section-nav" aria-label="Nội dung tài khoản">
        {sections.map(({ id, label }) => (
          <a key={id} href={manualReport && id !== "lich-su-don" ? `/dang-nhap#${id}` : `#${id}`}
            aria-current={id === active.id ? "location" : undefined}>{label}</a>
        ))}
      </nav>
      {panels[active.id]}
    </>
  );
}
