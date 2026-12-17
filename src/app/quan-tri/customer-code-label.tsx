import Link from "next/link";
import { formatCustomerCode } from "@/lib/customer-code";

export function CustomerCodeLabel({ id, href }: { id: string; href?: string }) {
  const code = <code>{formatCustomerCode(id)}</code>;
  return (
    <p className="customer-code-label">
      <span>Mã khách hàng</span>
      {href ? <Link href={href}>{code}</Link> : code}
    </p>
  );
}
