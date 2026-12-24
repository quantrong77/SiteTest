// Đánh giá xu hướng theo thiết bị (X46): nhóm hạng mục/chuỗi, khung thời gian, mức đánh giá. Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const W = load(['js/domain/trend-forecast.js', 'js/domain/trend-eval.js']);
const E = W.TrendEval;
const J = x => JSON.parse(JSON.stringify(x));
const L = { IR_DROP: 30, WINDING_TGD_RISE: 30, WINDING_C_DEV: 5 };
const row = (o) => Object.assign({ item: 'IR', param: 'R60', config: 'HV-LV+E', tap: '', phase: '', serial_no: 'GIA-001', unit: 'MΩ', cmp_basis: 'norm', base_value: 1000, base_date: '2015-01-10', base_kind: 'FAT', baseline_reset: false }, o);
const ir = (vals, o) => vals.map((v, i) => row(Object.assign({ test_date: `${2015 + i}-01-10`, value_cmp: v, change_pct: (v - 1000) / 10 }, o)));

test('tên hạng mục mọi loại thiết bị; mã lạ hiện nguyên mã', () => {
  ['IR', 'MC_RC', 'TI_TGD', 'TU_RATIO', 'KH_IMP', 'DCL_RC', 'CSV_LEAK', 'KK_DCR'].forEach(c => assert.ok(E.itemLabel(c) && E.itemLabel(c) !== c, c));
  assert.equal(E.itemLabel('XYZ'), 'XYZ');
  assert.equal(E.seriesLabel({ param: 'R60', config: 'HV-E', tap: '9b' }), 'R60″ · HV-E · nấc 9b');
});

test('catalog: gom hạng mục → chuỗi, đếm lần đo khác ngày, bỏ dòng không có số', () => {
  const rows = [...ir([1000, 990, 980]), ...ir([500, 495], { config: 'LV-E' }), row({ item: 'DCR', param: 'R', config: 'AB', tap: '10', test_date: '2016-01-10', value_cmp: 0.5 }),
    row({ item: 'DCR', param: 'R', config: 'AB', tap: '2', test_date: '2016-01-10', value_cmp: 0.4 }), row({ item: 'VISUAL', param: 'OK', test_date: '2016-01-10', value_cmp: null })];
  const c = J(E.catalog(rows));
  assert.deepEqual(c.map(x => x.item), ['IR', 'DCR']);
  assert.equal(c[0].n, 3);
  assert.deepEqual(c[0].series.map(s => [s.config, s.n, s.from, s.to, s.limited]), [['HV-LV+E', 3, '2015-01-10', '2017-01-10', true], ['LV-E', 2, '2015-01-10', '2016-01-10', true]]);
  assert.deepEqual(c[1].series.map(s => s.tap), ['2', '10']);
});

test('khung thời gian: tất cả / n năm tính từ lần đo mới nhất / tùy chọn / từ mốc khởi đầu từng đường', () => {
  assert.equal(E.range({ kind: 'all' }).from, null);
  const y3 = E.range({ kind: 'years', years: 3 }, '2024-06-30');
  assert.equal(y3.from, '2021-06-30');
  const cu = E.range({ kind: 'custom', from: '2018-01-01', to: '2020-12-31' });
  assert.equal(cu.label, '01/01/2018 – 31/12/2020');
  assert.ok(E.inRange({ test_date: '2019-05-01' }, cu));
  assert.ok(!E.inRange({ test_date: '2021-01-01' }, cu));
  const b = E.range({ kind: 'base' });
  assert.ok(!E.inRange({ test_date: '2018-01-01', base_date: '2019-01-01' }, b));
  assert.ok(E.inRange({ test_date: '2019-01-01', base_date: '2019-01-01' }, b));
});

test('mức đánh giá: ổn định, có xu hướng, dự báo chạm ngưỡng (chỉ khi bật dự báo), đã vượt ngưỡng, chưa đủ số liệu', () => {
  const stable = J(E.evaluate(ir([1000, 1010, 995, 1005, 998, 1003]), { fcYears: 3, limits: L }))[0];
  assert.equal(stable.level, 'stable');
  const down = ir([1000, 950, 900, 860, 820, 780]);
  const on = J(E.evaluate(down, { fcYears: 3, limits: L }))[0];
  assert.equal(on.level, 'predicted');
  assert.equal(on.dir, 'decreasing');
  assert.ok(on.ratePerYear < 0);
  const off = J(E.evaluate(down, { fcYears: 0, limits: L }))[0];
  assert.equal(off.level, 'trend');
  const ex = J(E.evaluate(ir([1000, 900, 800, 700, 650]), { fcYears: 0, limits: L }))[0];
  assert.equal(ex.level, 'exceeded');
  assert.equal(J(E.evaluate(ir([1000, 990]), { fcYears: 3, limits: L }))[0].level, 'insufficient');
  // chưa có ngưỡng xu hướng trong QĐ 1901: chỉ tham khảo (vẫn ghi hướng tăng)
  const mc = J(E.evaluate(ir([40, 42, 44, 46, 48, 50], { item: 'MC_RC', param: 'R', base_value: 40 }), { fcYears: 3, limits: L }))[0];
  assert.equal(mc.level, 'ref');
  assert.equal(mc.dir, 'increasing');
  assert.equal(mc.limited, false);
});

