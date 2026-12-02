'use strict';
// Nút data-act của giao diện từng loại thiết bị (js/ui/types/*) được app.js chuyển cho TypeUI.actions chỉ khi tên hành động
// không trùng tiền tố đã dành cho mô-đun khác (fx → FactoryUI, db → DbUI, su → SetupUI, appx / dfr → AppendixUI,
// imp → ImportReportUI). Trùng tiền tố thì bấm nút không có tác dụng gì (vd nút lưu số liệu XX nhập tay).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'js/ui/app.js'), 'utf8');

test('tiền tố hành động dành riêng trong app.js vẫn như danh sách kiểm tra', () => {
  ['fx', 'db', 'su', 'imp'].forEach(p => assert.ok(app.includes(`act.startsWith('${p}')`), p));
  assert.ok(app.includes('/^(appx|dfr)/.test(act)'));
});

test('hành động của giao diện loại thiết bị không trùng tiền tố dành riêng', () => {
  const dir = path.join(root, 'js/ui/types');
  const files = fs.readdirSync(dir, { recursive: true }).filter(f => String(f).endsWith('.js'));
  const bad = [];
  files.forEach(f => {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of src.matchAll(/data-act="([A-Za-z0-9_]+)"/g)) {
      if (/^(fx|db|su|imp|appx|dfr)/.test(m[1])) bad.push(`${f}: ${m[1]}`);
    }
  });
  assert.deepEqual(bad, []);
});
