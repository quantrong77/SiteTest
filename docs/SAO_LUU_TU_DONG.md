# Sao lưu tự động Supabase → Google Drive

Hằng ngày vào giờ admin chọn (mặc định **02:00** giờ Việt Nam), Supabase tự chép toàn bộ dữ liệu thô của Site Test Report (danh mục, biên bản,
số đo, kết quả đánh giá, phân công hiện trường, tiêu chí, tài khoản…) thành các tệp JSON vào một thư mục trên Google Drive
của bạn. Admin cũng có thể bấm **Sao lưu ngay** trong app bất cứ lúc nào và xem tiến trình từng bảng.

- Không cần mở app hay bật máy: việc chạy nằm hoàn toàn trên Supabase (pg_cron gọi Edge Function `backup`).
- Mỗi lần là một thư mục `yyyy-MM-dd_HHmm` (bấm tay có thêm `_tay`) trong thư mục gốc **Sao lưu Site Test Report**.
  Trong đó: `<bảng>.0001.json`, `<bảng>.0002.json`… và `manifest.json` (số dòng từng bảng, giờ chạy).
- Giữ lại: mọi bản trong 30 ngày gần nhất + bản đầu tiên của mỗi tháng trong 12 tháng. Bản cũ hơn chuyển vào Thùng rác Drive.
- Không sao lưu tệp Word/PDF/ảnh đính kèm — chỉ dữ liệu thô (đúng yêu cầu).
- App chỉ được quyền với các tệp do chính nó tạo trên Drive (quyền `drive.file`), không đọc được tệp khác của bạn.

Bạn (admin) tự làm các bước dưới đây và tự nhập mọi khóa. Không gửi khóa cho ai, kể cả Claude.

---

## Bước 1. Google Cloud: tạo khóa cho Drive (khoảng 10 phút)

Dùng chính tài khoản Gmail sẽ chứa bản sao lưu.

1. Mở https://console.cloud.google.com → chọn **Select a project → New project**, đặt tên ví dụ `site-test-sao-luu` → **Create**.
2. **APIs & Services → Library** → tìm **Google Drive API** → **Enable**.
3. **APIs & Services → OAuth consent screen** (hoặc **Google Auth Platform → Branding**):
   - User type: **External** → điền tên app, email hỗ trợ, email liên hệ → lưu.
   - Mục **Branding**: nút Publish app chỉ mở khi có **Application home page** (ví dụ `https://sitetest.ptc3.workers.dev/`)
     và **Application privacy policy link** (ví dụ link tệp hướng dẫn này trên GitHub), kèm tên miền của hai link trong
     **Authorized domains** (`ptc3.workers.dev`, `github.com`) → **Save**. App không cần Google xác minh nên link chỉ cần hợp lệ.
   - Mục **Audience**: bấm **Publish app** để chuyển sang **In production**.
     *Quan trọng:* nếu để **Testing**, khóa lấy ở bước 5 sẽ hết hạn sau 7 ngày và sao lưu ngừng chạy.
     Google có thể báo "app chưa được xác minh" — không sao, vì chỉ mình bạn dùng.
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**:
   - Application type: **Web application**.
   - Authorized redirect URIs: thêm `https://developers.google.com/oauthplayground`.
   - **Create** → ghi lại **Client ID** và **Client secret**.
5. Lấy **refresh token**: mở https://developers.google.com/oauthplayground
   - Bấm biểu tượng bánh răng (góc phải) → tích **Use your own OAuth credentials** → dán Client ID, Client secret.
   - Ô bên trái "Input your own scopes": nhập `https://www.googleapis.com/auth/drive.file` → **Authorize APIs**.
   - Chọn đúng Gmail → nếu thấy "Google hasn't verified this app" bấm **Advanced → Go to … (unsafe)** → **Continue**.
   - **Exchange authorization code for tokens** → ghi lại **Refresh token**.

## Bước 2. Supabase: bật tiện ích và lưu khóa

Trong dashboard dự án Supabase:

