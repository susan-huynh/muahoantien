export function localWalletSimulationCustomer(env: Partial<NodeJS.ProcessEnv> = process.env) {
  if (env.NODE_ENV !== "development" || env.MOCK_MODE?.trim() !== "true"
    || env.WALLET_DB_BACKEND?.trim() !== "mongodb" || env.MONGODB_DATABASE?.trim() !== "muahoantien_local") return null;

  const url = URL.parse(env.NEXTAUTH_URL?.trim() ?? "");
  if (!url || url.protocol !== "http:" || url.username || url.password
    || !["localhost", "127.0.0.1"].includes(url.hostname)) return null;
  return env.WALLET_SIMULATION_CUSTOMER_ID?.trim() || null;
}
