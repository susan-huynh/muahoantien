import { createHash } from "node:crypto";

function emailAddress(value: string | undefined | null) {
  const address = value?.trim();
  return address && /^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(address) ? address : null;
}

export function getSupportEmail() {
  return emailAddress(process.env.SUPPORT_EMAIL);
}

export function supportReplyEmail(accountEmail: string | null | undefined, form: FormData) {
  const value = accountEmail || form.get("replyEmail");
  return typeof value === "string" && value.length <= 254 ? emailAddress(value) : null;
}

type Delivery = { mode: "simulation" } | { mode: "email"; from: string; to: string; key: string };

export function getSupportDelivery(env: Partial<NodeJS.ProcessEnv> = process.env): Delivery | null {
  const mock = env.MOCK_MODE?.trim().toLowerCase();
  const supportLive = env.NODE_ENV === "development" && env.SUPPORT_EMAIL_MODE?.trim() === "live";
  if (!supportLive && mock === "true" && env.NODE_ENV === "development") return { mode: "simulation" };
  if (!supportLive && mock !== "false") return null;

  const from = emailAddress(env.SUPPORT_FROM_EMAIL);
  const to = emailAddress(env.SUPPORT_EMAIL);
  const key = env.RESEND_API_KEY?.trim();
  return from && to && key ? { mode: "email", from, to, key } : null;
}

export async function sendSupportMail(delivery: Delivery, request: {
  topic: string; marketplace: string; orderId: string; message: string; requestId: string;
  customerId: string; replyTo: string | null | undefined;
}, send: typeof fetch = fetch) {
  if (delivery.mode === "simulation") return "simulated" as const;
  const replyTo = emailAddress(request.replyTo);
  const payload = {
    from: `Ví Vui <${delivery.from}>`,
    to: [delivery.to],
    subject: `[Ví Vui] ${request.topic} · ${request.marketplace} · ${request.orderId}`,
    text: `Vấn đề: ${request.topic}\nSàn: ${request.marketplace}\nMã đơn: ${request.orderId}\n\n${request.message}`,
    ...(replyTo ? { reply_to: [replyTo] } : {}),
  };
  const body = JSON.stringify(payload);
  const key = createHash("sha256").update(JSON.stringify([request.customerId, request.requestId, body])).digest("hex");

  try {
    const response = await send("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${delivery.key}`, "Content-Type": "application/json", "Idempotency-Key": `support/${key}` },
      body,
    });
    if (!response.ok) {
      await response.body?.cancel();
      return "failed" as const;
    }
    const result = await response.json();
    return typeof result?.id === "string" && result.id.length > 0 ? "sent" as const : "failed" as const;
  } catch {
    return "failed" as const;
  }
}