1. **Database → Extensions**: bật **pg_cron** và **pg_net**.
2. Tạo một chuỗi bí mật bất kỳ, dài (ví dụ 40 ký tự ngẫu nhiên từ trình tạo mật khẩu) — gọi là **BACKUP_CRON_SECRET**.
   Lịch chạy dùng chuỗi này để Edge Function biết lời gọi đến từ CSDL.
3. **SQL Editor** → chạy (thay giá trị trong ngoặc nhọn, giữ dấu nháy):

   ```sql
   select vault.create_secret('https://<mã-dự-án>.supabase.co', 'backup_project_url');
   select vault.create_secret('<BACKUP_CRON_SECRET>', 'backup_cron_secret');
   ```

   `<mã-dự-án>` là mã dự án **Supabase** (không phải Project ID của Google Cloud): **Project Settings → General → Project ID**,
   hoặc chép nguyên **Project URL** ở **Project Settings → API** (không có dấu `/` cuối).
4. **Edge Functions → Secrets** (Project Settings → Edge Functions): thêm 4 bí mật

   | Tên | Giá trị |
   |---|---|
   | `GOOGLE_CLIENT_ID` | Client ID ở bước 1.4 |
   | `GOOGLE_CLIENT_SECRET` | Client secret ở bước 1.4 |
   | `GOOGLE_REFRESH_TOKEN` | Refresh token ở bước 1.5 |
   | `BACKUP_CRON_SECRET` | đúng chuỗi ở bước 2.2 |

## Bước 3. Triển khai Edge Function `backup`

1. **Edge Functions → Deploy a new function → Via editor**.
2. Tên hàm: `backup` (đúng chữ thường).
3. Xóa mã mẫu, dán toàn bộ nội dung tệp `supabase/functions/backup/index.ts` trong repo → **Deploy**.
4. Mở hàm vừa tạo → **Details** (hoặc Settings) → **tắt "Verify JWT"** (Enforce JWT verification) → lưu.
   Hàm tự kiểm tra quyền: chỉ admin đã đăng nhập hoặc lịch chạy có BACKUP_CRON_SECRET mới gọi được.

(Nếu dùng Supabase CLI: `supabase functions deploy backup --no-verify-jwt`.)

Hàm chỉ trả CORS cho trang của app (`https://sitetest.ptc3.workers.dev`, `https://quantrong77.github.io`, localhost). Mở app ở địa chỉ khác
thì thêm bí mật `APP_ORIGINS` (vd `https://ten-khac.example`, nhiều địa chỉ cách nhau dấu phẩy). Sửa `index.ts` thì dán lại và **Deploy** lại.

## Bước 4. Chạy migration

**SQL Editor** → dán và chạy lần lượt `supabase/migrations/20261223000200_backup_runs.sql`, rồi
`supabase/migrations/20261223000300_backup_schedule.sql` (hàm `backup_set_schedule` để đổi giờ / tắt từ app), rồi
`supabase/migrations/20261224000200_backup_schedule_days.sql` (chọn các ngày trong tháng thay cho hằng ngày).

- Tạo bảng nhật ký `backup_runs` (chỉ admin xem), bảng `backup_settings`, hàm `backup_setup_status`.
- Lên 2 lịch: `sao-luu-hang-ngay` (19:00 UTC = 02:00 giờ VN) và `sao-luu-kiem-tra` (5 phút/lần, chỉ gọi khi có lần sao lưu
  đang dở để chạy tiếp nếu bị gián đoạn).
- Nếu chạy migration trước khi bật pg_cron / pg_net, nó chỉ báo NOTICE và bỏ qua phần lịch. Bật xong thì chạy lại migration
  (chạy lại nhiều lần không sao).

## Bước 5. Kiểm tra trong app

1. Đăng nhập tài khoản admin → menu tài khoản → **Sao lưu dữ liệu**.
2. Mở **Kiểm tra cài đặt** → bấm **Kiểm tra**. Tất cả phải ✓:
   pg_cron, pg_net, khóa trong Vault, 2 lịch chạy, Edge Function đã triển khai, 4 bí mật, kết nối Google Drive.
   Dòng nào ✗ có ghi cách sửa.
