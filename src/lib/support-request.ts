export const supportTopics = {
  missing: "Thiếu đơn hàng",
  delayed: "Chậm hoàn tiền",
} as const;

export const supportPlatforms = ["shopee", "lazada", "tiktok"] as const;
export const supportMessageLimit = 2000;

export type SupportResult = "idle" | "invalid" | "sign-in" | "rate-limited" | "unavailable" | "failed" | "sent" | "simulated";

type SupportRequest = {
  topic: keyof typeof supportTopics;
  platform: (typeof supportPlatforms)[number];
  orderId: string;
  message: string;
  requestId: string;
};

export function parseSupportRequest(form: FormData): SupportRequest | null {
  const topic = form.get("topic");
  const platform = form.get("platform");
  const orderId = form.get("orderId");
  const message = form.get("message");
  const requestId = form.get("requestId");
  if (topic !== "missing" && topic !== "delayed") return null;
  if (platform !== "shopee" && platform !== "lazada" && platform !== "tiktok") return null;
  if (typeof orderId !== "string" || !/^[a-z0-9][a-z0-9._/-]{0,63}$/i.test(orderId.trim())) return null;
  if (typeof message !== "string" || message.length > supportMessageLimit || !message.trim()) return null;
  if (typeof requestId !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId)) return null;
  return { topic, platform, orderId: orderId.trim(), message: message.trim(), requestId };
}
