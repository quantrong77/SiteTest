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
  assert.ok(hosts.has('cdn.jsdelivr.net'), 'không tìm thấy URL CDN — kiểm lại biểu thức quét');
  for (const h of hosts) {
    assert.ok(csp['script-src'].includes(`https://${h}`), `script-src thiếu https://${h}`);
    assert.ok(csp['connect-src'].includes(`https://${h}`), `connect-src thiếu https://${h}`);
  }
  // Supabase: REST / Storage (https) và realtime (wss); ảnh từ Storage
  for (const d of ['connect-src', 'img-src']) assert.ok(csp[d].includes('https://*.supabase.co'), `${d} thiếu Supabase`);
  assert.ok(csp['connect-src'].includes('wss://*.supabase.co'));
  // khung xem PDF gốc và worker PDF.js / Tesseract dùng blob:
  assert.ok(csp['frame-src'].includes('blob:') && csp['worker-src'].includes('blob:'));
});

test('_headers: cache dài cho tệp có mã băm, luôn hỏi lại cho vỏ app', () => {
  assert.match(rules['/assets/*']['cache-control'], /max-age=31536000.*immutable/);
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
