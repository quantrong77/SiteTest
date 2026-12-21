# Kế hoạch mở rộng loại thiết bị: TI, TU, MC, Kháng dầu, DCL, CSV và các loại sau

Trạng thái: **đã duyệt hướng làm (08/12/2026)**, đang thực hiện Giai đoạn 0 (xong 0.1). **Đã nhận template TI, TU, Kháng, MC và file chuẩn bị (08/12/2026)**, xem mục 5 "Kết quả đọc template". Nhánh: `claude/thiet-bi-chung`. Kế hoạch chi tiết từng bước: mục 5. Căn cứ: QĐ 1901/QĐ-EVNNPT, Điều 9 (Bảng 3, kháng dầu), 10 (TI), 11 (TU), 12 (MC), 13 (DCL), 15 (CSV); Chương VII (Điều 57–69, kháng dầu).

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
| TU | Kiểu tụ (CVT); 500 kV có loại 1 pha |
| Kháng dầu 500 kV | Hai cấu hình: **3 pha rời** (tổ 3 máy 1 pha) và **3 pha chung** (một máy). 3 pha rời: **mỗi máy một BBTN**, một lần thí nghiệm cho cả tổ, xuất 3 file |
| R cách điện thứ cấp TI, TU | Theo hãng sản xuất (bảng cấu hình được); không có quy định hãng thì dùng QĐ 1901 |
| Số liệu tham chiếu | Chưa có BBTN xuất xưởng thì dùng BBTN sau lắp đặt |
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
3. ~~`workflow_guides`: khóa theo loại thiết bị~~: bảng đã có cột `class_code`, không cần migration.

Không đổi khóa `bbtn-mba.*`, dữ liệu và biên bản MBA cũ.

## 4. Giai đoạn

| GĐ | Nội dung | Phụ thuộc |
|---|---|---|
| **0. Lõi** | Trang chính Thí nghiệm hiện trường; khung trang con; gỡ `'MBA'` gắn cứng (`app.js`, `catalog-ui.js`, `factory-ui.js`, `import-report-ui.js`, `library.js`); `variants`, `cycleMatrix`, `units`, `features`; khối dùng chung đầu tiên; migration `SET_3P`; loại giả trong test | Không cần template. MBA giữ nguyên, ảnh chụp test không đổi |
| **1. TI** | Kín dầu ≥110 kV; BBTN 3 pha, mỗi pha một S/N; số cuộn thứ cấp và tỷ số cấu hình theo máy; tỷ số, R một chiều, từ hóa, cực tính, R thứ cấp và nhập MRCT dùng **khối Lõi TI** (tách từ BCT); phần riêng TI: R cách điện sơ cấp (Bảng 10), tgδ sơ cấp, cao áp thứ cấp, dầu/DGA. Biến thể khác (≤35 kV, SF6, kiểu hở) làm sau | Template TI |
| **2. TU** | Kiểu tụ (CVT): IR, tgδ và C từng tầng tụ (C1, C2…), tỷ số, R một chiều thứ cấp; BBTN 3 pha. Kiểu cảm ứng (cuộn dây): IR sơ cấp Bảng 15, R một chiều sơ cấp + thứ cấp, thử cách điện vòng dây bằng điện áp cảm ứng (Bảng 18) | Template TU, TU_CU |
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

**0.2 Gỡ `'MBA'` ghi cứng trong giao diện ✅** (08/12/2026)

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
- **Đã làm thêm:**
  - Khai báo `groupKind` cho loại thiết bị (MBA `BANK_1P`, mặc định `SET_3P`) và hàm `EquipmentTypes.classOf`.
  - Trang Thông tin chung chỉ hiện ô file xuất xưởng và mục kiểm tra "Số liệu xuất xưởng" khi loại có chức năng `factory` (`Readiness.check` nhận thêm `factory`).
  - Đang mở trang của chức năng mà loại không có (vd trang 3D) thì tự về Thông tin chung.
  - Nhập BBTN cũ đọc file theo loại của trang con đang mở và ghi `state.type` cho loại khác MBA.
  - `workflow_guides` đã có cột `class_code`, nên **không cần migration số 3** ở mục 3.
  - Kết quả: 363 test đạt. Chạy trên localhost: thanh bên MBA giữ nguyên; loại thử không có chức năng tùy chọn thì ẩn 5 mục (Xuất xưởng, Nhập BBTN cũ, 3D, Phụ lục chụp sóng OLTC, Phụ lục BBTN).

**0.3 Khối Lõi TI `js/domain/blocks/ct-core.js` ✅** (08/12/2026)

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
- **Kết quả:**
  - Khối `CtCore` gồm: `grids` (dựng lưới), `evaluate` (đánh giá), `tapRows` (hàng đầu phân dòng), `exGrid` (lưới từ hóa), `classLimit` (giới hạn sai số theo cấp chính xác, IEC 61869-2), `LAYOUTS` (bố trí cột `ti`, `bank1p`, `threePhase`).
  - MBA `schema.js`, `evaluate.js` và hộp nhập MRCT gọi khối này.
  - Biểu mẫu BCT của MBA giống hệt bản cũ ở 18 cấu hình (so JSON trước / sau). Ảnh chụp test `evaluate.json` và `to-rows.json` (có hàng trăm dòng BCT) không đổi.
  - Test mới: `test/ct-core.test.js` (6 test). Tổng 369 test đạt.
- **Để lại cho GĐ 1:**
  - Hàm `ct.rows` / `ct.cells` (dòng CSDL, ô BBTN): `to-rows.js` và `bct-appendix.js` của MBA vẫn giữ nguyên.
  - Hộp nhập MRCT gán file theo pha cho TI: xong ở GĐ 1.8 (`ui/types/ti/mrct-dialog.js` riêng, dùng chung bộ đọc/gộp `mrct.js` và khung `#mrctDialog`).
  - Viết hai phần này khi làm gói TI, vì cần mã hạng mục `TI:*` và template TI.

**0.4 Trang chính "Thí nghiệm hiện trường" và khung trang con ✅** (08/12/2026)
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
- **Kết quả:**
  - Trang chính `js/ui/home-ui.js` (mục đầu thanh bên) gồm:
    - thẻ "Biên bản đang mở" với nút Tiếp tục;
    - ô loại thiết bị lấy từ `EquipmentTypes.catalog()`: loại chưa có gói hiện "Sắp có", kèm điều QĐ 1901;
    - danh sách "Biên bản gần đây" (12 biên bản, bỏ lần nhập xuất xưởng, lọc theo loại; loại chưa có gói không có nút Mở).
  - Mở app thì vào trang chính. Nút **Mới** mở trang chính, thay cho hộp chọn loại cũ (đã bỏ).
  - Các trang của biên bản có dòng đường dẫn `Thí nghiệm hiện trường › <Loại> › <S/N – Trạm>`. Các trang dùng chung (CSDL, Danh mục, Tiêu chí, Thư viện, Quản trị, Trợ giúp) không có dòng này.
  - Đã có sẵn từ trước, không cần sửa thêm:
    - Loại thiết bị đi theo `state.type`. Biên bản mới ghi loại, biên bản và bản nháp cũ không ghi loại thì mở thành MBA.
    - Mở biên bản từ CSDL, file .json hoặc BBTN cũ đều vào đúng trang con theo loại.
    - Không thêm cột CSDL.
  - Test `test/trang-chinh.test.js` (3 test); tổng 372 test đạt; `tsc` đạt.
  - Chạy trên localhost (máy tính và điện thoại):
    - mở app thì vào trang chính;
    - bấm ô MBA thì vào Thông tin chung;
    - dòng đường dẫn hiện S/N và trạm, bấm vào thì về trang chính;
    - tải lại trang thì vẫn giữ biên bản đang mở.

