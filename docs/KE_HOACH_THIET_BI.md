# Kế hoạch mở rộng loại thiết bị: TI, TU, MC, Kháng dầu, DCL, CSV và các loại sau

Trạng thái: **đã duyệt hướng làm (08/12/2026)**, đang thực hiện Giai đoạn 0 (xong 0.1). Nhánh: `claude/thiet-bi-chung`. Kế hoạch chi tiết từng bước: mục 5. Căn cứ: QĐ 1901/QĐ-EVNNPT, Điều 9 (Bảng 3, kháng dầu), 10 (TI), 11 (TU), 12 (MC), 13 (DCL), 15 (CSV); Chương VII (Điều 57–69, kháng dầu).

**Mục tiêu**
- Mỗi loại thiết bị là một "gói" cắm vào lõi chung.
- Thêm loại mới không phải sửa lõi.
- Dùng chung CSDL với MBA.
- Trang MBA giữ nguyên.

**Ưu tiên**: TI, TU, Kháng dầu, MC. Sau đó đến DCL, CSV, rồi các loại khác.

**Quyết định của chủ dự án (08/12/2026)**

| Nội dung | Chốt |
|---|---|
| Phạm vi BBTN | **Một BBTN cho cả 3 pha** (A, B, C cùng ngăn) |
| TI | Kín cách điện dầu ≥110 kV |
| TU | Kiểu tụ (CVT) |
| Kháng dầu 500 kV | Hai cấu hình: **3 pha rời** (tổ 3 máy 1 pha) và **3 pha chung** (một máy) |
| MC | SF6 ≥110 kV; riêng **MC 500 kV có loại 2 và 4 chỗ cắt mỗi pha** |

## 1. Bố cục giao diện

```
Thí nghiệm hiện trường (trang chính)
 ├─ Ô chọn loại: [MBA] [TI] [TU] [MC] [Kháng dầu] [DCL] [CSV] …  (chưa có thì ghi "sắp có")
 ├─ Biên bản gần đây (mọi loại) → mở đúng trang con
 └─ Trang con: Thí nghiệm hiện trường › <Loại> › <Thiết bị – Trạm>
      sidebar: Chuẩn bị · Nhập số liệu · Đánh giá · Báo cáo

Dùng chung: Biên bản trong CSDL (lọc theo loại) · Danh mục thiết bị · Người dùng · Thư viện tiêu chuẩn · Hướng dẫn
```

- **Một khung trang con dùng chung**: sidebar, thanh nút, lưu, xuất, xu hướng tại ô, đối chiếu, báo cáo hiện trường. Mỗi loại chỉ khai báo hạng mục và đánh giá của mình.
- **Mở biên bản cũ, chọn thiết bị trong danh mục, hoặc nhập BBTN cũ** → tự vào đúng trang con. Màn chọn loại chỉ dùng khi lập biên bản mới.
- **Mỗi biên bản gắn cố định một loại.** Biên bản và bản nháp cũ không ghi loại sẽ mở thành MBA.

## 2. Kiến trúc mở rộng

### 2.1 Gói loại thiết bị

```
js/domain/types/<mã>/   index.js (đăng ký) · schema.js · evaluate.js · to-rows.js · report.js · [factory.js] · [guide.js] · [import-*.js]
js/ui/types/<mã>/       hộp thoại nhập máy đo, đồ thị, hình thiết bị (nếu cần)
```

Mỗi gói khai báo qua `EquipmentTypes.register` (đã có), bổ sung thêm:

- `variants`: các biến thể theo Bảng QĐ, ví dụ TI kiểu hở / kín dầu ≥110 kV / SF6 / ≤35 kV.
- `cycleMatrix`: ma trận hạng mục × lần thí nghiệm (sau lắp đặt, 1 năm, 1 năm, 3 năm, 6 năm). Chọn lý do thí nghiệm thì app tự đánh dấu hạng mục phải làm.
- `units`: cách bố trí máy trong biên bản: một máy 3 pha, hoặc bộ 3 máy 1 pha A, B, C.
- `features`: những chức năng loại đó có, ví dụ 3D/ảnh, QLTN, số liệu xuất xưởng, nhập BBTN cũ, phụ lục.
- `nameplate`: các trường thông số định mức, lưu vào `equipment.rated`.
- `criteriaKeys`: các giới hạn Admin chỉnh được, hiện ở trang Tiêu chí.

### 2.2 Khối hạng mục dùng chung (`js/domain/blocks/`)

Hạng mục giống nhau giữa các loại được viết **một lần**. Mỗi khối gồm phần dựng ô nhập, hàm đánh giá, chuyển sang dòng CSDL, ghi BBTN và có test riêng.

