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
   Quyền Google hỏi là mọi Google Sheet của tài khoản; mã script chỉ mở chính file này. Vì vậy chỉ cho người tin cậy quyền Người chỉnh sửa: họ sửa được cả mã script.
6. Quay lại bảng tính và tải lại trang. Thanh menu có thêm mục **Phiếu hiện trường**.
7. Chia sẻ file cho từng người trong nhóm với quyền **Người chỉnh sửa**. **Quyền truy cập chung** phải là **Hạn chế**. Không bật "Bất kỳ ai có đường liên kết": khi đó người ngoài có link file sửa được số liệu và cả mã script, và ai có link form cũng đọc, ghi được phiếu.

Sau khi cài đặt, bảng tính có các tab sau.

| Tab | Dùng để |
|---|---|
| HOME | Chọn trạm, thiết bị, chu kỳ rồi tạo phiếu; xem danh sách phiếu và tiến độ |
| DM_THIETBI | Danh mục thiết bị do văn phòng nhập: Trạm, Thiết bị, Mẫu phiếu, Hãng, Kiểu loại, Số chế tạo, Năm sản xuất, Ghi chú, Mã thiết bị (CSDL), **Ngăn** (cột cuối, J) |
| MAU_… | Mẫu trống, đang ẩn. Không sửa các tab này |
| Tab phiếu | Mỗi lần thí nghiệm một thiết bị là một tab, tên dạng `Trạm_Thiết bị_năm-tháng-ngày` |

Các mẫu đang có:
- MBA 1 pha;
- MBA tổ 3 máy 1 pha;
- MBA 3 pha 110–220 kV;
- Kháng điện dầu;
- Máy cắt SF6;
- TU kiểu tụ, TU kiểu cuộn dây;
- TI cách điện dầu;
- Chống sét van không khe hở 1, 2 hoặc 4 phần tử/pha;
- Dao cách ly 3 pha 1 hoặc 3 bộ truyền động;
- Kháng điện khô: kháng hạn dòng (pha A, B, C), kháng trung tính 3 tầng.

Lưu đồ công việc và hướng dẫn cho người dùng: mục **`PH` Phiếu hiện trường** trong `docs/HUONG_DAN_SU_DUNG.md`.

## Form nhập trên điện thoại (Web App)

Ứng dụng Google Sheets trên điện thoại không chạy menu / sidebar của Apps Script, và nhập thẳng trên bảng tính nhỏ dễ chạm nhầm ô. Form nhập là một trang web của chính file này: mở bằng trình duyệt điện thoại, mỗi lần một ô lớn.

