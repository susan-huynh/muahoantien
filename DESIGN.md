---
name: Mua Hoàn Tiền
description: Giao diện chuyển đổi link mua hàng theo nhịp của nhãn bưu gửi.
colors:
  primary: "#22583a"
  primary-hover: "#17482e"
  primary-pending: "#52745f"
  green-dark: "#14382a"
  lime: "#e8f2d6"
  page: "#edf3ec"
  paper: "#fffefa"
  field: "#f7faf4"
  result: "#f0f6e9"
  guide: "#e4eee0"
  platform: "#dcecd7"
  ink: "#183229"
  muted: "#3f5146"
  line: "#cdddce"
  field-line: "#718878"
  guide-line: "#a9bdac"
  white: "#fff"
  selection: "#c9e7a7"
  warning-bg: "#f9ecd0"
  warning-text: "#644719"
  error-bg: "#fff0ed"
  error-text: "#942f25"
typography:
  display:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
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
    fontWeight: 700
    lineHeight: 1.55
  guide-link:
    fontFamily: "Be Vietnam Pro, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.55
rounded:
  compact: "0.55rem"
  action: "0.65rem"
  field: "0.7rem"
  brand-mark: "0.75rem"
  converter: "1rem"
  label: "4rem"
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
  platform-label:
    backgroundColor: "{colors.platform}"
    textColor: "{colors.green-dark}"
    typography: "{typography.label}"
    rounded: "{rounded.label}"
    padding: "0.2rem 0.55rem"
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
    backgroundColor: "{colors.lime}"
    textColor: "{colors.green-dark}"
    typography: "{typography.headline}"
  result:
    backgroundColor: "{colors.result}"
  error-message:
    backgroundColor: "{colors.error-bg}"
    textColor: "{colors.error-text}"
    rounded: "{rounded.compact}"
    padding: "{spacing.feedback}"
---

# Mua Hoàn Tiền

## Overview

**Creative North Star: "Nhãn bưu gửi"**

Nền giấy ngả xanh, mực xanh đậm và đường kẻ mảnh gợi một nhãn bưu gửi. Dải tiêu đề của khung và đường kẻ nét đứt giúp mắt tìm thấy vùng nhập và phần xác nhận.

Khoảng trống quanh khung làm nổi bật thao tác chính. Nhãn trường, tên thao tác và thông báo trạng thái đều dùng câu tiếng Việt ngắn, với kiểu chữ hỗ trợ đầy đủ dấu.

**Key Characteristics:**

- Nền giấy ngả xanh và chữ xanh đậm.
- Dải tiêu đề sáng, đường phân cách mảnh và các góc bo vừa phải.
- Trạng thái thể hiện bằng lời, đi cùng màu hoặc biểu tượng.

## Colors

### Primary

- **Xanh lá đậm** (`primary`) dùng cho thao tác chính, viền focus và số thứ tự. Khi rê chuột, thao tác chính dùng `primary-hover`. Khi xử lý, nút dùng `primary-pending` cùng chữ trắng.
- **Xanh mực** (`green-dark`) dùng cho tiêu đề, liên kết điều hướng, chữ trên nút viền và ô hiển thị URL. **Xanh lá nhạt** (`lime`) dùng cho dải đầu khung và nền khi rê chuột trên nút viền.

### Neutral

- **Giấy xanh nhẹ** (`page`) là nền chung. **Giấy ngà** (`paper`) dành cho khung và bề mặt thao tác phụ. `field`, `result` và `guide` tạo các lớp nền riêng cho vùng nhập, kết quả và hướng dẫn.
- `ink` là màu văn bản mặc định. `muted` dùng cho hướng dẫn, chữ gợi ý và ghi chú. `line` kẻ biên nhẹ, `field-line` kẻ viền trường và nét đứt, `guide-line` kẻ đầu mỗi bước. `selection` tô nền đoạn văn bản được chọn.

### Trạng thái

- `platform` làm nền nhãn tên sàn. `warning-bg` và `warning-text` đánh dấu chế độ thử nghiệm. `error-bg` và `error-text` dành cho thông báo lỗi, với `error-text` dùng thêm ở viền trường khi dữ liệu nhập không hợp lệ.

## Typography

Be Vietnam Pro là kiểu chữ chính, với `system-ui, sans-serif` dự phòng. Các tệp WOFF2 được phục vụ từ dự án, gồm phân vùng Latin, Latin mở rộng và tiếng Việt cho các độ đậm 400, 500, 600 và 700. URL kết quả dùng kiểu chữ đơn cách mặc định của giao diện, cỡ `0.875rem`.

- **Display** dùng cho tiêu đề chính, độ đậm 700 và chiều cao dòng `1.08`. Cỡ mặc định là `clamp(3.125rem, 6vw, 5.25rem)`, thu về `clamp(2.75rem, 7vw, 3.75rem)` từ `52rem` và `clamp(2.45rem, 8vw, 3.4rem)` từ `44rem` trở xuống.
- **Headline** dùng chung cho đầu mục hướng dẫn và dải đầu khung, với cỡ `clamp(1.125rem, 2.2vw, 1.45rem)`.
- **Body** dùng chiều cao dòng `1.55`. Đoạn giới thiệu dùng `1.65`, cỡ `clamp(1rem, 1.65vw, 1.225rem)` và rộng tối đa `29rem`. Đoạn mô tả từng bước rộng tối đa `30ch`.
- **Label** đặt tên sàn và trạng thái thử nghiệm trong kết quả ở cỡ `0.75rem`. Gợi ý cạnh trường dùng `0.875rem`, ghi chú dưới kết quả hoặc cuối trang dùng `0.8125rem`.

