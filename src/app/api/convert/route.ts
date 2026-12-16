import { AffiliateConverter, AffiliateError } from "@/lib/affiliate";
import { getCustomer } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import type { ConvertRequest } from "@/types/affiliate";

function isConvertRequest(value: unknown): value is ConvertRequest {
  if (!value || typeof value !== "object") return false;
  const body = value as Partial<Record<keyof ConvertRequest, unknown>>;
  return typeof body.url === "string" && body.url.trim().length > 0 && body.url.length <= 8192
    && (body.requireAccount === undefined || typeof body.requireAccount === "boolean");
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const limit = checkRateLimit(ip);
  if (!limit.allowed) {
    return Response.json(
      { error: "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau một phút." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  try {
    const body: unknown = await request.json().catch(() => null);
    if (!isConvertRequest(body)) {
      throw new AffiliateError("Hãy gửi link hoặc đoạn chia sẻ hợp lệ để chuyển đổi.", 400);
    }

    const customer = await getCustomer();
    if (body.requireAccount && !customer) {
      return Response.json({ error: "Phiên đã hết hạn. Hãy đăng nhập lại để tạo link cho tài khoản của bạn." }, { status: 401 });
    }

    const mockMode = process.env.MOCK_MODE?.trim().toLowerCase() !== "false";
    const provider = process.env.AFFILIATE_PROVIDER?.trim().toLowerCase() || "accesstrade";
    if (!mockMode && provider !== "accesstrade") {
      throw new AffiliateError("Nhà cung cấp affiliate chưa được hỗ trợ.", 500);
    }

    const converter = new AffiliateConverter({
      mockMode,
      apiKey: process.env.AFFILIATE_API_KEY?.trim(),
      affiliateId: process.env.AFFILIATE_ID?.trim(),
      apiEndpoint: process.env.AFFILIATE_API_ENDPOINT?.trim(),
      tiktokApiEndpoint: process.env.AFFILIATE_TIKTOK_API_ENDPOINT?.trim()
        || "https://api.accesstrade.vn/v2/tiktokshop_product_feeds/create_link?minify=true",
      campaignIds: {
        shopee: process.env.AFFILIATE_SHOPEE_CAMPAIGN_ID?.trim(),
        lazada: process.env.AFFILIATE_LAZADA_CAMPAIGN_ID?.trim(),
      },
    });
    const result = await converter.generateLink(body.url, customer?.cashbackId);
    return Response.json({ ...result, accountLinked: Boolean(customer) && !result.isMock });
  } catch (error) {
    if (error instanceof AffiliateError) {
      return Response.json({ error: error.message }, { status: error.statusCode });
    }
    return Response.json({ error: "Có lỗi xảy ra khi chuyển đổi link. Vui lòng thử lại." }, { status: 500 });
  }
}