- Hạng mục dạng bảng hiện **cả bảng** (các pha cùng lúc, chạm ô nào nhập ô đó) vì các pha thường đo xong cùng lúc; ô ngoài bảng nhập từng ô.
- Chọn nhanh điện áp đo cách điện: 2500 / 5000 V (cách điện cao thế, điền cả các ô trống cùng cột), 500 / 1000 V (cuộn thứ cấp TU, TI). Danh sách ở `FORM_QUICK` trong `NhapLieu.gs`.
- **Xóa phiếu** là xóa mềm: tab đổi tên `XOA_…` và ẩn, HOME ghi "Đã xóa"; khôi phục trong form (mục Đã xóa). Xóa hẳn: menu **Phiếu hiện trường → Xóa hẳn các phiếu đã xóa** (hỏi lại trước khi xóa).
- Chỉ hiện ô cần nhập (ô vàng) của các mục đang tích **Thực hiện**; không sửa được nhãn, khóa ô, thông tin phiếu (trừ Trạng thái).
- Ghi theo **khóa ô** ở cột A, không theo số hàng: chèn / ẩn hàng trên Sheet không làm ghi lệch.
- Mỗi lần ghi gửi kèm số cũ: ô đã bị người khác sửa thì **không ghi đè**, form hỏi giữ số nào.
- Ô số bật bàn phím số; gõ `1.25` lưu thành `1,25`. Số lệch ≥ 5 lần so với các pha khác cùng hàng phải bấm **Vẫn lưu** mới đi tiếp.
- Mất sóng: ô đã nhập giữ trong máy (gắn với đúng phiếu), tự gửi khi có mạng hoặc khi mở lại phiếu đó.
- **Tạo phiếu ngay ở hiện trường** (nút **+ Tạo phiếu mới**): gõ để tìm nhanh Trạm → Ngăn → Thiết bị trong DM_THIETBI (trạm chưa có cột Ngăn thì bỏ bước Ngăn), không dấu hoặc theo số chế tạo (mẫu phiếu, số chế tạo, mã thiết bị tự lấy theo danh mục), chu kỳ, ngày, người thí nghiệm. Thiết bị đã có phiếu chưa lấy vào app thì form hỏi **Mở phiếu đã có** / **Vẫn tạo phiếu mới**. Thiết bị chưa có trong danh mục: gõ tên, chọn mẫu (phiếu không có mã thiết bị, app khớp theo số chế tạo). Phiếu tạo từ form cũng hiện trong danh sách ở HOME.
- Có **Hoàn tác**, hỏi lại khi bỏ tích mục đã có số, cảnh báo khi phiếu đã "Đã lấy vào app".
- Tiến độ và cột Đánh giá nhanh cập nhật sau mỗi lần ghi (như khi nhập trên Sheet).
- **Đọc số bằng micro bàn phím:** ở ô số bấm **Gõ chữ / đọc số (🎤 bàn phím)**, rồi bấm 🎤 trên bàn phím điện thoại (Gboard, iPhone) và đọc vd "sáu mươi nghìn", "một phẩy năm", "lớn hơn mười nghìn". Form đổi chữ thành số khi lưu (60000, 1,5, > 10000) và báo lại để kiểm tra; sai thì bấm Hoàn tác. Câu có từ không phải số (vd "không đo") giữ nguyên chữ. Form không có nút micro riêng: khung Apps Script chặn micro của trang (máy tính báo bị chặn, điện thoại treo). Trên máy tính: đọc chính tả của Windows (**Win + H**) không có tiếng Việt, đọc tiếng Việt sẽ ra chữ sai; đọc số bằng tiếng Anh ("seven hundred five" → 705) hoặc gõ tay.

**Cài đặt (chủ file, một lần, trên máy tính):**
1. Trong Apps Script bấm **+ → Tập lệnh**, đặt tên `NhapLieu`, dán [apps-script/NhapLieu.gs](apps-script/NhapLieu.gs).
2. Bấm **+ → HTML**, đặt tên `FormNhapLieu` (không đặt `NhapLieu`: Apps Script không cho tệp HTML trùng tên tệp tập lệnh), dán [apps-script/FormNhapLieu.html](apps-script/FormNhapLieu.html). Dán lại cả `Code.gs`, `Spec.gs` bản mới. Bấm **Lưu**.
3. Chạy lại menu **Phiếu hiện trường → Cài đặt / dựng lại mẫu** (ghi ID file cho form).
4. **Triển khai → Tùy chọn triển khai mới →** chọn loại **Ứng dụng web**:
   - *Thực thi với tư cách*: **Người dùng truy cập ứng dụng web** (mỗi người dùng quyền của chính mình);
   - *Ai có quyền truy cập*: **Bất kỳ ai có Tài khoản Google**.
   Không chọn "Tôi" ở mục thực thi: khi đó ai có link cũng ghi được vào file.
5. Chép **URL ứng dụng web** (đuôi `/exec`). Trên Sheet, menu **Phiếu hiện trường → Form nhập trên điện thoại (link)** cũng hiện link này.
6. Gửi link cho nhóm. Người mở phải được chia sẻ file với quyền **Người chỉnh sửa**. Lần đầu Google hỏi cấp quyền; với tài khoản Gmail thường có thể hiện "Google chưa xác minh ứng dụng này" → **Nâng cao → Đi tới … (không an toàn)** → **Cho phép** (script chỉ đọc / ghi file Sheet người đó được chia sẻ).
7. Trên điện thoại: mở link → Chia sẻ → **Thêm vào Màn hình chính**. Trong Site Test Report, trang **PH Phiếu hiện trường** (thanh bên) lưu link này để mở nhanh và chép gửi người khác.

