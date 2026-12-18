export type Platform = "shopee" | "lazada" | "tiktok";

export const PLATFORM_NAMES: Record<Platform, string> = {
  shopee: "Shopee",
  lazada: "Lazada",
  tiktok: "TikTok Shop",
};

export interface AffiliateConfig {
  mockMode: boolean;
}

export interface ConvertRequest {
  url: string;
  requireAccount?: boolean;
}

export interface ConvertResult {
  originalUrl: string;
  affiliateUrl: string;
  platform: Platform;
  isMock?: boolean;
  accountLinked?: boolean;
}