| Khối | Dùng cho |
|---|---|
| Kiểm tra bên ngoài | Tất cả |
| Điện trở cách điện; tra bảng theo điện áp và nhiệt độ (Bảng 10, 15); R60/R15, PI | TI, TU, KH, MC, DCL, CSV |
| tgδ và điện dung; quy đổi 20 °C; so xuất xưởng/nameplate | TI, TU, KH, sứ |
| Điện trở một chiều; quy đổi nhiệt độ; so xuất xưởng và giữa các pha | TI, TU, KH, cuộn đóng/cắt MC |
| **Lõi TI (tách từ BCT của MBA)**: R cách điện thứ cấp, tỷ số và sai số, R một chiều (quy đổi nhiệt độ, so XX), từ hóa V~A, cực tính; nhập Megger MRCT | TI, BCT của MBA và KH |
| Cao áp xoay chiều; tra Bảng 13, 18, 21, 23; 80 % khi đã vận hành | TI, TU, MC, DCL |
| Điện trở tiếp xúc: chính (lệch giữa các pha ≤50 %) và phụ | MC, DCL |
| Thời gian và độ đồng thời (Bảng 20) | MC |
| Khí SF6: độ ẩm, độ tinh khiết, SO₂ | TI, MC, GIS |
| Dầu và DGA (Bảng 12, 17; liên kết app DGA) | TI, TU, KH, MC dầu |
| Dòng rò CSV: tổng và thành phần điện trở | CSV |

**Lõi TI là khối đầu tiên** (chủ dự án chốt 08/12/2026: tỷ số, R một chiều, từ hóa của TI dùng logic BCT MBA):
- Tách phần dựng bảng và đánh giá BCT trong `types/mba/schema.js` và `evaluate.js` thành `blocks/ct-core.js`, tham số hóa theo tiền tố khóa, danh sách pha, số cuộn và đầu phân dòng.
- BCT của MBA gọi lại khối với **đúng khóa cũ** (`bct.<phía>.…`). Ảnh chụp test MBA không đổi là điều kiện bắt buộc.
- Chỗ TI khác BCT được khai báo bằng tham số:
  - R một chiều: TI so với XX ≤5 % (Điều 10); BCT chỉ ghi nhận (Điều 39).
  - Sai số tỷ số: TI có giới hạn theo cấp chính xác **từng cuộn**; BCT dùng một giới hạn chung.
  - Từ hóa: TI định kỳ đo 3 điểm, so XX và lần trước (QĐ không nêu % → ghi nhận, xem xu hướng).
  - Bố trí cột theo loại: **TI** chỉ có A, B, C (mỗi pha một S/N, **không có trung tính**); **BCT MBA** theo phía HV/MV/N/LV như hiện nay; **BCT kháng 3 pha rời** A, B, C + N máy A/B/C; **BCT kháng 3 pha chung** A, B, C, N.
- Hộp nhập MRCT (`mrct-dialog.js`) dùng chung: TI gán file theo pha, BCT theo phía và pha như hiện nay.

**MBA không chuyển các hạng mục khác sang khối dùng chung trong đợt này**, để không thay đổi kết quả đánh giá MBA hiện có. Kháng dầu dùng lại trực tiếp các mô-đun MBA: cách điện, tgδ, R một chiều, sứ xuyên, DFR, BCT, độ ẩm.

### 2.3 Thêm một loại mới (quy trình chuẩn)

1. Thêm mã loại vào `equipment_classes` nếu chưa có.
2. Tạo gói `types/<mã>/`, ghép các khối dùng chung và viết phần riêng.
3. Khai báo `cycleMatrix`, `nameplate` và `criteriaKeys`.
4. Ánh xạ ô vào template BBTN, viết `report.js`.
5. Viết test: fixture số liệu giả, test ngưỡng, test xuất BBTN.
6. Viết mục Hướng dẫn sử dụng và hướng dẫn đo.
7. Mở ô loại thiết bị trên trang chính.

## 3. CSDL dùng chung với MBA

Cấu trúc hiện tại đã dùng chung được:

| Bảng | Dùng cho loại mới |
|---|---|
| `equipment` (`class_code`, `serial_no`, `rated` jsonb, `parent_id`) | TI, TU, MC… là thiết bị gốc; bộ phận con (sứ, BCT của KH; buồng cắt) dùng `parent_id` |
| `test_sessions` (`app_state` jsonb, `summary`, `template_code`) | Một lần thí nghiệm mỗi máy; biên bản 3 pha lưu giống mẫu MBA chung 3 pha |
| `measurements` (`item`, `param`, `phase`, `tap`, `config`, `value`, `status`) | Mã hạng mục theo loại, ví dụ `TI:IR` / `P-E`, `MC:RC` / `MAIN`, `MC:T` / `OPEN`. Xu hướng và đối chiếu dùng lại nguyên vẹn |
| `criteria_overrides` | Khóa có tiền tố loại, ví dụ `TI_TGD_NEW_MAX`, `MC_RC_DEV_MAX` |
| `equipment_location`, `bays` | Không đổi |