**Cập nhật form sau này:** dán file mới, rồi **Triển khai → Quản lý bản triển khai → ✏ → Phiên bản: Phiên bản mới → Triển khai**. Giữ nguyên bản triển khai cũ thì link không đổi.

Form cần mạng để mở trang và tải phiếu. Nơi hay mất sóng: mở phiếu khi còn sóng; ô nhập lúc mất sóng được giữ và gửi sau. Muốn nhập hoàn toàn không mạng thì dùng ứng dụng Google Sheets với **Khả dụng khi không có mạng**.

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

## Máy cắt nhiều chỗ cắt

Ngoài mẫu **Máy cắt SF6 ≥110 kV** (1 chỗ cắt/pha) có thêm ba mẫu:
- **Máy cắt SF6 2 chỗ cắt/pha**
- **Máy cắt SF6 4 chỗ cắt/pha**
- **Máy cắt SF6 4 chỗ cắt/pha, hai trụ truyền động mỗi pha**: cuộn đóng, cuộn cắt đo riêng từng trụ.

Bảng thời gian và R tiếp xúc tách từng chỗ cắt (A1, A2…). Ba mẫu này đều có sẵn cột thời gian điện trở đóng trước (PIR), mục tụ phân áp và mục áp lực thủy lực / khí nén. Máy không có PIR thì để trống cột đó; máy không có tụ phân áp hoặc dùng lò xo thì bỏ tích **Thực hiện** ở mục tương ứng.

Ô **Kiểu truyền động** ở đầu phiếu nên ghi rõ "Lò xo", "Thủy lực" hoặc "Khí nén".

Khi nhập phiếu vào app, app tự đổi cấu hình biên bản theo phiếu và báo trước khi điền:
- số chỗ cắt và bộ truyền động lấy theo mẫu phiếu;
- PIR và tụ phân áp được bật khi phiếu có số;
- kiểu truyền động lấy theo ô Kiểu truyền động.

App không tắt tùy chọn biên bản đang bật.

Nút chép danh mục của app gợi ý mẫu theo số chỗ cắt đã khai báo của máy. Máy cắt ≥220 kV chưa rõ số chỗ cắt có ghi chú nhắc chọn lại mẫu; sửa ở cột **Mẫu phiếu** của DM_THIETBI.

## Mẫu Chống sét van, Dao cách ly và cột Đánh giá nhanh

Mẫu **Chống sét van** (QĐ 1901 Điều 15, Bảng 26 mục II) và **Dao cách ly** (Điều 13, Bảng 22) sinh từ biểu mẫu của app, theo đúng mục của BBTN mẫu của đơn vị. Phiếu nhập vào app được như các loại khác.

- **Chống sét van:** 3 mẫu theo số phần tử mỗi pha (1, 2, 4). Mục 6 *Đo tổn hao công suất* theo mẫu của đơn vị, không có trong Bảng 26, nên không tự hiện theo chu kỳ.
- **Dao cách ly:** 2 mẫu theo số bộ truyền động (1 bộ, 3 bộ). Phiếu có sẵn 2 dao tiếp địa và mục động cơ; máy không có thì để trống hoặc bỏ tích **Thực hiện**.
- **Chu kỳ:** theo cột của Bảng 22, 26 trong bản PDF gốc. Ví dụ định kỳ 1 năm của CSV chỉ có mục dòng rò; cao áp DCL chỉ có ở lần sau lắp đặt.
- Khi nhập vào app, biên bản tự đổi cấu hình theo phiếu: số phần tử của CSV; bộ truyền động, số dao tiếp địa, động cơ của DCL.
- Phiếu CSV, DCL tạo bằng mẫu cũ (trước bản này) có khóa ô khác. App không nhận các ô đó. Tạo lại phiếu bằng mẫu mới.

