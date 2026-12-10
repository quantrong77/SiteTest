// Sửa tên đối tượng đo (nhãn hàng) và đề mục cột ở bảng nhập MC, KH, TI, TU (EquipmentTypes.labelOverlay).
// Nhãn sửa chỉ đổi chữ hiển thị / in; khóa số liệu giữ nguyên. Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TI, TU, KH, MC } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TI, TU, KH, MC));
const grids = schema => {
  const out = [];
  schema.sections.forEach(s => {
    (s.grids || []).forEach(g => out.push(g));
    (s.groups || []).forEach(gr => (gr.grids || []).forEach(g => out.push(g)));
  });
  return out;
};

test('MC, KH, TI, TU: mọi bảng nhập cho sửa nhãn hàng và đề mục cột', () => {
  const c = ctx();
  ['MC', 'KH', 'TI', 'TU'].forEach(code => {
    const T = c.EquipmentTypes.get(code);
    const gs = grids(T.buildSchema(T.normalizeCfg({})));
    const input = gs.filter(g => !g.readonly);
    assert.ok(input.length, code);
    input.forEach(g => {
      assert.ok(g.editLabels, `${code} ${g.id}: nhãn hàng`);
      assert.ok(g.editHdr, `${code} ${g.id}: đề mục cột`);
      g.rows.forEach(r => assert.notEqual(r.defLabel, undefined, `${code} ${g.id}.${r.k}: nhãn gốc`));
    });
  });
});

test('Nhãn sửa lưu theo lưới.hàng, bảng tự tính cùng mục hiện theo; khóa số liệu không đổi', () => {
  const c = ctx();
  const T = c.EquipmentTypes.get('KH');
  const base = T.buildSchema(T.normalizeCfg({}));
  const ir = grids(base).find(g => g.id === 'kh.ir');
  const r0 = ir.rows[0], c0 = ir.cols[0];
  const cfg = T.normalizeCfg({ rowLbl: { [r0.lk]: 'Cuộn X – vỏ' }, hdr: { [c0.hk]: 'Cột X' } });
  const gs = grids(T.buildSchema(cfg));
  const ir2 = gs.find(g => g.id === 'kh.ir'), ir20 = gs.find(g => g.id === 'kh.ir20');
  assert.equal(ir2.rows[0].label, 'Cuộn X – vỏ');
  assert.equal(ir2.rows[0].defLabel, r0.defLabel);
  assert.equal(ir2.rows[0].k, r0.k);
  assert.equal(ir2.cols[0].label, 'Cột X');
  assert.equal(ir2.cols[0].k, c0.k);
  assert.ok(ir20.mirrorLabels);
  assert.equal(ir20.rows[0].label, 'Cuộn X – vỏ');
});

test('EquipmentTypes xuất labelOverlay', () => {
  const c = load(CORE);
  assert.equal(typeof c.EquipmentTypes.labelOverlay, 'function');
});