**Các migration nhỏ (chủ dự án chạy):**
1. `equipment_groups.kind` thêm `SET_3P`: bộ 3 thiết bị 1 pha cùng ngăn (TI, TU, CSV, MC 1 pha, KH 1 pha). Bỏ mặc định `class_code = 'MBA'` của bảng này.
2. `equipment_classes` thêm các mã còn thiếu khi đến lượt, ví dụ `KH_KK` (kháng lõi không khí), `SU_CD` (sứ cách điện).
3. `workflow_guides`: khóa theo loại thiết bị, nếu bảng chưa có cột loại.

Không đổi khóa `bbtn-mba.*`, dữ liệu và biên bản MBA cũ.

## 4. Giai đoạn

| GĐ | Nội dung | Phụ thuộc |
|---|---|---|
| **0. Lõi** | Trang chính Thí nghiệm hiện trường; khung trang con; gỡ `'MBA'` gắn cứng (`app.js`, `catalog-ui.js`, `factory-ui.js`, `import-report-ui.js`, `library.js`); `variants`, `cycleMatrix`, `units`, `features`; khối dùng chung đầu tiên; migration `SET_3P`; loại giả trong test | Không cần template. MBA giữ nguyên, ảnh chụp test không đổi |
| **1. TI** | Kín dầu ≥110 kV; BBTN 3 pha, mỗi pha một S/N; số cuộn thứ cấp và tỷ số cấu hình theo máy; tỷ số, R một chiều, từ hóa, cực tính, R thứ cấp và nhập MRCT dùng **khối Lõi TI** (tách từ BCT); phần riêng TI: R cách điện sơ cấp (Bảng 10), tgδ sơ cấp, cao áp thứ cấp, dầu/DGA. Biến thể khác (≤35 kV, SF6, kiểu hở) làm sau | Template TI |
| **2. TU** | Kiểu tụ (CVT): IR, tgδ và C từng tầng tụ (C1, C2…), tỷ số, R một chiều thứ cấp; BBTN 3 pha. Kiểu cảm ứng làm sau | Template TU |
| **3. Kháng dầu 500 kV** | Gói KH dùng lại mô-đun MBA. Hai cấu hình như MBA: **3 pha rời** (tổ 3 máy 1 pha, nhóm `BANK_1P`) và **3 pha chung** (một máy). Thêm trở kháng (±5 % nameplate, ±2 % trung bình 3 pha), IR lõi/gông (>500 MΩ mới, >100 MΩ vận hành). **BCT kháng** dùng khối Lõi TI, cột theo cấu hình: 3 pha rời → mỗi máy có BCT pha và BCT trung tính của máy đó (cột A, B, C và N máy A, N máy B, N máy C, như MBA mẫu chung 3 pha); 3 pha chung → cột A, B, C, N | Template KH cả hai cấu hình |
| **4. MC SF6 ≥110 kV** | Cấu hình **số chỗ cắt mỗi pha** (1; 500 kV: 2 hoặc 4) → ô R tiếp xúc, thời gian từng chỗ cắt, độ không đồng thời trong pha (Bảng 20), tụ phân áp / điện trở đóng trước theo chỗ cắt (nếu có); giới hạn NSX nhập theo thiết bị; nhập file máy đo thời gian và R tiếp xúc | Template MC 1, 2, 4 chỗ cắt; file máy đo |
| **5. DCL, CSV** | Gần như ghép từ khối dùng chung (IR, R tiếp xúc, cao áp, dòng rò) | Template |
| **6. Loại khác** | Tụ điện, kháng lõi không khí, GIS, cáp, sứ cách điện, nối đất… theo quy trình 2.3 | — |

Thứ tự TI → TU → KH → MC lý giải như sau:
- TI, TU dùng lại nhiều nhất và làm nền cho các khối dùng chung.
- KH gần như sẵn có từ MBA.
- MC khác nhiều nhất (cơ khí, thời gian, máy đo mới).

Đến lượt loại nào mà đã có đủ template thì có thể làm trước.

## 5. Kế hoạch chi tiết

Quy ước:
- Mỗi bước là một hoặc vài commit trên `claude/thiet-bi-chung`.
- Xong bước nào thì chạy `npm test`. **Ảnh chụp test của MBA không được đổi** (trừ khi chủ dự án duyệt).
- Bước có giao diện thì chạy thử trên localhost và chụp ảnh cho Hướng dẫn.
- Gộp vào nhánh triển khai khi chủ dự án nói "gộp".

Trạng thái: ✅ xong · 🔄 đang làm · ⏳ chờ tài liệu · ⬜ chưa làm.

### GĐ 0. Lõi dùng chung (không cần template)