## Layout

Header, phần giới thiệu, hướng dẫn và chân trang dùng chung mép căn. Chiều rộng nội dung tối đa là `72rem`, với lề tối thiểu `1.5rem` mỗi bên. Header cao tối thiểu `5.25rem`.

- Phần đầu trang có hai cột theo tỷ lệ `0.9fr / 1.1fr`, căn trên và cách nhau `clamp(2rem, 6.5vw, 6rem)`. Hướng dẫn có ba cột đều. Kết quả nằm dưới form, trong cùng khung.
- Từ `52rem` trở xuống, khoảng cách hai cột còn `2.25rem` và đệm dọc phần đầu trang còn `3.25rem`.
- Từ `44rem` trở xuống, lề ngoài giảm còn `1.125rem` mỗi bên. Phần đầu trang và các bước hướng dẫn xếp thành một cột, tiêu đề ngắt dòng tự nhiên và header cao tối thiểu `4.25rem`.
- Từ `23rem` trở xuống, biểu trưng và chữ điều hướng thu nhỏ, hai thao tác trong kết quả xếp dọc.

## Elevation & Depth

Các bề mặt của trang phẳng. Sự chuyển sắc giữa nền chung, đầu khung, lòng khung và vùng kết quả tạo phân cấp. Viền liền định hình mép ngoài. Đường kẻ nét đứt nối dải tiêu đề và vùng xác nhận với thân khung theo hình thức nhãn bưu gửi.

## Shapes

Khung chuyển đổi bo `1rem`. Dải tiêu đề và kết quả bo theo phía ngoài của khung, giảm `1px` để khớp mép trong. Trường nhập bo `0.7rem`, nút bo `0.65rem`, ô URL và thông báo lỗi bo `0.55rem`. Nhãn trạng thái bo tròn (`4rem`). Số thứ tự đặt trong vòng tròn `1.65rem` với viền `1px`.

## Components

### Khung chuyển đổi

Dải đầu khung gồm biểu tượng mắt xích và tiêu đề, cao tối thiểu `4.5rem`. Dải đầu và form cùng dùng đệm ngang `clamp(1.1rem, 3.5vw, 2rem)`. Bên dưới là nhãn rõ ràng, dòng gợi ý, trường nhập và nút chính rộng hết form.

### Trường nhập và lỗi

Trường nhiều dòng có chiều cao tối thiểu `7.25rem`, cho phép đổi chiều cao theo chiều dọc. Dữ liệu rỗng đưa focus về trường. Dữ liệu không hợp lệ đổi màu viền và bật `aria-invalid`. Khối lỗi có biểu tượng thông tin, thông điệp bằng chữ và `role="alert"`. Trong lúc xử lý, trường ở trạng thái chỉ đọc.

### Nút và phản hồi

Nút chính nền xanh, chữ trắng. Nút sao chép dùng viền và nền giấy. Cả hai cao tối thiểu `3.15rem`. Khi rê chuột, nút dịch lên `2px`, khi nhấn dịch xuống `1px`. Màu nền và vị trí chuyển trong `160ms ease`. Trạng thái xử lý vô hiệu hóa nút gửi và hiển thị chữ “Đang xử lý...” cùng vòng xoay `750ms linear`.

### Điều hướng và focus

Liên kết “Cách sử dụng” có vùng tương tác cao tối thiểu `2.75rem`. Đường gạch dưới xuất hiện trong `150ms ease` khi rê chuột. Viền `:focus-visible` dùng nét xanh `3px` với độ lệch `3px`. Liên kết bỏ qua phần đầu trang xuất hiện khi được focus và dẫn thẳng tới khung chuyển đổi.

### Kết quả

Vùng kết quả có đường kẻ nét đứt ở cạnh trên. Tên sàn và nhãn thử nghiệm nằm cạnh tiêu đề và có thể xuống dòng. URL xuống dòng ở bất kỳ vị trí nào nếu cần. Nút sao chép đổi nội dung trong hai giây khi thành công. Khi clipboard không khả dụng, giao diện chọn URL và hướng dẫn sao chép thủ công. Ở chế độ thử nghiệm, ghi chú giải thích rằng “Mua ngay” mở link gốc.

### Chuyển động

Phần đầu trang hiện dần và dịch lên `7px` trong `550ms` với `cubic-bezier(.2,.75,.3,1)`. Kết quả hiện dần và dịch xuống `3px` trong `350ms ease-out`. `prefers-reduced-motion: reduce` tắt animation và transition. Nội dung trạng thái tiếp tục hiển thị bằng chữ.

## Do's and Don'ts

- **Do** Dùng đường kẻ và sắc nền để phân vùng trong cùng một khung.
- **Do** Giữ nhãn trường, gợi ý và phản hồi gần thao tác liên quan.
- **Do** Dùng chữ và viền focus rõ cho các trạng thái tương tác.
- **Don't** Dùng riêng màu sắc để báo lỗi hoặc đánh dấu link thử nghiệm.
- **Don't** Cố định URL kết quả trên một dòng.
