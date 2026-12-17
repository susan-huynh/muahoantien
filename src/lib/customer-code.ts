const displayedCodePattern = /^mht-((?:[a-f0-9]{8}-){0,3}[a-f0-9]{1,8})$/i;

export function formatCustomerCode(id: string) {
  return id.replace(
    /^mht_([a-f0-9]{8})([a-f0-9]{8})([a-f0-9]{8})([a-f0-9]{8})$/,
    (_, first, second, third, last) => `MHT-${first}-${second}-${third}-${last}`.toUpperCase(),
  );
}

export function customerCodeSearchTerm(query: string) {
  const match = displayedCodePattern.exec(query);
  return match ? `mht_${match[1].replaceAll("-", "").toLowerCase()}` : query;
}