**0.5 Hướng dẫn và bàn giao GĐ 0 ✅**
- Cập nhật `docs/HUONG_DAN_SU_DUNG.md` và trang Trợ giúp: trang chính, chọn loại, ảnh chụp mới.
- Cập nhật `docs/PHAN_CONG.md` (C107).
- Chạy thử trên localhost, rồi báo chủ dự án để quyết định gộp.

Kết quả:
- Hướng dẫn có mục `TN` Trang chính (ảnh 26-trang-chinh), dòng trên bản đồ chức năng, bước "Mới" trong Bắt đầu nhanh, dòng đường dẫn trong Bố cục.
- Trợ giúp theo ngữ cảnh: trang `home` mở mục Trang chính.
- Chụp lại cả 26 ảnh (các trang biên bản giờ có dòng đường dẫn, thanh bên có mục trang chính).
- 372 test đạt.

### Kết quả đọc template và file chuẩn bị (08/12/2026)

Nguồn:
- Template trong `Test/Template/Loai/` (12 file .docx kèm .pdf).
- File chuẩn bị `WebApp_BBTN_MBA/docs/chuanbi.docx`.

Các file mẫu đều là BBTN đã điền số liệu thật, nên **không đưa lên Git**. Khi dùng làm fixture test phải thay số chế tạo, tên trạm và tên người.

**Đặc điểm chung của các template**
- Mỗi template có tiêu đề cho mọi số cuộn nhị thứ (TI 3–8 cuộn, TU 2–4 cuộn, BCT kháng 4–7 cuộn) và cho mọi số tiếp điểm MC (1–4), nhưng chỉ có bảng cho cấu hình của máy đang thí nghiệm.
  → App **sinh bảng theo cấu hình** và bỏ các tiêu đề không dùng khi xuất. Mỗi loại cần **một template chung**, không cần một file cho mỗi cấu hình.
- Trang 1 có danh sách hạng mục kèm dấu ✓ và cột "Đánh giá". App tự điền theo kết quả đánh giá.
- Các template TI 110 / 220 / 500 kV cùng bố cục, chỉ khác số cuộn. Các template MC 1, 2, 4 chỗ cắt và có/không tụ phân áp cũng cùng bố cục, chỉ khác cấu hình.

**Trả lời trong file chuẩn bị** (đưa vào thiết kế)

| Nội dung | Chốt |
|---|---|
| Số liệu xuất xưởng | Tạm chưa có. Dùng **BBTN sau lắp đặt làm giá trị tham chiếu** (giá trị khởi đầu) khi thiếu BBTN xuất xưởng |
| Máy đo, file | CPC 100, Megger MRCT. MC dùng TM1800 (file lưu trữ .arc) |
| Phiếu QLTN | Không có → `features.qltn = false` cho các loại mới |
| Quy trình đơn vị | Gửi sau. Phần Hướng dẫn đo viết sau |
| Thông số nameplate | Đọc từ thông số kỹ thuật, BBTN xuất xưởng, **BBTN lịch sử** (nhập file cũ), hoặc người dùng nhập/sửa |
| TU | Đa số điện môi loại N.1 (mặc định N.1) |
| Kháng | Nối đất lõi/gông đưa ra ngoài: người dùng đánh dấu, mặc định **không có** |
| MC | Điện trở đóng trước và tụ phân áp: người dùng đánh dấu. Truyền động mặc định **lò xo**, có thể chọn thủy lực / khí nén. Giới hạn NSX lấy từ BBTN xuất xưởng hoặc **bảng tiêu chuẩn theo hãng và cấp điện áp** do người dùng nhập |
| **R cách điện thứ cấp TI, TU** | Theo hãng sản xuất, cấu hình được. Hãng không quy định thì dùng QĐ 1901 (≥200 MΩ) |

**Bảng giới hạn R cách điện thứ cấp theo hãng** (từ ảnh trong `chuanbi.docx`; đo 1000 V DC, thiết bị dưới 1 kV đo 500 V DC). Đây là **giá trị mặc định**, Admin sửa được:

| Hãng | TI: kiểu | TI: Rcđ tối thiểu | TU: kiểu | TU: Rcđ tối thiểu |
|---|---|---|---|---|
| ABB (Hitachi) | IMB | ≥1 MΩ | WN/WP/WS, KN/KP | ≥5 MΩ |
| Arteche | CA / UT / KA | ≥200 MΩ | DDB/DFK, DDN/DFN | ≥200 MΩ |
| Emek | (mới) | ≥50 MΩ | — | — |
| Sieyuan | LVB (mới) | ≥3000 MΩ | TYD (mới) | ≥1000 MΩ |
| Areva | IT | ≥50 MΩ | CCV | ≥50 MΩ |
| Alstom | — | — | CCV | ≥25 MΩ |
| GE | IOSK | ≥25 MΩ | CCV | ≥50 MΩ |
| Không có quy định NSX | | ≥200 MΩ (QĐ 1901) | | ≥200 MΩ |

Cách đánh giá theo ảnh:
- Đạt khi R ≥ giới hạn NSX, hoặc ≥200 MΩ khi NSX không quy định.
- Không đạt khi R thấp hơn giới hạn.
- Nếu không đạt, app hiện lời nhắc theo thứ tự: vệ sinh và sấy hộp đấu dây → đo lại → ghi giá trị thực tế (không ghi giá trị ngưỡng) → liên hệ NSX → nếu cần thì đăng ký thí nghiệm kiểm chứng.
- Kết quả có thêm trạng thái **"Kiểm tra lại"**: đã vệ sinh, sấy, chờ đo lại.

→ Bảng này là trường hợp đầu tiên của **"Tiêu chuẩn theo hãng"**. MC cũng sẽ dùng (thời gian, R tiếp xúc theo hãng và cấp điện áp). Đề xuất bảng CSDL mới `maker_criteria` (`class_code`, `maker`, `model_pattern`, `voltage_kv`, `key`, `value`, `note`) kèm migration. App tìm giới hạn theo thứ tự: giới hạn nhập riêng cho thiết bị → giới hạn theo hãng và kiểu → QĐ 1901.

**Chủ dự án đã đồng ý cả 4 đề xuất trong ngoặc (08/12/2026)**:
1. **Kháng 3 pha rời**: template và PDF cho thấy **mỗi máy một BBTN** (pha A, B, C riêng; bảng vẫn có cột A, B, C, N nhưng chỉ điền cột của máy đó và N). Điều này khác quyết định "một BBTN cho cả 3 pha". (Đề xuất: một lần thí nghiệm cho cả tổ 3 máy, xuất 3 BBTN, mỗi máy một file, giống MBA 1 pha; vẫn so sánh trở kháng và R một chiều giữa 3 máy.)
2. **TU 500 kV**: template chỉ có pha A, tức TU 1 pha. (Đề xuất: TU hỗ trợ cả bộ 3 pha và 1 pha.)
3. **TU sơ đồ 3, 4**: template có tiêu đề nhưng chưa có bảng. (Đề xuất: làm sơ đồ 1 và 2 trước; khi có mẫu thì thêm sơ đồ nhiều tầng tụ C11, C12…)
4. **MC thao tác đóng ở 75 % UĐK** theo template; kế hoạch đang ghi 85 %. (Sẽ đối chiếu QĐ 1901 Bảng 19 bản PDF gốc; giới hạn để Admin sửa được.)

### GĐ 1. TI kín dầu ≥110 kV ✅ (ô TI đã mở trên trang chính)

Template: `TI_dau_110kV`, `TI_dau_220kV`, `TI_dau_500kV`. Cùng một bố cục nên dùng **một template TI chung**.

