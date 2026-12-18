# Kế hoạch refactor giao diện lên bản production

Nhánh: `claude/production-ui` (tách từ `claude/thiet-bi-chung` tại ed92fe9). Chưa gộp vào nhánh triển khai hay `main`
cho tới khi chủ dự án duyệt.

## 1. Phạm vi

**Giữ nguyên**
- Cấu trúc: module IIFE trong `js/` (nạp theo danh sách trong `src/legacy-scripts.mjs`, trước GĐ 7 nằm trong `src/main.tsx`), vỏ React `src/app-shell.tsx`,
  các lớp domain / data / ui, tên lớp CSS và thuộc tính `data-*` mà mã cổ điển đang dùng.
- Theme: bảng màu xanh điện lực + cam tia lửa, màu trạng thái đạt / cảnh báo / không đạt / thiếu số liệu, màu pha
  A vàng / B xanh lá / C đỏ, phông Be Vietnam Pro, bố cục thanh trên + thanh bên + vùng nội dung.
- Logic nghiệp vụ, kết quả đánh giá MBA, mẫu BBTN, dữ liệu CSDL, quy tắc phân quyền.

**Thay đổi**: chỉ cách viết CSS, cách đóng gói và phân phối, độ ổn định, khả năng truy cập. Người dùng không thấy
giao diện khác đi, trừ chỗ sửa lỗi hiển thị (tràn chữ, lệch cỡ chữ, tiêu điểm bàn phím không thấy).

## 2. Hiện trạng đo được (ed92fe9)

| Chỉ số | Giá trị | Vấn đề |
| --- | --- | --- |
| Cỡ chữ khác nhau trong CSS + JS | 20 giá trị (9,5 → 22 px, có 12,5 / 11,5 / 13,5 / 14,5 px) | Không có thang chữ, các trang lệch nhau |
| Bo góc | 12 giá trị (2, 3, 4, 6, 7, 8, 9, 10 px, 99 px…) | `--radius` chỉ dùng ở 41 / ~140 chỗ |
| Mã màu viết cứng ngoài `:root` | 188 trong CSS, 63 trong `js/ui` | Đổi theme phải sửa tay nhiều nơi |
| `style="…"` trong chuỗi HTML của `js/ui` | 49 | Khó bảo trì, cản CSP |
| `!important` | 19 | Xung đột độ ưu tiên |
| Mốc `@media` | > 25 độ rộng (600, 700, 760, 820, 900, 1000, 1023, 1099, 1100, 1101, 1280, 1380, 1500…) | Bố cục nhảy ở các mốc lệch nhau 1 px |
| `z-index` | 1, 2, 3, 5, 6, 30, 35, 40, 50, 60, 80 | Không có thang lớp |
| `alert` / `confirm` / `prompt` | 44 | Hộp thoại trình duyệt, không theo theme, chặn luồng |
| `onclick=` trong `index.html` | 4 | Cản CSP |
| Dòng CSS dài nhất | 1 077 ký tự | Khó đọc, khó review |
| Script cổ điển | ~95 tệp nạp riêng, không nén; `dist/js` 4,5 MB | Chậm ở hiện trường mạng yếu |
| `xlsx.full.min.js` | 880 KB, nạp ngay khi mở trang | Chỉ cần khi nhập / xuất Excel |
| Phông chữ | Google Fonts | Phụ thuộc mạng ngoài; offline thì rơi về Segoe UI |
| `theme-color` | `#1663a6` | Lệch với `--brand-900` `#0b3c7a` |
| Tiêu đề trang | "Biên bản thí nghiệm MBA" | App đã có TI, TU, KH, MC |
| Service worker / offline | Không có | Trạm không có sóng thì không mở lại được app |
| CSP, header bảo mật | Không có | |

## 3. Hệ thống token (giữ màu, chuẩn hóa phần còn lại)

### Màu — giữ nguyên giá trị, chỉ đặt tên vai trò