**0.1 Khai báo mở rộng ✅** (commit `1314a1a`)
- `EquipmentTypes.register` nhận thêm `features`, `units`, `variants`, `cycleMatrix`, `nameplate`, `criteriaKeys`, có kiểm tra khai báo sai.
- Hàm mới: `feature(code, tên)`, `itemsFor(code, lần TN)`, `catalog()` (loại đã có + loại "sắp có").
- MBA khai báo `features` đủ 6 chức năng, `units: ['single', 'set3']`.
- Migration `20261208000100_equipment_set_3p.sql` (nhóm `SET_3P`). **Chủ dự án chạy.**
- Test `test/loai-thiet-bi.test.js` (5 test).

**0.2 Gỡ `'MBA'` ghi cứng trong giao diện ⬜**

| Chỗ | Hiện tại | Đổi thành |
|---|---|---|
| `app.js` mục 3D, QLTN, phụ lục | Luôn có (QLTN kiểm `MbaQltn.supports`) | Chỉ hiện khi `EquipmentTypes.feature(loại, 'model3d' / 'qltn' / 'appendix')` |
| `app.js:1109` số liệu xuất xưởng | `T().code !== 'MBA'` | `feature(loại, 'factory')` |
| `app.js:1376` | `DB.equipmentRated('MBA', sn)` | `DB.equipmentRated(T().classCode, sn)` |
| `catalog-ui.js:172` thêm thiết bị | `class_code: 'MBA'` | Chọn loại từ `equipment_classes`, mặc định loại đang mở |
| `factory-ui.js:397, 407, 626, 631` | Lọc `class_code === 'MBA'` | Lọc theo `classCode` của loại đang mở |
| `factory-ui.js:435` tạo tổ máy | `BANK_1P`, `'MBA'` | `BANK_1P` (MBA, KH) hoặc `SET_3P` (TI, TU, MC 1 pha, CSV) theo `units` của loại |
| `import-report-ui.js:13, 69, 177, 238` | `EquipmentTypes.get('MBA')` | Loại của biên bản đang nhập; chưa nhận ra thì mặc định MBA |
| `standards-ui.js:50, 75` | Chỉ ô `MBA` | Danh sách loại từ `catalog()` |
| `library.js:8` | Chỉ nhận "máy biến áp", "dầu cách điện" | Thêm tên nhóm của TI, TU, MC, KH, DCL, CSV |
| `appendix-ui.js:12` | Thư mục mặc định `'MBA'` | **Giữ nguyên** để không đổi đường dẫn phụ lục của biên bản cũ |

- Test mới: quét mã giao diện, báo lỗi nếu còn chuỗi `'MBA'` ngoài danh sách cho phép.
- Test loại giả: đăng ký loại `ZZ` không có 3D, QLTN, xuất xưởng → sidebar không hiện các mục đó và app không lỗi.
- **Xong khi:** `npm test` đạt, ảnh chụp MBA không đổi, mở bản nháp MBA cũ đúng như trước.

**0.3 Khối Lõi TI `js/domain/blocks/ct-core.js` ⬜**

Tách phần BCT trong `types/mba/schema.js` (`bctGrids`, `exGrid`, `bctTapRows`, `bctPhases`, `bctNeutral`) và `types/mba/evaluate.js` (đoạn BCT).

Tham số của khối:

| Tham số | MBA (BCT) | TI | BCT kháng |
|---|---|---|---|
| `prefix` (tiền tố khóa) | `bct.<phía>` (giữ khóa cũ) | `ti` | `bct.<phía>` |
| `phases` (cột) | Theo phía, có N như hiện nay | A, B, C | 3 pha rời: A, B, C, NA, NB, NC; 3 pha chung: A, B, C, N |
| `cores`, đầu phân dòng | Theo cấu hình | Theo nameplate từng máy | Theo cấu hình |
| R một chiều | Ghi nhận, quy về 75 °C (Điều 39) | So XX, lệch ≤5 % (Điều 10) | Ghi nhận như MBA |
| Sai số tỷ số | Một giới hạn chung (`BCT_ERR`) | Theo cấp chính xác từng cuộn | Một giới hạn chung |
| Từ hóa | Ghi nhận | 3 điểm, so XX và lần trước (ghi nhận, xu hướng) | Ghi nhận |
| R cách điện thứ cấp | ≥ `BCT_IR_MIN` | ≥200 MΩ | ≥ `BCT_IR_MIN` |

- API: `CtCore.grids(opts)`, `CtCore.evaluate(state, opts)`, `CtCore.rows(state, opts)` (dòng `measurements`), `CtCore.cells(state, opts)` (ô BBTN).
- MBA gọi khối với tham số MBA. Hộp nhập MRCT (`mrct-dialog.js`) nhận danh sách pha từ khối: TI gán file theo pha, BCT theo phía và pha.
- Test `test/ct-core.test.js`:
  - Ba kiểu bố trí cột (TI; kháng 3 pha rời; kháng 3 pha chung).
  - R một chiều TI ở 4,9 %, 5 % và 5,1 %.
  - Sai số tỷ số theo cấp 0,2 / 0,5 / 5P.
  - Thiếu số liệu XX → "chưa đủ dữ liệu", không báo đạt.
