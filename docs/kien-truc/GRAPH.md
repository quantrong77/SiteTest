# Graph kiến thức mã nguồn

> Tệp sinh tự động bởi `node tools/arch-graph.mjs` từ mã nguồn — **không sửa tay**. Dữ liệu đầy đủ cho máy đọc: [graph.json](graph.json).
> Kiến trúc và tính năng diễn giải: [../KIEN_TRUC.md](../KIEN_TRUC.md). Kiểm tra còn khớp mã: `node tools/arch-graph.mjs --check`.

## Số liệu

| Thành phần | Số lượng |
|---|---:|
| Tệp Nghiệp vụ (`domain`) | 115 tệp · 23.502 dòng |
| Tệp Dữ liệu (`data`) | 21 tệp · 3.681 dòng |
| Tệp Giao diện cổ điển (`ui`) | 65 tệp · 16.584 dòng |
| Tệp Vỏ React (`react`) | 14 tệp · 1.321 dòng |
| Tệp Phiếu Google Sheet (`gsheet`) | 4 tệp · 2.051 dòng |
| Tệp Edge Function (`edge`) | 1 tệp · 367 dòng |
| Tệp Thư viện (`vendor`) | 4 tệp · 2.335 dòng |
| Tệp Cấu hình nhúng (`config`) | 2 tệp · 0 dòng |
| Global `window.X` khai báo | 207 |
| Loại thiết bị | 8 |
| Bảng / view / hàm SQL | 21 / 9 / 32 |
| Cạnh `uses` / `db` | 795 / 52 |

## Sơ đồ phụ thuộc theo gói

Mũi tên A → B: tệp trong gói A gọi mô-đun của gói B (số trên mũi tên = số cặp tệp). Gói theo loại thiết bị gộp chung vào `domain/types/*` và `ui/types/*` để sơ đồ đọc được; chi tiết từng loại ở mục sau.

```mermaid
flowchart TD
  subgraph react["Vỏ React"]
    react_shell["react/shell"]
    react_pages["react/pages"]
  end
  subgraph ui["Giao diện cổ điển"]
    ui_app["ui/app"]
    ui_pages["ui/pages"]
    ui_types__["ui/types/*"]
  end
  subgraph data["Dữ liệu"]
    data_db["data/db"]
    data_io["data/io"]
    data_instruments["data/instruments"]
  end
  subgraph domain["Nghiệp vụ"]
    domain_core["domain/core"]
    domain_blocks["domain/blocks"]
    domain_types__["domain/types/*"]
  end
  edge["edge"]
  gsheet["gsheet"]
  data_db -->|1| data_io
  data_db -->|4| domain_core
  data_instruments -->|1| domain_core
  data_io -->|3| data_db
  data_io -->|1| domain_blocks
  data_io -->|5| domain_core
  data_io -->|1| domain_types__
  domain_blocks -->|4| domain_core
  domain_blocks -->|1| domain_types__
  domain_types__ -->|42| domain_blocks
  domain_types__ -->|122| domain_core
  react_pages -->|5| react_shell
  react_shell -->|3| react_pages
  ui_app -->|1| data_db
  ui_app -->|3| data_io
  ui_app -->|12| domain_core
  ui_app -->|2| domain_types__
  ui_app -->|37| ui_pages
  ui_app -->|2| ui_types__
  ui_pages -->|24| data_db
  ui_pages -->|3| data_instruments
  ui_pages -->|37| data_io
  ui_pages -->|2| domain_blocks
  ui_pages -->|87| domain_core
  ui_pages -->|4| domain_types__
  ui_pages -->|1| react_shell
  ui_pages -->|27| ui_app
  ui_pages -->|1| ui_types__
  ui_types__ -->|1| data_db
  ui_types__ -->|10| data_instruments
  ui_types__ -->|8| data_io
  ui_types__ -->|1| domain_blocks
  ui_types__ -->|13| domain_core
  ui_types__ -->|28| domain_types__
  ui_types__ -->|7| ui_app
  ui_types__ -->|20| ui_pages
```

## Loại thiết bị

| Mã | Tên | Tính năng bật | Biến thể (căn cứ QĐ 1901) | Tệp nghiệp vụ | Tệp giao diện |
|---|---|---|---|---:|---:|
| MBA | Máy biến áp | appendix, factory, guide, importReport, model3d, ocrSidecar, qltn | — | 20 | 10 |
| TI | Biến dòng điện | importReport, ocrSidecar, qltn | TI kín cách điện dầu ≥110 kV (Điều 10 Bảng 9 mục II) | 9 | 3 |
| TU | Biến điện áp | importReport, ocrSidecar, qltn | TU kiểu tụ (CVT), kín cách điện dầu (Điều 11 Bảng 14 mục II); TU kiểu cuộn dây (cảm ứng) (Điều 11 Bảng 14 mục I, Bảng 15) | 8 | 2 |
| KH | Kháng điện dầu | importReport, ocrSidecar, qltn | Kháng 3 pha chung một máy; Tổ 3 máy 1 pha rời (mỗi máy một BBTN) | 7 | 1 |
| MC | Máy cắt | importReport, ocrSidecar, qltn | Máy cắt SF6 ≥110 kV (Điều 12 Bảng 19 mục II) | 8 | 2 |
| DCL | Dao cách ly, dao tiếp địa | importReport, ocrSidecar | Dao cách ly, dao tiếp địa (Điều 13 Bảng 22) | 6 | 1 |
| CSV | Chống sét van | importReport, ocrSidecar | Chống sét van không khe hở (Điều 15 Bảng 26 mục II) | 6 | 1 |
| KK | Kháng điện khô | importReport, ocrSidecar | Kháng hạn dòng (pha A, B, C) (Điều 16 Bảng 27); Kháng trung tính (nhiều tầng) (Điều 16 Bảng 27) | 6 | 1 |

Mỗi loại có cùng bộ tệp nghiệp vụ: `schema.js` (biểu mẫu ↔ ô DOCX), `evaluate.js` (đánh giá), `to-rows.js` (dòng CSDL), `report.js` (xuất DOCX), `import-report.js` (đọc BBTN cũ), `index.js` (đăng ký). Thêm `qltn.js` khi có phiếu QLTN, `import-<máy đo>.js` khi có bộ đọc máy đo.

## Cơ sở dữ liệu: ai đọc / ghi gì

| Đối tượng | Loại | Khai báo ở migration | Mô-đun dùng |
|---|---|---|---|
| `app_users` | bảng | `20261023000100_field_test_db.sql` | `data/db.js`, `Edge Function backup` |
| `backup_runs` | bảng | `20261223000200_backup_runs.sql` | `data/db.js` |
| `backup_settings` | bảng | `20261223000200_backup_runs.sql` | — (chỉ SQL nội bộ) |
| `bays` | bảng | `20261023000200_substation_bay_hierarchy.sql` | `Edge Function backup` |
| `bushing_k_tables` | bảng | `20261023000400_bushing_k_tables.sql` | `data/db.js`, `Edge Function backup` |
| `criteria_overrides` | bảng | `20261029000600_criteria_overrides.sql` | `data/db.js`, `Edge Function backup` |
| `documents` | bảng | `20261023000100_field_test_db.sql` | `data/db.js`, `Edge Function backup` |
| `equipment` | bảng | `20261023000100_field_test_db.sql` | `data/db.js`, `Edge Function backup` |
| `equipment_classes` | bảng | `20261023000100_field_test_db.sql` | `data/db.js`, `Edge Function backup` |
| `equipment_group_members` | bảng | `20261119000300_equipment_groups.sql` | `data/db.js`, `Edge Function backup` |
| `equipment_groups` | bảng | `20261119000300_equipment_groups.sql` | `data/db.js`, `Edge Function backup` |
| `equipment_location` | bảng | `20261119000200_equipment_location.sql` | `data/db.js`, `Edge Function backup` |
| `field_assignments` | bảng | `20261222000100_field_sync.sql` | `data/db.js`, `Edge Function backup` |
| `field_edits` | bảng | `20261222000100_field_sync.sql` | `Edge Function backup` |
| `library_docs` | bảng | `20261114000700_standards_library.sql` | `data/db.js`, `Edge Function backup` |
| `maker_criteria` | bảng | `20261208000200_maker_criteria.sql` | `data/db.js`, `Edge Function backup` |
| `measurements` | bảng | `20261023000100_field_test_db.sql` | `data/db.js`, `Edge Function backup` |
| `substations` | bảng | `20261023000100_field_test_db.sql` | `Edge Function backup` |
| `test_findings` | bảng | `20261023000100_field_test_db.sql` | `data/db.js`, `Edge Function backup` |
| `test_sessions` | bảng | `20261023000100_field_test_db.sql` | `data/db.js`, `Edge Function backup` |
| `workflow_guides` | bảng | `20261120000100_workflow_guides.sql` | `data/db.js`, `Edge Function backup` |
| `v_bays` | view | `20261023000200_substation_bay_hierarchy.sql` | `data/db.js` |
| `v_equipment` | view | `20261023000100_field_test_db.sql` | `data/db.js` |
| `v_equipment_group_members` | view | `20261119000300_equipment_groups.sql` | `data/db.js` |
| `v_equipment_groups` | view | `20261119000300_equipment_groups.sql` | `data/db.js` |
| `v_equipment_location` | view | `20261119000200_equipment_location.sql` | `data/db.js` |
| `v_session_list` | view | `20261023000100_field_test_db.sql` | `data/db.js` |
| `v_substations` | view | `20261023000200_substation_bay_hierarchy.sql` | `data/db.js` |
| `v_trend` | view | `20261023000100_field_test_db.sql` | `data/db.js` |
| `v_trend_delta` | view | `20261023000100_field_test_db.sql` | `data/db.js` |
| `backup_restore_rows` | hàm (RPC) | `20261224000100_backup_restore.sql` | `data/db.js` |
| `backup_set_schedule` | hàm (RPC) | `20261223000300_backup_schedule.sql` | `data/db.js` |
| `backup_setup_status` | hàm (RPC) | `20261223000200_backup_runs.sql` | `data/db.js` |
| `replace_component` | hàm (RPC) | `20261119000400_component_replacement.sql` | `data/db.js` |
| `replace_group_member` | hàm (RPC) | `20261119000300_equipment_groups.sql` | `data/db.js` |
| `replace_session_data` | hàm (RPC) | `20261023000100_field_test_db.sql` | `data/db.js` |
| `save_session` | hàm (RPC) | `20261220000100_session_dedupe.sql` | `data/db.js` |

Hàm SQL chỉ dùng trong CSDL (trigger, chính sách RLS, gọi từ hàm khác): `can_edit`, `current_role_name`, `equipment_cascade_bay`, `equipment_group_member_check`, `equipment_log_location`, `equipment_sync_location`, `field_can_access`, `field_can_upload`, `field_equipment_ids`, `field_my_jobs`, `field_path_session`, `field_people`, `field_pull`, `field_push`, `field_role_of`, `field_set_assignees`, `field_set_phase`, `guard_app_user_role`, `guard_field_session`, `handle_new_user`, `handle_user_updated`, `is_admin`, `reads_all`, `test_session_set_bay`, `touch_updated_at`.

## Global dùng chung (sổ đăng ký)

Nhiều tệp cùng gán vào một global (mỗi tệp thêm một khóa). Graph không vẽ cạnh tới các global này.

- `QltnForms`: `js/domain/types/mba/qltn.js`, `js/domain/types/ti/qltn.js`, `js/domain/types/tu/qltn.js`, `js/domain/types/kh/qltn.js`, `js/domain/types/mc/qltn.js`
- `TypeUI`: `js/ui/types/mba/ui.js`, `js/ui/types/ti/ui.js`, `js/ui/types/tu/ui.js`, `js/ui/types/kh/ui.js`, `js/ui/types/mc/ui.js`, `js/ui/types/dcl/ui.js`, `js/ui/types/csv/ui.js`, `js/ui/types/kk/ui.js`

## Bảng tra mô-đun

Mỗi dòng: tệp, global khai báo, mô-đun nó gọi (→) và mô-đun gọi nó (←), mô tả lấy từ chú thích đầu tệp.

### Nghiệp vụ (`domain`)

