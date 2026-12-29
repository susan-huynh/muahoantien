import { isShopeeUrl, resolveShopeeProduct } from "./shopee-url";
import { customerSubId } from "./customer-codes";
import { shopeeLink, shopeeMockMode } from "./shopee";
import type { AffiliateConfig, ConvertResult } from "@/types/affiliate";
import { rioConfig, rioLink, RioLinkError } from "./riohub";

const invalidUrl = "Hãy dán link sản phẩm Shopee hoặc TikTok Shop.";
const partnerError = "Tạm thời chưa tạo được link hoàn tiền. Vui lòng thử lại sau.";
const configError = "Dịch vụ chuyển đổi chưa được cấu hình đầy đủ.";

export class AffiliateError extends Error {
  constructor(message: string, public readonly statusCode: 400 | 422 | 429 | 500 | 502 | 503) {
    super(message);
    this.name = "AffiliateError";
  }
}

function httpUrl(value: unknown): URL | undefined {
  if (typeof value !== "string") return;
  const url = URL.parse(value);
  if (url && ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.port) {
    return url;
  }
}

export class AffiliateConverter {
  constructor(private readonly config: AffiliateConfig) {}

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
    if (!isShopeeUrl(parsed) && parsed.hostname !== "tiktok.com" && !parsed.hostname.endsWith(".tiktok.com")) throw new AffiliateError(invalidUrl, 400);
    parsed.hash = "";
    return parsed;
  }

  async generateLink(rawInput: string, userId: string): Promise<ConvertResult> {
    // RioHub accepts short TikTok links directly, including vt.tiktok.com.
    const originalUrl = this.validateUrl(this.extractUrl(rawInput)).href;
    const platform = isShopeeUrl(new URL(originalUrl)) ? "shopee" : "tiktok";
    const mock = platform === "shopee" ? shopeeMockMode(this.config.mockMode) : this.config.mockMode;
    if (mock) {
      const link = new URL("https://mock.aff/" + platform);
      link.searchParams.set("sub1", userId);
      link.searchParams.set("url", originalUrl);
      return { originalUrl, affiliateUrl: link.href, platform, isMock: true };
    }
    if (platform === "shopee") {
      const product = await resolveShopeeProduct(originalUrl).catch(() => {
        throw new AffiliateError(partnerError, 502);
      });
      if (!product) throw new AffiliateError("Không tìm thấy sản phẩm. Hãy dán link đầy đủ từ trang sản phẩm Shopee.", 400);
      const code = await customerSubId(userId).catch(() => {
        throw new AffiliateError("Chưa xác nhận được mã khách hàng. Vui lòng thử lại sau.", 503);
      });
      const affiliateUrl = shopeeLink(product, code);
      if (!affiliateUrl) throw new AffiliateError("Dịch vụ Shopee chưa được cấu hình đầy đủ.", 503);
      return { originalUrl, affiliateUrl, platform, isMock: false };
    }
    const config = rioConfig();
    if (!config) throw new AffiliateError(configError, 503);
    const affiliateUrl = await rioLink(config, originalUrl, userId).catch(error => {
      if (!(error instanceof RioLinkError)) throw new AffiliateError(partnerError, 502);
      switch (error.reason) {
        case "configuration": throw new AffiliateError(configError, 503);
        case "invalid-url": throw new AffiliateError("Hãy kiểm tra lại link sản phẩm TikTok Shop.", 400);
        case "ineligible": throw new AffiliateError("Sản phẩm này chưa đủ điều kiện hoàn tiền. Hãy thử sản phẩm khác.", 422);
        case "rate-limit": throw new AffiliateError("Đã đạt giới hạn tạo link. Vui lòng thử lại sau.", 429);
      }
    });
    if (!affiliateUrl) throw new AffiliateError(partnerError, 502);
    return { originalUrl, affiliateUrl, platform, isMock: false };
  }
}