- **Xong khi:** mọi test BCT, MRCT và ảnh chụp MBA hiện có đạt mà không sửa.

**0.4 Trang chính "Thí nghiệm hiện trường" và khung trang con ⬜**
- Trang chính:
  - Lưới ô loại lấy từ `catalog()`. Loại chưa có hiện mờ, ghi "sắp có".
  - Danh sách biên bản gần đây của mọi loại, có lọc theo loại.
- Khung trang con: đường dẫn `Thí nghiệm hiện trường › <Loại> › <Thiết bị – Trạm>`; sidebar Chuẩn bị · Nhập số liệu · Đánh giá · Báo cáo; các mục lấy từ khai báo của loại.
- Tự vào đúng trang con khi:
  - mở biên bản trong CSDL (theo `equipment.class_code`);
  - chọn thiết bị trong Danh mục;
  - nhập BBTN cũ (nhận loại từ file).
  Không xác định được loại thì mở thành MBA.
- Bản nháp lưu trên máy: thêm trường `type`. Bản nháp cũ không có trường này thì là MBA.
- Lưu biên bản: `test_sessions` ghi loại qua thiết bị; không thêm cột mới.
- Test: điều hướng trang chính → MBA → biên bản; mở bản nháp cũ; ô "sắp có" không bấm được.
- **Xong khi:** người dùng MBA chỉ thấy thêm một trang chọn loại; mọi chức năng MBA giữ nguyên.

**0.5 Hướng dẫn và bàn giao GĐ 0 ⬜**
- Cập nhật `docs/HUONG_DAN_SU_DUNG.md` và trang Trợ giúp: trang chính, chọn loại, ảnh chụp mới.
- Cập nhật `docs/PHAN_CONG.md` (C107).
- Chạy thử trên localhost, rồi báo chủ dự án để quyết định gộp.

### GĐ 1. TI kín dầu ≥110 kV ⏳ (chờ template TI)

| Bước | Việc |
|---|---|
| 1.1 | Đối chiếu Bảng 9 (QĐ 1901, Điều 10) với **bản PDF gốc**, lập `cycleMatrix` |
| 1.2 | Gói `types/ti/`: `index.js` (mã `TI`, `units: ['set3']`, biến thể `oil110`), `nameplate` (Um, số cuộn, tỷ số, cấp chính xác, công suất, ALF/FS từng cuộn) |
| 1.3 | `schema.js`: 3 cột A, B, C, mỗi pha một S/N; số cuộn và đầu phân dòng theo nameplate |
| 1.4 | Hạng mục dùng **Lõi TI**: R cách điện thứ cấp, tỷ số và sai số, R một chiều, từ hóa, cực tính |
| 1.5 | Hạng mục riêng TI: R cách điện sơ cấp (Bảng 10), tgδ và C sơ cấp (≤0,5 % mới, ≤1 % vận hành, ≥0,7 % → đo hằng năm), cao áp thứ cấp 3 kV/1 phút, dầu và DGA (Bảng 12, liên kết app DGA) |
| 1.6 | `to-rows.js`: mã `TI:IR`, `TI:TGD`, `TI:RATIO`, `TI:DCR`, `TI:EXC`, `TI:POL`, `TI:HV`, `TI:OIL`; xu hướng và đối chiếu dùng lại nguyên vẹn |
| 1.7 | `report.js`: ghi vào template BBTN TI 3 pha |
| 1.8 | Nhập MRCT theo pha; tgδ từ file máy đo (nếu có mẫu) |
| 1.9 | `criteriaKeys`: `TI_IR2_MIN`, `TI_TGD_NEW_MAX`, `TI_TGD_SVC_MAX`, `TI_TGD_WATCH`, `TI_DCR_XX_MAX`… |
| 1.10 | Test (fixture giả, từng ngưỡng, `cycleMatrix`, xuất BBTN), Hướng dẫn, mở ô TI trên trang chính |

**Cần từ chủ dự án:** template TI 3 pha; 1–2 BBTN TI đã điền (lắp mới và định kỳ); test report xuất xưởng; file MRCT mẫu của TI.

### GĐ 2. TU kiểu tụ (CVT) ⏳ (chờ template TU)

