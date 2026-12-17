import Link from "next/link";
import { SiteHeader } from "./site-header";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="account-main access-main wrap" id="main-content" tabIndex={-1}>
        <section className="converter converter-form access-intro">
          <h1>Không tìm thấy trang</h1>
          <p>Hãy kiểm tra địa chỉ hoặc quay về trang tạo link hoàn tiền.</p>
          <Link className="action secondary-action" href="/">Về trang tạo link</Link>
        </section>
      </main>
    </>
  );
}
