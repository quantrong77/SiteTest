# Kiến trúc và tính năng Site Test Report

Tài liệu gốc về kiến trúc, viết cho người phát triển (người và agent) và chủ dự án khi chuẩn bị đưa app vào vận hành chính thức (production).
Nó mô tả hệ thống **như mã hiện có** (nhánh triển khai, tháng 12/2026). Khi mã và tài liệu khác nhau, mã đúng.

| Cần biết | Đọc |
|---|---|
| Kiến trúc, tính năng, sẵn sàng production | tệp này |
| Bản đồ mọi mô-đun, ai gọi ai, bảng CSDL nào do mô-đun nào dùng (sinh tự động) | [kien-truc/GRAPH.md](kien-truc/GRAPH.md), [kien-truc/graph.json](kien-truc/graph.json) |
| Hợp đồng nghiệp vụ chi tiết: ánh xạ ô DOCX, ngưỡng QĐ 1901, cách thêm loại thiết bị / bộ đọc / hạng mục | [KIEN_THUC.md](KIEN_THUC.md) |
| Quy tắc bắt buộc khi sửa mã | [../AGENTS.md](../AGENTS.md) |
| Việc đang làm, ai nhận | [PHAN_CONG.md](PHAN_CONG.md) |
| Hướng dẫn người dùng | [HUONG_DAN_SU_DUNG.md](HUONG_DAN_SU_DUNG.md), [../README.md](../README.md) |
| Kế hoạch production (giao diện, đóng gói, offline, header) | [KE_HOACH_PRODUCTION.md](KE_HOACH_PRODUCTION.md) |
| Sao lưu tự động, khôi phục | [SAO_LUU_TU_DONG.md](SAO_LUU_TU_DONG.md) |
| Phiếu hiện trường Google Sheet | [../tools/gsheet/README.md](../tools/gsheet/README.md) |

## 1. Tóm tắt

- **Việc app làm:** lập biên bản thí nghiệm hiện trường (BBTN) cho thiết bị nhất thứ trạm biến áp, đánh giá Đạt / Không đạt theo **QĐ 1901/QĐ-EVNNPT**, so với số liệu xuất xưởng và các lần trước, xuất BBTN `.docx` theo mẫu của đơn vị, lưu số liệu vào CSDL để theo dõi xu hướng.
- **8 loại thiết bị:** máy biến áp (MBA), biến dòng điện (TI), biến điện áp (TU), kháng điện dầu (KH), máy cắt SF6 (MC), dao cách ly / dao tiếp địa (DCL), chống sét van (CSV), kháng điện khô (KK).
- **Dạng app:** web app tĩnh chạy trên trình duyệt, không có máy chủ ứng dụng riêng. Mọi tính toán, đánh giá, đọc file máy đo, OCR, dựng DOCX chạy **trên máy người dùng**. Máy chủ chỉ là **Supabase** (Postgres + đăng nhập + lưu tệp + một Edge Function sao lưu).
- **Mã:** ≈ 210 tệp. Phần lõi là JavaScript cổ điển (mỗi tệp một IIFE gán `window.X`) chia ba lớp **nghiệp vụ → dữ liệu → giao diện**; vỏ ứng dụng và các trang mới viết **React + TypeScript**, build bằng **Vite**. Chuyển dần sang React, không viết lại một lần.
- **Triển khai:** nhánh `claude/trien-khai-123-124` → Cloudflare Workers (tài sản tĩnh) và GitHub Pages; CI chạy toàn bộ test trước khi triển khai.
- **Dùng được khi mất mạng** (service worker), dữ liệu đang nhập giữ trên máy; ngôn ngữ giao diện tiếng Việt.

## 2. Bối cảnh hệ thống

```mermaid
flowchart LR
  subgraph users["Người dùng"]
    office["Văn phòng<br/>(Nhập liệu / Quản trị)"]
    field["Hiện trường<br/>(điện thoại, 4G chập chờn)"]
    viewer["Người xem"]
  end
  subgraph browser["Trình duyệt — Site Test Report"]
    app["App tĩnh<br/>React shell + mã cổ điển<br/>tính toán, đánh giá, DOCX, OCR"]
    ls[("LocalStore<br/>localStorage")]
    idb[("FileStore<br/>IndexedDB")]
    sw["Service worker<br/>(offline)"]
  end
  subgraph supa["Supabase"]
    auth["Auth<br/>Google / email"]
    pg[("Postgres<br/>RLS theo vai trò")]
    st[("Storage<br/>BBTN gốc, tài liệu, ảnh")]
    fn["Edge Function backup<br/>+ pg_cron"]
  end
  cdn["CDN jsdelivr<br/>dữ liệu ngôn ngữ OCR"]
  gdrive[("Google Drive<br/>bản sao lưu")]
  gsheet["Google Sheet + Apps Script<br/>Phiếu hiện trường"]
  qltn["QLTN của đơn vị<br/>(chỉ qua dấu trang, người dùng tự lưu)"]
  dga["App DGA<br/>(kết quả dầu)"]
  office --> app
  field --> app
  field --> gsheet
  viewer --> app
  app <--> ls
  app <--> idb
  sw -. lưu sẵn tệp app .- app
  app <-->|supabase-js, anon key| auth
  app <-->|PostgREST / RPC| pg
  app <--> st
  app -->|tải khi dùng| cdn
  fn -->|đọc mọi bảng| pg
  fn -->|OAuth drive.file| gdrive
  app -->|tải .xlsx phiếu| gsheet
  app -.->|gói giá trị dán qua dấu trang| qltn
  dga -->|postMessage sitetest-dga/1| app
```

