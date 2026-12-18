import type { Metadata } from "next";
import Link from "next/link";
import { cashbackPercent } from "@/lib/order-history";
import { getSupportEmail } from "@/lib/support-mail";
import { SiteHeader } from "../site-header";

export const metadata: Metadata = { title: "Chính sách hoàn tiền và bảo mật | Ví Vui" };
export const dynamic = "force-dynamic";

export default function PolicyPage() {
  const email = getSupportEmail();

  return (
    <>
    <SiteHeader />
    <main className="account-main member-main policy-main wrap" id="main-content" tabIndex={-1}>
      <Link className="guide-link account-back" href="/">Về trang chủ</Link>
      <h1>Chính sách hoàn tiền và bảo mật</h1>
      <nav className="section-links" aria-label="Nội dung chính sách">
        <a href="#hoan-tien">Điều kiện hoàn tiền</a>
        <a href="#rut-tien">Rút tiền</a>
        <a href="#bao-mat">Dữ liệu cá nhân</a>
        <a href="#lien-he">Liên hệ</a>
      </nav>
      <div className="converter converter-form policy-content">
        <section id="hoan-tien" aria-labelledby="policy-cashback">
          <h2 id="policy-cashback">Điều kiện hoàn tiền</h2>
          <p>Đăng nhập, tạo link và đặt hàng qua link đó. Lịch sử đơn hiển thị giao dịch được ghi nhận trong tài khoản trong 90 ngày gần đây.</p>
          <p>Khi mua trên TikTok Shop qua link Ví Vui, bạn nhận {cashbackPercent()}% hoa hồng ghi nhận cho đơn đã được duyệt, làm tròn xuống đến đồng. Khoản dự kiến có thể thay đổi khi đối soát. Đơn bị từ chối không được hoàn tiền.</p>
        </section>
        <section id="rut-tien" aria-labelledby="policy-withdrawal">
          <h2 id="policy-withdrawal">Thời gian nhận tiền và rút về ngân hàng</h2>
          <ul>
            <li><strong>Vào ví.</strong> Tiền khả dụng sau khi đơn được duyệt và hệ thống đồng bộ kết quả. Nếu đơn vừa được duyệt, mở lại Tài khoản sau khoảng 1 phút để kiểm tra. Thời gian duyệt tùy sàn và đợt đối soát.</li>
            <li><strong>Về ngân hàng.</strong> Bạn chọn số tiền trong phạm vi số dư khả dụng và nhập thông tin tài khoản. Khoản rút được giữ trong lúc chờ xử lý và trả lại số dư nếu bị từ chối.</li>
            <li><strong>Theo dõi yêu cầu.</strong> Chuyển khoản được xử lý thủ công. Thời gian nhận tùy lịch xử lý và ngân hàng nhận. Kiểm tra trạng thái trong mục Số dư hoàn tiền.</li>
          </ul>
        </section>
        <section id="bao-mat" aria-labelledby="policy-privacy">
          <h2 id="policy-privacy">Dữ liệu cá nhân</h2>
          <ul>
            <li>Ví Vui dùng mã định danh để gắn đơn hàng với tài khoản. Khi bạn đăng nhập bằng Facebook, Ví Vui chỉ yêu cầu hồ sơ công khai gồm mã định danh, tên và ảnh đại diện. Nếu bạn dùng Google hoặc đăng ký trực tiếp, Ví Vui cũng nhận địa chỉ email. Mật khẩu được lưu dưới dạng băm. Mã giới thiệu dùng để ghi nhận lượt mời. Cookie phiên giúp duy trì đăng nhập.</li>
            <li>Link mua mang mã theo dõi tài khoản để đối tác ghi nhận đơn. Mã đơn, trạng thái và hoa hồng được dùng để đối soát và tính số dư.</li>
            <li>Khi bạn yêu cầu rút, tên đăng nhập giúp quản trị viên nhận diện yêu cầu. Tên ngân hàng, số tài khoản và tên chủ tài khoản được mã hóa và chỉ hiển thị cho người xử lý sau khi duyệt. Dữ liệu nhận tiền đầy đủ được xóa khỏi bản ghi yêu cầu khi hoàn tất hoặc bị từ chối. Lịch sử lưu tên đăng nhập, số tiền, trạng thái và bốn số cuối tài khoản.</li>
            <li>Google và Facebook xử lý đăng nhập khi bạn chọn dịch vụ tương ứng. Đối tác liên kết xử lý theo dõi đơn. Ngân hàng xử lý chuyển khoản theo thông tin cần thiết để nhận tiền.</li>
            <li>Khi bạn gửi yêu cầu hỗ trợ, sàn, mã đơn, nội dung và email phản hồi được gửi đến hộp thư hỗ trợ qua Resend để xử lý yêu cầu.</li>
          </ul>
        </section>
        <section id="lien-he" aria-labelledby="policy-contact">
          <h2 id="policy-contact">Hỗ trợ và quyền về dữ liệu</h2>
          <p>Bạn có thể yêu cầu xem, sửa hoặc xóa thông tin cá nhân, đề nghị hạn chế xử lý hoặc phản ánh về đơn và khoản hoàn.</p>
          <p>Báo thiếu đơn hoặc chậm hoàn tiền trong mục <Link href="/ho-tro">Hỗ trợ đơn hàng</Link>.</p>
          {email && <p>Email hỗ trợ <a href={`mailto:${email}`}>{email}</a>.</p>}
        </section>
      </div>
    </main>
    </>
  );
}
