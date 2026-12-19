"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const refreshInterval = 90_000;

export function OrderRefresh() {
  const router = useRouter();

  useEffect(() => {
    let dueAt = Date.now() + refreshInterval;
    let timer: number | undefined;

    function schedule() {
      window.clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now >= dueAt) {
        dueAt = now + refreshInterval;
        router.refresh();
      }
      timer = window.setTimeout(schedule, dueAt - now);
    }

    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [router]);

  return null;
}
