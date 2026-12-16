import type { AffiliateConfig, ConvertResult, Platform } from "@/types/affiliate";
import { createTrackingTag } from "./tiktok-attribution";

const domains: Record<Platform, readonly string[]> = {
  shopee: ["shopee.vn", "shp.ee"],
  lazada: ["lazada.vn"],
  tiktok: ["tiktok.com"],
};
const redirects = new Set([301, 302, 303, 307, 308]);
const invalidUrl = "Link không hợp lệ hoặc không thuộc Shopee, Lazada hay TikTok Shop.";
const partnerError = "Đối tác chưa tạo được link cho sản phẩm này. Vui lòng thử lại sau.";
const configError = "Dịch vụ chuyển đổi chưa được cấu hình đầy đủ.";

export class AffiliateError extends Error {
  constructor(message: string, public readonly statusCode: 400 | 429 | 500 | 502) {
    super(message);
    this.name = "AffiliateError";
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === "object") return value as Record<string, unknown>;
}

function httpUrl(value: unknown): URL | undefined {
  if (typeof value !== "string") return;
  const url = URL.parse(value);
  if (url && ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.port) {
    return url;
  }
}

export class AffiliateConverter {
  private readonly mockMode: boolean;

  constructor(private readonly config: AffiliateConfig) {
    this.mockMode = config.mockMode ?? true;
    if (!this.mockMode && (!config.apiKey || !config.affiliateId || !httpUrl(config.apiEndpoint))) {
      throw new AffiliateError(configError, 500);
    }
  }

  extractUrl(rawInput: string): string {
    const match = rawInput.match(/https?:\/\/[^\s"'<>]+/i);
    if (!match) throw new AffiliateError("Chưa tìm thấy link. Hãy dán link hoặc đoạn chia sẻ có chứa link.", 400);
    const url = match[0].replace(/[.,;!…。，]+$/u, "");
    const openingParens = url.match(/\(/g)?.length ?? 0;
    const closingParens = url.match(/\)/g)?.length ?? 0;
    const trailingParens = url.match(/\)+$/)?.[0].length ?? 0;
    const extraParens = Math.max(0, closingParens - openingParens);
    return url.slice(0, url.length - Math.min(extraParens, trailingParens));
  }

  validateUrl(url: string): URL {
    const parsed = httpUrl(url);
    if (!parsed) throw new AffiliateError(invalidUrl, 400);
    this.detectPlatform(parsed.href);
    parsed.hash = "";
    return parsed;
  }

  detectPlatform(url: string): Platform {
    const hostname = httpUrl(url)?.hostname;
    if (hostname) {
      for (const [platform, suffixes] of Object.entries(domains)) {
        if (suffixes.some((suffix) => hostname === suffix || hostname.endsWith("." + suffix))) {
          return platform as Platform;
        }
      }
    }
    throw new AffiliateError(invalidUrl, 400);
  }

  async resolveShortUrl(url: string): Promise<string> {
    let current = this.validateUrl(url);
    if (this.mockMode) return current.href;

    const signal = AbortSignal.timeout(5_000);
    try {
      for (let hop = 0; hop <= 5; hop++) {
        const response = await fetch(current, {
          redirect: "manual",
          cache: "no-store",
          signal,
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
        });
        await response.body?.cancel();
        if (!redirects.has(response.status)) {
          if (response.ok) return current.href;
          break;
        }
        const location = response.headers.get("Location");
        const destination = location && URL.parse(location, current);
        if (!destination) break;
        // Check each hop before issuing the next request.
        current = this.validateUrl(destination.href);
      }
    } catch (error) {
      if (error instanceof AffiliateError) throw error;
    }
    throw new AffiliateError("Không mở được link từ sàn. Hãy kiểm tra link và thử lại.", 502);
  }

  async generateLink(rawInput: string, userId?: string): Promise<ConvertResult> {
    const originalUrl = await this.resolveShortUrl(this.extractUrl(rawInput));
    const platform = this.detectPlatform(originalUrl);
    const subId = userId?.trim() || "guest";

    if (this.mockMode) {
      const affiliateUrl = new URL("https://mock.aff/" + platform);
      affiliateUrl.searchParams.set("sub1", subId);
      affiliateUrl.searchParams.set("url", originalUrl);
      return { originalUrl, affiliateUrl: affiliateUrl.href, platform, isMock: true };
    }

    const isTikTok = platform === "tiktok";
    const endpoint = isTikTok ? this.config.tiktokApiEndpoint : this.config.apiEndpoint;
    const campaignId = this.config.campaignIds?.[platform];
    if (!endpoint || !httpUrl(endpoint) || (!isTikTok && !campaignId)) {
      throw new AffiliateError(configError, 500);
    }

    const tracking = { utm_source: this.config.affiliateId, sub1: subId, utm_content: createTrackingTag(subId) };
    const body = isTikTok
      ? { ...tracking, sub_1: subId, product_url: originalUrl }
      : { ...tracking, campaign_id: campaignId, urls: [originalUrl] };

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
        headers: {
          "Content-Type": "application/json",
          Authorization: "Token " + this.config.apiKey,
        },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new AffiliateError(partnerError, 502);
      }

      const payload = asRecord(await response.json());
      const data = asRecord(payload?.data);
      const links = data?.success_link;
      const available = isTikTok
        ? (payload?.status === true ? [data?.aff_short_url, data?.aff_url] : [])
        : (payload?.success === true && Array.isArray(links)
            ? links.flatMap((item: unknown) => {
                const link = asRecord(item);
                return [link?.short_link, link?.aff_link];
              })
            : []);
      for (const link of available) {
        const parsed = httpUrl(link);
        if (parsed) return { originalUrl, affiliateUrl: parsed.href, platform, isMock: false };
      }
    } catch (error) {
      if (error instanceof AffiliateError) throw error;
    }
    throw new AffiliateError(partnerError, 502);
  }
}
