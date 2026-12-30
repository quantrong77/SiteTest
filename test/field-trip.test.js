'use strict';
// Quy tắc văn phòng của nhập hiện trường trên app (js/domain/field-trip.js): giao biên bản, chặn lưu đè số hiện trường.
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness.js');

const ctx = h.load(['js/domain/field-trip.js']);
const F = ctx.FieldTrip;
const J = x => JSON.parse(JSON.stringify(x));

const st = (v, skip, db) => ({ v, cfg: { skip: skip || {} }, db: db === undefined ? { sessionId: 's1' } : db });

test('so số liệu: bỏ ô rỗng, khoảng trắng thừa; ô khác và hạng mục bỏ tích được đếm', () => {
  assert.deepEqual(J(F.diffKeys(st({ a: '1200', b: ' 5 ', c: '' }), st({ a: '1200', b: '5' }))), []);
  assert.deepEqual(J(F.diffKeys(st({ a: '1200' }), st({ a: '1300', d: 'x' }))), ['a', 'd']);
  assert.deepEqual(J(F.diffKeys(st({}, { oltc: true }), st({}, { oltc: false }))), ['cfg.skip']);
  assert.deepEqual(J(F.diffKeys(st({ n: 1200 }), st({ n: '1200' }))), [], 'số và chữ cùng giá trị là giống');
});

test('giao hiện trường: chỉ khi biên bản trên máy đã lưu đủ lên CSDL và còn là bản nháp', () => {
  const fs = { phase: null, rev: 0, status: 'draft' };
  assert.match(F.assignBlock(st({ a: '1' }, {}, null), { v: { a: '1' } }, fs), /Lưu biên bản/);
  assert.match(F.assignBlock(st({ a: '1' }), { v: { a: '1' } }, null), /Không thấy/);
  assert.match(F.assignBlock(st({ a: '1' }), { v: { a: '1' } }, Object.assign({}, fs, { status: 'final' })), /đã chốt/);
  assert.match(F.assignBlock(st({ a: '2' }), { v: { a: '1' } }, fs), /1 ô khác/);
  assert.equal(F.assignBlock(st({ a: '1' }), { v: { a: '1' }, cfg: {} }, fs), '');
});

test('lưu cả biên bản: chặn khi hiện trường đang nhập hoặc máy chưa lấy số mới nhất', () => {
  assert.equal(F.saveBlock(null, 0), '', 'CSDL chưa có phần hiện trường');
  assert.equal(F.saveBlock({ phase: null, rev: 9 }, 0), '', 'biên bản thường');
  assert.match(F.saveBlock({ phase: 'open', rev: 3 }, 3), /đang nhập ở hiện trường/);
  assert.match(F.saveBlock({ phase: 'done', rev: 5 }, 3), /Lấy số hiện trường về máy này/);
  assert.match(F.saveBlock({ phase: 'done', rev: 5 }, undefined), /Lấy số/, 'máy mở bản cũ (không ghi phiên bản)');
  assert.equal(F.saveBlock({ phase: 'done', rev: 5 }, 5), '');
});

test('chữ trạng thái giai đoạn', () => {
  assert.equal(F.phaseText('open'), 'Đang nhập ở hiện trường');
  assert.equal(F.phaseText('done'), 'Hiện trường đã báo xong');
  assert.equal(F.phaseText(null), 'Chưa giao hiện trường');
});

test('biên bản đã sửa từ lần lưu gần nhất: hỏi trước khi thay', () => {
  const st = { v: { 'meta.serial': 'GIA-1', 'ir.a': '5' }, cfg: {}, db: { sessionId: 's' } };
  assert.equal(F.dirty(st), false, 'biên bản cũ chưa có dấu, đã lưu CSDL');
  st.sig = F.sig(st);
  assert.equal(F.dirty(st), false);
  st.v['ir.b'] = '';
  assert.equal(F.dirty(st), false, 'ô trống không tính');
  st.v['ir.a'] = '6';
  assert.equal(F.dirty(st), true);
  assert.equal(F.dirty({ v: { 'ir.a': '5' }, cfg: {} }), true, 'chưa lưu CSDL, có số');
  assert.equal(F.dirty({ v: { 'meta.date': '01/01/2026' }, cfg: {} }), false);
});

