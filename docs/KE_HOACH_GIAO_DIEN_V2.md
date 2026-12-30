# Kế hoạch giao diện v2 (production hiện đại)

Nhánh `claude/giao-dien-v2`. Chủ dự án duyệt 25/12/2026: giữ nhận diện xanh điện lực + cam, thêm một bảng màu hiện đại
để chọn; nhánh này được **sửa** (không chỉ thêm) các tệp dùng chung (`css/app/*.css`, `js/ui/app.js`, `index.html`,
`src/*`) — trong thời gian làm, không giao việc giao diện cho Codex / Gemini.
Kế hoạch production trước ([KE_HOACH_PRODUCTION.md](KE_HOACH_PRODUCTION.md), GĐ 0–9) giữ nguyên hình thức; kế hoạch này đổi hình thức.

## 1. Hiện trạng (rà 56 màn ở 1440 / 390 px)

- Thanh bên hai hệ điều hướng chồng nhau (Công việc + 7 bước), tiêu đề bước VIẾT HOA giãn chữ, nối "—☐" trông vỡ.
- Thanh trên 2 hàng, nhãn viết hoa (S/N, NGÀY, LOẠI); điện thoại: đầu trang ~150 px, nút bước trước / sau cắt chữ.
- 581 khối chữ phụ và 139 khung chú thích ngay trên màn; `tips-ui.js` tự cắt câu đầu theo quy luật đoán.
- ~400 ký tự giả icon (→ × › ✓ ✎ ☰ ⚠ ▾) trong mã cổ điển cạnh icon lucide của vỏ React.
- 328 lời gọi thông báo nổi, câu chữ chưa thống nhất; nút cùng cấp nhiều kiểu.

## 2. Hướng thiết kế

Người dùng: kỹ sư thí nghiệm cao áp, ở văn phòng và ở trạm (điện thoại, nắng, 4G chập chờn).
Việc chính: nhập số nhanh, thấy ngay Đạt / Không đạt, xuất BBTN.

- **Một điểm nhấn:** thanh tiến trình 7 bước vẽ như sơ đồ một sợi — thanh cái + máy cắt: bước xong máy cắt đóng (ô đặc),
  bước đang làm có dòng "có điện" chạy tới, bước chưa làm máy cắt mở. Mọi phần khác yên, kỷ luật.
- **Số đo là chính:** trên màn chỉ nhãn + tối đa một dòng ngắn; giải thích vào tip ⓘ. Cảnh báo chặn việc vẫn hiện.
- **Một nút chính mỗi màn.** Trạng thái như đèn báo: icon + màu + chữ.
- Chữ: Be Vietnam Pro (một họ), số trong bảng `tabular-nums`, không VIẾT HOA giãn chữ; câu chữ nói đúng việc.
- Chuyển động chỉ đáp lại thao tác; tôn trọng `prefers-reduced-motion`.

### Bảng màu

| Vai trò | Điện lực (mặc định) | Sứ (hiện đại) |
|---|---|---|
| Nền / thẻ | #F3F6FA / #FFFFFF | #F5F6F8 / #FFFFFF |
| Chữ chính | #10243D | #1B2330 |
| Thao tác, liên kết | #0B5CAD | #3B5BDB |
| Nút chính (một mỗi màn) | cam #F29200, chữ #10243D | coban #3B5BDB, chữ trắng |
| Tiến trình "có điện" | #18BFE0 | #12B886 |
| Thanh bên | đầu xanh điện lực đậm | sáng, viền mảnh |

Màu Đạt / Cảnh báo / Không đạt / Thiếu giữ nguyên ở cả hai bảng (đã đạt AA). Người dùng chọn bảng màu ở đầu trang
(lưu theo máy). Bảng màu là bộ biến trên `:root[data-theme]` — mã không viết màu cứng.

Bảng thứ ba **Nổi mềm** (30/12/2026, `css/app/29-noi-mem.css`): nền xám dịu #E7EBEF, thẻ #F3F6F8 nổi nhẹ, ô nhập và mục
đang chọn lõm, bảng số liệu giữ phẳng; màu thương hiệu và màu trạng thái như Điện lực; in ra nền trắng.

## 3. Giai đoạn

Mỗi GĐ: chụp lại màn (`tools/visual_baseline.py`, 1440 / 1024 / 390), xem từng ảnh; axe 0 lỗi; `npm test`; CSP; xong mới commit.

