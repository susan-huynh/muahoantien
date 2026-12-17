---
name: Mua Hoàn Tiền
description: Hệ thống Premium Fintech cho tạo link, ví hoàn tiền và đối soát.
colors:
  primary: "#086147"
  primary-hover: "#074a37"
  primary-pending: "#496e60"
  green-dark: "#10382b"
  lime: "#e5f3eb"
  page: "#f7f8f4"
  paper: "#ffffff"
  field: "#fafbf8"
  ink: "#172821"
  muted: "#40534a"
  line: "#d9e2da"
  field-line: "#788a80"
  white: "#fff"
  selection: "#c9e7d7"
  warning-bg: "#f9ecd0"
  warning-text: "#644719"
  error-bg: "#fff0ed"
  error-text: "#942f25"
typography:
  display:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.55
    letterSpacing: "-0.03em"
  body:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.55
  action:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 600
    lineHeight: 1.55
  guide-link:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.55
rounded:
  compact: "0.625rem"
  action: "0.625rem"
  field: "0.625rem"
  brand-mark: "0.75rem"
  converter: "1rem"
  label: "0.375rem"
spacing:
  feedback: "0.75rem"
  action-gap: "0.6rem"
  field-padding: "0.95rem"
  submit-spacing: "1rem"
  narrow-gutter: "1.125rem"
  wide-gutter: "1.5rem"
  content-max: "72rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.white}"
    typography: "{typography.action}"
    rounded: "{rounded.action}"
    padding: "0.65rem 0.9rem"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-primary-pending:
    backgroundColor: "{colors.primary-pending}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.green-dark}"
    typography: "{typography.action}"
    rounded: "{rounded.action}"
    padding: "0.65rem 0.9rem"
  button-secondary-hover:
    backgroundColor: "{colors.lime}"
  product-field:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.field}"
    padding: "{spacing.field-padding}"
  guide-link:
    textColor: "{colors.green-dark}"
    typography: "{typography.guide-link}"
  mock-label:
    backgroundColor: "{colors.warning-bg}"
    textColor: "{colors.warning-text}"
    typography: "{typography.label}"
    rounded: "{rounded.label}"
    padding: "0.2rem 0.55rem"
  converter:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.converter}"
  converter-head:
    backgroundColor: "{colors.green-dark}"
    textColor: "{colors.white}"
    typography: "{typography.headline}"
  result:
    backgroundColor: "{colors.lime}"
  error-message:
    backgroundColor: "{colors.error-bg}"
    textColor: "{colors.error-text}"
    rounded: "{rounded.compact}"
    padding: "{spacing.feedback}"
---

# Mua Hoàn Tiền

## Overview

**Creative North Star — Đường đi của tiền hoàn**

Bề mặt trắng ngà và Emerald đưa mắt vào hai thao tác chính của sản phẩm. Tại trang chủ, dải xanh đậm xác định công cụ tạo link. Trong tài khoản, cùng sắc xanh làm nổi bật số dư có thể rút, cạnh các khoản đang chờ và đã chi trả. Đường phân cách mảnh giữ thứ tự đọc từ thao tác đến kết quả.

**Key Characteristics:**

- Nền trắng ngà, panel trắng và tiêu đề mực xanh.
- Emerald đậm cho công cụ chính và số dư khả dụng.
- Trạng thái thể hiện bằng lời, đi cùng màu hoặc biểu tượng.

## Colors

### Primary

- **Xanh lá đậm** (`primary`) dùng cho thao tác chính, viền focus và số thứ tự. Khi rê chuột, thao tác chính dùng `primary-hover`. Khi xử lý, nút dùng `primary-pending` cùng chữ trắng.
- **Xanh mực** (`green-dark`) dùng cho tiêu đề và dải thao tác chính. **Xanh lá nhạt** (`lime`) dùng cho kết quả, trạng thái tích cực và phản hồi khi rê chuột.

### Neutral

- `page` là nền trắng ngà. `paper` dành cho panel và thao tác phụ. `field` làm nền vùng nhập và các khoản tiền phụ.
- `ink` là màu văn bản mặc định. `muted` dùng cho hướng dẫn và ghi chú. `line` kẻ biên nhẹ, `field-line` xác định vùng nhập. `selection` tô nền đoạn văn bản được chọn.

### Trạng thái

- `warning-bg` và `warning-text` đánh dấu chế độ thử nghiệm hoặc giao dịch đang chờ. `error-bg` và `error-text` dành cho thông báo lỗi và giao dịch bị từ chối. Nhãn chữ đi cùng màu trong mọi trạng thái.

## Typography

Be Vietnam Pro là kiểu chữ chính, với `system-ui, sans-serif` dự phòng. Các tệp WOFF2 được phục vụ từ dự án, gồm phân vùng Latin, Latin mở rộng và tiếng Việt cho các độ đậm 400, 500, 600 và 700. URL kết quả dùng kiểu chữ đơn cách mặc định của giao diện, cỡ `0.875rem`.

