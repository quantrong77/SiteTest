// Trạng thái chung của trang (js/ui/states.js, GĐ 5): đang tải / rỗng / lỗi, bắt lỗi chưa xử lý,
// và quy ước: lỗi tải dữ liệu không được hiện như danh sách rỗng.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT } = require('./harness');

function loadStates({ online = true } = {}) {
  const listeners = { window: {}, document: {} };
  const on = bag => (type, fn) => { (bag[type] = bag[type] || []).push(fn); };
  const shown = [];
  const ctx = {
    console: { error() {}, warn() {}, log() {} },
    navigator: { onLine: online },
    document: { addEventListener: on(listeners.document) },
    Notify: { show: o => shown.push(o) },
  };
  ctx.window = ctx;
  ctx.addEventListener = on(listeners.window);
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/ui/states.js'), 'utf8'), ctx);
  const fire = (type, ev) => (listeners.window[type] || []).forEach(fn => fn(ev));
  return { S: ctx.States, shown, fire };
}

test('States.loading / empty: escape nội dung, có role cho trình đọc màn hình', () => {
  const { S } = loadStates();
  assert.match(S.loading('Đang tải <b>x</b>'), /role="status"[\s\S]*Đang tải &lt;b&gt;x&lt;\/b&gt;/);
  const e = S.empty('Chưa có trạm.', { label: '+ Trạm', attrs: 'data-cat="add"' });
  assert.match(e, /class="empty state-empty"/);
  assert.match(e, /<button type="button" class="btn small" data-cat="add">\+ Trạm<\/button>/);
  assert.match(S.empty('a', { label: 'Sang CSDL', nav: 'db' }), /data-nav="db"/);
});

test('States.error: nói rõ lý do, việc nên làm; nút Thử lại chỉ khi đã đăng ký', () => {
  const { S } = loadStates();
  const err = new TypeError('Failed to fetch');
  let h = S.error('Không tải được danh sách biên bản', err, { retry: 'chua-dang-ky' });
  assert.match(h, /role="alert"/);
  assert.match(h, /Không tải được danh sách biên bản: mất kết nối mạng\./);
  assert.match(h, /Số liệu đã nhập vẫn lưu trên máy này/);
  assert.doesNotMatch(h, /data-state-retry/);
  S.onRetry('ds', () => {});
  h = S.error('Không tải được danh sách biên bản', err, { retry: 'ds' });
  assert.match(h, /data-state-retry="ds">Thử lại</);
  assert.match(h, /<code>Failed to fetch<\/code>/); // chi tiết lỗi gốc để báo quản trị
  assert.doesNotMatch(S.error('x', new Error('<img onerror=1>')), /<img/);
  // note thêm trước gợi ý theo loại lỗi, không thay gợi ý (lỗi hết phiên không được khuyên "kiểm tra mạng")
  const n = S.error('Không tải được', new Error('JWT expired'), { note: 'File trên máy vẫn xem được.' });
  assert.match(n, /File trên máy vẫn xem được\. Đăng nhập lại ở trang CSDL/);
  assert.match(n, /data-nav="db">Đăng nhập CSDL/);
});

test('States.explain: phân loại lỗi thường gặp', () => {
  const { S } = loadStates();
  assert.equal(S.explain(new Error('JWT expired')).title, 'Phiên đăng nhập đã hết hạn');
  assert.equal(S.explain(new Error('JWT expired')).nav.page, 'db');
  assert.equal(S.explain(new Error('permission denied for table sessions')).title, 'Tài khoản chưa có quyền');
  assert.equal(S.explain(new Error('relation "public.library_docs" does not exist')).title, 'CSDL chưa được cập nhật');
  assert.equal(S.explain(new Error('Không tải được thư viện đọc PDF trong 30 giây')).title, 'Máy chủ phản hồi quá lâu');
  assert.equal(S.explain(new Error('lỗi lạ')).title, '');
  assert.equal(loadStates({ online: false }).S.explain(new Error('lỗi lạ')).title, 'Mất kết nối mạng');
});

test('lỗi chưa xử lý → thông báo một lần, ghi vào States.errors; bỏ qua lỗi vô hại', () => {
  const { S, shown, fire } = loadStates();
  const e = new Error('x is undefined');
  fire('error', { target: undefined, error: e, message: e.message });
  fire('error', { target: undefined, error: e, message: e.message });
  fire('unhandledrejection', { reason: new TypeError('Failed to fetch') });
  fire('error', { target: undefined, message: 'ResizeObserver loop completed with undelivered notifications.' });
  fire('unhandledrejection', { reason: { name: 'AbortError', message: 'aborted' } });
  assert.equal(S.errors.length, 3);
  assert.equal(shown[0].id, shown[1].id); // cùng lỗi → cùng thông báo (Notify thay nội dung, không chồng)
  assert.match(shown[0].msg, /Số liệu đã nhập không bị mất/);
  assert.equal(shown[2].title, 'Mất kết nối mạng');
  S.report(new Error('chỉ ghi'), 'nơi', { quiet: true });
  assert.equal(shown.length, 3);
  assert.equal(S.errors[3].where, 'nơi');
});

test('States.pageError: khung lỗi trang có Thử lại và Về trang chính', () => {
  const { S } = loadStates();
  S.onRetry('page', () => {});
  const h = S.pageError('Danh mục thiết bị', new Error('boom'));
  assert.match(h, /<h2>Danh mục thiết bị<\/h2>/);
  assert.match(h, /data-state-retry="page"/);
  assert.match(h, /data-nav="home">Về trang chính/);
});

test('js/ui: lỗi tải danh sách không bị biến thành danh sách rỗng chỉ kèm thông báo', () => {
  // mẫu cũ: catch (e) { x = []; App.toast('Lỗi tải …') } → trang ghi “Chưa có …” như thể không có dữ liệu
  const bad = [];
  const dir = path.join(ROOT, 'js/ui');
  fs.readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.js')).forEach(f => {
    fs.readFileSync(path.join(dir, f), 'utf8').split('\n').forEach((line, i) => {
      if (/catch \((e|err)\) \{\s*\w+(\.\w+)? = \[\];\s*App\.toast\(/.test(line)) bad.push(`js/ui/${f}:${i + 1}`);
    });
  });
  assert.deepEqual(bad, []);
});
