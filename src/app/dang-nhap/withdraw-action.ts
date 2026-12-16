"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getCustomer } from "@/lib/auth";
import { isCustomerTrackingId } from "@/lib/tiktok-attribution";
import banks from "@/lib/vietnam-banks.json";
import { requestWithdrawal } from "@/lib/wallet";
import { parseWithdrawalInput } from "@/lib/withdrawal-input";
import { localWalletSimulationCustomer } from "@/lib/wallet-simulation";

type Result = "idle" | "received" | "invalid" | "insufficient" | "unavailable" | "sign-in";

export async function submitWithdrawal(_previous: Result, form: FormData): Promise<Result> {
  const configuredOrigin = URL.parse(process.env.NEXTAUTH_URL?.trim() ?? "")?.origin;
  if (!configuredOrigin || (await headers()).get("origin") !== configuredOrigin) return "unavailable";

  const customer = await getCustomer();
  if (!customer || !isCustomerTrackingId(customer.cashbackId)) return "sign-in";
  if (localWalletSimulationCustomer() === customer.cashbackId) {
    form.set("accountNumber", "0000000000");
    form.set("accountHolder", "TÀI KHOẢN THỬ");
  }
  const bankId = form.get("bank");
  const input = parseWithdrawalInput(form, banks.find(({ bin }) => bin === bankId)?.shortName);
  if (!input) return "invalid";
  const { requestKey, amount, ...details } = input;
  const result = await requestWithdrawal(customer, requestKey, amount, details);
  if (result === "received" || result === "insufficient") revalidatePath("/dang-nhap");
  return result;
}