- **Display** ở trang chủ dùng `clamp(2rem, 5vw, 3.625rem)`, độ đậm 700 và chiều cao dòng `1.12`.
- **Tiêu đề trang** dùng `clamp(1.625rem, 3vw, 2.375rem)`. **Tiêu đề panel** dùng `1.125rem`.
- **Body** dùng chiều cao dòng `1.55`. Đoạn giới thiệu rộng tối đa `41ch`. Số dư, tiền hoàn và tiền chi trả dùng chữ số có độ rộng đều.
- **Label** đặt tên sàn và trạng thái thử nghiệm trong kết quả ở cỡ `0.75rem`. Gợi ý cạnh trường dùng `0.875rem`, ghi chú dưới kết quả hoặc cuối trang dùng `0.8125rem`.

## Layout

Header, nội dung và chân trang dùng chung lưới tối đa `72rem`. Trang đọc, hỗ trợ và đăng nhập có bề rộng riêng theo lượng nội dung.

- Trang chủ bắt đầu từ một cột. Từ `46rem`, phần giới thiệu và bộ chuyển đổi chia hai cột, quy trình sử dụng chia ba cột.
- Từ `44rem` trở xuống, lề còn `1.125rem` mỗi bên, header cao tối thiểu `4.25rem` và số dư khả dụng chiếm cả hàng.
- Từ `23rem` trở xuống, hai thao tác trong kết quả xếp dọc. Danh sách giao dịch giữ số tiền gần trạng thái khi xuống hàng.

## Elevation & Depth

Bề mặt nghiệp vụ dùng viền để phân cấp. Bóng nhẹ chỉ xuất hiện ở bộ chuyển đổi và panel đăng nhập. Đường kẻ liền tách công cụ, kết quả và các hàng giao dịch.

## Shapes

Panel bo `1rem`, nút và trường nhập bo `0.625rem`. Nhãn trạng thái dùng góc `0.375rem` và chỉ xuất hiện khi cần truyền đạt trạng thái.

## Components

### Khung chuyển đổi

Dải đầu Emerald đậm gồm biểu tượng mắt xích và tiêu đề. Dải đầu, form và kết quả cùng dùng đệm ngang `clamp(1rem, 3vw, 1.75rem)`. Nút tạo link rộng hết form.

### Trường nhập và lỗi

Trường nhiều dòng có chiều cao tối thiểu `7.25rem`, cho phép đổi chiều cao theo chiều dọc. Dữ liệu rỗng đưa focus về trường. Dữ liệu không hợp lệ đổi màu viền và bật `aria-invalid`. Khối lỗi có biểu tượng thông tin, thông điệp bằng chữ và `role="alert"`. Trong lúc xử lý, trường ở trạng thái chỉ đọc.

### Nút và phản hồi

Nút chính nền xanh, chữ trắng. Nút phụ dùng viền và nền trắng. Nút chuẩn cao tối thiểu `2.875rem`. Màu nền và viền chuyển trong `160ms ease`. Trạng thái xử lý vô hiệu hóa nút gửi và có nhãn tiến trình bằng chữ.

### Điều hướng và focus

Liên kết “Cách sử dụng” có vùng tương tác cao tối thiểu `2.75rem`. Đường gạch dưới xuất hiện trong `150ms ease` khi rê chuột. Viền `:focus-visible` dùng nét xanh `3px` với độ lệch `3px`. Liên kết bỏ qua phần đầu trang xuất hiện khi được focus và dẫn thẳng tới khung chuyển đổi.

### Kết quả

Vùng kết quả có nền Emerald nhạt và đường kẻ liền ở cạnh trên. Tên sàn và trạng thái tài khoản nằm dưới tiêu đề. Chỉ chế độ thử nghiệm có nhãn riêng. URL dài tự ngắt dòng. Nút sao chép đổi nội dung trong hai giây khi thành công và giữ cách sao chép thủ công khi clipboard không khả dụng. Nút tạo link khác làm trống ô nhập và đưa con trỏ về đó.

### Chuyển động

Phần đầu trang hiện dần và dịch lên `7px` trong `550ms` với `cubic-bezier(.2,.75,.3,1)`. Kết quả hiện dần và dịch xuống `3px` trong `350ms ease-out`. `prefers-reduced-motion: reduce` tắt animation và transition. Nội dung trạng thái tiếp tục hiển thị bằng chữ.

## Do's and Don'ts

- **Do** Dùng đường kẻ và sắc nền để phân vùng trong cùng một khung.
- **Do** Giữ nhãn trường, gợi ý và phản hồi gần thao tác liên quan.
- **Do** Dùng chữ và viền focus rõ cho các trạng thái tương tác.
- **Don't** Dùng riêng màu sắc để báo lỗi hoặc đánh dấu link thử nghiệm.
- **Don't** Cố định URL kết quả trên một dòng.