| # | Hạng mục trong BBTN | Bảng | Đánh giá |
|---|---|---|---|
| 1 | Kiểm tra bên ngoài | Lời văn | Đạt / không đạt |
| 2 | Điện trở cách điện (ghi t °C) | Dòng: Sơ cấp–(các TC + vỏ); Thứ cấp i–(TC khác + vỏ), i = 1…n; cột A, B, C | Sơ cấp theo Bảng 10; thứ cấp **theo hãng** (bảng trên), mặc định 200 MΩ |
| 3 | tgδ và điện dung (quy về 20 °C) | Sơ đồ 1 (GST) và sơ đồ 2 (UST, có đầu đo): pha, U kV, tgδ, C pF | tgδ ≤0,5 % mới / ≤1 % vận hành, ≥0,7 % → đo hằng năm; C so với lần trước / XX |
| 4 | Đặc tính từ hóa | Mỗi pha, mỗi cuộn: 3 điểm U(V) / I(mA), ghi đầu đo (vd. 1S1-1S3) | Ghi nhận; so XX / lần trước; xu hướng |
| 5 | Cực tính | Lời văn: P1+, P2−; S1+ | Đạt / không đạt |
| 6 | Tỷ số biến | Mỗi cuộn, đầu phân dòng S1-S2…S1-S6; A, B, C: tỷ số đo, sai số % | Sai số theo cấp chính xác từng cuộn |
| 7 | R một chiều thứ cấp **quy về 75 °C** | Như bảng tỷ số; Ω | Lệch XX ≤5 % (thiếu XX → so BBTN sau lắp đặt) |
| 8 | Cao áp xoay chiều | Pha, cuộn, U kV, thời gian, kết quả | Theo Bảng 13 (80 % khi đã vận hành) |

| Bước | Việc |
|---|---|
| 1.1 ✅ | Đối chiếu Bảng 9 (Điều 10) với PDF gốc, lập `cycleMatrix` |
| 1.2 ✅ (tầng nghiệp vụ) | Gói `types/ti/`: mã `TI`, `units: ['set3']`, biến thể `oil110`, `features: { importReport, factory }`. `nameplate`: hãng, kiểu, Um, Iđm, **số cuộn (3–8)**, tỷ số từng cuộn và đầu phân dòng, cấp chính xác, công suất từng cuộn, S/N từng pha |
| 1.3 ✅ | Hạng mục 4, 5, 6, 7 dùng **khối Lõi TI** (cột A, B, C). Hạng mục 2, 3, 8 viết riêng cho TI |
| 1.4 ✅ | Bảng **"Tiêu chuẩn theo hãng"** (giới hạn Rcđ thứ cấp), migration `maker_criteria`, trang Tiêu chí thêm mục theo hãng; trạng thái "Kiểm tra lại" |
| 1.5 ✅ | `report.js`: sinh bảng theo số cuộn, bỏ tiêu đề "TI có k cuộn" không dùng, điền dấu ✓ và cột Đánh giá trang 1, danh sách máy đo |
| 1.6 ✅ | **Nhập BBTN TI cũ (.docx, PDF)**: đọc nameplate và số liệu → BBTN lịch sử, giá trị tham chiếu |
| 1.7 ✅ | `to-rows.js`: hạng mục `TI_IR`, `TI_TGD`, `TI_EXC`, `TI_POL`, `TI_RATIO`, `TI_DCR`, `TI_HV` (cột `item` của `measurements`) |
| 1.8 | Nhập file máy đo theo pha. **CPC 100 (.xml) ✅**: mỗi file một pha; từ hóa từng cuộn (mốc 25/50/75 % và khuỷu, dùng chung bộ đọc với BCT của MBA) và tỷ số card CTRatio (card không ghi đầu cuộn → người dùng chọn hàng, app gợi ý theo tỷ số định mức); file có nhiều cuộn hơn cấu hình tự mở thêm cuộn (`ti/import-cpc.js`, `ui/types/ti/cpc-dialog.js`). **Megger MRCT (.pdbxml, PDF) ✅**: kế thừa bộ đọc và gộp file của BCT (`Mrct.parsePdbxml`, `parsePdfItems`, `mergeFiles`, `excitation`); CT gán theo pha (tên file / tên CT), lõi → cuộn (mã lõi lớn như 14 xếp sau), đầu S1-Sk → hàng; điền tỷ số + sai số (định mức khi ô trống), R một chiều, từ hóa, cực tính (khi ô trống); báo trùng ô và hàng chưa khai (`ti/import-mrct.js`, `ui/types/ti/mrct-dialog.js`) |
| 1.9 ✅ | Hướng dẫn sử dụng phần `TI` (khởi tạo, mục 1–8, nhập CPC 100 / MRCT); F1 trong biên bản TI mở đúng phần TI; bỏ `preview` → ô TI bấm được không cần `?preview=1`. Test theo ngưỡng, số cuộn, xuất BBTN, nhập file đã có ở các bước trước |

**Còn thiếu:** không (CPC 100 và MRCT đã có; MRCT thử bằng file BCT cùng định dạng).

**Kết quả 1.1–1.3, 1.7 (08/12/2026), gói ở chế độ `preview`:**
- **1.1 Ma trận Bảng 9 mục II** (PDF gốc trang 24–25), cột Sau lắp đặt / Sau 1 năm / 1 / 3 / 6 năm:
  - bên ngoài, cách điện (4 dòng), tgδ, R một chiều: SAT, Y1, P3, P6;
  - từ hóa, tỷ số: SAT, Y1, P6;
  - cực tính: SAT, Y1;
  - thử AC cuộn thứ cấp: SAT.
  - Định kỳ 1 năm không có hạng mục nào. Dầu thí nghiệm theo NSX (ghi chú a); đo lường không thuộc BBTN này.
- **Gói `js/domain/types/ti/`** (`schema`, `evaluate`, `to-rows`, `index`):
  - Bộ 3 máy 1 pha, nhóm `SET_3P`. Số chế tạo pha A là máy chính (`meta.serial`); pha B, C nhập ở `meta.serialB`, `meta.serialC`.
  - Mỗi pha là một thiết bị `TI` trong CSDL.
  - Số cuộn 1–8. Đầu phân dòng theo cuộn, mặc định S1-S2…S1-S6. Cấp chính xác theo cuộn.
- **Đánh giá:**
  - R sơ cấp theo Bảng 10, nội suy nhiệt độ.
  - R thứ cấp: giới hạn NSX nhập theo thiết bị, không có thì ≥200 MΩ.
  - tgδ theo Bảng 11 (mới 0,5 %, vận hành 1 %); từ 0,7 % → "Cần xem xét", đo 1 năm/lần.
  - Từ hóa: ghi nhận; cảnh báo khi điện áp nâng >3000 / 2400 V.
  - Tỷ số: sai số so với tỷ số định mức theo hàng, giới hạn theo cấp chính xác (IEC 61869-2; QĐ không nêu ngưỡng).
  - R một chiều quy về 75 °C. Chưa có lịch sử → giá trị khởi đầu. Có lịch sử → dòng Xu hướng so với giá trị khởi đầu (XX → sau lắp đặt → lần sớm nhất), ≤5 %.
  - Thử AC cuộn thứ cấp: 3 kV / 60 s (mới), 80 % khi đã vận hành.
- **Ngưỡng Admin chỉnh được:** 9 khóa `TI_*` trong `QD.LIMITS`.
  - `LIMIT_INFO.type = 'TI'`.
  - `Criteria.list(type)` và `changedText(type)` lọc theo loại, nên trang Tiêu chí và kết luận MBA không đổi.
- **Chế độ `preview` của registry:** gói đã nạp vào app; `EquipmentTypes.ready('TI') = false`; trang chính hiện ô TI "Đang phát triển".
- Khối Lõi TI thêm `dcrRefOf`, `nameplateRatio` và `exLastS` theo cuộn. MBA không đổi (ảnh chụp test giữ nguyên).
- Test: `test/ti.test.js` (11 test, số liệu giả).

