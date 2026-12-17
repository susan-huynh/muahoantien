import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";

const title = "Ví Vui — Mua sắm thả ga, tiền về vui ví.";
const description = "Tạo link hoàn tiền từ link sản phẩm Shopee, Lazada hoặc TikTok Shop.";
const siteOrigin = URL.parse(process.env.NEXTAUTH_URL?.trim() ?? "")?.origin;

export const metadata: Metadata = {
  metadataBase: URL.parse(siteOrigin ?? "") ?? undefined,
  title,
  description,
  openGraph: { siteName: "Ví Vui", title, description, locale: "vi_VN", type: "website" },
  other: { "page-type": "software", "site-kind": "software" },
};

export const viewport: Viewport = { themeColor: "#f7f8f4" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" data-type="software" data-radius="round" suppressHydrationWarning>
      <body>
        {children}
        <Script id="home-entrance" strategy="beforeInteractive">
          {'if (matchMedia("(prefers-reduced-motion: no-preference)").matches) document.documentElement.classList.add("m-enter")'}
        </Script>
      </body>
    </html>
  );
}
