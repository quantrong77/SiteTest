'use strict';
// Số liệu xuất xưởng nhập / sửa tay trong biên bản (state.fxo) chồng lên Test Report: nhiệt độ đo cách điện XX, R60 / Kht / PI,
// tgδ / C theo sơ đồ đo. Đánh giá dùng số đã chồng; gói lưu CSDL (MbaRows.factorySessions) mang nhiệt độ và giá trị quy về 20 °C. Số liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const ctx = load(CORE);
const { Factory, MbaRows, QD } = ctx;
const T = ctx.EquipmentTypes.get('MBA');
const Fx = require('./mba-fixture');
const J = x => JSON.parse(JSON.stringify(x));

const ins = { 'HV+MV+N-LV+TANK': { r60: { 'SN-A': 6000 }, kht: { 'SN-A': 1.5 } } };
const base = () => Factory.fromRows([{ serial: 'SN-A', phase: 'A', testDate: '2026-01-10', rows: [
  { item: 'IR', param: 'R60', config: 'HV+MV+N-LV+TANK', value: 6000, temp_c: null },
  { item: 'IR', param: 'KHT', config: 'HV+MV+N-LV+TANK', value: 1.5 },
] }], 'TR giả');

test('overlay: không có số nhập tay → trả nguyên Test Report; có → chồng nhiệt độ và giá trị, giữ phần còn lại', () => {
  const F = base();
  assert.equal(Factory.overlay(F, null), F);
  assert.equal(Factory.overlay(F, { 'SN-A': { phase: 'A', ins: { X: { r60: '' } } } }), F);
  const o = Factory.overlay(F, { 'SN-A': { insT: '30', ins: { 'HV+MV+N-LV+TANK': { r60: '5 500,5' } } } });
  assert.equal(o.insT('SN-A'), 30);
  assert.equal(o.ins('HV+MV+N-LV+TANK', 'r60', 'SN-A'), 5500.5);
  assert.equal(o.ins('HV+MV+N-LV+TANK', 'kht', 'SN-A'), 1.5);
  assert.equal(F.ins('HV+MV+N-LV+TANK', 'r60', 'SN-A'), 6000, 'Test Report gốc không đổi');
  assert.equal(F.insT('SN-A'), null);
  // cùng nội dung → cùng đối tượng (không dựng lại mỗi lần gõ)
  assert.equal(Factory.overlay(F, { 'SN-A': { insT: '30', ins: { 'HV+MV+N-LV+TANK': { r60: '5 500,5' } } } }), o);
});

test('overlay không có Test Report: dựng số liệu XX chỉ từ số nhập tay', () => {
  const o = Factory.overlay(null, { 'SN-X': { phase: 'B', insT: '25', ins: { 'LV-HV+MV+N+TANK': { r60: '4000', tgd: '0,21' } } } });
  assert.ok(o.has('SN-X'));
  assert.equal(o.unit('SN-X').phase, 'B');
  assert.equal(o.ins('LV-HV+MV+N+TANK', 'tgd', 'SN-X'), 0.21);
  assert.equal(o.insT('SN-X'), 25);
});