Điểm cần nhớ cho vận hành:
- App **không tự gửi gì tới QLTN**. Gửi số liệu: app chép gói giá trị, người dùng dán bằng dấu trang trên trang QLTN rồi tự lưu / ký. Tải BBTN từ QLTN (X45): dấu trang chạy trong tab QLTN do người dùng mở và `public/bbtn/bbtn.py` chạy trên máy.
- File đo, ảnh nameplate, PDF **không rời máy** khi đọc (OCR, PDF.js chạy trong trình duyệt). Chỉ lên Supabase khi người dùng lưu biên bản hoặc đính kèm.
- Chỉ dùng **anon key** ở trình duyệt; quyền thật nằm ở **RLS** trên Postgres.

## 3. Triển khai và build

```mermaid
flowchart LR
  dev["Nhánh việc<br/>claude/* codex/* gemini/*"] -->|PR| test["CI: Kiểm tra<br/>npm ci · npm test"]
  dev -->|chủ dự án duyệt| deploy["Nhánh triển khai<br/>claude/trien-khai-123-124"]
  deploy --> gh["GitHub Actions pages.yml<br/>test → typecheck → config.js → build"]
  deploy --> cf["Cloudflare Builds<br/>npm run build:cloudflare<br/>npx wrangler deploy"]
  gh --> pages["GitHub Pages"]
  cf --> workers["Cloudflare Workers<br/>(tài sản tĩnh, có _headers)"]
  main["main"] -. chỉ gộp khi chủ dự án báo .- deploy
```

**Các bước `npm run build`:**
1. `vite build`: dựng vỏ React (`src/main.tsx`, Tailwind 4, `@vitejs/plugin-react`). Plugin `tools/legacy-bundle.mjs` nén từng tệp `js/domain|data|ui` (`tools/legacy-min.cjs`), bọc `try/catch` riêng, nối đúng thứ tự trong `src/legacy-scripts.mjs` thành `assets/app-<băm>.js`. Thư viện `js/vendor/*` giữ tệp riêng có mã băm.
2. `tools/copy-static.mjs`: chép `css/`, `docs/` (Hướng dẫn trong app), `icons/`, `public/` (`_headers`, `manifest.webmanifest`) vào `dist/`.
3. `tools/build-sw.mjs`: sinh `dist/sw.js` từ `src/sw.js` với danh sách tệp cần lưu sẵn.

**Cấu hình lúc triển khai:** `js/config.js` (URL Supabase + anon key) do CI tạo từ biến (`pages.yml` với Actions Variables; `tools/write-config.mjs` trên Cloudflare). Không có biến thì app vẫn chạy và cho nhập URL / key ở trang CSDL. `js/embedded.js` (mẫu BBTN, số liệu xuất xưởng nhúng sẵn) chỉ tạo trên máy bằng `tools/build_embedded.py`. Cả hai **không commit**.

**Mã bản build:** `__BUILD_ID__` = mã commit (CI) hoặc thời điểm build. Tệp không có mã băm trong tên được nạp kèm `?v=<mã>` để trình duyệt không chạy script cũ sau khi triển khai.

**Header (chỉ Cloudflare đọc `_headers`; GitHub Pages bỏ qua):** CSP chặn thật (`script-src 'self'`, `style-src 'self'`, không `unsafe-inline`; `tools/csp-meta.mjs` chép cùng chính sách vào `<meta>` của `index.html` khi build để bản Pages cũng có), `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`, cache 1 năm cho `/assets/*`, luôn hỏi lại cho vỏ app. Xem rủi ro R1, R2 ở mục 11.

**Offline:** `src/sw.js` lưu sẵn mọi tệp trong `dist/` (trừ source map, ảnh hướng dẫn) và thư viện CDN có số phiên bản trong URL. Không chặn Supabase hay POST, không cache số liệu CSDL. Bản mới chỉ chạy khi người dùng bấm "Tải lại" (`src/sw-register.ts`).

## 4. Kiến trúc lúc chạy

### 4.1 Khởi động

```mermaid
sequenceDiagram
  participant B as Trình duyệt
  participant M as src/main.tsx
  participant S as AppShell (React)
  participant L as Mã cổ điển (js/)
  participant A as App (js/ui/app.js)
  B->>M: index.html (#app-root) + assets
  M->>S: createRoot().render(AppShell) — khung, thanh bên, menu
  M->>B: gán window.ReactPages, đăng ký service worker
  M->>L: nạp tuần tự theo src/legacy-scripts.mjs<br/>vendor → config/embedded → domain → data → ui
  L->>L: mỗi tệp: IIFE gán window.X (EquipmentTypes.register…)
  L->>A: app.js cuối cùng: dựng state, vẽ trang theo hash
  A->>S: phát sự kiện điều hướng → thanh bên React vẽ lại
  A->>B: có ?tb=id → mở Hồ sơ thiết bị (quét tem QR)
```

Một tệp lỗi lúc nạp không chặn các tệp sau (mỗi tệp bọc `try/catch` riêng). Lỗi chưa bắt (`window.onerror`, `unhandledrejection`) được `States` chuyển thành thông báo, không để trắng trang.

### 4.2 Ba lớp và vỏ React

```mermaid
flowchart TB
  subgraph R["Vỏ React — src/"]
    shell["app-shell.tsx · nav-icons.tsx · sw-register.ts"]
    rpages["pages/: history (bước 2) · compare (bước 5) · site-report (bước 8)"]
  end
  subgraph U["Giao diện — js/ui/"]
    app["app.js — lõi: vẽ biểu mẫu theo schema, điều hướng, lưu / mở, xuất"]
    pages["≈ 50 trang / hộp thoại: CSDL, danh mục, xu hướng, phụ lục, nhập BBTN cũ, sao lưu…"]
    tui["types/‹loại›/ui.js — phần giao diện riêng từng loại, hộp thoại máy đo"]
  end
  subgraph D["Dữ liệu — js/data/"]
    db["db.js — Supabase duy nhất"]
    io["local-store.js (localStorage duy nhất) · file-store.js (IndexedDB) · docx.js · ocr.js · pdf-text.js · *-repo.js"]
    ins["instruments/ — CPC 100, TM1800, Haefely 2293, MRCT, Doble M4000, DIRANA, Excel IR"]
  end
  subgraph N["Nghiệp vụ — js/domain/ (hàm thuần)"]
    core["qd1901 · criteria · test-items · common · equipment-types · records · session-save · trend-* · compare · site-report · field-* · backup…"]
    blocks["blocks/ — khối dùng chung (lõi TI, đọc BBTN cũ)"]
    types["types/‹loại›/ — schema · evaluate · to-rows · report · import-* · qltn · index"]
  end
  R --> U
  U --> D
  U --> N
  D --> N
```

