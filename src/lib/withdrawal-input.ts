export function withdrawalAvailability(available: string, canWithdraw: boolean) {
  if (!canWithdraw) return "unavailable";
  return BigInt(available) > BigInt(0) ? "ready" : "empty";
}

export function parseWithdrawalInput(form: FormData, bankName: string | undefined) {
  const requestKey = form.get("requestKey");
  const amount = form.get("amount");
  const accountNumber = form.get("accountNumber");
  const accountHolder = form.get("accountHolder");
  if (!bankName || typeof requestKey !== "string" || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestKey)
    || typeof amount !== "string" || !/^[1-9][0-9]{0,14}$/.test(amount)
    || typeof accountNumber !== "string" || !/^[0-9]{6,24}$/.test(accountNumber.trim())
    || typeof accountHolder !== "string" || !/^[\p{L}\p{M} .'-]{2,100}$/u.test(accountHolder.trim())) return null;

  return { requestKey, amount: Number(amount), bank: bankName, accountNumber: accountNumber.trim(), accountHolder: accountHolder.trim() };
}