test('khung thời gian cắt đường; thay đổi so với lần trước; tách đường theo máy · pha; bảng xếp theo mức', () => {
  const rows = [...ir([1000, 1000, 1000, 900, 800, 700], { phase: 'A' }), ...ir([1000, 1001, 999, 1000, 1002, 1000], { phase: 'B' })];
  const ev = J(E.evaluate(rows, { range: E.range({ kind: 'years', years: 2 }, '2020-01-10'), fcYears: 0, limits: L }));
  assert.deepEqual(ev.map(e => [e.line, e.n, e.nOut]), [['GIA-001 · pha A', 3, 3], ['GIA-001 · pha B', 3, 3]]);
  assert.ok(Math.abs(ev[0].changePrev - (-12.5)) < 1e-9);
  assert.equal(E.worstLevel(ev), 'exceeded');
  const t = J(E.table([{ item: 'IR', label: 'Điện trở cách điện', series: { key: 'k', label: 'R60″', unit: 'MΩ' } }], { k: ev }));
  assert.deepEqual(t.map(x => x.e.line), ['GIA-001 · pha A', 'GIA-001 · pha B']);
});

test('khung từ mốc khởi đầu: lấy mốc theo lần đo mới nhất của đường (sau sửa chữa bỏ các lần trước)', () => {
  const rows = ir([1000, 950, 900, 990, 980, 970]).map((r, i) => Object.assign(r, i >= 3 ? { base_value: 990, base_date: '2018-01-10', baseline_reset: i === 3 } : {}));
  const rg = E.range({ kind: 'base' });
  assert.deepEqual(J(E.windowRows(rows, rg)).map(r => r.test_date), ['2018-01-10', '2019-01-10', '2020-01-10']);
  const e = J(E.evaluate(rows, { range: rg, fcYears: 0, limits: L }))[0];
  assert.equal(e.n, 3); assert.equal(e.nOut, 3); assert.equal(e.reset, '2018-01-10');
});

const L2 = Object.assign({}, L, { TI_DCR_DEV: 5, TU_DCR_DEV: 5, TU_C_DEV: 5, BUSHING_C1_DEV: 5, BUSHING_TGD_RISE_FAIL: 100, BUSHING_TGD_RISE_WARN: 70, CSV_IR_RES_X: 4, DCR_DEV: 2, KH_IMP_PHASE: 2, MC_RC_PHASE: 50 });

test('ngưỡng xu hướng ngoài MBA (đã duyệt): TI/TU R một chiều ±5 %, CSV ≤ 4 lần khởi đầu; MBA giữ nguyên', () => {
  assert.deepEqual(J(E.limitsFor('TI_DCR', 'R', 2, L2)).map(l => [l.dir, +l.value.toFixed(3)]), [['down', 1.9], ['up', 2.1]]);
  assert.deepEqual(J(E.limitsFor('CSV_LEAK', 'I_RES', 50, L2)).map(l => [l.dir, l.pct, l.value]), [['up', 300, 200]]);
  assert.deepEqual(J(E.limitsFor('IR', 'R60', 1000, L2)), J(W.TrendForecast.limitsFor('IR', 'R60', 1000, L2)));
  assert.equal(E.limitsFor('MC_RC', 'R', 40, L2).length, 0);
  assert.equal(E.sourceOf('TU_TGD', 'C'), 'Điều 11');
  const ti = J(E.evaluate(ir([2, 2.02, 2.05, 2.08, 2.12], { item: 'TI_DCR', param: 'R', base_value: 2, unit: 'Ω' }), { fcYears: 0, limits: L2 }))[0];
  assert.equal(ti.level, 'exceeded');
});

test('kháng dầu: R60 giảm > 30 % và tgδ sứ tăng 70–100 % là "Cần xem xét"; tgδ sứ tăng > 100 % là vượt ngưỡng', () => {
  const kir = J(E.evaluate(ir([1000, 900, 800, 650], { item: 'KH_IR', config: 'W-E' }), { fcYears: 0, limits: L2 }))[0];
  assert.equal(kir.level, 'review');
  const tg = v => J(E.evaluate(ir([0.3, 0.35, 0.4, v], { item: 'KH_BUSHING', param: 'TGD1', config: 'C1', base_value: 0.3 }), { fcYears: 0, limits: L2 }))[0].level;
  assert.equal(tg(0.54), 'review');
  assert.equal(tg(0.65), 'exceeded');
  // sứ MBA: cùng mức theo Điều 38
  const tgM = v => J(E.evaluate(ir([0.3, 0.35, 0.4, v], { item: 'BUSHING', param: 'TGD1', config: 'C1', base_value: 0.3 }), { fcYears: 0, limits: L2 }))[0].level;
  assert.equal(tgM(0.54), 'review');
  assert.equal(tgM(0.65), 'exceeded');
});

