'use strict';
// Tỷ số biến định mức từng nấc tính từ dải điều chỉnh điện áp (MbaTapRange) — số liệu giả theo dạng ghi của test report
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const near = (a, b, eps = 5e-5) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('MBA 3 pha tự ngẫu YNa0d11: "225 ± 8 × 1.25%" / 115 / 23 → HV:MV, HV:LV theo nấc, MV:LV không đổi', () => {
  const { MbaTapRange: T } = load(CORE);
  const R = T.fromSpecs({ tapRange: { HV: '225 ± 8 × 1.25% (202.5 - 247.5)', MV: '115 (Cố định)', LV: '23 (Cố định)' }, vector: 'YNa0d11' });
  assert.equal(R.source, 'XX'); assert.equal(T.tapCount(R), 17);
  near(T.ratio(R, 'HV:MV', '1'), 247.5 / 115);
  near(T.ratio(R, 'HV:MV', '9a'), 225 / 115);
  near(T.ratio(R, 'HV:MV', '17'), 202.5 / 115);
  near(T.ratio(R, 'HV:LV', '1'), 247.5 / Math.sqrt(3) / 23); // 6,2128
  near(T.ratio(R, 'MV:LV'), 115 / Math.sqrt(3) / 23); // 2,8868
  assert.ok(Number.isNaN(T.ratio(R, 'HV:MV', '18')), 'nấc ngoài dải: không có định mức');
});

test('tổ 3 máy 1 pha: điện áp ghi "500/√3 ± 8x1.25%" là điện áp cuộn, LV 35 kV tam giác', () => {
  const { MbaTapRange: T } = load(CORE);
  const R = T.fromSpecs({ voltage: { HV: '500/√3 ± 8x1.25%', MV: '225/√3', LV: '35' }, vector: 'YNa0d11' });
  near(T.ratio(R, 'HV:MV', '1'), 2.4444, 1e-4);
  near(T.ratio(R, 'MV:LV'), 3.7115, 1e-4);
  near(T.ratio(R, 'HV:LV', '9b'), 500 / Math.sqrt(3) / 35);
});

test('nhập tay ở mục 8: số nấc ±N hoặc +N/-M, bước %; OLTC ở cuộn trung áp; MBA hai cuộn dây YNd11', () => {
  const { MbaTapRange: T } = load(CORE);
  const R = T.fromInput({ hv: '225', steps: '8', step: '1,25', mv: '115', lv: '23' }, 'YNa0d11', 'HV');
  assert.equal(R.source, 'input');
  near(T.ratio(R, 'HV:MV', '1'), 247.5 / 115);
  const A = T.fromInput({ hv: '110', steps: '+10/-6', step: '1.5', mv: '', lv: '22' }, 'YNd11', 'HV');
  assert.equal(T.tapCount(A), 17);
  near(T.ratio(A, 'HV:LV', '1'), 110 * 1.15 / Math.sqrt(3) / 22);
  near(T.ratio(A, 'HV:LV', '17'), 110 * 0.91 / Math.sqrt(3) / 22);
  const M = T.fromInput({ hv: '220', steps: '9', step: '1.78', mv: '121', lv: '11' }, 'YNyn0d11', 'MV');
  near(T.ratio(M, 'HV:MV', '1'), 220 / (121 * (1 + 9 * 0.0178)));
  near(T.ratio(M, 'HV:LV'), 220 / Math.sqrt(3) / 11);
  assert.equal(T.fromInput({ hv: '225', steps: '', step: '1.25', mv: '115', lv: '23' }, '', 'HV'), null, 'thiếu số nấc: không tính');
});

test('đánh giá: không có file XX, nhập dải điều chỉnh ở mục 8 → ΔK so tỷ số định mức từng nấc', () => {
  const ctx = load(CORE);
  const T = ctx.EquipmentTypes.get('MBA');
  const cfg = Object.assign(T.defaultCfg(), { template: '110', layout: '110', topology: 'threePhase', tapRange: { hv: '225', steps: '8', step: '1.25', mv: '115', lv: '23' } });
  const schema = T.buildSchema(cfg);
  const hm = ctx.Common.findGrid(schema, 'ratio.hm'), hl = ctx.Common.findGrid(schema, 'ratio.hl'), ml = ctx.Common.findGrid(schema, 'ratio.ml');
  const r1 = hm.rows.find(r => String(r.tap) === '1'), h1 = hl.rows.find(r => String(r.tap) === '1');
  const v = { 'meta.serial': 'SN-GIA', 'meta.vector': 'YNa0d11', [`ratio.hm.${r1.k}.A`]: '2.1544', [`ratio.hl.${h1.k}.A`]: '6.2190', [`ratio.ml.${ml.rows[0].k}.A`]: '2.8900' };
  const res = T.evaluate({ type: 'MBA', v, cfg, sum: { tick: {}, ev: {} }, att: {} }, null, schema);
  const dev = k => Number(String(res.calc[k]).replace(',', '.'));
  near(dev(`ratio.hm.${r1.k}.dA`), (2.1544 / (247.5 / 115) - 1) * 100, 1e-3);
  near(dev(`ratio.hl.${h1.k}.dA`), (6.2190 / (247.5 / Math.sqrt(3) / 23) - 1) * 100, 1e-3);
  near(dev(`ratio.ml.${ml.rows[0].k}.dA`), (2.89 / (115 / Math.sqrt(3) / 23) - 1) * 100, 1e-3);
});