| Vai trò | Token | Giá trị |
| --- | --- | --- |
| Khung, tiêu đề | `--brand-900` | `#0b3c7a` |
| Thao tác, liên kết, viền chọn | `--brand-700` / `--accent` | `#0b5cad` |
| Hành động chính duy nhất mỗi màn (Xuất BBTN, Lưu) | `--spark` | `#f29200` (chữ `--spark-ink` `#10243d`) |
| Nền trang / thẻ | `--bg` / `--panel` | `#f3f6fa` / `#ffffff` |
| Chữ | `--ink` / `--muted` | `#10243d` / `#4f6072` |
| Trạng thái | `--pass` `--warn` `--fail` `--missing` | giữ nguyên cặp chữ / nền |

Việc cần làm: thay 188 + 63 mã màu viết cứng bằng token. Màu nào không có token thì thêm token có tên vai trò,
không thêm màu mới. Sửa `theme-color` thành `#0b3c7a`.

### Chữ — Be Vietnam Pro, thang 7 bậc

| Token | Cỡ / dòng | Dùng cho | Thay các giá trị cũ |
| --- | --- | --- | --- |
| `--fs-2xs` | 11 / 14 px | chú thích dưới ô, nhãn đơn vị | 9,5 · 10 · 10,5 · 11 |
| `--fs-xs` | 12 / 16 px | nhãn trường, chữ phụ trong bảng | 11,5 · 12 · 12,5 |
| `--fs-sm` | 13 / 18 px | ô bảng số liệu, nút nhỏ | 13 · 13,5 |
| `--fs-base` | 14 / 21 px | nội dung | 14 · 14,5 |
| `--fs-md` | 16 / 22 px | tiêu đề khối | 15 · 16 |
| `--fs-lg` | 19 / 26 px | tiêu đề trang | 18 · 19 · 20 |
| `--fs-xl` | 22 / 28 px | trang chủ | 22 |
| `--fs-display` | 30 px | số lớn khi nhập từng ô trên máy tính bảng (ngoại lệ) | 30 |

Cột "cỡ / dòng" là chiều cao dòng khuyến nghị cho mã mới; GĐ 1 chỉ thay cỡ chữ, giữ nguyên `line-height` từng chỗ để bố cục không nhảy.
Cỡ chữ theo `em` (tương đối với khung cha) giữ nguyên.

Số liệu giữ `tabular-nums`. Đậm: 400 nội dung, 600 nhãn và tiêu đề, 700 chỉ cho số kết luận. Tự lưu trữ phông
(woff2 tập con Latin + Vietnamese, 4 độ đậm) trong `css/fonts/` thay Google Fonts (đã làm ở GĐ 7).

### Khoảng cách, bo góc, lớp

- Khoảng cách: `--sp-1…8` = 2, 4, 6, 8, 12, 16, 24, 32 px.
- Bo góc theo cấp: `--r-xs` 2 px (vạch, thanh tiến độ), `--r-sm` 4 px (ô nhỏ, nhãn; gồm 3 px cũ), `--r-md` 6 px (nút, ô nhập, thẻ —
  `--radius` cũ trỏ về đây; gồm 7 px cũ), `--r-lg` 10 px (khung lớn, hộp thoại, menu; gồm 8, 9, 11, 12 px cũ), `--r-pill` cho chip, huy hiệu.
- Lớp (giữ đúng giá trị cũ để thứ tự chồng không đổi): `--z-nav` 30, `--z-backdrop` 35, `--z-float` 40 (nút lên đầu trang, menu
  tài khoản, thanh dưới điện thoại), `--z-pop` 50, `--z-overlay` 60 (thông báo nổi, danh sách phiên), `--z-menu` 80 (menu chuột phải).
  Giá trị 1–6 trong nội bộ một khối giữ nguyên.
- Bóng: `--shadow-0` (nổi nhẹ: mục đang chọn, ảnh minh họa), `--shadow-1` (menu, thông báo nổi, gợi ý), `--shadow-2` (hộp thoại).
  Thẻ thường không đổ bóng, dùng viền. Bóng màu dùng làm hiệu ứng (đèn trạng thái, thanh cái mang điện) giữ nguyên.

### Mốc màn hình

Mốc theo màn hình (sau GĐ 2c, trước có 11 giá trị):

