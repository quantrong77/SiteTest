// public/_headers (Cloudflare): CSP phải cho phép mọi máy chủ ngoài mà mã nạp script / gọi tới,
// không mở 'unsafe-inline' / 'unsafe-eval' cho script; tệp có mã băm được cache lâu, vỏ app thì không.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const text = fs.readFileSync(path.join(ROOT, 'public/_headers'), 'utf8');

// { '/*': { 'header-name': 'value' }, ... }
function parse(src) {
  const rules = {};
  let cur = null;
  for (const line of src.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { cur = rules[line.trim()] = {}; continue; }
    const i = line.indexOf(':');
    cur[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return rules;
}
const rules = parse(text);
const all = rules['/*'] || {};
const cspText = all['content-security-policy'] || all['content-security-policy-report-only'] || '';
const csp = Object.fromEntries(cspText.split(';').map(s => s.trim().split(/\s+/)).filter(a => a[0]).map(([k, ...v]) => [k, v]));

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'vendor') walk(p, out); } else if (/\.(js|tsx?)$/.test(e.name)) out.push(p);
  }
  return out;
}

test('_headers: có CSP và các header bảo mật cơ bản cho mọi đường dẫn', () => {
  assert.ok(cspText, 'thiếu Content-Security-Policy(-Report-Only) ở /*');
  assert.equal(all['x-content-type-options'], 'nosniff');
  assert.ok(all['referrer-policy'], 'thiếu Referrer-Policy');
  for (const d of ['default-src', 'script-src', 'connect-src', 'object-src', 'base-uri', 'frame-ancestors']) assert.ok(csp[d], `CSP thiếu ${d}`);
  assert.deepEqual(csp['object-src'], ["'none'"]);
});

test('_headers: script không có unsafe-inline / unsafe-eval', () => {
  for (const d of ['script-src', 'default-src']) {
    assert.ok(!csp[d].includes("'unsafe-inline'"), `${d} có 'unsafe-inline'`);
    assert.ok(!csp[d].includes("'unsafe-eval'"), `${d} có 'unsafe-eval'`);
  }
});

test('_headers: mọi máy chủ ngoài mà mã nạp script / gọi tới đều được CSP cho phép', () => {
  // URL hằng trong mã (trừ liên kết mở tab mới và chú thích): nạp script, import(), worker, fetch
  const hosts = new Set();
  for (const f of [...walk(path.join(ROOT, 'js')), ...walk(path.join(ROOT, 'src'))]) {
    const src = fs.readFileSync(f, 'utf8').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
    for (const m of src.matchAll(/['"`](https:\/\/([\w.-]+)\/[^'"`]*)['"`]/g)) {
      if (/github\.(io|com)$/.test(m[2])) continue; // liên kết mở tab mới (SFRA, DGA, hướng dẫn), không nạp vào trang
      hosts.add(m[2]);
    }
  }
  // mã chỉ chạy từ 'self': thư viện tải khi dùng nằm trong public/lib, không nạp script từ máy chủ ngoài
  assert.deepEqual(csp['script-src'].filter(s => /^https?:/.test(s)), [], 'script-src không được có máy chủ ngoài');
  assert.deepEqual(csp['worker-src'].filter(s => /^https?:/.test(s)), [], 'worker-src không được có máy chủ ngoài');
  for (const h of hosts) assert.ok(csp['connect-src'].includes(`https://${h}`), `connect-src thiếu https://${h}`);
  // dữ liệu ngôn ngữ OCR (Tesseract tự tải từ cdn.jsdelivr.net, không có URL trong mã của app)
  assert.ok(csp['connect-src'].includes('https://cdn.jsdelivr.net'), 'connect-src thiếu CDN dữ liệu ngôn ngữ OCR');
  // Supabase: REST / Storage (https) và realtime (wss); ảnh từ Storage
  for (const d of ['connect-src', 'img-src']) assert.ok(csp[d].includes('https://*.supabase.co'), `${d} thiếu Supabase`);
  assert.ok(csp['connect-src'].includes('wss://*.supabase.co'));
  // khung xem PDF gốc và worker PDF.js / Tesseract dùng blob:
  assert.ok(csp['frame-src'].includes('blob:') && csp['worker-src'].includes('blob:'));
});

test('_headers: cache dài cho tệp có mã băm, luôn hỏi lại cho vỏ app', () => {
  assert.match(rules['/assets/*']['cache-control'], /max-age=31536000.*immutable/);
  assert.match(rules['/lib/*']['cache-control'], /max-age=31536000.*immutable/);
  for (const p of ['/', '/index.html', '/js/*', '/sw.js']) assert.equal(rules[p]?.['cache-control'], 'no-cache', p);
});

test('index.html: tiêu đề và theme-color khớp manifest, manifest không qua Vite (giữ đường dẫn icon)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf8'));
  assert.match(html, /<title>Site Test Report<\/title>/);
  const theme = html.match(/name="theme-color" content="([^"]+)"/)[1];
  assert.equal(theme, manifest.theme_color);
  assert.ok(!fs.existsSync(path.join(ROOT, 'manifest.webmanifest')), 'manifest phải nằm trong public/');
  for (const i of manifest.icons) assert.ok(fs.existsSync(path.join(ROOT, i.src)), `thiếu icon ${i.src}`);
});

