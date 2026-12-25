# Hướng dẫn cho agent lập trình (Codex, Gemini, Claude Code)

Repo này do **ba agent cùng làm**: Codex, Gemini (Gemini CLI) và Claude Code. Người dùng (chủ dự án) giao việc, duyệt và quyết định gộp.
Đọc hết file này trước khi sửa mã. Bảng phân công và trạng thái từng việc: [docs/PHAN_CONG.md](docs/PHAN_CONG.md).
Kiến trúc và tính năng: [docs/KIEN_TRUC.md](docs/KIEN_TRUC.md); ai gọi ai, bảng CSDL nào do mô-đun nào dùng: [docs/kien-truc/GRAPH.md](docs/kien-truc/GRAPH.md).

## Dự án

**Site Test Report**: web app tĩnh (GitHub Pages) lập biên bản thí nghiệm hiện trường (BBTN) thiết bị nhất thứ.
- Đánh giá theo **QĐ 1901/QĐ-EVNNPT**, so với số liệu xuất xưởng.
- Xuất BBTN `.docx` theo template của đơn vị; lưu CSDL Supabase.
- Loại thiết bị đã có: máy biến áp (MBA). TI, TU, máy cắt… làm theo lộ trình.

- **Đang chuyển dần sang TypeScript + React** (chủ dự án chốt 07/12/2026, không viết lại một lần):
  - Vỏ ứng dụng và **giao diện mới** viết React + TypeScript (`.tsx`) trong `src/`, build bằng Vite. Trang cũ viết lại dần khi chạm tới.
  - Mã cổ điển trong `js/` (mỗi file là một IIFE gán vào `window`, không `import`) vẫn chạy như cũ, nạp theo mảng trong `src/legacy-scripts.mjs`; khi build được gộp và nén thành `assets/app-<băm>.js` (`tools/legacy-bundle.mjs`).
    Khi sửa một file `js/`, thêm dòng đầu `// @ts-check` và chú thích kiểu JSDoc nếu được; kiểu của mô-đun gắn `window` khai báo ở `types/globals.d.ts`.
  - Trang React nhúng vào trang cổ điển: `app.js` vẽ khung `data-react-page="<tên>"` rồi gọi `ReactPages.mount(tên, khung, props)`; đăng ký trang trong `src/react-pages.tsx`, viết trang trong `src/pages/`. Nút trong trang React dùng `data-nav` / `data-act` như mã cũ.
  - `npm run typecheck` (tsc, không biên dịch) phải sạch; CI chạy sau `npm test`.
- Thư viện vendor trong `js/vendor/` (JSZip, SheetJS, supabase-js); thư viện tải khi dùng (PDF.js, Tesseract, three.js) trong `public/lib/<gói>@<phiên bản>/`, không nạp script từ CDN (CSP `script-src 'self'`).
- Giao diện, chú thích mã, câu chữ trong app: **tiếng Việt**.

## Ba lớp — không được gọi tắt

| Lớp | Thư mục | Chứa | Không được |
|---|---|---|---|
| Nghiệp vụ | `js/domain/` | Hàm thuần: QĐ 1901, bộ tiêu chí, hạng mục dùng chung, mô-đun thiết bị `types/<loại>/` | DOM, `document.`, `localStorage`, `fetch`, gọi `DB.` trực tiếp, `App.`, `Notify` |
| Dữ liệu | `js/data/` | Supabase (`db.js`), lưu trên trình duyệt (`local-store.js` — nơi duy nhất đụng `localStorage`), đọc/ghi .docx, bộ đọc máy đo `instruments/`, OCR, kho file | Quyết định Đạt/Không đạt |
| Giao diện | `js/ui/` + vỏ React `src/` | Trang, hộp thoại, `types/<loại>/` cho phần riêng của loại thiết bị | Truy vấn Supabase trực tiếp (đi qua `js/data/db.js`); đọc / ghi `localStorage` trực tiếp (dùng `LocalStore`); tự dựng dòng đánh giá (`findings.push`), gán / gộp trạng thái Đạt – Không đạt, đọc `QD.LIMITS` |