**Giao diện TI (08/12/2026; mở chính thức ở 1.9):**
- Khởi tạo:
  - Bước ① nhập số chế tạo pha A, B, C. Chọn từ danh mục: bộ 3 máy (nhóm `SET_3P`) điền đủ 3 số chế tạo, không chọn pha / template theo pha.
  - Bước ② điền thông số từ CSDL (`rated`: tỷ số, cấp chính xác, công suất) và BBTN cũ.
  - Bước ④ (`TypeUI.TI.configStep`): số cuộn 1–8; đầu phân dòng và cấp chính xác từng cuộn; giới hạn R cách điện của NSX.
  - Cấu hình cuộn lấy theo BBTN TI gần nhất (`cfgFromHist`).
- Loại không có số liệu xuất xưởng: không hiện khối Test report, không báo "chưa có số liệu xuất xưởng".
- Đổi số chế tạo pha B, C cũng tải lại lịch sử.
- Các trang chung dùng được không cần sửa: nhập theo hạng mục, nhập từng ô, đối chiếu, tổng hợp, xu hướng, báo cáo hiện trường.

**1.5 Xuất BBTN TI (08/12/2026):**
- Mẫu trống tạo từ một BBTN TI 220 kV của đơn vị, **để ngoài repo** (`Template/TI/BBTN_TI.docx`; `tools/build_embedded.py` nhúng với khóa `TI`):
  - giữ trang 1 (thông tin chung, bảng 8 hạng mục, ghi chú, kết luận, khung ký), các đề mục kết quả và phần thiết bị thí nghiệm;
  - bỏ mọi số liệu, số chế tạo, tên trạm, tên người, ảnh chữ ký, số biên bản; bỏ các bảng số liệu và đề mục "Biến dòng điện có k cuộn nhị thứ";
  - chân trang "Trang x/y" dùng trường NUMPAGES (mẫu gốc ghi cứng tổng số trang).
- `js/domain/types/ti/report.js`:
  - trang 1: ghi theo (hàng, cột) của bảng 0; số chế tạo 3 pha cách nhau dấu phẩy; tự thêm đơn vị VA, kV, A, (A/A); ngày ký theo ngày thí nghiệm;
  - bảng hạng mục: ✓ và đánh giá như MBA (người dùng chọn ở Tổng hợp, không thì theo app); hạng mục không thực hiện để trống, sau đề mục ghi "Không thực hiện.";
  - bảng số liệu dựng theo số cuộn / đầu phân dòng đã cấu hình, chèn ngay sau đề mục: cách điện, tgδ (sơ đồ 1, 2), từ hóa (mỗi pha một bảng; cột điểm khuỷu khi có), tỷ số (tiêu đề 2 tầng, sai số tự tính), R một chiều **quy về 75 °C** (đề mục ghi "t = … oC, quy đổi về 75 oC"), thử AC;
  - nhiệt độ đo ghi vào đề mục; kết quả cực tính ghi tiếp sau đề mục;
  - `check(tpl)`: mẫu phải có trang 1 "BIẾN DÒNG ĐIỆN" và đủ 8 đề mục. Mẫu thiếu đề mục: bảng chèn trước "THIẾT BỊ THÍ NGHIỆM" và báo trong thông báo xuất.
- `app.js`: template theo loại thiết bị.
  - Loại khác MBA không dùng mẫu MBA thay thế.
  - Template tự nạp của TI lưu riêng `bbtn-mba.customTemplate.TI`; khóa của MBA giữ nguyên.
  - Nạp nhầm mẫu MBA cho TI: từ chối, nêu đề mục thiếu.
  - Danh sách mẫu MBA không hiện mẫu TI.
- Bước ④ của TI hiện mẫu đang dùng và nút "Chọn file template…"; máy chưa có mẫu (GitHub Pages) có hướng dẫn nạp.
- Kiểm tra: `test/ti-report.test.js` (6 test, template giả lập); xuất thử trên localhost, mở bằng Word: 3 trang, bố cục đúng; MBA xuất như cũ.

**1.4 Tiêu chuẩn theo hãng (08/12/2026):**
- Migration `20261208000200_maker_criteria.sql` (chủ dự án chạy): bảng `maker_criteria` (`class_code`, `maker`, `model_pattern`, `voltage_kv`, `key`, `value`, `note`).
  - Đọc: người đã đăng nhập; sửa: Admin (RLS).
  - Có sẵn 12 dòng R cách điện thứ cấp TI, TU theo bảng trên (khóa `SEC_IR_MIN`). Chạy lại an toàn, dòng đã sửa giữ nguyên.
- `js/domain/maker-criteria.js` (`MakerCriteria`): tra dòng khớp nhất.
  - Hãng khớp theo từ ("GE" khớp "GE Grid", không khớp "GEC"); nhiều tên cách nhau dấu phẩy.
  - Kiểu khớp theo tiền tố (bỏ dấu cách, gạch); để trống = mọi kiểu.
  - Dòng có kiểu / cấp điện áp được ưu tiên hơn dòng chỉ có hãng.
  - Bảng mặc định trong mã nguồn trùng số liệu migration (có test đối chiếu): dùng khi chưa đăng nhập hoặc chưa chạy migration.
- Đánh giá R cách điện thứ cấp TI: nhập riêng cho thiết bị → theo hãng (hãng, kiểu, điện áp định mức) → QĐ 1901 ≥200 MΩ; cột giới hạn ghi rõ nguồn.
- Không đạt: ghi hướng xử lý (vệ sinh, sấy hộp đấu dây → đo lại → ghi giá trị thực → liên hệ NSX → thí nghiệm kiểm chứng).
- **"Kiểm tra lại"**: mục 2 có ô chọn "Kiểm tra lại (đã vệ sinh, sấy, chờ đo lại)". Dòng thứ cấp không đạt chuyển "Cần xem xét"; hạng mục ghi "Kiểm tra lại" (trang 1 BBTN); sơ cấp không đạt thì vẫn "Không đạt".
- Trang Bộ tiêu chí:
  - hiện ngưỡng của loại thiết bị đang mở (trước đây luôn hiện ngưỡng MBA);
  - thêm bảng "Tiêu chuẩn theo hãng" cho TI (sau này TU, MC); Admin sửa, thêm, bỏ dòng;
  - chỉ lưu khi bảng đã tải từ CSDL; báo rõ khi CSDL chưa có bảng.
- `js/data/maker-criteria-repo.js`: tải khi đăng nhập, bản sao trên máy `bbtn-mba.makerCriteria`.
- Test: `test/maker-criteria.test.js` (4 test).

**1.6 ✅ Nhập BBTN TI cũ (.docx, PDF):**
- `js/domain/types/ti/import-report.js` (`TiImportReport`): đọc tuần tự đoạn và bảng theo đề mục, nhận dạng dòng theo nội dung
  (ô "kS1-kSx", chữ pha), không theo số thứ tự bảng — chịu được bảng ngắt trang, hai sơ đồ tgδ chung một bảng, số cuộn khác nhau.
- Trang 1: nameplate, bỏ đơn vị, số chế tạo 3 pha (tách "," ";" hoặc "/"), ngày, nhiệt độ, độ ẩm, đánh giá Kiểm tra bên ngoài / cực tính.
- Số liệu: cách điện (giữ nhãn hàng), tgδ (UST → sơ đồ 2), từ hóa theo "+ Pha X", tỷ số (suy tỷ số định mức khi các pha khớp ≤ 0,2 %,
  có cảnh báo soát nameplate), R một chiều (ghi nhiệt độ quy đổi nếu BBTN đã quy đổi), điện áp xoay chiều (phút → giây).