Ở hai mẫu này, cột **Đánh giá nhanh** (cột L) tự ghi Đạt / Cảnh báo / Không đạt ngay khi nhập số. Cột chỉ dùng ngưỡng ghi rõ trong QĐ 1901:

| Hạng mục | Ngưỡng |
|---|---|
| IR phần chính CSV; IR phần sơ cấp DCL | ≥ 1000 MΩ |
| IR đế CSV; IR mạch điều khiển DCL | ≥ 2 MΩ |
| Dòng rò tổng CSV Irò | ≤ 2 mA hoặc ≤ 1,3 × Irò*: bình thường; 2–2,8 mA: cảnh báo; > 2,8 mA: không đạt (kèm việc phải làm) |
| Dòng rò thành phần điện trở CSV | ≤ 4 lần giá trị khởi đầu |
| Nhiệt độ 3 pha CSV | chênh ≤ 10 °C |
| R tiếp xúc mạch chính DCL | lệch giữa các pha (Rmax − Rmin)/Rmin ≤ 50 %; ≤ giới hạn NSX nếu nhập |
| R tiếp xúc dao tiếp địa DCL | chỉ so giới hạn NSX nếu nhập |
| Bộ đếm sét, đồng hồ dòng rò CSV | chọn Đạt / Không đạt |
| R tiếp điểm phụ DCL | ≤ 50 Ω (loại 2–10 A) hoặc ≤ 1 Ω (loại 200 mA) |
| Kiểm tra bên ngoài, thao tác, liên động, cao áp | chọn Đạt / Không đạt |

### Đánh giá nhanh các mẫu khác (MBA, kháng dầu, máy cắt, TU, TI, kháng khô)

Quy tắc khai báo ở [rules.cjs](rules.cjs), ngưỡng lấy đúng từ phần đánh giá của app. Phiếu chỉ thấy số của lần đo này, nên **không** có các tiêu chí so với giá trị khởi đầu / lần trước (R một chiều ±5 %, điện dung ±5 %, R60 giảm > 30 %), không quy đổi nhiệt độ, không tra Bảng 5, 10, 15 theo cấp điện áp. Ngưỡng "mới / vận hành" lấy theo ô **Lý do thí nghiệm** (Sau lắp đặt, Sau sửa chữa = mới); ô trống thì lấy ngưỡng vận hành và ghi chú.

| Mẫu | Hạng mục | Ngưỡng |
|---|---|---|
| MBA, kháng dầu | Cách điện cuộn dây | Kht = R60/R15 ≥ 1,3; thấp hơn: **Cần xem xét** |
| | Cách điện lõi từ, gông từ (MBA) | > 500 MΩ (mới), > 100 MΩ (vận hành) |
| | tgδ cuộn dây | ≤ 1 %; vượt: **Cần xem xét** (số đo chưa quy về 20 °C) |
| | R một chiều từng nấc | (Rmax − Rmin)/RTB ≤ 2 % giữa các pha |
| | Tỷ số biến từng nấc (MBA) | lệch giữa các pha ≤ 0,5 % |
| | tgδ C1 sứ | < Bảng 52 theo ô loại cách điện sứ; kháng dầu vận hành: tăng 70–100 % so với nhãn **Cần xem xét**, > 100 % Không đạt |
| | Điện dung C1 sứ (kháng dầu) | ±5 % so với nhãn / xuất xưởng |
| Máy cắt | Cách điện | sơ cấp – đất ≥ 1000 MΩ; mạch điều khiển, cuộn, động cơ ≥ 2 MΩ |
| | Bảng thời gian (hàng cuối) | R tiếp xúc cùng chỗ cắt lệch giữa các pha ≤ 50 %; không đồng thời (Bảng 20): cắt ≤ 2,5 ms trong pha, ≤ 3,3 ms giữa pha; đóng ≤ 3,3 / ≤ 5 ms; tiếp điểm điện trở đóng trước ≤ 6,7 / ≤ 10 ms |
| | Tiếp điểm phụ | ≤ 1 Ω đạt mọi loại; ≤ 50 Ω chỉ đạt với loại 2–10 A; > 50 Ω không đạt |
| | Khí SF6 | độ ẩm < 200 ppmv; điểm sương ≤ −5 °C; tinh khiết > 98,5 % (mới) / > 97 %; SO2 < 2 (mới) / < 12 ppmv |
| | Thao tác | chọn Đạt / Không đạt |
| TU | Cách điện | sơ cấp TU kiểu tụ > 50 MΩ; thứ cấp > 200 MΩ (NSX không quy định) |
| | tgδ toàn bộ TU (sơ đồ 1) | ≤ 1 %; ≥ 0,7 %: **Cần xem xét** (đo 1 năm/lần) |
| TI | Cách điện thứ cấp | ≥ 200 MΩ (NSX không quy định) |
| | tgδ | ≤ 0,5 % (mới), ≤ 1 % (vận hành); ≥ 0,7 %: **Cần xem xét** |
| | Thử AC cuộn thứ cấp | chọn Đạt / Không đạt |
| Kháng khô | Trở kháng | so hàng định mức (trống: ô trở kháng định mức chung): −0/+10 % hoặc ±5 % theo ô dung sai |
| | Cách điện | ≥ giới hạn NSX nếu nhập; không nhập: tham khảo |

