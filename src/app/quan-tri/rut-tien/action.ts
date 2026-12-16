"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { reviewWithdrawal } from "@/lib/wallet";
import { localWalletSimulationCustomer } from "@/lib/wallet-simulation";

type Result = Awaited<ReturnType<typeof reviewWithdrawal>> | { kind: "idle" | "invalid" };

export async function submitReview(_previous: Result, form: FormData): Promise<Result> {
  const origin = URL.parse(process.env.NEXTAUTH_URL?.trim() ?? "")?.origin;
  if (!origin || (await headers()).get("origin") !== origin) return { kind: "forbidden" };
  const id = form.get("id");
  const operation = form.get("operation");
  const rawReference = form.get("reference");
  const simulation = Boolean(localWalletSimulationCustomer());
  const reference = simulation && typeof id === "string" ? `SIM-${id.toUpperCase()}`
    : typeof rawReference === "string" ? rawReference.trim().toUpperCase() : "";
  if (typeof id !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
    || (operation !== "approve" && operation !== "reject" && operation !== "paid" && operation !== "reveal")
    || (operation === "paid" && (!/^[A-Z0-9][A-Z0-9._/-]{2,79}$/.test(reference) || form.get("transferred") !== "yes"))
    || (operation === "reject" && form.get("notTransferred") !== "yes")) return { kind: "invalid" };

  const result = await reviewWithdrawal(id, operation, reference);
  if (result.kind === "done") {
    revalidatePath("/quan-tri/rut-tien");
    revalidatePath("/dang-nhap");
  }
  return result;
}
