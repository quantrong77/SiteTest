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
  // không có ngưỡng (hạng mục ngoài LIMIT_RULES): chỉ còn xu hướng
  const mc = J(E.evaluate(ir([40, 42, 44, 46, 48, 50], { item: 'MC_RC', param: 'R', base_value: 40 }), { fcYears: 3, limits: L }))[0];
  assert.equal(mc.level, 'trend');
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
