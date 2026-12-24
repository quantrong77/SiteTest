# Tải BBTN từ QLTN (X45)

Trang ẩn, chỉ tài khoản Quản trị: tải hàng loạt biên bản thí nghiệm (BBTN) từ trang QLTN về máy, xếp thư mục
`Trạm / Ngăn lộ / Thiết bị / Pha` và lập Excel thống kê `Thong_ke_BBTN.xlsx`.

**Mở trang:** vào **Sao lưu dữ liệu** (menu tài khoản → Quản trị), bấm 3 lần liên tiếp vào tiêu đề "Sao lưu dữ liệu".

## QLTN chỉ đọc

SiteTest không kết nối tới QLTN. Dấu trang **Tải BBTN từ SiteTest** chạy trong tab QLTN mà người dùng đã tự đăng nhập và chỉ:

- phân trang lưới kết quả tìm kiếm để đọc danh sách biên bản;
- gọi đúng nút có tiêu đề **Xem biên bản thí nghiệm** (kiểm lại tiêu đề trước mỗi lần gọi) để lấy bản xem PDF.

Không bấm hay gọi nút nào khác (Sửa, Xóa, Ghi, Ký, Chuyển hoàn thành…), không gửi biểu mẫu nào khác, không ghi bộ nhớ của trang QLTN.
Khung nổi chỉ hiện trên màn hình trình duyệt, đóng là gỡ. Test `test/qltn-bbtn.test.js` kiểm mã dấu trang không chứa tên các nút ghi / xóa
và chỉ có một yêu cầu POST (nút Xem).

## Các phần

| Phần | Tệp | Việc |
|---|---|---|
| Nhận trạm, loại biên bản, cấu hình | `js/domain/qltn-bbtn.js` | Tên trạm lấy từ danh mục trạm trong CSDL lúc chạy (không ghi trong mã). So khớp bỏ dấu, chuẩn hóa NFC; xét phần trạm trước phần ngăn lộ; hai trạm cùng tên khác cấp điện áp phải khớp cả cấp điện áp. |
| Dấu trang (chạy trong tab QLTN) | `js/ui/qltn-bbtn-page.js` | Đọc đơn vị đang chọn ở cây (báo đủ n/n dòng), bảng số phiếu theo trạm, lưu `QLTNPACK_manifest_*.json`, tải gói `QLTNPACK_<nhãn>_<nnn>.zip` (100 tệp/gói, tuần tự, thử lại 3 lần). |
| Trang ẩn | `js/ui/qltn-bbtn-ui.js` | Chọn trạm (một, nhiều, tất cả), loại biên bản, thư mục đích; Chép cấu hình, tải `bbtn_config.json`, tải `bbtn.py`, dấu trang. |
| Xếp thư mục, Excel (trên máy) | `public/bbtn/bbtn.py` | `todo` (khóa cần tải), `place` (xếp thư mục, đọc ngày ban hành / trạm / pha trong PDF), `excel` (3 sheet, đối chiếu). Đọc trạm từ `bbtn_config.json`. |

## Máy chạy bbtn.py

Python 3, `pip install openpyxl`, `pdftotext` (Poppler for Windows) trong PATH. Để `bbtn.py` và `bbtn_config.json` cùng thư mục.
Biến tùy chọn: `BBTN_DL` (thư mục Tải về của Chrome, mặc định `Downloads`), `BBTN_OUT` (thư mục đích), `BBTN_CFG` (đường dẫn cấu hình).

## Các bước

Các bước chi tiết hiện ngay trên trang ẩn (mục 5). Tóm tắt: dán cấu hình vào khung trên QLTN → đọc từng đơn vị → Lưu danh sách →
`python -I bbtn.py todo` → dán khóa, bấm Tải → `python -I bbtn.py place` (nhiều lần) → `python -I bbtn.py excel`.
Giữ thư mục `_he_thong` trong thư mục đích để lần sau chỉ tải phiếu mới.

## Hạn chế

- Cách đọc lưới, nút Xem, đường dẫn bản xem dựa trên trang QLTN hiện tại; QLTN đổi giao diện thì dấu trang báo lỗi (không ghi gì).
- Bản scan không đọc được chữ thì không có ngày ban hành; phiếu không nhận ra trạm nằm trong `_Chưa xác định trạm` để xử lý tay.
