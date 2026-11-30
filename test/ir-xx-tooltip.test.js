'use strict';
// Chú thích số liệu xuất xưởng khi rê chuột vào ô điện trở cách điện (res.xx): R60, Kht, PI cùng sơ đồ đo của máy,
// tiêu chí trong Test Report, R60 XX quy về nhiệt độ đo / 20 °C. Không vào kết quả đánh giá (snapshot không đổi). Số liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const ctx = load(CORE);
const T = ctx.EquipmentTypes.get('MBA');

const ins = {
  'HV+MV+N-LV+TANK': { r60: { 'SN-A': 6560, 'SN-B': 4480, limit: '≥ 1000' }, kht: { 'SN-B': 1.49 }, pi: { 'SN-B': 2.45 } },
  'CORE-CLAMP': { r60: { 'SN-A': 2550, limit: '> 600' } },
};
const Fx = require('./mba-fixture');
const fx = tF => {
  const base = Fx.fakeFactory();
  return Object.assign(base, { data: Object.assign({}, base.data, { ins }),
    ins: (cfg, p, s) => (ins[cfg] && ins[cfg][p] && ins[cfg][p][s] != null ? ins[cfg][p][s] : null), insT: () => tF });
};
const cfg = Object.assign(T.defaultCfg(), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
const schema = T.buildSchema(cfg);
const run = (v, F) => ctx.Evaluate.evaluate({ type: 'MBA', v: Object.assign({ 'meta.serial': 'SN-A' }, v), cfg, sum: { tick: {}, ev: {} }, att: {} }, F, schema);

test('mẫu 3 pha: mọi ô của hàng có số XX của đúng máy; hàng lõi – gông (r8) tra sơ đồ CORE-CLAMP', () => {
  const res = run({ 'ir.B.t': '30' }, fx(25));
  const b = res.xx['ir.B.meas.r0.r15'];
  assert.match(b, /^Xuất xưởng \(máy SN-B\) @25,0 °C: R60 = 4480 MΩ · Kht = 1,49 · PI = 2,45/);
  assert.match(b, /Tiêu chí trong Test Report: R60 ≥ 1000 MΩ/);
  assert.match(b, /R60 xuất xưởng quy về 30,0 °C \(nhiệt độ đo\): ≈ \d+ MΩ/);
  assert.equal(res.xx['ir.B.meas.r0.u'], b);
  assert.match(res.xx['ir.B.c20.r0.r60'], /R60 xuất xưởng quy về 20 °C: ≈ \d+ MΩ/);
  assert.match(res.xx['ir.A.meas.r8.r60'], /máy SN-A.*R60 = 2550 MΩ/);
  assert.match(res.xx['ir.A.meas.r8.r60'], /> 600 MΩ/);
  assert.ok(!/quy về/.test(res.xx['ir.A.meas.r8.r60']), 'lõi từ không quy đổi nhiệt độ');
  assert.equal(res.xx['ir.C.meas.r0.r60'], undefined, 'máy không có số XX');
});

test('Test Report không ghi nhiệt độ đo: chỉ hiện số XX, không quy đổi; không có file XX thì không có chú thích', () => {
  const res = run({ 'ir.A.t': '28' }, fx(null));
  assert.ok(res.xx['ir.A.meas.r0.r60'].startsWith('Xuất xưởng (máy SN-A): R60 = 6560 MΩ'));
  assert.ok(!/quy về/.test(res.xx['ir.A.meas.r0.r60']));
  assert.equal(Object.keys(run({}, null).xx).length, 0);
});
