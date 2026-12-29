import { AffiliateConverter, AffiliateError } from "@/lib/affiliate";
import { recordShopeeLink } from "@/lib/shopee-history";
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
    if (!customer) {
      return Response.json({ error: "Phiên đã hết hạn. Hãy đăng nhập lại để tạo link cho tài khoản của bạn." }, { status: 401 });
    }

    const mockMode = process.env.MOCK_MODE?.trim().toLowerCase() !== "false";
    const converter = new AffiliateConverter({ mockMode });
    const result = await converter.generateLink(body.url, customer.cashbackId);
    if (result.platform === "shopee" && !result.isMock) {
      await recordShopeeLink(customer.cashbackId, result.affiliateUrl).catch(() => {
        throw new AffiliateError("Chưa lưu được lịch sử link Shopee. Vui lòng thử lại sau.", 503);
      });
    }
    return Response.json({ ...result, accountLinked: !result.isMock });
  } catch (error) {
    if (error instanceof AffiliateError) {
      return Response.json({ error: error.message }, { status: error.statusCode });
    }
    return Response.json({ error: "Có lỗi xảy ra khi chuyển đổi link. Vui lòng thử lại." }, { status: 500 });
  }
}