| Lớp | Được làm | Không được làm (test `layers.test.js` chặn) |
|---|---|---|
| Nghiệp vụ `js/domain/` | Hàm thuần: schema, quy đổi, đánh giá, dòng CSDL, đọc BBTN cũ từ cấu trúc đã dựng | DOM, `document`, `localStorage`, `fetch`, gọi `DB`, `App`, `Notify` |
| Dữ liệu `js/data/` | Supabase (chỉ `db.js`), `localStorage` (chỉ `local-store.js`), IndexedDB, đọc / ghi DOCX, OCR, PDF, bộ đọc máy đo | Quyết định Đạt / Không đạt |
| Giao diện `js/ui/` + `src/` | Trang, hộp thoại, sự kiện, hiển thị `res.findings` / `res.sec` | Truy vấn Supabase, đụng `localStorage`, tự dựng dòng đánh giá, đọc `QD.LIMITS` |

Graph sinh tự động xác nhận: **không có cạnh nào từ nghiệp vụ sang dữ liệu hay giao diện** (xem sơ đồ gói trong [GRAPH.md](kien-truc/GRAPH.md)).

**Mã cổ điển ↔ React:** `app.js` vẽ khung `<section data-react-page="tên">` rồi gọi `ReactPages.mount(tên, khung, props)` (`js/ui/react-bridge.js` → `src/react-pages.tsx`). Nút trong trang React dùng `data-nav` / `data-act` như mã cũ, nên điều hướng và thao tác vẫn qua `app.js`. Kiểu của các global cổ điển khai báo ở `types/globals.d.ts`; `npm run typecheck` phải sạch.

### 4.3 Trạng thái biên bản và vòng tính lại

```text
state = { type, v, cfg, sum, att, db }
  type  mã loại thiết bị (hồ sơ cũ không có → MBA)
  v     giá trị theo khóa ô: "meta.serial", "<lưới>.<hàng>.<cột>"
  cfg   mẫu BBTN, hạng mục thực hiện, nấc, cấu tạo, nhãn sửa tay, số chế tạo theo pha
  sum   trạng thái đánh giá người dùng chỉnh ở màn Tổng hợp
  att   đính kèm: phụ lục SFRA / DFR / PDF, sóng OLTC, OCR (tệp lớn ở IndexedDB, giữ tham chiếu)
  db    phiên CSDL gắn biên bản: sessionId, trạng thái nháp / chốt, phiên bản hiện trường

recompute():
  schema = Type.buildSchema(cfg)
  res    = Type.evaluate(state, fileXuấtXưởng, schema, { history, sessionId })   // { findings, calc, notes, sec }
xuất:  Type.report.fill(template, { state, res, schema, … }) → .docx
lưu:   Type.toRows(state, res, schema) → Records.saveField → DB.saveField → RPC save_session
```

Màn hình không coi dữ liệu nhập là đã đánh giá: mọi lần sửa ô đều tính lại `res` từ `state`. Bản lưu trình duyệt dùng khóa `bbtn-mba.*` (**không được đổi**, người dùng sẽ mất biên bản đang nhập). Hồ sơ cũ mở được nhờ `normalizeCfg` của từng loại và `loadState`. Hoàn tác theo hạng mục (`EditHistory`) sống trong phiên làm việc.

### 4.4 Hợp đồng loại thiết bị

Mỗi loại đăng ký một lần trong `js/domain/types/<loại>/index.js`:

```js
EquipmentTypes.register({
  code, label, classCode, variants, units, groupKind, cycleMatrix, nameplate, criteriaKeys,
  features: { factory, model3d, qltn, importReport, appendix, guide },   // bật trang / bước tương ứng
  defaultCfg, normalizeCfg,                                              // cấu hình mới / mở hồ sơ cũ
  buildSchema, evaluate, autoConclusion, toRows,                         // lõi nghiệp vụ
  importReport, importPdfReport, factory, references, guide,             // đọc BBTN cũ, xuất xưởng, tài liệu, hướng dẫn đo
  report: { fill, check, filePrefix, defaultReason, templateLabel, minTables, stdTables },
});
```

Giao diện riêng của loại đăng ký vào `TypeUI.<MÃ>` (`js/ui/types/<loại>/ui.js`): bước "Mẫu & cấu hình" của trình khởi tạo, chú thích hạng mục, hộp thoại máy đo. Phiếu QLTN của loại đăng ký vào `QltnForms`.

| Mã | Thiết bị | Biến thể (căn cứ QĐ 1901) | Tính năng riêng | Bộ đọc máy đo |
|---|---|---|---|---|
| MBA | Máy biến áp | mẫu theo pha 500 kV, mẫu chung 3 pha, mẫu 110–220 kV | xuất xưởng, mô hình 3D, phụ lục (OLTC, SFRA, DFR, dầu, BCT, ngắn mạch), hướng dẫn đo, QLTN | CPC 100, MRCT, Haefely 2293, Doble M4000, DIRANA, Excel IR / ngắn mạch, OCR nameplate |
| TI | Biến dòng điện | TI kín dầu ≥ 110 kV (Điều 10 Bảng 9 mục II) | QLTN, phụ lục PDF | CPC 100, MRCT (.pdbxml, PDF) |
| TU | Biến điện áp | kiểu tụ CVT (Điều 11 Bảng 14 mục II); kiểu cuộn dây (Bảng 14 mục I, Bảng 15) | QLTN | Doble M4000 |
| KH | Kháng điện dầu | 3 pha chung; tổ 3 máy 1 pha rời | QLTN | — |
| MC | Máy cắt | SF6 ≥ 110 kV (Điều 12 Bảng 19 mục II), luôn 2 cuộn cắt | QLTN | TM1800 (.arc) |
| DCL | Dao cách ly, dao tiếp địa | Điều 13 Bảng 22 | — | — |
| CSV | Chống sét van | không khe hở (Điều 15 Bảng 26 mục II) | — | — |
| KK | Kháng điện khô | kháng hạn dòng; kháng trung tính nhiều tầng (Điều 16 Bảng 27) | — | — |

