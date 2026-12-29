import { randomBytes } from "node:crypto";

export type CodeStore = {
  lookup: (id: string) => Promise<string | undefined>;
  claim: (id: string, code: string) => Promise<boolean>;
};

// Both customer ID and code are unique. A losing writer must read the winner
// before retrying, even if the concurrent request was for the same customer.
export async function allocateCode(id: string, store: CodeStore) {
  if (!/^mht_[a-f0-9]{32}$/.test(id)) throw new Error("Invalid customer ID");
  const current = await store.lookup(id);
  if (current) return current;
  for (let attempt = 0; attempt < 8; attempt++) {
    const suffix = attempt ? randomBytes(6).toString("hex") : id.slice(4, 16);
    const code = "MHT" + suffix.toUpperCase();
    if (await store.claim(id, code)) return code;
    const winner = await store.lookup(id);
    if (winner) return winner;
  }
  throw new Error("Cannot reserve a unique customer code");
}

export function compactCode(input: string) {
  const match = /^MHT(?:([A-F0-9]{12})(?:----)?|-([A-F0-9]{8})-([A-F0-9]{4}))$/i.exec(input.trim());
  if (match) return "MHT" + (match[1] || match[2] + match[3]).toUpperCase();
}