| Bước | Việc |
|---|---|
| 2.1 | Đối chiếu Bảng 14 với PDF gốc, lập `cycleMatrix` |
| 2.2 | Gói `types/tu/`, `units: ['set3']`, biến thể `cvt`; `nameplate`: Um, tỷ số, số cuộn, cấp chính xác, C1, C2, Ctổng, số tầng tụ, loại điện môi (N.1–N.4) |
| 2.3 | IR sơ cấp (Bảng 15) và thứ cấp (>200 MΩ) |
| 2.4 | tgδ và C **từng tầng tụ**: giới hạn tgδ theo loại điện môi; C lệch XX ≤5 % và trong −5…+10 % nameplate; tgδ toàn TU ≤1 % |
| 2.5 | Tỷ số; R một chiều thứ cấp (≤5 %); thử cảm ứng 80 % Bảng 18 (thời gian 100/f × 60 s, ≥15 s) |
| 2.6 | `to-rows.js` (`TU:IR`, `TU:TGD`, `TU:CAP`, `TU:RATIO`, `TU:DCR`, `TU:HV`), `report.js`, `criteriaKeys` (`TU_*`) |
| 2.7 | Test, Hướng dẫn, mở ô TU |

**Cần từ chủ dự án:** template TU CVT; BBTN đã điền; số tầng tụ thường gặp; file CPC 100 hoặc máy đo tgδ.

### GĐ 3. Kháng dầu 500 kV ⏳ (chờ template KH cả hai cấu hình)

| Bước | Việc |
|---|---|
| 3.1 | Đối chiếu Bảng 3 và Điều 57–69 với PDF gốc, lập `cycleMatrix` |
| 3.2 | Gói `types/kh/`: hai cấu hình **3 pha rời** (nhóm `BANK_1P`, 3 máy) và **3 pha chung** (một máy), `units: ['single', 'set3']` |
| 3.3 | Dùng lại mô-đun MBA: IR, PI, tgδ, R một chiều, sứ xuyên, DFR, độ ẩm, dầu, PD, FRA. Không đổi mã MBA; chỉ gọi lại |
| 3.4 | **BCT kháng** qua Lõi TI: 3 pha rời → A, B, C + N máy A/B/C; 3 pha chung → A, B, C, N |
| 3.5 | Hạng mục mới: trở kháng (±5 % nameplate, ±2 % trung bình 3 pha); IR lõi/gông (>500 MΩ mới, >100 MΩ vận hành) |
| 3.6 | `to-rows.js` (`KH:*`), `report.js` cho hai template, `criteriaKeys` (`KH_*`) |
| 3.7 | Test cả hai cấu hình, Hướng dẫn, mở ô Kháng dầu |

**Cần từ chủ dự án:** template và BBTN đã điền cho **cả hai cấu hình**; nameplate kháng; sơ đồ và máy đo trở kháng; có kháng trung tính hay không.

### GĐ 4. MC SF6 ≥110 kV ⏳ (chờ template MC và file máy đo)

| Bước | Việc |
|---|---|
| 4.1 | Đối chiếu Bảng 19–21 với PDF gốc, lập `cycleMatrix` |
| 4.2 | Gói `types/mc/`, cấu hình **số chỗ cắt mỗi pha**: 1 (110–220 kV), 2 hoặc 4 (500 kV); 1 hay 3 bộ truyền động |
| 4.3 | IR sơ cấp (≥1000 MΩ, 2500 V); mạch điều khiển (≥2 MΩ) |
| 4.4 | R tiếp xúc **từng chỗ cắt** và cả pha; lệch giữa các pha ≤50 %; giới hạn NSX nhập theo thiết bị |
| 4.5 | Thời gian đóng/cắt từng chỗ cắt; độ không đồng thời giữa các pha và trong một pha (Bảng 20: đóng 5 / 3,3 ms, có PIR 10 / 6,7 ms; cắt 3,3 / 2,5 ms) |
| 4.6 | Tụ phân áp (C, tgδ) và điện trở đóng trước theo chỗ cắt, nếu có |
| 4.7 | Cuộn đóng/cắt (R, điện áp thao tác 85 % / 70 %), động cơ tích năng, tiếp điểm phụ (≤50 Ω / ≤1 Ω) |
| 4.8 | SF6: độ ẩm (<200 ppmv hoặc điểm sương ≤−5 °C), độ tinh khiết 98,5 / 97 %, SO₂ 2 / 12 ppmv (khối SF6 dùng chung) |
| 4.9 | Nhập file CIBANO 500 / TM1800 / EGIL và máy đo R tiếp xúc (khi có file mẫu) |
| 4.10 | `to-rows.js` (`MC:RC`, `MC:T`, `MC:SYNC`, `MC:SF6`…), `report.js` cho 3 template, `criteriaKeys` (`MC_*`), test, Hướng dẫn, mở ô MC |

**Cần từ chủ dự án:** template và BBTN đã điền cho MC 1, 2 và 4 chỗ cắt; giới hạn NSX (thời gian, R tiếp xúc, R cuộn); file xuất máy đo thời gian và R tiếp xúc.

### GĐ 5–6. DCL, CSV và các loại khác ⬜
- DCL: IR, R tiếp xúc mạch chính và dao tiếp địa, tiếp điểm phụ, thao tác, liên động, cao áp (≤35 kV).
- CSV: IR phần chính và đế, dòng rò tổng và thành phần điện trở, nhiệt độ 3 pha, bộ đếm sét.
- Các loại khác làm theo quy trình 2.3.