Mọi loại đều đọc được **BBTN cũ** (`.docx` / PDF) để dựng chuỗi lịch sử.

## 5. Luồng công việc của một biên bản

Thanh bên chia ba vùng: **Công việc** (trang chủ, danh mục thiết bị, biên bản đã lưu, hồ sơ thiết bị) · **Biên bản đang mở** (8 bước) · **Tra cứu & công cụ**.

```mermaid
flowchart LR
  s1["1 Xuất xưởng<br/>file FAT / CSDL"] --> s2["2 Lịch sử<br/>các lần trước, nhập BBTN cũ"]
  s2 --> s3["3 Khởi tạo<br/>Trạm → Ngăn → Thiết bị → Pha,<br/>mẫu & cấu hình, sẵn sàng so sánh"]
  s3 --> s4["4 Nhập số liệu<br/>từng hạng mục: tay, máy đo,<br/>OCR, giọng nói, hiện trường"]
  s4 --> s5["5 Đối chiếu<br/>lần này · XX · mốc khởi đầu · lần trước"]
  s5 --> s6["6 Đánh giá tiêu chuẩn<br/>QĐ 1901 + bộ tiêu chí đơn vị"]
  s6 --> s7["7 Xu hướng<br/>so khởi đầu / lần trước, dự báo"]
  s7 --> s8["8 Báo cáo & xuất<br/>báo cáo hiện trường, BBTN .docx,<br/>QLTN, phụ lục"]
  s8 -->|Lưu| db[("CSDL<br/>save_session")]
```

| Bước | Trang (id) | Mô-đun chính |
|---|---|---|
| 1 | `factory` (chỉ loại có `features.factory`) | `factory-ui.js`, `FactoryTree`, `MbaFactory`, `HitachiBushing` |
| 2 | `history` (React), `importReport` | `src/pages/history-page.tsx`, `import-report-ui.js`, `Type.importReport` |
| 3 | `general` (trình khởi tạo 4 bước), `fieldTrip` | `setup-ui.js`, `EquipmentSpecs`, `Readiness`, `field-trip-ui.js` |
| 4 | `field` (nhập từng ô), `model3d`, mỗi hạng mục một trang | `app.js`, `Workflow`, `TypeUI.<MÃ>`, `instruments/*`, `voice-input.js`, `guide-ui.js` |
| 5 | `compare` (React) | `src/pages/compare-page.tsx`, `Compare`, `TrendInline` |
| 6 | `summary` | `Type.evaluate` → `res.sec`, `res.findings`; `FindingKind`; `autoConclusion` |
| 7 | `trend` | `trend-ui.js`, `TrendEval`, `TrendForecast` |
| 8 | `siteReport` (React), `qltn`, `oltcAppx`, `appendix` | `SiteReport`, `Type.report.fill`, `qltn-ui.js`, `appendix-ui.js`, `pdf-appendix-ui.js` |

Mỗi hạng mục ở bước 4 có 4 bước nhỏ (Chuẩn bị · Hướng dẫn đo · Nhập · Kết quả, `js/ui/workflow.js`). Vai trò **Hiện trường** chỉ thấy trang chủ (phiếu được giao), khởi tạo và các hạng mục nhập số.

## 6. Danh mục tính năng

### 6.1 Lập và nhập biên bản
- Tạo biên bản theo **danh mục thiết bị** (Trạm → Ngăn lộ → Thiết bị → Pha), tự điền thông số từ danh mục (`EquipmentSpecs`); thiết bị tạo trước với số chế tạo tạm `TAM-…`.
- Mẫu BBTN theo loại và biến thể; chọn **hạng mục thực hiện**, lý do thí nghiệm, chu kỳ (`cycleMatrix`); sửa nhãn đối tượng đo / đề mục cột.
- Nhập tay theo lưới, kiểm tra ô; **nhập từng ô trên điện thoại** (trang HT, ô lớn, nút Trước / Tiếp, đọc số bằng giọng nói `VoiceInput`).
- **Bộ đọc máy đo**: OMICRON CPC 100 (XML), Megger MRCT (.pdbxml / PDF), Haefely 2293 (.csv + .bin, R một chiều theo nấc, sóng OLTC), Megger TM1800 (.arc), Doble M4000 (.txt), DIRANA (CSV / Excel PTM), Excel điện trở cách điện / ngắn mạch của đơn vị.
- **OCR nameplate** (Tesseract.js trong trình duyệt), **đọc PDF** (PDF.js, PDF scan thì render rồi OCR).
- **Nhập BBTN cũ theo lô** (`.docx`, PDF) để dựng lịch sử; nhận dạng mẫu theo cấu trúc (`ReportBlocks`, `import-common.js`).
- Hoàn tác theo hạng mục (sửa ô, dán, nhập file, xóa hạng mục); Ctrl+Z ngoài ô nhập.
- Mô hình 3D MBA (three.js) nối bộ phận tới hạng mục.

