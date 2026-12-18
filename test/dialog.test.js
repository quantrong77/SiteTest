// Hộp thoại: mọi xác nhận / nhập đi qua AppDialog (js/ui/dialog.js), không dùng hộp thoại của trình duyệt.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./harness');

const files = dir => fs.readdirSync(path.join(ROOT, dir), { recursive: true })
  .filter(f => f.endsWith('.js')).map(f => path.join(dir, f).replace(/\\/g, '/'));
const src = f => fs.readFileSync(path.join(ROOT, f), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

test('js/: không gọi alert / confirm / prompt của trình duyệt (dùng AppDialog)', () => {
  const bad = [];
  files('js/ui').concat(files('js/domain'), files('js/data')).forEach(f => {
    src(f).split('\n').forEach((line, i) => {
      const s = line.replace(/AppDialog\.(confirm|prompt)\(/g, '');
      if (/(^|[^.\w])(window\.)?(alert|confirm|prompt)\(/.test(s)) bad.push(`${f}:${i + 1}`);
    });
  });
  assert.deepEqual(bad, []);
});

test('index.html: không có onclick nội dòng (nút × dùng data-dlg-close)', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /\son[a-z]+=/i);
});

test('AppDialog.confirm: nút OK nêu việc sẽ làm (không để mặc định chung chung)', () => {
  const calls = [];
  files('js/ui').forEach(f => {
    const s = src(f);
    for (const m of s.matchAll(/AppDialog\.confirm\(/g)) calls.push([f, s.slice(m.index, m.index + 2000)]);
  });
  assert.ok(calls.length >= 40, `chỉ thấy ${calls.length} chỗ gọi AppDialog.confirm`);
  // lựa chọn { ok: … } phải nằm ngay trong lời gọi: trước lời gọi AppDialog kế tiếp, trong ~600 ký tự
  const noLabel = calls.filter(([, s]) => { const k = s.search(/, \{ ok: /); return k < 0 || k > 600 || s.slice(1, k).includes('AppDialog.'); }).map(([f]) => f);
  assert.deepEqual(noLabel, []);
});