3. Bấm **Sao lưu ngay lên Drive** → thanh tiến trình hiện từng bảng và số dòng. Có thể đóng app; việc vẫn chạy trên Supabase.
4. Xong: bấm **Mở thư mục trên Drive** để xem các tệp.

## Dùng hằng ngày

- Trang **Sao lưu dữ liệu**: trạng thái lần gần nhất (xanh = ổn; đỏ = quá hạn — lịch hằng ngày: quá 36 giờ chưa có bản mới; lịch theo ngày trong tháng: quá khoảng cách dài nhất giữa hai ngày chạy + 12 giờ; vàng = lần gần nhất lỗi), lịch sử các lần.
- Nếu lần gần nhất lỗi hoặc quá hạn, admin sẽ thấy thông báo khi đăng nhập (tối đa 1 lần/ngày).
- **Chạy tiếp lần bị lỗi**: chạy tiếp từ bảng/tệp đang dở, không chép lại từ đầu, không trùng dòng.
- **Hủy lần đang chạy**: dừng lần đang chạy, thư mục dở dang chuyển vào Thùng rác.
- **Lịch sao lưu tự động**: chọn **Tần suất** — **Mỗi ngày**, hoặc **Các ngày trong tháng** rồi bấm chọn ngày (1–28, ví dụ 1, 10, 20) —
  và giờ (giờ Việt Nam) → **Lưu lịch**; dòng trên hiện lịch đang đặt và lần tự động tiếp theo. Không có ngày 29–31 vì tháng thiếu ngày đó sẽ bị bỏ qua.
  Lịch thưa hơn chỉ làm Drive có ít bản hơn; quy tắc giữ (30 ngày + bản đầu mỗi tháng trong 12 tháng) không đổi.
  **Tắt sao lưu tự động** dừng lịch tự động (hỏi xác nhận); nút Sao lưu ngay vẫn dùng được, bản cũ trên Drive giữ nguyên.
  Khi đang tắt, trang hiện cảnh báo vàng; chọn lịch → **Bật lại với lịch này**. Mốc nhắc quá hạn lúc đó trở về 36 giờ.
  Cách đặt lịch theo ngày: pg_cron tính giờ UTC (= giờ VN − 7). Giờ VN trước 07:00 thuộc ngày UTC hôm trước, nên ngày d (VN) đặt thành ngày d−1 (UTC);
  riêng ngày 1 đặt thành các ngày 28–31 (UTC) và lệnh của lịch chỉ gửi yêu cầu sao lưu khi ngày theo giờ VN nằm trong danh sách đã chọn.
  Nên đổi lịch trên trang (hàm `backup_set_schedule` tự đổi cả lịch lẫn lệnh); đổi tay bằng `cron.alter_job` thì trang chỉ đọc được dạng `0 H * * *` và `0 H d1,d2 * *`.
- **Tải bản sao về máy (.zip)**: tải dữ liệu thô về máy ngay từ trình duyệt (không cần Drive), cùng định dạng tệp.

## Lỗi thường gặp

| Thông báo | Cách xử lý |
|---|---|
| `invalid_grant … In production` | Màn hình xin quyền còn ở Testing hoặc bạn đã thu hồi quyền. Làm lại bước 1.3 (Publish app) và 1.5, cập nhật `GOOGLE_REFRESH_TOKEN`. |
| Chưa nhập đủ bí mật Google | Thiếu một trong 4 bí mật ở bước 2.4. |
| Chưa triển khai Edge Function backup | Làm bước 3 (tên hàm phải là `backup`). |
| Chưa cài sao lưu tự động … migration | Làm bước 4. |
| Không đổi được lịch: Chưa chạy migration 20261223000300… | Chạy file migration thứ hai ở bước 4. |
| Không đổi được lịch: Chưa chạy migration 20261224000200… | Chạy file migration thứ ba ở bước 4 (cần để chọn các ngày trong tháng). |
| 403 khi bấm Sao lưu | Tài khoản không phải admin, hoặc "Verify JWT" vẫn bật (bước 3.4). |
| Lịch không chạy (không có bản mới đúng giờ đã chọn) | Xem mục Lịch sao lưu tự động có đang tắt không.  Kiểm tra cài đặt: pg_cron / pg_net / Vault. `BACKUP_CRON_SECRET` trong Vault và trong Secrets phải giống hệt. |