### 6.2 Đánh giá
- Ngưỡng **QĐ 1901** khai báo một chỗ (`QD.LIMITS`, `QD.LIMIT_INFO`), áp dụng qua `Criteria.limits()` có **ngưỡng đơn vị** do Quản trị chỉnh (bảng `criteria_overrides`, ghi rõ khác ngưỡng gốc).
- **Tiêu chuẩn theo hãng** (`maker_criteria`) cho giới hạn phụ thuộc nhà sản xuất.
- Quy đổi nhiệt độ đã chốt: R cách điện về 20 °C (K1), tgδ cuộn dây chia K2 (K2(16 °C) = 2,4), tgδ sứ `tgδ20 = tgδ(t) × K` (bảng K QĐ 1901 hoặc theo hãng, `bushing_k_tables`), R một chiều `R2 = R1·(235+t2)/(235+t1)` và quy về 75 °C ở BBTN.
- So với **xuất xưởng**, các pha khác, mốc khởi đầu (sau lắp đặt / sửa chữa) và lần trước. Chỗ QĐ không nêu ngưỡng thì ghi "Tham khảo" / "Cần xem xét" kèm căn cứ, **không tự tạo ngưỡng**.
- Kết luận gợi ý tự động (`autoConclusion`); người dùng chỉnh ở màn Tổng hợp.

### 6.3 Xu hướng và thống kê
- **Xu hướng tại ô nhập**: lịch sử cùng thiết bị, cùng đại lượng, cùng cơ sở quy đổi (`TrendInline`).
- **Trang Xu hướng**: chọn Trạm / Ngăn / Thiết bị / Pha, khung thời gian (từ mốc khởi đầu, tất cả, 3 / 6 / 10 năm, tự chọn); bảng đánh giá từng chuỗi (`TrendEval`) và **dự báo** 1 / 3 / 6 năm hoặc theo chu kỳ QĐ 1901 của loại thiết bị (OLS có khoảng dự báo 95 %, Theil–Sen + Mann–Kendall, `TrendForecast`).
- **Thống kê bất thường**: thiết bị có hạng mục Không đạt / Cần xem xét theo trạm, loại; xuất Excel (`AbnormalStats`).
- View CSDL `v_trend`, `v_trend_delta` (mốc khởi đầu đặt lại sau sửa chữa, bỏ bản `superseded`).

### 6.4 Báo cáo và xuất
- **BBTN `.docx`** điền vào mẫu trống của đơn vị theo ánh xạ (bảng, hàng, cột) của schema; cảnh báo khi mẫu lệch số bảng.
- **Báo cáo đánh giá tại hiện trường** (bước 8): thiết bị, điều kiện so sánh, theo tiêu chuẩn, xu hướng, kết luận & kiến nghị, khung ký; BBTN nối sau làm phụ lục.
- **Phụ lục**: chụp sóng OLTC, báo cáo SFRA (.docx), DFR sứ và DFR cách điện cuộn dây, dầu MBA (nhận từ app DGA), biến dòng chân sứ, ngắn mạch, PDF đính kèm (vd CT test report).
- **Xuất so sánh `.xlsx`**; **gửi sang QLTN** bằng gói giá trị + dấu trang "Điền từ SiteTest" (MBA, TI, TU, KH, MC).

### 6.5 CSDL, danh mục, thiết bị
- Biên bản đã lưu: danh sách, mở, xóa nháp; **chống trùng** (một biên bản / thiết bị / số BB và / ngày; làm lại thì *thay thế*, không xóa).
- **Danh mục Trạm → Ngăn lộ → Thiết bị → thiết bị phụ thuộc** (sứ, OLTC, BCT…): cây, lọc không dấu, thêm / sửa (Nhập liệu), xóa (Quản trị).
- **Nhóm thiết bị** (tổ 3 máy 1 pha, bộ 3 pha), **thay thế linh kiện** và lịch sử vị trí lắp đặt.
- **Mã QR thiết bị**: in tem 3 × 3 cm, quét mở Hồ sơ thiết bị (`?tb=<id>`).
- **Số liệu xuất xưởng**: cây Trạm → Ngăn → Thiết bị → Số chế tạo; nhập Test report FAT vào CSDL.

### 6.6 Nhập hiện trường (nhiều người, nhiều máy, mạng chập chờn)
Ba kênh, dùng tùy điều kiện:

| Kênh | Cách chạy | Lưu ở | Mô-đun |
|---|---|---|---|
| **Giao hiện trường trên app** | Văn phòng giao biên bản (`fieldTrip`) cho tài khoản vai trò Hiện trường; điện thoại gửi **từng ô** (cả cấu hình thiết bị `cfg:…`, migration `20261230000100`) khi có sóng, hàng chờ khi mất sóng, phát hiện xung đột, gửi ảnh / file máy đo | `field_assignments`, `field_edits`, Storage; RPC `field_push`, `field_pull` | `FieldTrip`, `FieldSync`, `field-sync-ui.js`, `field-trip-ui.js` |
| **Phiếu Google Sheet** | Mỗi phiếu một tab; Web App Apps Script cho điện thoại (lưu từng ô, hàng chờ `localStorage`, xung đột, cột *Đánh giá nhanh*, đọc số bằng micro bàn phím) | Google Sheet của đơn vị | `tools/gsheet/` (`Code.gs`, `NhapLieu.gs`, `FormNhapLieu.html`, `Spec.gs` sinh từ `build-spec.cjs` + `rules.cjs`) |
| **Lấy phiếu vào app** | Tải `.xlsx` của bảng tính, app đọc tab phiếu và điền vào biên bản | biên bản trên app | `FieldSheet`, `field-sheet-xlsx.js`, `field-sheet-ui.js` |

### 6.7 Quản trị
- **Người dùng & phân quyền**: duyệt tài khoản mới (mặc định `none`), đổi / thu hồi quyền; trigger chặn bỏ admin cuối cùng.
- **Bộ tiêu chí**, **hệ số quy đổi sứ**, **tiêu chuẩn theo hãng**, **thư viện tài liệu** (nhiều tệp, mạch nội bộ thiết bị), **cấu hình hướng dẫn đo** (Markdown có hình).
- **Sao lưu tự động** sang Google Drive (Edge Function `backup`, lịch pg_cron, chọn giờ / ngày trong tháng) và **khôi phục** từ tệp `.zip` / `.json` (RPC `backup_restore_rows`).
- **Tải BBTN từ QLTN** (trang ẩn, admin) cùng `public/bbtn/bbtn.py` xếp gói theo Trạm / Ngăn / Thiết bị / Pha.

