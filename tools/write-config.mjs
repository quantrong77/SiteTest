// Tạo js/config.js từ biến môi trường khi build trên dịch vụ ngoài GitHub Actions (vd Cloudflare Pages).
// SUPABASE_URL + SUPABASE_ANON_KEY (chỉ key anon/publishable — không bao giờ dùng service_role).
// Thiếu biến: không tạo file, app chạy và cho nhập URL/key ở trang CSDL như bình thường.
import { writeFile } from 'node:fs/promises';

const url = (process.env.SUPABASE_URL || '').trim();
const key = (process.env.SUPABASE_ANON_KEY || '').trim();
if (!url || !key) {
  console.log('write-config: thiếu SUPABASE_URL / SUPABASE_ANON_KEY — bỏ qua js/config.js');
} else {
  if (/service_role/.test(Buffer.from(key.split('.')[1] || '', 'base64').toString())) {
    console.error('write-config: SUPABASE_ANON_KEY là key service_role — dừng build. Dùng key anon/publishable.');
    process.exit(1);
  }
  await writeFile('js/config.js', `window.SUPABASE_CONFIG = { url: ${JSON.stringify(url)}, key: ${JSON.stringify(key)} };\n`);
  console.log('write-config: đã tạo js/config.js');
}
