import { createHash } from "node:crypto";
import { getServerSession, type NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Facebook from "next-auth/providers/facebook";
import { authenticate, ensureReferralMember } from "./members";
import { orderSyncDisabled } from "./order-sync-policy";
import GoogleProvider from "next-auth/providers/google";
import { customerSubId } from "./customer-codes";
import { recordCustomerLogin } from "./customer-accounts";
import { isCustomerTrackingId } from "./tiktok-attribution";

const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
const secret = process.env.NEXTAUTH_SECRET?.trim();

export const googleLoginEnabled = Boolean(clientId && clientSecret && secret);

const facebookId = process.env.FACEBOOK_CLIENT_ID?.trim();
const facebookSecret = process.env.FACEBOOK_CLIENT_SECRET?.trim();
export const loginOptions = {
  google: googleLoginEnabled,
  facebook: Boolean(facebookId && facebookSecret && secret),
  email: Boolean(secret && (process.env.WALLET_DB_BACKEND?.trim() === "mongodb"
    ? process.env.MONGODB_URI?.trim() : process.env.DATABASE_URL?.trim())),
};

export const authOptions: NextAuthOptions = {
  providers: [
    ...(clientId && clientSecret && secret
      ? [GoogleProvider({ clientId, clientSecret, checks: ["pkce", "state", "nonce"] })] : []),
    ...(facebookId && facebookSecret && secret ? [Facebook({
      clientId: facebookId, clientSecret: facebookSecret,
      // Explicitly override both NextAuth defaults so Facebook never requests email.
      authorization: { url: "https://www.facebook.com/dialog/oauth", params: { scope: "public_profile" } },
      userinfo: { params: { fields: "id,name,picture" } },
      profile(profile) {
        return {
          id: profile.id,
          name: profile.name ?? null,
          email: null,
          image: profile.picture?.data?.url ?? null,
        };
      },
      checks: ["state"],
    })] : []),
    ...(loginOptions.email ? [Credentials({
      credentials: { login: {}, password: {}, username: {}, referral: {}, mode: {} },
      async authorize(input, request) {
        if (!input) return null;
        const ip = String(request.headers?.["x-forwarded-for"] ?? "local").split(",")[0].trim();
        try {
          return await authenticate(input, ip);
        } catch {
          return null;
        }
      },
    })] : []),
  ],
  secret,
  pages: {
    signIn: "/dang-nhap",
    error: "/dang-nhap",
  },
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  callbacks: {
    signIn({ account, profile }) {
      return account?.provider === "credentials" || account?.provider === "facebook" ||
        (account?.provider === "google" && profile?.email_verified === true);
    },
    async jwt({ token, account, user }) {
      if (account && user) {
        const cashbackId = account.provider === "credentials" ? user.id :
          "mht_" + createHash("sha256").update("mua-hoan-tien:" + account.provider + ":" + account.providerAccountId)
            .digest("hex").slice(0, 32);
        token.cashbackId = cashbackId;
        await customerSubId(cashbackId).catch(() => {
          // A temporary registry outage must not block sign-in or TikTok conversions.
          console.warn("Could not reserve customer code");
        });
        await recordCustomerLogin(cashbackId, token.name ?? null, token.email ?? "").catch(() => {
          console.warn("Could not record customer login");
        });
        if (orderSyncDisabled() && account.provider !== "credentials") {
          await ensureReferralMember(cashbackId).catch(() => console.warn("Could not initialize referral code"));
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
  if (!secret) return null;
  const session = await getServerSession(authOptions);
  const user = session?.user;
  return user?.cashbackId ? { cashbackId: user.cashbackId, name: user.name, email: user.email, image: user.image } : null;
}

export function isWalletAdmin(customerId?: string) {
  return Boolean(customerId && isCustomerTrackingId(customerId) && customerId === process.env.WALLET_ADMIN_ID?.trim());
}