### 6.8 Trợ giúp và trải nghiệm
Hướng dẫn sử dụng trong app (F1, Markdown `docs/HUONG_DAN_SU_DUNG.md`), mẹo gọn mắt (ⓘ), nút về đầu trang, thanh đầu trang tự ẩn trên điện thoại, hộp thoại theo theme (`AppDialog`), trạng thái đang tải / rỗng / lỗi thống nhất (`States`), hỗ trợ bàn phím và trình đọc màn hình (`A11y`, WCAG 2.1 AA kiểm bằng axe-core), không tràn ngang ở 390 px.

## 7. Dữ liệu

### 7.1 Mô hình CSDL (Supabase Postgres)

```mermaid
erDiagram
  substations ||--o{ bays : "có"
  bays ||--o{ equipment : "lắp"
  equipment_classes ||--o{ equipment : "loại"
  equipment ||--o{ equipment_location : "lịch sử vị trí"
  equipment_groups ||--o{ equipment_group_members : "gồm"
  equipment ||--o{ equipment_group_members : "thuộc"
  equipment ||--o{ test_sessions : "thí nghiệm"
  test_sessions ||--o{ measurements : "số đo"
  test_sessions ||--o{ test_findings : "đánh giá"
  test_sessions ||--o{ documents : "BBTN gốc, đính kèm"
  test_sessions ||--o{ field_assignments : "giao hiện trường"
  test_sessions ||--o{ field_edits : "ô gửi từ hiện trường"
  app_users ||--o{ field_assignments : "người nhận"
```

| Nhóm | Bảng / view |
|---|---|
| Danh mục | `substations`, `bays`, `equipment`, `equipment_classes`, `equipment_location`, `equipment_groups`, `equipment_group_members`; view `v_substations`, `v_bays`, `v_equipment`, `v_equipment_location`, `v_equipment_groups`, `v_equipment_group_members` |
| Thí nghiệm | `test_sessions` (kèm `app_state` = toàn bộ biên bản JSON), `measurements` (một giá trị một dòng), `test_findings`, `documents`; view `v_session_list`, `v_trend`, `v_trend_delta` |
| Hiện trường | `field_assignments`, `field_edits` |
| Cấu hình | `criteria_overrides`, `maker_criteria`, `bushing_k_tables`, `library_docs`, `workflow_guides` |
| Người dùng | `app_users` (vai trò) |
| Vận hành | `backup_runs`, `backup_settings` |

Ai đọc / ghi bảng nào: bảng "Cơ sở dữ liệu" trong [GRAPH.md](kien-truc/GRAPH.md). Mọi truy vấn của app đi qua `js/data/db.js` (`DB`); lớp nghiệp vụ chỉ biết giao tiếp repo qua `Records.setRepo`.

### 7.2 Vai trò và quyền

| Vai trò | Quyền |
|---|---|
| `none` | Mặc định khi đăng ký, chờ Quản trị duyệt; mọi policy đọc yêu cầu khác `none` |
| `viewer` | Xem dữ liệu |
| `field` | Hiện trường: chỉ đọc biên bản được giao và lịch sử của chính thiết bị đó (`field_equipment_ids`, migration `20261225000100`), chỉ ghi biên bản được giao (`field_can_access`), gửi ô / tệp |
| `editor` | Nhập liệu: lập, lưu biên bản; thêm / sửa danh mục |
| `admin` | Quản trị: xóa danh mục, phân quyền, tiêu chí, hệ số, sao lưu / khôi phục |

Quyền thực thi bằng **RLS** và hàm `current_role_name()`, `is_admin()`, `can_edit()`. Đổi vai trò được ghi người / thời điểm (`guard_app_user_role`).

### 7.3 Ghi biên bản không trùng
Lưu biên bản hiện trường **chỉ qua RPC `save_session`** (không `insert` thẳng `test_sessions`). Một biên bản / thiết bị / số BB và một biên bản / thiết bị / ngày; lần thứ hai trong ngày cần lý do (`same_day_new`); làm lại thì `supersede` (bản cũ giữ, `status = 'superseded'`). Mã trả về (`CONFLICT_REPORT_NO`, `FINAL_EXISTS`, `NEED_REASON`, `SUPERSEDED`, `DUPLICATE`, `BAD_INPUT`) được `SessionSave.run` hỏi lại người dùng qua `save-conflict-ui.js`. Test report xuất xưởng (`kind = 'FAT'`) ghi bằng đường riêng.

### 7.4 Lưu trên máy

| Nơi | Nội dung | Mô-đun |
|---|---|---|
| `localStorage` khóa `bbtn-mba.*` | biên bản đang nhập, mẫu / file xuất xưởng tự nạp, bản sao tiêu chí / hệ số / thư viện để dùng offline, hàng chờ hiện trường (`bbtn-mba.fsync`), cấu hình Supabase | chỉ `LocalStore` |
| IndexedDB | tệp đính kèm lớn (SFRA .docx có ảnh, PDF) | `FileStore` |
| Cache service worker | tệp app, thư viện `lib/` và dữ liệu OCR trên CDN có phiên bản | `src/sw.js` |

### 7.5 Migration
28 tệp trong `supabase/migrations/` (tên `YYYYMMDDHHMMSS_mo_ta.sql`), chủ dự án **tự chạy** trên Supabase SQL Editor; không sửa migration đã gộp; mỗi bảng mới phải có RLS. Truy vấn chỉ đọc hỗ trợ dọn dữ liệu: `supabase/queries/`. Kiểm thử SQL chạy trên PGlite (`test/pg-harness.js`).

