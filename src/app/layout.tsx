import type { Metadata, Viewport } from "next";
import "./globals.css";

const title = "Mua Hoàn Tiền — Đổi link mua hàng";
const description = "Tạo link hoàn tiền từ link sản phẩm Shopee, Lazada hoặc TikTok Shop.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, locale: "vi_VN", type: "website" },
  other: { "page-type": "software", "site-kind": "software" },
};

export const viewport: Viewport = { themeColor: "#edf3ec" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" data-type="software" data-radius="round">
      <body>{children}</body>
    </html>
  );
}
