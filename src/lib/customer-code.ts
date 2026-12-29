const displayedCodePattern = /^mht-((?:[a-f0-9]{8}-){0,3}[a-f0-9]{1,8})$/i;
const trackingTagPattern = /^(mht_[a-f0-9]{32})[.-][a-f0-9]{32}$/i;

// Display only. A shared prefix must never select an account for a wallet operation.
export function formatCustomerCode(id: string) {
  return id.replace(/^mht_([a-f0-9]{8})([a-f0-9]{4})[a-f0-9]{20}$/,
    (_, first, second) => 'MHT-' + first.toUpperCase() + '-' + second.toUpperCase());
}

// Preserve exact searches when a full ID or tracking tag is pasted.
export function formatCustomerSearch(id: string) {
  if (/^mht_[a-f0-9]{12}$/.test(id)) return ('MHT-' + id.slice(4, 12) + '-' + id.slice(12)).toUpperCase();
  return id.replace(
    /^mht_([a-f0-9]{8})([a-f0-9]{8})([a-f0-9]{8})([a-f0-9]{8})$/,
    (_, first, second, third, last) => `MHT-${first}-${second}-${third}-${last}`.toUpperCase(),
  );
}

// Only for admin search. Order attribution still verifies the signature separately.
export function customerIdForTagSearch(query: string) {
  // Search only, never use a parsed SubID as proof of a purchase.
  const shopee = /^vivui-([a-f0-9]{16})-([a-f0-9]{16})-[a-f0-9]{16}-[a-f0-9]{16}$/i.exec(query);
  if (shopee) return "mht_" + (shopee[1] + shopee[2]).toLowerCase();
  return trackingTagPattern.exec(query)?.[1].toLowerCase();
}

export function customerCodeSearchTerm(query: string) {
  const id = customerIdForTagSearch(query);
  if (id) return id;
  const match = displayedCodePattern.exec(query);
  return match ? `mht_${match[1].replaceAll("-", "").toLowerCase()}` : query;
}