## 8. Tích hợp bên ngoài

| Hệ thống | Hướng | Cơ chế | Ghi chú |
|---|---|---|---|
| Supabase | hai chiều | `supabase-js` (anon key), PostgREST, RPC, Storage, Auth Google / email (implicit flow) | URL phải là `*.supabase.co` (CSP) |
| Google Drive | ghi | Edge Function `backup`, OAuth khóa làm mới, quyền `drive.file` | Bí mật do chủ dự án nhập ở Supabase Secrets |
| Google Sheet | đọc (tải .xlsx), Apps Script riêng | Web App Apps Script, `google.script.run` | Khung Apps Script chặn micro trang → dùng micro bàn phím |
| QLTN | chép sang / tải về | dấu trang chạy trong trang QLTN do người dùng mở; `bbtn.py` trên máy | Không gửi tới máy chủ QLTN, không bấm lưu / ký thay người dùng |
| App DGA | nhận | `postMessage` giao thức `sitetest-dga/1`, kiểm tra nguồn và làm sạch (`DgaBridge`) | Bảng kết quả dầu + BBTN dầu .docx |
| Thư viện tải khi dùng | cùng app, `public/lib/` | PDF.js 3.11.174, Tesseract.js 7.0.0 (+ lõi LSTM), three.js 0.160.0; phiên bản nằm trong tên thư mục | Không lưu sẵn (~15 MB); service worker lưu sau lần dùng đầu |
| CDN jsdelivr | tải khi dùng | Chỉ dữ liệu ngôn ngữ OCR (`eng`, `vie`) — dữ liệu, không phải mã | Lưu bởi service worker sau lần đầu |

## 9. Chất lượng và kiểm thử

| Lệnh | Kiểm gì |
|---|---|
| `npm test` | 122 tệp test, 757 ca (Node 22 `node:test`): tính toán, đánh giá, bộ đọc, DOCX, SQL trên PGlite, ranh giới lớp, CSP, service worker, Apps Script |
| `npm run test:min` | toàn bộ test trên mã đã nén như bản build |
| `npm run typecheck` | TypeScript (`tsc`, không biên dịch) cho `src/` và JSDoc `// @ts-check` |
| `test/snapshots/evaluate.json`, `to-rows.json` | khóa kết quả đánh giá MBA và dòng CSDL; đổi = đổi kết quả BBTN của người dùng, chỉ cập nhật khi việc được giao yêu cầu |
| `test/layers.test.js` | ranh giới ba lớp, danh sách nạp đủ và đúng thứ tự, một IIFE mỗi tệp, cấm `localStorage` ngoài `LocalStore` |
| `test/dialog.test.js` | cấm `alert` / `confirm` / `prompt` của trình duyệt (dùng `AppDialog`) |
| `test/headers.test.js` | mọi URL ngoài trong mã có trong CSP |
| `python tools/a11y_audit.py` | axe-core WCAG 2.1 A / AA ở 1440 và 390 px, phải 0 vi phạm |
| `npm run visual` / `visual:compare` | ảnh chụp 70+ màn để so trước / sau khi đổi giao diện |
| `npm run test:e2e` | xuất BBTN mẫu 3 pha trên bản build (cần Playwright và mẫu nhúng) |
| `node tools/arch-graph.mjs --check` | graph kiến thức còn khớp mã |

Test dùng **số liệu giả**; repo công khai nên không có số chế tạo, tên trạm, tên người thật.

## 10. Bảo mật
- Repo công khai: không commit `js/config.js`, `js/embedded.js`, `.docx/.xlsx/.xlsm/.pdf`, ảnh nameplate, file đo, biên bản thật, văn bản tiêu chuẩn có bản quyền.
- Chỉ anon / publishable key ở trình duyệt; không bao giờ `service_role`. Bí mật sao lưu (Google OAuth, `BACKUP_CRON_SECRET`) nằm ở Supabase Secrets, chủ dự án tự nhập.
- RLS cho mọi bảng; tài khoản mới chờ duyệt; xóa danh mục chỉ admin; vai trò Hiện trường chỉ đọc biên bản được giao và lịch sử của chính thiết bị đó (trạm, ngăn, thiết bị khác bị ẩn; test `field-read-scope-sql.test.js`).
- Không script nội tuyến, không `onclick=`; CSP liệt kê nguồn ngoài; dữ liệu nhận qua `postMessage` được kiểm tra nguồn và làm sạch.
- Edge Function `backup`: CORS chỉ trả cho trang của app (thêm nguồn bằng bí mật `APP_ORIGINS`), so `x-backup-secret` theo thời gian không đổi.
- Mã chỉ chạy từ chính app (`script-src 'self'`): thư viện tải khi dùng nằm trong `public/lib/`, không nạp script từ CDN; CDN chỉ cấp dữ liệu ngôn ngữ OCR.
- SheetJS ≥ 0.20.2 (lỗ hổng CVE-2023-30533, CVE-2024-22363 khi đọc file xlsx độc); PDF.js mở với `isEvalSupported: false` (CVE-2024-4367). `test/headers.test.js` kiểm cả hai.
- Phiếu hiện trường (Apps Script): chữ có dạng công thức (`=…`, `@…`, `+A1`) được ghi kèm `'` để Sheets giữ là chữ (`cellSafe`, `Code.gs`).
- File người dùng đọc tại chỗ (OCR, PDF, máy đo) không gửi đi.

## 11. Sẵn sàng production

### 11.1 Đã có
Các giai đoạn 0–9 của [KE_HOACH_PRODUCTION.md](KE_HOACH_PRODUCTION.md) đã xong: token giao diện, CSS tách tệp, bỏ style trong JS, hộp thoại trong app, trạng thái tải / rỗng / lỗi, truy cập WCAG AA, đóng gói Vite có mã băm, offline bằng service worker, header Cloudflare. Cùng với đó: chống trùng biên bản, phân quyền có duyệt, sao lưu tự động + khôi phục, CI chạy test trước khi triển khai.