- Số cuộn và đầu ra mỗi cuộn suy từ số liệu (đầu phân dòng chỉ tính hàng có số liệu).
- PDF (BBTN TI cũ chủ yếu lưu PDF): `blocksOfPdf` dựng lại đoạn / bảng từ toạ độ chữ (PdfText, PDF scan qua OCR) rồi đọc như .docx —
  gom dòng theo y, cột theo dòng tiêu đề bảng (bỏ ô trùm nhiều cột, nhận tiêu đề nhiều tầng so le), bảng từ hoá không tiêu đề gom theo
  vị trí, nhãn hai dòng ghép với dòng số liệu, bỏ đầu / chân trang lặp lại. Mở "Soát cạnh PDF" như MBA.
- Thử trên 3 BBTN mẫu (ngoài repo): .docx 220 / 500 kV đọc đủ (110 kV .docx gần như trống); PDF 110 / 220 / 500 kV đọc 225 / 156 / 174 ô,
  PDF 220 / 500 kV trùng khớp bản .docx; trích bằng PDF.js 3.11.174 (thư viện app dùng) cho kết quả giống hệt.
- Test: `test/ti-import.test.js` (6 test, khối giả lập), `test/ti-import-pdf.test.js` (3 test, toạ độ chữ giả lập).

**GĐ 1 xong:**
- 1.9 Hướng dẫn, mở ô TI ✅.
- Gửi sang QLTN ✅ (08/12/2026): phiếu “Thí nghiệm biến dòng điện” (`LAB_BIEN_DONG_DIEN_…`), bảng theo số cuộn ở mục 2, 4, 6, 7 — tên ô đối chiếu đủ trên phiếu thật TI 220 kV và 500 kV — cùng một mẫu (`js/domain/types/ti/qltn.js`); giao diện và dấu trang dùng chung với MBA (`QltnForms` theo loại thiết bị).

### GĐ 2. TU kiểu tụ (CVT) ⏳ (ô TU đã mở, nhập BBTN TU cũ .docx / PDF, gửi sang QLTN, nhập Doble M4000; còn file CPC 100 + TD1)

Template: `TU_220kV_Sodo1`, `TU_220kV_Sodo2`, `TU_500kV_Sodo2`.

| # | Hạng mục | Bảng | Đánh giá |
|---|---|---|---|
| 1 | Kiểm tra bên ngoài | Lời văn | |
| 2 | Điện trở cách điện (t °C) | Sơ cấp–(TC + vỏ); Thứ cấp i–(TC khác + vỏ), 2–4 cuộn; A, B, C | Sơ cấp theo Bảng 15; thứ cấp **theo hãng**, mặc định 200 MΩ |
| 3 | R một chiều thứ cấp (mΩ, t °C) | Thứ cấp i (1a1n, 2a2n, dadn); A, B, C | Lệch XX / lần đầu ≤5 % |
| 4 | Cực tính | Lời văn: A+, N−; a, da + | |
| 5 | Tỷ số biến | Pha × (Usơ cấp/Uthứ cấp i, sai số %) | Sai số theo cấp chính xác |
| 6 | tgδ và C (quy về 20 °C) | **Sơ đồ 1**: cả TU, GND, tgδ, C NSX, C đo. **Sơ đồ 2**: C1, C2, Ctổng từng pha, GST, C NSX, C đo | tgδ theo loại điện môi (mặc định N.1); C lệch NSX −5…+10 %, lệch lần đầu ≤5 % |

| Bước | Việc |
|---|---|
| 2.1 ✅ | Đối chiếu Bảng 14 với PDF gốc, lập `cycleMatrix` |
| 2.2 ✅ | Gói `types/tu/`, `units: ['set3', 'single']` (500 kV 1 pha), biến thể `cvt`; nameplate: hãng, kiểu, Um, tỷ số, **số cuộn (1–4)**, cấp chính xác, công suất, điện dung; loại điện môi ở cấu hình |
| 2.3 ✅ | Chọn **sơ đồ đo tgδ** (1: cả TU; 2: C1, C2, Ctổng) theo từng biên bản |
| 2.4 ✅ | IR (giới hạn theo hãng `MakerCriteria` TU), R một chiều (mΩ, quy 75 °C, xu hướng), tgδ/C, tỷ số TU |
| 2.5 | ✅ `report.js` (bảng 1–4 cuộn, theo sơ đồ), `to-rows.js` (`TU_IR`, `TU_DCR`, `TU_POL`, `TU_RATIO`, `TU_TGD`), `criteriaKeys` (14 khóa `TU_*`). ✅ Nhập BBTN TU cũ .docx / PDF (`tu/import-report.js`, khối dùng chung `blocks/report-blocks.js`) |
| 2.6 ✅ | Test (`test/tu.test.js`), Hướng dẫn phần `TU`, F1, mở ô TU |
| 2.8 ✅ | Tỷ số đo ở điện áp thấp (máy chỉ tạo ~10 kV): bảng `tu.rlv` — U thứ cấp lần 1, 2 → trung bình, tỷ số đo, quy đổi về U sơ cấp định mức (như PTRatio của app Android); sai số tỷ số theo IEC 61869 (Kđm / Kđo − 1), áp dụng cho cả TI và TI chân sứ MBA (`CtCore` tùy chọn `iecErr`; chủ dự án chốt 09/12/2026, ảnh chụp `evaluate.json`, `to-rows.json` cập nhật — chỉ dòng BCT) |
| 2.9 ✅ | Tỷ số định mức TU từ điện áp: bảng `tu.rated` — Uđm HV (kV) ÷ √3; Uđm LVk (V) ÷ √3 (mặc định) hoặc ÷ 3; Kđm = Uđm HV pha / Uđm LVk pha; ô trống theo nameplate (thay ô “Tỷ số định mức cuộn k”, ô cũ chỉ còn đọc khi không có nameplate) |
| 2.7 ✅ | Gửi sang QLTN: phiếu “Thí nghiệm biến điện áp kiểu tụ” (`LAB_BIEN_DIEN_AP_KIEU_TU_…`, `tu/qltn.js`) — bảng 2 / 3 / 4 cuộn, sơ đồ tgδ 1 / 2; tên ô đối chiếu đủ trên phiếu thật (09/12/2026). Sơ đồ 3, 4 (C11, C12, C13 + cột đối tượng đo) thêm 09/12/2026 |
| 2.10 ✅ | TU nhiều tầng tụ: sơ đồ tgδ 3, 4 (như phiếu QLTN) và 5 (C1 chia 4 phần, chỉ trong app); nhập file .txt Doble M4000 (`tu/import-m4000.js`, hộp thoại `ui/types/tu/m4000-dialog.js`) — xếp tầng theo số trong tên (C11+C2 / C1-1+C2 là tầng dưới), tự chọn sơ đồ. Thử trên 2 file thật (3 tầng, 4 tầng) |
| 2.11 ✅ | **TU kiểu cảm ứng** (`cfg.variant 'ind'`, Bảng 14 mục I): mẫu riêng `TU_CU` (bản trống `Template/TU/BBTN_TU_CU.docx` ngoài repo, tạo từ BBTN của đơn vị — trang 1 không có ô điện dung, mục 6 thử cách điện vòng dây); R một chiều có hàng sơ cấp (Ω); IR sơ cấp Bảng 15 (cấp điện áp từ tỷ số nameplate, cột nhiệt độ ≥ t đo); mục 6 kiểm điều kiện thử (80 % Bảng 18, f >50 Hz, thời gian 100/f × 60 s ≥15 s); nhập BBTN cũ .docx / PDF tự nhận kiểu theo tiêu đề. Phiếu QLTN TU cảm ứng chưa có. **Chưa đối chiếu:** cột chu kỳ Bảng 14 mục I (bản markdown QĐ 1901 vỡ cột) — `cycleMatrix` vẫn theo TU kiểu tụ |

