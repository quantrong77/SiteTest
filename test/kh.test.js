// C107 GĐ 3: gói Kháng điện dầu (KH) — biểu mẫu, đánh giá theo QĐ 1901 Điều 9 Bảng 3, dòng CSDL.
// Số liệu giả (số chế tạo, giá trị đo), không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, KH } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], KH));
function setup(v = {}, cfg = {}) {
  const c = ctx();
  const T = c.EquipmentTypes.get('KH');
  const state = { type: 'KH', cfg: T.normalizeCfg(Object.assign({}, cfg)), sum: { tick: {}, ev: {} }, att: {}, v: Object.assign({
    'meta.serial': 'KH-X1', 'meta.imp': '3700', 'visual.text': 'Bình thường', 'visual.eval': 'Đạt',
  }, v) };
  const schema = T.buildSchema(state.cfg);
  const res = () => T.evaluate(state, null, schema, {});
  return { c, T, state, schema, res };
}
const num = x => +String(x).replace(',', '.');

test('Đăng ký KH: kháng 3 pha / 3 pha rời, ma trận hạng mục Bảng 3, mở trên trang chính', () => {
  const { c, T, schema } = setup();
  const E = c.EquipmentTypes;
  assert.equal(E.ready('KH'), true);
  assert.equal(T.groupKind, 'BANK_1P');
  assert.equal([...E.itemsFor('KH', 'SAT')].join(), 'visual,ir,core,bushing,wtgd,dcr,imp,moisture,bct');
  assert.equal([...E.itemsFor('KH', 'Y1')].join(), 'visual,ir,bushing,wtgd,dcr,imp,bct');
  assert.equal([...E.itemsFor('KH', 'P1')].join(), '');
  assert.equal([...E.itemsFor('KH', 'P6')].join(), 'visual,ir,core,bushing,wtgd,dcr,imp,bct');
  // lõi từ chỉ khi chọn "lõi từ nối đất ra ngoài"
  assert.equal(schema.sections.some(s => s.id === 'core'), false);
  assert.equal(T.buildSchema(T.normalizeCfg({ coreGround: '1' })).sections.some(s => s.id === 'core'), true);
});

test('Biểu mẫu: cột theo kiểu máy, số cuộn BCT 4–7, trung tính tối đa 3 cuộn', () => {
  const { c, T } = setup();
  const S = c.KhSchema;
  const s3 = T.buildSchema(T.normalizeCfg({}));
  assert.equal(s3.cols.join(), 'A,B,C,N');
  assert.equal(s3.cores, 4);
  const sB = T.buildSchema(T.normalizeCfg({ unit: 'B', bctCores: 6 }));
  assert.equal(sB.cols.join(), 'B,N');
  assert.equal(sB.cores, 6);
  assert.equal(S.clampCores(9), 7);
  assert.equal(S.clampCores(2), 4);
  assert.equal(S.tapsOf(4)(1).join(), '2,3,4,5'); // cuộn đo lường có nhiều đầu
  assert.equal(S.tapsOf(4)(4).join(), '2');
  assert.equal(S.objText({}), '(A,B,C,N) – Vỏ');
  assert.ok(c.Common.findGrid(sB, 'bct.ex.N') && !c.Common.findGrid(sB, 'bct.ex.A'));
});

test('Đánh giá: cách điện quy về 20 °C, R một chiều lệch pha, trở kháng so định mức', () => {
  const { state, res } = setup({
    'ir.t': '52', 'kh.ir.w.r15': '12300', 'kh.ir.w.r60': '16200',
    'dcr.t': '50', 'kh.dcr.m.A': '5439,9', 'kh.dcr.m.B': '5408,1', 'kh.dcr.m.C': '5421,6',
    'kh.imp.z.A': '3708', 'kh.imp.z.B': '3707,9', 'kh.imp.z.C': '3711',
  });
  let r = res();
  assert.equal(num(r.calc['ir.k']), 3.672);
  assert.equal(+num(r.calc['kh.dcr.m.dabc']).toFixed(3), 0.586);
  assert.equal(r.sec.ir.text, 'Đạt');
  assert.equal(r.sec.dcr.text, 'Đạt');
  assert.equal(r.sec.imp.text, 'Đạt');
  // trở kháng pha C lệch định mức > 5 % → không đạt
  state.v['kh.imp.z.C'] = '3950';
  r = res();
  assert.equal(r.sec.imp.text, 'Không đạt');
});

test('Đánh giá: tgδ cuộn dây quy về 20 °C > 1 % không đạt', () => {
  const { res } = setup({ 'wtgd.t': '20', 'kh.wtgd.w.tgd': '1,4', 'kh.wtgd.w.c': '9200' });
  const r = res();
  assert.notEqual(r.sec.wtgd.text, 'Đạt');
});

test('Dòng CSDL: một thiết bị KH|số chế tạo, R một chiều quy về 75 °C', () => {
  const { T, state, schema, res } = setup({
    'ir.t': '30', 'kh.ir.w.r60': '16200', 'dcr.t': '50', 'kh.dcr.m.A': '5439,9', 'kh.dcr.m.B': '5408,1', 'kh.dcr.m.C': '5421,6',
  });
  const out = T.toRows.fieldRows(state, res(), schema, {});
  assert.ok(out.rows.length > 0);
  assert.ok(out.rows.every(x => x.equipment_ref === undefined || /^KH\|KH-X1/.test(x.equipment_ref)));
  assert.ok(out.rows.some(x => /KH_DCR/.test(x.item_code || x.item || '')));
});