| Mốc | Dùng cho |
| --- | --- |
| `≤ 700` | chế độ điện thoại của vỏ React: thanh đáy, thanh trên gọn, nút dính đáy, hộp thoại một cột |
| `≤ 900` | máy tính bảng dọc: bố cục hai cột (cây xuất xưởng, hệ số K, hướng dẫn đo) xếp chồng; bố cục thanh bên cũ |
| `≤ 1023` / `≥ 1024` | thanh bên ngăn kéo / thanh bên cố định |
| `≤ 1099` / `≥ 1100` | khung tài liệu tham khảo cạnh vùng nhập |
| `≥ 1280` | màn rộng |

Bố cục chỉ phụ thuộc chỗ trống của vùng nội dung dùng `@container page (…)` (`main.legacy-main` là khung chứa `page`):
`≤ 580 px` (trước là màn hình ≤ 600 — cùng hành vi khi thanh bên mở, rộng rãi hơn khi thanh bên thu gọn) và
`≤ 640 px` cho Danh mục thiết bị. Khung lọc danh mục dùng `@container` của chính nó. Mốc 900 chưa đổi sang `@container`:
khi thanh bên cố định ở 1024 px vùng nội dung (696 px) hẹp hơn ở màn 900 px (844 px), đổi sẽ làm khác bố cục máy tính.

## 4. Bố cục — giữ nguyên, chỉ làm chặt

```
┌──────────────────────────────────────────────────────────────┐
│ thanh trên: logo · tên phiếu · lưu / đồng bộ · ? · tài khoản │
├────────────┬─────────────────────────────────────────────────┤
│ thanh bên  │ tiêu đề trang                      [hành động]  │
│ Danh mục   │ ─────────────────────────────────────────────── │
│ Thí nghiệm │ khối nội dung (căn trái, rộng tối đa theo bảng) │
│ hiện trường│   bảng số liệu: số căn phải, nhãn căn trái      │
│ Tiêu chuẩn │                                                 │
│            │                       [Xuất BBTN] ← cam, 1 nút  │
└────────────┴─────────────────────────────────────────────────┘
```

- Căn trái mọi nội dung; số trong bảng căn phải theo hàng đơn vị; đơn vị đặt ở tiêu đề cột, không lặp trong ô.
- Mỗi màn có tối đa một nút cam. Các nút còn lại dùng xanh thao tác hoặc nút viền.
- Bảng số liệu là trung tâm của app: hàng tiêu đề dính khi cuộn, cột pha có vạch màu pha, ô ngoài ngưỡng tô nền
  trạng thái (không chỉ đổi màu chữ, để người mù màu đỏ / lục vẫn phân biệt được qua biểu tượng kèm theo).

## 5. Nguyên tắc riêng cho app này

1. **Số liệu đọc được ngoài trời.** Người dùng nhập số trên máy tính bảng ở sân trạm: tương phản ≥ 4,5:1 cho mọi chữ,
   vùng chạm ≥ 40 px ở chế độ chạm (`pointer: coarse`), không dùng chữ dưới 11 px.
2. **Màu là thông tin, không là trang trí.** Cam = hành động chính; màu pha = pha; màu trạng thái = kết quả đánh giá.
   Không dùng ba nhóm màu này cho việc khác.
3. **Không mất dữ liệu.** Mọi thao tác xóa hoặc ghi đè có hộp xác nhận trong app, nêu rõ sẽ mất gì; lỗi mạng không
   làm mất số đã nhập.
4. **Chạy được khi mất sóng.** Đã mở app một lần ở văn phòng thì ở trạm vẫn mở được, nhập được, xuất được BBTN.

### Rà lại kế hoạch so với yêu cầu

- Bản nháp đầu có thêm chế độ tối và làm lại thẻ trang chủ. Đã bỏ: yêu cầu giữ theme hiện tại, và chế độ tối không
  giúp đọc số ngoài trời.
- Bản nháp đầu tính chuyển hết CSS sang lớp tiện ích Tailwind. Đã bỏ: phá vỡ tên lớp mà ~95 module cổ điển dựa vào.
  Thay bằng token và tách file trên CSS hiện có.
- Bản kế hoạch đầu tính chia CSS theo `@layer`. Đã bỏ (GĐ 2a): giữa các lớp, thứ tự lớp xét trước độ ưu tiên selector,
  trong khi CSS hiện tại dựa vào độ ưu tiên selector giữa các file — chia lớp sẽ đổi kết quả. Tách file giữ đúng thứ tự nạp.
