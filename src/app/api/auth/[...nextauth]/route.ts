import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth";

const handler = authOptions.secret && authOptions.providers.length
  ? NextAuth(authOptions)
  : () => Response.json({ error: "Đăng nhập chưa được cấu hình." }, { status: 503 });

export { handler as GET, handler as POST };
