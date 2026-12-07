// Bảng kiểm "sẵn sàng so sánh" (bước 3 Khởi tạo, C105). Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const R = () => load(['js/domain/readiness.js']).Readiness;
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