**Kết quả GĐ 2 (09/12/2026):**
- **2.1 Ma trận Bảng 14 mục II** (PDF gốc trang 30), cột Sau lắp đặt / Sau 1 năm / 1 / 3 / 6 năm:
  - bên ngoài, cách điện: SAT, Y1, P3, P6; tgδ / C: SAT, Y1, P3; tỷ số, R một chiều: SAT, P3, P6; cực tính: SAT.
  - Thử AC cuộn thứ cấp (mục 10, SAT) **không có trong template** của đơn vị → chưa đưa vào biểu mẫu. Định kỳ 1 năm không có hạng mục.
- **Đánh giá** (`tu/evaluate.js`):
  - R sơ cấp TU kiểu tụ >50 MΩ (Bảng 15 cho TU kiểu cuộn dây: xem 2.11); thứ cấp: NSX nhập riêng → theo hãng → >200 MΩ; "Kiểm tra lại" như TI.
  - R một chiều mΩ, quy về 75 °C, lưu làm giá trị khởi đầu; dòng Xu hướng ≤5 % so với giá trị khởi đầu; chênh lệch giữa pha chỉ ghi nhận.
  - Tỷ số: định mức từng cuộn từ nameplate (`220000:√3/110:√3/110:3`, `500000/√3 / 100/√3 / 100`) hoặc nhập ở mục 5; sai số = (đo − định mức) / định mức. Vượt cấp chính xác (IEC 61869-3: 0,1…3; 3P, 6P) → **Cần xem xét**, không kết luận không đạt (đo ở điện áp thấp, không thay kiểm tra đo lường).
  - tgδ: sơ đồ 1 toàn TU ≤1 %; sơ đồ 2 theo điện môi N.1…N.4, mới / vận hành; ≥0,7 % → đo 1 năm/lần. Điện dung −5…+10 % định mức; ≤5 % so với giá trị khởi đầu (Xu hướng).
- Thử với số liệu của 3 BBTN mẫu: sai số tỷ số tính ra khớp BBTN 220 kV sơ đồ 2 và 500 kV (−0,06 %; −0,202 / +0,283 %). BBTN 220 kV sơ đồ 1 (máy Doble M4100) ghi sai số ngược dấu.
- **Xuất BBTN**: mẫu trống `Template/TU/BBTN_TU.docx` (ngoài repo) tạo từ BBTN 220 kV sơ đồ 2: giữ trang 1, 6 đề mục, thiết bị thí nghiệm; bỏ số liệu, tên, chữ ký, số biên bản; chân trang NUMPAGES. App chèn dòng "Biến điện áp có n cuộn nhị thứ.", "Đo ở nhiệt độ", bảng theo số cuộn / sơ đồ; TU 1 pha để trống cột B, C như mẫu 500 kV. Thử trên localhost (1 pha, 2 cuộn, sơ đồ 2): bố cục khớp mẫu.
- **Giao diện**: bước ④ (1 pha / 3 pha, số cuộn, ký hiệu đầu cuộn, cấp chính xác, sơ đồ, điện môi, giới hạn NSX). Lõi thêm `TypeUI[code].rebuildCfg` để loại thiết bị khai báo khóa cấu hình làm đổi biểu mẫu. Cấu hình lấy theo BBTN TU gần nhất (`cfgFromHist`).

**Còn thiếu:** file CPC 100 + TD1 mẫu.

### GĐ 3. Kháng dầu 500 kV ✅ phần chính (09/12/2026)

**Đã xong:** gói `types/kh/` (3.1–3.5, 3.7): biểu mẫu 3 pha / 3 pha rời, BCT 4–7 cuộn, đánh giá (ngưỡng mới `KH_IMP_NP` 5 %, `KH_IMP_PHASE` 2 %), `to-rows.js`, xuất BBTN (mẫu trống ngoài repo, `Template/KH/BBTN_KH.docx`), ô Kháng điện dầu mở trên trang chính, gửi sang QLTN (phiếu `LAB_KHANG_DAU`, tên ô đối chiếu phiếu thật). Phiếu QLTN đặt tên lệch: bảng 7 cuộn R một chiều dùng chữ `6cuon`; R một chiều 6 cuộn, ô đầu phân dòng cuộn 6 là `5S1S1`; từ hóa 6 cuộn pha C cuộn 4 là `Phac_3S1_4S4`; tỷ số 7 cuộn, ô sai số pha B cuộn 1 S1-S4 trùng tên ô pha A (app bỏ qua, báo nhập tay).
Nhập BBTN KH cũ dạng PDF (3.6, `kh/import-report.js`, đọc theo toạ độ chữ vì bảng sứ có ô gộp nhiều tầng; thử trên 4 BBTN mẫu: 3 pha chung, pha A, B, C). Tính trung gian lấy từ app mobile (PEval1, màn Reactor và Power Trans/Reactor Resistance): XL = 2π·50·L, R = XL·tanφ, Zđm từ L; R một chiều quy đổi theo vật liệu (đồng 235, nhôm 245). Độ lệch pha giữ công thức QĐ 1901 (Rmax − Rmin)/RTB (app mobile chia cho Rmin). **Còn lại:** nhập BBTN KH .docx, đọc bảng từ hóa BCT, quy tắc xu hướng riêng, kiểm tra tỷ số BCT theo đầu phân dòng.

(Ban đầu: đã có template; đã chốt: 3 pha rời mỗi máy một BBTN)

Template: `KH500KV_3P` (một máy 3 pha) và `KH500kV_phaA` (máy 1 pha, kèm PDF pha A, B, C).

| # | Hạng mục | Bảng | Ghi chú |
|---|---|---|---|
| 1 | Kiểm tra bên ngoài | | |
| 2 | IR cuộn dây; IR lõi / gông | (A, B, C, N)–vỏ: R15, R60, R600, Kht, PI, U; lõi–vỏ, gông–vỏ, lõi–gông (2500 V); bảng quy về 20 °C (hệ số K) | Như MBA; lõi/gông >500 MΩ mới, >100 MΩ vận hành; chỉ hiện khi có điểm nối đất đưa ra ngoài |
| 3 | tgδ sứ | Sứ A, B, C, N: kiểu, hãng, S/N; C1 (tgδ, C1, Rcđ, UST 10 kV), tap–vỏ (tgδ, C2, GAR 0,5 kV); bảng quy về 20 °C (loại sứ, K) | Dùng lại mô-đun sứ MBA |
| 4 | tgδ cuộn dây | (A, B, C, N)–vỏ: tgδ, C, U, GND; quy về 20 °C (K2) | Như MBA |
| 5 | R một chiều | AN, BN, CN, ΔR từng pha, ΔR(A, B, C) | Như MBA (≤2 %) |
| 6 | **Trở kháng** | AN, BN, CN (Ω) | Mới: ±5 % nameplate, ±2 % trung bình 3 pha |
| 7 | Độ ẩm cách điện cứng | | Như MBA (DFR) |
| 8 | **BCT chân sứ** | KTBN, IR, từ hóa, cực tính, tỷ số, R một chiều; cột A, B, C, N; 4–7 cuộn | **Khối Lõi TI** |

| Bước | Việc |
|---|---|
| 3.1 | Đối chiếu Bảng 3, Điều 57–69 với PDF gốc, lập `cycleMatrix` |
| 3.2 | Gói `types/kh/`: hai cấu hình. **3 pha chung**: một máy, một BBTN. **3 pha rời**: tổ 3 máy (`BANK_1P`), mỗi máy một BBTN |
| 3.3 | Nameplate: Q (MVAr), Uđm, Iđm, tổ đấu, trở kháng định mức, sứ (kiểu, hãng, S/N, C1, C2), có điểm nối đất lõi/gông (mặc định không), BCT (số cuộn, tỷ số, cấp) |
| 3.4 | Dùng lại mô-đun MBA cho mục 2, 3, 4, 5, 7 (chỉ gọi, không sửa). BCT qua Lõi TI: 3 pha chung → A, B, C, N; 3 pha rời → mỗi BBTN có pha của máy đó và N |
| 3.5 | Viết mới: trở kháng, IR lõi/gông. Với 3 pha rời, so sánh trở kháng và R một chiều **giữa 3 máy** của tổ |
| 3.6 | `report.js` cho 2 template (sinh bảng BCT 4–7 cuộn), nhập BBTN KH cũ, `to-rows.js` (`KH:*`), `criteriaKeys` (`KH_*`) |
| 3.7 | Test cả hai cấu hình, Hướng dẫn, mở ô Kháng dầu |

