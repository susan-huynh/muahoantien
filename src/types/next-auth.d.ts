import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Profile {
    email_verified?: boolean;
  }

  interface Session {
    user?: DefaultSession["user"] & { cashbackId?: string };
  }
}
