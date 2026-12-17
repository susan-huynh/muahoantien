import { createHash } from "node:crypto";
import { getServerSession, type NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { recordCustomerLogin } from "./customer-accounts";
import { isCustomerTrackingId } from "./tiktok-attribution";

const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
const secret = process.env.NEXTAUTH_SECRET?.trim();

export const googleLoginEnabled = Boolean(clientId && clientSecret && secret);

export const authOptions: NextAuthOptions = {
  providers: clientId && clientSecret && secret
    ? [GoogleProvider({ clientId, clientSecret, checks: ["pkce", "state", "nonce"] })]
    : [],
  secret,
  pages: {
    signIn: "/dang-nhap",
    error: "/dang-nhap",
  },
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  callbacks: {
    signIn({ account, profile }) {
      return account?.provider === "google" && profile?.email_verified === true;
    },
    async jwt({ token, account }) {
      if (account?.provider === "google" && account.providerAccountId) {
        // Derive a stable tracking identifier without sharing the Google ID with the partner.
        const hash = createHash("sha256")
          .update("mua-hoan-tien:google:" + account.providerAccountId)
          .digest("hex");
        const cashbackId = "mht_" + hash.slice(0, 32);
        token.cashbackId = cashbackId;
        if (token.email) {
          await recordCustomerLogin(cashbackId, token.name ?? null, token.email).catch(() => {
            console.warn("Could not record customer login");
          });
        }
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && typeof token.cashbackId === "string") {
        session.user.cashbackId = token.cashbackId;
      }
      return session;
    },
  },
};

export async function getCustomer() {
  if (!googleLoginEnabled) return null;
  const session = await getServerSession(authOptions);
  const user = session?.user;
  return user?.cashbackId ? { cashbackId: user.cashbackId, name: user.name, email: user.email, image: user.image } : null;
}

export function isWalletAdmin(customerId?: string) {
  return Boolean(customerId && isCustomerTrackingId(customerId) && customerId === process.env.WALLET_ADMIN_ID?.trim());
}
