// C107 GĐ 0.3: khối dùng chung Lõi TI (js/domain/blocks/ct-core.js) — dùng cho BCT của MBA, TI độc lập, BCT của kháng.
// BCT của MBA giữ nguyên kết quả: xem ảnh chụp test/snapshots (evaluate.json, to-rows.json). Ở đây test phần tham số hóa.
// Số liệu giả, không phải số đo thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');

const ids = gs => Array.from(gs, g => g.id);
const colKeys = g => Array.from(g.cols, c => c.k);

test('Bố trí cột theo loại: TI A, B, C; kháng 3 pha rời A, B, C + N từng máy; kháng 3 pha chung A, B, C, N', () => {
  const { CtCore: C } = load(CORE);
  const make = (phases, prefix = 'ti') => C.grids({ prefix, phases, cores: 3, labelKey: k => `lbl_${k}` });
  const ti = make(C.LAYOUTS.ti);
  assert.deepEqual(ids(ti), ['ti.ir', 'ti.ratio', 'ti.dcr', 'ti.ex.A', 'ti.ex.B', 'ti.ex.C']);
  assert.deepEqual(colKeys(ti[0]), ['A', 'B', 'C']);
  assert.deepEqual(colKeys(ti[1]), ['A', 'Ae', 'B', 'Be', 'C', 'Ce']);
  const bank = make(C.LAYOUTS.bank1p, 'kh');
  assert.deepEqual(colKeys(bank[0]), ['A', 'B', 'C', 'NA', 'NB', 'NC']);
  assert.equal(bank[0].cols[3].label, 'Pha N máy A');
  assert.ok(ids(bank).includes('kh.ex.NC'));
  assert.deepEqual(colKeys(make(C.LAYOUTS.threePhase, 'kh')[0]), ['A', 'B', 'C', 'N']);
  assert.equal(C.unitOf('NB'), 'B');
  assert.equal(C.unitOf('N'), 'N');
});

test('Đầu phân dòng theo từng cuộn (TI theo nameplate); mặc định như template BCT của MBA', () => {
  const { CtCore: C } = load(CORE);
  const ti = C.grids({ prefix: 'ti', phases: ['A', 'B', 'C'], cores: 2, labelKey: k => k, tapsOf: w => (w === 1 ? [2, 3] : [4]) });
  assert.deepEqual(Array.from(ti[1].rows, r => r.k), ['w1s2', 'w1s3', 'w2s4']);
  assert.deepEqual(Array.from(C.tapRows(3, 1), r => r.k), ['w1s2', 'w1s3', 'w1s4', 'w1s5', 'w2s2', 'w2s3', 'w2s4', 'w2s5', 'w3s2']);
});

test('Giới hạn sai số tỷ số theo cấp chính xác', () => {
  const { CtCore: C } = load(CORE);
  assert.equal(C.classLimit('0,2'), 0.2);
  assert.equal(C.classLimit('0.5S'), 0.5);
  assert.equal(C.classLimit('5P20'), 1);
  assert.equal(C.classLimit('10P'), 3);
  assert.ok(Number.isNaN(C.classLimit('PX')));
  assert.ok(Number.isNaN(C.classLimit('')));
});

// Đánh giá một bộ TI giả: tham chiếu R75 = 10 Ω, tỷ số 800
function run(values, opts = {}) {
  const { CtCore: C } = load(CORE);
  const g = C.grids({ prefix: 'ti', phases: ['A', 'B', 'C'], cores: 1, labelKey: k => k, tapsOf: () => [2] });
  const found = [], calc = {};
  const val = k => (k in values ? Number(values[k]) : NaN), txt = k => (k in values ? String(values[k]) : '');
  C.evaluate({ val, txt, add: f => found.push(Object.assign({ status: 'info' }, f)), calc }, Object.assign({
    prefix: 'ti', sec: 'ti', basis: 'QĐ 1901 Điều 10', phases: ['A', 'B', 'C'],
    grids: { ir: g[0], ratio: g[1], dcr: g[2] },
    items: { ir: 'R cách điện thứ cấp', ratio: 'Tỷ số biến', dcr: 'R một chiều thứ cấp' },
    where: ph => `pha ${ph}`, termOf: row => `${row.w}S1-${row.w}S${row.s}`, serialOf: ph => `SN-${ph}`,
    refOf: () => ({ ratio: 800, ratioText: '800/1', err: 0, r75: 10 }),
    irMin: () => ({ min: 200, text: '≥ 200 MΩ' }), ratioLimit: () => 0.5, tDcr: 75, dcrMaxDev: 5,
  }, opts));
  return { found, calc };
}

test('TI: R một chiều lệch tham chiếu ≤5 % (4,9 % và 5 % đạt, 5,1 % không đạt)', () => {
  const st = r => run({ 'ti.dcr.w1s2.A': r }).found.find(f => f.item === 'R một chiều thứ cấp').status;
  assert.equal(st(10.49), 'pass');
  assert.equal(st(10.5), 'pass');
  assert.equal(st(10.51), 'fail');
});

test('TI: thiếu tham chiếu → không báo đạt (lưu làm giá trị khởi đầu); thiếu nhiệt độ → thiếu dữ liệu', () => {
  const f = run({ 'ti.dcr.w1s2.A': 10 }, { refOf: () => null }).found[0];
  assert.equal(f.status, 'info');
  assert.match(f.note, /giá trị khởi đầu/);
  assert.equal(run({ 'ti.dcr.w1s2.A': 10 }, { tDcr: NaN }).found[0].status, 'missing');
});

test('TI: sai số tỷ số theo giới hạn; R cách điện theo giới hạn truyền vào', () => {
  const { found, calc } = run({ 'ti.ratio.w1s2.A': 803, 'ti.ratio.w1s2.B': 805, 'ti.ir.w1.A': 199, 'ti.ir.w1.B': '> 2000' });
  const by = (item, ph) => found.find(f => f.item === item && f.loc.includes(`pha ${ph}`));
  assert.equal(by('Tỷ số biến', 'A').status, 'pass'); // +0,375 % — mặc định (TI chân sứ MBA) giữ (Kđo − Kđm) / Kđm
  assert.equal(by('Tỷ số biến', 'B').status, 'fail'); // +0,625 %
  assert.equal(calc['ti.ratio.w1s2.Ae'], '0,375');
  // TI (iecErr): IEC 61869-2 (Kđm / Kđo − 1) × 100 = 800 / 803 − 1
  assert.equal(run({ 'ti.ratio.w1s2.A': 803 }, { iecErr: true }).calc['ti.ratio.w1s2.Ae'], '-0,374');
  assert.equal(by('R cách điện thứ cấp', 'A').status, 'fail');
  assert.equal(by('R cách điện thứ cấp', 'B').status, 'pass');
  // không có giới hạn (cấp PX): chỉ tham khảo
  assert.equal(run({ 'ti.ratio.w1s2.A': 900 }, { ratioLimit: () => NaN }).found[0].status, 'info');
});
