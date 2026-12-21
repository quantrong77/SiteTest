# Phiếu nhập liệu hiện trường trên Google Sheet

Một file Google Sheet chung, dùng để:
- nhân viên ở hiện trường nhập số đo theo từng hạng mục QĐ 1901;
- người ở văn phòng mở cùng file, lấy số liệu để nhập vào Site Test Report hoặc lập BBTN.

Mỗi ô nhập trên phiếu mang đúng khóa số liệu của app (ở cột A, đang ẩn). Nhờ vậy về sau tải phiếu về là nhập thẳng được vào app.

## Cài đặt (làm một lần, trên máy tính)

1. Tạo một Google Sheet trống, đặt tên, ví dụ "Phiếu hiện trường".
2. Vào **Tiện ích mở rộng → Apps Script**.
3. Xóa nội dung có sẵn trong `Code.gs`, dán toàn bộ [apps-script/Code.gs](apps-script/Code.gs) vào.
4. Bấm **+ → Tập lệnh**, đặt tên `Spec`, dán toàn bộ [apps-script/Spec.gs](apps-script/Spec.gs) vào. Bấm **Lưu**.
5. Chọn hàm `caiDat` rồi bấm **Chạy**. Lần đầu Google hỏi cấp quyền: chọn tài khoản của mình → Nâng cao → Cho phép.
   Script chỉ đọc và sửa chính file này.
6. Quay lại bảng tính và tải lại trang. Thanh menu có thêm mục **Phiếu hiện trường**.
7. Chia sẻ file cho từng người trong nhóm với quyền **Người chỉnh sửa**. Không bật "Bất kỳ ai có đường liên kết".

Sau khi cài đặt, bảng tính có các tab sau.

| Tab | Dùng để |
|---|---|
| HOME | Chọn trạm, thiết bị, chu kỳ rồi tạo phiếu; xem danh sách phiếu và tiến độ |
| DM_THIETBI | Danh mục thiết bị do văn phòng nhập: Trạm, Thiết bị, Mẫu phiếu, Hãng, Kiểu loại, Số chế tạo, Năm sản xuất |
| MAU_… | Mẫu trống, đang ẩn. Không sửa các tab này |
| Tab phiếu | Mỗi lần thí nghiệm một thiết bị là một tab, tên dạng `Trạm_Thiết bị_năm-tháng-ngày` |

Các mẫu đang có:
- MBA 1 pha;
- MBA tổ 3 máy 1 pha;
- MBA 3 pha 110–220 kV;
- Kháng điện dầu;
- Máy cắt SF6;
- TU kiểu tụ, TU kiểu cuộn dây;
- TI cách điện dầu.

Chống sét van và dao cách ly sẽ có khi app có biểu mẫu cho hai loại này.

## Tạo phiếu (văn phòng, trước khi đi hiện trường)

1. Ở **DM_THIETBI**, nhập các thiết bị: mỗi thiết bị một dòng, chọn **Mẫu phiếu** cho đúng.
2. Ở **HOME**, chọn lần lượt:
   - **Trạm**, rồi **Thiết bị**. Mẫu phiếu tự điền theo danh mục.
   - **Chu kỳ**, **Ngày thí nghiệm**, **Người thí nghiệm**.
3. Tích ô **Tạo phiếu**. Kết quả:
   - Có thêm một tab phiếu. Phần thông tin thiết bị lấy sẵn từ danh mục; Ngày và Lý do thí nghiệm điền theo lựa chọn.
   - Hạng mục ngoài chu kỳ bị bỏ tích **Thực hiện** và ẩn đi. Riêng MBA thì giữ đủ mọi hạng mục; hạng mục nào không làm thì tự bỏ tích.
   - Danh sách ở HOME có thêm một dòng, kèm link mở phiếu.

Nên tạo phiếu khi còn có mạng. Khi mất mạng thì vẫn nhập được, nhưng không tạo phiếu mới được.

## Nhập ở hiện trường

- Nên dùng **máy tính bảng hoặc laptop**: một bảng có tới 8 cột số, màn hình rộng thì nhập nhanh hơn. Điện thoại vẫn dùng được, nên xoay ngang.
- Chỉ nhập vào **ô vàng**. Ô xám là không áp dụng.
- Số thập phân gõ dấu phẩy, ví dụ `1,25`. Ô nhập để dạng chữ nên Sheet không tự đổi số thành ngày.
- Hạng mục không làm thì bỏ tích **Thực hiện**: các hàng của hạng mục đó ẩn đi và không tính vào tiến độ.
- Nhập xong thì đổi **Trạng thái** ở đầu phiếu thành **Xong hiện trường**.
- Khi nơi đo hay mất sóng: trên app Google Sheets của điện thoại hoặc máy tính bảng, mở menu ⋮ của file → bật **Khả dụng khi không có mạng**. Số nhập lúc mất mạng sẽ tự đồng bộ khi có mạng lại.

## Lấy số liệu (văn phòng)

- Xem danh sách ở HOME để biết tiến độ và trạng thái từng phiếu. Nếu có người nhập lúc mất mạng, chọn menu **Phiếu hiện trường → Cập nhật tiến độ mọi phiếu** để tính lại.
- **Nhập vào Site Test Report:**
  1. Ở Google Sheet chọn **Tệp → Tải xuống → Microsoft Excel (.xlsx)**.
  2. Trên app, mở hoặc lập BBTN của thiết bị. Ở bước **③ Lần thí nghiệm** bấm **Nhập từ phiếu hiện trường (.xlsx)…** rồi chọn file vừa tải.
  3. Xem bảng đối chiếu rồi bấm **Điền … ô vào biên bản**:
     - ô mới thì điền;
     - ô trùng số thì bỏ qua;
     - ô khác số thì giữ số của biên bản, trừ khi tích **Lấy theo phiếu**.
  4. Đổi **Trạng thái** của phiếu thành **Đã lấy vào app**.

## Danh mục thiết bị lấy từ app

Trên app, ở trang **Danh mục thiết bị**, bấm **Chép danh mục cho phiếu hiện trường**. Nút này cần đăng nhập CSDL.

Mở tab DM_THIETBI, chọn ô **A2** rồi dán (Ctrl+V). Mỗi dòng có cột **Mã thiết bị (CSDL)**. Phiếu tạo từ dòng đó mang mã này, nên khi nhập vào app thì khớp đúng thiết bị.

App chỉ chép thiết bị chính đang lắp thuộc loại có mẫu phiếu. Với MBA, máy có pha A, B hoặc C dùng mẫu 1 pha; các máy còn lại dùng mẫu 3 pha 110–220 kV. Mẫu chép sang chỉ là gợi ý, sửa lại được ở cột **Mẫu phiếu**.

## Khi app thay đổi biểu mẫu

Người phát triển chạy `node tools/gsheet/build-spec.cjs` để sinh lại `Spec.gs`. Test `test/gsheet.test.js` sẽ báo nếu quên.

Sau đó, ở file Google Sheet: dán lại `Spec.gs` (và `Code.gs` nếu có đổi), rồi chọn menu **Phiếu hiện trường → Cài đặt / dựng lại mẫu**. Bước này chỉ dựng lại các tab MAU_…; HOME, DM_THIETBI và các tab phiếu đã nhập giữ nguyên.