### Rủi ro và cách xử lý

| Rủi ro | Cách xử lý |
|---|---|
| Tách Lõi TI làm đổi kết quả BCT của MBA | Giữ khóa cũ; ảnh chụp test MBA là điều kiện chặn; tách trong commit riêng, dễ hoàn lại |
| Ma trận chu kỳ trong bản văn bản QĐ 1901 bị vỡ cột | Đối chiếu PDF gốc trước mỗi GĐ; ghi số trang vào chú thích mã |
| Template mỗi đơn vị khác nhau | Ánh xạ ô nằm riêng trong `report.js` của từng gói |
| Chưa có file máy đo | Nhập tay trước; thêm bộ nhập file khi có mẫu |
| Migration chưa chạy | App kiểm tra; khi thiếu `SET_3P` thì báo rõ, không tạo nhóm |

## 6. Tóm tắt hạng mục và tiêu chí (khi NSX không quy định)

App có ô nhập giới hạn NSX cho từng thiết bị; ô trống thì dùng QĐ 1901. Nơi QĐ không có con số, app không tự đặt ngưỡng.

| Loại | Hạng mục và tiêu chí chính |
|---|---|
| **TI** (Bảng 9–13) | IR sơ cấp theo Bảng 10; IR thứ cấp ≥200 MΩ; tgδ ≤0,5 % (mới) / ≤1 % (vận hành), ≥0,7 % → đo 1 năm/lần; R một chiều lệch xuất xưởng ≤5 %; từ hóa ≤3000 V / ≤2400 V; cao áp thứ cấp 3 kV/1 phút (80 %); SF6 <200 ppmv, độ tinh khiết >98,5 / 97 %; DGA Bảng 12 |
| **TU** (Bảng 14–18) | IR sơ cấp theo Bảng 15 (loại tụ, khô >50 MΩ); thứ cấp >200 MΩ; tgδ khối tụ N.1–N.4 (mới 0,5 / 0,2 / 0,2 / 0,1 %; vận hành 0,8 / 0,3 / 0,3 / 0,15 %), toàn TU ≤1 %; điện dung lệch xuất xưởng ≤5 % và trong −5…+10 % nameplate; R một chiều ≤5 %; thử cảm ứng 80 % Bảng 18, thời gian 100/f × 60 s (≥15 s); rỉ điện môi → thay ngay |
| **KH dầu** (Bảng 3, Điều 57–69) | Như MBA với IR, PI, tgδ, R một chiều, sứ, DFR, BCT, độ ẩm, dầu, PD, FRA; IR lõi/gông >500 MΩ (mới), >100 MΩ (vận hành); trở kháng ±5 % nameplate và ±2 % trung bình 3 pha |
| **MC** (Bảng 19–21) | IR sơ cấp ≥1000 MΩ (2500 V); mạch điều khiển ≥2 MΩ; độ không đồng thời Bảng 20 (đóng 5 / 3,3 ms, có PIR 10 / 6,7 ms; cắt 3,3 / 2,5 ms); R tiếp xúc giữa pha ≤50 %; tiếp điểm phụ ≤50 Ω hoặc ≤1 Ω; thao tác 85 % / 70 %; SF6 <200 ppmv hoặc điểm sương ≤−5 °C, độ tinh khiết 98,5 / 97 %, SO₂ 2 / 12 ppmv; thời gian, cuộn đóng/cắt, động cơ theo NSX |
| **DCL** (Bảng 22–23) | IR sơ cấp ≥1000 MΩ; mạch điều khiển ≥2 MΩ; R tiếp xúc mạch chính và dao tiếp địa lệch giữa pha ≤50 %; tiếp điểm phụ ≤50 Ω / ≤1 Ω; thao tác 3 lần tay, 3 lần từ xa; liên động; cao áp Bảng 23 (≤35 kV) |
| **CSV** (Bảng 26) | IR phần chính ≥1000 MΩ (2500 V), đế ≥2 MΩ (1000 V); Irò ≤2 mA hoặc ≤1,3 × Irò* bình thường, 2–2,8 mA cảnh báo, >2,8 mA tách khỏi vận hành; dòng rò thành phần điện trở ≤4 lần giá trị khởi đầu; nhiệt độ 3 pha lệch ≤10 °C; bộ đếm sét |

> Bảng 3, 9, 14, 19, 22, 26 trong bản QĐ 1901 dạng văn bản bị vỡ cột. Ma trận hạng mục × chu kỳ phải đối chiếu với **bản PDF gốc** trước khi viết mã.

## 7. Thông tin chủ dự án cần chuẩn bị

Đặt trong `Test/Template/<Loại>/`, **không đưa lên Git**. BBTN mẫu cần xóa hoặc thay số chế tạo và tên trạm.

### 7.1 Chung cho mọi loại

