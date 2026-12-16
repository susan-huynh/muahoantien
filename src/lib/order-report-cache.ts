export function createOrderReportCache<T extends { partial: boolean }>(maxAgeMs: number, now = Date.now) {
  let pending: Promise<T | null> | undefined;
  let latest: T | null = null;
  let expiresAt = 0;
  let lastComplete: { report: T; updatedAt: number } | undefined;

  function refresh(load: () => Promise<T>, force = false) {
    if (pending) return pending;
    if (!force && now() < expiresAt) return Promise.resolve(latest);

    pending = Promise.resolve().then(load).catch(() => null).then(report => {
      const finishedAt = now();
      latest = report;
      expiresAt = finishedAt + maxAgeMs;
      if (report && !report.partial) lastComplete = { report, updatedAt: finishedAt };
      return report;
    }).finally(() => { pending = undefined; });
    return pending;
  }

  function display(report: T | null) {
    const previous = !report || report.partial ? lastComplete : undefined;
    return {
      report: previous?.report ?? report,
      updatedAt: lastComplete?.updatedAt ?? null,
      stale: Boolean(previous),
    };
  }

  return { refresh, display };
}
