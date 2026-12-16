import assert from "node:assert/strict";
import test from "node:test";
import { localWalletSimulationCustomer } from "../src/lib/wallet-simulation.ts";

const config = {
  NODE_ENV: "development",
  MOCK_MODE: "true",
  WALLET_DB_BACKEND: "mongodb",
  MONGODB_DATABASE: "muahoantien_local",
  NEXTAUTH_URL: "http://localhost:3000",
  WALLET_SIMULATION_CUSTOMER_ID: "mht_00000000000000000000000000000001",
};

test("wallet simulation selects only the opted-in account on localhost", () => {
  assert.equal(localWalletSimulationCustomer(config), config.WALLET_SIMULATION_CUSTOMER_ID);
  assert.equal(localWalletSimulationCustomer({ ...config, NEXTAUTH_URL: "http://127.0.0.1:3000" }), config.WALLET_SIMULATION_CUSTOMER_ID);
  assert.equal(localWalletSimulationCustomer({ ...config, WALLET_SIMULATION_CUSTOMER_ID: "" }), null);
});

test("wallet simulation stays disabled in production, live mode and other databases", () => {
  for (const override of [
    { NODE_ENV: "production" },
    { MOCK_MODE: "false" },
    { WALLET_DB_BACKEND: "postgres" },
    { MONGODB_DATABASE: "muahoantien_public" },
    { NEXTAUTH_URL: "http://localhost.example" },
    { NEXTAUTH_URL: "https://muahoantien-production.up.railway.app" },
  ]) {
    assert.equal(localWalletSimulationCustomer({ ...config, ...override }), null);
  }
});
