// Bảng kiểm "sẵn sàng so sánh" (bước 3 Khởi tạo, C105). Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const R = () => load(['js/domain/common.js', 'js/domain/readiness.js']).Readiness;
const base = extra => Object.assign({ serial: 'SN-A', date: '05/12/2026', reason: 'Định kỳ', vector: 'YNa0d11', noFactory: false, factoryAvail: true,
  historyKnown: true, history: [] }, extra);
const by = (list, id) => list.find(c => c.id === id);

test('Sẵn sàng: đủ thiết bị, lần TN, XX → ok; chưa có lịch sử → gợi ý nhập BBTN cũ', () => {
  const c = R().check(base());
  assert.equal(by(c, 'device').level, 'ok');
  assert.equal(by(c, 'test').level, 'ok');
  assert.equal(by(c, 'factory').level, 'ok');
  assert.equal(by(c, 'history').level, 'todo');
  assert.equal(by(c, 'history').fix.nav, 'importReport');
  assert.equal(by(c, 'vector'), undefined);
});

test('Sẵn sàng: thiếu số chế tạo / ngày → mở đúng bước của trình khởi tạo', () => {
  const c = R().check(base({ serial: ' ', date: '' }));
  assert.equal(by(c, 'device').fix.setup, 'device');
  assert.match(by(c, 'test').text, /ngày thí nghiệm/);
  assert.equal(by(c, 'test').fix.setup, 'test');
});

test('Sẵn sàng: có XX nhưng đang chọn "Chưa có số liệu xuất xưởng" → cảnh báo, sửa nhanh bỏ chọn', () => {
  const c = R().check(base({ noFactory: true }));
  assert.equal(by(c, 'factory').level, 'warn');
  assert.equal(by(c, 'factory').fix.act, 'noFactoryOff');
  assert.equal(by(R().check(base({ factoryAvail: false })), 'factory').fix.nav, 'factory');
});

test('Sẵn sàng: lịch sử đếm theo phiên, bỏ lần sau ngày thí nghiệm; chưa đăng nhập → gợi ý đăng nhập', () => {
  const history = [
    { session_id: 'a', test_date: '2019-06-25', kind: 'FAT' }, { session_id: 'a', test_date: '2019-06-25', kind: 'FAT' },
    { session_id: 'b', test_date: '2023-11-27', kind: 'PERIODIC' }, { session_id: 'c', test_date: '2027-01-01', kind: 'PERIODIC' },
  ];
  const h = by(R().check(base({ history })), 'history');
  assert.equal(h.level, 'ok');
  assert.match(h.text, /^2 lần trước; gần nhất: định kỳ 27\/11\/2023/);
  assert.equal(by(R().check(base({ historyKnown: false })), 'history').fix.nav, 'db');
});

test('Sẵn sàng: tổ đấu dây có chữ O → cảnh báo, sửa thành số 0', () => {
  const v = by(R().check(base({ vector: 'YNaOd11' })), 'vector');
  assert.equal(v.level, 'warn');
  assert.equal(v.fix.act, 'vectorZero');
  assert.match(v.text, /YNa0d11/);
});

test('Sẵn sàng: lần trước bỏ phiên đang mở (đã lưu CSDL) và lần đo không trước ngày thí nghiệm — như TrendInline.series', () => {
  const ctx = load(['js/domain/common.js', 'js/domain/readiness.js']);
  const rows = [
    { session_id: 's1', test_date: '2019-01-10', kind: 'FAT' },
    { session_id: 's2', test_date: '2023-03-02', kind: 'PERIODIC' },
    { session_id: 'cur', test_date: '2026-12-05', kind: 'PERIODIC' },
    { session_id: 's3', test_date: '2026-12-05', kind: 'PERIODIC' },
    { session_id: 's4', test_date: '2027-01-01', kind: 'PERIODIC' },
  ];
  const ss = ctx.Readiness.sessions(rows, '05/12/2026', 'cur');
  assert.deepEqual(Array.from(ss, s => s.date), ['2019-01-10', '2023-03-02']);
  const h = ctx.Readiness.check({ serial: 'SN-TEST', date: '05/12/2026', reason: 'Định kỳ', vector: '', noFactory: false, factoryAvail: true,
    historyKnown: true, history: [{ session_id: 'cur', test_date: '2026-12-05', kind: 'PERIODIC' }], sessionId: 'cur' }).find(c => c.id === 'history');
  assert.equal(h.level, 'todo');
});

test('Phiên khác: gom theo phiên, bỏ phiên đang mở, mới → cũ, đếm số giá trị', () => {
  const rows = [
    { session_id: 's1', test_date: '2019-01-10', kind: 'FAT' }, { session_id: 's1', test_date: '2019-01-10', kind: 'FAT' },
    { session_id: 's2', test_date: '2023-03-02', kind: 'PERIODIC' },
    { session_id: 'cur', test_date: '2026-12-05', kind: 'PERIODIC' },
    { test_date: '2020-01-01', kind: 'PERIODIC' },
  ];
  const list = R().sessionList(rows, 'cur');
  assert.deepEqual(Array.from(list, s => `${s.id}:${s.n}`), ['s2:1', 's1:2']);
  assert.equal(R().sessionList([], null).length, 0);
});

test('Loại thiết bị không có số liệu xuất xưởng: bỏ mục kiểm tra XX (không có nút mở trang XX)', () => {
  const ids = x => Array.from(R().check(base(x)), c => c.id);
  assert.ok(ids({ factoryAvail: false }).includes('factory'));
  assert.ok(!ids({ factory: false, factoryAvail: false }).includes('factory'));
  assert.ok(!ids({ factory: false, noFactory: true }).includes('factory'));
});
