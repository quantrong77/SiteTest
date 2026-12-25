'use strict';
// Thu gọn giải thích dài (js/ui/tips-ui.js): chọn câu tóm tắt
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = { setTimeout: () => 0, clearTimeout() {}, document: { readyState: 'complete', addEventListener() {}, getElementById: () => ({}), }, MutationObserver: class { observe() {} } };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'ui', 'tips-ui.js'), 'utf8'), ctx);
const { cutAt } = ctx.TipsUI;

test('tóm tắt = hết câu đầu (dấu chấm / chấm phẩy trước chữ hoa hoặc số)', () => {
  const t = 'Chọn một/nhiều BBTN hoặc cả thư mục (.docx, .pdf). Số liệu đọc được sẽ vào hạng mục tương ứng và tự lưu ở trạng thái nháp.';
  const c = cutAt(t);
  assert.equal(t.slice(0, c.at), 'Chọn một/nhiều BBTN hoặc cả thư mục (.docx, .pdf).');
  assert.equal(c.ellipsis, false);
});

test('không cắt ở dấu hai chấm, không cắt giữa số thập phân / chữ thường', () => {
  const t = 'Quy đổi về 20 °C theo Bảng 4 QĐ 1901: R20 = R(t) × K1 (đo dưới 20 °C thì chia K1). Bảng K do Admin cấu hình ở trang riêng.';
  assert.equal(t.slice(0, cutAt(t).at), 'Quy đổi về 20 °C theo Bảng 4 QĐ 1901: R20 = R(t) × K1 (đo dưới 20 °C thì chia K1).');
});

test('câu đầu quá dài → ngắt ở dấu cách, thêm dấu …', () => {
  const t = 'a '.repeat(200) + '. Hết.';
  const c = cutAt(t);
  assert.equal(c.ellipsis, true);
  assert.ok(c.at <= 170 && c.at >= 30);
  assert.equal(t[c.at], ' ');
});

// Tip có chủ đích (js/ui/tip.js): nút ⓘ trỏ đúng bong bóng, bộ tự thu gọn bỏ qua
test('Tip.icon / Tip.hint: nút có aria-controls khớp id bong bóng, có data-notip; không có nội dung thì không vẽ', () => {
  const c = { window: null }; c.window = c; vm.createContext(c);
  ['icons.js', 'tip.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'ui', f), 'utf8'), c));
  const h = c.Tip.icon('Giải thích <b>dài</b>', 'Cách tính');
  const id = /aria-controls="([^"]+)"/.exec(h)[1];
  assert.match(h, new RegExp(`<span class="tip-more" id="${id}" role="note" hidden>Giải thích <b>dài</b></span>`));
  assert.match(h, /aria-label="Cách tính"/);
  assert.match(h, /data-notip/);
  assert.match(h, /<svg class="ic ic-info"/);
  assert.notEqual(/aria-controls="([^"]+)"/.exec(c.Tip.icon('x'))[1], id);
  assert.equal(c.Tip.icon(''), '');
  assert.equal(c.Tip.hint('Ngắn.'), '<p class="hint-text" data-notip>Ngắn.</p>');
  assert.match(c.Tip.hint('Ngắn.', 'Thêm'), /^<p class="hint-text" data-notip>Ngắn\. <span class="tip"/);
});
