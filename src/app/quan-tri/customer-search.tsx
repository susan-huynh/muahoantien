"use client";

import { customerIdForTagSearch, formatCustomerSearch } from "@/lib/customer-code";

export function CustomerSearch({ query, directory = false }: { query: string; directory?: boolean }) {
  return (
    <input type="search" name="q" maxLength={120} defaultValue={formatCustomerSearch(query)}
      id={directory ? "customer-search" : undefined}
      aria-label={directory ? undefined : "Tìm đơn hàng"}
      placeholder={directory ? undefined : "Mã đơn, tên, email, mã khách hoặc SubID"}
      onChange={event => {
        // Keep pasted tracking signatures out of GET URLs and browser history.
        const input = event.currentTarget;
        const id = customerIdForTagSearch(input.value.trim());
        if (id) input.value = formatCustomerSearch(id);
      }}
    />
  );
}