### GĐ 4. MC SF6 ≥110 kV ⏳ (còn nhập BBTN .docx)

**Trạng thái (09/12/2026):** xong 4.1 (Bảng 19 mục II đối chiếu PDF gốc trang 35–36; mức thao tác theo QĐ 1901 là đóng 85 %, cắt 70 % DC / 85 % AC — template ghi 75 % là mức thử thấp hơn, app chấp nhận; cao hơn → cần xem xét), 4.2 (gói `types/mc/`, cấu hình ở dưới), 4.3 (giới hạn NSX nhập cho thiết bị và khóa `maker_criteria` của MC: `T_OPEN_*`, `T_CLOSE_*`, `RC_MAX`, `COIL_R_*`, `MOTOR_T_MAX`, `SF6_P_ALARM`), 4.4 (ngưỡng `MC_*`), 4.5 phần xuất BBTN và `to-rows.js` (mẫu trống `Template/MC/BBTN_MC.docx` ngoài repo, tạo từ mẫu 500 kV 4 chỗ cắt), 4.7 (test, hướng dẫn, mở ô MC). Gửi sang QLTN xong (phiếu “Thí nghiệm máy cắt SF6”, `mc/qltn.js`, tên ô đối chiếu phiếu thật 09/12/2026). Nhập BBTN MC cũ dạng PDF xong (`mc/import-report.js`, đọc toạ độ chữ, nhận cả mẫu cũ của đơn vị và BBTN app xuất; thử trên 4 BBTN mẫu: 220 kV 1 chỗ cắt, 500 kV 2 chỗ cắt có / không tụ phân áp, 500 kV 4 chỗ cắt hai trụ thủy lực). Nhập file TM1800 xong (4.6: `js/data/instruments/tm1800.js` đọc file lưu trữ .arc — bản ghi nén PKWARE DCL, tự giải; `mc/import-tm1800.js` điền bảng thời gian; thử trên file .arc thật 8 lần thử). Còn: nhập BBTN MC .docx.

Template: `MC_SF6_220kV` (1 chỗ cắt), `MC_SF6_500kV_2 buong cat`, `..._co tu phan ap`, `MC_SF6_500kV_4 buong cat`. Dùng **một template MC chung**.

**Cấu hình** (nhập ở bước Chuẩn bị, sinh bảng theo cấu hình):
- Số chỗ cắt mỗi pha: 1, 2, 3, 4. Ô ghi dạng `A1:… A2:…` trong cùng ô pha, như template.
- Truyền động: lò xo (mặc định) / thủy lực / khí nén; **1 bộ hay 3 bộ** truyền động; 3 bộ có thể "hai trụ truyền động mỗi pha" (cuộn đóng/cắt A1, A2).
- Có điện trở đóng trước (PIR): có / không.
- Có tụ phân áp: có / không.

| # | Hạng mục | Nội dung bảng |
|---|---|---|
| 1 | Kiểm tra sơ bộ, thao tác | Thao tác tay 3 lần; đóng điện ở 75 % UĐK; cắt điện ở 70 % UĐK (đạt / không) |
| 2 | Điện trở cách điện | Sơ cấp–đất (5000 V); giữa tiếp điểm khi cắt **từng chỗ cắt**; mạch điều khiển; cuộn đóng; cắt 1; cắt 2; động cơ (500 V) |
| 3 | R một chiều cuộn đóng, cắt 1, cắt 2 | Theo pha, theo trụ truyền động |
| 4 | Động cơ tích năng | R một chiều, dòng tích năng, thời gian tích năng |
| 5 | Thời gian và R tiếp xúc mạch chính | Từng chỗ cắt: R tiếp xúc (µΩ), t cắt cuộn 1, t cắt cuộn 2, t đóng, t điện trở đóng trước (nếu có), thời gian CO, thời gian chết O–0,3 s–CO; **không đồng thời trong pha và giữa các pha** (cắt 1, cắt 2, đóng) |
| 6 | R tiếp xúc tiếp điểm phụ | Danh sách hàng kẹp, loại a/b, Ω (số dòng tùy ý) |
| 7 | Khí SF6 | Áp lực, độ ẩm (ppm), độ tinh khiết, SO₂ + SOF₂, HF, tiếp điểm áp lực cấp 1, cấp 2 (1 bộ: một giá trị; 3 bộ: theo pha) |
| 8 | Điện dung tụ phân áp | C từng tụ 1–4 theo pha (khi có tụ) |
| 9 | Cao áp xoay chiều | |
| 10 | Áp lực truyền động thủy lực / khí nén | ΔP/t mỗi chu trình, thời gian nạp từ 0 đến Pđm (khi không phải lò xo) |

| Bước | Việc |
|---|---|
| 4.1 | Đối chiếu Bảng 19–21 với PDF gốc, lập `cycleMatrix`; kiểm mức 75 % / 70 % UĐK |
| 4.2 | Gói `types/mc/`; nameplate: hãng, kiểu, Ur, Ir, Isc, S/N từng pha, cấu hình ở trên |
| 4.3 | **Tiêu chuẩn theo hãng và cấp điện áp** (bảng `maker_criteria`): t đóng / cắt, R tiếp xúc tối đa, R cuộn, thời gian tích năng; ưu tiên số liệu BBTN xuất xưởng của máy |
| 4.4 | Đánh giá: IR ≥1000 MΩ, mạch điều khiển ≥2 MΩ; R tiếp xúc lệch giữa pha ≤50 % và ≤ giới hạn NSX; không đồng thời theo Bảng 20 (có / không PIR); SF6 theo Bảng 21; tiếp điểm phụ |
| 4.5 | `report.js` (sinh bảng theo số chỗ cắt và số bộ truyền động, ghi ô `A1:…`), nhập BBTN MC cũ, `to-rows.js` (`MC:IR`, `MC:COIL`, `MC:MOTOR`, `MC:RC`, `MC:T`, `MC:SYNC`, `MC:AUX`, `MC:SF6`, `MC:CAP`, `MC:HYD`) |
| 4.6 | Nhập file TM1800 (.arc) ✅ |
| 4.7 | Test 4 cấu hình mẫu, Hướng dẫn, mở ô MC |

