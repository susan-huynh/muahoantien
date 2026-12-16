import NextAuth from "next-auth";
import { authOptions, googleLoginEnabled } from "@/lib/auth";

const handler = googleLoginEnabled
  ? NextAuth(authOptions)
  : () => Response.json({ error: "Đăng nhập Google chưa được cấu hình." }, { status: 503 });

export { handler as GET, handler as POST };