test('tình trạng lưu và giai đoạn của biên bản mở từ CSDL', () => {
  const row = { id: 's1', equipment_id: 'e1', updated_at: '2026-01-01', status: 'draft', field_rev: 0, field_phase: null };
  const s = { v: { a: '5' }, cfg: {}, db: F.dbOf(row) };
  s.sig = F.sig(s);
  assert.equal(F.saveState({ v: {}, cfg: {} }), 'none');
  assert.equal(F.saveState(s), 'saved');
  assert.equal(F.stageText(s), 'nháp', 'biên bản thường không ghi hiện trường');
  s.v.a = '6';
  assert.equal(F.saveState(s), 'dirty');
  assert.equal(F.saveState(Object.assign({}, s, { db: Object.assign({}, s.db, { field: true }) })), 'saved', 'phiếu hiện trường: hàng chờ báo riêng');
  assert.equal(F.stageText({ db: F.dbOf(Object.assign({}, row, { field_phase: 'open' })) }), 'hiện trường');
  assert.equal(F.stageText({ db: F.dbOf(Object.assign({}, row, { status: 'final', field_phase: 'done' })) }), 'đã chốt');
  assert.equal(F.stageText({ db: null }), 'chưa lưu');
});

test('đổi cấu hình, đánh giá tay, phụ lục, số xuất xưởng nhập tay sau khi lưu: tính là chưa lưu; dấu bản cũ vẫn dùng được', () => {
  const mk = () => ({ v: { a: '5' }, cfg: { oltcWinding: 'HV', skip: {} }, sum: { tick: {}, ev: {} }, att: {}, db: { sessionId: 's' } });
  const s = mk(); s.sig = F.sig(s);
  assert.equal(F.dirty(s), false);
  s.cfg.pickSub = 'x'; s.cfg.bayId = 'y'; s.sum.note = ''; s.fxo = {};
  assert.equal(F.dirty(s), false, 'chọn trạm ngăn, phần rỗng không tính');
  [x => { x.cfg.oltcWinding = 'MV'; }, x => { x.sum.ev.ir = 'Đạt'; }, x => { x.att.oltc = { A: { rows: [1] } }; }, x => { x.fxo = { SN: { insT: '20' } }; }]
    .forEach(f => { const y = mk(); y.sig = F.sig(y); f(y); assert.equal(F.dirty(y), true, String(f)); assert.equal(F.saveState(y), 'dirty'); });
  const o = mk(); o.sig = F.sig(o).split('|')[0]; o.cfg.oltcWinding = 'MV';
  assert.equal(F.dirty(o), false, 'dấu của bản app trước: chỉ so số liệu');
  const n = mk(); n.db = null; n.sig = F.sig(n); n.cfg.oltcWinding = 'MV';
  assert.equal(F.dirty(n), false, 'chưa lưu CSDL, chỉ đổi cấu hình: không hỏi');
  // giao hiện trường khi cấu hình trên máy chưa lưu
  const g = mk(); g.sig = F.sig(g); g.cfg.oltcWinding = 'MV';
  assert.match(F.assignBlock(g, { v: { a: '5' }, cfg: {} }, { status: 'draft' }), /Cấu hình/);
});

test('khóa chọn trạm / ngăn: cùng quy tắc với hàng chờ hiện trường', () => {
  const c = h.load(['js/domain/field-sync.js', 'js/domain/field-trip.js']);
  assert.equal(String(c.FieldTrip.CFG_PICK), String(c.FieldSync.CFG_LOCAL));
});