test('đang so với gì: xuất xưởng, sau lắp đặt, sau sửa chữa, lần đo xa nhất, chưa có số liệu', () => {
  const info = o => J(E.evaluate(ir([1000, 990, 980], o), { limits: L2 }))[0].baseInfo;
  assert.equal(info({}).kind, 'fat');
  assert.match(info({ base_kind: 'SAT' }).text, /^Sau lắp đặt 10\/01\/2015/);
  assert.equal(info({ base_kind: 'PERIODIC' }).kind, 'earliest');
  assert.match(info({ base_kind: 'PERIODIC' }).text, /chưa có số liệu xuất xưởng/);
  assert.equal(info({ base_value: null }).kind, 'none');
  assert.equal(J(E.evaluate(ir([1000]), { limits: L2 }))[0].baseInfo.kind, 'single');
});

test('so sánh giữa các pha: R một chiều MBA (max − min)/TB ≤ 2 %; kháng dầu sơ đồ "AN/BN/CN" gộp một chuỗi; MC (max − min)/min ≤ 50 %', () => {
  const rows = ['A', 'B', 'C'].flatMap((ph, k) => ir([100, 100 + k * 1.5], { item: 'DCR', param: 'R', config: 'HV', phase: ph, base_value: 100, unit: 'mΩ' }));
  const ev = J(E.evaluate(rows, { limits: L2 }));
  const pc = ev[0].phaseCmp;
  assert.equal(pc.date, '2016-01-10');
  assert.ok(Math.abs(pc.spread - 3 / 101.5 * 100) < 1e-9);
  assert.equal(pc.status, 'fail'); assert.equal(pc.limit, 2); assert.equal(pc.src, 'Điều 9 mục 7');
  assert.ok(ev[2].phaseCmp.dev > 0);
  const kh = ['A', 'B', 'C'].flatMap(ph => ir([10, 10.1], { item: 'KH_DCR', param: 'R', config: ph + 'N', phase: ph, base_value: 10 }));
  assert.equal(new Set(kh.map(E.seriesKey)).size, 1);
  assert.equal(J(E.catalog(kh))[0].series[0].label, 'R · N');
  assert.equal(J(E.evaluate(kh, { limits: L2 }))[0].phaseCmp.status, 'pass');
  const mc = ['A', 'B', 'C'].flatMap((ph, k) => ir([40 + k * 25], { item: 'MC_RC', param: 'R', config: 'B1', phase: ph, base_value: 40 }));
  const m = J(E.evaluate(mc, { limits: L2 }))[0].phaseCmp;
  assert.equal(m.how, 'min'); assert.equal(m.spread, 125); assert.equal(m.status, 'fail');
  const rt = ['A', 'B', 'C'].flatMap((ph, k) => ir([1.706 * (1 + k * 0.004)], { item: 'RATIO', param: 'K', config: 'HV/MV', tap: '1', phase: ph }));
  assert.equal(J(E.evaluate(rt, { limits: Object.assign({ RATIO_DEV: 0.5 }, L2) }))[0].phaseCmp.status, 'fail');
  // không có tiêu chí giữa các pha: tham khảo
  const ti = ['A', 'B'].flatMap((ph, k) => ir([1 + k * 0.1], { item: 'TI_TGD', param: 'TGD', phase: ph, serial_no: 'TI-' + ph }));
  assert.equal(J(E.evaluate(ti, { limits: L2 }))[0].phaseCmp.status, 'info');
});

test('số năm dự báo theo chu kỳ thí nghiệm định kỳ ngắn nhất của hạng mục (ma trận giả)', () => {
  const M = { CSV: { leak: ['SAT', 'Y1', 'P1', 'P3', 'P6'], ref: ['SAT'] }, TI: { ratio: ['SAT', 'Y1', 'P6'], dcr: ['SAT', 'P3', 'P6'] } };
  const y = (item) => E.cycleYears(item, c => M[c] || null);
  assert.equal(y('CSV_LEAK').years, 1);
  assert.equal(y('TI_RATIO').years, 6);
  assert.equal(y('TI_DCR').years, 3);
  assert.equal(y('CSV_REF').years, 3);
  assert.equal(y('CSV_REF').cycle, null);
  assert.equal(y('IR').years, 3);
  assert.equal(y('IR').type, 'MBA');
  assert.equal(y('MC_RC').years, 3);
  assert.equal(E.cycleYears('TU_TGD').years, 3);
});
