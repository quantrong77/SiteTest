# Hướng dẫn sử dụng Site Test Report

Lập BBTN thí nghiệm hiện trường theo QĐ 1901/QĐ-EVNNPT: nhập số → app quy đổi, so sánh, đánh giá → xuất BBTN Word. Hiện có **máy biến áp** và **biến dòng điện** (TI kín dầu ≥110 kV, xem [phần TI](#ti-bien-dong-dien)); biến điện áp, kháng điện dầu, máy cắt, dao cách ly, chống sét van đang phát triển (ô "Sắp có" trên trang chính).

> **Mở hướng dẫn:** nút **?** hoặc phím **F1** (mở đúng phần của trang đang xem). Nút **Mở →** nhảy tới trang đó. Ô **🔍 Tìm trong hướng dẫn** (gõ không dấu cũng được): bấm một kết quả trong danh sách để nhảy tới, **Enter / ▼** kết quả tiếp, **Shift+Enter / ▲** kết quả trước. Trên các trang, giải thích dài chỉ hiện câu đầu: bấm **ⓘ** để xem đủ (bấm ra ngoài hoặc Esc để đóng); cảnh báo vẫn hiện đủ. Ảnh minh họa dùng **số liệu giả**.

## Bản đồ chức năng

Mở app là vào `TN` **Trang chủ**. Chọn loại thiết bị ở đó, app chuyển sang trang con của loại. Thanh bên chia **3 vùng**:

- **Công việc**: Trang chủ, Danh mục thiết bị, Biên bản đã lưu (CSDL).
- **Biên bản đang mở**: cạnh tiêu đề vùng ghi loại · thiết bị · ngày · tình trạng (chưa lưu / nháp / hiện trường / đã chốt). Dưới là các bước của một lần thí nghiệm, đánh số theo các bước loại thiết bị có (loại chưa có trang Xuất xưởng bắt đầu từ Lịch sử). Cạnh tên mỗi bước có nhãn trạng thái (vd "chưa có XX", "4/12", "2 không đạt").
- **Tra cứu & công cụ**: Thống kê bất thường, Phiếu Google Sheet (cách cũ), Tiêu chuẩn & tra cứu.

Tài khoản vai trò **Hiện trường** chỉ thấy Trang chủ, Khởi tạo và Nhập số liệu.

| Vùng / bước | Trang | Dùng để | |
|---|---|---|---|
| **Công việc** | `TN` [Trang chủ](#tn-trang-chu-trang-chinh) | Chọn loại thiết bị, tiếp tục biên bản đang mở, biên bản đang ở hiện trường, biên bản gần đây | [Mở →](#app:home) |
| | `≡` [Danh mục thiết bị](#tram-ngan-thiet-bi) | Tra cứu Trạm – Ngăn – Thiết bị; thêm / sửa / xóa theo vai trò | [Mở →](#app:catalog) |
| | `DB` [Biên bản đã lưu (CSDL)](#db-co-so-du-lieu-csdl) | Đăng nhập, mở / lưu biên bản | [Mở →](#app:db) |
| **1 · Xuất xưởng** | `XX` [Số liệu xuất xưởng](#xx-so-lieu-xuat-xuong) | Nạp test report làm giá trị khởi đầu | [Mở →](#app:factory) |
| **2 · Lịch sử** | `LS` [Các lần thí nghiệm trước](#ls-cac-lan-thi-nghiem-truoc) | Xem các lần đo đã có trong CSDL | [Mở →](#app:history) |
| | `NB` [Nhập BBTN cũ](#nb-nhap-bbtn-cu) | Đưa BBTN .docx / .pdf cũ vào CSDL | [Mở →](#app:importReport) |
| **3 · Khởi tạo** | `KT` [Thông tin chung & cấu hình](#0-muc-0-thong-tin-chung-va-cau-hinh) | Trình khởi tạo 4 bước | [Mở →](#app:general) |
| | `GH` [Lưu nháp & giao hiện trường](#nhap-hien-truong-truc-tiep-tren-app-giao-phieu) | Lưu nháp lên CSDL, giao cho người ở hiện trường, kết thúc và lấy số về | [Mở →](#app:fieldTrip) |
| **4 · Nhập số liệu** | `HT` [Nhập nhanh từng ô (điện thoại)](#ht-nhap-hien-truong) | Từng ô cỡ lớn, giọng nói | [Mở →](#app:field) |
| | `0` [Mô hình 3D](#0-mo-hinh-3d-mba) | Bấm bộ phận → ô nhập | [Mở →](#app:model3d) |
| | `1`…`13` [Hạng mục](#cac-hang-muc-thi-nghiem) | Hướng dẫn đo, nhập, đánh giá | [Mở mục 3 →](#app:ir) |
| **5 · Đối chiếu** | `ĐC` [Bảng đối chiếu](#dc-bang-doi-chieu) | Lần này cạnh XX / khởi đầu / lần trước | [Mở →](#app:compare) |
| **6 · Theo tiêu chuẩn** | `Σ` [Tổng hợp](#tong-hop-va-ket-luan) | Ngưỡng cứng, kết luận | [Mở →](#app:summary) |
| **7 · Xu hướng** | `↗` [Xu hướng](#xu-huong) | Đồ thị, dự báo | [Mở →](#app:trend) |
| **8 · Báo cáo & xuất** | `BC` [Báo cáo hiện trường](#bc-bao-cao-hien-truong) | Báo cáo + BBTN một tệp | [Mở →](#app:siteReport) |
| | `QL` [Gửi sang QLTN](#ql-gui-sang-qltn) | Điền phiếu QLTN (MBA 110–500 kV) | [Mở →](#app:qltn) |
| | `SO` [Phụ lục chụp sóng OLTC](#so-phu-luc-chup-song-oltc) | Tệp phụ lục riêng | [Mở →](#app:oltcAppx) |
| | `PL` [Phụ lục BBTN](#pl-phu-luc-bbtn) | SFRA, dầu, DFR sứ… | [Mở →](#app:appendix) |
| **Tra cứu & công cụ** | `BT` [Thống kê bất thường](#bt-thong-ke-bat-thuong) | Thiết bị có hạng mục Không đạt / Cần xem xét; đếm theo loại; xuất Excel | [Mở →](#app:abnormal) |
| | `PH` [Phiếu Google Sheet (cách cũ)](#ph-phieu-hien-truong-google-sheet) | Form nhập trên điện thoại, link file Sheet, nhập phiếu vào biên bản | [Mở →](#app:fieldSheet) |
| | `TC` [Bộ tiêu chí](#tc-bo-tieu-chi-danh-gia) · `K` [Hệ số sứ](#k-he-so-quy-doi-su) · `TV` [Thư viện](#tv-thu-vien-tai-lieu) · `HD` [Cấu hình HD đo](#hd-cau-hinh-huong-dan-do) | Ngưỡng, bảng tra, tài liệu | [Mở →](#app:criteria) |
| Menu tài khoản (góc trên phải) | `ND` [Người dùng & phân quyền](#nd-nguoi-dung-phan-quyen-quan-tri) | Duyệt tài khoản (chỉ Quản trị, nhóm Quản trị trong menu) | [Mở →](#app:users) |

## Bắt đầu nhanh: lập một biên bản

![Màn hình chính: thanh bên theo 8 bước, thanh biên bản đang lập, thanh công cụ, hạng mục đang nhập và khung Tài liệu tham khảo](img/01-man-hinh-chinh.webp)

1. **Bước 1–2** (thiết bị chưa có dữ liệu): nạp test report ở `XX`, BBTN cũ ở `NB`.
2. **Bước 3:** **Mới** (mở trang chính) → bấm ô **Máy biến áp** → khởi tạo 4 bước.
3. **Bước 4:** mỗi hạng mục: **Hướng dẫn đo** → **Nhập số liệu** → **Đánh giá**.
4. **Bước 5–7:** `ĐC` đối chiếu → `Σ` **Điền kết luận tự động** → `↗` xu hướng.
5. **Bước 8:** **Xuất BBTN** (.docx) hoặc `BC` báo cáo; **Lưu ▾** → CSDL / file .json.

> **Lưu ý:** app tự lưu bản đang nhập trên trình duyệt của máy này. Dùng máy khác: lưu CSDL hoặc .json.

## Màn hình và thao tác chung

### Bố cục

![Thanh bên: 8 bước của lần thí nghiệm (nhãn trạng thái cạnh tên bước), nhóm Cơ sở dữ liệu, Tiêu chuẩn & tra cứu](img/17-menu.webp)

| Thành phần | Thao tác |
|---|---|
| Ký hiệu máy cắt cạnh hạng mục (vùng **Biên bản đang mở**) | hở: chưa nhập · xanh: Đạt · vàng: Cần xem xét · đỏ gạch: Không đạt; chấm tròn: trang không có kết quả đánh giá |
| Thanh bên | **«** / **Ctrl+B** thu gọn; kéo mép để đổi rộng; bấm tên nhóm để đóng / mở; **Tra cứu & công cụ** mặc định thu gọn, bấm tiêu đề để mở |
| Thanh công cụ | **+** Mới (về trang chính, chọn loại) · **Mở ▾** · **Lưu ▾** · **Xuất BBTN** (.docx) · nút bảng tính = **Xuất khác ▾**. Màn rộng: một hàng cùng thanh biên bản; màn hẹp: xuống hàng thứ hai |
| Dòng đường dẫn (đầu trang của biên bản) | **Trang chủ › Bước N · tên bước** — cho biết đang ở bước nào; loại thiết bị và S/N xem ở thanh biên bản đầu trang. Bấm **Trang chủ** để về trang chủ |
| Thanh **biên bản đang lập** (đầu trang) | Thiết bị · S/N · ngày · loại · **Đã lưu / Chưa lưu** (CSDL) trên một dòng; di chuột lên để xem tên trường; bấm để sửa thông tin chung |
| Nút đồng hồ (**Phiên khác**) | Mở phiên khác của cùng thiết bị (hỏi lại nếu bản đang lập chưa lưu) |
| **Trước / Tiếp** cuối trang | Dính đáy màn hình khi cuộn; dòng nhỏ là hướng, dòng dưới là tên mục (di chuột để xem đủ) |
| Nút **↑** góc dưới | Về đầu trang |

### Bốn bước của mỗi hạng mục

![Thanh bước: Chuẩn bị · Hướng dẫn đo · Nhập số liệu · Đánh giá (số màu đỏ: mục cần chú ý)](img/18-thanh-buoc.webp)

| Bước | Có gì |
|---|---|
| **Chuẩn bị** | An toàn, thiết bị cần mang |
| **Hướng dẫn đo** | Mục đích, sơ đồ đấu dây có hình, trình tự, lưu ý |
| **Nhập số liệu** | Bảng nhập, nạp file máy đo, giọng nói, xu hướng tại ô |
| **Đánh giá** | Đo · quy đổi · tham chiếu · giới hạn · kết quả · căn cứ |

Khung **Tài liệu tham khảo** bên phải (màn hình rộng): bấm **×** để ẩn, bảng rộng hơn.

> **Lưu ý:** hướng dẫn trong app không thay sơ đồ, phương án an toàn và quy trình đơn vị đã duyệt.

### Nhập số, màu ô, hoàn tác

![Bảng nhập số liệu mục 3: ô xám tự tính, viền xanh Đạt, ô Không đạt viền đỏ có dấu ✕](img/04-nhap-so-lieu.webp)

| Phím / dấu hiệu | Ý nghĩa |
|---|---|
| **Enter** / **Tab** / **Shift+Tab** | Xuống hàng / ô kế / ô trước |
| Dán từ Excel vào ô đầu | Điền cả bảng |
| **⇉** hoặc **Ctrl+D** (tỷ số biến) | Chép sang 2 pha còn lại, chỉ ô trống |
| **Ctrl+Z** / **Hoàn tác** | Đảo thao tác của hạng mục |
| Vạch màu đầu cột | Pha **A vàng · B xanh lá · C đỏ** (cùng màu trên đồ thị) |
| Ô xám | Tự tính, vẫn gõ đè được |
| Viền xanh · đỏ ✕ · vàng ! | Đạt · Không đạt · Cần xem xét (rê chuột xem căn cứ) |
| Ô tô vàng "Tự điền từ …" | App điền sẵn, cần kiểm tra; sửa là bỏ tô |
| Ô viền vàng, dòng "không phải số" | Ô số có chữ không đọc được (vd "12 MΩ", "1.234,5"): ô này không được tính và đánh giá. Ghi số với dấu phẩy thập phân, không kèm đơn vị. Ký hiệu "-", "x", "/" (không đo) không bị báo |
| Cột tên hàng | Giữ cố định bên trái khi cuộn ngang bảng rộng |
| Tắt công tắc **Thực hiện** (đầu hạng mục) | Không đánh giá, không ghi CSDL (vẫn giữ số) |
| Gõ vào tên hàng / đề mục cột (TI, TU, KH, MC) | Đổi tên đối tượng đo cho đúng máy (vd "Cuộn cắt 1 (TC1)"); in ra BBTN, không đổi số liệu và CSDL; để trống ô = dùng lại tên gốc |

Bảng đánh giá: dòng tô xen kẽ; ô **Ghi chú** dài hiện 3 dòng, **bấm để xem đủ**.

### Khung so sánh dưới ô nhập

Ô có lịch sử trong CSDL hiện khung nhỏ dưới số:

| Ký hiệu | Ý nghĩa |
|---|---|
| **XX / LĐ / KĐ ±%** | So với giá trị khởi đầu: xuất xưởng / sau lắp đặt / sau sửa chữa (không có: loại + năm lần sớm nhất, vd **ĐK 2023**) |
| **Trước ±%** | So với lần gần nhất |
| **Dự báo ⚠ tháng/năm** | Sắp chạm ngưỡng QĐ 1901 trong 3 năm |
| Nền vàng | Đã vượt ngưỡng |
| Icon biểu đồ | Mở `↗` đúng máy và chuỗi số liệu; **← Về ô vừa xem** để quay lại |

MBA tự ngẫu: R cuộn cao áp tự đổi giữa A-N và A-Am + Am-N để so được với lần trước.

### Nhập bằng giọng nói

![Đầu hạng mục: nút Đọc số, Liên tục, Đọc lại và dòng Nghe](img/19-giong-noi.webp)

1. Bấm ô đầu → **🎙 Đọc số** → cho phép micro (cần **https** và mạng).
2. Đọc: "một trăm hai mươi lăm phẩy ba", "4500 mê ga".
3. **Liên tục**: tự xuống ô. Lệnh: **bỏ qua · lùi · xóa · dừng**.
4. Nhận được: **bíp cao**, ô nháy xanh. Không hiểu: **hai bíp thấp**.
5. **Đọc lại**: máy đọc "tên ô: số".

### Dùng trên điện thoại (iPhone, Android)

**Cài ra màn hình chính** (mở toàn màn hình như app, không có thanh địa chỉ):

| Máy | Cách cài |
|---|---|
| iPhone / iPad | Mở trang bằng **Safari** → nút **Chia sẻ** (ô vuông mũi tên lên) → **Thêm vào MH chính** → **Thêm** |
| Android | Mở trang bằng **Chrome** → menu **⋮** → **Cài đặt ứng dụng** (hoặc **Thêm vào màn hình chính**) |

Trên điện thoại:

- Thanh đầu trang hai hàng: hàng trên mã loại thiết bị (MBA, TI…) · S/N (ngày, loại xem ở Thông tin chung), nút đồng hồ mở phiên khác, tài khoản, bảng màu, trợ giúp; hàng dưới **+** · **Mở** · **Lưu** · **Xuất BBTN**.
- **Trước / Tiếp** dính ngay trên thanh điều hướng đáy (trừ trang `HT` Nhập hiện trường: trang này có nút Trước / Tiếp chuyển ô riêng).
- Cuộn xuống để nhập: thanh đầu trang **tự ẩn**; cuộn lên một chút là hiện lại.
- **Thanh điều hướng đáy** (5 nút cho ngón cái): **Trang chính** · **Nhập số** (Nhập hiện trường, các hạng mục) · **Đánh giá** (Tổng hợp & kết luận; số đỏ = số hạng mục không đạt) · **Báo cáo** (Báo cáo hiện trường) · **Menu** (danh sách đầy đủ các trang). Nút sáng theo trang đang mở; thanh ẩn khi bàn phím đang mở.
- Bảng số đo rộng: **vuốt ngang** trong bảng, cột tên hàng giữ nguyên bên trái.
- Chạm ô số: hiện bàn phím số; màn hình không tự phóng to.
- Nhập nhiều ô liên tiếp bằng một tay: dùng trang `HT` Nhập hiện trường (một ô lớn, nút **Trước / Đọc số / Tiếp** ở đáy).

### Dùng bằng bàn phím, giảm chuyển động

- **Tab** / **Shift+Tab** đi qua mọi nút và ô; nút đang chọn có viền xanh. **Enter** / **Space** để bấm; **Esc** đóng hộp thoại.
- Phím tắt: **F1** mở hướng dẫn đúng phần đang xem · **Ctrl+B** thu gọn thanh bên · **Ctrl+Z** hoàn tác của hạng mục · **Ctrl+D** chép sang các pha (tỷ số biến) · **Ctrl+S** lưu khi soát cạnh PDF.
- Thanh chia khung **Tài liệu tham khảo**: Tab tới thanh rồi **←** / **→** đổi bề rộng (**Shift** bước lớn, **Home** về mặc định).
- Thông báo nổi dừng lại khi Tab vào; nút **Hoàn tác** / **✕** trong thông báo bấm được bằng bàn phím.
- Máy đặt **giảm chuyển động** (Windows: Cài đặt → Trợ năng → Hiệu ứng hình ảnh → tắt Hiệu ứng hoạt hình; iPhone: Trợ năng → Chuyển động): app tắt hiệu ứng trượt, phóng to, chuyển cảnh; vòng xoay đang tải chạy chậm.

### Dùng khi mất mạng

Sau lần mở đầu tiên có mạng, app lưu sẵn trên máy: mở lại, nhập số, đánh giá và xuất BBTN .docx đều được khi mất mạng
(trạm không có sóng, chế độ máy bay).

- Số liệu đang nhập lưu trên máy như trước; mất mạng không làm mất số liệu.
- Cần mạng: đăng nhập, lưu / đọc CSDL, các lần thí nghiệm trước, danh mục thiết bị. Khi mất mạng, các trang này báo lỗi
  kèm nút **Thử lại**.
- Đọc PDF, nhận chữ trong ảnh (OCR), mô hình 3D: cần mạng ở lần dùng đầu, sau đó dùng được khi mất mạng.
- Ảnh minh họa trong Hướng dẫn chỉ có khi đã xem lúc có mạng.
- Khi có bản app mới, góc màn hình hiện **Có bản mới của app** → bấm **Tải lại**. Số liệu đang nhập giữ nguyên.
  Chưa bấm thì vẫn dùng bản đang mở.

## `TN` Trang chủ (trang chính)

![Trang chính: biên bản đang mở, ô chọn loại thiết bị (loại chưa có ghi Sắp có), biên bản gần đây](img/26-trang-chinh.webp)

Mở app, bấm **Mới**, hoặc bấm **Trang chủ** ở thanh bên hay dòng đường dẫn là về trang này.

| Phần | Dùng để |
|---|---|
| **Biên bản đang mở** | Loại thiết bị, S/N, trạm, ngày, lý do, đã lưu CSDL chưa. Bấm **Tiếp tục ›** để nhập tiếp |
| **Lập biên bản mới** | Bấm ô loại thiết bị (có biểu tượng: **Máy biến áp**, **Biến dòng điện**, **Biến điện áp**, **Kháng điện dầu**, **Máy cắt**, **Dao cách ly, dao tiếp địa**, **Chống sét van**). Ô mờ ghi **Sắp có** kèm điều QĐ 1901: loại đang phát triển, chưa bấm được |
| **Biên bản gần đây** | 12 biên bản mới nhất trong CSDL (cần đăng nhập), mọi loại thiết bị. Có nhiều loại thì có nút lọc. **Mở** để mở biên bản; **Tất cả biên bản ›** sang trang `DB` |

- Mở biên bản (CSDL, file .json, BBTN cũ) là vào đúng trang con của loại thiết bị. Biên bản cũ chưa ghi loại mở thành máy biến áp.
- Bấm ô loại thiết bị khi đang có biên bản chưa lưu: biên bản đó bị thay thế. Lưu CSDL hoặc .json trước.

## `HT` Nhập hiện trường

[Mở trang →](#app:field)

![Trang Nhập hiện trường trên điện thoại: một ô lớn, nút Trước / Đọc số / Tiếp, bản đồ ô](img/07-hien-truong.webp)

Một ô lớn mỗi lần, dùng một tay trên điện thoại.

1. Chọn hạng mục ở dải nút đầu trang (số ô đã nhập / tổng). Trên điện thoại dải nút là một hàng, **vuốt ngang** để xem các hạng mục khác.
2. Gõ số → **Tiếp** / **Enter**; **◀ Trước** để lùi.
3. Dưới ô: đánh giá ngay và tiến độ.
4. **Bản đồ ô**: chạm để nhảy; **Thứ tự** theo hàng / cột.

## Kiểu hiển thị tùy chọn

Ba màn có ô **Kiểu hiển thị** để đổi cách trình bày. App nhớ lựa chọn theo từng máy; số liệu, đánh giá và BBTN không đổi theo kiểu. Kiểu đứng đầu mỗi hàng là kiểu mặc định.

| Màn | Kiểu | Khi nào nên dùng |
| --- | --- | --- |
| Nhập hiện trường | **Từng ô** | Kiểu đang dùng từ trước, có bản đồ ô |
| | **Từng ô, bàn phím số lớn** | Đeo găng, ngoài nắng: phím số to ngay trên trang, không gọi bàn phím của điện thoại. Vừa mở ô, số đầu tiên bấm vào ghi đè số cũ |
| | **Cả hàng một lần** | Đo đủ ba pha của một nấc rồi nhập liền; thấy ngay độ lệch giữa các pha. Enter đi hết hàng rồi sang hàng sau |
| Nhập số liệu (bảng) | **Bảng đầy đủ** | Xem mọi cột tính |
| | **Bảng gọn, xem chi tiết từng ô** | Màn nhỏ: ẩn cột tính, chọn xem thêm cột quy đổi hoặc độ lệch; chạm một ô để đọc tham chiếu, giới hạn, căn cứ |
| | **Kết quả ngay dưới ô** | Soát số: giá trị quy đổi và độ lệch nằm dưới ô, cột cuối vẽ độ lệch so với giới hạn (vạch đứng), nút **Chỉ hàng cần xử lý** |
| Tổng hợp & kết luận | **Bảng tổng hợp** | Xem số dòng đạt / không đạt của từng hạng mục |
| | **Danh sách, mở sẵn chỗ cần xử lý** | Xử lý lần lượt: mỗi dòng Không đạt có nút **Mở ô này** đưa tới đúng ô |
| | **Như trang 1 của BBTN** | Soát lần cuối theo đúng bố cục sẽ in |

## Nhập hiện trường trực tiếp trên app (giao phiếu)

Văn phòng giao một biên bản nháp cho người đi đo. Người đi đo mở biên bản trên điện thoại và nhập thẳng vào biên bản đó, nên không phải nhập lại số vào app như với phiếu Google Sheet. Nhiều người nhập chung một biên bản được: số gửi từng ô nên không ghi đè nhau.

![Lưu đồ nhập hiện trường trên app: văn phòng lập và giao biên bản, điện thoại mở phiếu, nhập số, gửi từng ô lên CSDL, báo xong, văn phòng lấy số về, đánh giá và chốt](img/28-luu-do-nhap-hien-truong-app.webp)

Ba làn của lưu đồ là ba nơi làm việc: app ở văn phòng, CSDL, app trên điện thoại ở hiện trường. Số trên mỗi khung là thứ tự các bước bên dưới.

### Chuẩn bị (một lần)

- Chủ dự án chạy các migration `20261222000100_field_sync.sql`, `20261223000100_field_files.sql` và `20261230000100_field_cfg.sql` trong SQL Editor của Supabase.
- Quản trị cấp vai trò **Hiện trường** cho người đi đo ở trang **Người dùng**. Vai trò này chỉ xem được biên bản được giao cùng lịch sử (xuất xưởng, các lần trước) của chính thiết bị đó, chỉ nhập được biên bản được giao, không lưu hay chốt được cả biên bản. Người Nhập liệu, Quản trị cũng được giao nhập hiện trường, không cần thêm vai trò (xem [trình tự quyền](#vai-tro-va-trinh-tu-quyen)).

### Ở văn phòng (bước 1–2)

1. Lập biên bản như thường (**Khởi tạo**: trạm → ngăn → thiết bị). Máy trong danh mục chưa có số chế tạo (số tạm `TAM-…`) vẫn lưu nháp được; người ở hiện trường nhập số thật, lưu lại thì số thật ghi vào đúng máy đó. Chốt biên bản vẫn cần số thật.
2. Thanh bên, bước **Khởi tạo** → `GH` **Lưu nháp & giao hiện trường**: ① bấm **Lưu lên CSDL (bản nháp)**; ② tích người nhập, bấm **Giao và mở nhập hiện trường**. Biên bản trên máy phải đã lưu đủ lên CSDL thì mới giao được.

![Mục Giao nhập hiện trường (nay ở trang Lưu nháp & giao hiện trường): tình trạng, phiên bản, người nhập, nút kết thúc và lấy số về, ảnh và file hiện trường đã gửi](img/29-ht-giao.webp)

Trong lúc hiện trường đang nhập, máy văn phòng không lưu đè được cả biên bản.

Ảnh động từng bước, từ lập biên bản đến giao và theo dõi (bấm ảnh để xem cỡ lớn):

![Ảnh động các bước giao hiện trường: chọn loại thiết bị, chọn trạm – ngăn – thiết bị, kiểm tra lần thí nghiệm, mở Lưu nháp & giao hiện trường, lưu nháp, tích người nhập, giao, theo dõi ở Trang chủ](img/34-ht-giao-dong.webp)

### Ở hiện trường (bước 3–5)

3. Đăng nhập trên điện thoại. Trang chính có mục **Phiếu hiện trường được giao**: bấm phiếu để mở.

   ![Phiếu hiện trường được giao trên điện thoại: mỗi phiếu ghi trạm, ngăn, thiết bị, tình trạng, số lượt nhập, người được giao](img/31-ht-phieu.webp)

4. Nhập số ở trang **Nhập hiện trường** (từng ô, đọc số bằng giọng nói) hoặc trang hạng mục đầy đủ (cả bảng 3 pha, nạp file máy đo).
   - Đầu mỗi trang có thanh trạng thái: **Đã gửi hết**, **Chờ gửi N ô**, **Mất sóng**, **N ô xung đột**.

     ![Trang Nhập hiện trường trên điện thoại với thanh Phiếu hiện trường ở đầu: Đã gửi hết, phiên bản, giờ lấy số, các nút Gửi và lấy số ngay, Chụp ảnh, Gửi file máy đo / ảnh, Xong hiện trường, Phiếu khác](img/32-ht-nhap.webp)

   - Máy thực tế khác biên bản (cuộn đặt OLTC, phép đo cuộn cao áp, số cuộn nhị thứ…): đổi ngay ở mục 0 hoặc đầu hạng mục. Cấu hình mới gửi về CSDL như một ô số liệu, máy người khác và văn phòng tự đổi biểu mẫu theo.
   - **Chụp ảnh**, **Gửi file máy đo / ảnh**: ảnh lớn được thu nhỏ trước khi gửi.
   - Mất sóng: số và ảnh giữ trên máy (kể cả khi tắt máy), có sóng lại thì tự gửi. Bấm **Gửi và lấy số ngay** để gửi ngay.
   - Khoảng 20 giây một lần, máy lấy số người khác nhập về.
   - Hai người sửa cùng một ô: người gửi sau thấy số của mình, số trên CSDL, ai nhập và lúc nào. Chọn **Giữ số của tôi** hoặc **Lấy số trên CSDL**.

     ![Thanh Phiếu hiện trường báo 1 ô xung đột: số của bạn, số trên CSDL, người nhập và giờ; nút Giữ số của tôi, Lấy số trên CSDL](img/33-ht-xung-dot.webp)

5. Nhập xong, bấm **Xong hiện trường**. Nút chỉ chạy khi đã gửi hết ô, ảnh, file và không còn ô xung đột. Sau khi báo xong, các ô nhập trên máy hiện trường bị khóa; muốn nhập thêm phải nhờ văn phòng mở lại.

### Lấy số về và chốt (bước 6–7)

6. Trang chính của văn phòng có mục **Biên bản đang ở hiện trường**: tình trạng, số lượt nhập, giờ cập nhật, người được giao. Bấm **Mở xem ở văn phòng** để mở biên bản. Ở trang `GH` **Lưu nháp & giao hiện trường**, bấm **Lấy số hiện trường về máy này** (hoặc **Kết thúc hiện trường và lấy số về** khi hiện trường chưa báo xong). Ảnh, file hiện trường gửi lên có link tải ở cùng mục.
   - Thiếu số: bấm **Mở lại cho hiện trường**, quay lại bước 4.

   ![Trang chính văn phòng, mục Biên bản đang ở hiện trường: tình trạng, số lượt nhập, giờ cập nhật, người được giao; nút Mở xem ở văn phòng, Nhập như hiện trường](img/30-ht-tien-do.webp)

7. Đối chiếu, đánh giá, **Lưu & chốt (final)**, xuất BBTN như thường.

Khi bấm **Lưu & chốt** hoặc **Xong hiện trường**, app liệt kê hạng mục Không đạt, thiếu dữ liệu, chưa nhập và ô không phải số. Bạn vẫn chốt hoặc báo xong được. Riêng hạng mục tự động Không đạt mà ghi tay **Đạt** ở trang Tổng hợp & kết luận thì phải ghi lý do trước khi chốt; lý do lưu cùng biên bản, không in vào BBTN.

## `PH` Phiếu hiện trường (Google Sheet)

Phiếu hiện trường là một file Google Sheet chung của nhóm:
- người ở hiện trường nhập số đo theo hạng mục QĐ 1901, trên máy tính bảng, laptop hoặc điện thoại;
- người ở văn phòng tạo phiếu trước khi đi, theo dõi tiến độ, rồi đưa số liệu vào app.

Mỗi ô nhập trên phiếu mang đúng khóa số liệu của app, nên app điền đúng ô mà không cần gõ lại.

Trang **PH Phiếu hiện trường** trên thanh bên (icon điện thoại) gom các việc của app: mở **form nhập trên điện thoại**, mở file Google Sheet, chép link gửi người cùng nhóm, chép danh mục cho DM_THIETBI, đi tới bước ③ để nhập file .xlsx. Link lưu riêng trên từng máy; app chỉ nhận link đúng dạng của Google.

[Mở trang →](#app:fieldSheet)

### Lưu đồ công việc

![Lưu đồ Phiếu hiện trường: chép danh mục từ app, tạo phiếu trên Google Sheet, nhập số ở hiện trường, tải .xlsx, nhập vào biên bản, đánh giá và xuất BBTN](img/27-luu-do-phieu-hien-truong.webp)

Ba làn của lưu đồ là ba nơi làm việc: app Site Test Report, Google Sheet ở văn phòng, Google Sheet ở hiện trường. Số trên mỗi khung là thứ tự các bước bên dưới.

### Cài đặt file Sheet (làm một lần)

Người quản lý file làm trên máy tính, chi tiết ở `tools/gsheet/README.md`:
1. Tạo Google Sheet trống, vào **Tiện ích mở rộng → Apps Script**.
2. Dán toàn bộ `Code.gs`; thêm tệp `Spec` và dán toàn bộ `Spec.gs`. Bấm **Lưu**.
3. Chạy hàm `caiDat` (lần đầu Google hỏi cấp quyền), rồi tải lại bảng tính. Thanh menu có thêm **Phiếu hiện trường**.
4. Chia sẻ file cho từng người với quyền **Người chỉnh sửa**. Không bật "Bất kỳ ai có đường liên kết".

**Khi app đổi biểu mẫu** (có mẫu mới, thêm hạng mục): dán lại `Spec.gs` (và `Code.gs` nếu có đổi), rồi chọn menu **Phiếu hiện trường → Cài đặt / dựng lại mẫu**. Chỉ các tab mẫu `MAU_…` được dựng lại; HOME, DM_THIETBI và các phiếu đã nhập giữ nguyên.

| Tab | Dùng để |
|---|---|
| HOME | Chọn trạm, thiết bị, chu kỳ rồi tạo phiếu; danh sách phiếu, tiến độ, trạng thái |
| DM_THIETBI | Danh mục thiết bị chép từ app |
| MAU_… | Mẫu trống, đang ẩn. Không sửa |
| Tab phiếu | Mỗi lần thí nghiệm một thiết bị là một tab, tên dạng `Trạm_Thiết bị_năm-tháng-ngày` |

### Chuẩn bị ở văn phòng (bước 1–3)

1. **Chép danh mục (app).** Đăng nhập CSDL, mở trang **Danh mục thiết bị**, bấm **Chép danh mục cho phiếu hiện trường**.
   - App chép thiết bị chính đang lắp thuộc loại có mẫu phiếu: MBA, KH, KK, MC, TU, TI, CSV, DCL.
   - Kháng KH, KK tổ 3 máy 1 pha chép thành một dòng.
   - Thiết bị tạo trước từ danh mục TNĐK có số chế tạo tạm `TAM-…`: cột số chế tạo để trống.
2. **Dán danh mục (Sheet).** Mở tab DM_THIETBI, chọn ô **A2**, dán (Ctrl+V). Soát cột **Mẫu phiếu**:
   - app gợi ý mẫu theo thông số đã có (MBA theo pha, máy cắt theo số chỗ cắt, kháng khô theo loại);
   - máy cắt ≥220 kV chưa rõ số chỗ cắt có ghi chú nhắc chọn lại mẫu 2 hoặc 4 chỗ cắt;
   - sửa tay được nếu gợi ý chưa đúng.
3. **Tạo phiếu (Sheet).** Ở HOME chọn **Trạm → Thiết bị** (mẫu phiếu tự điền), rồi **Chu kỳ**, **Ngày thí nghiệm**, **Người thí nghiệm**, và tích **Tạo phiếu**.
   - Có thêm một tab phiếu, thông tin thiết bị điền sẵn từ danh mục.
   - Hạng mục ngoài chu kỳ bị bỏ tích **Thực hiện** và ẩn đi (MBA giữ đủ hạng mục, chỉ bỏ tích).
   - Danh sách ở HOME có thêm một dòng kèm link mở phiếu.

Nên tạo phiếu khi còn có mạng; mất mạng vẫn nhập được nhưng không tạo phiếu mới được.

### Nhập ở hiện trường (bước 4–5)

**Nên dùng form nhập trên điện thoại** (link ở trang PH, chủ file triển khai một lần theo `tools/gsheet/README.md`). Form đọc / ghi thẳng vào phiếu trên Google Sheet nhưng tránh được các lỗi hay gặp khi chạm trên bảng tính nhỏ:

| Màn hình | Làm gì |
|---|---|
| Danh sách phiếu | **+ Tạo phiếu mới**; lọc **Đang nhập** / **Tất cả**, tìm theo trạm, thiết bị. Phiếu còn ô chưa gửi có nhãn vàng |
| Tạo phiếu mới | Trạm → Ngăn → Thiết bị theo DM_THIETBI (cột Ngăn có từ bản chép danh mục 21/12/2026; danh mục cũ không có thì bỏ bước Ngăn): gõ vài chữ để tìm nhanh (không dấu cũng được, thiết bị tìm được cả theo số chế tạo), chạm để chọn, Enter lấy kết quả đầu; mẫu phiếu tự chọn theo danh mục, chu kỳ, ngày (mặc định hôm nay), người thí nghiệm. Tạo xong mở luôn phiếu để nhập |
| Phiếu | Khung nhận diện (thiết bị, trạm, số chế tạo, mẫu, chu kỳ, ngày) và tiến độ; các mục kèm công tắc **Thực hiện**; **Nhập tiếp ô còn trống**; **Trạng thái**, **Báo xong hiện trường** |
| Nhập bảng | Hạng mục dạng bảng (cách điện, điện trở một chiều, tiếp xúc, thời gian thao tác…) hiện **cả bảng**: mọi pha / hàng cùng lúc, chạm ô nào nhập ô đó, Enter sang ô kế bên. Bảng nhiều cột thì vuốt ngang (cột tên hàng đứng yên). Cột tên hàng hiện Đánh giá nhanh của hàng. **◀ Trước** / **Tiếp ▶** chuyển sang bảng hoặc ô khác |
| Nhập ô lẻ | Ô ngoài bảng (nhiệt độ, kết quả kiểm tra…): một ô nhập lớn, ô lựa chọn là các nút bấm |

- **Chọn nhanh điện áp đo cách điện**: chạm ô Điện áp đo trong bảng điện trở cách điện (CSV, DCL, MC, kháng, MBA) → thanh dưới màn hình có **2500 V** / **5000 V**, điền ô đó và các ô trống cùng cột (hàng lõi từ / gông từ MBA không gợi ý). Ô điện áp đo cuộn thứ cấp TU, TI có **500 V** / **1000 V**. Vẫn gõ được số khác.
- Ô số bật bàn phím số; gõ dấu chấm thập phân được lưu thành dấu phẩy. Cần gõ chữ (`> 10000`, `/`) thì bấm **Gõ chữ**.
- Số lệch từ 5 lần trở lên so với các pha khác cùng hàng: ô chuyển đỏ, số **chưa gửi** cho tới khi bấm **Vẫn lưu** (hoặc **Sửa**); còn ô đỏ thì chưa sang bảng khác được. Ô lẻ: nút đổi thành **Vẫn lưu**.
- Góc trên báo **Đã lưu ✓** / **Đang lưu…** / **Chưa gửi n ô** (mất sóng: số giữ trong máy, tự gửi khi có mạng hoặc khi mở lại phiếu đó).
- Người khác vừa sửa cùng ô: form không ghi đè mà hỏi **Giữ số trên phiếu** hay **Ghi số của tôi**.
- Tạo phiếu ở hiện trường thay cho bước 1–3 khi văn phòng chưa tạo. Thiết bị đã có phiếu chưa lấy vào app thì form hỏi **Mở phiếu đã có** hay **Vẫn tạo phiếu mới**: cùng lần thí nghiệm thì mở phiếu đã có. Thiết bị chưa có trong danh mục: bấm **Thiết bị không có trong danh mục**, gõ tên, chọn mẫu, và nhập số chế tạo trên phiếu để app khớp đúng thiết bị.
- **Xóa phiếu** (cuối màn hình phiếu): form hỏi lại, nêu số ô đã nhập. Phiếu chuyển vào mục **Đã xóa** của danh sách: tab bị ẩn và đổi tên `XOA_…` trên Google Sheet, số liệu còn nguyên, HOME gạch ngang dòng phiếu, app không đọc tab này khi nhập .xlsx. Bấm **Khôi phục** để dùng lại. Chủ file xóa hẳn bằng menu **Phiếu hiện trường → Xóa hẳn các phiếu đã xóa** trên máy tính (không khôi phục được nữa, trừ lịch sử phiên bản của file).
- Bỏ tích mục đã có số: form hỏi lại. Phiếu đã "Đã lấy vào app": form cảnh báo, phải bấm **Vẫn sửa**.
- Dòng **Đánh giá nhanh** tính theo số đã lưu của cả hàng (mọi mẫu).

Nhập thẳng trên Google Sheet vẫn được, theo các quy tắc dưới đây.

4. **Nhập số đo.**
   - Chỉ nhập vào **ô vàng**; ô xám là không áp dụng. Số thập phân gõ dấu phẩy, ví dụ `1,25`.
   - Hạng mục không làm: bỏ tích **Thực hiện**; các hàng của hạng mục ẩn đi và không tính vào tiến độ.
   - Mọi mẫu có cột **Đánh giá nhanh** (cột L): tự ghi Đạt / Cần xem xét / Cảnh báo / Không đạt theo ngưỡng QĐ 1901 ngay khi nhập (danh sách ngưỡng: `tools/gsheet/README.md`). Phiếu không so với số xuất xưởng, lần trước. Đây chỉ là đánh giá nhanh; kết luận BBTN vẫn xét tổng thể trong app.
   - Nơi đo hay mất sóng: trên app Google Sheets, menu ⋮ của file → bật **Khả dụng khi không có mạng**. Số nhập lúc mất mạng tự đồng bộ khi có mạng lại.
   - Nên dùng máy tính bảng hoặc laptop; điện thoại thì xoay ngang.
5. **Báo xong.** Đổi **Trạng thái** ở đầu phiếu thành **Xong hiện trường**.

### Đưa số liệu vào app (bước 6–10)

6. **Theo dõi và tải về (Sheet).** HOME hiện tiến độ và trạng thái từng phiếu; có người nhập lúc mất mạng thì chọn menu **Phiếu hiện trường → Cập nhật tiến độ và đánh giá nhanh mọi phiếu**. Rồi chọn **Tệp → Tải xuống → Microsoft Excel (.xlsx)**.
7. **Nhập phiếu vào biên bản (app).** Mở hoặc lập biên bản của thiết bị. Ở bước ③ **Lần thí nghiệm** bấm **Nhập từ phiếu hiện trường (.xlsx)…** và chọn file vừa tải. App xếp phiếu của đúng thiết bị lên đầu (theo mã thiết bị, số chế tạo, trạm, ngày).
   - Phiếu khác loại thiết bị: app không cho điền; chọn đúng phiếu.
   - Máy cắt, CSV, DCL, kháng khô: biên bản tự đổi cấu hình theo mẫu phiếu (số chỗ cắt, PIR, tụ phân áp, kiểu truyền động; số phần tử; bộ truyền động, dao tiếp địa, động cơ; loại kháng, số tầng). App báo trước khi điền và không tắt tùy chọn biên bản đang bật.
8. **Bảng đối chiếu.** Xem rồi bấm **Điền … ô vào biên bản**:
   - ô mới thì điền;
   - ô trùng số thì bỏ qua;
   - ô **khác số** thì giữ số của biên bản, trừ khi tích **Lấy theo phiếu**;
   - hạng mục đã bỏ tích trên phiếu được đánh dấu không thực hiện.
9. **Đánh giá và xuất.** Làm tiếp như biên bản thường: đối chiếu, đánh giá, xuất BBTN, lưu CSDL. Thiết bị số tạm `TAM-…`: lưu biên bản có số chế tạo thật thì app ghi số thật vào đúng máy đó, không tạo máy mới.
10. **Đóng phiếu (Sheet).** Đổi **Trạng thái** của phiếu thành **Đã lấy vào app**.

### Mẫu phiếu đang có

| Loại | Mẫu |
|---|---|
| MBA | 1 pha (mỗi máy một phiếu); tổ 3 máy 1 pha (cả tổ một phiếu); 3 pha 110–220 kV |
| Kháng điện dầu | 3 pha |
| Kháng điện khô | Kháng hạn dòng (pha A, B, C); kháng trung tính 3 tầng |
| Máy cắt SF6 | 1, 2, 4 chỗ cắt/pha; 4 chỗ cắt hai trụ truyền động mỗi pha |
| TU | Kiểu tụ (CVT); kiểu cuộn dây (cảm ứng) |
| TI | Cách điện dầu ≥110 kV |
| Chống sét van | Không khe hở, 1, 2 hoặc 4 phần tử/pha |
| Dao cách ly | 3 pha, 1 hoặc 3 bộ truyền động |

## `0` Mục 0: Thông tin chung và cấu hình

[Mở →](#app:general) Mở bằng `KT`, nút **Mới**, hoặc bấm thanh **biên bản đang lập** ở đầu trang.

![Bước ① Thiết bị: chọn Trạm → Ngăn → Thiết bị, cấu hình MBA, số chế tạo, test report](img/02-khoi-tao.webp)

| Bước | Nhập gì |
|---|---|
| ① **Thiết bị** | Trạm → Ngăn → Thiết bị (tổ 1 pha: chọn **Pha** hoặc **Cả tổ**); chưa đăng nhập: nhập S/N |
| ② **Thông số** | Tự điền: CSDL → test report → BBTN gần nhất; ô vàng tự điền, ô đỏ thiếu; **Nhập ảnh nameplate…** |
| ③ **Lần thí nghiệm** | Lý do, ngày giờ, nhiệt độ, độ ẩm, hạng mục; *Sau sửa chữa*: có lấy làm **giá trị khởi đầu mới** không. **Ngày thí nghiệm**: biên bản mới mặc định là thời điểm hiện tại; bấm biểu tượng lịch để chọn ngày, giờ, phút; **kéo thanh** bên dưới để chỉnh giờ phút; **Bây giờ** đặt lại thời điểm hiện tại. BBTN và CSDL vẫn ghi ngày (dd/mm/yyyy); giờ phút lưu kèm biên bản |
| ④ **Mẫu & cấu hình** | Template BBTN, file xuất xưởng, phạm vi xuất, phụ lục, cách đo cuộn cao áp |

Đầu trang có khung **Sẵn sàng so sánh**: ✓ đủ · ! cần xem · ○ thiếu, kèm nút sửa nhanh.

**Số liệu nhập trên Google Sheet "Phiếu hiện trường":** ở bước ③ bấm **Nhập từ phiếu hiện trường (.xlsx)…**. Cách làm đầy đủ và lưu đồ: xem [`PH` Phiếu hiện trường](#ph-phieu-hien-truong-google-sheet).

![Bước ② Thông số kỹ thuật: ô tự điền, nút Điền lại từ CSDL / test report, Nhập ảnh nameplate](img/03-thong-so.webp)

### Mẫu BBTN và số mục

| Mẫu | Dùng cho |
|---|---|
| **A / B / C** | Tổ 3 máy 1 pha, một máy một BBTN |
| **3P** | Tổ 3 máy 1 pha, BBTN chung (hoặc tách từng pha, tải ZIP) |
| **110** | MBA 3 pha 110–220 kV |

| Hạng mục | Mẫu A/B/C, 110 | Mẫu 3P |
|---|---:|---:|
| Bên ngoài · Không tải · Cách điện · Tổ đấu dây · Sứ | 1–5 | 1–5 |
| tgδ cuộn dây · R một chiều · Tỷ số biến | 6 · 7 · 8 | 7 · 8 · 9 |
| OLTC · Độ ẩm · TI chân sứ · Ngắn mạch | 9 · 10 · 11 · 12 | 11 · 10 · 13 · 14 |

Lý do *Sau lắp đặt*, *Sau sửa chữa* dùng ngưỡng "MBA mới"; các lần khác dùng ngưỡng máy vận hành.

**Mẫu 3P, nhập chung cả tổ:** chọn ở bước ① **Cả tổ A+B+C** → app lấy số chế tạo cả 3 máy, sứ xuyên của **từng máy** (CSDL, rồi BBTN gần nhất của chính máy đó — BBTN cũ theo pha được chuyển đúng cột: cao / trung áp theo pha, trung tính ← cột N, hạ áp a / b ← sứ 3.1 / 3.2) và lịch sử đo của cả 3 máy để so sánh từng pha. Thiếu số chế tạo pha B, C thì nhập ở bước ① hoặc ngay khung **Chọn pha cần xuất** (bước ④), rồi bước ② bấm **Điền lại** nếu cần.

**Ngăn có hơn một máy mỗi pha** (vd hai bộ A/B/C, máy thay thế, dự phòng) mà chưa khai báo tổ: ô Thiết bị hiện **mỗi bộ một dòng "Tổ 3 máy 1 pha: A … · B … · C …"** (ghép theo thứ tự số chế tạo) — chọn đúng dòng của bộ cần làm, rồi Pha chọn **Cả tổ A+B+C**. Ghép chưa đúng thì sửa ở các ô **Máy pha A / B / C** hiện thêm bên dưới. Máy không thuộc tổ đang chọn vẫn chọn riêng được trong ô Thiết bị.

## `XX` Số liệu xuất xưởng

[Mở trang →](#app:factory)

![Trang Số liệu xuất xưởng: cây Trạm → Ngăn → Thiết bị bên trái, danh sách lần FAT bên phải](img/08-xuat-xuong.webp)

Test report (FAT) lưu CSDL = **giá trị khởi đầu** cho so sánh và xu hướng.

1. Chọn trên cây **Trạm → Ngăn → Thiết bị**; ô **Tìm** không cần dấu.
2. **Nhập test report (.xlsx)…** → chọn máy, ngăn → **Lưu**. Đọc được file tổ 1 pha (*Máy 1/2/3*) và 3 pha chung vỏ (*Pha A/B/C*).
3. **Nhập test report sứ (.xlsx)…**: C1, tgδ sứ xuất xưởng.
4. Thiếu nhiệt độ đo trong file → khung **Nhiệt độ đo xuất xưởng** hiện ra để nhập.

| Chuột phải vào | Lệnh |
|---|---|
| Lần nhập | Xem · Sửa · Gán ngăn · **Dùng cho biên bản đang lập** · Tải file · Xóa |
| Ngăn | Khai tổ máy 3 pha |
| Máy chính | Lịch sử vị trí lắp đặt |
| Sứ / OLTC / TI | Thay … này |

> **Thiết bị chưa vận hành:** nhập test report, lưu CSDL trước; khi lập BBTN chọn thiết bị là app tự lấy.

## `LS` Các lần thí nghiệm trước

[Mở trang →](#app:history)

![Trang Các lần thí nghiệm trước: ngày, loại, hạng mục có số liệu, vai trò Khởi đầu / Lần trước](img/24-lan-truoc.webp)

Bảng các lần đo của máy trong CSDL: ngày, loại, hạng mục, số giá trị. Đánh dấu **Khởi đầu** và **Lần trước**; lần sau ngày biên bản không tính. Cần đăng nhập.

## `NB` Nhập BBTN cũ

[Mở trang →](#app:importReport)

![Trang Nhập BBTN cũ: chọn nhiều file hoặc cả thư mục](img/09-nhap-bbtn-cu.webp)

1. **Chọn file BBTN…** / **Chọn cả thư mục…** (.docx, .pdf có chữ, .pdf scan — OCR trên máy).
   - BBTN MBA scan có bảng kẻ ô (mẫu NPTS3-CA 2018–2021): app tách lưới rồi đọc từng ô, khoảng 1 phút mỗi bản 5 trang. Luôn soát lại theo PDF.
   - Đọc đúng hơn: OCR trước bằng MinerU, rồi chọn PDF **cùng** tệp `.mineru.json` (xem [BBTN scan](#bbtn-scan-ocr-bằng-mineru)).
2. Kiểm tra S/N, ngày, **lý do**, cột **Trạm / ngăn** (app gợi ý).
   - S/N so **không phân biệt khoảng trắng** ("1234 567" ≡ "1234567"): các BBTN của một máy vào cùng thiết bị, dùng cách viết đã có trong CSDL.
   - Chọn ngăn cho một file: các file cùng máy trong lô theo cùng ngăn; file đã lưu nháp được gắn ngăn vào CSDL ngay.
3. **Đã có trong CSDL** (cùng S/N và cùng số BB hoặc cùng ngày): app không tự lưu thêm bản.
   - **Soát bản đã lưu cạnh PDF** / **Mở bản đã lưu**: mở đúng bản trong CSDL để xem, sửa.
   - **Đọc lại & so sánh**: bảng các ô khác nhau giữa file và bản đã lưu. Mặc định chỉ tích các ô bản đã lưu đang trống; tích thêm ô muốn ghi đè → **Ghi N ô vào bản đã lưu**. Ô không tích giữ nguyên.
   - **Lần khác / thay thế…**: lần thí nghiệm khác trong ngày (bắt buộc ghi lý do) hoặc thay thế bản cũ.
4. PDF: **Soát cạnh PDF** → sửa ô sai ở khung bên phải → **Lưu** (hoặc **Ctrl+S**) bất cứ lúc nào; thanh soát báo **● Có chỉnh sửa chưa lưu** / **✓ Đã lưu CSDL lúc …**.
   - Chưa soát: **Lưu** = lưu nháp; soát xong bấm **Đã soát & lưu** (chốt). Đã soát hoặc mở từ trang CSDL (**Mở cùng PDF**): **Lưu** = ghi đè lần thí nghiệm đó.
   - Lưu luôn ghi đè lần đã tự lưu, không tạo lần mới. Sửa mà chưa lưu thì chỉ giữ trên máy — đừng mở file khác trước khi lưu.
5. Máy không có test report: tích **Chưa có số liệu xuất xưởng**.
   - Bỏ file vừa nạp nhầm: chưa lưu → **Xóa** (chỉ bỏ khỏi danh sách); đã tự lưu nháp → **Xóa nháp** (xóa lần thí nghiệm nháp và file đính kèm khỏi CSDL, hỏi xác nhận; thiết bị trong danh mục giữ nguyên); đã chốt → **Ẩn** (giữ trong CSDL).
6. **Sửa số chế tạo / thông số kỹ thuật của BBTN đã lưu**: trang CSDL → **Biên bản đã lưu** → nút **⋯** của dòng → **Mở cùng PDF** (hoặc **Mở**) → mục **0** bước ① (số chế tạo) / ② (thông số: hãng, kiểu, năm SX, điện áp, dòng…) / ③ (lý do, ngày) → **Lưu** (thanh soát) hoặc trang CSDL → **Lưu & chốt**. Ghi đè đúng lần thí nghiệm đó; thông số mới cập nhật vào thiết bị trong danh mục.
   - Đổi số chế tạo: lần thí nghiệm chuyển sang thiết bị số mới (đã có thì gắn vào, chưa có thì tạo). Thiết bị số cũ vẫn còn trong danh mục — tạo nhầm do đọc sai thì xóa ở **Trạm – Ngăn – Thiết bị**.
   - Chỉ sửa thông tin thiết bị (không sửa biên bản): **Trạm – Ngăn – Thiết bị** → chọn thiết bị, hoặc **XX** → chuột phải → **Sửa thông tin thiết bị**.

### BBTN scan: OCR bằng MinerU

Làm trên máy tính Windows, một lần cho mỗi BBTN scan. PDF không gửi ra ngoài. Dùng cho mọi loại thiết bị: MBA, kháng dầu, kháng khô, máy cắt, dao cách ly, TI, TU, chống sét van.

**Cài một lần** (Python 3.11–3.14, trống khoảng 2,3 GB ở ổ D). Chạy trong PowerShell:

```powershell
python -m venv D:\MinerU\venv
D:\MinerU\venv\Scripts\python -m pip install "mineru==4.5.7"
[Environment]::SetEnvironmentVariable('MINERU_HOME', 'D:\MinerU\home', 'User')
```

Mở cửa sổ PowerShell mới, tải mô hình:

```powershell
D:\MinerU\venv\Scripts\mineru-kit models download --tier standard
```

**Mỗi lần dùng:**

1. Trong thư mục mã nguồn của app, chạy script với một PDF hoặc cả thư mục:

   ```powershell
   powershell -ExecutionPolicy Bypass -File .\tools\ocr-mineru.ps1 "D:\BBTN"
   ```

   Cạnh mỗi PDF có thêm tệp `<tên>.mineru.json`. PDF đã OCR rồi thì script bỏ qua.
2. Mở đúng loại thiết bị → trang **Nhập BBTN cũ**, chọn PDF **và** tệp `.mineru.json` cùng tên, hoặc chọn cả thư mục.
3. **Soát cạnh PDF** từng trường như bình thường. Kết quả OCR luôn ở trạng thái **Cần soát**.

Khi soát, để ý các dòng nhắc ở cột Trạng thái:

| Dòng nhắc | Việc cần làm |
|---|---|
| "lệch bất thường" | Chỉ MBA: một pha khác hai pha còn lại quá 0,5 % (tỷ số) hoặc 2 % (R một chiều). App giữ nguyên số trên biên bản; đối chiếu PDF. |
| "chưa nhập" | App không biết số thuộc hàng nào, số được liệt kê để nhập tay. |
| "Không đọc được số chế tạo" / "… ngày thí nghiệm" | MinerU có khi bỏ sót cả bảng thông tin chung ở trang 1. Nhập tay theo PDF trước khi lưu. |
| "không đọc được nhãn pha" | DCL: OCR sót dòng "- Pha B"; app đọc là pha kế tiếp. Đối chiếu PDF. |
| "Đây là BBTN …, app đang mở …" | Đang mở nhầm loại thiết bị. Về **Trang chủ**, chọn đúng loại rồi nhập lại. |
| "Không dùng … mã băm không khớp" | Tệp `.mineru.json` thuộc PDF khác, hoặc PDF đã đổi. Chạy lại script. |

- Không đổi tên riêng PDF hay tệp `.mineru.json`: hai tệp phải cùng tên, cùng thư mục.
- Tệp `.mineru.json` chứa số liệu thật, không đưa lên Git.
- PDF có lớp chữ tốt vẫn đọc trực tiếp, không cần MinerU.

## `0` Mô hình 3D MBA

[Mở trang →](#app:model3d)

![Mô hình 3D: bộ phận tô màu theo kết quả, danh sách hạng mục theo bộ phận](img/16-mo-hinh-3d.webp)

| Chế độ | Thao tác |
|---|---|
| **Mô hình 3D** | Kéo để xoay, cuộn để thu phóng |
| **Ảnh** | Ảnh MBA thật, rê chuột để sáng vùng bộ phận; không cần tải thư viện 3D |

![Chế độ Ảnh: vùng bấm theo bộ phận, nhãn pha trên từng sứ (A, B, C từ phải sang trái, A gần sứ trung tính)](img/25-anh-mba.webp)

Hai chế độ cùng màu trạng thái và cùng liên kết: **bấm bộ phận** → hạng mục; **bấm sứ** (A, B, C, Am…) → mục 5, con trỏ ở ô tgδ C1 của pha đó.

## Các hạng mục thí nghiệm

Mỗi hạng mục có 4 bước như trên; dưới đây chỉ ghi điều riêng. Ngưỡng chi tiết: bước **Đánh giá** hoặc [Bộ tiêu chí](#tc-bo-tieu-chi-danh-gia).

![Bước Hướng dẫn đo mục 6: mục đích, điều kiện, bảng sơ đồ đo, khung hình sơ đồ đấu dây](img/06-huong-dan-do.webp)

![Bước Đánh giá: bảng so sánh, căn cứ QĐ 1901 và tiêu chuẩn dẫn chiếu](img/05-danh-gia.webp)

### Nạp file máy đo

| Máy đo / file | Nút | Hạng mục |
|---|---|---|
| Doble M4000 (.txt) | **Nhập file Doble M4000…** | 2 Không tải · 5 Sứ · 6 tgδ cuộn dây |
| Haefely 2293 (CSV / BIN) | **Nhập file Haefely 2293…** | 7 R một chiều · 8 Tỷ số · 9 OLTC (chụp sóng) |
| Excel cách điện của đơn vị | **Nhập file Excel điện trở cách điện…** | 3 (mẫu 3P) |
| DIRANA (.xlsx / .csv) | **Nạp file…** / **Nạp cả thư mục…** | 10 Độ ẩm (DFR cuộn dây) · PL (DFR sứ) |
| CPC 100 (XML), Megger MRCT (.pdbxml, PDF) | **Tải XML CPC 100…** / **Nhập Megger MRCT…** | 11 TI chân sứ · biên bản TI: mục 4, 6, 7 |
| Excel / Word ngắn mạch | **Nạp số liệu Excel…** / **Nạp phụ lục ngắn mạch…** | 12 Ngắn mạch |

Mỗi lần nạp có hộp thoại xem trước, chọn / bỏ từng phép đo. Hoàn tác được.

## `1` Mục 1: Kiểm tra bên ngoài

[Mở →](#app:visual) Ghi tình trạng, chọn **Đạt / Không đạt** (Điều 9 Bảng 1).

## `2` Mục 2: Dòng điện và tổn hao không tải

[Mở →](#app:noload)

- Nhập U rms, I0, Pm → app tính **P0 = Pm(1+d)**, I0 %. Để trống U′ mean thì d = 0.
- Tự so với test report **cùng mức điện áp** (lệch ≤ 5 %); khác mức → cột *XX cùng mức* nhập tay.
- Ngưỡng ΔP0: ±10 % (máy mới) / ±15 % (vận hành) giá trị khởi đầu — Điều 34.
- Đo **trước** R một chiều và cách điện.

## `3` Mục 3: Điện trở cách điện

[Mở →](#app:ir)

- Nhập **nhiệt độ đo**, R15, R60, R600 → app quy R60 về 20 °C, tính Kht, PI.
- Khung **Số liệu xuất xưởng dùng để so sánh**: số mờ lấy từ test report, gõ để sửa; **Lưu số liệu XX vào CSDL…** cho lần sau.
- R60@20 giảm > 30 % so với khởi đầu → *Cần xem xét* (Điều 29).
- Rê chuột vào ô: xem số liệu xuất xưởng cùng sơ đồ đo.

## `4` Mục 4: Kiểm tra tổ đấu dây

[Mở →](#app:vector) Nhập tổ đấu dây đo được; app đối chiếu nameplate (Điều 32).

## `5` Mục 5: Sứ đầu vào

[Mở →](#app:bushing)

- Chọn loại cách điện, **Đã lắp / Chưa lắp**, nhiệt độ; nhập C1, tgδ1, C2, tgδ2.
- S/N, kiểu loại sứ tự điền từ test report (ô tô nền — đối chiếu nameplate).
- **Cách quy đổi về 20 °C**: bảng QĐ 1901, bảng hãng hoặc nhập K — xem [Hệ số quy đổi sứ](#k-he-so-quy-doi-su).
- Đề mục cột sửa được (vd **3.1 / 3.2**); BBTN dùng cùng nhãn.

## `6` Mục 6: Tgδ và điện dung cuộn dây

[Mở →](#app:wtgd)

| tgδ quy về 20 °C | Đánh giá |
|---|---|
| ≤ 1 % | Đạt |
| > 1 % | Tăng ≤ 30 % so với khởi đầu (không có: tham khảo Bảng 46) |
| Điện dung | Lệch ≤ ±5 % khởi đầu (Điều 9) |

> **Lưu ý:** ghi chú sau Bảng 47 QĐ 1901 in "÷ K1" là nhầm — đúng là **K2**; app dùng K2.

## `7` Mục 7: Điện trở một chiều

[Mở →](#app:dcr)

- Nhiệt độ chung từng cuộn + nhiệt độ riêng từng pha (trống thì dùng chung).
- Cột **@75 °C** tự tính; đổi nhiệt độ quy đổi ở đầu mục.
- So giữa pha và với xuất xưởng ≤ 2 %. Nấc 9b, 9c không đo (bypass).
- Mẫu theo pha: **Bổ sung số liệu pha … từ CSDL** để so giữa các pha.

## `8` Mục 8: Tỷ số biến

[Mở →](#app:ratio) Nhập theo nấc, pha; app tính ΔK so nameplate và giữa pha (≤ 0,5 %). Tỷ số định mức tính từ dải điều chỉnh trong test report; không có thì nhập ở đầu mục.

## `9` Mục 9: OLTC

[Mở →](#app:oltc) Nạp file chụp sóng Haefely 2293. Ô **Nấc chụp sóng đưa vào phụ lục**: vd `1-2, 8-9`; trống = in tất cả.

## `10` Mục 10: Độ ẩm cách điện cứng

[Mở →](#app:moisture)

| % ẩm | Mức (Điều 28) |
|---|---|
| < 2,2 | Khô |
| 2,2–3,7 | Trung bình |
| 3,7–4,8 | Ẩm |
| > 4,8 | Ẩm cao |

**Đồ thị DFR** (DIRANA): tgδ theo tần số, mỗi pha một màu như bảng nhập; bảng tại 50 Hz. Chỉ trình bày, không đánh giá.

## `11` Mục 11: Biến dòng chân sứ

[Mở →](#app:bct)

- Nhập cách điện, đặc tính từ hóa, cực tính, tỷ số, R một chiều theo phía · pha · lõi.
- Sai số tỷ số để trống: app tính theo IEC 61869-2, ε = (Kđm / Kđo − 1) × 100 % (như biến dòng điện TI), so được trực tiếp với sai số trong test report xuất xưởng. Sai số nhập tay hoặc lấy từ file máy đo được giữ nguyên.
- Đề mục cột, nhãn hàng (vd "1S1-1S2") sửa được; BBTN ghi đúng nhãn đã sửa.
- **Số liệu BCT trong BBTN**: bảng app dựng · phụ lục theo mẫu đơn vị · BBTN BCT rời · đính kèm nguyên văn.
- MRCT: chọn nhiều file .pdbxml; phía / pha / lõi lấy theo tên file. Ô cần kiểm tra được tô nền.
- **Phụ lục PDF** (như biến dòng điện TI): nhập báo cáo PDF của MRCT thì hộp thoại có ô **Đính kèm báo cáo PDF làm phụ lục** (tích sẵn); đính kèm thêm file PDF khác bằng nút **Đính kèm phụ lục PDF…** ở mục 11. Khi xuất, mỗi trang PDF thành một ảnh nối cuối biên bản, tiêu đề “PHỤ LỤC: …”. **Số liệu BCT trong BBTN** = BBTN BCT rời: phụ lục nối cuối BBTN BCT rời, không vào BBTN MBA; cách khác: nối cuối BBTN MBA.
- **Tổ 3 máy 1 pha (mẫu chung 3P), xuất BBTN riêng từng pha:** mục 11 của BBTN pha X chỉ có số liệu TI chân sứ của máy X (cao áp, trung áp, hạ áp, trung tính N của máy X vào cột N; đặc tính từ hóa bảng pha X). Phụ lục PDF có cột **Máy**: nhập báo cáo MRCT bằng PDF tự ghi máy theo pha đã gán trong hộp thoại; sửa được (vd “B” hoặc “A, C”), để trống = vào BBTN cả 3 máy. BBTN pha X kèm các file của máy X và file để trống, kể cả khi BBTN chung xuất BCT rời.

## `12` Mục 12: Thí nghiệm ngắn mạch MBA

[Mở →](#app:shortCircuit)

- Nhập U, I, P theo cặp cuộn · nấc · pha → app tính Uk, Pk.
- ΔUk so với Uk xuất xưởng ≤ 3 % (Điều 35). Ô *Uk% xuất xưởng* trống thì lấy test report.
- Phụ lục Word của đơn vị nối nguyên văn; số sửa ở bảng được ghi vào phụ lục.

## `TI` Biến dòng điện

Biên bản TI kín dầu ≥110 kV, một biên bản cho cả 3 pha (mỗi pha một S/N), đánh giá theo QĐ 1901 Điều 10 (Bảng 9–13). Trên trang chính bấm ô **Biến dòng điện**. Thanh bên, đối chiếu, tổng hợp, xu hướng, lưu CSDL và xuất BBTN dùng như máy biến áp; dưới đây chỉ ghi điều riêng của TI.

- **Chưa có với TI:** số liệu xuất xưởng (`XX`), hướng dẫn đo theo hạng mục, mô hình 3D. Giá trị tham chiếu lấy từ BBTN cũ (`NB`) và các lần thí nghiệm trước.
- **Nhập BBTN TI cũ** (.docx hoặc PDF có lớp chữ) ở `NB`: app đọc nhãn máy, số cuộn, đầu phân dòng và số liệu từng hạng mục thành lần thí nghiệm lịch sử.

### TI · Khởi tạo (mục 0)

Bước ④ **Mẫu & cấu hình**:

| Ô | Ghi chú |
|---|---|
| **Mẫu BBTN** | Nạp mẫu trống của đơn vị (.docx, trang 1 và các đề mục). Bảng số liệu app dựng theo số cuộn khi xuất |
| **Số cuộn thứ cấp** | 1–8. Nhập file máy đo có nhiều cuộn hơn thì app tự mở thêm |
| **Đầu phân dòng** | Số x của S1-Sx từng cuộn: `2,3,4` hoặc `2-6`; trống = S1-S2 … S1-S6. Quyết định các hàng của bảng tỷ số và R một chiều |
| **Cấp chính xác** | Dùng đánh giá sai số tỷ số (0,1 … 5; 5P → ±1 %, 10P → ±3 %). PX / TPY hoặc trống: chỉ ghi nhận |
| **Giới hạn NSX** | R cách điện sơ cấp / thứ cấp tối thiểu. Trống: sơ cấp theo Bảng 10, thứ cấp theo [Bộ tiêu chí](#tc-bo-tieu-chi-danh-gia) phần *Tiêu chuẩn theo hãng*, không có thì ≥200 MΩ |

Bước ② **Thông số kỹ thuật**: điện áp định mức (để tra Bảng 10, Bảng 13), tỷ số, cấp chính xác, công suất. Có trong CSDL hoặc BBTN TI gần nhất thì app tự điền và lấy lại cấu hình cuộn.

### TI · Mục 1: Kiểm tra bên ngoài

Ghi kết quả, chọn Đạt / Không đạt.

### TI · Mục 2: Điện trở cách điện

- Hàng sơ cấp – (các thứ cấp + vỏ) và từng cuộn thứ cấp; cột A, B, C. Ghi nhiệt độ và điện áp đo.
- Sơ cấp theo Bảng 10 (điện áp định mức, nhiệt độ). Thứ cấp theo NSX / tiêu chuẩn theo hãng, mặc định ≥200 MΩ.
- Thứ cấp không đạt: chọn **Kiểm tra lại** (đã vệ sinh, sấy, chờ đo lại) để ghi nhận thay vì kết luận không đạt ngay.

### TI · Mục 3: Tgδ và điện dung

Sơ đồ 1 (GST) và sơ đồ 2 (UST, đầu đo): U, tgδ, C từng pha. Bảng 11: TI mới ≤0,5 %, vận hành ≤1 %; ≥0,7 % → đo hằng năm. Điện dung so với lần trước.

### TI · Mục 4: Đặc tính từ hóa

- Mỗi pha một bảng, mỗi cuộn 4 điểm U (V) / I (mA): mốc 25 %, 50 %, 75 % và điểm khuỷu. Ghi nhận, so với lần trước và xu hướng.
- **Nhập XML CPC 100…**: mỗi file một pha (pha lấy theo tên file, vd "PHA A.xml"; đổi được). App lấy mốc 25/50/75 % và điểm khuỷu của từng cuộn; card không có khuỷu thì ô khuỷu để trống.
- **Nhập Megger MRCT (.pdbxml, PDF)…**: xem [mục 6](#ti-muc-6-ty-so-bien).

### TI · Mục 5: Kiểm tra ký hiệu đầu cực tính

Ghi ký hiệu cực tính, chọn Đạt / Không đạt. Nhập MRCT điền sẵn khi ô còn trống (Correct tất cả cặp đầu ra → Đạt).

### TI · Mục 6: Tỷ số biến

- Hàng theo cuộn và đầu phân dòng (vd *2 · S1-S3*); cột **Tỷ số định mức** (vd `1200/1`) để app tính sai số theo IEC 61869-2: ε = (Kđm / Kđo − 1) × 100 % (dương khi dòng thứ cấp lớn hơn định mức); sai số so với giới hạn cấp chính xác của cuộn. Sai số nhập tay hoặc lấy từ file máy đo được giữ nguyên.
- **CPC 100**: card tỷ số không ghi đầu cuộn đã đo → chọn hàng ở cột **Điền vào hàng**; app gợi ý hàng có tỷ số định mức trùng.
- **Megger MRCT**: chọn một hay nhiều file (.pdbxml hoặc báo cáo PDF "CT TEST REPORT"). Hộp thoại:
  - mỗi CT gán **pha** (theo tên file, vd "…A-Core2TSB": pha A, lõi 2, tỷ số; không có thì theo ô PHASE / "EQUIPMENT LOCATION Pha C" trên báo cáo PDF, rồi theo tên CT);
  - báo cáo PDF của TI trung thế ghi đầu ra "S1-S2" (không có số lõi): số lõi lấy theo dòng "CT: CT1  Core1 / Core2";
  - mỗi lõi gán **cuộn** (mặc định theo mã lõi; lõi mã lớn như 14 xếp sau các lõi thường);
  - mỗi đầu ra gán **hàng S1-Sk** (cặp không bắt đầu từ S1 mặc định không điền), chọn đầu lấy đặc tính từ hóa.
- MRCT điền tỷ số và sai số, tỷ số định mức (khi ô trống), R một chiều, từ hóa và cực tính. Hai lõi vào cùng một ô: app báo, chỉ điền lõi đầu. Hàng chưa khai đầu phân dòng: app báo để thêm ở mục 0.
- **Phụ lục PDF cuối BBTN**: nhập báo cáo PDF của MRCT thì hộp thoại có ô **Đính kèm báo cáo PDF làm phụ lục cuối BBTN** (tích sẵn). Đính kèm thêm file PDF khác bằng nút **Đính kèm phụ lục PDF…** ở mục 4, 6, 7. Danh sách cho bỏ tích, sửa tiêu đề, xóa. Khi xuất BBTN mỗi trang PDF thành một ảnh sau phần số liệu, tiêu đề “PHỤ LỤC: …”. File đi kèm .json và lưu lên CSDL cùng biên bản.

### TI · Mục 7: Điện trở một chiều cuộn thứ cấp

Hàng như bảng tỷ số; ghi nhiệt độ đo. Bảng **Quy về 75 °C** ngay dưới bảng số đo tự tính khi có nhiệt độ (R × (235 + 75)/(235 + t), chỉ xem, không in BBTN). Lệch so với số liệu tham chiếu ≤5 % (thiếu xuất xưởng thì so BBTN sau lắp đặt). Nhập MRCT điền R của các cặp S1-Sk.

### TI · Mục 8: Thử điện áp xoay chiều tăng cao cuộn thứ cấp

Điện áp, thời gian, kết quả từng pha. Thứ cấp 3 kV / 1 phút; TI đã vận hành 80 % (Bảng 13).

### TI · Gửi sang QLTN

Dùng như [MBA](#ql-gui-sang-qltn), phiếu QLTN “Thí nghiệm biến dòng điện” (cùng một mẫu cho TI 110, 220 và 500 kV). Riêng TI:

- Phiếu có bảng riêng cho từng số cuộn (≤3, 4, 5, 6, 7, 8) ở mục 2, 4, 6, 7. App điền vào bảng đúng số cuộn của biên bản (1–3 cuộn: bảng ≤3). Trên QLTN tự tích **Không thực hiện** ở các bảng không dùng.
- Từ hóa: phiếu có 3 điểm → app điền mốc 25/50/75 % và đầu đo (vd 2S1-2S4); điểm khuỷu không có ô trên phiếu.
- R một chiều ghi giá trị quy về 75 °C (như BBTN) khi có nhiệt độ đo; tỷ số, R, điện áp làm tròn 3 chữ số thập phân, nhiệt độ số nguyên (giới hạn của QLTN).
- Phiếu chỉ có hàng S1-S2 … S1-S6: đầu S7 trở lên app báo trong hộp thoại, không điền. Thời gian thử cao áp đổi từ giây sang phút. Cột “Cuộn dây” mục 8 nhập tay.

## `TU` Biến điện áp

Biên bản TU kiểu tụ (CVT), kín cách điện dầu, đánh giá theo QĐ 1901 Điều 11 (Bảng 14 mục II, Bảng 16). Một biên bản cho bộ 3 máy 1 pha A, B, C (mỗi pha một S/N), hoặc cho một máy (TU 500 kV 1 pha). Trên trang chính bấm ô **Biến điện áp**. Thanh bên, đối chiếu, tổng hợp, xu hướng, lưu CSDL và xuất BBTN dùng như máy biến áp; dưới đây chỉ ghi điều riêng của TU.

- **Nhập BBTN TU cũ (`NB`):** nhận .docx và PDF theo mẫu đơn vị (sơ đồ tgδ 1 hoặc 2, TU 1 pha hoặc bộ 3 pha). App tự đặt số cuộn nhị thứ, sơ đồ tgδ, nhãn đầu cuộn. Soát lại khi có cảnh báo: số chế tạo viết tắt, R một chiều ghi ở 75 °C (giữ nhiệt độ 75 °C), BBTN không ghi tỷ số biến.
- **Chưa có với TU:** số liệu xuất xưởng (`XX`), nhập file máy đo, hướng dẫn đo. Giá trị tham chiếu lấy từ các lần thí nghiệm trước đã lưu CSDL (lần sau lắp đặt là giá trị khởi đầu).
- **Thử điện áp xoay chiều cuộn thứ cấp** (Bảng 14 mục 10, chỉ sau lắp đặt) không có trong mẫu BBTN của đơn vị nên chưa có trong biểu mẫu.

### TU · Khởi tạo (mục 0)

Bước ④ **Mẫu & cấu hình**:

| Ô | Ghi chú |
|---|---|
| **Kiểu TU** | **Kiểu tụ (CVT)** — mục 6 đo tgδ, điện dung (Bảng 14 mục II). **Kiểu cảm ứng (cuộn dây)** — R một chiều có thêm cuộn sơ cấp (Ω), mục 6 là thử cách điện vòng dây bằng điện áp cảm ứng, R cách điện sơ cấp theo Bảng 15 (Bảng 14 mục I); trang 1 không có ô điện dung. Mỗi kiểu một mẫu BBTN; nhập BBTN cũ thì app tự nhận kiểu theo tiêu đề |
| **Mẫu BBTN** | Nạp mẫu trống của đơn vị (.docx, trang 1 và 6 đề mục; kiểu tụ: “…KIỂU TỤ”, kiểu cảm ứng: “…KIỂU CẢM ỨNG”). Bảng số liệu app dựng theo số cuộn và sơ đồ đo khi xuất. Dùng nhầm mẫu của kiểu kia thì app báo khi xuất |
| **Số máy trong biên bản** | Bộ 3 máy 1 pha A, B, C; hoặc một máy (chỉ cột pha A; BBTN xuất để trống cột B, C) |
| **Số cuộn thứ cấp** | 1–4 |
| **Ký hiệu đầu cuộn** | Ghi ở bảng R một chiều. Trống = như mẫu: 2 cuộn `an`, `dadn`; 3–4 cuộn `1a1n`, `2a2n`…, cuộn cuối `dadn` |
| **Cấp chính xác** | Từng cuộn; trống = tách từ ô Cấp chính xác của thông tin chung (vd `0,2-0,5-3P`) |
| **Sơ đồ đo tgδ** | Sơ đồ 1: đo cả TU (GND). Sơ đồ 2: đo C1, C2 và Ctổng từng pha (GST). Sơ đồ 3, 4, 5: TU nhiều tầng tụ, C1 chia 2, 3, 4 phần (C11 là tầng dưới cùng). Nhập file Doble M4000 thì app tự chọn sơ đồ |
| **Loại điện môi** | N.1 (giấy, mặc định) … N.4 (film), quyết định giới hạn tgδ khối tụ (Bảng 16) |
| **Ký hiệu đầu cuộn sơ cấp** | Chỉ TU kiểu cảm ứng, ghi ở hàng sơ cấp bảng R một chiều; trống = `A-N` |
| **Giới hạn NSX** | R cách điện sơ cấp / thứ cấp tối thiểu. Trống: sơ cấp >50 MΩ (kiểu tụ) hoặc theo Bảng 15 (kiểu cảm ứng); thứ cấp theo [Bộ tiêu chí](#tc-bo-tieu-chi-danh-gia) phần *Tiêu chuẩn theo hãng*, không có thì >200 MΩ |

Bước ② **Thông số kỹ thuật**: tỷ số (vd `220000:√3/110:√3/110:√3`, app tính tỷ số định mức từng cuộn), cấp chính xác, điện dung (vd `4400 (+10%;-5%)`, dùng làm định mức ở sơ đồ 1 và hàng Ctổng). Có BBTN TU gần nhất trong CSDL thì app lấy lại cấu hình cuộn và sơ đồ.

### TU · Mục 1: Kiểm tra bên ngoài

Ghi kết quả, chọn Đạt / Không đạt. Phát hiện rỉ chất điện môi của tụ: phải thay thế ngay, không cần xem kết quả thí nghiệm (Điều 11).

### TU · Mục 2: Điện trở cách điện

- Hàng sơ cấp – (thứ cấp + vỏ) và từng cuộn thứ cấp – (các cuộn khác + vỏ); cột A, B, C. Ghi nhiệt độ và điện áp đo.
- Sơ cấp TU kiểu tụ >50 MΩ (hoặc giới hạn NSX). Thứ cấp theo NSX / tiêu chuẩn theo hãng, mặc định >200 MΩ.
- Sơ cấp TU kiểu cảm ứng theo **Bảng 15**: hàng theo cấp điện áp lưới (tính từ tỷ số nameplate, vd 22 000:√3 → 22 kV → hàng 20–35 kV; cấp nằm giữa hai hàng xếp vào hàng thấp hơn), cột theo nhiệt độ đo (giữa hai cột → cột cao hơn, vd 26 °C → cột 30 °C: ≥500 MΩ).
- Thứ cấp không đạt: chọn **Kiểm tra lại** (đã vệ sinh, sấy, chờ đo lại) như TI.

### TU · Mục 3: Điện trở một chiều cuộn dây nhị thứ

Đơn vị mΩ (TU kiểu cảm ứng: Ω, có thêm hàng cuộn sơ cấp A-N), ghi nhiệt độ đo. Bảng **Quy về 75 °C** ngay dưới bảng số đo tự tính khi có nhiệt độ (chỉ xem, không in BBTN). App lưu giá trị @75 °C làm giá trị khởi đầu; các lần sau so với giá trị khởi đầu, lệch ≤5 % (dòng Xu hướng). Chênh lệch giữa các pha chỉ ghi nhận.

### TU · Mục 4: Kiểm tra ký hiệu đầu cực tính các pha

Ghi ký hiệu (vd “+A ; N- , thứ cấp: + (a, da) ; (n, dn) -”), chọn Đạt / Không đạt.

### TU · Mục 5: Tỷ số biến

- **Điện áp định mức → tỷ số định mức** (bảng đầu mục):
  - Hàng **Uđm HV (kV)**: nhập điện áp dây, vd 220 → app tính Uđm HV pha = Uđm HV / √3 (127 017 V).
  - Hàng **Uđm LVk (V)** cho từng cuộn: nhập vd 110, chọn **÷ √3** (mặc định) hoặc **÷ 3** (cuộn tam giác hở da-dn) → Uđm LVk pha.
  - Tỷ số định mức cuộn k = Uđm HV pha / Uđm LVk pha, dùng để tính sai số.
  - Ô để trống: app lấy theo ô **Tỷ số biến** của thông tin chung (nameplate); giá trị đang dùng vẫn hiện ở các cột tính.
- Hàng theo pha; mỗi cuộn một cột tỷ số đo (Usơ cấp / Uthứ cấp) và một cột sai số (%).
- **Đo ở điện áp thấp** (máy thí nghiệm chỉ tạo tối đa khoảng 10 kV, không đạt điện áp định mức): nhập ở bảng **Đo ở điện áp thấp — quy đổi về điện áp định mức**.
  - Ô **U thí nghiệm chung (kV)** ở đầu mục dùng cho mọi hàng; hàng nào đặt điện áp khác thì nhập vào cột U thí nghiệm của hàng đó.
  - Mỗi pha, mỗi cuộn nhập điện áp thứ cấp đo **lần 1**, **lần 2** (V). Nhập một lần cũng được.
  - App tính: U trung bình; tỷ số đo = U thí nghiệm × 1000 / U trung bình; U thứ cấp quy đổi về định mức = U trung bình × Uđm HV pha / U thí nghiệm (so với Uđm LVk pha, vd 110/√3 = 63,509 V).
  - Tỷ số tính được hiện mờ trong bảng tỷ số và dùng cho đánh giá, BBTN, CSDL, phiếu QLTN. Nhập tay vào ô tỷ số thì app dùng số nhập tay. Bảng đo ở điện áp thấp không in vào BBTN.
- Sai số để trống: app tính theo tỷ số định mức của cuộn (bảng điện áp định mức ở đầu mục), theo IEC 61869: ε = (Kđm / Kđo − 1) × 100 % — dương khi điện áp thứ cấp lớn hơn định mức. Sai số đọc từ máy đo thì nhập vào cột sai số.
- Sai số vượt cấp chính xác của cuộn: **Cần xem xét** (đo ở điện áp thấp, không thay cho kiểm tra đo lường — xác định sai số cơ bản).

### TU · Mục 6: Hệ số tổn hao điện môi tgδ và điện dung

- **Sơ đồ 1**: tgδ, C nhà chế tạo, C đo, sơ đồ đo từng pha. tgδ toàn bộ TU ≤1 %.
- **Sơ đồ 2**: mỗi pha 3 hàng C1, C2, Ctổng. tgδ khối tụ theo loại điện môi: TU mới N.1 ≤0,5 %, N.2/N.3 ≤0,2 %, N.4 ≤0,1 %; đã vận hành 0,8 / 0,3 / 0,15 %.
- **Sơ đồ 3, 4, 5** (TU nhiều tầng tụ): mỗi pha các hàng C11, C12 (C13, C14), C2, Ctổng. Cột **Đối tượng đo** ghi tên tầng như trên máy (vd “C11+C2”: tầng dưới đo chung khối C2). Giới hạn tgδ như sơ đồ 2. Phiếu QLTN có sơ đồ 3, 4; sơ đồ 5 (C1 chia 4 phần) phiếu không có, nhập tay trên QLTN.
- tgδ ≥0,7 %: **Cần xem xét**, đo 1 năm/lần. NSX không hướng dẫn quy đổi về 20 °C thì đánh giá theo giá trị đo.
- Điện dung trong −5 … +10 % định mức (cột C nhà chế tạo; sơ đồ 1 và Ctổng để trống thì lấy ô Điện dung của nameplate); so với giá trị khởi đầu ≤5 % (dòng Xu hướng).

**Nhập file Doble M4000 (.txt).** Bấm **Nhập file Doble M4000 (.txt)…** ở đầu mục 6, chọn file “M4000 - Clipboard”. Đề mục “PHA A / B / C” trong file cho biết pha.
- **Xếp tầng theo số trong tên:** C11 / C1-1 → hàng C11 (tầng dưới), C12 / C1-2 → C12… “C2” riêng → hàng C2; “tổng / total” → Ctổng. Tên thiếu số (vd pha B gõ “C1”) vào tầng còn trống, có nhắc soát.
- **Sơ đồ:** app chọn theo số tầng mỗi pha (1 dòng → sơ đồ 1; 3 tầng → sơ đồ 4; 4 tầng → sơ đồ 5); đổi được trong hộp thoại.
- **Số liệu điền:** tgδ = %PF đo (không lấy %PF hiệu chỉnh của máy), C đo, sơ đồ đo (GAR-R, UST-R), tên tầng; nhiệt độ đo (dầu), nhiệt độ, độ ẩm môi trường và ngày thí nghiệm chỉ điền khi ô còn trống. Ô đã có số khác: app hỏi trước khi ghi đè.
- **Biên bản một máy:** chọn pha của file cần lấy; ghi vào pha A.

### TU · Mục 6 (kiểu cảm ứng): Thử cách điện vòng dây bằng điện áp cảm ứng

Nhập điện áp thử đặt vào cuộn thứ cấp 1 (V), tần số, thời gian, dòng điện đo được (A), kết quả, chọn Đạt / Không đạt. App kiểm điều kiện thử theo Điều 11:
- **Điện áp:** U cảm ứng sơ cấp = U thử × tỷ số định mức cuộn 1, phải ≥80 % mức Bảng 18 theo Um (ô Điện áp định mức; vd Um 24 kV → 50 kV → ≥40 kV).
- **Tần số:** >50 Hz. **Thời gian:** 60 s; tần số >100 Hz → 100/f × 60 s, tối thiểu 15 s.
- Người thử chọn Đạt nhưng điều kiện chưa đủ → **Cần xem xét**, kèm lý do.

### TU · Gửi sang QLTN

Dùng như [MBA](#ql-gui-sang-qltn), phiếu QLTN “Thí nghiệm biến điện áp kiểu tụ” cho TU kiểu tụ, phiếu “biến điện áp kiểu cảm ứng” cho TU kiểu cảm ứng (app tự chọn theo **Kiểu TU**). Riêng TU:

- Phiếu có bảng riêng cho 2, 3, 4 cuộn nhị thứ ở mục 2, 3, 5 và cho từng sơ đồ tgδ ở mục 6. App điền vào bảng đúng số cuộn và sơ đồ của biên bản (TU 1 cuộn: bảng 2 cuộn). Trên QLTN tự tích **Không thực hiện** ở các bảng không dùng.
- R một chiều ghi số đo và nhiệt độ đo như BBTN (không quy về 75 °C); ô mã cuộn điền nhãn đầu cuộn (1a1n, dadn…). Sai số tỷ số: số nhập tay, không có thì app tính.
- Mục 4 (ký hiệu cực tính) phiếu kiểu tụ giữ ký hiệu có sẵn trên phiếu. Sơ đồ tgδ 5 (C1 chia 4 phần) phiếu không có, nhập tay.
- **Phiếu kiểu cảm ứng** (đã đối chiếu đủ 108 ô với phiếu thật ngày 09/12/2026): bảng riêng cho TU 2 và 3 cuộn thứ cấp (TU 1 cuộn dùng bảng 2 cuộn; TU 4 cuộn phiếu không có bảng, app liệt kê để nhập tay). R một chiều điền cả cuộn sơ cấp (Ω) kèm ký hiệu đầu cuộn. Mục 4 app tách dòng kết quả cực tính thành ô sơ cấp và ô thứ cấp (dạng “…sơ cấp: +A ; N- , thứ cấp: + (a, da) ; (n, dn) -”). Mục 6: điện áp đưa vào, dòng điện đo, kết quả điền vào các pha có số liệu; ô tên cuộn đặt điện áp lấy ô **Cuộn đặt điện áp thử** của mục 6 (trống = ký hiệu cuộn thứ cấp 1).
- Bộ TU 3 pha chỉ thí nghiệm một pha (vd thay TU pha B sau lắp đặt): giữ cấu hình 3 pha, chỉ nhập cột pha đó; app chỉ điền các ô có số liệu, mục 6 chỉ điền pha có số liệu. Cấu hình **TU 1 pha** (TU 500 kV) ghi vào cột pha A.
- Ô đánh giá QLTN chỉ có Đạt / Không đạt: hạng mục app đánh giá “Cần xem xét” để trống, chọn tay hoặc chọn ở Tổng hợp.

## `KH` Kháng điện dầu

Biên bản kháng dầu 500 kV, đánh giá theo QĐ 1901 Điều 9 (Bảng 3) và Chương VII. Hai cấu hình: **kháng 3 pha** (một máy, cột A, B, C, N) và **3 pha rời** (tổ 3 máy 1 pha, mỗi máy một BBTN với cột pha của máy và N). Trên trang chính bấm ô **Kháng điện dầu**. Thanh bên, đối chiếu, tổng hợp, xu hướng, lưu CSDL và xuất BBTN dùng như máy biến áp; dưới đây chỉ ghi điều riêng của kháng.

- **Nhập BBTN kháng cũ (`NB`):** nhận **PDF** theo mẫu đơn vị (bản .docx: lưu sang PDF rồi chọn lại). App tự nhận kháng 3 pha chung hay máy của tổ 3 pha rời (theo pha có số liệu R một chiều, trở kháng, sứ, BCT), số cuộn BCT, có điểm nối đất lõi / gông. Bảng quy đổi 20 °C, Kht, PI, ∆R không đọc (app tự tính). Soát lại khi có cảnh báo:
  - cuộn cuối của BCT ghi đầu phân dòng khác S1-S2 (biểu mẫu chỉ có một hàng): số liệu đưa vào hàng đó;
  - bảng từ hóa BCT có số liệu: chưa đọc, nhập tay;
  - BBTN không ghi trở kháng định mức: nhập ở Thông số kỹ thuật.
- **Chưa có với kháng:** số liệu xuất xưởng (`XX`), nhập file máy đo. Giá trị tham chiếu lấy từ các lần thí nghiệm trước đã lưu CSDL.

### KH · Khởi tạo (mục 0)

Bước ④ **Mẫu & cấu hình**:

| Ô | Ghi chú |
|---|---|
| **Mẫu BBTN** | Nạp mẫu trống của đơn vị (.docx, trang 1 và các đề mục). Bảng số liệu app dựng khi xuất |
| **Máy trong biên bản** | Kháng 3 pha chung (cột A, B, C, N); hoặc máy 1 pha A / B / C của tổ 3 pha rời |
| **Điểm nối đất lõi từ / gông từ** | Mặc định không đưa ra ngoài vỏ. Chọn có thì hiện bảng cách điện lõi–vỏ, gông–vỏ, lõi–gông |
| **Số cuộn nhị thứ BCT** | 4–7 cuộn nhị thứ mỗi pha; trung tính tối đa 3 cuộn |

Bước ② **Thông số kỹ thuật**: công suất (MVAr), điện áp, dòng điện, tổ đấu dây, **trở kháng định mức (Ω)** (dùng để đánh giá mục 6). Nameplate chỉ ghi điện cảm: nhập **điện cảm định mức L (H)**, app lấy Zđm = 2π·50·L.

### KH · Các hạng mục

| Mục | Nhập | Đánh giá |
|---|---|---|
| 1. Kiểm tra bên ngoài | Kết quả, Đạt / Không đạt | |
| 2. Điện trở cách điện | (A,B,C,N)–vỏ: R15, R60, R600, điện áp đo; lõi / gông (nếu có) | Quy về 20 °C (hệ số K); R60@20 theo Bảng 5; giảm ≤30 % so với lần trước; Kht ≥1,3; PI. Lõi / gông >500 MΩ (mới), >100 MΩ (vận hành) |
| 3. tgδ sứ đầu vào | Sứ A, B, C, N: kiểu, hãng, S/N; C1 (tgδ, C1, Rcđ — UST 10 kV); tap–vỏ (tgδ, C2, Rcđ — GAR 0,5 kV); C1, tgδ nhãn sứ | Quy về 20 °C theo loại sứ (Bảng 52); C1 lệch ≤5 % nhãn sứ |
| 4. tgδ cuộn dây | (A,B,C,N)–vỏ: tgδ, C | Quy về 20 °C (K2); tgδ ≤1 %; C lệch ≤5 % lần đầu |
| 5. R một chiều | AN, BN, CN (mΩ); vật liệu cuộn dây đồng / nhôm | ΔR giữa các pha ≤2 %; so XX quy về 75 °C ≤2 %. Bảng tự tính hiện R quy về 75 °C (đồng: R × (235 + 75)/(235 + t); nhôm: hằng số 245) |
| 6. Trở kháng | AN, BN, CN: Z (Ω); hoặc điện cảm L (H) khi máy đo cho L; tanφ (%) | ±5 % định mức; ±2 % trung bình 3 pha. Tự tính: XL = 2π·50·L (có Z đo: XL = Z/√(1 + tan²φ)), Z = XL·√(1 + tan²φ), R = XL·tanφ. Z tính từ L in vào BBTN và điền phiếu QLTN |
| 7. Độ ẩm cách điện cứng | % | Như MBA |
| 8. BCT chân sứ | Kiểm tra bên ngoài, cách điện, từ hóa (3 mốc), cực tính, tỷ số và sai số, R một chiều (bảng quy về 75 °C tự tính theo nhiệt độ đo R một chiều, không in); cột theo kiểu máy | Như [TI](#ti-bien-dong-dien): sai số theo IEC 61869, giới hạn theo cấp chính xác của cuộn |

Máy 3 pha rời: ở bảng R một chiều và trở kháng có thể nhập số đo của 2 máy còn lại trong tổ để so sánh giữa 3 máy (±2 %); số liệu đó không lưu vào máy này.

### KH · Gửi sang QLTN

Dùng như [MBA](#ql-gui-sang-qltn), phiếu QLTN “Thí nghiệm kháng dầu”. Riêng kháng:

- Phiếu có bảng BCT riêng cho 4, 5, 6, 7 cuộn: app điền bảng đúng số cuộn. Trên QLTN tự tích **Không thực hiện** ở các bảng không dùng. Máy 3 pha rời: chỉ điền cột pha của máy và N.
- Từ hóa: phiếu có 3 mốc, không có điểm khuỷu. Ô “mặc định” của bảng từ hóa giữ nguyên.
- **BCT 7 cuộn:** trên phiếu, ô sai số pha B cuộn 1 S1-S4 trùng tên với ô pha A. App không điền hai ô này, báo trong hộp thoại (“Không có ô trên phiếu”) kèm giá trị để nhập tay.
- Ô đánh giá QLTN chỉ có Đạt / Không đạt: hạng mục app đánh giá “Cần xem xét” để trống, chọn tay hoặc chọn ở Tổng hợp.

## `MC` Máy cắt

Biên bản máy cắt SF6 ≥110 kV, đánh giá theo QĐ 1901 Điều 12 (Bảng 19 mục II, Bảng 20). Một BBTN cho một máy cắt 3 pha: số chế tạo chung, hoặc ghi riêng pha B, C khi mỗi pha có số chế tạo (MC 500 kV). Trên trang chính bấm ô **Máy cắt**. Thanh bên, tổng hợp, lưu CSDL và xuất BBTN dùng như các loại khác; dưới đây chỉ ghi điều riêng của máy cắt.

- QĐ 1901 quy định kết quả máy cắt **đánh giá theo NSX**. Ngưỡng QĐ 1901 (bảng dưới) chỉ dùng khi NSX không quy định. Thời gian đóng/cắt, R tiếp xúc tối đa, R cuộn đóng/cắt, thời gian tích năng, áp lực SF6: app lấy giới hạn **nhập cho thiết bị** → **Tiêu chuẩn theo hãng** (trang Bộ tiêu chí) → không có thì chỉ ghi nhận số đo, không tự đặt ngưỡng.
- **Chưa có với máy cắt:** nhập BBTN MC cũ dạng .docx, số liệu xuất xưởng.

### MC · Khởi tạo (mục 0)

Bước ④ **Mẫu & cấu hình**:

| Ô | Ghi chú |
|---|---|
| **Mẫu BBTN** | Nạp mẫu trống của đơn vị (.docx, trang 1 và các đề mục). Bảng số liệu app dựng khi xuất |
| **Số chỗ cắt mỗi pha** | 1–4. MC 110–220 kV thường 1; MC 500 kV 2 hoặc 4. Bảng thời gian có một hàng cho mỗi chỗ cắt (A1, A2…); BBTN ghi “A1:… A2:…” trong ô pha |
| **Bộ truyền động** | 3 pha 1 bộ (bảng cuộn, động cơ một cột chung); 3 bộ (theo pha); 3 bộ hai trụ mỗi pha (cuộn đóng/cắt trụ 1, trụ 2) |
| **Kiểu truyền động** | Lò xo (mặc định), thủy lực, khí nén. Thủy lực / khí nén thêm hạng mục 10 |
| **PIR, tụ phân áp** | Máy cắt luôn có 2 cuộn cắt (bảng có cột cắt cuộn 1, cuộn 2; không có ô chọn số cuộn); có điện trở đóng trước thì thêm cột thời gian PIR và hàng độ không đồng thời PIR; có tụ phân áp thì thêm hạng mục 8 (mỗi chỗ cắt một tụ) |
| **Tiếp điểm phụ** | Loại 2–10 A (≤50 Ω) hoặc 200 mA (≤1 Ω); số dòng của bảng |
| **Giới hạn NSX** | Thời gian cắt / đóng tối thiểu, tối đa; R tiếp xúc tối đa mỗi chỗ cắt; R cuộn tối thiểu, tối đa; thời gian tích năng tối đa; áp lực SF6 cảnh báo |

### MC · Các hạng mục

| Mục | Nhập | Đánh giá |
|---|---|---|
| 1. Kiểm tra sơ bộ | Kết quả bên ngoài; thao tác bằng tay 3 lần, đóng / cắt bằng điện ở % UĐK (Đạt / Không đạt); nguồn điều khiển DC / AC | Thao tác ở mức cao hơn 85 % (đóng), 70 % (cắt, nguồn DC) hoặc 85 % (cắt, nguồn AC): cần xem xét |
| 2. Điện trở cách điện | Sơ cấp – đất, giữa tiếp điểm khi cắt (từng chỗ cắt), mạch điều khiển, cuộn đóng / cắt, động cơ; điện áp đo (mặc định 5000 / 500 V) | Sơ cấp – đất ≥1000 MΩ; mạch điều khiển, cuộn, động cơ ≥2 MΩ; giữa tiếp điểm: ghi nhận |
| 3. R cuộn đóng, cuộn cắt | Ω theo pha / trụ | Theo giới hạn NSX; chênh lệch giữa các pha: ghi nhận |
| 4. Động cơ tích năng | R một chiều, dòng, thời gian tích năng | Thời gian tích năng theo giới hạn NSX |
| 5. Thời gian, R tiếp xúc | Mỗi chỗ cắt: R tiếp xúc (µΩ), t cắt cuộn 1, 2, t đóng, t PIR, CO, O–0,3 s–CO. Độ không đồng thời trong pha / giữa các pha cho cắt cuộn 1, cuộn 2, đóng và PIR: **ô trống app tự tính** (max − min các chỗ cắt; giữa các pha khi đủ cả 3 pha), dòng đánh giá ghi tiếp điểm chậm nhất − nhanh nhất; nhập tay thì dùng số nhập. Cột PIR ghi **thời điểm tiếp điểm PIR chạm** tính từ lệnh đóng (như TM1800) | Bảng 20: đóng ≤5 ms giữa các pha, ≤3,3 ms trong pha; cắt ≤3,3 / ≤2,5 ms; PIR ≤10 / ≤6,7 ms. R tiếp xúc cùng chỗ cắt lệch giữa các pha (Rmax − Rmin)/Rmin ≤50 %. Thời gian, R tiếp xúc tối đa theo NSX |
| 6. Tiếp điểm phụ | Hàng kẹp, a / b, Ω (một ô có thể ghi nhiều giá trị, vd 0,3/0,3/0,5) | Giá trị lớn nhất ≤50 Ω hoặc ≤1 Ω theo loại |
| 7. Khí SF6 | Áp lực, độ ẩm (ppmv), điểm sương, độ tinh khiết, SO2 + SOF2, HF, tiếp điểm áp lực cấp 1, 2 | Độ ẩm <200 ppmv; điểm sương ≤ −5 °C; tinh khiết >98,5 % (mới) / >97 % (vận hành); SO2 <2 / <12 ppmv; áp lực > mức cảnh báo NSX |
| 8. Tụ phân áp | C từng tụ (pF); điện dung định mức, sai lệch cho phép của NSX | Lệch so với định mức trong sai lệch NSX |
| 9. Cao áp xoay chiều | Điện áp thử, thời gian, kết quả | Chỉ MC ≤35 kV khi thay buồng dập hồ quang (Bảng 21); MC ≥110 kV không có trong chu kỳ |
| 10. Áp lực truyền động | ∆P/t mỗi chu trình, thời gian nạp 0 → Pđm (thủy lực / khí nén) | Theo NSX, ghi nhận |

Chu kỳ (Bảng 19 mục II): sau lắp đặt và 1 năm sau lắp đặt làm đủ; định kỳ 3 năm: mục 1–5, 7 (đồng hồ áp lực), 8, 10; định kỳ 6 năm: mục 1, 6, 7 (độ ẩm, tinh khiết, SO2).

### MC · Nhập BBTN cũ

Trang **Nhập BBTN cũ** (`NB`) của máy cắt nhận **PDF**: mẫu BBTN máy cắt cũ của đơn vị hoặc BBTN do app xuất. Bản .docx thì lưu sang PDF rồi chọn lại. PDF scan được OCR như các loại khác.

- **Cấu hình tự nhận:**
  - số chỗ cắt: theo nhãn “A1:… A4:…” trong bảng thời gian và cách điện giữa tiếp điểm; đề mục “Máy cắt có n tiếp điểm/1 pha” dùng khi không có nhãn;
  - bộ truyền động: hai trụ khi bảng cuộn đóng/cắt có “A2”; 1 bộ khi có cột “Bộ truyền động chung”; còn lại theo đề mục con nằm ngay trên bảng;
  - PIR, tụ phân áp: theo hàng có số liệu. Máy cắt luôn 2 cuộn cắt; BBTN chỉ ghi một cột thời gian cắt thì số liệu vào cuộn 1, cuộn 2 để trống;
  - kiểu truyền động: theo dòng “Kiểu truyền động” trên trang 1 (thủy lực, khí nén), hoặc bảng đặc tính áp lực có số liệu.
- **Đọc được:** trang 1 (số chế tạo riêng từng pha dạng “X (A), Y (B), Z (C)”, số biên bản), kiểm tra bên ngoài và bảng thao tác (mức % UĐK), cách điện kèm điện áp đo, R cuộn, động cơ, thời gian và R tiếp xúc, độ không đồng thời trong pha / giữa các pha, tiếp điểm phụ (tối đa 40 dòng, giữ nguyên cách ghi như “0,3/0,3/0,5”), SF6, tụ phân áp, đặc tính áp lực. Mục 9 chỉ chép chữ.
- **Soát lại khi có cảnh báo:** cách điện mạch điều khiển ghi một ô chung cho 3 pha (app đưa vào pha A); số chỗ cắt theo đề mục khác số liệu; ô không khớp cấu hình (đã bỏ).

### MC · Nhập file TM1800

Mục 5 (thời gian vận hành) có nút **Nhập file TM1800 (.arc)…**: chọn file lưu trữ .arc xuất từ máy TM1800. Một file chứa nhiều lần thử, thường mỗi lần một máy cắt.

- **Chọn lần thử:** app chọn sẵn lần thử có số chế tạo trùng số chế tạo trên trang 1 (file TM1800 có ghi). Không có thì chọn lần thử có mã (vd “MC 171”) hoặc tên ngăn nằm trong vị trí lắp đặt / tên trạm. Không khớp thì chọn lần thử cuối có số liệu.
- **Tiếp điểm điện trở đóng trước (…R):** chỉ lấy thời gian khi đóng (cột PIR); thời gian cắt và chu trình của tiếp điểm điện trở bỏ qua.
- **Chọn lần ghi:** mỗi thao tác có thể đo nhiều lần (P01, P02…). App lấy sẵn lần ghi cuối có số; lần ghi hỏng (“-- -- --”) không chọn được. Bỏ tích thao tác nào thì thao tác đó không điền.
- **Ô được điền:**
  - đóng (C): thời gian đóng; tiếp điểm điện trở đóng trước điền vào cột PIR;
  - cắt (O): cột cắt cuộn 1 / cuộn 2. TM1800 thường ghi cả hai cuộn cắt qua cùng một kênh nên file không phân biệt được cuộn. App lấy sẵn lần ghi cắt đầu cho cuộn 1, lần ghi cắt cuối cho cuộn 2 — chọn lại theo thứ tự đã đo. Chỉ có một lần ghi cắt hợp lệ thì cuộn 2 để trống;
  - C–O: thời gian tiếp xúc CO;
  - O–0,3 s–CO: thời gian ngừng tiếp xúc. Khi không có lần ghi C–O, app lấy cả thời gian tiếp xúc CO;
  - O–C: thời gian ngừng tiếp xúc, chỉ dùng khi không có O–C–O hợp lệ;
  - ngày thí nghiệm, nếu trang 1 còn trống.
- **Cấu hình:** file có nhiều chỗ cắt hơn hoặc có điện trở đóng trước mà cấu hình chưa có → app tự mở thêm.
- **Lần thử 1 pha:** TM1800 chỉ ghi kênh A. Chọn pha đích ở ô **Kênh A của TM1800 ghi vào**.
- **Không điền:**
  - R tiếp xúc: TM1800 không đo, nhập tay.
  - R cuộn đóng/cắt: TM1800 tính từ U/I. Chỉ ghi khi tích ô tương ứng, vì khác phép đo bằng cầu một chiều.
- Độ không đồng thời app tự tính từ bảng thời gian như khi nhập tay.

### MC · Gửi sang QLTN

Dùng như [MBA](#ql-gui-sang-qltn), phiếu QLTN “Thí nghiệm máy cắt SF6”. Riêng máy cắt:

- Phiếu có bảng riêng theo cấu hình: cách điện (1 chỗ cắt 1 bộ / 3 bộ truyền động; 2, 3, 4 chỗ cắt), R cuộn (1 bộ, 3 bộ, 3 bộ hai trụ), động cơ và SF6 (1 bộ, 3 bộ), thời gian (1–4 chỗ cắt). App điền bảng đúng cấu hình của biên bản. Trên QLTN tự tích **Không thực hiện** ở các bảng không dùng.
- 1 bộ truyền động: mạch điều khiển, cuộn, động cơ, SF6 có một ô chung, app lấy pha đầu tiên có số.
- Độ không đồng thời trống thì app điền giá trị tự tính.
- **Không có ô trên phiếu** (hộp thoại liệt kê kèm giá trị để nhập tay): thời gian và độ không đồng thời điện trở đóng trước của MC 1 chỗ cắt; cách điện cuộn trụ 2 (trừ MC 4 chỗ cắt); tiếp điểm phụ quá 12 dòng; ∆P/t ghi dạng “20/15”.
- Mục 9: app điền hàng sơ cấp – đất và hàng “giữa 2 tiếp điểm ở trạng thái mở” (nhập điện áp, thời gian, đánh giá ở 3 ô “Giữa 2 tiếp điểm mở” của mục 9). Đã đối chiếu đủ tên ô với phiếu thật ngày 09/12/2026.
- Ô đánh giá QLTN chỉ có Đạt / Không đạt: hạng mục app đánh giá “Cần xem xét” để trống, chọn tay hoặc chọn ở Tổng hợp.

## `DCL` Dao cách ly, dao tiếp địa

Biên bản dao cách ly, dao tiếp địa, đánh giá theo QĐ 1901 Điều 13 (Bảng 22, Bảng 23). Một BBTN cho một bộ 3 pha: số chế tạo chung, hoặc ghi riêng từng pha. Trên trang chính bấm ô **Dao cách ly, dao tiếp địa**.

- **Chưa có với dao cách ly:** gửi QLTN, số liệu xuất xưởng.
- **Nhập BBTN cũ** (`NB`): nhận .docx và PDF theo mẫu dao cách ly của đơn vị hoặc BBTN do app xuất. App tự nhận số bộ truyền động, số dao tiếp địa, có động cơ hay không và số dòng tiếp điểm phụ.
- Đề mục cột và nhãn hàng sửa trên bảng nhập được dùng khi xuất BBTN.

### DCL · Khởi tạo (mục 0)

Bước ④ **Mẫu & cấu hình**:

| Ô | Ghi chú |
|---|---|
| **Mẫu BBTN** | Nạp mẫu trống của đơn vị (.docx, trang 1 “BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY” và 7 đề mục) |
| **Bộ truyền động** | 3 pha 1 bộ: mạch điều khiển, động cơ, tiếp điểm phụ một bảng chung. 3 pha 3 bộ: theo pha; tiếp điểm phụ in thành bảng “- Pha A / B / C” |
| **Số dao tiếp địa** | 0–2. Mỗi dao một hàng R tiếp xúc |
| **Truyền động động cơ** | Không có thì bỏ mục 5 (Thí nghiệm động cơ) |
| **Số dòng bảng tiếp điểm phụ** | Mỗi bộ truyền động |

### DCL · Các hạng mục

| Mục | Đánh giá |
|---|---|
| 1. Kiểm tra bên ngoài | Chọn Đạt / Không đạt |
| 2. Hoạt động cơ khí | Thao tác bằng tay, từ xa 3 lần, liên động với dao tiếp địa, tiếp điểm phụ: chọn theo pha. Thời gian thao tác đóng / mở: ghi nhận (theo NSX) |
| 3. Điện trở cách điện | Sơ cấp – đất ≥1000 MΩ (Mêgômmet ≥2500 V); mạch điều khiển ≥2 MΩ (500 V) |
| 4. Điện trở tiếp xúc | Dòng đo ≥100 A DC (thấp hơn: cần xem xét). Nhập R tối đa của NSX thì so với NSX; không có thì mạch chính lệch giữa các pha (Rmax − Rmin)/Rmin ≤50 %. Dao tiếp địa: chỉ so NSX |
| 5. Động cơ | R cách điện cuộn dây 1000 V DC, R một chiều: ghi nhận |
| 6. Cao áp xoay chiều | Chỉ DCL ≤35 kV, lần sau lắp đặt. App nhắc mức thử theo Bảng 23 (DCL đã vận hành: 80 %) |
| 7. Tiếp điểm phụ | Chọn loại: 2–10 A (≤50 Ω) hoặc 200 mA (≤1 Ω). Ô ghi nhiều số (“0,3/0,4”) lấy số lớn nhất |

## `CSV` Chống sét van

Biên bản chống sét van không khe hở (oxit kim loại), đánh giá theo QĐ 1901 Điều 15 (Bảng 26 mục II). Một BBTN cho một bộ 3 pha, số chế tạo riêng từng pha. Trên trang chính bấm ô **Chống sét van**.

- **Chưa có:** CSV có khe hở (Bảng 26 mục I), gửi QLTN.
- **Nhập BBTN cũ** (`NB`): nhận .docx và PDF theo mẫu chống sét van của đơn vị hoặc BBTN do app xuất. App tự nhận số phần tử mỗi pha. PDF: dòng định mức và điện áp làm việc liên tục có nhãn xuống dòng nên có thể phải nhập tay.
- Đề mục cột và nhãn hàng sửa trên bảng nhập được dùng khi xuất BBTN.

### CSV · Khởi tạo (mục 0)

| Ô | Ghi chú |
|---|---|
| **Mẫu BBTN** | Nạp mẫu trống của đơn vị (.docx, trang 1 “BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN” và 6 đề mục) |
| **Số phần tử (tầng) mỗi pha** | 1–4. 2 phần tử ghi “Tầng dưới (phần tử 1)”, “Tầng trên (phần tử 2)” như mẫu. Bảng cách điện và tổn hao có một hàng cho mỗi phần tử |

### CSV · Các hạng mục

| Mục | Đánh giá |
|---|---|
| 1. Kiểm tra bên ngoài | Chọn Đạt / Không đạt. Bảng nhiệt độ 3 pha (soi phát nhiệt, CSV đang vận hành): chênh ≤10 °C; vượt thì app ghi tách pha nóng nhất |
| 2. Điện trở cách điện | Cả bộ, từng phần tử ≥1000 MΩ (Mêgômmet ≥2500 V); phần đế ≥2 MΩ (1000 V). Cột điện áp đo in thành “Đo ở … VDC” |
| 3. Dòng rò | Tổng Irò (đo hoặc đọc đồng hồ): ≤2 mA hoặc ≤1,3 × Irò* đạt; 2–2,8 mA cần xem xét; >2,8 mA không đạt. Thành phần điện trở ≤4 lần giá trị khởi đầu (chưa nhập khởi đầu: ghi nhận). Sóng hài bậc 3: ghi nhận |
| 4. Điện áp tại dòng tham chiếu | Nhập Uref tối thiểu của NSX thì so; không có thì ghi nhận |
| 5. Bộ đếm sét, đồng hồ dòng rò | Số đếm trước / sau khi thử; chọn Đạt / Không đạt theo pha |
| 6. Tổn hao công suất | Theo mẫu của đơn vị (không có trong Bảng 26): I, P, C, điện áp đo, sơ đồ đo theo pha × phần tử; ghi nhận và so giữa các pha |

## `KK` Kháng điện khô

Biên bản kháng lõi không khí — kháng trung tính và kháng hạn dòng — đánh giá theo QĐ 1901 Điều 16 (Bảng 27). Trên trang chính bấm ô **Kháng điện khô**.

- **Chưa có:** gửi số liệu sang QLTN.

### KK · Khởi tạo (mục 0)

| Ô | Ghi chú |
|---|---|
| **Mẫu BBTN** | Nạp mẫu trống của đơn vị (.docx, trang 1 “BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ” và 4 đề mục) |
| **Loại kháng** | Kháng hạn dòng: cột Pha A, B, C, mỗi pha một số chế tạo. Kháng trung tính: cột T1, T1+T2, T1+T2+T3… là các tầng của kháng (đo tích lũy) |
| **Số tầng** | Kháng trung tính: 1–6 tầng |

Đề mục cột (T1, Pha A…) và nhãn hàng sửa trực tiếp trên bảng khi nhập số liệu. Sửa ở một bảng thì các bảng khác của biên bản đổi theo. BBTN xuất ra dùng đúng nhãn đã sửa; để trống ô để dùng lại nhãn gốc.

### KK · Các hạng mục

| Mục | Đánh giá |
|---|---|
| 1. Kiểm tra bên ngoài | Chọn Đạt / Không đạt |
| 2. Điện trở cách điện | Theo NSX: nhập R tối thiểu của NSX thì so; không có thì ghi nhận |
| 3. Điện trở một chiều | App quy đổi về 20 °C (hoặc nhiệt độ NSX đo xuất xưởng): R0 = Rm × (T0 + Tk) / (Tm + Tk), Tk 234,5 (đồng) / 225 (nhôm). Nhập giá trị NSX thì tính % lệch; có lệch cho phép của NSX thì đạt / không đạt |
| 4. Trở kháng | Lệch so với định mức trong −0/+10 % hoặc ±5 % (chọn theo NSX). Kháng trung tính: định mức ở thông tin chung áp cho cột cuối; tầng khác nhập định mức riêng nếu có. Điện cảm: ghi nhận |

Nhập BBTN cũ: nhận .docx và PDF theo mẫu kháng khô của đơn vị. PDF không có nhiệt độ đo (nằm dưới khung bảng) nên phải nhập tay.

## `ĐC` Bảng đối chiếu

[Mở trang →](#app:compare)

![Bảng đối chiếu: lần này cạnh xuất xưởng, khởi đầu, lần trước và % lệch; lọc theo hạng mục](img/20-doi-chieu.webp)

Mỗi giá trị lần này cạnh **xuất xưởng**, **khởi đầu**, **lần trước** và % lệch. Lọc: hạng mục · **Có số liệu so sánh** · **Cần chú ý**.

## `Σ` Tổng hợp và kết luận

[Mở trang →](#app:summary)

![Trang Tổng hợp: kết quả từng hạng mục, kết luận, bảng so sánh – đánh giá](img/12-tong-hop.webp)

1. Rà bảng hạng mục và bảng chi tiết (chỉ ngưỡng cứng; cột **Xu hướng** đếm dòng xu hướng).
2. **Điền kết luận tự động** → đọc, sửa.
3. **Xuất BBTN .docx** / **Xuất so sánh .xlsx**.

> **Lưu ý:** kết luận tự động không thay phán đoán kỹ thuật. Xuất DOCX chưa phải đã lưu CSDL.

## `↗` Xu hướng

[Mở trang →](#app:trend)

![Đồ thị xu hướng: mỗi pha một màu, ○ xuất xưởng, nét đứt ngưỡng QĐ 1901 theo pha; bảng dự báo 3 năm](img/21-xu-huong.webp)

1. Chọn thiết bị (**Gồm sứ / OLTC**), chuỗi số liệu.
2. Đầu trang: các dòng xu hướng của biên bản đang lập.
3. Đồ thị: mỗi pha một màu (**A vàng · B xanh lá · C đỏ**), ○ xuất xưởng, ◇ biên bản đang nhập, nét đứt = ngưỡng QĐ 1901.
4. **Dự báo** 1 / 3 / 5 / 10 năm: đường dự báo, vùng 95 %, ngày dự kiến chạm ngưỡng (tham khảo).

## `BC` Báo cáo hiện trường

[Mở trang →](#app:siteReport)

![Trang Báo cáo hiện trường: người lập / người duyệt, kiến nghị, nút xuất, xem trước báo cáo](img/22-bao-cao.webp)

Một tệp .docx: **báo cáo đánh giá** + **BBTN** làm phụ lục.

| Phần | Lấy từ |
|---|---|
| Thiết bị, lần thí nghiệm | Mục 0 |
| Đánh giá theo tiêu chuẩn / xu hướng | `Σ` / `↗` |
| Kết luận | Ô Kết luận ở `Σ` (trống: tự động) |
| Kiến nghị, người lập, người duyệt | Nhập trên trang này |

**Xem trước** giống nội dung xuất. Tổ 1 pha đang tách BBTN từng pha: chọn BBTN chung ở `KT`.

## `QL` Gửi sang QLTN

[Mở trang →](#app:qltn) Có cho MBA mẫu 110–220 kV, mẫu 500 kV theo pha và tổ 3 MBA một pha (phiếu “máy biến áp lực 220kV/500kV”), biến dòng điện, biến điện áp (kiểu tụ và kiểu cảm ứng), kháng điện dầu và máy cắt.

**Tổ 3 MBA một pha (mẫu chung 3 pha), vd MBA 500 kV:** phiếu QLTN cùng mẫu “máy biến áp lực 220kV/500kV” nhưng mục 2 (không tải), 3 (cách điện), 6 (tgδ cuộn dây), 10 (độ ẩm) chỉ có chỗ cho một máy. Trong khung chép chọn **Máy của pha** A, B hoặc C:

- mục 2, 3, 6, 10, sứ trung tính và OLTC lấy số liệu máy của pha đã chọn;
- mục 7 (R một chiều, quy về nhiệt độ quy đổi theo nhiệt độ đo từng máy), mục 8 (tỷ số biến), sứ cao / trung / hạ áp ghi cả 3 pha;
- app nhớ riêng các ô đã chép của từng pha. Phiếu chung một đối tượng (cả tổ): chép pha cần nhập. Phiếu riêng từng pha: đổi pha, chép, dán vào phiếu của pha đó.

### Tạo dấu trang “Điền từ SiteTest” (làm một lần trên mỗi máy / trình duyệt)

App không kết nối tới QLTN. Số liệu được điền bằng một **dấu trang** (bookmark) chạy ngay trên trang QLTN đang mở trong trình duyệt của bạn.

**Cách 1 — kéo nút (nhanh nhất):**

1. Hiện thanh dấu trang của Chrome / Edge: **Ctrl+Shift+B**.
2. Trong app, mở trang `QL` → **Chọn hạng mục & chép dữ liệu…**.
3. Giữ chuột vào nút **Điền từ SiteTest** trong khung, **kéo thả lên thanh dấu trang**. Không bấm nút này trong app: bấm chỉ hiện nhắc kéo.

**Cách 2 — dán mã (khi không kéo được, vd máy khóa kéo thả hoặc dùng trình duyệt khác):**

1. Trong khung trên, bấm **Chép mã dấu trang**.
2. Chuột phải thanh dấu trang → **Thêm trang…** (Edge: **Thêm trang mục yêu thích**).
3. Tên: `Điền từ SiteTest`. Ô **URL**: **Ctrl+V** (mã bắt đầu bằng `javascript:`) → **Lưu**.

Một dấu trang dùng được cho mọi loại thiết bị và mọi phiếu.

### Gửi số liệu

1. Trong app: trang `QL` → chọn hạng mục / ô → **Chép dữ liệu**.
2. Trên QLTN: mở phiếu cần nhập (Thực hiện thí nghiệm) → bấm dấu trang **Điền từ SiteTest** → **Ctrl+V** vào khung hiện ra ở góc dưới.
3. Kiểm tra các ô viền xanh (ô đã điền) rồi **tự bấm Ghi phiếu** trên QLTN.

Ô đã chép lần trước ghi "Đã chép"; ô đổi giá trị ghi "Đã đổi". MBA: mục 11 nhập tay. TI, TU, kháng, máy cắt: xem [TI · Gửi sang QLTN](#ti-gui-sang-qltn), [TU · Gửi sang QLTN](#tu-gui-sang-qltn), [KH · Gửi sang QLTN](#kh-gui-sang-qltn), [MC · Gửi sang QLTN](#mc-gui-sang-qltn).

> **Lưu ý:** dấu trang chỉ điền ô như gõ tay; app không lưu, không chuyển hoàn thành, không ký phiếu.

## `SO` Phụ lục chụp sóng OLTC

[Mở trang →](#app:oltcAppx) Tệp .docx riêng (dạng sóng + bảng nấc đã chọn ở mục 9) để đính kèm lên QLTN. Cần PDF: mở bằng Word → Lưu thành PDF.

## `PL` Phụ lục BBTN

[Mở trang →](#app:appendix)

![Trang Phụ lục BBTN: chụp sóng OLTC, SFRA, dầu MBA, DFR sứ](img/10-phu-luc.webp)

| Phụ lục | Cách đưa vào |
|---|---|
| Chụp sóng OLTC | Mục 9 |
| SFRA | **Mở SFRA Analyzer** → **Nạp báo cáo SFRA (.docx)…** |
| Dầu MBA | **Lấy từ app DGA** → đăng nhập DGA, chọn trạm, thiết bị, pha, biên bản → **Gửi sang SiteTest**. Hoặc **Nạp BBTN dầu (.docx)…** với file đã xuất. Bỏ chọn **Nối vào BBTN** nếu không muốn nối file |
| Ngắn mạch | Mục 12 |
| DFR cuộn dây | Mục 10 |
| DFR sứ | **Nạp file .csv / .xlsx…** (DIRANA) |

**Lấy từ app DGA** mở app DGA ở cửa sổ mới. App DGA tự chọn sẵn trạm và thiết bị theo mục 0 nếu tên khớp.
Có thể gửi cùng lúc BBTN khí hòa tan, BBTN lý hóa dầu MBA (thùng chính và OLTC) và BBTN dầu TI/TU.
Mỗi file .docx vào bảng như khi nạp tay. Bảng kết quả DGA nằm trong mục **Kết quả từ app DGA** bên dưới, chỉ để xem.
Nếu trình duyệt chặn cửa sổ bật lên, cho phép rồi bấm lại.

## `DB` Cơ sở dữ liệu (CSDL)

[Mở trang →](#app:db)

![Trang CSDL: kết nối, biên bản đang mở (gắn ngăn, lưu), test report, biên bản đã lưu](img/11-csdl.webp)

- **Đăng nhập** (email / Google). Tài khoản mới **Chờ duyệt** đến khi Quản trị cấp quyền.
- **Lưu nháp** · **Lưu & chốt** · **Lưu thành biên bản mới**.
  - Mỗi thiết bị chỉ có **một biên bản cho một số BB / một ngày**. Lưu lại cùng biên bản là cập nhật bản đó.
  - Đã có biên bản cùng ngày hoặc cùng số BB → app hỏi: **Là cùng biên bản – cập nhật**, **Lần thí nghiệm khác trong ngày** (bắt buộc ghi lý do) hoặc **Thay thế bản cũ**.
  - Bản đã chốt: app hỏi lại trước khi cập nhật (**Cập nhật bản đã chốt**).
  - **Thay thế bản cũ**: bản cũ chuyển sang **Đã thay thế** — không bị xóa, không còn tính trong xu hướng.
  - Báo “CSDL chưa cập nhật (thiếu hàm save_session…)”: Quản trị cần chạy migration `20261220000100_session_dedupe.sql`.
- **Biên bản đã lưu**: Mở · Tài liệu · Xu hướng · Xuất BBTN · Xóa.
  - Bản đã thay thế mặc định ẩn; tích **Hiện bản đã thay thế** để xem. Cột **Lần** hiện khi có thiết bị thí nghiệm nhiều lần trong ngày (kèm lý do).
  - Lọc: **Trạm** → **Ngăn lộ** → **Thiết bị** (chọn trạm thì danh sách ngăn, thiết bị chỉ còn của trạm đó); **Tìm nhanh** theo số chế tạo (bỏ qua khoảng trắng), tên, trạm, ngăn, ngày (2024-10-13 hoặc 13/10/2024), số biên bản, lý do — gõ không dấu được; **Bỏ lọc** để xem hết.

### Vai trò và trình tự quyền

Vai trò xếp theo bậc từ thấp lên cao; bậc trên có đủ quyền của các bậc dưới, trừ Hiện trường chỉ xem phần việc được giao. Mỗi tài khoản chỉ cần một vai trò: chọn bậc cao nhất người đó cần.

| Bậc | Vai trò | Được làm thêm so với bậc dưới | Không được làm |
|---|---|---|---|
| 0 | Chờ duyệt | Lập, xuất BBTN trên máy | Xem CSDL |
| 1 | Chỉ xem | Xem biên bản, xu hướng, danh mục, thư viện; tải tài liệu | Sửa bất cứ gì trên CSDL |
| 2 | Hiện trường | Xem biên bản **được giao** và lịch sử của chính thiết bị đó (cùng sứ, OLTC; cả bộ 3 pha), tiêu chuẩn, thư viện; nhập số khi đang mở hiện trường; gửi ảnh, file máy đo; báo xong hiện trường. Văn phòng bỏ giao thì hết quyền xem | Xem trạm, thiết bị, biên bản khác; lập, lưu, chốt biên bản; sửa danh mục; giao việc |
| 3 | Nhập liệu | Nhập hiện trường **mọi** biên bản; lập, lưu, chốt biên bản; nhập test report; sửa danh mục; giao, mở lại hiện trường | Phân quyền người dùng; xóa biên bản của người khác |
| 4 | Quản trị | Duyệt, phân quyền người dùng; xóa biên bản; quản lý thư viện tiêu chuẩn | — |

Người Nhập liệu đi đo không cần thêm vai trò Hiện trường: văn phòng tích tên họ khi giao, họ bấm **Nhập như hiện trường** ở trang chính.

> **Lưu ý:** chỉ dùng anon / publishable key, không bao giờ `service_role`.

## `ND` Người dùng & phân quyền (quản trị)

[Mở trang →](#app:users) Bấm tên tài khoản ở góc trên phải → nhóm **Quản trị** → **Người dùng & phân quyền** (chỉ Quản trị thấy; không còn trên thanh bên). Có tài khoản chờ duyệt: chấm cam trên nút tài khoản và số chờ duyệt cạnh tên mục.

![Trang Người dùng & phân quyền: tài khoản chờ duyệt nền vàng, nút Duyệt, ô chọn vai trò; hai tài khoản vai trò Hiện trường](img/23-nguoi-dung.webp)

1. Tài khoản chờ duyệt xếp đầu, nền vàng.
2. **Duyệt · Chỉ xem** / **Duyệt · Nhập liệu**, hoặc chọn vai trò (người đi đo: **Hiện trường**, xem [trình tự quyền](#vai-tro-va-trinh-tu-quyen)); **Chờ duyệt / thu hồi** để khóa.
3. Người được đổi quyền tải lại trang.

Không tự đổi quyền của mình; luôn còn ít nhất một Quản trị.

### Cập nhật ảnh Hướng dẫn sử dụng

Khi giao diện đổi, chụp lại ảnh trong tài liệu này bằng script `tools/docs-shots` (trên máy có mã nguồn, không làm trong app).

| Cần | Ghi chú |
|---|---|
| Node.js, Python 3 | Đã có nếu build được app |
| Playwright, Pillow | `pip install playwright pillow` rồi `playwright install chromium` (một lần) |

1. Build app: `npm run build`
2. Tạo số liệu giả: `node tools/docs-shots/make-demo.js . tmp`
3. Chụp toàn bộ: `python tools/docs-shots/shoot.py dist tmp/trend-demo.json docs/img`
4. Chỉ chụp vài ảnh: thêm tên ở cuối, vd `… docs/img 17-menu,21-xu-huong`
5. Xem lại ảnh, chạy `npm test`, rồi commit `docs/img`.

Hai lưu đồ `27-luu-do-phieu-hien-truong` và `28-luu-do-nhap-hien-truong-app` vẽ riêng, script không chụp lại; đổi luồng công việc thì vẽ lại hai ảnh này.

| Tệp | Làm gì |
|---|---|
| `make-demo.js` | Biên bản giả S/N SN-A/B/C + lần đo giả 2018, 2023 |
| `fakedb.js` | CSDL giả trong trình duyệt (Trạm Thử, người dùng `@example.com`) |
| `shoot.py` | Danh sách 26 ảnh (`SHOTS`): trang, vùng chụp, cỡ khung |

> **Lưu ý:** script chặn kết nối Supabase, không đọc / ghi CSDL thật. Không thay bằng số liệu, S/N, tên trạm thật. Thêm ảnh mới: thêm dòng vào `SHOTS` và chèn ảnh vào tài liệu này (test báo lỗi nếu ảnh không được dùng).

## `BT` Thống kê bất thường

[Mở trang →](#app:abnormal)

Tổng hợp các thiết bị có hạng mục **Không đạt** hoặc **Cần xem xét** từ các biên bản hiện trường đã lưu CSDL. Cần đăng nhập (vai trò Chỉ xem trở lên).

- **Bộ lọc:** Trạm · Loại thiết bị · Lần thí nghiệm (**Gần nhất của mỗi thiết bị** — tình trạng hiện tại; hoặc **Mọi lần**) · Mức (Không đạt + Cần xem xét / chỉ Không đạt) · Từ ngày – Đến ngày · **Chỉ biên bản đã chốt** · **Tìm nhanh** (gõ không dấu được, vd "ty so", "pha B").
- **Số thiết bị theo loại** (MBA, KH, MC, TI, TU…): số thiết bị đang lắp trong danh mục, số đã thí nghiệm trong phạm vi lọc, số có hạng mục Không đạt, số chỉ Cần xem xét, số dòng bất thường. Bấm mã loại để chỉ xem loại đó (bấm lại để bỏ).
- **Theo trạm:** số thiết bị bất thường của từng trạm.
- **Chi tiết bất thường:** Trạm / ngăn · Thiết bị · Ngày TN (số BB, nhãn Nháp) · Pha · Hạng mục · Chi tiết (giá trị đo, quy đổi, tham chiếu, độ lệch, giới hạn, ghi chú) · Đánh giá · **Đề xuất hướng xử lý**. **Mở biên bản** để xem, sửa biên bản đó.
  - **Đề xuất hướng xử lý** lấy nguyên văn **Kiến nghị** kỹ sư ghi ở trang `BC` Báo cáo hiện trường (mục Kết luận và kiến nghị) của biên bản đó; bấm **Kết luận biên bản** để xem kết luận. Biên bản chưa ghi kiến nghị thì báo “Biên bản chưa ghi kiến nghị” — app không tự đề xuất. Muốn có đề xuất: mở biên bản, ghi Kiến nghị, lưu lại, rồi **Tải lại số liệu**.
- **Xuất Excel:** file `ThongKeBatThuong_<ngày>.xlsx` gồm 3 trang tính — Theo loại, Theo trạm, Chi tiết bất thường (có lọc cột, thêm cột Đề xuất hướng xử lý và Kết luận biên bản) — theo đúng bộ lọc đang chọn, đủ mọi dòng.
- **Tải lại số liệu** sau khi vừa lưu biên bản mới.

> **Lưu ý:** trang chỉ gom kết quả đánh giá app đã ghi lúc lưu biên bản, không đánh giá lại. Bỏ qua số liệu xuất xưởng (FAT) và bản **Đã thay thế**. Biên bản chung 3 pha (một biên bản cho 3 máy một pha) tính cho máy chính; pha đọc từ cột vị trí. Sứ, OLTC, biến dòng chân sứ nằm trong biên bản của máy chính, không đếm riêng.

## `≡` Trạm – Ngăn – Thiết bị

[Mở trang →](#app:catalog) Danh mục trạm, ngăn, thiết bị; thiết bị con (sứ, OLTC, TI) đi theo máy chính. Mục `≡` nằm trên cùng thanh bên, ở mọi trang.

- **Dạng cây:** Trạm → Ngăn lộ → Thiết bị → thiết bị phụ thuộc (sứ, OLTC, BCT). Bấm mũi tên để xổ / thu gọn; nút biểu tượng mũi tên kép ở khung lọc mở hết (còn nhánh đang thu) hoặc thu gọn hết (đã mở hết). Bấm tên để xem / sửa ở khung bên phải. Nút **+ Ngăn** (trên dòng trạm), **+ Thiết bị**, **+ Bộ thiết bị** (trên dòng ngăn) hiện khi rê chuột hoặc chọn dòng.
- **Khung lọc:** ô tìm không cần dấu, không phân biệt hoa thường (vd `dong hoa at1` tìm ngăn AT1 của trạm Đông Hòa — nhiều từ thì mọi từ phải có trong trạm › ngăn › thiết bị); tìm theo tên, mã, số chế tạo, hãng, kiểu, pha, vị trí. Lọc thêm theo **loại thiết bị** (chia nhóm thiết bị chính / phụ thuộc, kèm số thiết bị mỗi loại; loại có thiết bị xếp trước) và **trạng thái**. Mục khớp tô vàng, nhánh có kết quả tự mở; dòng dưới ô tìm đếm số trạm, ngăn, thiết bị. Nút biểu tượng phễu gạch chéo (hiện khi đang lọc) để bỏ lọc, xem lại toàn bộ.
- **Bề rộng cột cây:** kéo thanh dọc giữa cột cây và khung sửa để nới / thu hẹp cột cây (khung sửa giữ tối thiểu 320 px). Bề rộng lưu trên máy này cho lần sau. Nhấp đúp thanh để về mặc định; khi thanh đang được chọn (phím Tab), dùng ← / → để chỉnh từng bước, Home / End để hẹp nhất / rộng nhất. Màn hình hẹp (≤ 1000 px) hai khung xếp chồng nên không có thanh kéo.
- **Quyền theo vai trò** (dòng đầu trang ghi vai trò của bạn): mọi tài khoản đã đăng nhập **xem**; **Nhập liệu** thêm và sửa; **Quản trị** thêm, sửa và **xóa**. Chờ duyệt / Chỉ xem: ô nhập chỉ đọc, không có nút thêm, lưu, xóa.

- Một ngăn có nhiều thiết bị khác loại. Chọn ngăn → **+ Bộ thiết bị**: app gợi ý theo loại ngăn và tên vận hành, vd ngăn kháng **KH505** → kháng KH505, máy cắt K505, DCL K505-6, chống sét CSKH505, kháng trung tính KT505; ngăn đường dây 571 → MC 571, DCL 571-1, 571-7, TI, TU, CSV.
- Sửa / thêm / bỏ dòng, nhập **số chế tạo** từng máy (dòng trống số chế tạo bỏ qua). Máy 1 pha rời: **×3 pha** tách thành A, B, C.
- Số chế tạo trùng thiết bị cùng loại đã có (không phân biệt khoảng trắng): không cho tạo, app báo máy đó ở ngăn nào.

## `TC` Bộ tiêu chí đánh giá

[Mở trang →](#app:criteria)

![Trang Bộ tiêu chí: ngưỡng QĐ 1901, ngưỡng đang áp dụng, căn cứ; bảng tra tiêu chuẩn](img/14-bo-tieu-chi.webp)

Mỗi ngưỡng: **QĐ 1901** · **đang áp dụng** (Quản trị chỉnh) · căn cứ. Ngưỡng khác QĐ 1901 được tô màu và ghi vào kết luận.

## `K` Hệ số quy đổi sứ

[Mở trang →](#app:kconf)

![Trang Hệ số quy đổi sứ: bảng QĐ 1901 và bảng của hãng](img/15-he-so-su.webp)

Bảng hệ số tgδ sứ về 20 °C: QĐ 1901 hoặc của hãng; Quản trị thêm / sửa / nhập Excel.

## `TV` Thư viện tài liệu

[Mở trang →](#app:standards) Tiêu chuẩn, quy trình, hướng dẫn máy đo. Lọc theo loại / hạng mục; một tài liệu nhiều tệp, mỗi tệp nút **Mở** riêng. Tài liệu hiện ở khung **Tài liệu tham khảo** của hạng mục.

## `MN` Mạch nội bộ thiết bị

[Mở trang →](#app:schematics) Tra cứu sơ đồ mạch nội bộ (mạch điều khiển, nhị thứ) của máy cắt và thiết bị khác theo **loại thiết bị**, **hãng**, **cấp điện áp**; ô **Tìm** theo kiểu máy, tên, số hiệu bản vẽ.

1. **Thêm mạch nội bộ (PDF)** (tài khoản nhập liệu hoặc Quản trị): nhập hãng, kiểu, cấp điện áp, tên bản vẽ; tích loại thiết bị; chọn một hay nhiều tệp PDF → **Lưu mạch nội bộ**.
2. Kiểu để trống: dùng cho mọi kiểu của hãng. Cấp điện áp để trống: mọi cấp.
3. Ở trang từng hạng mục (1, 2, 3…) của biên bản, khung **Tài liệu tham khảo** (bên phải; ẩn thì bấm nút **Tài liệu tham khảo**) có mục **Mạch nội bộ thiết bị**: bản vẽ khớp hãng / kiểu / cấp điện áp ghi ở Thông tin chung. Điện áp định mức của thiết bị được quy về cấp lưới (550 kV → cấp 500 kV, 245 kV → 220 kV, 123 kV → 110 kV).
4. Xóa bản vẽ, xóa tệp: chỉ Quản trị.

## `HD` Cấu hình hướng dẫn đo

[Mở trang →](#app:guidecfg)

![Trang Cấu hình hướng dẫn đo: tài liệu nguồn, số hình đã nạp, danh sách hình, nội dung theo hạng mục](img/13-cau-hinh-hd.webp)

1. **Nạp hình từ tài liệu…** (Quản trị): tài liệu đào tạo .docx + quy trình kiểm định .pdf → hình lưu kho riêng tư.
2. **Danh sách hình**: *Đã nạp / Chưa nạp*.
3. **Sửa** nội dung từng hạng mục (Markdown, **Chèn ảnh…**); **Khôi phục mặc định**.

## Lỗi thường gặp

Thông báo nổi hiện ở góc dưới bên phải (điện thoại: trên thanh điều hướng đáy):

- Icon cho biết loại: dấu tích xanh là **đã xong**, tam giác vàng là **cần làm thêm**, dấu ✕ đỏ là **lỗi**, chữ i là **cho biết**.
- Thời gian hiện tùy loại và độ dài chữ; **rê chuột hoặc bấm Tab vào thông báo thì nó dừng lại** để đọc hết. Bấm ✕ để đóng.
- Cùng lúc hiện tối đa 3 thông báo; thông báo đến sau chờ đến lượt, không bị mất.
- Thao tác xóa số liệu hạng mục, dán từ Excel, tắt / bật **Thực hiện** có nút **Hoàn tác** ngay trong thông báo.
- Lỗi của một ô nhập (vd nhiệt độ đo xuất xưởng ghi chữ) hiện ngay dưới ô, không thành thông báo nổi.

| Thông báo | Cách xử lý |
|---|---|
| `Chưa có template BBTN …` | Bước ④ → **Chọn file template…** (nhớ trên máy) |
| `Số chế tạo không có trong file xuất xưởng` | Kiểm tra S/N, cột pha, hoặc chọn file khác |
| `Template có … bảng … vị trí điền có thể lệch` | Kiểm tra đúng mẫu trước khi phát hành |
| `Không đọc được file …` | Kiểm tra loại file, sheet; hỏi Quản trị |
| `Trình duyệt chưa cho dùng micro` | Ổ khóa trên thanh địa chỉ → cho phép micro |
| `Nhận dạng giọng nói cần có mạng` | Kiểm tra mạng, bấm Đọc số lại |
| `Đăng nhập để lưu…` | Đăng nhập; chỉ xem / chờ duyệt thì nhờ Quản trị |
| `Đã xuất file nhưng chưa lưu được vào CSDL` | Kiểm tra mạng / quyền rồi lưu lại |
| `Chưa chạy migration …` | Quản trị chạy migration trên Supabase |

> **Trước khi tải lại trang khi lỗi:** **Lưu file .json** để giữ số nhập dở; chép nguyên văn thông báo.

## Bảo vệ dữ liệu

- Không đưa BBTN thật, S/N thật, tên trạm, tài liệu nội bộ lên repo công khai.
- Không gửi key, tài khoản trong ảnh chụp.
- CSDL và .json là hai cách lưu riêng.

## Tham chiếu

- [README dự án](../README.md) · [Kiến thức dự án](KIEN_THUC.md) · [Quy tắc agent](../AGENTS.md) · [Bảng phân công](PHAN_CONG.md)