test('MBA 3 pha: cấu hình cũ "Tổ 3 pha đã đấu tam giác" (lvMode delta) không nhân √3 tỷ số HV:LV, MV:LV; tổ 3 máy 1 pha vẫn nhân', () => {
  const ctx = load(CORE);
  const T = ctx.EquipmentTypes.get('MBA');
  const cfg = Object.assign(T.defaultCfg(), { template: 'custom', layout: '110', topology: 'threePhase', lvMode: 'delta', tapRange: { hv: '225', steps: '8', step: '1.25', mv: '115', lv: '23' } });
  const schema = T.buildSchema(cfg);
  const hl = ctx.Common.findGrid(schema, 'ratio.hl'), ml = ctx.Common.findGrid(schema, 'ratio.ml');
  const h1 = hl.rows.find(r => String(r.tap) === '1');
  const v = { 'meta.serial': 'SN-GIA', 'meta.vector': 'YNaOd11', [`ratio.hl.${h1.k}.A`]: '6.2190', [`ratio.ml.${ml.rows[0].k}.A`]: '2.8900' };
  const res = T.evaluate({ type: 'MBA', v, cfg, sum: { tick: {}, ev: {} }, att: {} }, null, schema);
  const dev = k => Number(String(res.calc[k]).replace(',', '.'));
  near(dev(`ratio.hl.${h1.k}.dA`), (6.2190 / (247.5 / Math.sqrt(3) / 23) - 1) * 100, 1e-3);
  near(dev(`ratio.ml.${ml.rows[0].k}.dA`), (2.89 / (115 / Math.sqrt(3) / 23) - 1) * 100, 1e-3);
  const S = ctx.Schema;
  assert.equal(S.lvBankDelta(cfg), false);
  assert.equal(S.lvBankDelta({ template: '3P', topology: 'bank1p', lvMode: 'delta' }), true);
  assert.equal(S.lvBankDelta({ template: '3P', topology: 'bank1p', lvMode: 'unit' }), false);
});

test('lựa chọn OLTC trung áp còn sót khi đổi về mẫu theo pha / chung 3 pha: tỷ số định mức vẫn theo nấc cuộn cao áp', () => {
  const ctx = load(CORE), T = ctx.EquipmentTypes.get('MBA'), S = ctx.Schema;
  const run = (template, topology, oltcWinding) => {
    const cfg = Object.assign(T.defaultCfg(), { template, topology, oltcWinding, tapRange: { hv: '225', steps: '8', step: '1.25', mv: '115', lv: '23' } });
    const schema = T.buildSchema(cfg), v = { 'meta.serial': 'SN-GIA', 'meta.vector': 'YNa0d11' };
    ['ratio.hm', 'ratio.hl'].forEach(id => { v[`${id}.${ctx.Common.findGrid(schema, id).rows[0].k}.A`] = '2.1544'; });
    return T.evaluate({ type: 'MBA', v, cfg, sum: { tick: {}, ev: {} }, att: {} }, null, schema).calc;
  };
  for (const [t, topo] of [['A', 'single1p'], ['3P', 'bank1p']]) assert.deepEqual(run(t, topo, 'MV'), run(t, topo, 'HV'), t);
  assert.equal(S.oltcSide({ template: '110', oltcWinding: 'MV' }), 'MV');
  assert.equal(S.oltcSide({ template: 'custom', layout: '110', oltcWinding: 'MV' }), 'MV');
  assert.equal(S.oltcSide({ template: '3P', oltcWinding: 'MV' }), 'HV');
  for (const l of ['1P', '3P', '110']) assert.equal(S.layoutForTopology(S.topologyOf(l)), l);
});