test('đánh giá dùng số đã chồng: thêm nhiệt độ XX → R60 cả hai quy về 20 °C', () => {
  const cfg = Object.assign(T.defaultCfg(), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const schema = T.buildSchema(cfg);
  const v = { 'meta.serial': 'SN-A', 'ir.A.t': '20', 'ir.A.meas.r0.r60': '3000' };
  const run = fxo => ctx.Evaluate.evaluate({ type: 'MBA', v, cfg, sum: { tick: {}, ev: {} }, att: {}, fxo }, base(), schema)
    .findings.find(f => / so với xuất xưởng/.test(f.item) && f.sec === 'ir');
  const a = run(undefined);
  assert.match(a.ref, /6000 MΩ @20 °C \(XX, coi như đo ở 20 °C\)/);
  const b = run({ 'SN-A': { insT: '30' } });
  assert.match(b.item, /^R60@20/);
  const ref20 = QD.convIR(6000, 30, 20).val;
  assert.ok(b.ref.startsWith(`${Math.round(ref20)} MΩ @20 °C`), b.ref);
  assert.equal(b.status, 'warn');
});

test('gói lưu CSDL: dòng IR R60 mang nhiệt độ nhập tay, giá trị sửa và R60 quy về 20 °C', () => {
  const o = Factory.overlay(base(), { 'SN-A': { insT: '30', ins: { 'HV+MV+N-LV+TANK': { r60: '5500' } } } });
  const pack = MbaRows.factorySessions(o).find(p => p.serial === 'SN-A');
  const r = J(pack.rows.find(x => x.item === 'IR' && x.param === 'R60'));
  assert.equal(r.value, 5500);
  assert.equal(r.temp_c, 30);
  assert.equal(r.norm_temp_c, 20);
  assert.ok(Math.abs(r.value_norm - QD.convIR(5500, 30, 20).val) < 1e-6);
  assert.equal(J(pack.rows.find(x => x.item === 'IR' && x.param === 'KHT')).temp_c, 30);
  assert.equal(pack.session.test_date, '2026-01-10');
});

test('Fx fixture: có Test Report đầy đủ + nhiệt độ nhập tay vẫn dùng được mọi hàm khác', () => {
  const F = Fx.fakeFactory();
  const o = Factory.overlay(F, { 'SN-A': { insT: '22' } });
  assert.equal(typeof o.unit, 'function');
  assert.equal(o.insT('SN-A'), 22);
});

test('tgδ xuất xưởng đo ở nhiệt độ khác cách điện: lưu CSDL đúng nhiệt độ, quy 20 °C đúng, dựng lại giữ cả hai nhiệt độ', () => {
  const cfgK = 'HV+MV+N-LV+TANK';
  const raw = Factory.fromRows([{ serial: 'SN-A', phase: 'A', testDate: '2026-01-10', rows: [
    { item: 'IR', param: 'R60', config: cfgK, value: 6000, temp_c: 20 },
    { item: 'WTGD', param: 'TGD', config: cfgK, value: 0.4, temp_c: 20 },
    { item: 'WTGD', param: 'C', config: cfgK, value: 12000, temp_c: 20 },
  ] }], 'TR giả');
  assert.deepEqual([raw.insT('SN-A'), raw.tgdT('SN-A'), raw.data.conditions['SN-A'].tgd], [20, 20, undefined]);
  const F = Factory.withTemps(raw, { 'SN-A': { tgd: '35' } });
  const pack = MbaRows.factorySessions(F)[0];
  const row = (i, p) => J(pack.rows.find(x => x.item === i && x.param === p));
  assert.equal(row('WTGD', 'TGD').temp_c, 35);
  assert.equal(row('WTGD', 'C').temp_c, 35);
  assert.ok(Math.abs(row('WTGD', 'TGD').value_norm - QD.convTgd(0.4, 35, 20).val) < 1e-9);
  assert.ok(row('WTGD', 'TGD').value_norm < 0.4);
  assert.equal(row('IR', 'R60').temp_c, 20);
  // thứ tự dòng không ảnh hưởng
  [pack.rows, pack.rows.slice().reverse()].forEach(rows => {
    const R = Factory.fromRows([{ serial: 'SN-A', phase: 'A', rows: J(rows) }], 'CSDL');
    assert.deepEqual([R.insT('SN-A'), R.tgdT('SN-A')], [20, 35]);
  });
  // R cách điện không ghi nhiệt độ: không mượn nhiệt độ của tgδ; chỉ có tgδ thì dùng chung như trước
  const noT = J(pack.rows).map(r => (r.item === 'IR' ? Object.assign(r, { temp_c: null }) : r));
  const N = Factory.fromRows([{ serial: 'SN-A', rows: noT }], 'CSDL');
  assert.deepEqual([N.insT('SN-A'), N.tgdT('SN-A')], [null, 35]);
  const O = Factory.fromRows([{ serial: 'SN-A', rows: noT.filter(r => r.item !== 'IR') }], 'CSDL');
  assert.deepEqual([O.insT('SN-A'), O.tgdT('SN-A')], [35, 35]);
});