### GĐ 5–6. DCL, CSV ✅ và các loại khác ⬜
- DCL ✅ (`js/domain/types/dcl/`, 21/12/2026): 7 mục theo BBTN mẫu của đơn vị. Có thao tác, liên động, tiếp điểm phụ, thời gian thao tác; IR sơ cấp và mạch điều khiển; R tiếp xúc (dòng đo, mạch chính, dao tiếp địa 1–2); động cơ; cao áp (Bảng 23, chỉ ≤35 kV); R tiếp điểm phụ (1 bảng hoặc theo pha). Cấu hình: 1 / 3 bộ truyền động, số dao tiếp địa, động cơ. Ma trận chu kỳ theo Bảng 22 (PDF gốc trang 39–40).
- CSV ✅ (`js/domain/types/csv/`, 21/12/2026): 6 mục theo BBTN mẫu của đơn vị. Có bên ngoài và nhiệt độ 3 pha; IR cả bộ, từng phần tử, phần đế; dòng rò tổng, đồng hồ, thành phần điện trở, sóng hài bậc 3; Uref tại Iref; bộ đếm sét; tổn hao công suất (theo mẫu đơn vị, ghi nhận). Cấu hình: 1–4 phần tử mỗi pha. Ma trận theo Bảng 26 mục II (PDF gốc trang 43). Chưa có: CSV có khe hở (mục I).
- Mẫu BBTN trống tạo ngoài repo (`Template/DCL`, `Template/CSV`) từ BBTN của đơn vị, đã xóa số liệu và tên người.
- Nhập BBTN cũ DCL, CSV ✅ (21/12/2026): .docx và PDF (`dcl/import-report.js`, `csv/import-report.js`, phần chung `js/domain/blocks/import-common.js`).
- BBTN xuất dùng đề mục cột / nhãn hàng đã sửa trên bảng nhập ✅ cho DCL, CSV, KH, MC, TU, TI, KK (`Report.lbl`; chưa sửa thì giữ chữ của mẫu).
- Chưa có: gửi QLTN cho DCL, CSV, KK (cần tên ô phiếu trên QLTN).
- Kháng khô KK ✅ phần chính (`js/domain/types/kk/`, 21/12/2026, nhánh `claude/khang-kho`): kháng trung tính (cột tầng T1, T1+T2, … 1–6 tầng) và kháng hạn dòng (pha A, B, C), QĐ 1901 Điều 16 Bảng 27. 4 mục: bên ngoài; IR phần chính (theo NSX); R một chiều quy về 20 °C (hoặc nhiệt độ NSX) theo Tk 234,5 / 225, so giá trị NSX; trở kháng −0/+10 % hoặc ±5 % so với định mức, điện cảm ghi nhận. Đề mục cột / nhãn hàng sửa được, BBTN xuất dùng nhãn đã sửa. Nhập BBTN cũ .docx (bảng trong text box) và PDF. Phiếu hiện trường KK_KI, KK_KT. Mẫu trống `Template/KK` (ngoài repo). Chưa có: gửi QLTN (cần tên ô phiếu kháng khô trên QLTN).
- Các loại khác làm theo quy trình 2.3.

### Rủi ro và cách xử lý

| Rủi ro | Cách xử lý |
|---|---|
| Tách Lõi TI làm đổi kết quả BCT của MBA | Giữ khóa cũ; ảnh chụp test MBA là điều kiện chặn; tách trong commit riêng, dễ hoàn lại |
| Ma trận chu kỳ trong bản văn bản QĐ 1901 bị vỡ cột | Đối chiếu PDF gốc trước mỗi GĐ; ghi số trang vào chú thích mã |
| Template mỗi đơn vị khác nhau | Ánh xạ ô nằm riêng trong `report.js` của từng gói |
| Chưa có file máy đo | Nhập tay trước; thêm bộ nhập file khi có mẫu |
| Template là BBTN thật (có số chế tạo, tên trạm, tên người) | Không đưa lên Git; fixture test dùng bản đã ẩn danh |
| Giới hạn theo hãng thiếu hoặc sai kiểu máy | Luôn có giá trị dự phòng QĐ 1901; trang Tiêu chí hiện rõ giới hạn đang dùng lấy từ đâu |
| Migration chưa chạy | App kiểm tra; khi thiếu `SET_3P` hoặc `maker_criteria` thì báo rõ và dùng giá trị mặc định |

## 6. Tóm tắt hạng mục và tiêu chí (khi NSX không quy định)

App có ô nhập giới hạn NSX cho từng thiết bị; ô trống thì dùng QĐ 1901. Nơi QĐ không có con số, app không tự đặt ngưỡng.

| Loại | Hạng mục và tiêu chí chính |
|---|---|
| **TI** (Bảng 9–13) | IR sơ cấp theo Bảng 10; IR thứ cấp theo hãng (mặc định ≥200 MΩ); tgδ ≤0,5 % (mới) / ≤1 % (vận hành), ≥0,7 % → đo 1 năm/lần; R một chiều lệch xuất xưởng ≤5 %; từ hóa ≤3000 V / ≤2400 V; cao áp thứ cấp 3 kV/1 phút (80 %); SF6 <200 ppmv, độ tinh khiết >98,5 / 97 %; DGA Bảng 12 |
| **TU** (Bảng 14–18) | IR sơ cấp theo Bảng 15 (loại tụ, khô >50 MΩ); thứ cấp theo hãng (mặc định >200 MΩ); tgδ khối tụ N.1–N.4 (mới 0,5 / 0,2 / 0,2 / 0,1 %; vận hành 0,8 / 0,3 / 0,3 / 0,15 %), toàn TU ≤1 %; điện dung lệch xuất xưởng ≤5 % và trong −5…+10 % nameplate; R một chiều ≤5 %; thử cảm ứng 80 % Bảng 18, thời gian 100/f × 60 s (≥15 s); rỉ điện môi → thay ngay |
| **KH dầu** (Bảng 3, Điều 57–69) | Như MBA với IR, PI, tgδ, R một chiều, sứ, DFR, BCT, độ ẩm, dầu, PD, FRA; IR lõi/gông >500 MΩ (mới), >100 MΩ (vận hành); trở kháng ±5 % nameplate và ±2 % trung bình 3 pha |
| **MC** (Bảng 19–21) | IR sơ cấp ≥1000 MΩ (2500 V); mạch điều khiển ≥2 MΩ; độ không đồng thời Bảng 20 (đóng 5 / 3,3 ms, có PIR 10 / 6,7 ms; cắt 3,3 / 2,5 ms); R tiếp xúc giữa pha ≤50 %; tiếp điểm phụ ≤50 Ω hoặc ≤1 Ω; thao tác 85 % / 70 % (template ghi đóng 75 %, cần đối chiếu PDF gốc); SF6 <200 ppmv hoặc điểm sương ≤−5 °C, độ tinh khiết 98,5 / 97 %, SO₂ 2 / 12 ppmv; thời gian, cuộn đóng/cắt, động cơ theo NSX |
| **DCL** (Bảng 22–23) | IR sơ cấp ≥1000 MΩ; mạch điều khiển ≥2 MΩ; R tiếp xúc mạch chính và dao tiếp địa lệch giữa pha ≤50 %; tiếp điểm phụ ≤50 Ω / ≤1 Ω; thao tác 3 lần tay, 3 lần từ xa; liên động; cao áp Bảng 23 (≤35 kV) |
| **CSV** (Bảng 26) | IR phần chính ≥1000 MΩ (2500 V), đế ≥2 MΩ (1000 V); Irò ≤2 mA hoặc ≤1,3 × Irò* bình thường, 2–2,8 mA cảnh báo, >2,8 mA tách khỏi vận hành; dòng rò thành phần điện trở ≤4 lần giá trị khởi đầu; nhiệt độ 3 pha lệch ≤10 °C; bộ đếm sét |

> Bảng 3, 9, 14, 19, 22, 26 trong bản QĐ 1901 dạng văn bản bị vỡ cột. Ma trận hạng mục × chu kỳ phải đối chiếu với **bản PDF gốc** trước khi viết mã.

## 7. Thông tin chủ dự án cần chuẩn bị

**Đã nhận (08/12/2026):** template TI 110 / 220 / 500 kV, TU 220 kV (sơ đồ 1, 2), TU 500 kV, Kháng 500 kV (3 pha chung, 1 pha), MC 220 kV, MC 500 kV 2 chỗ cắt (có / không tụ phân áp) và 4 chỗ cắt; file trả lời `chuanbi.docx`. Chi tiết ở mục 5.

**Còn thiếu:** file xuất mẫu Megger MRCT và CPC 100 (TI, TU); quy trình thí nghiệm của đơn vị; mẫu TU sơ đồ 3, 4 (nếu dùng); BBTN xuất xưởng (khi có).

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