Cập nhật: dán Code.gs, Spec.gs mới, chạy **Cài đặt / dựng lại mẫu**, rồi cập nhật lại bản triển khai Web App (giữ link cũ). Phiếu đã tạo trước bản này (chỉ đến cột K): lần sửa số đầu tiên tự thêm cột L "Đánh giá nhanh" rồi đánh giá, số đã nhập giữ nguyên; tiêu đề "Đánh giá nhanh" ở từng bảng chỉ có trên phiếu tạo mới.

Đây là đánh giá nhanh tại hiện trường. Kết luận của BBTN vẫn phải xét tổng thể theo Điều 3: hướng dẫn NSX, số liệu xuất xưởng, các lần trước.

## Lấy số liệu (văn phòng)

- Xem danh sách ở HOME để biết tiến độ và trạng thái từng phiếu. Nếu có người nhập lúc mất mạng, chọn menu **Phiếu hiện trường → Cập nhật tiến độ và đánh giá nhanh mọi phiếu** để tính lại.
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

Mở tab DM_THIETBI, chọn ô **A2** rồi dán (Ctrl+V). Mỗi dòng có cột **Mã thiết bị (CSDL)** và **Ngăn** (cột J, để form điện thoại chọn Trạm → Ngăn → Thiết bị; danh mục dán trước đây chưa có cột này thì dán lại và chạy Cài đặt để có tiêu đề cột). Phiếu tạo từ dòng đó mang mã này, nên khi nhập vào app thì khớp đúng thiết bị.

App chỉ chép thiết bị chính đang lắp thuộc loại có mẫu phiếu (MBA, KH, KK, MC, TU, TI, CSV, DCL). Với MBA, máy có pha A, B hoặc C dùng mẫu 1 pha; các máy còn lại dùng mẫu 3 pha 110–220 kV. Mẫu chép sang chỉ là gợi ý, sửa lại được ở cột **Mẫu phiếu**.

## Khi app thay đổi biểu mẫu

Người phát triển chạy `node tools/gsheet/build-spec.cjs` để sinh lại `Spec.gs`. Quy tắc đánh giá nhanh khai báo ở hàng bảng của biểu mẫu app (`sheetRule`, vd `js/domain/types/csv/schema.js`); `cols` giới hạn quy tắc vào một số cột. Test `test/gsheet.test.js` sẽ báo nếu quên.

Sau đó, ở file Google Sheet: dán lại `Spec.gs` (và `Code.gs` nếu có đổi), rồi chọn menu **Phiếu hiện trường → Cài đặt / dựng lại mẫu**. Bước này chỉ dựng lại các tab MAU_…; HOME, DM_THIETBI và các tab phiếu đã nhập giữ nguyên.
