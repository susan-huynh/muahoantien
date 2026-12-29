"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";

const ordersHref = "/dang-nhap?section=orders#lich-su-don";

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

export function AccountSections({ panels, showingOrders }: { panels: Record<SectionId, ReactNode>; showingOrders: boolean }) {
  const fragment = useSyncExternalStore(subscribe, readFragment, readInitialFragment);
  const selected = showingOrders ? "lich-su-don" : fragment;
  const active = sections.find(section => section.id === selected) ?? sections[0];
  const legacyOrders = !showingOrders && fragment === "lich-su-don";
  useEffect(() => {
    if (legacyOrders) window.location.replace(ordersHref);
  }, [legacyOrders]);

  return (
    <>
      <nav className="segmented-nav account-section-nav" aria-label="Nội dung tài khoản">
        {sections.map(({ id, label }) => (
          <a key={id} href={id === "lich-su-don" ? ordersHref : `/dang-nhap#${id}`}
            aria-current={id === active.id ? "location" : undefined}>{label}</a>
        ))}
      </nav>
      {legacyOrders ? <p role="status">Đang tải lịch sử đơn hàng…</p> : panels[active.id]}
    </>
  );
}