test('thư viện tải khi dùng: mã nạp từ lib/ (cùng app), tệp có trong public/lib, không nạp script từ CDN', () => {
  const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const files = ['js/data/ocr.js', 'js/data/pdf-text.js', 'js/ui/types/mba/model3d-ui.js'];
  for (const f of files) assert.ok(!/https:\/\/cdn\.jsdelivr\.net/.test(read(f)), `${f} còn nạp từ CDN`);
  const need = ['pdfjs-dist@3.11.174/pdf.min.js', 'pdfjs-dist@3.11.174/pdf.worker.min.js', 'tesseract.js@7.0.0/tesseract.min.js',
    'tesseract.js@7.0.0/worker.min.js', 'three@0.160.0/three.module.js',
    // OEM 1 (chỉ LSTM): Tesseract chọn một trong ba lõi theo trình duyệt
    'tesseract.js-core@7.0.0/tesseract-core-lstm.wasm.js', 'tesseract.js-core@7.0.0/tesseract-core-simd-lstm.wasm.js',
    'tesseract.js-core@7.0.0/tesseract-core-relaxedsimd-lstm.wasm.js'];
  for (const f of need) assert.ok(fs.existsSync(path.join(ROOT, 'public/lib', f)), `thiếu public/lib/${f}`);
  const all = files.map(read).join('\n');
  for (const d of ['pdfjs-dist@3.11.174/', 'tesseract.js@7.0.0/tesseract.min.js', 'tesseract.js@7.0.0/worker.min.js', 'tesseract.js-core@7.0.0', 'lib/three@0.160.0/three.module.js'])
    assert.ok(all.includes(d), `mã không trỏ tới ${d}`);
  assert.match(read('js/data/ocr.js'), /createWorker\('eng', 1,/, 'OCR ảnh dùng OEM 1 (lõi LSTM)');
  assert.match(read('js/data/pdf-text.js'), /createWorker\(\['vie', 'eng'\], 1,/, 'OCR PDF dùng OEM 1 (lõi LSTM)');
});

test('SheetJS trong js/vendor đủ mới (CVE-2023-30533, CVE-2024-22363 sửa ở 0.19.3 / 0.20.2)', () => {
  const v = fs.readFileSync(path.join(ROOT, 'js/vendor/xlsx.full.min.js'), 'utf8').match(/version="(\d+)\.(\d+)\.(\d+)"/);
  assert.ok(v, 'không đọc được phiên bản SheetJS');
  const [a, b, c] = v.slice(1).map(Number);
  assert.ok(a > 0 || b > 20 || (b === 20 && c >= 2), `SheetJS ${v.slice(1).join('.')} còn lỗ hổng đã biết`);
});

test('CSP chặn thật (không Report-Only); style không có unsafe-inline; js/ui không còn style="…" trong chuỗi HTML', () => {
  assert.ok(all['content-security-policy'], 'CSP phải là Content-Security-Policy (chặn thật)');
  assert.ok(!all['content-security-policy-report-only'], 'bỏ bản Report-Only');
  assert.ok(!csp['style-src'].includes("'unsafe-inline'"), "style-src có 'unsafe-inline'");
  // dấu trang QLTN (qltn-*.js) chạy trên trang QLTN, không theo CSP của app
  const files = [...walk(path.join(ROOT, 'js')), ...walk(path.join(ROOT, 'src'))].filter(f => !/qltn-/.test(path.basename(f)));
  for (const f of files) {
    // bỏ chú thích trước khi quét
    const src = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
    assert.ok(!/\sstyle=\\?["'`]/.test(src), `${path.relative(ROOT, f)}: dùng data-sv="--biến:…" thay cho style="…"`);
    // printDoc (tem QR) giữ thẻ <style> cho bản xem / test; khung in thật gắn CSS bằng CSSStyleSheet
    if (!/equipment-profile-ui/.test(f)) assert.ok(!/<style[\s>]/.test(src), `${path.relative(ROOT, f)}: không chèn thẻ <style>`);
  }
});

test('meta CSP cho GitHub Pages: chép từ _headers, bỏ chỉ thị meta không nhận', async () => {
  const m = await import(require('node:url').pathToFileURL(path.join(ROOT, 'tools/csp-meta.mjs')).href);
  const full = m.cspFromHeaders(text);
  assert.equal(full, cspText);
  const meta = m.cspForMeta(full);
  assert.ok(!/frame-ancestors/.test(meta));
  assert.match(meta, /script-src 'self' 'wasm-unsafe-eval'/);
  assert.match(meta, /object-src 'none'/);
  const vite = fs.readFileSync(path.join(ROOT, 'vite.config.mjs'), 'utf8');
  assert.match(vite, /cspMeta\(rootDir\)/, 'vite.config dùng plugin csp-meta');
  const main = fs.readFileSync(path.join(ROOT, 'src/main.tsx'), 'utf8');
  assert.match(main, /framedByOtherSite\(\)/, 'chống nhúng trên GitHub Pages');
  assert.match(main, /watchStyleVars\(\)/, 'chép biến CSS data-sv');
});
