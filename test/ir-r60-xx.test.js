'use strict';
// Điện trở cách điện cuộn dây: R60@20 so với R60 xuất xưởng cùng sơ đồ đo (cả hai quy về 20 °C, Bảng 4), độ lệch %;
// giảm quá IR_DROP (30%) → cảnh báo kèm hướng xử lý (QĐ 1901 Điều 9 mục 4, Điều 29 mục 3). Số liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const ctx = load(CORE);
const T = ctx.EquipmentTypes.get('MBA');
const Fx = require('./mba-fixture');

const ins = { 'HV+MV+N-LV+TANK': { r60: { 'SN-A': 10000 } } };
const fx = tF => {
  const base = Fx.fakeFactory();
  return Object.assign(base, { data: Object.assign({}, base.data, { ins }),
    ins: (cfg, p, s) => (ins[cfg] && ins[cfg][p] && ins[cfg][p][s] != null ? ins[cfg][p][s] : null), insT: () => tF });
};
const cfg = Object.assign(T.defaultCfg(), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
const schema = T.buildSchema(cfg);
const run = (v, F) => ctx.Evaluate.evaluate({ type: 'MBA', v: Object.assign({ 'meta.serial': 'SN-A' }, v), cfg, sum: { tick: {}, ev: {} }, att: {} }, F, schema);
const xxOf = res => res.findings.filter(f => /^R60(@20)? so với xuất xưởng/.test(f.item));

test('cùng nhiệt độ, R60 giảm 20% → độ lệch -20,0, đạt; dòng đứng trước dòng Bảng 5 (gợi ý % dưới ô R60)', () => {
  const res = run({ 'ir.A.t': '20', 'ir.A.meas.r0.r60': '8000' }, fx(20));
  const f = xxOf(res);
  assert.equal(f.length, 1);
  assert.equal(f[0].dev, '-20,0');
  assert.equal(f[0].status, 'pass');
  // gắn cả ô bảng quy đổi về 20 °C: % lệch / xu hướng hiện ở giá trị đã quy đổi
  assert.deepEqual(JSON.parse(JSON.stringify(f[0].keys)), ['ir.A.meas.r0.r60', 'ir.A.c20.r0.r60']);
  assert.equal(xxOf(run({ 'ir.A.meas.r0.r60': '8000' }, fx(20)))[0].keys.length, 1, 'chưa quy đổi được → chỉ ô số đo');
  const keyed = res.findings.filter(x => (x.keys || []).includes('ir.A.meas.r0.r60'));
  assert.equal(keyed[0], f[0]);
  assert.match(keyed[1].note, /xem dòng “R60 so với xuất xưởng”/);
});

test('R60 giảm quá 30% so với xuất xưởng → cảnh báo kèm hướng xử lý', () => {
  const f = xxOf(run({ 'ir.A.t': '20', 'ir.A.meas.r0.r60': '6500' }, fx(20)))[0];
  assert.equal(f.status, 'warn');
  assert.equal(f.dev, '-35,0');
  assert.match(f.note, /Hướng xử lý/);
});

test('nhiệt độ khác nhau: quy cả hai về 20 °C trước khi so', () => {
  const f = xxOf(run({ 'ir.A.t': '30', 'ir.A.meas.r0.r60': '5000' }, fx(20)))[0];
  // 5000 MΩ @30 °C ≈ 5000 × K1(10) về 20 °C → cao hơn 5000; so với 10000 @20 °C
  assert.ok(Number(f.meas.replace(/\D.*$/, '')) > 5000);
  assert.match(f.ref, /^10000 MΩ @20 °C \(XX 10000 MΩ @20,0 °C\)/);
});

test('Test Report không ghi nhiệt độ đo: R60 đo quy về 20 °C, R60 XX coi như ở 20 °C; giảm > 30% → cảnh báo', () => {
  const r20 = ctx.QD.convIR(4500, 28, 20).val; // ≈ 6204 MΩ
  const f = xxOf(run({ 'ir.A.t': '28', 'ir.A.meas.r0.r60': '4500' }, fx(null)));
  assert.equal(f.length, 1);
  assert.equal(f[0].item.startsWith('R60@20 so với xuất xưởng'), true);
  assert.equal(f[0].dev, ctx.Common.fmt(Math.round((r20 / 10000 - 1) * 1000) / 10, 1));
  assert.equal(f[0].status, 'warn');
  assert.match(f[0].meas, /MΩ @20 °C \(đo 4500 MΩ @28,0 °C\)/);
  assert.match(f[0].ref, /10000 MΩ @20 °C \(XX, coi như đo ở 20 °C\)/);
  assert.match(f[0].note, /coi R60 XX ở 20 °C/);
  // 8000 MΩ @28 °C ≈ 11029 MΩ @20 °C: cao hơn XX → đạt (so trực tiếp sẽ là −20 %)
  assert.equal(xxOf(run({ 'ir.A.t': '28', 'ir.A.meas.r0.r60': '8000' }, fx(null)))[0].status, 'pass');
  // chưa nhập nhiệt độ hiện trường: chưa quy đổi được → so trực tiếp, ghi rõ
  const g = xxOf(run({ 'ir.A.meas.r0.r60': '6000' }, fx(20)))[0];
  assert.equal(g.status, 'warn');
  assert.match(g.note, /Thiếu nhiệt độ đo hiện trường → so trực tiếp/);
});

test('không có R60 XX hoặc máy khác → không có dòng so xuất xưởng', () => {
  assert.equal(xxOf(run({ 'ir.B.t': '20', 'ir.B.meas.r0.r60': '8000' }, fx(20))).length, 0);
  assert.equal(xxOf(run({ 'ir.A.t': '20', 'ir.A.meas.r0.r60': '8000' }, null)).length, 0);
});