- `test/layers.test.js` kiểm tra tự động các ranh giới trên. Nó cũng kiểm tra `src/legacy-scripts.mjs` nạp đủ mọi file `js/domain|data|ui`, theo thứ tự domain → data → ui.
- `index.html` chỉ có `#app-root`; danh sách script cổ điển nằm trong mảng của `src/legacy-scripts.mjs` (`src/main.tsx` nạp tuần tự sau khi vỏ React dựng xong). Thêm file mới thì thêm vào mảng đó đúng nhóm. Mỗi file chỉ là một IIFE, không khai báo gì ở cấp ngoài cùng (bản build nối các file lại; test chặn). File thuộc lớp nghiệp vụ cũng phải thêm vào `DOMAIN` trong `test/harness.js`.
- Mọi dòng đánh giá (kể cả hạng mục có giao diện riêng như Thí nghiệm ngắn mạch) do lớp nghiệp vụ dựng trong `Evaluate.evaluate`; giao diện chỉ hiển thị `res.findings` / `res.sec`.
- Loại thiết bị đăng ký bằng `EquipmentTypes.register({...})`; xem `js/domain/types/mba/index.js`.
- Ngưỡng đánh giá lấy từ `Criteria.limits()`, **không** dùng thẳng `QD.LIMITS` (chỉ `qd1901.js` khai báo, `criteria.js` ghép; test kiểm tra). Ngưỡng mới khai báo ở `QD.LIMITS` + `QD.LIMIT_INFO` để hiện trên trang Bộ tiêu chí. Phép so sánh dùng chung nằm trong `TestItems` (`js/domain/test-items.js`).

## Chạy và kiểm tra

```
npm test                      # node --test test/*.test.js — Node 22, không cần cài gói
npm run test:min              # như trên nhưng trên mã đã nén giống bản build (cần npm ci)
npm ci && npm run typecheck   # kiểm tra kiểu TypeScript
npm run graph                 # dựng lại graph kiến thức docs/kien-truc/ (thêm / bớt tệp, global, bảng CSDL)
start.bat                     # http://localhost:8000 (python -m http.server)
```

- **Mọi PR phải giữ `npm test` xanh.** GitHub Actions chạy test cho mỗi PR và trước bước triển khai Pages.
- **Test ảnh chụp:** `test/snapshots/evaluate.json` và `to-rows.json` khóa kết quả đánh giá MBA và các dòng CSDL.
  - Đổi một trong hai file này nghĩa là đổi kết quả BBTN của người dùng.
  - Chỉ cập nhật khi việc được giao yêu cầu đổi kết quả: chạy `UPDATE_SNAPSHOTS=1 node --test test/*.test.js` (PowerShell: `$env:UPDATE_SNAPSHOTS=1; node --test test/`).
  - Ghi rõ trong PR dòng nào đổi và vì sao.
- Tính năng có giao diện: chạy thử trên localhost (Playwright có sẵn trên máy chủ dự án qua Python). Báo trong PR những gì đã thử và chưa thử được.
- Test dùng **số liệu giả**, không dùng số liệu thật (xem mục dưới).

## Dữ liệu và bảo mật — bắt buộc

