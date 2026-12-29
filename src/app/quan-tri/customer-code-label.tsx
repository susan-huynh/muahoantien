import Link from "next/link";
import { displayCustomerCode } from "@/lib/customer-codes";

export async function CustomerCodeLabel({ id, href }: { id: string; href?: string }) {
  const code = <code>{await displayCustomerCode(id, true)}</code>;
  return (
    <p className="customer-code-label">
      <span>Mã khách hàng</span>
      {href ? <Link href={href}>{code}</Link> : code}
    </p>
  );
}