## Khôi phục

Mỗi tệp `<bảng>.NNNN.json` là mảng các dòng đúng như trong bảng Supabase; `manifest.json` liệt kê các bảng và số dòng.

**Nguyên tắc:** khôi phục **chỉ thêm dòng còn thiếu**. Dòng đã có trong CSDL (trùng khóa) giữ nguyên — không ghi đè,
không xóa. Chạy lại nhiều lần không sinh dòng trùng. Giữ nguyên id cũ của mọi dòng.

**Cài một lần:** SQL Editor → chạy `supabase/migrations/20261224000100_backup_restore.sql` (hàm `backup_restore_rows`, chỉ admin gọi được).

**Các bước** (tài khoản admin, trang **Sao lưu dữ liệu** → mục **Khôi phục từ bản sao lưu**):

1. Lấy bản sao lưu: trên Drive mở thư mục **Sao lưu Site Test Report**, bấm chuột phải thư mục ngày cần dùng → **Tải xuống**
   (Drive tự nén thành .zip). Hoặc dùng tệp .zip từ nút **Tải bản sao .zip**.
2. Ở ô **Tệp bản sao lưu** chọn tệp .zip (hoặc chọn nhiều tệp .json). Trang hiện ngày của bản sao và số dòng từng bảng.
3. Bấm **Xem trước**: số dòng sẽ thêm / đã có của từng bảng. Bước này không ghi gì.
4. Bấm **Khôi phục** → xác nhận. Trang nạp lần lượt từng bảng (bảng cha trước), có thanh tiến trình. Giữ trang mở tới khi xong.
5. Xong: trang báo số dòng đã thêm và các dòng không nạp được (nếu có, kèm lý do). Tải lại trang (F5) để thấy dữ liệu.
   Nếu bị ngắt giữa chừng (mất mạng), chạy lại bước 4 — chỉ phần còn thiếu được thêm.

**Dựng lại trên dự án Supabase mới** (khi dự án cũ hỏng hẳn):

1. Tạo dự án Supabase mới, chạy lần lượt mọi tệp trong `supabase/migrations/` (theo thứ tự tên).
2. Cập nhật địa chỉ và khóa anon của dự án mới cho app (như lúc cài app ban đầu), đăng ký tài khoản của bạn,
   rồi cấp vai trò admin cho tài khoản đó trong SQL Editor:
   `update public.app_users set role = 'admin' where user_id = (select id from auth.users where email = '<email của bạn>');`
3. Làm theo các bước khôi phục ở trên.
4. Mọi người đăng ký lại tài khoản; admin cấp lại vai trò và giao lại biên bản hiện trường.
5. Muốn tiếp tục sao lưu tự động: làm lại Bước 2–5 ở đầu hướng dẫn này cho dự án mới.

**Giới hạn:**
- Tài khoản đăng nhập không nằm trong bản sao lưu (mật khẩu do Supabase giữ riêng). Khi khôi phục sang dự án mới:
  vai trò và phân công hiện trường của tài khoản chưa có bị bỏ qua (trang báo số dòng); ô "người sửa" của tài khoản chưa có để trống.
- Tệp Word / PDF / ảnh đính kèm không có trong bản sao lưu, nên không khôi phục được.
- Bản sao lưu đọc lần lượt từng bảng trong khoảng nửa phút, không phải ảnh chụp tức thời: nếu có người sửa đúng lúc sao lưu,
  một vài dòng con có thể thiếu dòng cha — trang báo "thiếu dòng cha" cho các dòng đó.
- Trong lúc nạp, trigger của bảng tạm tắt (để giữ dữ liệu đúng như lúc sao lưu) rồi bật lại ngay; ràng buộc khóa vẫn kiểm tra.