Repo là **công khai**.
- **Không commit:** `js/embedded.js`, `js/config.js`, file `.docx .xlsx .xlsm .pdf`, ảnh nameplate, file đo thật (`.csv .bin .frax…`), biên bản thật, số chế tạo / tên trạm thật trong test.
- **Không commit** văn bản tiêu chuẩn có bản quyền (IEC, IEEE, GB/T, DL/T…).
- **Supabase:** chỉ dùng anon key trong app, không bao giờ dùng `service_role`.
- Thay đổi CSDL: thêm file migration mới trong `supabase/migrations/` (tên `YYYYMMDDHHMMSS_mo_ta.sql`), có RLS. Không sửa migration đã gộp. Chủ dự án tự chạy migration trên Supabase, nên PR phải nhắc tên migration cần chạy.
- Lưu biên bản hiện trường chỉ qua RPC `save_session` (`DB.saveField`), không ghi thẳng `test_sessions`; không tạo bản trùng (cùng thiết bị + số BB / ngày). Làm lại thì thay thế (`superseded`), không xóa. Test report xuất xưởng (`kind = 'FAT'`) giữ `writeSession`.

## Quy tắc nghiệp vụ không được tự đổi

- **Kết quả đánh giá MBA:** không đổi nếu việc được giao không yêu cầu (test ảnh chụp sẽ đỏ).
- **Quy đổi theo QĐ 1901** (đã xác nhận với chủ dự án):
  - tgδ sứ: tgδ20 = tgδ(t) × K.
  - tgδ cuộn dây: chia K2, K2(16 °C) = 2,4 đúng nguyên văn.
  - R một chiều: R2 = R1·(235+t2)/(235+t1).
- **Không tự tạo ngưỡng.** Chỗ QĐ 1901 không nêu ngưỡng thì ghi "Tham khảo" / "Cần xem xét" kèm căn cứ.
- **Không đổi khóa lưu trình duyệt** `bbtn-mba.*`, nếu đổi người dùng mất biên bản đang nhập.
- **Biên bản cũ phải mở được:** file .json, bản lưu trình duyệt và bản lưu CSDL. Thêm trường mới thì có giá trị mặc định khi đọc biên bản cũ (`normalizeCfg`, `loadState`).

## Phối hợp giữa các agent

- **Mỗi việc một nhánh, một PR.** Nhánh `codex/<viec>`, `gemini/<viec>` hoặc `claude/<viec>`, tách từ `main` mới nhất. Không push thẳng `main`.
- Trước khi bắt đầu, **ghi tên mình và nhánh vào dòng việc** trong `docs/PHAN_CONG.md`. Việc đang có người nhận thì không làm.
- **Vùng file:** mỗi việc trong bảng phân công ghi rõ các file được sửa.
  - Cần sửa file ngoài vùng: sửa nhỏ, chỉ thêm, không tái cấu trúc, và ghi trong PR.
  - Các file dùng chung (`js/ui/app.js`, `index.html`, `css/app/*.css`, `README.md`, `test/harness.js`) hay xung đột: chỉ thêm đoạn mới, không sắp xếp lại; rebase lên `main` trước khi mở PR.
    Ngoại lệ: nhánh `claude/giao-dien-v2` (X53) được chủ dự án cho sửa và sắp xếp lại các file này; trong lúc nhánh còn mở không nhận việc giao diện khác.
- **Review chéo:** PR của Codex và của Gemini do Claude Code review; PR của Claude Code do Codex review; chủ dự án duyệt và gộp. Review tập trung vào lỗi đúng/sai, ranh giới lớp, dữ liệu nhạy cảm, test ảnh chụp.
- **Xong việc:**
  - Cập nhật trạng thái trong `docs/PHAN_CONG.md`.
  - Cập nhật `README.md` nếu đổi chức năng người dùng thấy.
  - Mô tả PR bằng tiếng Việt: làm gì; đã thử gì; còn gì chưa thử; migration cần chạy.
- Commit message tiếng Việt, dòng đầu ngắn gọn.

## Phong cách mã