- Nút cam hiện xuất hiện ở nhiều chỗ trên cùng một màn. Giữ màu, chỉ siết quy tắc "mỗi màn một nút cam".

## 6. Các giai đoạn

Mỗi giai đoạn là một hoặc vài commit nhỏ, chạy `npm test`, so ảnh chụp với mốc ở giai đoạn 0:

```
npm run visual                                   # chụp vào tmp/visual/<commit>/ (tự chạy vite)
npm run visual:compare tmp/visual/8ecf8f3 tmp/visual/<commit mới> -- --diff tmp/visual/diff
```

Muốn có ảnh mốc trên máy khác: checkout 8ecf8f3 (hoặc commit trước giai đoạn đang làm), `npm ci`, `npm run visual`.

| GĐ | Nội dung | Tệp chính | Xong khi |
| --- | --- | --- | --- |
| 0 | **Mốc so sánh.** Script Playwright chụp 25 màn (trang chủ, danh mục, MBA 7 màn, TI / TU / KH / MC, tiêu chí, hệ số K, thư viện, hướng dẫn đo, biên bản đã lưu, hướng dẫn, thanh bên điện thoại) ở 1440, 1024, 390 px với dữ liệu giả; so khác biệt điểm ảnh | `tools/visual_baseline.py`; ảnh lưu ở `tmp/visual/<commit>/` (không đưa lên git: repo công khai, ~12 MB mỗi bộ) | **Xong.** 73 ảnh; hai lần chụp cùng commit khác 0,000 %. GĐ 3 thêm 4 màn có CSDL giả (biên bản đã lưu, xu hướng 3 pha, xu hướng 1 đường, người dùng) → 85 ảnh |
| 1 | **Token.** Thêm thang chữ, khoảng cách, bo góc, lớp, bóng vào `:root`; thay mã màu và cỡ chữ viết cứng trong CSS | `css/app.css`, `css/auth.css`, `src/shell.css` | **Xong.** 0 mã màu ngoài `:root` (161 chỗ thay bằng token, 38 màu dự phòng thừa bỏ); 208 cỡ chữ → 7 bậc + 1 ngoại lệ; 94 bo góc → 5 bậc; 11 z-index, 11 bóng → token. Kiểm tách: chỉ màu + bóng → 73/73 màn khác 0,000 %; thêm bo góc + z-index → ≤ 0,2 % (chỉ ở góc bo); thêm cỡ chữ → chữ dịch dòng, đã xem từng cặp ảnh |
| 2 | **Sắp xếp CSS.** 2a: tách `css/app.css` thành `css/app/01-tokens.css … 23-home-misc.css` (đoạn liền nhau, nạp đúng thứ tự trong `src/index.css`), mỗi quy tắc một dòng. 2b: bỏ `!important` (tăng độ ưu tiên selector / bỏ thẳng). 2c: gộp mốc `@media`, `@container page` cho vùng nội dung, xóa quy tắc chết `.brand-sub` | `css/**`, `src/shell.css`, `src/index.css`, `tools/css_same.mjs` | **Xong.** 2a: nội dung CSS giống hệt (lightningcss), file build trùng mã băm. 2b: 0 `!important` ngoài `@media print` (6 chỗ ẩn khi in — giữ, đè style nội dòng của JS); 73/73 màn 0,000 %. 2c: 11 → 5 mốc màn hình; 73/73 màn 0,000 % ở 1440 / 1024 / 390; thêm 8 độ rộng 650–1450: chỉ Danh mục ở 690–750 px đổi (hai cột thay vì xếp chồng) |
| 3 | **Bỏ style trong JS.** Thay 49 `style="…"` và 63 mã màu trong `js/ui` bằng lớp CSS hoặc biến CSS (`style="--w:…"` vẫn được phép cho giá trị động) | `js/ui/**`, `css/app/01-tokens.css` (token `--series-1..6`, `--chart-*`) | **Xong.** 0 mã màu trong `js/ui` ngoài các ngoại lệ dưới; `style="…"` còn lại chỉ truyền biến CSS động (`--refs-w`, `--cat-tree-w`, `--d`, `--lvl`, `--pct`, `--rot`, `--c`). Lớp mới: `.table-scroll`, `.row-actions.flush / .flush-top / .end`, `.hint-text.gap-top / .check-row / .qltn-steps`, `.field.span-2`, `.fill-w`, `.bay-select`, `.bs-phase`, `.qltn-groups`, `.trend-svg` + `.tc-*`. Kiểm: 85/85 màn 0,000 %; 16 cặp style nội dòng ↔ lớp mới cho cùng giá trị CSS tính được ở 1440 và 390 px. Ngoại lệ giữ nguyên: logo Google (auth-ui), khung điền phiếu chạy trên trang QLTN (qltn-ui, không có CSS của app), biểu đồ canvas DFR / OLTC (xuất sang Word), màu vật liệu 3D (đã đọc token, có màu dự phòng) |
| 4 | **Hộp thoại trong app.** `UI.confirm()` / `UI.prompt()` dùng `<dialog>` theo theme (trả Promise), thay 44 `alert/confirm/prompt`; nhãn nút nêu đúng hành động ("Xóa thiết bị", không "OK"); bỏ `onclick` trong `index.html` | `js/ui/dialog.js` (mới), các module gọi | **Xong.** `AppDialog.confirm(msg, { ok, cancel, danger })` / `AppDialog.prompt(msg, { title, placeholder, ok })` trả Promise; mỗi lần mở một `<dialog>` mới, xếp hàng khi mở liên tiếp, đè được lên hộp thoại máy đo. 43 `confirm` + 1 `prompt` → `AppDialog` (0 `alert`); nút OK nêu việc ("Xóa biên bản", "Bỏ phụ lục", "Ghi đè", "Vẫn dùng file"…); thao tác xóa: nút đỏ, tiêu điểm sẵn ở Hủy. 6 `onclick` trong `index.html` → `data-dlg-close`. Sửa kèm: mọi hộp thoại `.auth-dialog` nằm sát góc trên trái (lớp reset Tailwind đặt `margin: 0`) → thêm `margin: auto` để căn giữa. Test tĩnh `test/dialog.test.js`; thử trên trình duyệt: Esc / Enter ở Hủy không xóa, OK xóa, tiêu điểm trở về nút đã bấm, Esc chỉ đóng hộp trên cùng |
| 5 | **Trạng thái rỗng, đang tải, lỗi.** Một mẫu chung: nói rõ việc gì xảy ra và bấm gì tiếp; bắt `window.onerror` / `unhandledrejection` → thông báo + ghi lại, không trắng trang | `js/ui/app.js`, `js/ui/states.js` (mới) | Mỗi trang có đủ 3 trạng thái; ngắt mạng thử không trắng trang. **Xong.** `States` (`js/ui/states.js`, nạp trước mọi module giao diện): `loading` / `empty` (kèm nút bước tiếp) / `error` (lý do dễ hiểu theo loại lỗi — mất mạng, quá lâu, hết phiên, thiếu quyền, CSDL chưa chạy migration — việc nên làm, nút Thử lại, chi tiết lỗi gốc). Lỗi chưa xử lý → một thông báo (không chồng lặp) + `States.errors`; bỏ qua lỗi vô hại (ResizeObserver, AbortError). Trình vẽ trang lỗi → khung báo lỗi có Thử lại / Về trang chính thay vì giữ trang cũ hoặc trắng; khởi động lỗi hoặc gói mã không tải được → khung hướng dẫn tải lại. Sửa các trang trước đây biến lỗi tải thành danh sách rỗng (“Chưa có…”): Trang chính, Biên bản đã lưu, Xu hướng, Danh mục, Người dùng, Xuất xưởng, Lịch sử (trước ghi “chưa có lần thí nghiệm trước” khi mất mạng), chọn thiết bị ở bước 3, Nhập BBTN cũ; Thư viện / Mạch nội bộ đang xem bản lưu tạm có nút Thử lại. Sửa kèm: trang Xuất xưởng khi tải lỗi tự tải lại liên tục. Kiểm: `test/states.test.js` (mẫu, phân loại lỗi, bắt lỗi, test chặn mẫu cũ); trên trình duyệt với CSDL giả lỗi ở 1440 và 390 px: 9 tình huống đều hiện lỗi đúng, Thử lại về dữ liệu / trạng thái rỗng, không lỗi trang; 85/85 màn bình thường giống mốc 0,000 %; công cụ chụp ảnh tính cả lỗi đã bị `States` bắt |
| 6 | **Truy cập.** Duyệt bàn phím từng luồng (lập biên bản → nhập → đánh giá → xuất); bẫy tiêu điểm trong hộp thoại; `aria-live` cho kết quả đánh giá; kiểm tương phản màu trạng thái và màu pha trên nền; vùng chạm 40 px khi `pointer: coarse` | toàn bộ `js/ui`, CSS, `js/ui/a11y.js` (mới), `tools/a11y_audit.py` (mới) | Báo cáo kiểm WCAG 2.1 AA không còn lỗi mức A / AA. **Xong.** `tools/a11y_audit.py` chạy axe-core 4.14 (devDependency, MPL-2.0) trên mọi màn của `visual_baseline` ở 1440 và 390 px: lần đầu 6 luật vi phạm (`color-contrast`, `label-content-name-mismatch`, `scrollable-region-focusable`, `label`, `aria-required-attr`, `select-name`) → 0; các trạng thái GĐ 5 và ngăn kéo điều hướng mở cũng 0. Sửa: `--pass` #17773f (4,87:1 trên `--pass-bg`); `.fe-sec.skip/.off` dùng `--faint` thay `opacity`; nút "Kết nối CSDL" trên đầu trang trắng đọc được; `aria-label` cho ô chọn / ô đánh dấu trong Tổng hợp, bảng hệ số K; `aria-valuenow` cho thanh kéo cột danh mục. Màu pha giữ nguyên (chủ dự án chọn), thêm hình điểm A tròn / B vuông / C tam giác, viền tối, chú giải cùng hình. `A11y` (`js/ui/a11y.js`): vùng cuộn được `tabindex=0` + `role=region` + nhãn; `announce()` qua `aria-live`; Esc đóng menu phiên. Đổi kết quả đánh giá khi nhập → đọc "Ô đang nhập: Không đạt (+10,000 %). Hạng mục 8: Không đạt". Ngăn kéo điều hướng điện thoại: mở → tiêu điểm vào mục đang chọn; Esc đóng và trả tiêu điểm về nút ☰. Bàn phím: đi 160 lần Tab trên 13 màn — mọi điều khiển đều tới được và có viền tiêu điểm (sửa `.fe-chip`); luồng lập biên bản → nhập số → Tổng hợp → Xuất BBTN chỉ bằng bàn phím. `pointer: coarse`: nút, mục điều hướng, ô nhập ≥ 40 px; nút ✕ nhỏ mở rộng vùng chạm bằng `::after`; bảng trong Hướng dẫn cuộn ngang thay vì ép cột 28 px. Còn lại có chủ ý: ô đánh dấu 24 px (WCAG 2.5.8 đạt); liên kết trong đoạn văn (ngoại lệ inline); biểu đồ DFR vẽ canvas không đổi vì đi vào BBTN. Ảnh: 23/85 màn khác > 0,1 % so với GĐ 5, đều do các sửa trên (đã xem) |
| 7 | **Đóng gói.** Plugin Vite nối các script cổ điển theo đúng thứ tự trong danh sách thành 1–3 gói đã nén, có mã băm trong tên (vẫn là IIFE, vẫn gán `window.*`); `xlsx` / `jszip` nạp khi cần; tự lưu trữ phông; `copy-static` thôi chép `css/` và `js/` nguồn; chặn `config.js` / `embedded.js` lọt vào `dist` khi build cục bộ | `vite.config.mjs`, `tools/legacy-bundle.mjs`, `tools/legacy-min.cjs`, `tools/copy-static.mjs`, `src/legacy-scripts.mjs`, `src/main.tsx` | JS tải lần đầu ≤ 1 MB (nén gzip); ≤ 10 yêu cầu script; test e2e xuất BBTN vẫn đạt. **Xong.** 143 file `js/domain|data|ui` → nén từng file, bọc `try/catch` riêng (lỗi một file không chặn file sau), nối thành `assets/app-<băm>.js` + source map; thư viện giữ nguyên, mỗi file một tên có mã băm. Script: ~150 → 5 yêu cầu (+ `config.js` / `embedded.js`); JS gzip: 932 KB (app 469 KB, trước là 819 KB chia 143 file; XLSX 315 KB). `npm run test:min` chạy toàn bộ test trên mã đã nén (thêm vào CI). Kiểm: 523/523 test thường và đã nén; 85/85 màn trên bản build (`vite preview`) giống bản dev 0,000 %. **Không làm:** XLSX nạp khi cần (đã dưới 1 MB; XLSX được gọi đồng bộ cả ở lớp nghiệp vụ, đổi sẽ rủi ro); chặn `embedded.js` khỏi `dist` (README hướng dẫn nhúng vào bản phân phối; bản triển khai build từ git không có file này). **Phông:** Be Vietnam Pro tự lưu trữ — 12 file `css/fonts/*.woff2` (400/500/600/700 × tiếng Việt / Latin mở rộng / Latin, 190 KB, chỉ tải vùng cần dùng) + `css/fonts.css` (giữ đúng `unicode-range` của Google Fonts), giấy phép `css/fonts/OFL.txt`; bỏ liên kết Google Fonts trong `index.html`; công cụ chụp ảnh thôi cho phép máy chủ ngoài. e2e xuất BBTN cần `js/embedded.js`, máy này không có — chưa chạy |
| 8 | **Offline.** Service worker lưu vỏ app, gói JS, phông, mẫu BBTN; dữ liệu nhập vẫn ở `LocalStore` như hiện nay; nút "Có bản mới — tải lại" khi triển khai bản mới | `src/sw.js` (mới), `src/sw-register.ts` (mới), `tools/build-sw.mjs` (mới), `js/ui/auth-ui.js` (`Notify` có nút), `public/_headers`, `test/sw.test.js` (mới) | Tắt mạng sau lần mở đầu: mở, nhập, xuất được. **Xong.** `npm run build` → `tools/build-sw.mjs` sinh `dist/sw.js`: lưu sẵn 32 tệp / 3,4 MB (vỏ app, gói JS, CSS, 12 phông, biểu tượng, manifest, Hướng dẫn .md, `js/config.js` và `js/embedded.js` — mẫu BBTN — nếu có); mã phiên bản = mã băm nội dung. Vỏ app lưu theo trang gốc (Cloudflare chuyển `/index.html` → `/` bằng 307; phản hồi đã chuyển hướng không dùng được cho yêu cầu mở trang). Vỏ app và gói lấy từ bộ nhớ của đúng phiên bản đã cài (luôn cùng bản); ảnh Hướng dẫn: mạng trước, lưu khi xem; thư viện CDN có số phiên bản (PDF.js, Tesseract — kể cả dạng `@v7.0.0` và dữ liệu ngôn ngữ `…/4.0.0_best_int/…`, three.js): lưu lần đầu dùng — đã thử: xóa bộ nhớ HTTP, chặn hẳn `cdn.jsdelivr.net` → PDF, OCR, 3D vẫn chạy; Supabase, POST: không chặn. Bản mới: thông báo "Có bản mới của app" + nút **Tải lại** (không bị toast khác đẩy ra), chỉ tải lại khi bấm; hỏi bản mới mỗi giờ và khi quay lại tab; kích hoạt bản mới xóa bộ nhớ bản cũ. Chạy dev không đăng ký (gỡ bản cũ nếu có). `/sw.js` `no-cache`. Kiểm: 12 test đơn vị (service worker giả lập + bước build); Chromium thật, máy chủ tắt hẳn sau lần mở đầu, app ở đường dẫn con `/app/`: mở lại, thẻ mới, Hướng dẫn, nhập số, xuất BBTN .docx (mẫu từ `embedded.js` trên máy) đều được; triển khai bản mới → thông báo → bấm Tải lại → chạy bản mới, số liệu còn. Trên `wrangler dev` (header thật): đăng ký được, không vi phạm CSP, tắt wrangler vẫn mở được. Thông báo bản mới: axe 0 vi phạm ở 1440 và 390 px |
| 9 | **Triển khai.** Tệp `_headers` cho Cloudflare: CSP (cho phép Supabase, không `unsafe-inline` cho script), `X-Content-Type-Options`, `Referrer-Policy`, cache dài cho tệp có mã băm, không cache `index.html`; sửa `<title>` thành "Site Test Report"; `theme-color` | `public/_headers`, `index.html`, `public/manifest.webmanifest`, `test/headers.test.js` | Kiểm header trên bản xem trước; không lỗi CSP trên console. **Xong.** `public/_headers` (Vite chép vào `dist/`): CSP ở chế độ **Report-Only** — script chỉ từ app và `cdn.jsdelivr.net` (PDF.js, Tesseract.js, three.js) + `'wasm-unsafe-eval'` cho lõi OCR, không `unsafe-inline` / `unsafe-eval`; kết nối `*.supabase.co` (https, wss), `cdn.jsdelivr.net`; ảnh `data:` / `blob:` / Supabase; worker và khung PDF `blob:`; `object-src 'none'`, `frame-ancestors 'self'`; `style-src` còn `'unsafe-inline'` vì `style="--biến"` cho giá trị động. Kèm `nosniff` (nhờ đó `config.js` / `embedded.js` thiếu bị bỏ qua sạch, không chạy nhầm HTML), `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`. Cache: `/assets/*` 1 năm `immutable`; `/`, `index.html`, `js/*`, manifest, docs `no-cache`. Tiêu đề "Site Test Report", `theme-color` `#0b3c7a` (= `--brand-900`, cả manifest). Sửa kèm: manifest bị Vite băm vào `assets/` nên `start_url` và icon PWA trỏ sai → chuyển sang `public/`. Kiểm trên `wrangler dev`: header đúng từng đường dẫn, `_headers` không bị phục vụ; 85/85 màn không lỗi trang, không vi phạm CSP, giống mốc 0,000 % (công cụ chụp ảnh giờ bắt cả vi phạm CSP); PDF.js + worker chạy dưới CSP. Thử thêm dưới CSP ở chế độ **chặn** (chuỗi CSP của `_headers`, 18/12/2026): PDF.js + worker, OCR Tesseract (worker, lõi wasm, dữ liệu ngôn ngữ), mô hình 3D three.js đều chạy, 0 vi phạm. **Còn lại:** sau một tuần không thấy vi phạm trên console bản triển khai → đổi tên header thành `Content-Security-Policy` |

