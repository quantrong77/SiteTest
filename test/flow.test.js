// Luồng công việc trên thanh bên (C105): 8 bước, gợi ý trạng thái từng bước, nút Trước / Tiếp. Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const F = () => load(['js/ui/flow.js']).Flow;
const ctx = extra => Object.assign({ noFactory: false, hasFactory: false, hasSerial: false, hasDate: false, historyCount: 0, historyLoaded: false,
  items: { n: 10, done: 0, fail: 0, warn: 0 }, trendFail: 0, trendCount: 0 }, extra);

test('Luồng: 8 bước theo thứ tự công việc', () => {
  const { STEPS, isFlowGroup } = F();
  assert.deepEqual(Array.from(STEPS.map(s => s.no)), ['1', '2', '3', '4', '5', '6', '7', '8']);
  assert.match(STEPS[0].label, /Xuất xưởng/);
  assert.match(STEPS[7].label, /Báo cáo/);
  assert.ok(isFlowGroup('f4'));
  assert.ok(!isFlowGroup('db'));
});

test('Luồng: gợi ý trạng thái từng bước', () => {
  const { hint } = F();
  assert.deepEqual({ ...hint('f1', ctx()) }, { text: 'chưa có XX', tone: 'todo' });
  assert.equal(hint('f1', ctx({ hasFactory: true })).tone, 'ok');
  assert.equal(hint('f1', ctx({ noFactory: true, hasFactory: true })).text, 'không so XX');
  assert.equal(hint('f2', ctx()).text, '', 'chưa tải lịch sử: không đoán');
  assert.equal(hint('f2', ctx({ historyLoaded: true, historyCount: 2 })).text, '2 lần trước');
  assert.equal(hint('f3', ctx({ hasSerial: true })).text, 'thiếu ngày TN');
  assert.equal(hint('f3', ctx({ hasSerial: true, hasDate: true })).tone, 'ok');
  assert.equal(hint('f4', ctx({ items: { n: 10, done: 4, fail: 0, warn: 0 } })).text, '4/10');
  assert.equal(hint('f6', ctx({ items: { n: 10, done: 4, fail: 2, warn: 1 } })).text, '2 không đạt');
  assert.equal(hint('f6', ctx({ items: { n: 10, done: 4, fail: 0, warn: 1 } })).tone, 'warn');
  assert.equal(hint('f7', ctx({ trendFail: 1, trendCount: 5 })).tone, 'fail');
});

test('Luồng: đếm lần thí nghiệm trước theo phiên; nút Trước / Tiếp chỉ trong 8 bước', () => {
  const { sessions, pager } = F();
  assert.equal(sessions([{ session_id: 'a' }, { session_id: 'a' }, { session_id: 'b' }]), 2);
  assert.equal(sessions([]), 0);
  const items = [
    { id: 'factory', groupId: 'f1' }, { id: 'general', groupId: 'f3' }, { id: 'ir', groupId: 'f4' }, { id: 'appendix', groupId: 'f4' },
    { id: 'summary', groupId: 'f6' }, { id: 'appendix', groupId: 'f8' }, { id: 'catalog', groupId: 'db' },
  ];
  const p = pager(items, 'general');
  assert.equal(p.prev.id, 'factory');
  assert.equal(p.next.id, 'ir');
  assert.equal(pager(items, 'factory').prev, null);
  assert.equal(pager(items, 'appendix').next.id, 'summary', 'trang lặp: theo vị trí đầu tiên');
  assert.deepEqual({ ...pager(items, 'catalog') }, { prev: null, next: null }, 'ngoài luồng: không có nút');
});