- Giữ đúng cách viết của file xung quanh: IIFE, `'use strict'`, hàm ngắn, chú thích tiếng Việt vừa đủ ở đầu file và chỗ khó hiểu.
- Không thêm framework, bundler, TypeScript hay gói npm khi chủ dự án chưa đồng ý.
- **Giao diện:**
  - Dùng các lớp CSS sẵn có (`.btn`, `.field`, `.callout`, `.badge st-*`, `.ftable`, `.grid`).
  - Màu lấy từ biến trên `:root`.
  - Không viết `style="…"` trong HTML do JS dựng (CSP `style-src 'self'` chặn); giá trị động truyền qua biến CSS ở `data-sv="--pct:…"`
  - Icon trong chuỗi HTML của js/ui: `Icons.svg('chevron-right')` (js/ui/icons.js, nét lucide như vỏ React), không dùng ký tự giả icon (› × ✓ ✎ ▾ ⚠); nút chỉ có icon phải có `aria-label`
  - Giải thích (công thức, cách quy đổi, định dạng file) đặt trong tip: `Tip.icon(html, nhãn)` cạnh tiêu đề / dòng, `Tip.hint(tóm tắt, phần còn lại)` (js/ui/tip.js); trên màn hình chỉ giữ việc cần làm và tiêu chuẩn chính. Cảnh báo không đưa vào tip
    (`src/style-vars.ts` chép sang `element.style`). Không chèn thẻ `<style>`; khung in dùng `CSSStyleSheet`.
  - Hỏi xác nhận / nhập bằng `await AppDialog.confirm(msg, { ok: 'Xóa thiết bị', danger: true })` / `AppDialog.prompt(…)`,
    không dùng `alert` / `confirm` / `prompt` của trình duyệt (test chặn). Nhãn nút OK nêu đúng việc sẽ làm.
  - Đang tải / rỗng / lỗi dùng `States.loading(…)` / `States.empty(text, { label, nav })` / `States.error(việc, err, { retry })`
    (`js/ui/states.js`). Lỗi tải dữ liệu không gán danh sách rỗng rồi chỉ báo toast (trang sẽ ghi “Chưa có…” sai sự thật; test chặn).
  - Không viết script nội tuyến hay `onclick=`; nạp thư viện / gọi máy chủ ngoài mới thì thêm nguồn đó vào CSP
    trong `public/_headers` (test `headers.test.js` quét URL trong mã và báo thiếu).
  - Không tràn ngang ở bề rộng 390 px.
  - Có nhãn cho ô nhập và `aria-label` cho nút chỉ có ký hiệu. Ô nhập / ô chọn trong bảng (không có `<label>`) cần `aria-label`
    nêu cột và dòng. Nút có chữ hiện mà cần thêm ngữ cảnh thì thêm `<span class="sr-only">…</span>`, không dùng `aria-label`
    khác chữ hiện (axe báo `label-content-name-mismatch`).
  - Mục mờ / không áp dụng dùng màu `--faint`, không dùng `opacity` (làm chữ thiếu tương phản). Màu trạng thái và màu pha
    không là tín hiệu duy nhất: kèm chữ hoặc hình (biểu đồ xu hướng: pha A tròn, B vuông, C tam giác).
  - Báo cho trình đọc màn hình qua `A11y.announce(msg)` (`js/ui/a11y.js`); vùng cuộn được tự thêm `tabindex` và nhãn.
  - Dùng khi mất mạng: `src/sw.js` (service worker) — `tools/build-sw.mjs` sinh `dist/sw.js` lúc `npm run build`, lưu sẵn mọi tệp
    trong `dist/` (trừ source map, ảnh Hướng dẫn). Tệp app cần lúc chạy phải nằm trong `dist/` (không tải từ máy chủ khác ngoài CSP);
    service worker không chặn Supabase / POST — đừng thêm cache cho số liệu CSDL. Bản mới chỉ chạy khi người dùng bấm "Tải lại".
  - Đổi giao diện thì chạy `python tools/a11y_audit.py` (axe-core, WCAG 2.1 A / AA, 1440 và 390 px) — phải ra 0 vi phạm.
- Câu chữ: tiếng Việt rõ ràng, viết theo cách người thí nghiệm hiểu. Thông báo lỗi nói cái gì sai và cách sửa.
