# Product
<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router), TypeScript và Tailwind CSS. Luồng tạo link dùng `fetch` của Node.js/Next.js và API chuẩn của trình duyệt. Phần đăng nhập Google dùng Auth.js.

## Users

Người mua hàng trực tuyến đã có link sản phẩm hoặc đoạn văn bản chia sẻ từ Shopee, Lazada hay TikTok Shop. Họ cần đổi link đó thành link mua hàng có thể ghi nhận lượt giới thiệu phục vụ hoàn tiền, rồi sao chép link hoặc mở link để tiếp tục mua.

## Product Purpose

Mua Hoàn Tiền là ứng dụng web chuyển link sản phẩm từ ba sàn được hỗ trợ thành link affiliate của chủ hệ thống. MVP thành công khi người mua có thể dán nội dung đã sao chép từ sàn, nhận link tương ứng và dùng ngay, hoặc hiểu cách xử lý khi yêu cầu thất bại.

## Positioning

Một luồng chuyển đổi dùng chung cho Shopee, Lazada và TikTok Shop. Người mua có thể dán cả đoạn chia sẻ từ ứng dụng của sàn. Link đầu ra gắn tài khoản affiliate của chủ hệ thống. Link tạo sau khi đăng nhập mang mã tài khoản qua SubID để hỗ trợ đối soát về sau. Hệ thống dùng giá trị `guest` cho link khách.

## Operating Context

- Luồng mua hàng bắt đầu ở sàn và có thể diễn ra trên điện thoại. Người mua dán link hoặc nội dung chia sẻ, lấy link, rồi sao chép hoặc mở link để quay lại sàn.
- Người vận hành có thể thử luồng bằng chế độ giả lập mà không cần gọi API đối tác. Kết quả giả lập phải được nhận biết rõ là kết quả thử nghiệm.

## Capabilities and Constraints

- Nhận link đầy đủ, link rút gọn hoặc văn bản có chứa link. Chỉ hỗ trợ URL HTTP(S) thuộc các miền được cho phép của Shopee, Lazada và TikTok.
- Dùng AccessTrade làm nhà cung cấp mặc định theo đặc tả MVP. Khóa API và mã affiliate được cấu hình qua biến môi trường phía máy chủ.
- Giao diện hỗ trợ điện thoại. Luồng chuyển đổi có phản hồi khi đang xử lý, thông báo lỗi rõ ràng và xác nhận khi sao chép thành công.
- Giai đoạn 1 tạo link phục vụ ghi nhận affiliate. Phần tài khoản bổ sung đăng nhập Google và tự gắn SubID ổn định từ tài khoản đã xác minh vào link tạo sau khi đăng nhập.
- Người mua vẫn có thể tạo link khách. Link khách và link thử nghiệm không được giao diện đánh dấu là đã gắn tài khoản.
- Mục Tài khoản hiển thị lịch sử đối soát đơn Shopee, Lazada và TikTok Shop trong 90 ngày gần nhất. Đơn phải có mã theo dõi khớp với phiên đăng nhập.
- Ví ghi nhận 80% hoa hồng đủ điều kiện từ Shopee, Lazada và TikTok Shop sau khi AccessTrade xác nhận đơn. Khách gửi yêu cầu rút tiền về ngân hàng từ số dư khả dụng. Người vận hành xử lý chuyển khoản thủ công.

## Product Principles

- Chấp nhận nội dung theo cách người mua thường sao chép từ sàn, để họ không cần tự tách link.
- Sau khi chuyển đổi thành công, cho phép người mua sao chép link hoặc tiếp tục mua ngay.
- Phân biệt rõ link thử nghiệm với link affiliate thật và tránh hứa hẹn khoản hoàn tiền khi mới tạo link.

## Evidence on Hand

Bản đặc tả `CONTRUCTOR.md` đã được xác nhận làm nguồn cho phạm vi MVP. Tại thời điểm khởi tạo, workspace chưa có mã ứng dụng hoặc tích hợp đối tác đã được kiểm chứng.