| GĐ | Nội dung | Trạng thái |
|---|---|---|
| U1 | Nền tảng: token v2 (khoảng cách 4 px, bo góc theo cấp, độ nổi, thang chữ, `tabular-nums`), viền tiêu điểm, bỏ VIẾT HOA giãn chữ, bảng màu Sứ + nút chọn | Xong |
| U2 | Icon: `Icons.svg(tên)` từ lucide cho mã cổ điển, thay ký tự giả icon | Xong (js/ui; tệp qltn-* chạy trong trang QLTN giữ nguyên) |
| U3 | Tip: thành phần `Tip` / `data-tip` có chủ đích thay heuristic; chuyển chữ giải thích vào tip | Xong: `js/ui/tip.js`; công thức, cách quy đổi, chi tiết định dạng file vào tip; dòng tiêu chuẩn và việc cần làm giữ trên màn hình. Bộ tự thu gọn giữ cho đoạn dài còn sót |
| U4 | Khung app: đầu trang 1 hàng, thanh bên sơ đồ một sợi, nhóm Công cụ thu gọn, điện thoại gọn, thanh trước / sau dính đáy | Xong: một hàng khi vùng nội dung ≥ 1100 px (1440 px còn thanh bên), hẹp hơn hai hàng; sơ đồ một sợi chỉ ở vùng Biên bản đang mở; Tra cứu & công cụ thu gọn; điện thoại 106 px (trước ~140) |
| U5 | Mẫu trang: đầu trang (tiêu đề + ⓘ + nút), tab bước, ô nhập + lỗi tại ô, bảng (đầu dính, ô trạng thái), băng thông báo, trạng thái rỗng / tải / lỗi | Xong: `css/app/28-page-kit.css`; đầu trang tiêu đề + tên tiếng Anh xếp chồng, trạng thái cạnh tiêu đề, công cụ nhập gom bên phải, công tắc Thực hiện; tab bước dạng phân đoạn; băng thông báo có icon theo mức (thông tin / cần xem / không đạt / đạt); trạng thái rỗng có khung và nút bước tiếp; cột tên hàng dính trái (đầu cột dính dọc không làm được vì bảng nằm trong khung cuộn ngang); ô số có chữ báo "không phải số" tại ô |
| U6 | Thông báo: toast mới (icon, xếp hàng, Hoàn tác, thời gian theo loại), chuyển thông báo phù hợp thành trạng thái tại chỗ, rà câu chữ | Xong: `Notify` (js/ui/auth-ui.js) tối đa 3 thông báo tự tắt, còn lại xếp hàng; gộp thông báo trùng; thời gian theo loại + độ dài chữ, dừng khi rê chuột / có tiêu điểm; `opts.undo` (Hoàn tác) cho xóa số liệu hạng mục, dán, công tắc Thực hiện; `App.toast(msg, kind)` thêm loại `warn` / `info` — ~45 thông báo "cần làm thêm" trước đây hiện như lỗi đỏ; lỗi nhiệt độ đo xuất xưởng thành lỗi tại ô |
| U7 | Rà từng trang: Trang chủ, Danh mục, 8 bước × 8 loại, Xu hướng, Biên bản đã lưu, quản trị, Nhập hiện trường điện thoại | Xong: đường dẫn chỉ ghi bước (loại, S/N đã ở thanh biên bản); thanh biên bản "chưa có S/N" thay dấu –; Trang chủ bỏ chữ lặp, điện thoại 2 cột; CSDL: khung kết nối thu gọn khi đã cấu hình, lọc một hàng, ngày dd/mm/yyyy, thao tác phụ vào nút ⋯; trang Đối chiếu / Lịch sử / Báo cáo hiện trường dùng mẫu đầu trang; Nhập hiện trường điện thoại: dải hạng mục cuộn ngang, thanh chuyển bước không dính đáy; dấu ✕ / ! ở ô thành icon; sửa lỗi bản dev "Cannot use import statement" (import() động của model3d-ui chuyển sang src/main.tsx). Phần còn lại: bảng đánh giá Xu hướng gộp còn 10 cột (nguồn số liệu dưới tên hạng mục, tốc độ / năm trong ô xu hướng, chạm ngưỡng dưới mức), cột hạng mục và nút Xem dính hai mép khi cuộn ngang, hàng thấp lại (~70 px); bảng nhập DCL / CSV / KK: nhãn hàng dài không bị cắt (ô nhãn giãn theo chữ trên màn rộng); số bước trên trang Tổng hợp, Xu hướng, Đối chiếu, Báo cáo, QLTN không ghi cứng mà lấy theo luồng của loại thiết bị (loại không có bước Xuất xưởng lùi một số, khớp thanh bên) |
| U8 | Hoàn thiện: ảnh Hướng dẫn (dữ liệu giả), tài liệu, bàn phím, giảm chuyển động | Xong: chụp lại 34 ảnh `docs/img` (tools/docs-shots, CSDL giả; địa chỉ Supabase trong ảnh là địa chỉ giả — ảnh cũ lộ địa chỉ dự án thật); sửa kịch bản ảnh 29 (khung giao hiện trường đã sang trang riêng); điện thoại: mã loại ngắn ở thanh biên bản để S/N đủ chỗ; sửa viền tiêu điểm tab bước / công tắc Thực hiện (lỗi U5: `--focus-ring` là bóng đổ, không phải màu); kiểm Tab 4 trang × 2 khổ màn: mọi điểm dừng có viền; giảm chuyển động: chỉ còn vòng xoay đang tải (chạy chậm); Hướng dẫn thêm mục bàn phím / giảm chuyển động |

Không đổi: kiến trúc IIFE + vỏ React, dữ liệu, cách đánh giá, nội dung BBTN xuất ra.