Thứ tự đề xuất: 0 → 1 → 2 → 3 → 4 → 7 → 9 → 5 → 6 → 8. Giai đoạn 0–3 không đổi hành vi nên làm trước; 7 và 9 cho
lợi ích lớn nhất ở hiện trường; 8 cần thử kỹ nhất nên làm cuối.

## 7. Rủi ro

| Rủi ro | Cách giảm |
| --- | --- |
| Đổi CSS làm lệch trang ít người mở (MC, TU, hộp thoại CPC / MRCT) | Bộ ảnh mốc GĐ 0 phủ cả các hộp thoại; so trước khi commit |
| Nối script đổi thứ tự nạp, module tham chiếu `window.X` chưa có | Giữ đúng thứ tự danh sách; test e2e xuất BBTN 3 pha và từng loại thiết bị sau GĐ 7 |
| Service worker giữ bản cũ sau triển khai | Mã bản build trong tên cache; nút tải lại; có cách tắt SW bằng tham số `?nosw` |
| CSP chặn Supabase hoặc thư viện bên thứ ba | Bật ở chế độ `Report-Only` trước một tuần |
| Xung đột với nhánh `claude/thiet-bi-chung` đang làm tiếp | Gộp `claude/thiet-bi-chung` vào nhánh này đầu mỗi giai đoạn; GĐ 2 (tách tệp CSS) làm nhanh trong một lần |
| Ảnh mốc lộ dữ liệu thật (repo công khai) | Script chặn `js/embedded.js`, `js/config.js` và mọi kết nối ra ngoài (từ GĐ 7 phông tự lưu trữ, không còn ngoại lệ Google Fonts); CSDL giả lập trong trình duyệt; ảnh không đưa lên git |

## 8. Không làm trong nhánh này

- Đổi màu, phông, bố cục; chế độ tối.
- Chuyển module cổ điển sang React hoặc TypeScript.
- Sửa logic đánh giá, ngưỡng, mẫu BBTN, CSDL, quy tắc RLS.