| # | Tài liệu | Dùng để |
|---|---|---|
| 1 | Template BBTN trống (.docx) của đơn vị, mỗi biến thể / cấp điện áp một file | Ghi số liệu vào đúng ô khi xuất BBTN |
| 2 | 1–2 BBTN đã điền (.docx hoặc .pdf), gồm cả lần sau lắp đặt và lần định kỳ | Hiểu cách ghi, nhập BBTN cũ làm xu hướng |
| 3 | Test report xuất xưởng (pdf/xlsx) | So sánh xuất xưởng, giá trị khởi đầu |
| 4 | Tên máy đo đang dùng và **file xuất của máy** (mỗi loại 1 file mẫu) | Nhập số liệu tự động |
| 5 | Mẫu phiếu QLTN cho loại đó (nếu có) | Gửi sang QLTN |
| 6 | Quy trình thí nghiệm hoặc kiểm định của đơn vị, tài liệu đào tạo | Hướng dẫn đo từng hạng mục |
| 7 | Tiêu chí riêng của đơn vị (nếu khác QĐ 1901) | Giá trị mặc định ở trang Tiêu chí |
| 8 | ~~Quyết định phạm vi BBTN và biến thể làm trước~~ — đã chốt (xem đầu file) | Thiết kế biểu mẫu |
| 9 | (Tùy chọn) Ảnh thiết bị hoặc bản vẽ | Chế độ ảnh, bấm bộ phận để mở hạng mục |

### 7.2 Riêng từng loại

| Loại | Thông số nameplate cần có | Biến thể / mẫu cần | Máy đo và file thường gặp |
|---|---|---|---|
| **TI** | Um, tỷ số từng cuộn, số cuộn thứ cấp, cấp chính xác và công suất từng cuộn, ALF/FS, Kssc, C (nếu kiểu tụ), cách điện (dầu/SF6/khô) | Kín dầu ≥110 kV; ≤35 kV; SF6; TI xuyến | MRCT (.pdbxml / PDF), CPC 100 (.xml), máy đo tgδ |
| **TU** | Um, tỷ số từng cuộn, số cuộn thứ cấp, cấp chính xác, C1/C2/Ctổng (CVT), loại điện môi tụ N.1–N.4, hệ số nhiệt α (nếu có) | Kiểu tụ (CVT); kiểu cảm ứng | CPC 100, máy đo tgδ, máy đo tỷ số |
| **Kháng dầu** | Q (MVAr), Uđm, Iđm, trở kháng/điện cảm định mức, tổ đấu, sứ (S/N, C1, tgδ), BCT, có điểm nối đất lõi/gông ra ngoài không, kháng trung tính (nếu có) | 500 kV **3 pha rời** và **3 pha chung**: mỗi cấu hình một template + một BBTN đã điền | Như MBA (tgδ, DCR, DIRANA, FRA, MRCT); cách đo trở kháng (sơ đồ, máy đo) |
| **MC** | Ur, Ir, **số chỗ cắt mỗi pha (1 / 2 / 4)**, có tụ phân áp (C mỗi chỗ cắt) / điện trở đóng trước, truyền động (lò xo / thủy lực / khí nén), 1 hay 3 bộ truyền động, áp suất SF6 định mức / cảnh báo / khóa; **giới hạn NSX**: thời gian đóng/cắt, R tiếp xúc tối đa (mỗi chỗ cắt hay cả pha), R cuộn đóng/cắt, thời gian tích năng | SF6 110–220 kV (1 chỗ cắt); 500 kV **2 chỗ cắt** và **4 chỗ cắt**: mỗi loại một template + một BBTN đã điền | CIBANO 500, TM1800, EGIL (file .xml/.csv), máy đo R tiếp xúc, máy đo SF6 (điểm sương, độ tinh khiết, SO₂) |
| **DCL** | Ur, Ir, kiểu (quay giữa, hai trụ, pantograph…), có dao tiếp địa, truyền động; giới hạn R tiếp xúc NSX | Theo cấp điện áp | Máy đo R tiếp xúc |
| **CSV** | Ur, Uc (MCOV), dòng phóng định mức, cấp năng lượng, có khe hở không, loại bộ đếm sét / đồng hồ dòng rò, Irò* sau lần đóng điện đầu | Có khe hở; không khe hở | Máy đo dòng rò thành phần điện trở (LCM…), camera nhiệt |

## 8. Kiểm thử

- **GĐ 0**: `npm test` giữ nguyên ảnh chụp MBA; test loại giả xác nhận lõi không còn phụ thuộc MBA; test từng khối dùng chung.
- **Mỗi loại**: fixture số liệu giả có test từng ngưỡng ở mục 6 (dưới, đúng và vượt ngưỡng); test `cycleMatrix` theo lý do thí nghiệm; test xuất BBTN; test mục Hướng dẫn.
- Chạy thử trên localhost bằng Playwright trước khi đẩy lên nhánh triển khai.
