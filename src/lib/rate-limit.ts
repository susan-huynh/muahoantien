export function createRateLimiter(limit: number, windowMs: number) {
  const requests = new Map<string, { count: number; resetAt: number }>();
  let nextSweep = 0;

  return (key: string, now = Date.now()) => {
    if (now >= nextSweep) {
      for (const [expiredKey, entry] of requests) {
        if (entry.resetAt <= now) requests.delete(expiredKey);
      }
      nextSweep = now + windowMs;
    }

    const entry = requests.get(key);
    if (!entry || entry.resetAt <= now) {
      requests.set(key, { count: 1, resetAt: now + windowMs });
      return { allowed: true, retryAfter: 0 };
    }
    if (entry.count >= limit) {
      return { allowed: false, retryAfter: Math.ceil((entry.resetAt - now) / 1000) };
    }

    entry.count++;
    return { allowed: true, retryAfter: 0 };
  };
}

export const checkRateLimit = createRateLimiter(20, 60_000);