### 11.2 Rủi ro và việc mở

| # | Mức | Vấn đề | Đề xuất |
|---|---|---|---|
| R1 | Đã xử lý | `public/_headers` từng đặt `Permissions-Policy: microphone=()` làm bản Cloudflare chặn nhập số bằng giọng nói (`VoiceInput`); nay là `microphone=(self)` (chỉ chính app dùng micro) | Sau triển khai: thử nút đọc số trên bản Cloudflare (điện thoại và máy tính) |
| R2 | Đã xử lý | CSP từng ở chế độ *Report-Only* và cần `style-src 'unsafe-inline'` | Nay chặn thật; biến CSS động qua `data-sv` (`src/style-vars.ts`). Sau triển khai: mở các trang chính trên Cloudflare, xem console không có lỗi CSP |
| R3 | Trung bình | Không có giám sát lỗi tập trung: `States.errors` chỉ giữ trên máy người dùng | Cân nhắc ghi lỗi vào một bảng Supabase (có RLS, không chứa số liệu) hoặc dịch vụ giám sát được duyệt |
| R4 | Thấp | Hai nơi triển khai: GitHub Pages không gửi được header (CSP qua `<meta>`, chống nhúng bằng `framedByOtherSite` trong `src/main.tsx`; không có `X-Frame-Options`, `nosniff`); `main` chưa gộp | Dùng Cloudflare làm URL chính thức cho người dùng; gộp `main` khi chủ dự án báo |
| R5 | Trung bình | Migration chạy tay; dễ lệch giữa môi trường thử và chính thức | Lập danh sách migration đã chạy cho từng dự án Supabase; trước phát hành so với `supabase/migrations/` |
| R6 | Trung bình | Sao lưu đã chạy nhưng khôi phục cần diễn tập định kỳ | Diễn tập khôi phục vào dự án Supabase thử mỗi quý (theo [SAO_LUU_TU_DONG.md](SAO_LUU_TU_DONG.md)) |
| R7 | Thấp | `js/ui/app.js` 2 239 dòng, là nơi hay xung đột giữa các agent | Tiếp tục tách trang sang React / tệp riêng khi chạm tới, không viết lại một lần |
| R8 | Thấp | Giới hạn gói Supabase (dung lượng Storage, số yêu cầu, Edge Function) chưa đo theo tải thật | Theo dõi bảng điều khiển Supabase tháng đầu vận hành |
| R9 | Thấp | Tài liệu và graph có thể cũ dần | Chạy `node tools/arch-graph.mjs --check` trong bảng kiểm phát hành; cập nhật tệp này khi thêm loại thiết bị / tích hợp |

### 11.3 Bảng kiểm trước mỗi lần phát hành
1. `npm ci && npm test && npm run test:min && npm run typecheck` xanh; snapshot không đổi ngoài ý muốn.
2. `node tools/arch-graph.mjs --check` khớp (hoặc chạy lại và commit graph).
3. Migration mới (nếu có) đã chạy trên Supabase chính thức, tên migration ghi trong PR.
4. Giao diện đổi: `python tools/a11y_audit.py` 0 vi phạm; `npm run visual:compare` không có thay đổi ngoài ý muốn.
5. Mở bản Cloudflare sau triển khai: không lỗi console, không vi phạm CSP, service worker báo "Có bản mới".
6. Thử nhanh một vòng: mở biên bản → nhập → đánh giá → xuất `.docx` → lưu CSDL; tắt mạng mở lại được.
7. Phiếu Google Sheet đổi: dán `Code.gs` / `NhapLieu.gs` / `Spec.gs` / `FormNhapLieu.html` mới vào Apps Script và tạo **phiên bản triển khai mới**.
8. Cập nhật `docs/PHAN_CONG.md`, `README.md` (nếu người dùng thấy thay đổi).

## 12. Mở rộng
- Thêm loại thiết bị, bộ đọc máy đo, hạng mục / ô / trường mẫu: làm theo các mục 9–11 của [KIEN_THUC.md](KIEN_THUC.md), rồi thêm tệp vào `src/legacy-scripts.mjs` (đúng nhóm), `test/harness.js` (`DOMAIN` nếu là nghiệp vụ), và chạy lại `node tools/arch-graph.mjs`.
- Trang mới: viết React trong `src/pages/`, đăng ký ở `src/react-pages.tsx`, nhúng từ `app.js` bằng `data-react-page`.
- Tích hợp mới gọi máy chủ ngoài: thêm nguồn vào CSP trong `public/_headers` (test sẽ báo nếu thiếu), không thêm cache số liệu vào service worker.

## 13. Thuật ngữ

| Từ | Nghĩa |
|---|---|
| BBTN | Biên bản thí nghiệm |
| XX / FAT | Số liệu xuất xưởng / thí nghiệm tại nhà máy (Factory Acceptance Test) |
| QĐ 1901 | Quyết định 1901/QĐ-EVNNPT về thí nghiệm, kiểm định thiết bị điện |
| QLTN | Hệ thống quản lý thí nghiệm của đơn vị |
| Mốc khởi đầu | Giá trị xuất xưởng / sau lắp đặt / sau sửa chữa dùng so xu hướng |
| Hạng mục | Một phép thí nghiệm của BBTN (vd điện trở cách điện, tỷ số biến) |
| Schema | Cấu trúc biểu mẫu của một loại thiết bị, kèm vị trí từng ô trong mẫu `.docx` |
| `res` | Kết quả tính và đánh giá: `findings`, `calc`, `notes`, `sec` |
| Bản `superseded` | Biên bản đã được thay thế khi làm lại số liệu (giữ, không xóa) |
| Phiếu hiện trường | Tab Google Sheet nhập số tại hiện trường, lấy vào app sau |
