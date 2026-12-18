"use server";

import { headers } from "next/headers";
import { getCustomer } from "@/lib/auth";
import { createRateLimiter } from "@/lib/rate-limit";
import { getSupportDelivery, sendSupportMail, supportReplyEmail } from "@/lib/support-mail";
import { parseSupportRequest, supportTopics, type SupportResult } from "@/lib/support-request";
import { PLATFORM_NAMES } from "@/types/affiliate";

const checkSupportLimit = createRateLimiter(5, 10 * 60_000);

export async function submitSupport(_previous: SupportResult, form: FormData): Promise<SupportResult> {
  const origin = URL.parse(process.env.NEXTAUTH_URL?.trim() ?? "")?.origin;
  if (!origin || (await headers()).get("origin") !== origin) return "unavailable";

  const customer = await getCustomer();
  if (!customer) return "sign-in";
  const request = parseSupportRequest(form);
  if (!request) return "invalid";
  const delivery = getSupportDelivery();
  if (!delivery) return "unavailable";
  const replyTo = supportReplyEmail(customer.email, form);
  if (delivery.mode === "email" && !replyTo) return "invalid";
  if (!checkSupportLimit(customer.cashbackId).allowed) return "rate-limited";

  return sendSupportMail(delivery, {
    ...request, topic: supportTopics[request.topic], marketplace: PLATFORM_NAMES[request.platform],
    customerId: customer.cashbackId, replyTo,
  });
}
