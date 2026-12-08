# Hướng dẫn sử dụng Site Test Report

Lập biên bản thí nghiệm (BBTN) máy biến áp theo QĐ 1901/QĐ-EVNNPT: nhập số liệu, app tự quy đổi, so với xuất xưởng / lịch sử và đánh giá; xuất BBTN Word.

> **Mở hướng dẫn:** nút **?** trên thanh công cụ hoặc phím **F1** — app mở đúng phần của trang đang xem. Nút **Mở trang →** trong hướng dẫn nhảy thẳng tới trang đó. Ảnh minh họa dùng **số liệu giả**.

## Bản đồ chức năng

Thanh điều hướng bên trái xếp theo **luồng công việc** của một lần thí nghiệm. Mỗi bước có nhãn trạng thái nhỏ cạnh tên, ví dụ "chưa có XX", "4/12", "2 không đạt". Mỗi trang có **icon** riêng trên thanh bên và ở tiêu đề trang; hạng mục thí nghiệm giữ số thứ tự như BBTN. Nhóm **4 · Nhập số liệu** mặc định thu gọn: bấm tiêu đề nhóm để xổ danh sách hạng mục, bấm lần nữa để gọn lại; mở một hạng mục (hoặc bấm Tiếp tới hạng mục) thì nhóm tự mở. Tài liệu này ghi kèm mã ngắn (vd `XX`, `LS`) chỉ để dẫn chiếu:

| Bước | Trang trên thanh bên |
|---|---|
| **1 · Xuất xưởng** | `XX` Số liệu xuất xưởng |
| **2 · Lịch sử thí nghiệm** | `LS` Các lần thí nghiệm trước, `NB` Nhập BBTN cũ, `DB` Biên bản đã lưu |
| **3 · Khởi tạo lần thí nghiệm** | `KT` Thông tin chung & cấu hình (trình khởi tạo 4 bước) |
| **4 · Nhập số liệu** | `HT` Nhập hiện trường, `0` Mô hình 3D, các hạng mục `1`…`13` |
| **5 · Đối chiếu số liệu** | `ĐC` Bảng đối chiếu |
| **6 · Đánh giá theo tiêu chuẩn** | `Σ` Tổng hợp & kết luận |
| **7 · Đánh giá xu hướng** | `↗` Xu hướng |
| **8 · Báo cáo & xuất** | `BC` Báo cáo hiện trường, `QL` Gửi sang QLTN (mẫu 110–220 kV), `SO` Phụ lục chụp sóng OLTC, `PL` Phụ lục BBTN |

- **`XX` (bước 1):** đầu trang ghi thiết bị của biên bản đang lập đã có số liệu xuất xưởng chưa. Nếu biên bản đang chọn "Chưa có số liệu xuất xưởng" thì có nút **Bỏ chọn, so với XX**.
- **`LS` Các lần thí nghiệm trước (bước 2):** bảng các lần thí nghiệm trước của máy trong CSDL: ngày, loại, hạng mục có số liệu, số giá trị. Bảng đánh dấu lần nào là **Khởi đầu**, lần nào là **Lần trước** khi so xu hướng. Lần sau ngày thí nghiệm của biên bản không được tính. Cần đăng nhập CSDL.
- **`ĐC` Bảng đối chiếu (bước 5):** mỗi giá trị đo lần này cạnh **xuất xưởng**, **mốc khởi đầu** và **lần trước**, kèm % lệch so với từng mốc.
  - Giá trị đã quy đổi như khi lưu CSDL. Ghép chuỗi giống ô xu hướng: cùng máy, hạng mục, đại lượng, sơ đồ, pha, nấc.
  - Cột xuất xưởng lấy lần FAT trong CSDL. Chưa có thì lấy file test report trên máy, ghi "(file)".
  - Lọc theo hạng mục, **Có số liệu so sánh**, **Cần chú ý** (không đạt / cần xem xét / vượt ngưỡng xu hướng).
- **`Σ` (bước 6) và `↗` (bước 7) tách hai loại đánh giá:**
  - `Σ` chỉ liệt kê dòng theo **ngưỡng cứng**: QĐ 1901, nhà chế tạo, so với xuất xưởng. Bảng hạng mục có thêm cột **Xu hướng** (số dòng đạt / vượt ngưỡng).
  - `↗` liệt kê đầu trang các dòng **xu hướng** của biên bản đang lập (so với giá trị khởi đầu / lần trước, vd R60@20 giảm > 30 %). Đồ thị CSDL nằm bên dưới.
  - Đánh giá tự động của từng hạng mục và kết luận vẫn gộp cả hai loại như BBTN.
- **`KT` (bước 3):** đầu trang có khung **Sẵn sàng so sánh**: thiết bị, lần thí nghiệm, số liệu xuất xưởng, lịch sử, tổ đấu dây. Mỗi dòng ✓ đủ, ! cần xem, ○ còn thiếu, kèm nút sửa nhanh hoặc mở đúng trang, ví dụ **Bỏ chọn, so với XX** hay **Sửa thành YNa0d11** khi tổ đấu dây gõ chữ O thay số 0. Cuối mỗi trang trong luồng có nút **‹ trang trước** và **trang tiếp ›**.

Ký hiệu ở cột đầu bảng dưới giống ký hiệu trên thanh điều hướng.