| Tệp | Dòng | Khai báo | Gọi → | ← Được gọi bởi | Mô tả |
|---|---:|---|---|---|---|
| `js/domain/common.js` | 128 | `Common` |  | 65 | Hàm thuần dùng chung cho mọi loại thiết bị: số, định dạng, xếp hạng kết quả, duyệt biểu mẫu, loại lần thí nghiệm và ngày. Không truy cập DOM, mạng hay file. |
| `js/domain/qd1901.js` | 421 | `QD` |  | 27 | Tiêu chí & phép quy đổi theo QĐ 1901/QĐ-EVNNPT (29/09/2025). Mọi ngưỡng ở đây đều trích từ văn bản gốc; chỗ nào QĐ dẫn về nhà sản xuất thì ngưỡng NSX được đọc từ file xuất xưởng / cấu hình, không tự tạo. |
| `js/domain/criteria.js` | 45 | `Criteria` | QD | 17 | Bộ tiêu chí đánh giá: ngưỡng gốc theo QĐ 1901 (QD.LIMITS) và ngưỡng đơn vị đã chỉnh (Admin cấu hình, nạp từ CSDL qua js/data/criteria-repo.js). Lớp nghiệp vụ đánh giá theo Criteria.limits(); khi có ngưỡng khác QĐ 1901, kết quả và kết… |
| `js/domain/maker-criteria.js` | 87 | `MakerCriteria` |  | 5 | Tiêu chuẩn theo hãng (C107 GĐ 1.4): giới hạn của nhà sản xuất theo hãng / kiểu / cấp điện áp, vd R cách điện cuộn thứ cấp TI, TU. Bảng CSDL maker_criteria (Admin sửa ở trang Bộ tiêu chí, nạp qua js/data/maker-criteria-repo.js); chưa nạp… |
| `js/domain/test-items.js` | 39 | `TestItems` | QD | 3 | Hạng mục thí nghiệm dùng chung cho mọi loại thiết bị (MBA, kháng điện, TI, TU…): quy đổi nhiệt độ theo QĐ 1901 và phép so sánh – đánh giá cơ bản. Mỗi loại thiết bị tự dựng câu chữ kết quả (vị trí, tham chiếu) quanh các hàm này. Ngưỡng… |
| `js/domain/trend-inline.js` | 160 | `TrendInline` | Common | 8 | Xu hướng ngay tại ô nhập (hàm thuần): ghép lịch sử đo của cùng thiết bị và cùng đại lượng với giá trị đang nhập, tính % so với mốc khởi đầu (như view v_trend_delta) và so với lần đo trước. Chỉ để tham khảo khi nhập; đánh giá chính thức… |
| `js/domain/trend-forecast.js` | 406 | `TrendForecast` | TrendInline | 3 | Dự báo xu hướng số liệu thí nghiệm (hàm thuần) — chuyển từ dga-webapp (src/domain/dga-logic-forecast.js, cùng tác giả), bỏ phần riêng của khí DGA (lọc dầu → thay bằng mốc giá trị khởi đầu; không cắt tại 0; ngưỡng hai chiều). Mô hình… |
| `js/domain/trend-eval.js` | 299 | `TrendEval` | Common, EquipmentTypes, TrendForecast | 1 | Đánh giá xu hướng theo thiết bị (X46, hàm thuần): tên hạng mục / đại lượng của mọi loại thiết bị, nhóm dòng v_trend_delta thành hạng mục → chuỗi (đại lượng · sơ đồ · nấc) → đường (máy · pha), khung thời gian đánh giá, xếp mức đánh giá… |
| `js/domain/readiness.js` | 102 | `Readiness` | Common | 2 | Bảng kiểm "sẵn sàng so sánh" của một lần thí nghiệm (C105, bước 3 Khởi tạo): đủ thông tin để app so với xuất xưởng và lịch sử chưa, thiếu gì, sửa ở đâu. Hàm thuần: không đánh giá Đạt / Không đạt, chỉ chỉ ra điều kiện so sánh. Mức: ok —… |
| `js/domain/finding-kind.js` | 30 | `FindingKind` |  | 1 | Phân loại dòng đánh giá (C105): bước 6 "Đánh giá theo tiêu chuẩn" (ngưỡng cứng QĐ 1901 / nhà chế tạo / so với XX) và bước 7 "Đánh giá xu hướng" (so với giá trị khởi đầu / lần trước, vd R60@20 giảm > 30 %). Chỉ phân loại để hiển thị:… |
| `js/domain/compare.js` | 80 | `Compare` | TrendInline | 1 | Bảng đối chiếu số liệu (C105, bước 5): mỗi đại lượng đo lần này cạnh giá trị xuất xưởng (XX), mốc khởi đầu và lần trước, kèm % lệch. Dùng cùng cách ghép chuỗi với xu hướng (TrendInline.series: cùng thiết bị, hạng mục, đại lượng, sơ đồ,… |
| `js/domain/site-report.js` | 130 | `SiteReport` | Common | 1 | Báo cáo đánh giá tại hiện trường (C105, bước 8): dựng nội dung báo cáo thành danh sách khối (đoạn, bảng, khung ký) dùng chung cho xem trước trên trang và xuất .docx (DocxTemplate.prependSection). Hàm thuần: không tự đánh giá lại — trạng… |
| `js/domain/bushing-hitachi.js` | 204 | `HitachiBushing` | Common | 3 | Sứ RIP Hitachi Energy: quy đổi tanδ, C về 20 °C và so sánh test report theo "Operating Instructions for Bushings" mục 19.6–19.8 (Bảng 13, 14, 15) — đúng nghiệp vụ file SuRIP_Hitachi_QuyDoi20C.xlsx. T sứ = T môi trường (chưa lắp) \| (2·T… |
| `js/domain/bushing-k.js` | 108 | `BushingK` |  | 7 | Bảng hệ số quy đổi tgδ sứ xuyên về 20 °C: bảng QĐ 1901 có sẵn + bảng theo hãng do admin cấu hình trong CSDL. Tra theo loại cách điện (cột) và nhiệt độ sứ; tgδ20 = tgδ(t) × K (QĐ 1901), bảng theo hãng có thể khai báo ÷ K. |
| `js/domain/equipment-types.js` | 163 | `EquipmentTypes` |  | 35 | Đăng ký loại thiết bị. Mỗi loại khai báo biểu mẫu, cách đánh giá, đọc file xuất xưởng, chuyển sang dòng CSDL và cách ghi BBTN; lõi app (giao diện, CSDL, xuất file) dùng chung cho mọi loại qua giao tiếp này. Kế hoạch mở rộng loại thiết… |
| `js/domain/report.js` | 101 | `Report` | Common | 36 | Phần chung khi làm việc với template BBTN: đọc giá trị sẵn có trong template theo đúng ánh xạ (bảng, hàng, cột) mà biểu mẫu dùng để xuất. tpl là đối tượng DocxTemplate (js/data/docx.js) đã nạp sẵn. |
| `js/domain/records.js` | 68 | `Records` | Common, EquipmentTypes | 6 | Lưu biên bản và Test report xuất xưởng: mô-đun loại thiết bị dựng các dòng số liệu, rồi giao cho kho dữ liệu (repo, mặc định js/data/db.js) ghi. Lớp nghiệp vụ chỉ biết giao tiếp của repo, không biết Supabase. |
| `js/domain/session-save.js` | 116 | `SessionSave` | Common | 3 | Lưu biên bản hiện trường không tạo bản trùng (CSDL: hàm save_session, migration 20261220000100_session_dedupe.sql). Lớp nghiệp vụ, không chạm giao diện: hỏi người dùng qua các hàm `ask` do giao diện truyền vào. run(save, ask, ctx): gọi… |
| `js/domain/abnormal-stats.js` | 184 | `AbnormalStats` | Common, EquipmentTypes | 1 | Thống kê thiết bị có kết quả bất thường (trang "Thống kê bất thường", js/ui/abnormal-ui.js). Đầu vào là dữ liệu CSDL đã đọc (DB.abnormalData): thiết bị, lần thí nghiệm hiện trường, dòng đánh giá Không đạt / Cần xem xét. Không tự đánh… |
| `js/domain/dga-bridge.js` | 117 | `DgaBridge` | Appendix | 1 | Cầu nối nhận kết quả dầu từ app DGA (https://quantrong77.github.io/dga-webapp/?bridge=sitetest). Phụ lục mở DGA ở cửa sổ riêng; người dùng đăng nhập DGA, chọn Trạm/Thiết bị/Pha và biên bản rồi bấm "Gửi sang SiteTest". DGA gửi bảng kết… |
| `js/domain/factory-tree.js` | 170 | `FactoryTree` |  | 1 | Số liệu xuất xưởng (lần thí nghiệm FAT trong CSDL + file .xlsx chỉ nạp trên máy): cây Trạm → Ngăn → Thiết bị → Số chế tạo, tìm nhanh không dấu, và tính các dòng cần cập nhật khi sửa tay giá trị đo. Hàm thuần — không gọi CSDL, không đụng… |
| `js/domain/equipment-specs.js` | 372 | `EquipmentSpecs` |  | 3 | Khởi tạo BBTN theo danh mục: nhận dạng thiết bị trong ngăn (tổ 3 máy 1 pha rời / máy đơn) và dựng thông số kỹ thuật điền đầu biên bản theo thứ tự nguồn CSDL → test report → nhập tay. Hàm thuần — không gọi CSDL, không đụng DOM. |
| `js/domain/oltc-wave.js` | 125 | `OltcWave` |  | 6 | Dạng sóng điện trở động khi chuyển nấc OLTC (chụp sóng): nén để lưu kèm biên bản, giải nén để vẽ, nhận biết bất thường. Nén: R = U/I theo từng mẫu, gộp mỗi `bucket` mẫu thành cặp (nhỏ nhất, lớn nhất) để giữ nguyên các xung hẹp, lượng tử… |
| `js/domain/edit-history.js` | 66 | `EditHistory` |  | 1 | Lịch sử chỉnh sửa số liệu theo hạng mục để hoàn tác (sửa ô, dán, nhập file máy đo, xóa hạng mục). Mỗi bước ghi giá trị CŨ của các ô bị đổi, tách theo hạng mục; hoàn tác lấy bước gần nhất của đúng hạng mục đó. Giữ trong phiên làm việc… |
| `js/domain/appendix.js` | 527 | `Appendix` | Common, Criteria, DfrW, Report | 5 | Phụ lục nối sau BBTN: chụp sóng OLTC (dựng từ số liệu máy đo) và báo cáo SFRA (file .docx xuất từ SFRA Analyzer, https://quantrong77.github.io/-Analysis-SFRA/, nối nguyên văn). Đánh số phụ lục, tóm tắt báo cáo SFRA để hiển thị. |
| `js/domain/dfr.js` | 67 | `Dfr` |  | 5 | Chọn phép đo DFR đại diện và tạo bảng, nội dung phụ lục từ dữ liệu đã chọn. |
| `js/domain/dfr-winding.js` | 168 | `DfrW` | Dfr, QD | 4 | DFR cách điện cuộn dây (mục độ ẩm cách điện rắn): phép đo CHL / CLT / CHT đọc từ CSV DIRANA, chọn lần đo đại diện, dựng phụ lục BBTN. MBA 3 cuộn dây: CHL, CLT; MBA tự ngẫu (tổ 3 máy 1 pha rời hoặc 3 pha chung vỏ): CHT. Có phép đo nào… |
| `js/domain/vn-number.js` | 52 | `VnNumber` |  | 1 |  |
| `js/domain/field-entry.js` | 84 | `FieldEntry` | Common | 2 | Nhập hiện trường (màn hình nhỏ): danh sách các ô số cần nhập của một hạng mục, theo thứ tự đi từng ô. Bỏ ô tự tính (calc), ô gợi ý tự tính (auto — vẫn sửa được ở trang đầy đủ), ô chữ / lựa chọn, ô không áp dụng (skip). order: 'row' —… |
| `js/domain/grid-view.js` | 59 | `GridView` | Common | 2 | Bảng số liệu ở kiểu hiển thị gọn: nhận biết cột tính kèm theo cột đo (quy đổi 75 °C, độ lệch, độ lệch chung của hàng) và đọc lại độ lệch / giới hạn đã ghi trong dòng đánh giá để vẽ thanh. Không tự đặt ngưỡng, không đổi trạng thái đánh giá. |
| `js/domain/final-check.js` | 78 | `FinalCheck` | Common, FieldEntry | 4 | Soát trước khi chốt biên bản (văn phòng) và trước khi báo xong hiện trường: hạng mục Không đạt, thiếu dữ liệu, chưa nhập, ô không phải số, đánh giá ghi tay khác đánh giá tự động. Chỉ liệt kê để người làm quyết định; không đổi kết quả… |
| `js/domain/field-sheet.js` | 298 | `FieldSheet` | EquipmentTypes | 2 | Phiếu nhập liệu hiện trường trên Google Sheet (tools/gsheet): đọc tab phiếu (mảng hàng × cột từ file .xlsx tải về), lập bảng đối chiếu với biên bản đang mở (ô mới / trùng / khác số) và dựng danh mục thiết bị để dán vào DM_THIETBI. Cột A… |
| `js/domain/field-trip.js` | 118 | `FieldTrip` |  | 6 | Nhập hiện trường trên app (giai đoạn văn phòng): quy tắc giao biên bản cho hiện trường và chặn lưu đè số hiện trường. Hàm thuần, không biết CSDL / giao diện. Trạng thái hiện trường của biên bản: { phase: null\|'open'\|'done', rev, status… |
| `js/domain/field-sync.js` | 261 | `FieldSync` |  | 1 | Nhập hiện trường trên app (giai đoạn điện thoại): hàng chờ gửi từng ô, so ảnh dữ liệu, xử lý kết quả gửi / lấy số. Hàm thuần, không biết CSDL / giao diện / localStorage. CSDL: field_push, field_pull (migration… |
| `js/domain/library.js` | 130 | `Library` |  | 3 | Xử lý danh mục tài liệu tham khảo; chỉ chứa hàm thuần, không truy cập trình duyệt hay CSDL. |
| `js/domain/catalog-tree.js` | 79 | `CatalogTree` |  | 1 | Cây danh mục Trạm → Ngăn lộ → Thiết bị → thiết bị phụ thuộc (sứ, OLTC, BCT…) cho trang Danh mục thiết bị, kèm bộ lọc: tìm kiếm không phân biệt dấu / hoa thường (nhiều từ: mọi từ phải có trong đường dẫn trạm › ngăn › thiết bị), loại… |
| `js/domain/equipment-label.js` | 92 | `EquipLabel` |  | 1 | Mã QR thiết bị: đường dẫn ?tb=<id thiết bị> (id CSDL, không đổi khi sửa tên / số chế tạo / chuyển ngăn), tem 3 × 3 cm, tóm tắt tình trạng kỹ thuật theo lần thí nghiệm gần nhất. Hàm thuần (vẽ QR dùng thư viện js/vendor/qrcode.js). |
| `js/domain/backup.js` | 152 | `Backup` |  | 1 | Sao lưu tự động CSDL (X43): danh sách bảng (thứ tự nạp lại: bảng cha trước), tên tiếng Việt, tình trạng sao lưu (quá hạn khi lâu chưa có bản thành công), tiến trình một lần sao lưu. Hàm thuần. Edge Function… |
| `js/domain/qltn-bbtn.js` | 91 | `QltnBbtn` |  | 2 | Tải BBTN từ QLTN (X45, admin, trang ẩn): cấu hình (trạm chọn từ danh mục, loại biên bản), cách nhận trạm từ chuỗi thiết bị trên lưới QLTN (mã dấu trang chạy trong tab QLTN: js/ui/qltn-bbtn-page.js). Xếp thư mục, đọc PDF, Excel:… |
| `js/domain/blocks/ct-core.js` | 187 | `CtCore` | QD, TestItems | 9 | Khối hạng mục dùng chung "Lõi TI": điện trở cách điện thứ cấp, tỷ số biến và sai số, điện trở một chiều (quy về 75 °C), đặc tính từ hóa V-A. Dùng cho biến dòng chân sứ của MBA (BCT), TI độc lập và BCT của kháng điện. Chỉ hàm thuần: dựng… |
| `js/domain/blocks/report-blocks.js` | 152 | `ReportBlocks` | MineruBlocks | 7 | Dựng lại BBTN (.docx hoặc PDF) thành dãy khối đoạn / bảng để bộ đọc BBTN cũ của từng loại thiết bị nhận dạng theo nội dung (TI, TU). Hàm thuần, không truy cập trình duyệt (DocxTemplate truyền vào; PDF là mảng { str, x, y, w } từ… |
| `js/domain/blocks/import-common.js` | 111 | `ImportCommon` |  | 1 | Hàm dùng chung cho bộ đọc BBTN cũ (.docx / PDF → khối của ReportBlocks): trang 1 thông tin chung, ngày, số chế tạo 3 pha, đánh giá ở bảng hạng mục, và gán hàng số liệu cho khóa hàng của biểu mẫu khi PDF tách nhãn hàng thành nhiều dòng.… |
| `js/domain/blocks/type-common.js` | 109 | `TypeCommon` | Criteria, Report, MbaQltn | 25 | Phần giống hệt nhau giữa các loại thiết bị (CSV, DCL, KH, KK, MC, TI, TU). MBA có bản riêng vì phần theo pha khác hẳn. sections(state, schema, findings, { recheck }) → { id: { status, counts, text, skipped } } tổng hợp theo hạng mục… |
| `js/domain/blocks/mineru-pages.js` | 155 | `MineruPages` |  | 2 | Kết quả OCR của MinerU (tệp <tên>.mineru.json do tools/ocr-mineru.ps1 tạo) → trang như PdfText.extractWithOcr trả về: mỗi trang là mảng { str, x, y, w } kèm lines [{ text, x0, y0, x1, y1 }], tables [{ x0, y0, x1, y1, rows: [[{ x0, x1,… |
| `js/domain/blocks/mineru-blocks.js` | 121 | `MineruBlocks` |  | 3 | Trang từ kết quả OCR MinerU (MineruPages.toPages) → khối đoạn / bảng như .docx (ReportBlocks.blocksOf) hoặc dòng chữ có toạ độ, cho bộ đọc BBTN cũ của TI, TU, MC, DCL, CSV, KH, KK. MinerU đã tách sẵn ô bảng nên không dựng lại bảng từ… |
| `js/domain/types/mba/factory.js` | 1113 | `Factory` |  | 4 | Đọc file số liệu xuất xưởng (.xlsx) → cấu trúc tra cứu theo SỐ CHẾ TẠO. Định vị theo nhãn/tiêu đề cột thay vì địa chỉ ô cố định, để file sửa đổi nhẹ vẫn đọc được. Nhận hai bố cục: cột theo "Máy N (số chế tạo)" (vd test report AT1) và… |
| `js/domain/types/mba/schema.js` | 923 | `Schema` | CtCore, BushingK | 16 | Ánh xạ biểu mẫu nhập liệu ↔ template BBTN_MBA_500_x.docx. Chỉ số bảng (t) là thứ tự bảng cấp thân văn bản trong template; hàng (doc) là chỉ số hàng sau khi ghép các bảng bị ngắt trang liền nhau; cột (doc) là chỉ số cột lưới (đã tính… |
| `js/domain/types/mba/model3d-map.js` | 60 | `MbaModel3DMap` |  | 1 | Ánh xạ bộ phận MBA tới hạng mục có trong schema đang mở. |
| `js/domain/types/mba/tap-range.js` | 117 | `MbaTapRange` |  | 2 | Tỷ số biến định mức theo nấc tính từ dải điều chỉnh điện áp (hàm thuần, không truy cập giao diện hay CSDL). Nguồn: dòng "Dải điều chỉnh điện áp (Tapping range)" / "Điện áp định mức" của test report xuất xưởng, hoặc người dùng nhập ở mục… |
| `js/domain/types/mba/evaluate.js` | 1080 | `Evaluate` | Appendix, CtCore, BushingK, Common, Criteria, OltcWave, QD, Report, TestItems, TrendInline, Factory, Schema … (+2) | 4 | Tính toán & đánh giá: quy đổi nhiệt độ, so sánh với số liệu xuất xưởng (tra theo số chế tạo của từng hạng mục: số chế tạo MBA theo cột pha, số chế tạo sứ, mã cuộn TI), áp tiêu chí QĐ 1901. |
| `js/domain/types/mba/to-rows.js` | 402 | `MbaRows` | HitachiBushing, QD, Report, Evaluate, Schema | 1 | MBA: chuyển biểu mẫu BBTN và Test report xuất xưởng thành các dòng số liệu (một giá trị một dòng) để lưu CSDL & phân tích xu hướng. Hàm thuần: không gọi Supabase (việc ghi do js/data/db.js làm). |
| `js/domain/types/mba/phase-fill.js` | 77 | `MbaPhaseFill` | Common | 1 | Tổ 3 máy 1 pha lập BBTN riêng từng pha (mẫu theo pha A / B / C): bổ sung số liệu 2 pha còn lại cho các hạng mục phải so sánh giữa các pha (QĐ 1901 Điều 9 mục 6, 7; Điều 33: R một chiều, tỷ số biến) từ CSDL — lần đo "cùng đợt", cách ngày… |
| `js/domain/types/mba/bct-appendix.js` | 173 | `BctAppendix` | Common, Schema | 4 | MBA mẫu chung 3 pha: số liệu Phụ lục biến dòng chân sứ theo mẫu phụ lục .docx của đơn vị (vd "PL BCT MBA 3 pha rời chung BBTN"). Mẫu gồm: a. điện trở cách điện, b. đặc tính từ hóa (theo pha), c. cực tính, d. tỷ số biến, e. điện trở một… |
| `js/domain/types/mba/report.js` | 647 | `MbaReport` | Appendix, Common, DfrW, Dfr, OltcWave, Report, BctAppendix, Evaluate, Mba2293, Schema | 3 | MBA: ghi biên bản vào template BBTN (.docx). tpl là DocxTemplate đã nạp; trả về số ô đã ghi và các vị trí không định vị được. |
| `js/domain/types/mba/qltn.js` | 256 | `MbaQltn` `QltnForms` | Common, Report, Evaluate, MbaReport, Schema | 5 | MBA: ánh xạ số liệu biên bản sang phiếu nhập trên trang Quản lý thí nghiệm (QLTN) của đơn vị — mẫu "Kiểm định và thí nghiệm máy biến áp lực (220kV/500kV)" (mã ô LAB_MBA220_500_…), bố cục như mẫu BBTN 110–220 kV của app. Hàm thuần: trả… |
| `js/domain/types/mba/import-2293.js` | 255 | `Mba2293` | OltcWave, Schema | 4 | MBA: ánh xạ số liệu máy đo Haefely 2293 (đã đọc bằng js/data/instruments/wa2293.js) vào biểu mẫu: điện trở một chiều (Ω → mΩ), tỷ số biến theo nấc, chụp sóng OLTC và phụ lục BBTN. |
| `js/domain/types/mba/import-ir-xlsx.js` | 120 | `MbaIrXlsx` | Common | 1 | MBA mẫu chung 3 pha: đọc bảng điện trở cách điện của đơn vị (Excel, vd "Điện trở cách điện MBA … .xlsx") → mục 3. Mỗi máy một khối: "+ PHA A: (N0: <số chế tạo>)", "Đo ở nhiệt độ … / 28 oC", hàng tiêu đề R15'' … R600'', Kht, KpI, Điện áp… |
| `js/domain/types/mba/import-sc-xlsx.js` | 96 | `MbaScXlsx` |  | 1 | Thí nghiệm ngắn mạch: đọc sheet "Ngắn mạch" của file Excel đơn vị (vd "Rcđ, Po, Un% MBA … .xlsx"). Mỗi hàng: Pha \| Số chế tạo \| Đối tượng đo \| S \| Udm \| Zbase \| Nguồn (Lần đo / Xuất xưởng / sai số…) \| Nhiệt độ \| Vị trí nấc \| Iđm \| UN… |
| `js/domain/types/mba/doble-map.js` | 182 | `MbaDoble` | Common | 1 | MBA: ghép số liệu tgδ Doble M4000 (DobleM4000.parse) vào ô biểu mẫu mục tgδ sứ (b.<phía>.meas) và tgδ cuộn dây (wtgd[.<pha>].meas). Ô đích lấy từ biểu mẫu đang mở (mẫu chung 3 pha, theo pha, 110/220 kV). tgδ ghi theo %PF đo (Meas. %PF,… |
| `js/domain/types/mba/nameplate.js` | 230 | `MbaNameplate` |  | 1 | MBA: tách thông tin thiết bị từ chữ OCR của ảnh nameplate → các ô mục 0 (và kiểu OLTC, I0 nameplate). Mỗi trường trả { value, conf (0–100), status: 'ok' \| 'check' \| 'missing', raw, why, weak }; weak = giá trị nhiều khả năng sai (thiếu… |
| `js/domain/types/mba/import-report.js` | 138 | `MbaImportReport` | Common, EquipmentTypes, QD, Report, MbaReport, Schema | 1 | MBA: đọc ngược BBTN cũ (.docx đã điền số liệu theo các mẫu app hỗ trợ) thành biên bản của app để soát và lưu CSDL làm chuỗi xu hướng. Dùng đúng ánh xạ ô (bảng, hàng, cột) của schema dùng để xuất BBTN; ô tự tính bỏ qua (app tính lại).… |
| `js/domain/types/mba/import-report-pdf.js` | 991 | `MbaPdfImportReport` | Common, EquipmentTypes, Schema | 1 | Đọc BBTN MBA PTC3/NPTS BM.01 (PDF có lớp chữ hoặc đã OCR) thành dữ liệu biểu mẫu. Chỉ nhập trị số đo gốc; các trị số quy đổi trong PDF được bỏ qua để app tự tính lại. |
| `js/domain/types/mba/import-report-scan.js` | 821 | `MbaScanReport` | Common, EquipmentTypes, QD, Schema | 1 | Đọc BBTN MBA cũ dạng scan (mẫu NPTS3-CA, Trung tâm Dịch vụ kỹ thuật 3, 2019–2021) sau OCR theo ô bảng: mỗi trang có lines [{ text, y0 }] (chữ ngoài bảng) và tables [{ y0, rows: [[{ x0, x1, text, rowspan }]] }] (PdfText.extractWithOcr).… |
| `js/domain/types/mba/guide.js` | 492 | `MbaGuide` |  | — | Hướng dẫn đo mặc định từng hạng mục MBA (bước 2 "Hướng dẫn đo"), Markdown. Tổng hợp từ: [QĐ] QĐ 1901/QĐ-EVNNPT (29/09/2025), Chương V — Quy trình thí nghiệm, kiểm định MBA (Điều 26–44) [QT] QT-KĐMBA — Quy trình kiểm định máy biến áp,… |
| `js/domain/types/mba/index.js` | 148 | — | EquipmentTypes, QD, Evaluate, MbaPdfImportReport, MbaScanReport, MbaImportReport, MbaReport, Schema | — | Đăng ký loại thiết bị Máy biến áp (MBA): biểu mẫu theo template BBTN MBA 500 kV, đánh giá QĐ 1901, file Test report xuất xưởng, dòng CSDL và cách ghi BBTN. |
| `js/domain/types/ti/schema.js` | 125 | `TiSchema` | CtCore | 8 | Biến dòng điện (TI) kín dầu ≥110 kV — biểu mẫu nhập liệu theo template BBTN TI của đơn vị (một BBTN cho bộ 3 máy 1 pha A, B, C; mỗi pha một số chế tạo). Hạng mục theo QĐ 1901 Điều 10 Bảng 9 mục II. Bảng tỷ số, R một chiều, từ hóa và R… |
| `js/domain/types/ti/evaluate.js` | 225 | `TiEvaluate` | CtCore, TypeCommon, Common, Criteria, MakerCriteria, QD, Report, TrendInline, TiRows | 5 | Biến dòng điện (TI) kín dầu ≥110 kV — đánh giá theo QĐ 1901 Điều 10 (Bảng 9–13) và số liệu tham chiếu. Thiếu số liệu xuất xưởng: lần sau lắp đặt (CSDL) là giá trị khởi đầu (chủ dự án chốt 08/12/2026). Tỷ số, R một chiều, R cách điện thứ… |
| `js/domain/types/ti/to-rows.js` | 101 | `TiRows` | TypeCommon, QD, Report, TiEvaluate | 1 | Biến dòng điện (TI): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng. Mỗi pha A, B, C là một thiết bị (equipment, class_code TI, số chế tạo riêng); lần thí nghiệm gắn với máy pha A. Hàm thuần: không gọi… |
| `js/domain/types/ti/report.js` | 227 | `TiReport` | TypeCommon, Common, Report, TiEvaluate | 1 | Biến dòng điện (TI) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng hạng mục, các đề mục kết quả, thiết bị thí nghiệm). Mẫu không có bảng số liệu: app dựng bảng theo số cuộn / đầu phân dòng đã cấu hình và chèn… |
| `js/domain/types/ti/import-report.js` | 249 | `TiImportReport` | ReportBlocks, Common, EquipmentTypes, TiSchema | 1 | Biến dòng điện (TI) — đọc ngược BBTN TI cũ (.docx hoặc PDF của đơn vị, BBTN app xuất) thành biên bản của app để soát và lưu CSDL làm lịch sử / giá trị tham chiếu (C107 GĐ 1.6). BBTN TI không cố định số bảng: số cuộn khác nhau, bảng bị… |
| `js/domain/types/ti/import-cpc.js` | 71 | `TiImportCpc` | TiEvaluate, TiSchema | 1 | Biến dòng điện (TI): điền kết quả file XML OMICRON CPC 100 vào biên bản (hàm thuần, không đụng trình duyệt). Đầu vào là kết quả bộ đọc js/data/instruments/cpc100.js đã gán pha: mỗi file một pha A/B/C. - Đặc tính từ hóa (card… |
| `js/domain/types/ti/import-mrct.js` | 105 | `TiImportMrct` | TiSchema | 1 | Biến dòng điện (TI): điền số liệu Megger MRCT (.pdbxml PowerDB, PDF "CT TEST REPORT") vào biên bản (hàm thuần). Dùng lại bộ đọc và bộ gộp file của BCT chân sứ MBA (js/data/instruments/mrct.js: parsePdbxml / parsePdfItems / mergeFiles /… |
| `js/domain/types/ti/qltn.js` | 163 | `QltnForms` `TiQltn` | TypeCommon, Report, MbaQltn, TiEvaluate, TiSchema | — | TI: ánh xạ số liệu biên bản sang phiếu nhập "Thí nghiệm biến dòng điện" trên trang Quản lý thí nghiệm (QLTN) của đơn vị (mã ô LAB_BIEN_DONG_DIEN_…). Hàm thuần: trả danh sách { name, label, value, group } — giá trị như ghi vào BBTN (R… |
| `js/domain/types/ti/index.js` | 80 | — | EquipmentTypes, QD, TiEvaluate, TiImportReport, TiReport, TiSchema | — | Đăng ký loại thiết bị Biến dòng điện (TI). Biến thể đầu tiên: TI kín cách điện dầu ≥110 kV (QĐ 1901 Điều 10 Bảng 9 mục II). Một BBTN cho bộ 3 máy 1 pha A, B, C cùng ngăn (nhóm SET_3P). Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 1. |
| `js/domain/types/tu/schema.js` | 220 | `TuSchema` | CtCore | 9 | Biến điện áp kiểu tụ (TU, CVT) — biểu mẫu nhập liệu theo template BBTN TU của đơn vị (một BBTN cho bộ 3 máy 1 pha A, B, C; TU 500 kV có BBTN chỉ một pha). Hạng mục theo QĐ 1901 Điều 11 Bảng 14 mục II. Số cuộn thứ cấp 1–4; tgδ / điện… |
| `js/domain/types/tu/evaluate.js` | 334 | `TuEvaluate` | CtCore, TypeCommon, Common, Criteria, MakerCriteria, QD, Report, TrendInline, TuSchema, TuRows | 4 | Biến điện áp (TU) — đánh giá theo QĐ 1901 Điều 11: kiểu tụ (Bảng 14 mục II, Bảng 16), kiểu cảm ứng (Bảng 14 mục I, Bảng 15) và số liệu tham chiếu. Thiếu số liệu xuất xưởng: lần sau lắp đặt (CSDL) là giá trị khởi đầu (chủ dự án chốt… |
| `js/domain/types/tu/to-rows.js` | 91 | `TuRows` | TypeCommon, QD, Report, TuEvaluate, TuSchema | 1 | Biến điện áp kiểu tụ (TU): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng. Mỗi pha là một thiết bị (equipment, class_code TU, số chế tạo riêng); lần thí nghiệm gắn với máy pha A. Hàm thuần: không gọi… |
| `js/domain/types/tu/report.js` | 213 | `TuReport` | TypeCommon, Common, Report, TuEvaluate, TuSchema | 1 | Biến điện áp (TU kiểu tụ, kiểu cảm ứng) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng hạng mục, các đề mục kết quả, thiết bị thí nghiệm). App dựng bảng số liệu theo số cuộn / sơ đồ đo tgδ đã cấu hình và chèn… |
| `js/domain/types/tu/import-report.js` | 261 | `TuImportReport` | ReportBlocks, Common, EquipmentTypes, TuSchema | 1 | Biến điện áp (TU kiểu tụ, kiểu cảm ứng) — đọc ngược BBTN TU cũ (.docx hoặc PDF của đơn vị, BBTN app xuất) thành biên bản của app để soát và lưu CSDL làm lịch sử / giá trị tham chiếu (C107 GĐ 2.5). Đọc tuần tự thân văn bản theo đề mục,… |
| `js/domain/types/tu/import-m4000.js` | 113 | `TuImportM4000` | TuSchema | 1 | TU kiểu tụ: điền mục 6 (tgδ, điện dung) từ file .txt máy Doble M4000 (đọc bằng js/data/instruments/doble-m4000.js). Đề mục "PHA A / B / C" trong file cho biết pha; các dòng đo sau đề mục là các tầng tụ của pha đó. Tầng theo số trong… |
| `js/domain/types/tu/qltn.js` | 236 | `QltnForms` `TuIndQltn` `TuQltn` | TypeCommon, Report, MbaQltn, TuEvaluate, TuSchema | — | TU: ánh xạ số liệu biên bản sang phiếu nhập "Thí nghiệm biến điện áp kiểu tụ" trên trang Quản lý thí nghiệm (QLTN) của đơn vị (mã ô LAB_BIEN_DIEN_AP_KIEU_TU_…). Hàm thuần: trả danh sách { name, label, value, group } — giá trị như ghi… |
| `js/domain/types/tu/index.js` | 89 | — | EquipmentTypes, QD, TuEvaluate, TuImportReport, TuReport, TuSchema | — | Đăng ký loại thiết bị Biến điện áp (TU). Biến thể: TU kiểu tụ (CVT), kín cách điện dầu (QĐ 1901 Điều 11 Bảng 14 mục II) và TU kiểu cuộn dây / cảm ứng (Bảng 14 mục I, cfg.variant 'ind'). Một BBTN cho bộ 3 máy 1 pha A, B, C cùng ngăn… |
| `js/domain/types/kh/schema.js` | 189 | `KhSchema` | CtCore, BushingK | 6 | Kháng điện dầu (KH) — biểu mẫu nhập liệu theo template BBTN kháng dầu 500 kV của đơn vị. Hai cấu hình dùng chung một mẫu: "3 pha chung" (một máy, cuộn A, B, C, N) và "3 pha rời" (tổ 3 máy 1 pha, mỗi máy một BBTN: cột pha của máy và N).… |
| `js/domain/types/kh/evaluate.js` | 264 | `KhEvaluate` | CtCore, TypeCommon, BushingK, Criteria, QD, Report, TestItems, KhSchema | 4 | Kháng điện dầu (KH) — đánh giá theo QĐ 1901 Điều 9 Bảng 3 và Chương VII: Điều 57–63 áp dụng tương tự Điều 28 (độ ẩm), 29 (cách điện, Kht, PI), 30 (tgδ cuộn dây), 31 (R một chiều), 38 (sứ), 39 (TI chân sứ) của MBA. Ngưỡng riêng của… |
| `js/domain/types/kh/to-rows.js` | 94 | `KhRows` | TypeCommon, QD, Report, KhEvaluate, KhSchema | — | Kháng điện dầu (KH): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng. Một BBTN một máy (equipment class_code KH): 3 pha chung — máy 3 pha; 3 pha rời — máy 1 pha của tổ (phase = pha của máy). Số liệu máy… |
| `js/domain/types/kh/report.js` | 232 | `KhReport` | TypeCommon, Common, Report, KhEvaluate, KhSchema | 1 | Kháng điện dầu (KH) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng hạng mục, 8 đề mục kết quả, thiết bị thí nghiệm). App dựng bảng số liệu (cột A, B, C, N như template; 3 pha rời chỉ điền pha của máy và N; BCT… |
| `js/domain/types/kh/import-report.js` | 383 | `KhImportReport` | MineruBlocks, ReportBlocks, Common, EquipmentTypes, KhSchema | 1 | Kháng điện dầu (KH) — đọc ngược BBTN kháng cũ dạng PDF (mẫu BBTN kháng dầu 500 kV của đơn vị, 3 pha chung hoặc từng máy của tổ 3 pha rời) thành biên bản của app để soát và lưu CSDL làm lịch sử / giá trị tham chiếu (C107 GĐ 3.6). Bảng… |
| `js/domain/types/kh/qltn.js` | 230 | `KhQltn` `QltnForms` | TypeCommon, Report, KhEvaluate, KhSchema, MbaQltn | — | KH: ánh xạ số liệu biên bản sang phiếu nhập "Thí nghiệm kháng dầu" trên trang Quản lý thí nghiệm (QLTN) của đơn vị (mã ô LAB_KHANG_DAU_…). Hàm thuần: trả danh sách { name, label, value, group } — giá trị như ghi vào BBTN. Điền vào trang… |
| `js/domain/types/kh/index.js` | 84 | — | EquipmentTypes, QD, KhEvaluate, KhImportReport, KhReport, KhSchema | — | Đăng ký loại thiết bị Kháng điện dầu (KH) — QĐ 1901 Điều 9 Bảng 3, Chương VII (Điều 57–69). Hai cấu hình chung một mẫu BBTN: 3 pha chung (một máy) và 3 pha rời (tổ 3 máy 1 pha BANK_1P, mỗi máy một BBTN). Kế hoạch:… |
| `js/domain/types/mc/schema.js` | 170 | `McSchema` |  | 4 | Máy cắt SF6 ≥110 kV (MC) — biểu mẫu nhập liệu theo template BBTN MC của đơn vị (một template chung cho MC 1, 2, 3, 4 chỗ cắt mỗi pha, có / không tụ phân áp). Hạng mục theo QĐ 1901 Điều 12 Bảng 19 mục II; tiêu chí sau Bảng 19, Bảng 20.… |
| `js/domain/types/mc/evaluate.js` | 288 | `McEvaluate` | TypeCommon, Criteria, MakerCriteria, QD, Report | 4 | Máy cắt SF6 (MC) — đánh giá theo QĐ 1901 Điều 12 (Bảng 19 mục II, tiêu chí sau Bảng 19, Bảng 20). Kết quả MC đánh giá theo NSX; QĐ 1901 chỉ nêu ngưỡng khi NSX không quy định: R cách điện sơ cấp ≥1000 MΩ, mạch điều khiển ≥2 MΩ, độ không… |
| `js/domain/types/mc/to-rows.js` | 128 | `McRows` | TypeCommon, Report, McEvaluate | — | Máy cắt SF6 (MC): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng. Máy cắt có một số chế tạo chung hoặc riêng từng pha (meta.serialB/C): pha có số chế tạo riêng là một thiết bị riêng, còn lại gắn vào máy… |
| `js/domain/types/mc/report.js` | 272 | `McReport` | TypeCommon, Common, Report, McEvaluate | 1 | Máy cắt SF6 (MC) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng 10 hạng mục, các đề mục kết quả, thiết bị thí nghiệm). App dựng bảng số liệu theo số chỗ cắt, số bộ truyền động, số cuộn cắt, PIR, tụ phân áp và… |
| `js/domain/types/mc/import-report.js` | 389 | `McImportReport` | MineruBlocks, ReportBlocks, Common, EquipmentTypes, McSchema | 1 | Máy cắt SF6 (MC) — đọc ngược BBTN máy cắt cũ dạng PDF thành biên bản của app để soát và lưu CSDL làm lịch sử / giá trị tham chiếu. Nhận hai kiểu trình bày cùng nhãn hàng: · mẫu cũ của đơn vị: mỗi hạng mục liệt kê đủ đề mục con (2.1 …… |
| `js/domain/types/mc/import-tm1800.js` | 187 | `McImportTm1800` | McSchema | 1 | Máy cắt (MC): điền kết quả máy đo thời gian TM1800 (file .arc, đọc bằng js/data/instruments/tm1800.js) vào bảng "Thời gian vận hành và R tiếp xúc mạch chính" (mc.t.<pha><chỗ cắt>.<cột>) — hàm thuần, không đụng trình duyệt. - Đóng… |
| `js/domain/types/mc/qltn.js` | 226 | `McQltn` `QltnForms` | TypeCommon, Common, Report, MbaQltn, McEvaluate | — | MC: ánh xạ số liệu biên bản sang phiếu nhập "Thí nghiệm máy cắt SF6" trên trang Quản lý thí nghiệm (QLTN) của đơn vị (mã ô LAB_MAY_CAT_SF6_…). Hàm thuần: trả danh sách { name, label, value, group }. Điền vào trang QLTN do dấu trang… |
| `js/domain/types/mc/index.js` | 93 | — | EquipmentTypes, QD, McEvaluate, McImportReport, McReport, McSchema | — | Đăng ký loại thiết bị Máy cắt (MC). Biến thể đầu tiên: máy cắt SF6 ≥110 kV (QĐ 1901 Điều 12 Bảng 19 mục II). Một BBTN cho một máy cắt 3 pha (số chế tạo chung, hoặc riêng từng pha với MC 500 kV); cấu hình số chỗ cắt mỗi pha 1–4, số bộ… |
| `js/domain/types/dcl/schema.js` | 123 | `DclSchema` |  | 4 | Dao cách ly, dao tiếp địa (DCL) — biểu mẫu nhập liệu theo mẫu BBTN dao cách ly của đơn vị (một bộ 3 pha). Hạng mục theo QĐ 1901 Điều 13 Bảng 22; mục số 1–7 trùng thứ tự bảng hạng mục trang 1 của mẫu BBTN. Cấu hình: số bộ truyền động (3… |
| `js/domain/types/dcl/evaluate.js` | 143 | `DclEvaluate` | TypeCommon, Criteria, Report | 3 | Dao cách ly, dao tiếp địa (DCL) — đánh giá theo QĐ 1901 Điều 13 (Bảng 22, tiêu chí sau bảng, Bảng 23). Ngưỡng QĐ 1901: R cách điện sơ cấp – đất ≥1000 MΩ (Mêgômmet ≥2500 V), mạch điều khiển ≥2 MΩ (500 V); R tiếp xúc mạch chính theo NSX,… |
| `js/domain/types/dcl/to-rows.js` | 85 | `DclRows` | TypeCommon, Report, DclEvaluate | — | Dao cách ly (DCL): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng. Bộ 3 pha: pha có số chế tạo riêng (meta.serialB/C) là một thiết bị riêng, còn lại gắn vào số chế tạo chung (pha A). Mã hạng mục DCL_OP,… |
| `js/domain/types/dcl/report.js` | 191 | `DclReport` | TypeCommon, Common, Report, DclEvaluate, DclSchema | 1 | Dao cách ly (DCL) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng 7 hạng mục, các đề mục kết quả, thiết bị thí nghiệm). App dựng bảng số liệu theo số bộ truyền động, số dao tiếp địa và chèn ngay sau đề mục. Mẫu… |
| `js/domain/types/dcl/import-report.js` | 175 | `DclImportReport` | ReportBlocks, Common, EquipmentTypes, DclSchema | 1 | Dao cách ly (DCL) — đọc ngược BBTN dao cách ly cũ (.docx hoặc PDF, mẫu "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY" của đơn vị, kể cả BBTN do app xuất) thành biên bản của app để soát và lưu CSDL làm lịch sử. Bảng nhận theo đề mục đứng… |
| `js/domain/types/dcl/index.js` | 72 | — | EquipmentTypes, QD, DclEvaluate, DclImportReport, DclReport, DclSchema | — | Đăng ký loại thiết bị Dao cách ly, dao tiếp địa (DCL), QĐ 1901 Điều 13 Bảng 22. Một BBTN cho một bộ 3 pha (số chế tạo riêng từng pha hoặc chung); cấu hình số bộ truyền động, số dao tiếp địa, có động cơ. Kế hoạch:… |
| `js/domain/types/csv/schema.js` | 118 | `CsvSchema` |  | 3 | Chống sét van không khe hở (CSV) — biểu mẫu nhập liệu theo mẫu BBTN chống sét van của đơn vị (bộ 3 pha, mỗi pha 1–4 phần tử / tầng). Hạng mục theo QĐ 1901 Điều 15 Bảng 26 mục II; mục 6 "Đo tổn hao công suất" theo mẫu của đơn vị (QĐ… |
| `js/domain/types/csv/evaluate.js` | 130 | `CsvEvaluate` | TypeCommon, Criteria, Report | 3 | Chống sét van không khe hở (CSV) — đánh giá theo QĐ 1901 Điều 15 (Bảng 26 mục II và tiêu chí sau bảng). Ngưỡng QĐ 1901 (khi NSX không quy định): R cách điện phần chính ≥1000 MΩ, phần đế ≥2 MΩ; dòng rò tổng ≤2 mA hoặc ≤1,3 × Irò* (bình… |
| `js/domain/types/csv/to-rows.js` | 82 | `CsvRows` | TypeCommon, Report, CsvEvaluate | — | Chống sét van (CSV): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng. Bộ 3 pha: mỗi pha một thiết bị khi có số chế tạo riêng (meta.serialB/C); không có thì gắn vào số chế tạo chung (pha A). Mã hạng mục… |
| `js/domain/types/csv/report.js` | 185 | `CsvReport` | TypeCommon, Common, Report, CsvEvaluate | 1 | Chống sét van (CSV) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng 6 hạng mục, các đề mục kết quả, thiết bị thí nghiệm). App dựng bảng số liệu theo số phần tử mỗi pha và chèn ngay sau đề mục. Mẫu trống nằm… |
| `js/domain/types/csv/import-report.js` | 132 | `CsvImportReport` | ReportBlocks, Common, EquipmentTypes, CsvSchema | 1 | Chống sét van (CSV) — đọc ngược BBTN chống sét van cũ (.docx hoặc PDF, mẫu "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN" của đơn vị, kể cả BBTN do app xuất) thành biên bản của app để soát và lưu CSDL làm lịch sử. Bảng nhận theo đề… |
| `js/domain/types/csv/index.js` | 70 | — | EquipmentTypes, QD, CsvEvaluate, CsvImportReport, CsvReport, CsvSchema | — | Đăng ký loại thiết bị Chống sét van (CSV). Biến thể: chống sét van không khe hở (oxit kim loại, QĐ 1901 Điều 15 Bảng 26 mục II). Một BBTN cho một bộ 3 pha (số chế tạo riêng từng pha), mỗi pha 1–4 phần tử. Kế hoạch:… |
| `js/domain/types/kk/schema.js` | 110 | `KkSchema` |  | 3 | Kháng điện khô (kháng lõi không khí, KK) — biểu mẫu nhập liệu theo mẫu BBTN kháng khô của đơn vị. Hạng mục theo QĐ 1901 Điều 16 Bảng 27; mục số 1–4 trùng bảng hạng mục trang 1 của mẫu BBTN. Hai kết cấu: 'kt' — kháng trung tính nhiều… |
| `js/domain/types/kk/evaluate.js` | 126 | `KkEvaluate` | TypeCommon, Criteria, Report | 3 | Kháng điện khô (KK) — đánh giá theo QĐ 1901 Điều 16 (Bảng 27 và tiêu chí sau bảng). Kết quả đánh giá theo NSX: · R cách điện phần chính: so giới hạn NSX khi có (ir.min), không có thì chỉ ghi nhận; · R một chiều: quy về 20 °C (hoặc nhiệt… |
| `js/domain/types/kk/to-rows.js` | 74 | `KkRows` | TypeCommon, Report, KkEvaluate | — | Kháng điện khô (KK): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng. Kháng hạn dòng 3 pha: pha có số chế tạo riêng (meta.serialB/C) là một thiết bị riêng, còn lại gắn vào số chế tạo chung. Kháng trung… |
| `js/domain/types/kk/report.js` | 156 | `KkReport` | TypeCommon, Common, Report, KkEvaluate | 1 | Kháng điện khô (KK) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng 4 hạng mục, các đề mục kết quả, thiết bị thí nghiệm). App dựng bảng số liệu theo kết cấu (tầng T1, T1+T2… hoặc pha A, B, C) và chèn ngay sau… |
| `js/domain/types/kk/import-report.js` | 201 | `KkImportReport` | ReportBlocks, Common, EquipmentTypes, KkSchema | 1 | Kháng điện khô (KK) — đọc ngược BBTN kháng khô cũ (.docx hoặc PDF, mẫu "BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ" của đơn vị) thành biên bản của app để soát và lưu CSDL làm lịch sử / giá trị tham chiếu. Mẫu Word đặt bảng cách điện và bảng R một… |
| `js/domain/types/kk/index.js` | 64 | — | EquipmentTypes, QD, KkEvaluate, KkImportReport, KkReport, KkSchema | — | Đăng ký loại thiết bị Kháng điện khô (kháng lõi không khí, KK), QĐ 1901 Điều 16 Bảng 27: kháng trung tính (nhiều tầng T1, T1+T2, …) và kháng hạn dòng (pha A, B, C). Một BBTN cho một kháng trung tính hoặc một bộ kháng hạn dòng 3 pha. |

### Dữ liệu (`data`)

| Tệp | Dòng | Khai báo | Gọi → | ← Được gọi bởi | Mô tả |
|---|---:|---|---|---|---|
| `js/data/local-store.js` | 41 | `LocalStore` |  | 21 | Kho lưu cục bộ trên trình duyệt (localStorage) — nơi duy nhất trong js/ đọc / ghi localStorage. Trình duyệt có thể chặn lưu trữ hoặc đầy bộ nhớ: mọi hàm đều bọc try/catch, đọc lỗi trả giá trị mặc định, ghi lỗi trả false (app vẫn chạy,… |
| `js/data/libs.js` | 13 | `Libs` |  | 13 | Thư viện lớn không cần lúc mở app (Excel, zip, mã QR): tải nền sau khi app chạy (src/main.tsx), nơi dùng gọi `await Libs.need('XLSX')` trước — đã có thì chạy tiếp ngay, chưa có thì chờ tải. |
| `js/data/docx.js` | 757 | `DocxTemplate` | Libs | 4 | Đọc/ghi template BBTN (.docx) bằng JSZip + DOM XML: điền ô theo (bảng, hàng, cột lưới) và chèn giá trị vào "khe" trong đoạn văn (regex có nhóm (?<v>…)) mà vẫn giữ định dạng run gốc. |
| `js/data/bct-docx.js` | 170 | `BctDocx` | BctAppendix | 2 | Ghi Phụ lục biến dòng chân sứ vào mẫu phụ lục .docx của đơn vị (DocxTemplate đã mở): đi lần lượt đoạn văn / bảng của mẫu, nhận dạng phần (a–e), phía, pha bằng BctAppendix.classify, dựng lại hàng số liệu của từng bảng từ hàng mẫu (giữ… |
| `js/data/file-store.js` | 37 | `FileStore` |  | 3 | Kho file đính kèm biên bản trong trình duyệt (IndexedDB): file lớn như báo cáo SFRA (.docx có ảnh) không để trong localStorage. Biên bản chỉ giữ mã file; file đi kèm khi lưu .json (base64) và khi lưu CSDL (Storage). |
| `js/data/ocr.js` | 125 | `Ocr` |  | 1 | Nhận dạng chữ trên ảnh (OCR) ngay trong trình duyệt bằng Tesseract.js — ảnh không gửi đi đâu. Thư viện (public/lib, cùng app) và dữ liệu ngôn ngữ (tiếng Anh, ~10 MB, từ cdn.jsdelivr.net) chỉ tải khi dùng lần đầu, sau đó lưu đệm. Ảnh… |
| `js/data/ocr-grid.js` | 171 | `OcrGrid` |  | 1 | Tách bảng kẻ ô trên ảnh trang scan (BBTN cũ): tìm đường kẻ ngang / dọc, dựng lưới ô (kể cả ô gộp hàng / cột) để OCR từng ô riêng — Tesseract đọc số trong ô chính xác hơn nhiều so với đọc cả trang có lưới kẻ. Hàm thuần trên mảng điểm ảnh… |
| `js/data/pdf-text.js` | 389 | `PdfText` | OcrGrid, MineruPages | 5 | Đọc PDF trong trình duyệt bằng PDF.js — file không gửi đi đâu. PDF scan được render rồi OCR bằng Tesseract.js tải theo yêu cầu; PDF và ảnh từng trang không được gửi lên dịch vụ OCR. |
| `js/data/field-sheet-xlsx.js` | 34 | `FieldSheetXlsx` | FieldSheet | 1 | Đọc file .xlsx tải từ Google Sheet "Phiếu hiện trường" (tools/gsheet): lấy các tab phiếu (ô A1 bắt đầu "#T\|", bỏ tab mẫu MAU_…, phiếu đã xóa XOA_…) rồi đọc từng tab bằng FieldSheet.readSheet. File chỉ đọc trên máy, không gửi đi đâu. Ghi… |
| `js/data/db.js` | 624 | `DB` | SUPABASE_CONFIG, LocalStore, Common, Library, SessionSave, TrendInline | 29 | Kho dữ liệu Supabase: kết nối, đăng nhập, ghi/đọc lần thí nghiệm, thiết bị, tài liệu, danh mục. Không biết loại thiết bị: các dòng số liệu do mô-đun loại thiết bị dựng sẵn (js/domain/types/*/to-rows.js). |
| `js/data/bushing-k-repo.js` | 22 | `BushingKRepo` | DB, LocalStore, BushingK | 1 | Nạp bảng hệ số K sứ cho lớp nghiệp vụ: từ CSDL khi đã đăng nhập, lưu bản sao trên máy để dùng khi offline. |
| `js/data/criteria-repo.js` | 38 | `CriteriaRepo` | DB, LocalStore, Criteria, QD | 1 | Nạp bộ tiêu chí đơn vị cho lớp nghiệp vụ: từ CSDL khi đã đăng nhập, lưu bản sao trên máy để dùng khi offline; lưu / khôi phục ngưỡng (chỉ admin, RLS kiểm tra phía CSDL). |
| `js/data/maker-criteria-repo.js` | 36 | `MakerCriteriaRepo` | DB, LocalStore, MakerCriteria | 1 | Nạp "Tiêu chuẩn theo hãng" (bảng maker_criteria) cho lớp nghiệp vụ MakerCriteria: từ CSDL khi đã đăng nhập, lưu bản sao trên máy để dùng khi offline; CSDL chưa chạy migration → giữ bảng mặc định trong mã nguồn. Lưu / xóa dòng: chỉ admin… |
| `js/data/instruments/cpc100.js` | 135 | `Cpc100` |  | 2 | Bộ đọc file XML OMICRON CPC 100: đặc tính từ hóa (card nType = 8, "Excitation") và tỷ số TI (card nType = 3, "CTRatio"). Trích điểm khuỷu (U_k, I_k) và các mốc 25 %, 50 %, 75 %. Khuỷu theo IEC 61869-2: tăng U 10 % thì I tăng 50 %; ưu… |
| `js/data/instruments/tm1800.js` | 184 | `Tm1800` |  | 1 | Bộ đọc file lưu trữ máy đo thời gian máy cắt Megger (Programma) TM1800: file .arc xuất từ máy (một trạm, nhiều lần thử). Cấu trúc file (tự giải, không có tài liệu hãng): đầu file mô tả trạm, sau đó là chuỗi bản ghi nối tiếp [01 00 00 00… |
| `js/data/instruments/wa2293.js` | 176 | `Wa2293` |  | 1 | Bộ đọc file xuất từ máy đo Haefely 2293 (Winding Analyzer): .csv (UTF-16, tab) có điện trở một chiều theo nấc, tỷ số biến theo nấc, thông số chuyển nấc OLTC; .bin cùng tên có dạng sóng điện trở động (chụp sóng OLTC). Định dạng .bin theo… |
| `js/data/instruments/mrct.js` | 431 | `Mrct` | Cpc100 | 2 | Bộ đọc số liệu máy đo biến dòng Megger MRCT (phần mềm PowerDB): - file .pdbxml (dữ liệu PowerDB): điện trở một chiều, điểm khuỷu, đường cong từ hóa, dòng định mức và — khi đã đo tỷ số (mảng ratio_*) — tỷ số định mức/đo, sai số %, lệch… |
| `js/data/instruments/doble-m4000.js` | 57 | `DobleM4000` |  | 2 | Đọc file .txt xuất từ máy đo tgδ Doble M4000 ("M4000 - Clipboard"): thông tin chung (ngày, trạm, thiết bị, nhiệt độ) và bảng "Test Results": No \| Test ID \| LC \| Circ. Desc. (GAR/UST/GND) \| kV \| mA \| Watts \| Meas. %PF \| Corr. Fctr \|… |
| `js/data/instruments/dirana.js` | 118 | `Dirana` | Dfr | 3 | Đọc CSV DIRANA: trích phép đo, nhãn sứ, pha và dữ liệu đáp ứng tần số. Hai dạng file: [FDSData] (cột Tan Delta, c') và bản 4.x [FrequencySweeps] (cột Tangent Delta, C(Real)); tgδ tính bằng %, C bằng F. |
| `js/data/instruments/dirana-xlsx.js` | 113 | `DiranaXlsx` | Dirana | 2 | Đọc file Excel DIRANA xuất từ Primary Test Manager (vd AT2.xlsx): sheet "Job" (ngày giờ từng phép đo), "Asset" (kiểu MBA), mỗi phép đo một sheet có dòng "DIRANA Test": thông số đo, kết quả phân tích (độ ẩm cellulose, phân loại, độ dẫn… |
| `js/data/instruments/ir-xlsx.js` | 10 | `IrXlsxFile` |  | 2 | Đọc file Excel điện trở cách điện của đơn vị (.xlsx / .xls) → mảng sheet, mỗi sheet là mảng hàng (mảng ô). Ánh xạ vào biểu mẫu ở js/domain/types/mba/import-ir-xlsx.js. |

### Giao diện cổ điển (`ui`)

| Tệp | Dòng | Khai báo | Gọi → | ← Được gọi bởi | Mô tả |
|---|---:|---|---|---|---|
| `js/ui/icons.js` | 43 | `Icons` |  | 20 | Icon SVG cho mô-đun giao diện cổ điển (chuỗi HTML) — cùng bộ nét với vỏ React (lucide, giấy phép ISC). Thay các ký tự dùng làm icon (› ‹ × ✓ ✕ ✎ ▾ ▸ ⚠ ○ ●): ký tự hiển thị khác nhau theo phông, không căn giữa được và trình đọc màn hình… |
| `js/ui/tip.js` | 21 | `Tip` | Icons | 7 | Tip có chủ đích: phần giải thích không cần đọc mỗi lần nằm trong bong bóng sau nút ⓘ, màn hình chỉ giữ việc cần làm. Đóng / mở, Esc, bấm ra ngoài: js/ui/tips-ui.js (dùng chung với bộ tự thu gọn đoạn dài còn sót). Tip.icon(html, label) →… |
| `js/ui/states.js` | 110 | `States` | AuthUI, Icons | 15 | Trạng thái chung của trang (GĐ 5, docs/KE_HOACH_PRODUCTION.md): đang tải / rỗng / lỗi theo một mẫu — nói rõ việc gì xảy ra và bấm gì tiếp. Lỗi tải dữ liệu không được hiện như danh sách rỗng ("Chưa có…"): dùng States.error có nút Thử… |
| `js/ui/a11y.js` | 74 | `A11y` |  | 1 | Truy cập (GĐ 6, docs/KE_HOACH_PRODUCTION.md): - vùng cuộn (bảng rộng trên điện thoại, khung có thanh cuộn) không có ô nhập / nút bên trong → nhận tiêu điểm bàn phím (tabindex="0", role="region", tên từ tiêu đề gần nhất) để cuộn được… |
| `js/ui/dialog.js` | 118 | `AppDialog` | Icons | 21 | Hộp thoại xác nhận / nhập theo giao diện app, thay confirm() / prompt() của trình duyệt. if (!(await AppDialog.confirm('Xóa …?', { ok: 'Xóa thiết bị', danger: true }))) return; const s = await AppDialog.prompt('Nhập ngày …', { title,… |
| `js/ui/save-conflict-ui.js` | 83 | `SaveConflictUI` | SessionSave, AppDialog, Icons | 2 | Hỏi người dùng khi lưu biên bản gặp bản đã có (CSDL save_session trả mã) — giao diện cho SessionSave.run. const r = await SaveConflictUI.save(saveFn, { serial, asNew, existing, reportNo }); // null khi hủy |
| `js/ui/workflow.js` | 116 | `Workflow` | DB, LocalStore, Library, AuthUI, Icons, StandardsUI | 6 | Khung quy trình của một biên bản: tiến trình các hạng mục, 4 bước của mỗi hạng mục (Chuẩn bị · Hướng dẫn đo · Nhập số liệu · Đánh giá) và khung Tài liệu tham khảo. Nội dung bước và tài liệu do loại thiết bị khai báo (EquipmentTypes:… |
| `js/ui/flow.js` | 66 | `Flow` |  | 1 | Luồng công việc của một lần thí nghiệm (C105): thanh bên nhóm theo 8 bước thay vì theo kiểu màn hình. 1 Xuất xưởng · 2 Lịch sử · 3 Khởi tạo lần TN · 4 Nhập số liệu · 5 Đối chiếu · 6 Đánh giá theo tiêu chuẩn · 7 Đánh giá xu hướng · 8 Báo… |
| `js/ui/auth-ui.js` | 446 | `AuthUI` `Notify` | DB, App, Icons, UsersUI | 13 | Đăng nhập / đăng ký (Google, email), trạng thái phiên, thông báo và vạch tiến trình. Trạng thái phiên: unconfigured → checking → signed-out \| signed-in; thêm redirecting / signing-out khi đang chuyển. |
| `js/ui/users-ui.js` | 101 | `UsersUI` | DB, Common, App, AuthUI, AppDialog, States | 2 | Quản lý người dùng (chỉ admin, trang riêng ở nhóm Quản trị trên thanh bên): duyệt tài khoản mới đăng ký, đổi / thu hồi quyền. Tài khoản mới ở trạng thái 'none' (chờ duyệt) — không xem được số liệu cho tới khi được cấp quyền. |
| `js/ui/abnormal-ui.js` | 172 | `AbnormalUI` | DB, Libs, AbnormalStats, Common, App, States | 1 | Trang "Thống kê bất thường" (thanh bên, dưới Danh mục thiết bị): thiết bị có hạng mục Không đạt / Cần xem xét theo trạm, loại, pha, hạng mục; đếm số thiết bị theo loại (MBA, KH, MC, TI, TU…); xuất Excel. Số liệu: DB.abnormalData, tính ở… |
| `js/ui/field-trip-ui.js` | 173 | `FieldTripUI` | DB, FieldTrip, App, AppDialog, FieldSyncUI, Icons | 3 | Trang CSDL, mục "Giao nhập hiện trường" cho biên bản đang mở (văn phòng, vai trò Nhập liệu / Quản trị): chọn người (vai trò Hiện trường…), mở giai đoạn hiện trường, theo dõi, kết thúc và lấy số về máy, mở lại. Chặn lưu đè: trước khi lưu… |
| `js/ui/field-sync-ui.js` | 453 | `FieldSyncUI` | DB, FileStore, LocalStore, Common, FieldSync, FieldTrip, FinalCheck, App, AuthUI, AppDialog, FieldUI | 3 | Nhập hiện trường trên điện thoại: danh sách phiếu được giao (trang chính), mở biên bản từ CSDL, gửi từng ô khi có sóng, lấy số người khác nhập (khoảng 20 giây một lần), chọn khi hai người sửa cùng ô, báo xong hiện trường. Ô nhập vẫn là… |
| `js/ui/db-ui.js` | 358 | `DbUI` | DB, Common, FieldTrip, FinalCheck, Records, App, AppendixUI, AuthUI, Catalog, AppDialog, FieldTripUI, Icons … (+3) | 4 | Trang CSDL (kết nối, đăng nhập, biên bản đã lưu, nhập Test report). Trang Xu hướng ở trend-ui.js. |
| `js/ui/trend-ui.js` | 652 | `TrendUI` | DB, Libs, Common, Criteria, TrendEval, TrendForecast, App, Icons, States | 1 | Trang Xu hướng (X46): chọn thiết bị, hạng mục, pha, khung thời gian; bảng đánh giá xu hướng từng chuỗi (TrendEval); đồ thị từng chuỗi đã chọn (giá trị hoặc % so với khởi đầu), bật/tắt dự báo; xuất bảng .xlsx và ảnh .png từng đồ thị.… |
| `js/ui/factory-ui.js` | 835 | `FactoryUI` | DB, HitachiBushing, Common, EquipmentTypes, FactoryTree, Records, Factory, Catalog, DbUI, Icons, States | 2 | Trang XX — số liệu xuất xưởng: cây Trạm → Ngăn → Thiết bị → Số chế tạo, tìm nhanh, danh sách các lần FAT đã lưu CSDL và máy trong file .xlsx chỉ nạp trên máy; chuột phải (hoặc nút ⋯, phím ContextMenu / Shift+F10) mở menu Xem · Sửa ·… |
| `js/ui/setup-ui.js` | 369 | `SetupUI` | DB, Common, EquipmentSpecs, EquipmentTypes, Records, Report, Schema, Catalog, FactoryUI, States | 1 | Trình khởi tạo BBTN — bước ① Thiết bị: chọn Trạm → Ngăn (vị trí lắp đặt) → Thiết bị → Pha (tổ 3 máy 1 pha rời) từ danh mục CSDL, rồi áp: gắn ngăn, chọn template theo cấu hình / pha, số chế tạo các máy, tự nạp test report và thông số kỹ… |
| `js/ui/catalog-ui.js` | 543 | `Catalog` | DB, LocalStore, CatalogTree, Common, EquipmentSpecs, EquipmentTypes, App, AppDialog, FieldSheetUI, Icons, States | 5 | Danh mục Trạm → Ngăn lộ → Thiết bị: cây xổ / thu gọn (thiết bị phụ thuộc xổ dưới máy chính), khung lọc (tìm không dấu, loại, trạng thái — js/domain/catalog-tree.js), thêm/sửa/xóa theo vai trò. Ô nhập có danh sách gợi ý (giá trị mặc định… |
| `js/ui/equipment-profile-ui.js` | 404 | `EquipProfileUI` | DB, Libs, LocalStore, Common, EquipLabel, EquipmentTypes, App, States | 1 | Mã QR thiết bị (X41): trang "Hồ sơ thiết bị" mở khi quét tem (?tb=<id>) và trang "In tem mã QR" (tờ A4 dán tem 3 × 3 cm). Hồ sơ: thông tin, tình trạng kỹ thuật theo lần thí nghiệm gần nhất (Đạt / Cần xem xét / Không đạt), thông số định… |
| `js/ui/backup-ui.js` | 417 | `BackupUI` | DB, Libs, LocalStore, Backup, Common, App, AuthUI, AppDialog, Icons, States, Tip | 1 | Trang "Sao lưu dữ liệu" (X43, admin; menu tài khoản → Quản trị): tình trạng sao lưu tự động sang Google Drive, Sao lưu ngay / Hủy / Chạy tiếp, tiến trình theo bảng (tự cập nhật khi đang chạy), lịch sử, kiểm tra cài đặt, tải bản sao về… |
| `js/ui/qltn-bbtn-page.js` | 247 | `QltnBbtnPage` | QltnBbtn | 1 | Tải BBTN từ QLTN (X45): mã chạy trong tab QLTN qua dấu trang "Tải BBTN từ SiteTest" — đọc lưới biên bản, lưu danh sách (QLTNPACK_manifest_*.json), tải bản xem biên bản thành gói QLTNPACK_*.zip. Nhận trạm / loại: js/domain/qltn-bbtn.js… |
| `js/ui/qltn-bbtn-ui.js` | 126 | `QltnBbtnUI` | DB, Common, QltnBbtn, App, QltnBbtnPage, States | 1 | Trang ẩn "Tải BBTN từ QLTN" (X45, chỉ admin): bấm 3 lần vào tiêu đề trang Sao lưu dữ liệu để mở. Chọn trạm (danh mục trạm trong CSDL) và loại biên bản → chép cấu hình, kéo dấu trang "Tải BBTN từ SiteTest", tải bbtn.py + cấu hình. Trên… |
| `js/ui/kconf-ui.js` | 198 | `KConf` | BushingKRepo, DB, Libs, BushingK, Common, App, AppDialog, Icons, Tip | 1 | Cấu hình bảng hệ số quy đổi tgδ sứ xuyên về 20 °C (QĐ 1901 và theo hãng). Chỉ admin được thêm/sửa/xóa. |
| `js/ui/criteria-ui.js` | 164 | `CriteriaUI` | CriteriaRepo, DB, MakerCriteriaRepo, Common, Criteria, EquipmentTypes, MakerCriteria, QD, App, AppDialog | 1 | Trang "Bộ tiêu chí": các ngưỡng đánh giá theo QĐ 1901 và ngưỡng đơn vị đã chỉnh. Mọi người xem; chỉ admin chỉnh. Giá trị gốc QĐ 1901 luôn hiện cạnh giá trị đang áp dụng; ngưỡng đã chỉnh được ghi vào kết luận tự động của BBTN. |
| `js/ui/standards-ui.js` | 239 | `StandardsUI` | DB, Libs, LocalStore, EquipmentTypes, Library, App, AppDialog, States, Workflow | 2 | Trang quản lý thư viện tài liệu; giao tiếp CSDL chỉ qua DB. |
| `js/ui/appendix-ui.js` | 697 | `AppendixUI` | BctDocx, DB, DocxTemplate, FileStore, DiranaXlsx, Dirana, IrXlsxFile, Libs, LocalStore, Appendix, Criteria, DfrW … (+10) | 3 | Trang phụ lục BBTN: quản lý đồ thị OLTC, báo cáo SFRA và phép đo DFR. Trang "Phụ lục BBTN": chụp sóng OLTC và báo cáo SFRA — mở SFRA Analyzer để phân tích, tải báo cáo Word về rồi nạp vào đây; khi xuất BBTN báo cáo được nối nguyên văn… |
| `js/ui/pdf-appendix-ui.js` | 133 | `PdfAppendixUI` | FileStore, PdfText, AppDialog, Icons | 5 | Phụ lục PDF đính kèm cuối BBTN (vd báo cáo "CT TEST REPORT" in từ PowerDB / Megger MRCT của TI): file PDF giữ trong kho file của trình duyệt (FileStore), danh sách ở state.att.pdfAppx = [{ id, name, size, pages, title, use, phases? }] —… |
| `js/ui/import-report-ui.js` | 628 | `ImportReportUI` | DB, DocxTemplate, PdfText, ImportCommon, MineruPages, Common, EquipmentTypes, FieldTrip, Records, SessionSave, Catalog, DbUI … (+5) | 1 | Nhập BBTN cũ theo lô. Dữ liệu được lưu nháp tự động; PDF có thể soát cạnh sau. |
| `js/ui/qltn-ui.js` | 297 | `QltnUI` | LocalStore, EquipmentTypes, App, TrendInlineUI | 1 | Gửi số liệu biên bản sang phiếu nhập QLTN của đơn vị. App dựng gói { tên ô: giá trị } (phiếu theo loại thiết bị: MbaQltn / TiQltn .payload) và chép vào bộ nhớ tạm. Trên trang QLTN, người dùng bấm dấu trang "Điền từ SiteTest" và dán gói… |
| `js/ui/types/mba/cpc-dialog.js` | 107 | `CpcImport` | Schema, App, AuthUI | 1 | MBA: hộp thoại nhập đặc tính từ hóa biến dòng chân sứ từ file XML CPC 100 (mục 11). Đọc file bằng bộ đọc js/data/instruments/cpc100.js, cho chọn phía/pha/cuộn rồi điền vào lưới bct.*.ex.*. |
| `js/ui/types/mba/mrct-dialog.js` | 296 | `MrctImport` | Mrct, PdfText, CtCore, Schema, App, AuthUI, PdfAppendixUI | 1 | MBA: hộp thoại nhập số liệu biến dòng chân sứ đo bằng Megger MRCT (mục 11). Nhận file .pdbxml (PowerDB) và báo cáo PDF "CT TEST REPORT"; đọc bằng js/data/instruments/mrct.js. Người dùng gán mỗi CT vào phía/pha của MBA và mỗi lõi vào… |
| `js/ui/types/mba/doble-dialog.js` | 111 | `DobleImport` | DobleM4000, Common, MbaDoble, App, AuthUI | 1 | MBA: hộp thoại nhập tgδ / điện dung sứ và cuộn dây từ file .txt máy Doble M4000 (mục 5, mục 7). Đọc bằng js/data/instruments/doble-m4000.js; đoán ô đích bằng MbaDoble.guess (js/domain/types/mba/doble-map.js). Người dùng xem từng phép… |
| `js/ui/types/mba/oltc-chart.js` | 96 | `OltcChart` | OltcWave, Mba2293 | 1 | MBA: vẽ đồ thị điện trở động R(t) khi chuyển nấc OLTC lên canvas — xem trước ở mục 9 và ảnh PNG cho phụ lục BBTN. Đồ thị in trên giấy trắng nên dùng màu cố định (không theo giao diện sáng/tối). |
| `js/ui/types/mba/dfr-chart.js` | 138 | `DfrChart` |  | 3 | MBA: vẽ đặc tuyến tgδ theo tần số (DFR sứ đầu vào, DIRANA) trên trục tần số logarit — xem trước ở trang Phụ lục và ảnh PNG cho phụ lục BBTN. Đồ thị in trên giấy trắng nên dùng màu cố định (không theo giao diện sáng/tối). |
| `js/ui/types/mba/moist-dfr-ui.js` | 150 | `MoistDfrUI` | DiranaXlsx, Dirana, Libs, DfrW, AppDialog, DfrChart | 2 | MBA, mục độ ẩm cách điện rắn: nạp CSV DIRANA đo cách điện cuộn dây (CHL / CLT / CHT), chọn cách điện và pha, xem trước đồ thị tgδ theo tần số; đồ thị đính kèm phụ lục BBTN (DfrW.appendix). Lõi giao diện gọi qua TypeUI.MBA. |
| `js/ui/types/mba/wa2293-dialog.js` | 219 | `Wa2293Import` | Wa2293, OltcWave, Mba2293, Schema, App, AuthUI | 1 | MBA: hộp thoại nhập số liệu máy đo Haefely 2293 (.csv + .bin cùng tên) vào mục 7 (điện trở một chiều), tỷ số biến và chụp sóng OLTC → phụ lục BBTN. Đọc file bằng js/data/instruments/wa2293.js, ánh xạ vào biểu mẫu bằng… |
| `js/ui/types/mba/nameplate-dialog.js` | 129 | `NameplateImport` | Ocr, MbaNameplate, App, AuthUI | 1 | MBA: hộp thoại đọc ảnh nameplate (mục 0). OCR bằng js/data/ocr.js, tách trường bằng js/domain/types/mba/nameplate.js. Người dùng xem ảnh, sửa giá trị, chọn ô cần điền. Sau khi điền: ô đọc chưa chắc chắn tô vàng, ô không đọc được tô đỏ… |
| `js/ui/types/mba/ui.js` | 772 | `TypeUI` | BctDocx, DB, DocxTemplate, IrXlsxFile, Libs, HitachiBushing, BushingK, Common, Dfr, OltcWave, QD, Records … (+23) | — | MBA: phần giao diện riêng của loại thiết bị — chú thích từng hạng mục, cấu hình ở mục 0, công cụ mục 5/6/7/8/9/11 (sứ, đối tượng đo tgδ, Haefely 2293 và xem trước chụp sóng OLTC, CPC 100), file test report sứ Hitachi. Lõi giao diện… |
| `js/ui/types/ti/cpc-dialog.js` | 113 | `TiCpcImport` | Cpc100, TiImportCpc, TiSchema, AppDialog | 1 | TI: hộp thoại nhập file XML OMICRON CPC 100 (mỗi file một pha): đặc tính từ hóa từng cuộn và tỷ số (card CTRatio). Đọc bằng js/data/instruments/cpc100.js; quyết định ô cần ghi ở js/domain/types/ti/import-cpc.js. Dùng chung khung… |
| `js/ui/types/ti/mrct-dialog.js` | 144 | `TiMrctImport` | Mrct, PdfText, TiImportMrct, TiSchema, AppDialog, PdfAppendixUI | 1 | TI: hộp thoại nhập số liệu Megger MRCT (.pdbxml PowerDB, PDF "CT TEST REPORT"). Kế thừa phần đọc và gộp file của BCT chân sứ MBA (js/data/instruments/mrct.js); quyết định ô cần ghi ở js/domain/types/ti/import-mrct.js. Dùng chung khung… |
| `js/ui/types/ti/ui.js` | 72 | `TypeUI` | TiSchema, PdfAppendixUI, TiCpcImport, TiMrctImport | — | Biến dòng điện (TI): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: số cuộn thứ cấp, đầu phân dòng và cấp chính xác từng cuộn, giới hạn R cách điện của NSX. Lõi giao diện (js/ui/app.js) gọi qua TypeUI.TI. |
| `js/ui/types/tu/ui.js` | 75 | `TypeUI` | TuSchema, TuM4000Import | — | Biến điện áp kiểu tụ (TU): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: bộ 3 pha / 1 pha, số cuộn thứ cấp, ký hiệu đầu và cấp chính xác từng cuộn, sơ đồ đo tgδ, loại điện môi khối tụ, giới hạn R cách… |
| `js/ui/types/kh/ui.js` | 26 | `TypeUI` |  | — | Kháng điện dầu (KH): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: máy 3 pha chung / máy 1 pha của tổ 3 pha rời, điểm nối đất lõi từ – gông từ, số cuộn nhị thứ BCT. Lõi giao diện (js/ui/app.js) gọi qua… |
| `js/ui/types/mc/tm1800-dialog.js` | 124 | `McTm1800Import` | Tm1800, McImportTm1800, AppDialog | 1 | MC: hộp thoại nhập file lưu trữ máy đo thời gian TM1800 (.arc). File chứa nhiều lần thử (mỗi lần một máy cắt); người dùng chọn lần thử, chọn lần ghi cho từng thao tác (mặc định lần ghi cuối có số), rồi điền bảng thời gian. Đọc bằng… |
| `js/ui/types/tu/m4000-dialog.js` | 80 | `TuM4000Import` | DobleM4000, TuImportM4000, TuSchema, AppDialog | 1 | TU: hộp thoại nhập tgδ, điện dung từ file .txt máy Doble M4000 (mục 6). Đọc bằng js/data/instruments/doble-m4000.js; ghép tầng tụ / sơ đồ ở js/domain/types/tu/import-m4000.js. Người dùng xem trước, đổi sơ đồ (nếu app đoán sai), rồi điền. |
| `js/ui/types/mc/ui.js` | 69 | `TypeUI` | McSchema, McTm1800Import | — | Máy cắt SF6 (MC): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: số chỗ cắt mỗi pha, số bộ truyền động, số cuộn cắt, điện trở đóng trước, tụ phân áp, kiểu truyền động, loại tiếp điểm phụ và giới hạn của… |
| `js/ui/types/dcl/ui.js` | 28 | `TypeUI` | DclSchema | — | Dao cách ly (DCL): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: mẫu BBTN, số bộ truyền động, số dao tiếp địa, động cơ, số dòng bảng tiếp điểm phụ. Lõi giao diện (js/ui/app.js) gọi qua TypeUI.DCL. |
| `js/ui/types/csv/ui.js` | 25 | `TypeUI` | CsvSchema | — | Chống sét van (CSV): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: mẫu BBTN, số phần tử (tầng) mỗi pha. Lõi giao diện (js/ui/app.js) gọi qua TypeUI.CSV. |
| `js/ui/types/kk/ui.js` | 28 | `TypeUI` | KkSchema | — | Kháng điện khô (KK): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: mẫu BBTN, kết cấu (kháng trung tính nhiều tầng / kháng hạn dòng 3 pha), số tầng. Lõi giao diện (js/ui/app.js) gọi qua TypeUI.KK. |
| `js/ui/types/mba/model3d-ui.js` | 737 | `MbaModel3DUI` | LocalStore, Appendix, MbaModel3DMap, App, Workflow | 1 | Dựng mô hình MBA bằng hình khối và nối bộ phận tới schema đang mở. |
| `js/ui/voice-input.js` | 177 | `VoiceInput` | LocalStore, VnNumber, App, FieldUI | 2 | Nhập số liệu bằng Web Speech API, dùng lại các sự kiện nhập tay của biểu mẫu. Lệnh: "dừng" / "dừng lại", "lùi" / "quay lại", "bỏ qua" / "tiếp", "xóa" / "xóa ô"; còn lại đọc thành số (VnNumber). Trang Nhập hiện trường (ô data-fe): chuyển… |
| `js/ui/view-prefs.js` | 34 | `ViewPrefs` | LocalStore, App | 3 | Kiểu hiển thị của từng màn (chủ dự án duyệt 30/12/2026: đưa cả các mẫu A1–C2 vào app để tùy chọn, giữ kiểu cũ). Nhớ theo máy, không phải dữ liệu biên bản. Kiểu nào cũng dùng chung ô [data-k], cách lưu, hoàn tác và đánh giá. |
| `js/ui/grid-views-ui.js` | 151 | `GridViewsUI` | Common, GridView, App, Icons, ViewPrefs | 1 | Hai kiểu hiển thị bảng số liệu ở bước Nhập số liệu (mẫu B1, B2, chủ dự án duyệt 30/12/2026): compact — bảng gọn: ẩn cột tính, chọn xem thêm từng nhóm; chạm một ô thì khung chi tiết ghi đủ các dòng đánh giá của ô đó inline — kết quả (quy… |
| `js/ui/summary-ui.js` | 94 | `SummaryUI` | Common, FinalCheck, GridView, App, Workflow | 1 | Hai kiểu hiển thị trang Tổng hợp & kết luận (mẫu C1, C2, chủ dự án duyệt 30/12/2026): list — danh sách hạng mục đúng thứ tự, mở sẵn các dòng Không đạt / Cần xem xét kèm nút tới đúng ô page — trình bày như bảng hạng mục trang 1 của BBTN,… |
| `js/ui/field-ui.js` | 391 | `FieldUI` | LocalStore, Common, EquipmentTypes, FieldEntry, App, Icons, Tip, ViewPrefs, VoiceInput | 3 | Trang "Nhập hiện trường" (HT): nhập từng ô trên điện thoại / máy tính bảng — một ô lớn, nút Trước / Tiếp lớn, đọc số bằng giọng nói tự sang ô kế, bản đồ ô để nhảy nhanh, đánh giá ngay dưới ô. Ô nhập vẫn là [data-k] trong #main nên dùng… |
| `js/ui/field-sheet-ui.js` | 286 | `FieldSheetUI` | DB, FieldSheetXlsx, Libs, LocalStore, EquipmentTypes, FieldSheet, App | 2 | Nhập từ phiếu hiện trường (Google Sheet, tools/gsheet): người dùng tải file .xlsx của bảng tính, chọn ở bước "Lần thí nghiệm"; app tìm phiếu của đúng thiết bị, hiện bảng đối chiếu rồi điền vào biên bản đang mở. Không ghi đè: ô mới điền,… |
| `js/ui/trend-inline-ui.js` | 196 | `TrendInlineUI` | DB, LocalStore, Common, Criteria, TrendForecast, TrendInline, App, DbUI, States | 5 | Xu hướng ngay tại ô nhập: tải lịch sử đo của các thiết bị trong biên bản (theo số chế tạo — cả biên bản mới đang lập ở hiện trường, không cần lưu CSDL trước), lưu tạm trong trình duyệt để dùng khi mất mạng; dưới mỗi ô số có lịch sử hiện… |
| `js/ui/help-ui.js` | 269 | `HelpUI` | App, MobileUI, Workflow | 2 | Trang hướng dẫn trong ứng dụng; bộ chuyển đổi Markdown nhỏ chỉ nhận cú pháp trong tài liệu dự án. |
| `js/ui/back-to-top.js` | 31 | `BackToTop` |  | — | Nút "Về đầu trang": hiện ở góc phải dưới khi cuộn quá ~0,6 màn hình (trang dài), bấm để cuộn lên đầu. Trang Nhập hiện trường trên điện thoại có thanh nút dính đáy → nút đặt cao hơn (CSS .btt.lift). |
| `js/ui/mobile-ui.js` | 91 | `MobileUI` |  | 1 | Điện thoại (màn ≤ 700 px): thanh đầu trang tự ẩn khi cuộn xuống để nhường chỗ cho ô nhập số, hiện lại khi cuộn lên hoặc về gần đầu trang. Không ẩn khi đang thao tác trong thanh (menu Mở / Lưu / Xuất, danh sách phiên, tài khoản đang mở).… |
| `js/ui/tips-ui.js` | 142 | `TipsUI` | Icons | — | Gọn mắt: đoạn giải thích dài (hint-text, khung ghi chú thông tin) chỉ hiện câu đầu + nút ⓘ; bấm ⓘ mở bong bóng chứa phần còn lại (bấm ra ngoài / Esc để đóng). Tự áp cho mọi trang vẽ vào #main (theo dõi thay đổi DOM). Không thu gọn: cảnh… |
| `js/ui/guide-ui.js` | 262 | `GuideUI` | DB, Libs, LocalStore, PdfText, Common, EquipmentTypes, App, AppDialog, HelpUI, Workflow | 1 | Bước 2 "Hướng dẫn đo" của mỗi hạng mục: nội dung Markdown có hình (mặc định theo loại thiết bị — EquipmentTypes.guide), Admin chỉnh cho đơn vị (lưu bảng workflow_guides) và khôi phục mặc định. Hình nằm trong kho file riêng tư của CSDL… |
| `js/ui/home-ui.js` | 119 | `HomeUI` | DB, Common, EquipmentTypes, FieldTrip, App, FieldSyncUI, Icons, States | 1 | Trang chính "Thí nghiệm hiện trường" (C107 GĐ 0.4): chọn loại thiết bị để lập biên bản mới, tiếp tục biên bản đang mở, biên bản gần đây trong CSDL (mọi loại, lọc theo loại). Loại chưa có gói hiện mờ "sắp có" (EquipmentTypes.catalog()).… |
| `js/ui/react-bridge.js` | 105 | `ReactBridge` | DB, LocalStore, Common, Compare, Criteria, Readiness, SiteReport, TrendInline, App, States, TrendInlineUI, ReactPages | 1 | Cầu nối trang React của luồng C105 (bước 2 LS, bước 5 ĐC, bước 8 BC): app.js vẽ khung <section data-react-page="…">, mô-đun này gom dữ liệu của biên bản đang mở (qua window.App) thành props và gọi window.ReactPages.mount. Tách khỏi… |
| `js/ui/app.js` | 2414 | `App` | DB, DocxTemplate, Libs, LocalStore, Common, Criteria, EditHistory, EquipmentSpecs, EquipmentTypes, FieldTrip, FinalCheck, FindingKind … (+46) | 34 | Lõi giao diện Site Test Report: vẽ biểu mẫu theo schema của loại thiết bị, đánh giá tức thời, lưu/mở, xuất DOCX/XLSX. Phép tính, đánh giá, dòng CSDL và cách ghi BBTN do loại thiết bị khai báo (EquipmentTypes, js/domain/); phần giao diện… |

### Vỏ React (`react`)

| Tệp | Dòng | Khai báo | Gọi → | ← Được gọi bởi | Mô tả |
|---|---:|---|---|---|---|
| `src/app-shell.tsx` | 398 | — | button.tsx, nav-icons.tsx, theme.ts | 1 |  |
| `src/components/ui/button.tsx` | 39 | — | utils.ts | 1 |  |
| `src/lib/utils.ts` | 6 | — |  | 1 |  |
| `src/main.tsx` | 141 | `ReactPages` | app-shell.tsx, nav-icons.tsx, react-pages.tsx, style-vars.ts, sw-register.ts, theme.ts | 1 |  |
| `src/nav-icons.tsx` | 77 | — |  | 5 | Icon thay chữ viết tắt đầu mục (XX, LS, NB, DB, KT, HT, ĐC, BC, PL…) trên thanh bên và ở tiêu đề trang. Hạng mục thí nghiệm đánh số 1…13 giữ số như BBTN. Mã cổ điển (js/ui/*.js) vẫn ghi chữ viết tắt trong <span class="secno">;… |
| `src/pages/compare-page.tsx` | 117 | — | nav-icons.tsx, step-text.ts | 2 | Bước 5 · Đối chiếu số liệu (C105): mỗi đại lượng đo lần này cạnh xuất xưởng (XX), mốc khởi đầu, lần trước và % lệch. Dữ liệu dựng ở lớp nghiệp vụ (Compare.table, js/domain/compare.js); trang chỉ lọc và hiển thị. |
| `src/pages/history-page.tsx` | 150 | — | nav-icons.tsx | 2 | Bước 2 · Lịch sử thí nghiệm (C105): các lần thí nghiệm trước của thiết bị trong biên bản, theo phiên (ngày, loại, hạng mục, số giá trị); lần nào là mốc khởi đầu, lần nào là lần trước. Chỉ hiển thị — dữ liệu do app.js truyền vào (lịch sử… |
| `src/pages/site-report-page.tsx` | 95 | — | nav-icons.tsx, step-text.ts | 2 | Bước 8 · Báo cáo đánh giá tại hiện trường (C105): nhập người lập / người duyệt, kiến nghị; xem trước đúng nội dung sẽ xuất. Nội dung dựng ở lớp nghiệp vụ (SiteReport.build, js/domain/site-report.js) — trang xem trước và tệp .docx dùng… |
| `src/react-pages.tsx` | 47 | — | compare-page.tsx, history-page.tsx, site-report-page.tsx | 1 | Cầu nối: mã cổ điển (js/ui/app.js, vẽ trang bằng chuỗi HTML) nhúng trang React viết mới (C105, chuyển dần sang React + TS). app.js vẽ một khung trống rồi gọi window.ReactPages.mount(tên trang, khung, props). Mỗi lần vẽ lại trang, khung… |
| `src/step-text.ts` | 7 | — |  | 2 | "Bước N · <txt>" theo số bước thật của biên bản đang mở (App.stepText, js/ui/app.js): loại thiết bị không có bước Xuất xưởng thì các bước sau lùi một số — trang React không ghi cứng số bước. |
| `src/style-vars.ts` | 32 | — |  | 1 | CSP không cho style="…" trong HTML (style-src không có 'unsafe-inline'). Chuỗi HTML của js/ui ghi biến CSS động (độ rộng cột, mức thụt, phần trăm thanh tiến độ, góc xoay ảnh) ở data-sv="--tên:giá trị;--tên-2:…"; hàm này chép sang… |
| `src/sw-register.ts` | 58 | — |  | 1 | Đăng ký service worker (dist/sw.js, sinh từ src/sw.js) và báo "Có bản mới" khi triển khai bản mới. Không tự tải lại trang: người dùng có thể đang nhập dở — chỉ tải lại khi họ bấm nút (số liệu đã lưu vào LocalStore lúc rời trang). Chạy… |
| `src/sw.js` | 122 | — |  | — |  |
| `src/theme.ts` | 32 | — |  | 2 | Bảng màu giao diện (docs/KE_HOACH_GIAO_DIEN_V2.md): "evn" (xanh điện lực + cam, mặc định) · "su" (Sứ — slate + coban) · "mem" (Nổi mềm — thẻ nổi, ô nhập lõm: css/app/29-noi-mem.css). Lưu theo máy (không phải dữ liệu biên bản). Đặt… |

### Phiếu Google Sheet (`gsheet`)

| Tệp | Dòng | Khai báo | Gọi → | ← Được gọi bởi | Mô tả |
|---|---:|---|---|---|---|
| `tools/gsheet/apps-script/Code.gs` | 773 | — |  | — | Phiếu nhập liệu hiện trường trên Google Sheet (Apps Script gắn với bảng tính). Sheet HOME: chọn Trạm → Thiết bị → Mẫu phiếu → Chu kỳ → tích "Tạo phiếu" → sao mẫu MAU_<mã> thành tab phiếu mới. Sheet DM_THIETBI: danh mục thiết bị (văn… |
| `tools/gsheet/apps-script/FormNhapLieu.html` | 918 | — |  | — |  |
| `tools/gsheet/apps-script/NhapLieu.gs` | 357 | — |  | — | Form nhập phiếu hiện trường trên điện thoại (Web App của Apps Script, trang FormNhapLieu.html; Apps Script không cho tệp HTML trùng tên tệp .gs). Ứng dụng Google Sheets trên điện thoại không chạy menu / sidebar của Apps Script, nên form… |
| `tools/gsheet/apps-script/Spec.gs` | 3 | — |  | — | Tự sinh bởi tools/gsheet/build-spec.cjs từ biểu mẫu của app — không sửa tay. Chạy lại khi biểu mẫu app đổi: node tools/gsheet/build-spec.cjs |

### Edge Function (`edge`)

| Tệp | Dòng | Khai báo | Gọi → | ← Được gọi bởi | Mô tả |
|---|---:|---|---|---|---|
| `supabase/functions/backup/index.ts` | 367 | — |  | — | Edge Function `backup` (X43): sao lưu dữ liệu thô mọi bảng CSDL sang Google Drive của chủ dự án (Gmail thường, OAuth: khóa làm mới). Gọi bởi: lịch pg_cron mỗi ngày 2:00 + kiểm tra 5 phút / lần (đầu `x-backup-secret`), hoặc admin bấm… |

### Cấu hình nhúng (`config`)

| Tệp | Dòng | Khai báo | Gọi → | ← Được gọi bởi | Mô tả |
|---|---:|---|---|---|---|
| `js/config.js` | — | `SUPABASE_CONFIG` |  | 1 | Cấu hình Supabase (URL + anon key), tạo lúc triển khai từ biến Actions / Cloudflare (tools/write-config.mjs) — không commit |
| `js/embedded.js` | — | `EMBEDDED` |  | 1 | Template BBTN và số liệu xuất xưởng nhúng sẵn, tạo bởi tools/build_embedded.py từ thư mục ngoài repo — không commit, có thể không có |

