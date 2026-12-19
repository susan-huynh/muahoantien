# Mua Hoàn Tiền

Ví Vui tạo link TikTok Shop qua RioHub và gắn mã theo dõi với tài khoản đăng nhập.

## Chạy trên máy

Dùng Node.js 22 trở lên.

```powershell
npm ci
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000). Có thể dán link của sàn hoặc cả đoạn chia sẻ. Mặc định, ứng dụng trả link giả lập và nút **Mua ngay** dùng link gốc.

## Kết nối RioHub

Đặt MOCK_MODE=false, RIOHUB_API_KEY và RIOHUB_CREATOR_USERNAME của creator đã kết nối tại [RioHub](https://riohub.vn/tiktok-shop-developer). Khởi động lại sau khi đổi cấu hình. Máy chủ gửi link trực tiếp hoặc link rút gọn TikTok đến POST /partner/tiktok/affiliate/links với sub_id đã ký.

`POST /api/convert` nhận `{ "url": "<link hoặc đoạn chia sẻ>", "requireAccount": true }`. API yêu cầu đăng nhập, trả 401 khi thiếu phiên và lấy SubID từ phiên phía máy chủ. Giới hạn 20 yêu cầu mỗi phút trên một IP trong mỗi tiến trình. Khi vận hành sau reverse proxy, cấu hình proxy ghi đè `X-Forwarded-For` bằng địa chỉ đáng tin cậy.

## Tài khoản và quản trị

Cấu hình `NEXTAUTH_SECRET`, `NEXTAUTH_URL` và cơ sở dữ liệu ví. Đăng ký bằng email dùng tên tài khoản duy nhất và mật khẩu từ 10 đến 128 ký tự. Lần đầu dịch vụ cần quyền tạo bảng hoặc chỉ mục cho `vivui_members`. Các phương thức đăng nhập có định danh ví riêng. Mã giới thiệu nhập một lần khi đăng ký hoặc ở Thông tin tài khoản.

Để bật Facebook, điền `FACEBOOK_CLIENT_ID` và `FACEBOOK_CLIENT_SECRET` của ứng dụng Meta, đăng ký URL chuyển hướng `https://muahoantien-production.up.railway.app/api/auth/callback/facebook` hoặc URL tương ứng với tên miền đang chạy.

Đăng nhập Facebook chỉ yêu cầu `public_profile` và đọc `id,name,picture`. Ví được nhận diện bằng ID Facebook của ứng dụng. Không cần bật quyền `email` trên Meta. Khi chạy trên máy, URL chuyển hướng là `http://localhost:3000/api/auth/callback/facebook`.

## Đăng nhập Google

Tạo OAuth client loại **Web application** trong Google Cloud và thêm các redirect URI tương ứng với môi trường bạn dùng:

- `http://localhost:3000/api/auth/callback/google`
- `https://muahoantien-production.up.railway.app/api/auth/callback/google`

Điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXTAUTH_URL` (địa chỉ gốc của môi trường) và `NEXTAUTH_SECRET` trong cấu hình phía máy chủ. Dùng một bí mật phiên ngẫu nhiên riêng cho mỗi môi trường. Có thể tạo giá trị bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.

Khi chạy local, lưu các giá trị vào `.env.local`. Trên Railway, lưu chúng trong **Variables** của dịch vụ. Nếu Google OAuth đang ở chế độ **Testing**, thêm tài khoản dùng thử vào danh sách **Test users**. Sau khi cấu hình, khởi động lại ứng dụng và mở `/dang-nhap`. Máy chủ tự gắn SubID vào link tạo sau khi đăng nhập.

[Hướng dẫn OpenID Connect của Google](https://developers.google.com/identity/openid-connect/openid-connect)

## Lịch sử đơn hàng

Máy chủ đọc GET /partner/tiktok/affiliate/orders của RioHub trong 90 ngày, mặc định mỗi 15 phút. Các dòng SKU được gộp theo đơn. Khi đối soát, dùng actual_commission đã gồm điều chỉnh. Nếu có AFFILIATE_API_KEY, máy chủ đọc thêm báo cáo AccessTrade 90 ngày để tiếp tục theo dõi các đơn cũ, kể cả đơn chờ đối soát. Hai nguồn được khớp theo sàn và mã đơn. Quản trị viên mở Quản lý tài khoản, chọn người mua để xem lịch sử. Đơn cũ đã ghi có vẫn hiển thị từ dữ liệu ví. Chỉ xử lý thay đổi được báo cáo rõ ràng.

Trang Đơn hàng, bảng tổng quan và lịch sử mua sắm trong quản trị tự làm mới sau mỗi 90 giây khi đang hiển thị. Chỉ đơn đã xuất hiện trong báo cáo và khớp mã theo dõi đã ký mới được gắn với khách. Khi thiếu `sub_id`, hệ thống kiểm tra `trace_id` của link SPECIFIC hoặc cặp `sub1` và `sub2` có chữ ký hợp lệ. Tạo link không tạo đơn. Đơn đang chờ được hiển thị ngay cả khi chưa có hoa hồng dự kiến. Đơn đã duyệt cần có hoa hồng thực tế để đồng bộ tiền vào ví.

Đặt `ORDER_SYNC_INTERVAL_SECONDS=0` để tắt lịch chạy nền. Có thể đổi chu kỳ từ 120 đến 86.400 giây cho chế độ thật. Bản localhost dùng MongoDB ở chế độ mô phỏng mặc định cập nhật `order_history_demo` mỗi 30 giây, tối thiểu 10 giây, và chỉ cập nhật phần hiển thị lịch sử đơn. Lịch nền chạy khi tiến trình web hoạt động. Nếu Railway cho dịch vụ ngủ, đồng bộ tiếp tục khi dịch vụ thức.

`CASHBACK_COMMISSION_PERCENT` là số nguyên từ 0 đến 100, mặc định 80. Tiền hoàn dự kiến lấy hoa hồng publisher (`pub_commission`) nhân với tỷ lệ này, làm tròn xuống đến đồng. Đơn bị từ chối hiển thị 0 ₫. Đơn đối soát một phần chờ xác định hoa hồng đủ điều kiện. Số dư và chi trả thực tế là quy trình riêng.

## Hỗ trợ đơn hàng

Khách đăng nhập, mở **Hỗ trợ đơn hàng** trong mục **Tài khoản**, rồi chọn vấn đề, sàn, nhập mã đơn và nội dung. Nếu tài khoản không có email, khách nhập địa chỉ nhận phản hồi riêng cho yêu cầu đó.

Để bật gửi thật, xác minh tên miền gửi trong Resend rồi đặt các biến phía máy chủ sau và dùng `MOCK_MODE=false`:

| Biến | Giá trị |
| --- | --- |
| `SUPPORT_EMAIL` | Hộp thư bạn muốn nhận yêu cầu hỗ trợ. |
| `SUPPORT_FROM_EMAIL` | Địa chỉ gửi thuộc tên miền đã xác minh trong Resend. |
| `RESEND_API_KEY` | Khóa có quyền gửi email trong Resend. |

Lưu cấu hình trên máy trong `.env.local` hoặc trong **Variables** của dịch vụ Railway. Khởi động lại ứng dụng sau khi cấu hình. `next dev` với `MOCK_MODE=true` mặc định mô phỏng việc gửi. Để thử riêng email thật trên máy, đặt thêm `SUPPORT_EMAIL_MODE=live` trong `.env.local`. Tuỳ chọn này giữ chế độ mô phỏng cho ví và đơn hàng.

[Xác minh tên miền gửi trong Resend](https://resend.com/docs/dashboard/domains/introduction)

## Ví hoàn tiền và yêu cầu rút

Dùng cơ sở dữ liệu riêng cho từng môi trường. Đặt `WALLET_DB_BACKEND=postgres` với `DATABASE_URL` hoặc `WALLET_DB_BACKEND=mongodb` với `MONGODB_URI` và `MONGODB_DATABASE`. Đặt `WALLET_BANK_KEY` phía máy chủ. Tạo khóa riêng cho môi trường mới bằng `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`. Giữ nguyên khóa khi đổi cơ sở dữ liệu để có thể đọc các yêu cầu đang chờ. `npm start` chuẩn bị ví theo backend đang chọn. Với `npm run dev`, chạy `npm run wallet -- migrate` trước bằng Node.js 24. `NEXTAUTH_URL` phải khớp địa chỉ khách mở vì form kiểm tra nguồn gửi.

Ví áp dụng báo cáo hoàn chỉnh trong tác vụ đồng bộ định kỳ, khi khách mở mục Tài khoản hoặc gửi yêu cầu rút. Đơn đã duyệt đầy đủ và có hoa hồng dương được ghi vào ví một lần theo mã đơn. Yêu cầu đang chờ giữ tiền ngay, khoản đã chi trả vẫn được trừ và khoản bị từ chối được trả lại số dư. Nếu đơn được điều chỉnh trong kỳ báo cáo, số dư được tính lại. Ví giữ các khoản đã ghi nhận sau khi đơn nằm ngoài kỳ 90 ngày. Khi RioHub trả báo cáo thiếu, khách vẫn xem được số dư đã lưu và tạm thời chưa gửi được yêu cầu mới.

Đặt `WALLET_ADMIN_ID` phía máy chủ bằng `user.cashbackId` từ `/api/auth/session` trong phiên của người quản trị. Mở **Quản trị** từ Thông tin tài khoản để xem biểu đồ và tìm đơn ở `/quan-tri`. Mở **Menu quản trị → Yêu cầu rút tiền** để xử lý rút tiền. Trang hiển thị yêu cầu đang chờ, đã chi trả và đã từ chối. Sau khi duyệt, yêu cầu chuyển sang **Chờ chuyển khoản** và quản trị viên có thể mở thông tin ngân hàng. Chỉ ghi nhận **Đã chi trả** sau khi chuyển thành công và có mã giao dịch ngân hàng. Mã giao dịch chỉ dùng được một lần. Từ chối khi chưa chuyển khoản sẽ trả lại số tiền đang giữ cho khách.

Người vận hành cũng có thể dùng terminal riêng có quyền truy cập cơ sở dữ liệu đang chọn và khóa mã hóa. Các lệnh xem thông tin ngân hàng và ghi nhận chi trả yêu cầu duyệt trên trang quản trị trước.

- `npm run wallet -- list` xem hàng đợi đang chờ với bốn số cuối của tài khoản ngân hàng.
- `npm run wallet -- show <id>` xem thông tin chuyển khoản sau khi ví đồng bộ gần đây và còn đủ tiền. Xác minh người nhận và số tiền trước khi thao tác tại ngân hàng. Chỉ một người vận hành xử lý mỗi mã yêu cầu.
- `npm run wallet -- paid <id> <ma-giao-dich-ngan-hang>` ghi nhận giao dịch đã chuyển thành công. Mã giao dịch chỉ dùng một lần.
- `npm run wallet -- reject <id>` từ chối và giải phóng khoản tiền đang giữ.

Số tài khoản đầy đủ, tên chủ tài khoản và tên ngân hàng được mã hóa khi đang chờ và được xóa khỏi bản ghi khi xử lý xong. Khách chỉ thấy số tài khoản đã che. Sao lưu PostgreSQL và quản lý khóa mã hóa trước khi vận hành với dữ liệu thật.

### MongoDB Atlas

- Thêm `MONGODB_URI` vào biến môi trường máy chủ và đặt `MONGODB_DATABASE` cho đúng môi trường. Dùng người dùng cơ sở dữ liệu có quyền `readWrite` trên database ví và cho phép IP máy kết nối trong Atlas. Dùng một database Atlas riêng nếu thử bằng dữ liệu mô phỏng.
- Chạy `npm run wallet -- atlas-check` để kiểm tra kết nối. Với môi trường mới chưa có PostgreSQL, dùng `npm run wallet -- atlas-init`, sau đó đặt `WALLET_DB_BACKEND=mongodb` và chạy ứng dụng.
- Với ví đang dùng PostgreSQL, chạy bản ứng dụng hỗ trợ cờ `frozen` ở tất cả tiến trình và chạy `npm run wallet -- migrate` khi backend còn là `postgres`. Dùng `npm run wallet -- atlas-freeze-source` để dừng điều chỉnh số dư và yêu cầu rút trên nguồn. Sau đó `npm run wallet -- atlas-copy` sao chép số dư, yêu cầu rút, thông tin đã mã hóa và kiểm tra lại nội dung từng bản ghi. Chỉ đổi backend sang `mongodb` sau khi lệnh báo `verified: true`. Giữ bản PostgreSQL đã đóng băng để đối chiếu, rồi kiểm tra số dư và danh sách yêu cầu trên Atlas.

[Kết nối Atlas bằng MongoDB Node.js Driver](https://www.mongodb.com/docs/atlas/driver-connection/)

## Kiểm tra

```powershell
npx tsc --noEmit
npm run lint
npm run build
```