| | Trang | Dùng để | |
|---|---|---|---|
| `KT` | [Thông tin chung và cấu hình](#0-muc-0-thong-tin-chung-va-cau-hinh) | Trình khởi tạo: thiết bị, thông số, lần thí nghiệm, mẫu & cấu hình | [Mở →](#app:general) |
| `HT` | [Nhập hiện trường](#ht-nhap-hien-truong) | Nhập từng ô cỡ lớn trên điện thoại, có giọng nói | [Mở →](#app:field) |
| `XX` | [Số liệu xuất xưởng](#xx-so-lieu-xuat-xuong) | Cây Trạm → Ngăn → Thiết bị; nhập test report làm giá trị khởi đầu | [Mở →](#app:factory) |
| `NB` | [Nhập BBTN cũ](#nb-nhap-bbtn-cu) | Đưa BBTN .docx / .pdf cũ vào CSDL cho xu hướng | [Mở →](#app:importReport) |
| `0` | [Mô hình 3D MBA](#0-mo-hinh-3d-mba) | Bấm bộ phận / sứ từng pha để mở ô nhập | [Mở →](#app:model3d) |
| `1–12` | [Các hạng mục thí nghiệm](#cac-hang-muc-thi-nghiem) | Hướng dẫn đo, nhập số liệu, đánh giá từng hạng mục | [Mở mục 3 →](#app:ir) |
| `PL` | [Phụ lục BBTN](#pl-phu-luc-bbtn) | Chụp sóng OLTC, SFRA, dầu, DFR sứ đính kèm | [Mở →](#app:appendix) |
| `↗` | [Xu hướng](#xu-huong) | Đồ thị các lần đo, dự báo | [Mở →](#app:trend) |
| `Σ` | [Tổng hợp và kết luận](#tong-hop-va-ket-luan) | Rà kết quả, điền kết luận tự động | [Mở →](#app:summary) |
| `DB` | [Cơ sở dữ liệu (CSDL)](#db-co-so-du-lieu-csdl) | Đăng nhập, lưu / mở biên bản đã lưu | [Mở →](#app:db) |
| `≡` | [Trạm – Ngăn – Thiết bị](#tram-ngan-thiet-bi) | Quản lý danh mục (Admin) | [Mở →](#app:catalog) |
| `TC` | [Bộ tiêu chí đánh giá](#tc-bo-tieu-chi-danh-gia) | Ngưỡng QĐ 1901 / đơn vị, bảng tra tiêu chuẩn | [Mở →](#app:criteria) |
| `K` | [Hệ số quy đổi sứ](#k-he-so-quy-doi-su) | Bảng hệ số tgδ sứ về 20 °C | [Mở →](#app:kconf) |
| `TV` | [Thư viện tài liệu](#tv-thu-vien-tai-lieu) | Tiêu chuẩn, quy trình, hướng dẫn máy đo | [Mở →](#app:standards) |
| `HD` | [Cấu hình hướng dẫn đo](#hd-cau-hinh-huong-dan-do) | Nạp hình, sửa nội dung hướng dẫn đo (Admin) | [Mở →](#app:guidecfg) |

## Bắt đầu nhanh: lập một biên bản

![Màn hình chính: thanh điều hướng, thanh công cụ, hạng mục đang nhập và khung Tài liệu tham khảo](img/01-man-hinh-chinh.webp)

1. **Bước 1–2** (khi thiết bị chưa có dữ liệu): nạp test report xuất xưởng ở `XX`; đưa BBTN cũ vào CSDL ở `NB` để có lịch sử so sánh.
2. **Bước 3:** bấm **Mới** → chọn **Máy biến áp** → trình khởi tạo 4 bước ([Mục 0](#0-muc-0-thong-tin-chung-va-cau-hinh)): chọn thiết bị, kiểm tra thông số, lý do – ngày – nhiệt độ, mẫu BBTN. Mở lại bất cứ lúc nào ở `KT` trên thanh bên.
3. **Bước 4:** mở từng hạng mục `1`…`13`: đọc **Hướng dẫn đo**, nhập ở **Nhập số liệu** (bàn phím, dán Excel, giọng nói, nạp file máy đo). Xem **Đánh giá** của hạng mục: Đạt / ✕ Không đạt / ! Cần xem xét, kèm căn cứ QĐ 1901.
4. **Bước 6–8:** `Σ` **Điền kết luận tự động** rồi đọc, sửa → `↗` xem xu hướng → `PL` đính kèm phụ lục.
5. **Xuất BBTN .docx**; **Lưu ▾** → *Lưu lên CSDL* (cần đăng nhập) hoặc *Lưu file .json*.

> **Lưu ý:** app tự lưu bản đang nhập trên trình duyệt của máy này. Muốn dùng trên máy khác: lưu CSDL hoặc file .json.

## Màn hình và thao tác chung

### Bố cục

![Thanh điều hướng: các bước của luồng công việc; ký hiệu máy cắt cho trạng thái từng hạng mục](img/17-menu.webp)

- **Thanh điều hướng** vẽ như sơ đồ một sợi: mỗi hạng mục là một ngăn lộ, **ký hiệu máy cắt** cho trạng thái — hở: chưa nhập; xanh: Đạt; vàng: Cần xem xét; đỏ gạch chéo: Không đạt.
- **«** hoặc **Ctrl+B** thu gọn thanh; kéo mép phải để đổi độ rộng. Hai nhóm cuối bấm tên nhóm để đóng / mở.
- **Thanh công cụ:** **Mới**, **Mở ▾** (CSDL / .json), **Lưu ▾** (CSDL / .json), **Xuất BBTN .docx**, **Xuất khác ▾** (bảng so sánh .xlsx).
- **Thanh phiên** ở đầu trang ghi rõ **Phiên hiện tại**: máy biến áp, S/N (từng pha với tổ 3 MBA một pha), ngày, loại thí nghiệm và đã lưu CSDL hay chưa. Bấm vào thanh để sửa thông tin chung (bước 3 · KT).
- **Phiên khác ▾** liệt kê các phiên của cùng thiết bị trong CSDL (mới nhất trước; cần đăng nhập). Bấm một phiên để mở nó thay biên bản đang lập — nếu biên bản hiện tại chưa lưu CSDL, ứng dụng hỏi lại trước. Phiên xuất xưởng chỉ có số liệu tham chiếu nên không mở được. **Tất cả biên bản đã lưu ›** mở trang CSDL.
- Trang dài: cuộn xuống hơn nửa màn hình thì góc phải dưới hiện nút tròn **↑** — bấm để về đầu trang.

### Bốn bước của mỗi hạng mục

![Thanh bước: Chuẩn bị · Hướng dẫn đo · Nhập số liệu · Đánh giá (số màu đỏ: mục cần chú ý)](img/18-thanh-buoc.webp)

| Bước | Có gì |
|---|---|
| **Chuẩn bị** | Việc cần làm trước khi đo (an toàn, thiết bị) |
| **Hướng dẫn đo** | Mục đích, điều kiện, **sơ đồ đấu dây có hình**, trình tự đo, lưu ý — tổng hợp QĐ 1901 Chương V, QT-KĐMBA, tài liệu đào tạo; nguồn từng ý ghi trong ngoặc |
| **Nhập số liệu** | Bảng nhập, nút nạp file máy đo, giọng nói, xu hướng tại ô |
| **Đánh giá** | Bảng so sánh: đo, quy đổi, tham chiếu, độ lệch, giới hạn, kết quả, căn cứ |

Khung **Tài liệu tham khảo** bên phải (màn hình ≥ 1100 px): điều khoản QĐ 1901, tiêu chuẩn dẫn chiếu, tài liệu trong thư viện. Bấm **×** để ẩn.

> **Lưu ý:** hướng dẫn trong app không thay thế sơ đồ, phương án an toàn và quy trình được đơn vị phê duyệt.

### Xu hướng tại ô

Ô có lịch sử đo trong CSDL (đã đăng nhập) hiện khung nhỏ dưới số: đường các lần đo, **XX / LĐ / KĐ ±%** (so với giá trị khởi đầu: xuất xưởng / sau lắp đặt / sau sửa chữa; chưa có các lần này cho đại lượng đó thì ghi loại lần đo + năm của lần sớm nhất cùng sơ đồ, vd **ĐK 2023**), **Trước ±%** (so với lần gần nhất — không hiện khi lần gần nhất cũng là mốc khởi đầu), **Dự báo ⚠** khi xu hướng sắp chạm ngưỡng QĐ 1901; nền vàng khi vượt ngưỡng. Bấm **icon biểu đồ** ở góc trái khung → trang **Xu hướng** mở sẵn đúng máy (số chế tạo cột pha) và chuỗi số liệu của ô (vd R một chiều · HV · nấc 1); biểu đồ có thêm điểm **Biên bản đang nhập** (hình thoi — số đang nhập, đã quy đổi, chưa cần lưu CSDL); nút **← Về ô vừa xem** quay lại đúng ô.

**R một chiều cuộn cao áp (MBA tự ngẫu):** lần đo trước (kể cả xuất xưởng) chỉ có cuộn nối tiếp A-Am mà có cuộn chung Am-N cùng lần đo → app tự tính **nối tiếp + chung** (A-N = A-Am + Am-N) làm số liệu tham chiếu; ngược lại lần trước đo A-N thì tính A-Am = A-N − Am-N. Lần này đo kiểu nào (ô "Phép đo cuộn cao áp") cũng so được với xuất xưởng / lần trước. Chỉ tính khi cùng lần đo, cùng pha, cùng nhiệt độ quy đổi; giá trị tính ghi "[tính SER + COM]" trong dòng đánh giá xu hướng.

### Nhập số, màu ô, hoàn tác

![Bảng nhập số liệu mục 3: ô xám tự tính, viền xanh Đạt, ô Không đạt viền đỏ có dấu ✕](img/04-nhap-so-lieu.webp)

- Gõ số hoặc **dán bảng từ Excel** vào ô đầu; **Enter** xuống hàng cùng cột.
- **Tab** / **Shift+Tab** chuyển sang ô nhập kế tiếp / trước (theo hàng, rồi sang bảng sau), bỏ qua các nút công cụ; nội dung ô được chọn sẵn để gõ đè.
- **Tỷ số định mức từng nấc (mục 8)**: app tính từ **dải điều chỉnh điện áp** — dòng "Dải điều chỉnh điện áp (Tapping range)" hoặc "Điện áp định mức" có "± N × bước %" trong file xuất xưởng (vd 225 ± 8 × 1.25% / 115 / 23). Không có file / file không có dòng này: đầu mục 8 hiện ô nhập dùng chung cho 8.1, 8.2, 8.3 — **Uđm HV, số nấc mỗi phía (8 = ±8, hoặc +8/-8), bước (%), Uđm MV, Uđm LV**. Điện áp cuộn theo tổ đấu dây (mục Thông tin chung): cuộn sao = U dây / √3, cuộn tam giác = U dây; ghi "500/√3" là điện áp cuộn. Nấc 1 ứng điện áp cao nhất; 9a/9b/9c tính như nấc 9; MV:LV không đổi theo nấc (OLTC ở cuộn cao áp). Kết quả hiện ở cột **ΔK_A, ΔK_B, ΔK_C (%)** và bảng tóm tắt nấc đầu / giữa / cuối.
- **Tỷ số biến**: gõ giá trị một pha rồi bấm nút **⇉** ở góc ô (hoặc **Ctrl+D**) để chép sang 2 pha còn lại cùng nấc; con trỏ nằm cuối số ở pha kế tiếp để sửa số lẻ. Chỉ điền ô trống; các pha đã có số thì hỏi trước khi ghi đè. Hoàn tác được.
- **Ô xám**: tự tính (quy đổi 20 °C, Kht, PI…), vẫn gõ đè được.
- **Viền xanh** Đạt; **đỏ + ✕** Không đạt; **vàng + !** Cần xem xét. Rê chuột lên ô xem chi tiết và căn cứ.
- **Ô tô vàng** "Tự điền từ …": giá trị app điền sẵn (CSDL, test report, BBTN cũ, máy pha khác) — kiểm tra lại; sửa ô là bỏ tô.
- **Hoàn tác** / **Ctrl+Z** (ngoài ô nhập): đảo thao tác của hạng mục hiện tại. **Xóa số liệu hạng mục**: chỉ xóa hạng mục này.
- Bỏ tích **Thực hiện** ở đầu hạng mục: ẩn vùng nhập, không đánh giá, không ghi CSDL (số liệu vẫn giữ).

### Nhập bằng giọng nói

![Đầu hạng mục: nút Đọc số, Liên tục, Đọc lại và dòng Nghe](img/19-giong-noi.webp)

1. Bấm vào ô đầu, bấm **🎙 Đọc số**, cho phép micro (trang phải mở qua **https**; cần mạng).
2. Đọc số: “một trăm hai mươi lăm phẩy ba”, “không phẩy không bốn”, “2 phẩy 5”, “4500 mê ga” (đơn vị đọc kèm được bỏ).
3. Tích **Liên tục** để tự xuống ô dưới. Lệnh: **bỏ qua**, **lùi**, **xóa**, **dừng**.
4. **Biết đã nhập xong:** một tiếng **bíp cao**, rung ngắn (Android), ô **nháy xanh**; không hiểu: **hai tiếng bíp thấp**. Dòng **Nghe: “…” → giá trị** cho biết app hiểu thành số nào.
5. Tích **Đọc lại**: máy đọc “tên ô: số” (vd “R60: 4500”), micro tạm dừng khi máy nói.

## `HT` Nhập hiện trường

[Mở trang →](#app:field)

![Trang Nhập hiện trường trên điện thoại: một ô lớn, nút Trước / Đọc số / Tiếp, bản đồ ô](img/07-hien-truong.webp)

Một ô lớn mỗi lần, dùng một tay ngoài hiện trường. Mở từ menu hoặc nút **📱 Nhập từng ô** ở đầu hạng mục (màn hình nhỏ).

1. Bấm nút hạng mục ở dải nút đầu trang. Mỗi nút ghi số ô đã nhập / tổng (xanh khi đủ). Hạng mục không có ô số (ngoại quan, tổ đấu dây, OLTC, ngắn mạch) hiện mờ, ghi **trang đầy đủ ›**, bấm là mở trang của hạng mục đó. Chọn **Bảng** để nhập riêng một bảng. Trang này chỉ có ô số cần nhập (ô tự tính, ô chữ nhập ở trang đầy đủ).
2. Gõ số → phím **Tiếp** / **Enter** sang ô kế; **◀ Trước** để lùi. Nhập đủ hạng mục (đang xem tất cả bảng) thì **Tiếp** tự sang hạng mục kế.
3. Dưới ô: đánh giá ngay (Đạt / ✕ / !, giá trị quy đổi, giới hạn) và tiến độ *x/y ô*.
4. **🎙 Đọc số**: đọc liên tục, tự sang ô kế, bàn phím ảo tự ẩn.
5. **Ô trống kế tiếp**; **Bản đồ ô** — chạm số để nhảy; **Thứ tự** theo hàng / theo cột (bảng theo pha: hết pha A rồi pha B).

## `0` Mục 0: Thông tin chung và cấu hình

Trình khởi tạo 4 bước, mở bằng `KT` ở bước **3 · Khởi tạo lần thí nghiệm** trên thanh bên, nút **Mới**, hoặc bấm thanh thông tin biên bản (dòng “Máy biến áp · S/N … · ngày …” trên cùng). Mục `0` ở thanh bên là Mô hình 3D MBA.

![Bước ① Thiết bị: chọn Trạm → Ngăn → Thiết bị, cấu hình MBA, số chế tạo, test report](img/02-khoi-tao.webp)

1. **Thiết bị** — đã đăng nhập: chọn **Trạm → Ngăn → Thiết bị** (tổ 3 máy 1 pha: chọn **Pha** hoặc **Cả tổ A+B+C**); thiết bị mới: **＋ Thiết bị mới trong ngăn này**. Chưa đăng nhập: chọn cấu hình, nhập số chế tạo. **Nhập Test Report (.xlsx)…** nạp file xuất xưởng.
2. **Thông số kỹ thuật** — app tự điền theo thứ tự: CSDL → test report → BBTN gần nhất → nhập tay. Ô tự điền tô vàng, ô thiếu tô đỏ. Có **Nhập ảnh nameplate…** (OCR). Chọn thiết bị từ CSDL thì app điền luôn **sứ xuyên** của máy (kiểu loại, hãng, số chế tạo theo vị trí 1.1 / 2.1 / N / 3.1 / 3.2; thiếu thì lấy BBTN gần nhất) và **chỉ danh biến dòng chân sứ**, số cuộn thứ cấp của BBTN gần nhất.
3. **Lần thí nghiệm** — lý do, ngày, nhiệt độ, độ ẩm; hạng mục thực hiện. *Sau sửa chữa/đại tu*: chọn có lấy số liệu lần này làm **giá trị khởi đầu mới** không (có lọc sấy dầu: cách điện cuộn dây; thay cuộn dây: mọi số liệu).
4. **Mẫu & cấu hình** — template BBTN, file xuất xưởng, phạm vi xuất, phụ lục, nhãn nấc, cách đo cuộn cao áp (A-N / A-Am), OLTC ở cuộn nào, số cuộn thứ cấp TI chân sứ. **Bắt đầu nhập số liệu →**.

![Bước ② Thông số kỹ thuật: ô tự điền, nút Điền lại từ CSDL / test report, Nhập ảnh nameplate](img/03-thong-so.webp)

### Mẫu BBTN và số mục

- **Tổ 3 máy 1 pha** (thường 500 kV): mẫu theo pha **A / B / C** (một máy một BBTN; nhập S/N máy pha B, C để so giữa các pha) hoặc mẫu chung **3P**. Ở mẫu theo pha, bảng sứ và biến dòng chân sứ là của **máy đang lập**; sứ hạ áp có hai sứ **3.1, 3.2** (cột a, b). Mẫu **3P** xuất được **một BBTN chung** hoặc **tách BBTN riêng theo pha** (Mẫu & cấu hình → Phạm vi xuất BBTN; nhiều pha tải thành ZIP); khi tách, chọn **Số vòng quay OLTC trong BBTN từng pha**: cả hai chiều / chỉ tăng nấc / chỉ giảm nấc — áp chung cho 3 pha. BBTN từng pha giữ %Uđm không tải, mã hiệu / Uđm / Iđm / nhiệt độ từng sứ (hàng chèn thêm) và hệ số K riêng của sứ trung tính; không có R180 / R360 (mẫu theo pha chỉ R15, R60, R600). **MBA 3 pha 110–220 kV**: một S/N, một BBTN.
- Lý do *Sau lắp đặt*, *Sau sửa chữa/đại tu* dùng ngưỡng "MBA mới" của QĐ 1901; các lần khác dùng ngưỡng máy đã vận hành.

| Hạng mục | Mẫu theo pha, 110 | Mẫu 3P |
|---|---:|---:|
| Kiểm tra bên ngoài · Không tải · Cách điện · Tổ đấu dây · Sứ | 1 · 2 · 3 · 4 · 5 | 1 · 2 · 3 · 4 · 5 |
| tgδ cuộn dây · R một chiều · Tỷ số biến | 6 · 7 · 8 | 7 · 8 · 9 |
| OLTC · Độ ẩm · TI chân sứ · Ngắn mạch | 9 · 10 · 11 · 12 | 11 · 10 · 13 · 14 |

## `XX` Số liệu xuất xưởng

[Mở trang →](#app:factory)

![Trang Số liệu xuất xưởng: cây Trạm → Ngăn → Thiết bị bên trái, danh sách lần FAT bên phải](img/08-xuat-xuong.webp)

Số liệu xuất xưởng (FAT) lưu CSDL là **giá trị khởi đầu** để so sánh và xem xu hướng.

1. Cây **Trạm → Ngăn → Thiết bị → Số chế tạo** (cả sứ); ô **Tìm** không cần gõ dấu. Bấm nút trên cây để lọc.
2. **Nhập test report (.xlsx)…** (thanh công cụ hoặc chuột phải thiết bị) → chọn máy, trạm / ngăn → **Lưu**. File không ghi ngày: nhập tay.
   - **Hai dạng file:** tổ 3 máy 1 pha (cột *Máy 1 / 2 / 3 (số chế tạo)*, vd MBA 500 kV) và **MBA 3 pha chung một vỏ** (một số chế tạo, cột *Pha A / B / C*, tiêu đề "… (3 PHA)", vd MBA 220 kV tự ngẫu). Với máy 3 pha, app đọc theo từng pha: tỷ số HV-MV theo nấc (điện áp nấc ghi V như "247500/√3" được đổi sang kV), HV-LV, MV-LV; R một chiều SER / COM / LV (quy về 75 °C theo công thức đầu sheet); sứ theo vị trí và pha; BCT theo phía và pha (đầu ra "A1S1 - A1S2" hiểu là 1S1-1S2 của pha A). Cách điện, Kht, PI, tgδ, C cuộn dây theo sơ đồ đo (bảng R15…R600 không có tiêu đề cột: các cột theo thứ tự bảng tgδ); P0 / I0 theo mức điện áp; Uk, Pk ngắn mạch theo cặp cuộn · nấc (cặp HV-LV, MV-LV đo ở công suất nhỏ: Uk lấy giá trị **quy đổi về công suất định mức**, vd 250 MVA, ghi trong ngoặc ở cột "%IZ ở 75°C"). Biên bản MBA 110–220 kV so mỗi pha với số liệu xuất xưởng của đúng pha đó (tỷ số HV:LV theo nấc và MV:LV: dòng đánh giá ghi Kđm, tỷ số **XX đo** và **sai số XX** của pha đó, kèm độ chênh với sai số xuất xưởng); lưu CSDL giữ số liệu theo pha A, B, C của cùng số chế tạo.
3. **Chuột phải** một dòng: Xem số liệu · Sửa giá trị đo · Sửa số chế tạo · Gán / đổi trạm – ngăn · Dùng cho biên bản đang lập · Tải file · Xóa (Admin).
   - **Dùng cho biên bản đang lập**: tải file test report gốc; lần nhập không còn file gốc thì app **dựng lại từ số liệu đã lưu** của các máy cùng lần nhập (cùng ngày, số report) — đủ để so R một chiều, tỷ số HV:MV, MV:LV, HV:LV (test report 3 pha nạp từ bản này trở đi), cách điện, tgδ, sứ, BCT; thiếu điện áp nấc, thông số chịu đựng sứ, tổn hao ngắn mạch. Test report 3 pha đã lưu CSDL trước đây chưa có tỷ số HV:LV — nạp lại file gốc rồi lưu CSDL để bổ sung. Mở biên bản (đã đăng nhập) mà máy chưa có số liệu xuất xưởng trên máy thì app **tự nạp** lần test report mới nhất trong CSDL; số liệu được lưu tạm trên máy để dùng khi mất mạng.
4. Chuột phải **ngăn**: *Khai tổ máy 3 pha* (thay máy một pha có ngày). Chuột phải **máy chính**: *Lịch sử vị trí lắp đặt*. Chuột phải **sứ / OLTC / TI**: *Thay … này*.
   - **Nhiệt độ đo xuất xưởng**: test report không ghi nhiệt độ đo R một chiều hoặc nhiệt độ đo cách điện thì sau khi nhập file app báo thiếu và hiện khung **Nhiệt độ đo xuất xưởng** (trang XX, dưới file trên máy; và mục 0 khi file đang dùng): nhập °C cho từng số chế tạo. Nhiệt độ R một chiều dùng để quy R xuất xưởng về 75 °C (R75 = R·(K+75)/(K+t)); nhiệt độ cách điện dùng quy R60, tgδ xuất xưởng về 20 °C. Số nhập lưu cùng file trên máy, áp dụng ngay; muốn dùng cho lần sau trên máy khác thì **Lưu số liệu XX vào CSDL**. Test report có ghi nhiệt độ thì khung không hiện. tgδ, C cuộn dây quy đổi theo nhiệt độ ghi ở bảng tgδ (nếu có), không thì theo nhiệt độ đo cách điện.

5. **Nhập test report sứ (.xlsx)…**: C1, tgδ sứ xuất xưởng làm giá trị khởi đầu cho xu hướng sứ.

> **Thiết bị chưa vận hành:** nhập test report trước, lưu CSDL. Khi lắp đặt xong, khởi tạo BBTN và chọn thiết bị — app tự lấy thông số và số liệu xuất xưởng.

## `NB` Nhập BBTN cũ

[Mở trang →](#app:importReport)

![Trang Nhập BBTN cũ: chọn nhiều file hoặc cả thư mục](img/09-nhap-bbtn-cu.webp)

1. **Chọn file BBTN…** hoặc **Chọn cả thư mục…** (.docx mẫu PTC3/BM.01, .pdf có chữ, .pdf scan — OCR ngay trên máy).
2. Kiểm tra số chế tạo, ngày, **lý do** (lần *Sau lắp đặt* ghi **khởi đầu**), số biên bản, số ô số liệu.
   Cột **Trạm / ngăn**: app gợi ý ngăn theo tên trạm và vị trí lắp đặt ghi trên BBTN (vd "Máy biến áp AT1" → ngăn AT1); chọn lại nếu sai. Lưu CSDL sẽ gắn thiết bị vào ngăn này để lần sau chọn được ở bước ① (Trạm → Ngăn → Thiết bị). Thiết bị đã gắn ngăn thì giữ nguyên.
3. **Trùng** số chế tạo + ngày với CSDL hoặc file khác trong lô: không tự lưu — chọn **Ghi đè** hoặc **Lưu thành lần mới**.
4. PDF: **Soát cạnh PDF** (bản gốc bên trái, biểu mẫu bên phải) → nhập / sửa số liệu → **Đã soát** → **Lưu CSDL**.
5. **BBTN cũ theo pha (máy 1 pha 500 kV, PDF):** app nhận ra pha của máy ("Vị trí lắp đặt … (Pha A)"), đọc các bảng đã xóa bớt cột theo nhãn tiêu đề (cao áp "A", trung áp "Am | N", hạ áp "3.1 | 3.2", BCT "Pha A"), thông số kỹ thuật MBA và mọi sứ xuyên. Khi lưu CSDL, sứ được lưu thành thiết bị con của máy (vị trí, kiểu loại, hãng, loại cách điện) để lần sau tự nạp.
6. **Số liệu xuất xưởng:** app chỉ so sánh với test report của **đúng số chế tạo** của biên bản (file trên máy, hoặc tự tìm trong CSDL theo số chế tạo); không dùng test report của máy khác dù cùng chủng loại. Máy chưa có test report: tích **Chưa có số liệu xuất xưởng** ở dòng của file (hoặc ở *Thông tin chung → Mẫu & cấu hình*) — app không so với XX, không tìm trong CSDL; giá trị khởi đầu lấy theo lần sau lắp đặt / lần trước.

## `0` Mô hình 3D MBA

[Mở trang →](#app:model3d)

![Mô hình 3D: bộ phận tô màu theo kết quả, danh sách hạng mục theo bộ phận](img/16-mo-hinh-3d.webp)

Kéo để xoay, cuộn / chụm để thu phóng; bộ phận tô màu theo kết quả. Bấm bộ phận để mở hạng mục.

- Sứ bố trí như trên nắp máy: **HV** A, B, C dọc mép sau, **N** cuối mép sau bên phải; **MV** Am, Bm, Cm hàng giữa; **LV** a, b, c ở đầu trái.
- **Bấm một sứ** (hoặc nút pha A · Am · N · a… trong danh sách bên phải) → mở mục 5 ở bước Nhập số liệu, con trỏ đặt sẵn vào ô tgδ C1 của pha đó. Gạch dưới nút pha có màu theo kết quả của sứ đó.
- Mẫu 3 máy 1 pha: sứ N chung cho N của từng máy — bấm vào sẽ hiện danh sách máy A / B / C để chọn.

## Các hạng mục thí nghiệm

Mỗi hạng mục có đủ 4 bước; phần dưới chỉ ghi điều riêng. Ngưỡng chi tiết xem bước **Đánh giá** hoặc trang [Bộ tiêu chí](#tc-bo-tieu-chi-danh-gia); trình tự đo xem bước **Hướng dẫn đo**.

![Bước Hướng dẫn đo mục 6: mục đích, điều kiện, bảng sơ đồ đo, khung hình sơ đồ đấu dây](img/06-huong-dan-do.webp)

![Bước Đánh giá: bảng so sánh, căn cứ QĐ 1901 và tiêu chuẩn dẫn chiếu](img/05-danh-gia.webp)

## `1` Mục 1: Kiểm tra bên ngoài

[Mở →](#app:visual) Ghi tình trạng vỏ, sứ, dầu, phụ kiện; chọn **Đạt / Không đạt**. Căn cứ Điều 9 Bảng 1.

## `2` Mục 2: Dòng điện và tổn hao không tải

[Mở →](#app:noload) Nhập U, I0, P0 theo phép đo (điện áp thấp trên cuộn hạ / cao áp, điện áp định mức). Bảng điện áp định mức: nhập **U rms** và **Pm** (đọc từ file hoặc nhập tay) → app tự tính **P0 = Pm(1+d)**, d = (U′−U)/U′ (Điều 34). Ô **U′ mean** để trống thì app gợi ý U′ = U rms (sóng sin, d = 0, P0 = Pm); nhập số đọc U′ mean thực tế thì P0 tính lại. P0 hiển thị cùng số chữ số thập phân với Pm. App tính I0 %, P0 hiệu chỉnh và so sánh giữa pha biên (Điều 34). Đo **trước** R một chiều và cách điện.

## `3` Mục 3: Điện trở cách điện

[Mở →](#app:ir)

- Nhập **nhiệt độ đo**, R15, R60, R600, lõi / gông từ. App quy R60 về 20 °C (K1), tính Kht, PI, so Bảng 5 / xuất xưởng. Có R60 xuất xưởng cùng sơ đồ đo (Test Report): dòng **R60@20 so với xuất xưởng** quy cả hai về 20 °C, % lệch hiện dưới ô R60; giảm quá 30 % → *Cần xem xét* kèm hướng xử lý (Điều 9 mục 4, Điều 29 mục 3). So với các lần thí nghiệm trước: dòng xu hướng dưới ô (cần đăng nhập CSDL).
- **Số liệu xuất xưởng dùng để so sánh** (khung đầu mục điện trở cách điện và tgδ cuộn dây): mỗi máy một bảng R60, Kht, PI (hoặc tgδ, C) theo Test Report — ô trống lấy số Test Report (số mờ), nhập số để sửa / bổ sung. Ô **Nhiệt độ đo XX (°C)** dùng để quy R60, tgδ xuất xưởng về 20 °C trước khi so (Test Report không ghi nhiệt độ thì nhập ở đây; chưa nhập thì app coi R60 xuất xưởng là giá trị ở 20 °C và ghi rõ trong dòng đánh giá; R60 đo hiện trường luôn quy về 20 °C theo nhiệt độ đo trước khi so). % lệch so với xuất xưởng và biểu đồ xu hướng các lần trước hiện dưới ô R60 của bảng **Quy đổi về 20 °C** (so sánh trên giá trị đã quy đổi). Số nhập tay lưu cùng biên bản; nút **Lưu số liệu XX vào CSDL…** (cần quyền ghi; bấm xong luôn có thông báo kết quả, khung ghi lại thời điểm lưu) ghi lại lần nhập Test Report của máy đó trong CSDL bằng Test Report đang dùng cộng số đã sửa và nhiệt độ — các lần thí nghiệm sau dùng được ngay.
- **Rê chuột vào ô** (cả bảng quy đổi 20 °C): hiện số liệu xuất xưởng cùng sơ đồ đo của máy đó — R60, Kht, PI, tiêu chí ghi trong Test Report; Test Report có nhiệt độ đo thì kèm R60 xuất xưởng quy về nhiệt độ đo hiện trường và về 20 °C để đối chiếu.
- **Mẫu chung 3 pha — Nhập file Excel điện trở cách điện (.xlsx)…**: bảng của đơn vị, mỗi máy một khối “+ PHA A: (N0: số chế tạo)”, nhiệt độ đo, R15″–R600″, Kht, KpI, điện áp đo. App điền nhiệt độ, R15″–R600″, điện áp đo của đủ 6 đối tượng đo cuộn dây (kể cả “Cao, trung ~ Vỏ”, “Hạ ~ Vỏ”) và 3 hàng lõi từ – gông từ. Kht, PI, bảng quy đổi về 20 °C app tự tính. Xuất BBTN: template 3 pha cũ chưa có 2 hàng “Cao, trung / Vỏ”, “Hạ / Vỏ” thì app tự chèn vào bảng đo và bảng quy đổi của từng pha. Báo trước khi ghi đè ô đã có số liệu hoặc khi số chế tạo trong file khác mục 0; hoàn tác được.
- **So với lịch sử đo:** đã đăng nhập, app tải các lần đo trước của máy; mỗi đại lượng có dòng "Xu hướng …" so với **giá trị khởi đầu** (sau sửa chữa → xuất xưởng → sau lắp đặt → lần sớm nhất) và lần trước. Vượt tiêu chí: khung cảnh báo đỏ đầu mục kèm hướng xử lý. Áp dụng cho R60, tgδ, điện dung cuộn dây, C1 / tgδ sứ, P0. Dòng xu hướng liệt kê **từng lần đo trước** có cùng đại lượng và sơ đồ đo (cũ → mới): loại lần đo (xuất xưởng, sau lắp đặt, định kỳ, sau sửa chữa…), ngày, giá trị (R60, tgδ đã quy về 20 °C) và **% tăng / giảm** của lần này so với lần đó; ghi “khởi đầu” ở mốc giá trị khởi đầu, “lần trước” ở lần gần nhất. Sơ đồ đo chưa có xuất xưởng / sau lắp đặt thì mốc khởi đầu là **lần sớm nhất cùng sơ đồ** (vd định kỳ 2023). Rê chuột vào ô xu hướng dưới ô nhập cũng xem được danh sách này.

  **Để so được với mọi lần:** cùng số chế tạo; cùng sơ đồ đo (test report “HV/MV ~ LV” được hiểu là hàng **Hạ ~ Cao, Trung**; hàng Cao, Trung ~ Vỏ và Hạ ~ Vỏ thường không có trong test report nên chỉ so với các lần hiện trường); mỗi lần có **nhiệt độ đo** để quy về 20 °C; lần xuất xưởng phải được **lưu CSDL** (Lưu số liệu XX vào CSDL — lưu lại nếu đã lưu trước bản này để thêm sơ đồ Hạ ~ Cao, Trung, tgδ, C); lõi / gông từ chỉ so được khi các lần hiện trường có nhập R60 lõi, gông.
- Ô có **Dự báo ⚠ tháng/năm**: xu hướng có ý nghĩa thống kê, dự kiến chạm ngưỡng trong 3 năm.

## `4` Mục 4: Kiểm tra tổ đấu dây

[Mở →](#app:vector) Nhập tổ đấu dây đo được; app đối chiếu nameplate (Điều 32).

## `5` Mục 5: Sứ đầu vào

[Mở →](#app:bushing)

- Chọn phía, loại cách điện (OIP, RIP…), **Đã lắp / Chưa lắp**, nhiệt độ; nhập C1, tgδ1, C2, tgδ2 và thử AC (nếu có).
- **Số chế tạo sứ tự điền theo test report xuất xưởng**: khi chọn file xuất xưởng dùng đối chiếu (bước ④ Mẫu & cấu hình), hoặc khi nhập số chế tạo máy có trong file đó, app điền số chế tạo của từng sứ theo máy và vị trí đầu sứ (1.1, 2.1, 2, 3.1, 3.2) — mọi mẫu BBTN, kể cả mẫu chung 3 pha (từng máy A/B/C). Test report có bảng **thông số chịu đựng điện áp của sứ theo chứng chỉ** (Mã hiệu sứ (Type), Serial No., Um, Ir) thì app điền thêm **Kiểu loại** (mẫu 3 pha: cả ô **Mã hiệu**), **Dòng điện định mức** (mẫu 3 pha) và lấy **Ur = Um** theo chứng chỉ, tra theo S/N sứ. Hai bảng của test report ghi S/N khác nhau ở cùng vị trí thì app báo lệch, điền S/N theo bảng C1, tanδ và để trống kiểu loại / dòng định mức ở vị trí đó — kiểm tra nameplate rồi nhập. Chỉ điền ô trống; ô đã nhập tay giữ nguyên; đổi file xuất xưởng thì các ô app đã tự điền được cập nhật. Ô tự điền tô nền — đối chiếu nameplate thực tế. Hãng sản xuất không có trong test report: nhập tay (hoặc lấy từ CSDL / BBTN gần nhất khi bấm **Điền lại từ CSDL / test report**).
- **Nhập file Doble M4000 (.txt)…** (mục 2, mục 5 và mục 6): file .txt xuất từ máy (Clipboard), một file có cả cuộn dây và sứ của các pha. App ghép theo đề mục trong file (“DAY QUAN”, “SU”, “Pha A/B/C”): cuộn dây theo tên và sơ đồ đo (CH GAR → Cao, Trung ~ Vỏ; CHT UST → Hạ ~ Cao, Trung; CH+CHT GND → Cao, Trung ~ Hạ, Vỏ; CT GAR → Hạ ~ Vỏ; CT+CTH GND → Hạ ~ Cao, Trung, Vỏ; CH+CT GND → Cao, Trung, Hạ ~ Vỏ), sứ theo tên (500 → HV, 220 → MV, N → trung tính, 35.1 / 35.2 → hạ áp) và C1 / C2. Hộp thoại cho xem từng phép đo, sửa ô đích hoặc bỏ chọn trước khi điền; mặc định **chọn tất cả** phép đo có ô đích, có nút **Chọn tất cả / Bỏ chọn tất cả** và ô chọn ở tiêu đề bảng mỗi file; đo lặp cùng một ô điền lần chọn sau cùng (bỏ chọn lần sau để dùng lần trước); tên bị cắt (“35”, “N-”) được đoán và ghi chú. tgδ lấy **%PF đo** (chưa hiệu chỉnh), app tự quy đổi về 20 °C; ghi kèm C (pF), U đo, sơ đồ đo; nhiệt độ dầu trong file ghi vào ô nhiệt độ còn trống. Mẫu theo pha chỉ lấy pha của biên bản. **Không tải** (dòng đơn vị H, “khong tai pha X”): mỗi pha lần đo điện áp thấp (vd 380 V; đo lặp lấy lần sau) → lần 1, điện áp cao nhất (vd 2 kV, 10 kV) → lần 2; ghi U rms, I0 (A), Pm (kW); %Uđm = U / Uđm hạ áp (Uđm hạ áp = S hạ áp / I hạ áp ở mục 0); I0 % app tự tính; U'mean Doble không đo nên để trống — app lấy U′ = U rms (nguồn sin, d = 0) và tự tính P0; nhập U'mean thực tế thì P0 tính lại. Lần đo dưới Uđm không so với P0, I0 xuất xưởng tại Uđm; so với **số liệu xuất xưởng / khởi đầu ở cùng điện áp đo** nhập ở các cột “U XX cùng mức”, “I0 XX”, “P0 XX” của bảng không tải (test report thường chỉ có số liệu tại 100 % Ur — QĐ 1901 Bảng 1 ghi chú c: đo theo biên bản xuất xưởng ở điện áp thấp): ΔP0 % theo ±10 % (MBA 1 pha ≥110 kV sau lắp đặt / sửa chữa) hoặc ±15 % (vận hành) giá trị khởi đầu — Điều 34 mục 3; ΔI0 % ≤ +30 % số liệu NSX (tham khảo). Các cột này chỉ dùng trong app, không xuất BBTN. **Tự so với test report:** khi file xuất xưởng ghi P0 / I0 không tải theo mức điện áp (nhãn có “(100% Ur)”, “(90% Ur)”, “(10 kV)”, “(380 V)”…; bảng tổng quan không ghi mức coi là 100 % Ur), lần đo có U rms hoặc %Uđm **cùng mức** (U lệch ≤ 5 %) được tự so: ΔP0 %, ΔI0 % (theo A hoặc % tùy test report) hiện ở cột ΔP0, ΔI0 và có đánh giá đạt / không đạt như trên; tại Uđm I0 % so với I0 test report (không có mới dùng I0 nameplate). Mục 2 ghi các mức điện áp test report có cho từng pha. Số nhập tay ở cột “XX cùng mức” được ưu tiên. Chưa có P0 (thiếu U rms) thì so **Pm** đo với xuất xưởng, ghi rõ là Pm; I0 so theo A (I0 đo) hoặc theo % khi test report chỉ cho % (cần S, I hạ áp ở mục 0). Chưa tính được %Uđm mà U đo trùng một mức kV của test report thì ghi “đo ở … kV”. Không có mức trùng và chưa nhập tay thì lần đo chỉ ghi nhận làm giá trị khởi đầu; U lệch hơn 5 % (đến 25 %, vd đo 380 V mà test report chỉ có 420 V) thì vẫn ghép mức kV gần nhất, tính ΔP0, ΔI0 **để tham khảo** (không kết luận đạt / không đạt) và ghi rõ U lệch bao nhiêu %; xa hơn 25 % thì không ghép, chỉ ghi chú mức gần nhất. **MBA 3 pha 110–220 kV, đo ở điện áp thấp (vd 380 V) theo cặp pha** (bảng 2.1 cuộn hạ áp, 2.2 cuộn cao/trung áp): test report ghi Po, Io theo cặp pha và cuộn (vd “Tổn hao không tải Po (380 V) cuộn hạ áp, nguồn bc”) → mỗi cặp pha tự tính ΔPo, ΔIo (cột ΔPo, ΔIo; cột “Po XX”, “Io XX” để nhập tay khi test report không có) và đánh giá theo Điều 34 mục 3: Po lệch ≤ ±5 % giá trị xuất xưởng (sau lắp đặt / sửa chữa), ≤ ±15 % giá trị khởi đầu (vận hành); Io không vượt quá +30 % số liệu NSX; kèm tiêu chí lệch giữa hai cặp pha biên ab–bc ≤ 5 % như trước.
- **Cách quy đổi về 20 °C**: bảng QĐ 1901, HD hãng (Hitachi RIP) hoặc nhập K — bảng hệ số ở trang [Hệ số quy đổi sứ](#k-he-so-quy-doi-su).
- Mẫu chung 3 pha: **Kiểu loại** sứ nhập riêng từng pha A/B/C. Template gộp một ô cho 3 pha: 3 pha giống nhau thì BBTN ghi một ô gộp, khác nhau thì app tách ô, mỗi pha một ô.
- **Thêm file .xlsx…** nạp test report sứ (gộp theo S/N sứ) để so với hãng. Sứ Hitachi, lý do **Sau lắp đặt**: C2 và tanδ C2 không đánh giá — chỉ hiện độ lệch so với test report để tham khảo, lưu làm giá trị tham chiếu trong vận hành; kết luận sứ theo C1, tanδ1. Các lần thí nghiệm khác (vận hành, sửa chữa) vẫn đánh giá đủ 4 chỉ tiêu theo Bảng 15.
- **Đề mục cột sửa được** (ô ở hàng tiêu đề bảng): vd hạ áp **3.1 / 3.2** hoặc **LV1 / LV2**. Bảng quy đổi 20 °C, bảng thử AC và BBTN xuất ra dùng cùng nhãn. Để trống để về nhãn mặc định.
- Mẫu theo pha: cột a, b của bảng hạ áp là hai sứ 3.1, 3.2 của máy; cột c dự phòng.

## `6` Mục 6: Tgδ và điện dung cuộn dây

[Mở →](#app:wtgd)

- Nhập nhiệt độ, tgδ, C, điện áp, sơ đồ đo. App quy tgδ về 20 °C bằng K2 (Bảng 47).
- **tgδ20 ≤ 1 %**: Đạt, không cần so giá trị khởi đầu. **> 1 %**: tăng ≤ 30 % so với khởi đầu; không có khởi đầu thì tham khảo **Bảng 46** (quy về cột gần nhất bằng K2).

> **Lưu ý:** ghi chú sau Bảng 47 QĐ 1901 in "÷ K1" là nhầm — đúng là **K2**; app luôn dùng K2.

## `7` Mục 7: Điện trở một chiều

[Mở →](#app:dcr)

- Mỗi cuộn dây (cao, trung, hạ áp) có ô **Nhiệt độ chung cuộn … (°C)** và ô **Nhiệt độ đo** riêng cho từng pha (A-N, B-N, C-N…) — mỗi pha đo vào thời điểm khác nhau. Pha để trống thì dùng nhiệt độ chung của cuộn. Nhập R theo nấc, pha.
- Ô **Quy đổi R về nhiệt độ (°C)** ở đầu mục: mặc định 75; nhập nhiệt độ khác (vd 20) thì cột quy đổi, BBTN đổi theo.
- Cột **… @75 °C** (nền xám, tự tính; tên cột theo nhiệt độ quy đổi đã chọn) ngay sau mỗi cột pha: R_T = R·(235 + T)/(235 + t), t là nhiệt độ của pha đó (hoặc nhiệt độ chung của cuộn). BBTN Word ghi giá trị quy đổi này vào bảng R một chiều và ghi **nhiệt độ quy đổi**: mẫu theo pha “t = 28 oC, quy đổi về 75 oC”, mẫu 3 pha đề mục “… qui đổi về 75 oC”.
- So sánh với xuất xưởng vẫn quy về nhiệt độ của số liệu xuất xưởng; CSDL lưu giá trị chuẩn @75 °C.
- Mẫu 3 máy 1 pha: ô pha và ô chung đều trống thì lấy nhiệt độ đo của máy pha đó.
- Dòng “t = … oC” của BBTN ghi nhiệt độ chung của cuộn; chưa nhập nhiệt độ chung thì ghi các nhiệt độ pha, vd “22; 30; 41”. Pha thiếu nhiệt độ: ô đó không ghi vào BBTN (báo trong danh sách ô chưa ghi).
- Độ lệch giữa các pha ΔR(A,B,C) tính trên giá trị đã quy về 75 °C.
- Nhập BBTN cũ (NB): số trong bảng được hiểu là R đã quy đổi về nhiệt độ ghi trên biên bản (“quy đổi về … oC”, không ghi → 75 °C); app lấy lại nhiệt độ quy đổi đó và đổi về giá trị đo theo nhiệt độ đo; không có nhiệt độ đo thì coi là giá trị quy đổi và cảnh báo.
- App tính ΔR giữa pha, so xuất xưởng (≤ 2 %).
- Nấc trung gian **9b, 9c** chạy bypass khi chuyển nấc (vận hành dùng 9a) nên không có trong bảng R một chiều; nấc 9a so với nấc 9A xuất xưởng. Hàng 9b, 9c trong BBTN để trống.
- **Nhập file Haefely 2293…** (CSV / BIN): chọn pha, nấc, có quy đổi nhiệt độ hay không.
  File đo MBA 3 pha (một file có A-N, B-N, C-N) được tách thành từng pha theo đấu nối; tỷ số biến tách theo cặp cuộn (HV/LV, HV/TV).
- **BBTN riêng máy pha A / B / C**: **Bổ sung số liệu pha … từ CSDL** lấy lần đo **cùng đợt** (≤ 30 ngày, sửa được) của 2 máy còn lại để so giữa các pha; ô bổ sung không ghi vào lần thí nghiệm này.

## `8` Mục 8: Tỷ số biến

[Mở →](#app:ratio) Nhập tỷ số theo nấc, pha, cặp cuộn; app tính ΔK so nameplate và giữa các pha (≤ 0,5 %). Có nạp Haefely 2293 và bổ sung pha từ CSDL như mục 7.

## `9` Mục 9: OLTC

[Mở →](#app:oltc) Nhập kiểu, dải nấc; **nạp file chụp sóng Haefely 2293** để vẽ dạng sóng (đưa vào phụ lục). Đánh giá theo hướng dẫn nhà sản xuất (Điều 37). Ô **Nấc chụp sóng đưa vào phụ lục** chọn lần chuyển nấc in vào phụ lục BBTN và tệp phụ lục riêng: ghi các khoảng như `1-2, 8-9, 16-17` → lấy cả tăng (1→2) và giảm nấc (2→1) trong mỗi khoảng; nấc 9a / 9b / 9c tính là nấc 9 (khoảng 8-9 gồm 8→9a, 9a→9b, 9b→9c và chiều ngược lại); một số như `5` lấy các lần chuyển nấc đi hoặc đến nấc 5. Để trống: in tất cả. Bảng số liệu trong phụ lục cũng chỉ còn các lần đã chọn; trên màn hình vẫn hiện đủ (dòng không chọn tô mờ), cảnh báo bất thường vẫn xét mọi lần chuyển nấc.

## `10` Mục 10: Độ ẩm cách điện cứng

[Mở →](#app:moisture) Nhập % ẩm (FDS / PDC). < 2,2 % khô; 2,2–3,7 % trung bình; 3,7–4,8 % ẩm; > 4,8 % ẩm cao (Điều 28).

**Đồ thị DFR cách điện cuộn dây** (cuối mục): **Nạp file .xlsx / .csv…** / **Nạp cả thư mục…** file DIRANA — **Excel** xuất từ Primary Test Manager (mỗi phép đo một sheet: Measurement profile H-T / H-L / L-T → CHT / CHL / CLT; có sẵn độ ẩm cellulose, phân loại, độ dẫn dầu, C và tgδ tại 50 Hz; ô độ ẩm của mục tự điền khi còn trống, trừ khi DIRANA ghi 0 % hoặc phép đo chưa quét tới tần số dừng — khi đó phụ lục ghi chú “chỉ tham khảo”) hoặc **CSV** (cả bản 4.x). MBA 3 cuộn dây: **CHL**, **CLT**; MBA tự ngẫu (tổ 3 máy 1 pha rời, 3 pha chung vỏ): **CHT**. Loại cách điện nhận theo tên phép đo; pha nhận theo tên phép đo / tên file (vd `CHT_A`, `AT1_pha_B.csv`), BBTN theo pha lấy pha của mẫu, MBA 3 pha chung ghi “3 pha”; sửa được ở cột Cách điện / Pha. File xuất từ DIRANA 4.10 chỉ ghi pha ở tên phép đo (vd `PHA C`) và kiểu đối tượng MBA tự ngẫu → tự nhận CHT, đúng pha. Excel kiểu `Cachdienran.xlsx` (sheet “PHA A”, “PHA A_L4”, “PHA B”…) nhận pha cả khi tên có hậu tố; cùng pha đo nhiều lần thì chọn lần muộn nhất (đổi ở cột Dùng). File chỉ có phép đo sứ xuyên (profile “Spare bushing”) bị bỏ qua, kèm nhắc nạp ở phụ lục DFR sứ. Có phép đo nào thì vẽ đồ thị tgδ theo tần số (trục log, dải tần theo số liệu, vd 10 µHz – 1 kHz) phép đo đó; nhiều pha thì có thêm đồ thị **xếp chồng các pha** để so sánh. Bảng tại **tần số con trỏ 50 Hz**: độ ẩm (%), phân loại (Điều 28), độ dẫn dầu (pS/m), tgδ (%), C (nF), |Z| (kΩ). tgδ, C, |Z| đọc trên đường đo (|Z| = 1/(2πf·√(C′² + C″²))); **độ ẩm, độ dẫn dầu** là kết quả phân tích của phần mềm DIRANA, file CSV không có → nhập tay trong bảng (độ ẩm ghi chung với ô độ ẩm của mục). Bảng và đồ thị đính kèm phụ lục BBTN, ghi rõ pha. Chỉ trình bày số liệu, không đánh giá đạt / không đạt. BBTN tách từng pha chỉ kèm đồ thị của pha đó.

## `11` Mục 11: Biến dòng chân sứ

[Mở →](#app:bct)

- Nhập cách điện, cực tính, tỷ số, R một chiều, đặc tính V-A theo phía, pha, lõi.
- **Chỉ danh sửa được**: đề mục cột (vd "Pha A" → "CT 1.1", dùng chung các bảng cùng phía) và nhãn hàng (cuộn thứ cấp, đầu phân dòng vd "1S1-1S2"). BBTN xuất ra ghi đúng chỉ danh đã sửa.
- **Phụ lục BCT theo mẫu của đơn vị** (mẫu chung 3 pha, “Số liệu BCT trong BBTN” = đính kèm như phụ lục): ở mục Biến dòng chân sứ bấm **Nạp mẫu phụ lục…** và chọn file .docx (vd `PL BCT MBA 3 pha roi chung BBTN.docx`); mẫu được nhớ trên máy. Khi xuất BBTN, app điền số liệu vào mẫu rồi ghép thành phụ lục cuối biên bản: kiểm tra bên ngoài, nhiệt độ đo cách điện và điện trở một chiều, bảng cách điện (“Cuộn k – (Cuộn còn lại + Vỏ)”), đặc tính từ hóa từng pha (3 mốc 25/50/75 %, đầu cuộn thực đo), tỷ số & sai số, điện trở một chiều (giá trị đo, ở nhiệt độ đo). Phía nhận theo đề mục “BCT sứ xuyên … kV” (cấp cao nhất → cao áp, kế tiếp → trung áp, thấp nhất → hạ áp; “trung tính” → cột N máy A/B/C), CT theo mã lõi ở Cấu hình; chỉ in hàng có số liệu, bảng không có số liệu giữ nhãn và xóa số cũ của mẫu. Phần cực tính, thiết bị thí nghiệm giữ nguyên như mẫu. Bấm **Bỏ mẫu** để quay về bảng do app tự dựng.
- Mẫu chung 3 pha (tổ 3 máy 1 pha rời): mục Biến dòng chân sứ nhập theo **hạng mục như mẫu BBTN BCT** — a. điện trở cách điện, b. đặc tính từ hóa (theo pha), c. cực tính (ô kết quả ở trên), d. tỷ số biến & sai số, e. điện trở một chiều; trong mỗi hạng mục chia theo phía **cao áp, trung áp, trung tính, hạ áp**. Trung tính là bảng riêng với cột của **từng máy** — **N máy A / N máy B / N máy C**. Số liệu tra xuất xưởng và lưu CSDL theo máy đó. Nhập CPC 100 / MRCT như trước. R cách điện ghi “>2000” (vượt thang mêgômmet) được đánh giá là ≥ 2000 MΩ.
- **BBTN BCT rời**: chọn “Số liệu BCT trong BBTN” = **Xuất BBTN BCT rời (file riêng, không đính kèm)**, nạp mẫu `BBTN BCT MBA 3 pha roi.docx` (**Nạp mẫu…**, nhớ trên máy) rồi bấm **Xuất BBTN BCT .docx**. App điền phần đầu (dự án, vị trí, hãng, năm sản xuất, lý do, ngày, nhiệt độ / độ ẩm môi trường, ✓ và đánh giá từng hạng mục đã thí nghiệm) và phần kết quả a–e như phụ lục. Ô số chế tạo, kiểu, điện áp / dòng định mức, cấp chính xác, công suất, tỷ số của TI giữ như mẫu — nhập trong Word. BBTN MBA xuất khi đó không kèm phụ lục BCT.
- **Nhập BBTN / phụ lục BCT…** (.docx đã lập theo mẫu, kể cả file BBTN BCT rời có số liệu): app đọc các bảng a–e theo phía / pha, điền vào ô nhập liệu, nhiệt độ đo, kiểm tra bên ngoài. Mã lõi CT (CT1…CT14, đầu 14S1-14S2) khớp danh sách mã lõi ở Cấu hình thì theo đó; không khớp thì đặt lại danh sách mã lõi theo thứ tự trong file và số cuộn thứ cấp. Hàng không có ô trong biểu mẫu được báo lại. Phần đầu biên bản (dự án, ngày…) và cực tính không nhập. Khi nhập CPC 100 / MRCT, CT trung tính mặc định vào N máy A — chọn lại máy ở ô **Pha**.
- **Đính kèm phụ lục BCT…** (mẫu chung 3 pha, khi “Số liệu BCT trong BBTN” = phụ lục): file Word phụ lục kết quả BCT của đơn vị (vd “PL BCT MBA 3 pha rời chung BBTN”) được **nối nguyên văn** cuối BBTN chung, thay bảng BCT app tự dựng / mẫu phụ lục; dòng “PHỤ LỤC” đầu file đổi theo số phụ lục. Khi nạp, app hỏi **nhập luôn số liệu** trong file vào mục BCT (để đánh giá, so xuất xưởng, lưu CSDL). Bỏ chọn **Nối vào BBTN** để quay về bảng app tự dựng; **Bỏ** để gỡ file. BBTN tách riêng từng pha không kèm file này.
- **Đầu phân dòng thực đo** (bảng đặc tính từ hóa): hàng U của mỗi cuộn có ô nhãn sửa được (vd đổi “1S1-1S4” thành “1S1-1S3”); hàng I tự theo nhãn mới; để trống dùng nhãn mẫu. Xuất BBTN và phụ lục BCT ghi theo nhãn này (cùng ô mà bộ nhập CPC 100 / Megger MRCT tự điền).
- **Tải XML CPC 100…** hoặc **Nhập Megger MRCT (.pdbxml, PDF)…**: gán phía / pha / lõi, kiểm tra điểm khuỷu trước khi xác nhận. Chọn được **nhiều file .pdbxml cùng lúc** (cả thư mục): file không có số liệu đo được bỏ qua; file .pdbxml có kết quả tỷ số (đo TSB) thì app lấy luôn tỷ số, sai số, góc lệch, cực tính. Phía / pha / lõi lấy theo **tên file** — vd `BCT500A-AT2-Core2TSB`: cấp 500 kV (cao áp), pha A, lõi 2, tỷ số (Rdc: điện trở, tuhoa: từ hóa); 3.1 / 3.2: hạ áp. Cùng một lõi có ở nhiều file (PowerDB lưu cả các lõi đã đo trước) thì lấy file đúng tên lõi và hạng mục. File gốc chưa chỉnh mã lõi / tên CT vẫn nhập theo tên file; dòng của file đó trong bảng danh sách file và các ô điền từ đó được tô nền để kiểm tra. Hai lõi cùng vào một cuộn: app điền lõi gặp trước, không điền lõi trùng sau, tô nền các ô và báo tên lõi. Lõi mã 14 (lõi cấp cho đo nhiệt độ cuộn dây, file `Core14`) vào **cuộn kế tiếp** sau các lõi thường (vd CT 4 lõi → cuộn 5, app tự mở thêm cuộn). Lõi trùng y hệt số liệu với lõi của CT khác (file còn sót lõi đo ở CT khác) cũng được tô nền. Trong hộp thoại, mỗi đầu phân dòng có ô chọn **hàng S1-S*k*** của BBTN (mặc định theo tên đầu; cặp không bắt đầu từ S1 mặc định “Không điền”) — sửa khi file gốc ghi sai đầu; hai đầu cùng một hàng thì chỉ điền đầu đứng trước. Lõi có nhiều đường từ hóa: chọn đầu lấy đặc tính từ hóa ở cột “Đặc tính từ hóa”.

## `12` Mục 12: Thí nghiệm ngắn mạch MBA

[Mở →](#app:shortCircuit)

- Nhập theo cặp cuộn, nấc, pha: U thử (V / kV), I, P, f, Un, In, nhiệt độ. App quy Uk = U/Un × In/I, Pk × (In/I)².
- **Uk% xuất xưởng**: mỗi phép đo có ô *Uk% xuất xưởng* — để trống thì lấy Uk theo Test Report cùng máy, cặp cuộn, nấc; nhập tay thì dùng số này (vd Test Report không có nấc đó). Bảng kiểm tra của phụ lục ngắn mạch Word cũng có cột *Uk xuất xưởng (%)* nhập được cho từng pha · cặp cuộn · nấc. App tính ΔUk = (Uk đo − Uk xuất xưởng) / Uk xuất xưởng × 100 % và đánh giá theo QĐ 1901 Điều 35 (|ΔUk| ≤ 3 %, ngưỡng chỉnh ở Bộ tiêu chí).
- **Sửa số liệu phụ lục ngắn mạch Word ngay ở mục này**: bảng *Số liệu ngắn mạch* cho sửa Utest, I, Z, **Zk (= Uk thí nghiệm)** và Uk xuất xưởng; ô đã sửa tô nền, xóa ô để lấy lại số trong file. Kiểm tra Z = U / I, ΔUk = (Zk − Uk xuất xưởng) / Uk xuất xưởng và đánh giá Điều 35 tính theo số đã sửa. Khi xuất BBTN, số đã sửa được **ghi vào đúng ô của phụ lục** (phụ lục và đánh giá luôn khớp).
- Đánh giá QĐ 1901 Điều 35 và QĐ 1387: Uk, Pk so Test Report / nhãn máy / Uk ban đầu, lệch giữa pha. Dòng thử < 25 % In hoặc sai tần số: Cần xem xét. Ngưỡng chỉnh được ở [Bộ tiêu chí](#tc-bo-tieu-chi-danh-gia).
- Xuất BBTN: là mục cuối của biên bản (12.1–12.3), không phải phụ lục.
- **Nạp phụ lục ngắn mạch (.docx)…**: file Word kết quả ngắn mạch của đơn vị (vd mẫu MBA 3 pha rời chung BBTN, mỗi pha một phần U, I, tổng trở, Zk theo nấc) được nối nguyên văn thành phụ lục BBTN chung; dòng “PHỤ LỤC” đầu file đổi theo số phụ lục. App đọc số chế tạo từng pha trong file (dòng “PHA A …”) và báo nếu khác mục 0. App kiểm tra **Impedance (Ω) = Utest (V) / Itest (A)** cho từng nấc của mỗi bảng: lệch quá 1 % (hoặc thiếu Z) thì **tô vàng** để kiểm tra lại số liệu trong file trước khi xuất (chỉ kiểm tra số liệu, không phải tiêu chí đánh giá). Cột **Zk (%)** được so với Uk đo xuất xưởng trong Test Report cùng máy, cặp cuộn, nấc (nấc 9a ↔ 9A): lệch quá 3 % là **Không đạt** theo Điều 35 (ô đỏ, có trong tab Đánh giá); Uk từng pha so với trung bình 3 pha ≤ 3 %. Giá trị bảo đảm của NSX (vd 13,65 ± 5 %) hiện kèm để tham khảo — dung sai chế tạo không thay ngưỡng 3 %. Nấc Test Report không đo thì để Cần xem xét. BBTN tách riêng từng pha không kèm file này.
- **Nạp số liệu Excel (.xlsx)…**: file Excel của đơn vị (vd “Rcđ, Po, Un% MBA … .xlsx”, sheet *Ngắn mạch*: Pha, Số chế tạo, Đối tượng đo, Nguồn *Lần đo* / *Xuất xưởng*, Vị trí nấc, Iđm, UN measured, Imeasured, Zmeas, Uk(%)). App lấy Uk thí nghiệm (hàng *Lần đo*) và Uk xuất xưởng (hàng *Xuất xưởng*, ghép theo pha + nấc + Iđm nên nhãn cặp cuộn ghi nhầm vẫn đúng), và tự tạo mỗi hàng *Lần đo* một thẻ **Phép đo** (pha, cặp cuộn, nấc, Uđm, Iđm, U, I, nhiệt độ, **Uk thí nghiệm** và **Uk xuất xưởng** đọc từ file; tần số không có trong file → ghi 50 Hz). Sửa trực tiếp trên từng thẻ — chỉ thẻ đó đổi; ô Uk thí nghiệm để trống thì app tính từ U, I. Đánh giá Điều 35 và bảng xuất BBTN theo các thẻ. Nạp lại file Excel thay các thẻ tạo từ file trước (hỏi trước); **Bỏ** file Excel xóa luôn các thẻ đó. Có phụ lục Word: phụ lục vẫn nối nguyên văn, Uk xuất xưởng trong Excel tự điền vào cột *Uk xuất xưởng* của phụ lục; ô Uk xuất xưởng trong bảng phụ lục sửa theo từng ô.

## `BC` Báo cáo hiện trường

[Mở trang →](#app:siteReport)

Bước 8: xuất **một tệp .docx** gồm báo cáo đánh giá tại hiện trường và BBTN đầy đủ làm phụ lục.

- **Nội dung báo cáo**, lấy từ biên bản đang lập:
  1. Thông tin thiết bị và lần thí nghiệm.
  2. Điều kiện so sánh: có số liệu xuất xưởng không, các lần thí nghiệm trước.
  3. Đánh giá theo tiêu chuẩn: bảng hạng mục và các chỉ tiêu không đạt / cần xem xét kèm căn cứ.
  4. Đánh giá xu hướng: chỉ tiêu so với mốc khởi đầu / lần trước.
  5. Kết luận và kiến nghị.
  6. Tài liệu đính kèm.
- **Khung ký** cuối báo cáo: **Người duyệt** bên trái, **Người lập** bên phải. Nhập họ tên trên trang; tên lưu theo biên bản, lần sau điền sẵn tên đã dùng.
- **Kết luận** lấy ô Kết luận ở `Σ`. Ô trống thì dùng kết luận tự động. **Kiến nghị** nhập trên trang này.
- **Xem trước** trên trang đúng nội dung sẽ xuất.
- **Xuất báo cáo + BBTN .docx**: app dựng BBTN như nút Xuất BBTN rồi đặt báo cáo lên đầu tệp. BBTN bắt đầu trang mới, đánh số trang lại từ 1 và giữ đầu / chân trang của mẫu.
- Tổ 3 MBA một pha đang xuất BBTN tách từng pha: chọn BBTN chung 3 pha ở `KT` để xuất báo cáo.
- Mở lại tệp báo cáo ở `NB` Nhập BBTN cũ: app bỏ qua phần báo cáo, chỉ đọc phần BBTN.

## `QL` Gửi sang QLTN

[Mở trang →](#app:qltn)

Bước 8, chỉ có với mẫu MBA 3 pha 110–220 kV (mẫu khác không hiện mục này).

Điền số liệu vào phiếu "Kiểm định và thí nghiệm máy biến áp lực (220kV/500kV)" trên trang QLTN của đơn vị, không phải gõ lại.

1. Lần đầu: mở mục **Gửi sang QLTN**, bấm **Chọn hạng mục & chép dữ liệu…**, kéo nút **Điền từ SiteTest** lên thanh dấu trang của Chrome (Ctrl+Shift+B để hiện thanh). Kéo không được thì bấm **Chép mã dấu trang**, tạo dấu trang mới và dán vào ô URL.
2. Bấm **Chép dữ liệu**.
3. Trên QLTN, mở phiếu cần nhập, bấm dấu trang **Điền từ SiteTest**, dán (Ctrl+V) vào khung hiện ra góc dưới phải. Khung báo số ô đã điền và liệt kê ô chưa điền được.
4. Kiểm tra các ô viền xanh, sửa nếu cần, rồi tự bấm **Ghi phiếu**.

Điền: đầu phiếu (nhiệt độ, độ ẩm, ghi chú, kết luận), bảng hạng mục trang 1 và mục 1–10. R một chiều ghi giá trị đã quy đổi nhiệt độ như BBTN. Ô số trên QLTN giới hạn số chữ số thập phân (nhiệt độ: số nguyên; số đo: tối đa 3 hoặc 4 chữ số): dấu trang làm tròn theo giới hạn đó và liệt kê các ô đã làm tròn. Mục 11 (biến dòng chân sứ) và ô đánh giá khác Đạt / Không đạt nhập tay.

**Nạp nhiều lần, chọn phần cần điền:** trong hộp thoại, số liệu chia theo hạng mục (đầu phiếu, 1. Kiểm tra bên ngoài, 2. Không tải, …). Tích ô của hạng mục để chọn cả mục, hoặc mở mục và tích từng ô; nút **Chép dữ liệu** chỉ chép các ô đã chọn. App nhớ trên máy này các ô đã chép của từng biên bản: lần mở sau, ô đã chép đúng giá trị hiện ghi "Đã chép dd/mm hh:mm" và **không được chọn sẵn**; ô chưa chép hoặc đã sửa giá trị (ghi "Đã đổi (trước: …)") được chọn sẵn. Nút **Chọn ô chưa chép / đã đổi**, **Chọn tất cả**, **Bỏ chọn tất cả**, **Quên lần chép trước**. "Đã chép" chỉ là đã chép vào bộ nhớ tạm; app không biết phiếu QLTN đã ghi hay chưa.

**Phụ lục chụp sóng OLTC đính kèm lên QLTN:** xem mục [`SO` Phụ lục chụp sóng OLTC](#so-phụ-lục-chụp-sóng-oltc).

> **Lưu ý:** dấu trang chỉ ghi vào các ô đang mở trong trình duyệt của bạn như khi gõ tay; app không kết nối tới QLTN, không lưu, chuyển hoàn thành hay ký phiếu.

## `SO` Phụ lục chụp sóng OLTC

[Mở trang →](#app:oltcAppx)

Bước 8: tệp `.docx` riêng chỉ có phụ lục chụp sóng OLTC, để đính kèm lên phiếu QLTN.

- Tệp gồm dạng sóng và bảng số liệu các lần chuyển nấc đã chọn ở ô **Nấc chụp sóng đưa vào phụ lục** của hạng mục OLTC. Cùng khổ giấy, đầu trang của template BBTN, đánh số "Trang x/y" theo tệp.
- Trang báo đã có số liệu chụp sóng của những pha nào. Chưa nạp file Haefely 2293 hoặc hạng mục OLTC không thực hiện thì nút xuất bị khóa.
- Trên phiếu QLTN: khung **Tài liệu đính kèm** → **Chọn file** → **Tải lên**. Cần PDF thì mở tệp bằng Word → Lưu thành PDF.
- Phụ lục này vẫn nằm trong BBTN khi xuất BBTN.

## `PL` Phụ lục BBTN

[Mở trang →](#app:appendix)

![Trang Phụ lục BBTN: chụp sóng OLTC, SFRA, dầu MBA, DFR sứ](img/10-phu-luc.webp)

| Phụ lục | Cách đưa vào |
|---|---|
| Chụp sóng OLTC | Nạp file Haefely 2293 ở mục 9 |
| SFRA | **Mở SFRA Analyzer** → tải báo cáo Word → **Nạp báo cáo SFRA (.docx)…** |
| Dầu MBA (DGA, lý hóa) | **Mở app DGA** (có **Chép số chế tạo**) → xuất BBTN dầu → **Nạp BBTN dầu (.docx)…** → **Nối vào BBTN** |
| Ngắn mạch (file Word của đơn vị) | Mục 12 → **Nạp phụ lục ngắn mạch (.docx)…** |
| DFR cuộn dây (DIRANA) | Nạp ở mục 10 (độ ẩm cách điện cứng); thẻ ở đây tóm tắt và mở mục đó |
| DFR sứ (DIRANA) | **Nạp file .csv / .xlsx…** / **Nạp cả thư mục…**: CSV DIRANA (cả bản 4.x) hoặc **Excel** xuất từ Primary Test Manager (vd `Bushing_Pha B.xlsx`: mỗi sứ một sheet “SU 500”, “SU 220”, “SU TT”, “SU 35.1”, “SU 35.2” → HV, MV, trung tính, LV1, LV2; pha lấy theo tên job / tên file “Pha B”). Tên phép đo dạng `bushing500_A` cũng được nhận tự động; sheet đặt tên khác phép đo bên trong (vd sheet “SU 35.2” mà phép đo vẫn tên “SU TT”) thì lấy theo tên sheet và báo để kiểm tra. File chỉ có phép đo cách điện cuộn dây (H-T / H-L / L-T) bị bỏ qua, kèm nhắc nạp ở mục độ ẩm cách điện rắn. Chọn / sửa phía, pha ở bảng; trình bày tham khảo |

## `↗` Xu hướng

[Mở trang →](#app:trend)

1. Chọn thiết bị (có thể **Gồm sứ / OLTC**), hạng mục, đại lượng, sơ đồ / nấc.
2. Đồ thị các lần đo (giá trị quy về 20 °C / 75 °C), mốc khởi đầu, **ngưỡng QĐ 1901** tính từ giá trị khởi đầu.
3. **Dự báo** (1 / 3 / 5 / 10 năm): đường dự báo, khoảng 95 %, bảng xu hướng (Mann–Kendall, tốc độ / năm, ngày dự kiến chạm ngưỡng). Chỉ để theo dõi, không thay đánh giá tổng thể.

## `Σ` Tổng hợp và kết luận

[Mở trang →](#app:summary)

![Trang Tổng hợp: kết quả từng hạng mục, kết luận, bảng so sánh – đánh giá](img/12-tong-hop.webp)

1. Rà bảng hạng mục (Đạt / Không đạt / Cần xem xét / Thiếu dữ liệu) và bảng so sánh chi tiết.
2. **Điền kết luận tự động** → đọc lại, sửa theo thực tế. Kết luận nêu cả ngưỡng đơn vị đã chỉnh khác QĐ 1901.
3. **Xuất BBTN .docx** / **Xuất so sánh .xlsx** (có cột tiêu chuẩn dẫn chiếu). Gửi sang QLTN, phụ lục chụp sóng OLTC và báo cáo hiện trường ở bước 8 (nút **Bước 8 · Báo cáo & xuất**).

> **Lưu ý:** không để kết luận tự động thay phán đoán kỹ thuật; xuất DOCX xong chưa có nghĩa đã lưu CSDL.

## `DB` Cơ sở dữ liệu (CSDL)

[Mở trang →](#app:db)

![Trang CSDL: kết nối, biên bản đang mở (gắn ngăn, lưu), test report, biên bản đã lưu](img/11-csdl.webp)

- **Đăng nhập** (email hoặc Google). Tài khoản mới ở trạng thái **Chờ duyệt**: chưa xem được số liệu trong CSDL (app vẫn lập và xuất BBTN trên máy). Báo quản trị viên để được cấp quyền.
- **Người dùng** (chỉ quản trị viên): xem mục [Người dùng & phân quyền](#nd-nguoi-dung-phan-quyen-quan-tri) bên dưới.
- **Lưu lên CSDL (bản nháp)** · **Lưu & chốt (final)** · **Lưu thành biên bản mới** (tách khỏi phiên đang mở).
- **Biên bản đã lưu**: **Mở**, **Tài liệu**, **Xu hướng**, **Xuất BBTN**, **Xóa**; BBTN PDF có **Mở cùng PDF**.

> **Lưu ý:** không nhập `service_role` key vào app; chỉ dùng anon / publishable key.

## `ND` Người dùng & phân quyền (quản trị)

Chỉ tài khoản **Quản trị** thấy nhóm **Quản trị** cuối thanh bên, mục **Người dùng & phân quyền** — tách riêng khỏi các trang dữ liệu. Khi có tài khoản mới, tên mục ghi kèm số đang chờ, vd *Người dùng & phân quyền (2 chờ duyệt)*.

- Tài khoản mới đăng ký (email hoặc Google) ở trạng thái **Chờ duyệt**: không xem được số liệu trong CSDL. Họ xếp đầu bảng, nền vàng.
- Bấm **Duyệt · Chỉ xem** hoặc **Duyệt · Nhập liệu**; hoặc dùng ô chọn vai trò: **Chỉ xem** (xem biên bản, xu hướng, thư viện), **Nhập liệu** (thêm lưu biên bản, nhập Test report, sửa danh mục), **Quản trị** (toàn quyền, duyệt người dùng), **Chờ duyệt / thu hồi** (khóa lại).
- Cấp Quản trị hoặc thu hồi có hỏi lại. Người được đổi quyền tải lại trang để quyền mới có hiệu lực.
- Không tự đổi quyền của chính mình; hệ thống luôn giữ ít nhất một quản trị viên.

## `≡` Trạm – Ngăn – Thiết bị

[Mở trang →](#app:catalog) Danh mục trạm, ngăn, thiết bị (Admin thêm / sửa). Thiết bị con (sứ, OLTC, TI) đi theo máy chính. Trình khởi tạo BBTN và trang `XX` dùng danh mục này.

## `TC` Bộ tiêu chí đánh giá

[Mở trang →](#app:criteria)

![Trang Bộ tiêu chí: ngưỡng QĐ 1901, ngưỡng đang áp dụng, căn cứ; bảng tra tiêu chuẩn](img/14-bo-tieu-chi.webp)

- Mỗi ngưỡng: giá trị **QĐ 1901**, giá trị **đang áp dụng** (Admin chỉnh khi có văn bản / HD nhà sản xuất), căn cứ, ghi chú. Ngưỡng khác QĐ 1901 tô màu và ghi vào kết luận.
- **Bảng tra tiêu chuẩn**: hạng mục → điều khoản QĐ 1901 → IEC / IEEE mà QĐ 1901 dẫn chiếu; dòng **cần xác nhận** là tiêu chuẩn chỉ có trong danh mục Phụ lục III của QĐ. App không lấy ngưỡng từ các tiêu chuẩn này.

## `K` Hệ số quy đổi sứ

[Mở trang →](#app:kconf)

![Trang Hệ số quy đổi sứ: bảng QĐ 1901 và bảng của hãng](img/15-he-so-su.webp)

Chọn bảng QĐ 1901 hoặc bảng của hãng; Admin thêm / sửa / nhập từ Excel. Ở mục 5 chọn bảng trong **Cách quy đổi về 20 °C**.

## `TV` Thư viện tài liệu

[Mở trang →](#app:standards) Tiêu chuẩn, quy trình đơn vị, hướng dẫn máy đo (file trong kho riêng tư). Lọc theo loại, hạng mục; **Mở file**. Admin thêm / sửa / nhập danh mục Excel. Tài liệu hiện ở khung **Tài liệu tham khảo** của hạng mục liên quan. Một tài liệu gồm được **nhiều tệp** (vd hướng dẫn sử dụng máy đo tách nhiều phần): ở **Sửa**, chọn một hoặc nhiều tệp rồi **Lưu tài liệu** — tệp mới được thêm vào danh sách, không thay tệp đã có (trùng tên thì ghi đè đúng tệp đó); **Xóa tệp** bỏ từng tệp. Mỗi tệp có nút **Mở** riêng. Cần chạy migration `20261205000100_library_multi_files.sql`; chưa chạy thì vẫn chỉ giữ một tệp như trước.

## `HD` Cấu hình hướng dẫn đo

[Mở trang →](#app:guidecfg)

![Trang Cấu hình hướng dẫn đo: tài liệu nguồn, số hình đã nạp, danh sách hình, nội dung theo hạng mục](img/13-cau-hinh-hd.webp)

Hình sơ đồ trong **Hướng dẫn đo** lấy từ tài liệu nội bộ nên **không nằm trong mã nguồn** — lưu ở kho file riêng tư của CSDL, cần đăng nhập để xem.

1. **Nạp hình từ tài liệu…** (Admin): chọn cùng lúc *TaiLieuĐT_TNNhatThu MBA_2026.docx* và *2.Qui trình kiểm định máy biến áp.pdf* (51 trang). App tách ảnh / cắt vùng trang ngay trên máy rồi lưu. Ảnh .docx chỉ nhận đúng phiên bản tài liệu.
2. **Danh sách hình**: ảnh thu nhỏ, nguồn, hạng mục dùng, *Đã nạp / Chưa nạp*.
3. **Nội dung theo hạng mục**: *Mặc định* hay *Đơn vị đã chỉnh*. **Sửa** mở ô soạn Markdown có xem trước (`### Tiêu đề`, `1.` / `-`, `**đậm**`, bảng, hình `![chú thích](img:khóa)`, **Chèn ảnh…**); **Khôi phục mặc định** bỏ nội dung đơn vị.

## Lỗi thường gặp

| Thông báo | Cách xử lý |
|---|---|
| `Chưa có template BBTN …` / `Không tìm thấy template tùy chỉnh` | Nạp template .docx đúng mẫu (theo pha / chung 3 pha / 110–220 kV) ở bước ④ Mẫu & cấu hình → **Chọn file template…**. Trang web không có template dựng sẵn: template đã nạp được nhớ trên máy và dùng cho mọi biên bản cùng mẫu |
| `Số chế tạo không có trong file xuất xưởng` | Chọn file khác hoặc kiểm tra S/N, cột pha |
| `Template có … bảng … vị trí điền có thể lệch` | Kiểm tra đúng template / mẫu trước khi phát hành |
| `Không đọc được file …` / `Lỗi đọc file` | Kiểm tra loại file, sheet, bố cục; hỏi Admin |
| `Trình duyệt chưa cho dùng micro` | Bấm ổ khóa trên thanh địa chỉ → cho phép micro; trang phải https |
| `Nhận dạng giọng nói cần có mạng` | Kiểm tra mạng, bấm Đọc số lại |
| `Đăng nhập để lưu…` / `Bạn chưa lưu được lên CSDL…` | Đăng nhập; vai trò chỉ xem thì nhờ Admin cấp quyền |
| `Đã xuất file nhưng chưa lưu được vào CSDL` | File đã tải; kiểm tra mạng / quyền rồi lưu lại |
| `Chưa chạy migration …` | Admin chạy migration được nêu trên Supabase |

> **Trước khi tải lại trang khi đang lỗi:** **Lưu file .json** để giữ số liệu nhập dở; ghi lại nguyên văn thông báo khi báo Admin.

## Bảo vệ dữ liệu

- Không đưa BBTN thật, S/N thật, tên trạm, file máy đo, tài liệu nội bộ lên repo công khai; ảnh trong hướng dẫn dùng số liệu giả.
- Không gửi key, thông tin tài khoản trong ảnh chụp; không dùng `service_role` key trong trình duyệt.
- CSDL và file .json là hai cách lưu riêng; sau **Lưu & chốt**, kiểm tra trạng thái trong danh sách.

## Tham chiếu

- [README dự án](../README.md) · [Kiến thức dự án](KIEN_THUC.md) · [Quy tắc agent](../AGENTS.md) · [Bảng phân công](PHAN_CONG.md)
- Mã: [giao diện](../js/ui/app.js) · [CSDL](../js/ui/db-ui.js) · [schema MBA](../js/domain/types/mba/schema.js) · [quy đổi và ngưỡng QĐ 1901](../js/domain/qd1901.js)
