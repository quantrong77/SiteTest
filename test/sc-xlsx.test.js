'use strict';
// Thí nghiệm ngắn mạch từ file Excel đơn vị (sheet "Ngắn mạch"): hàng "Lần đo" → bảng theo pha · cặp cuộn,
// hàng "Xuất xưởng" → Uk xuất xưởng (ghép theo pha + nấc + Iđm, kể cả khi nhãn cặp cuộn ghi nhầm);
// mục 13 dùng số liệu Excel khi không có phụ lục Word, ΔUk theo Điều 35. Số liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, DOMAIN } = require('./harness');
const ctx = load(DOMAIN);
const { MbaScXlsx, Appendix } = ctx;
const J = x => JSON.parse(JSON.stringify(x));

const HEAD = ['Pha', 'Số chế tạo', 'Đối tượng đo', 'S(MVA)', 'Udm(kV)', 'Zbase', 'Nguồn', 'Nhiệt độ (0C)', 'Vị trí nấc', 'Iđm \n(A)',
  'UN measured (V)', 'Imeasured\n(A)', 'Zmeas', 'Uk(%)', 'PN measured (kW)'];
const T = (ph, pair, tap, inA, u, i, uk) => [ph, `SN-${ph}`, pair, 300, 300, 300, 'Lần đo', 28, tap, inA, u, i, u / i, uk, '---'];
const X = (ph, pair, tap, inA, uk) => [ph, `SN-${ph}`, pair, '', '', '', 'Xuất xưởng', 31, tap, inA, 40, inA, '', uk, 300];
const sheet = [HEAD,
  T('A', 'HV - MV', 1, 945, 37.42, 0.8, 13.8), T('A', 'HV - LV', 1, 189, 65.4, 0.45, 43.5), T('A', 'MV - LV', '', 461.8, 12.3, 0.8, 27.3),
  X('A', 'HV - MV', 1, 945, 13.6), X('A', 'HV - MV', 1, 189, 43.2), X('A', 'MV - LV', '--', 461.8, 26.5),
  ['A', 'SN-A', 'HV - MV', '', '', '', 'sai số lần đo-xuất xưởng', '', 1, 945, 37.42, '', '', 1.4, '---'],
  T('B', 'HV - MV', '9A', 1039, 31.8, 0.8, 14.3), X('B', 'HV - MV', '9A', 1039, 13.0),
];

test('parse: bảng theo pha · cặp cuộn, Uk xuất xưởng ghép theo Iđm (nhãn HV-MV ghi nhầm cho HV-LV)', () => {
  const p = MbaScXlsx.parse([[['khác']], sheet]);
  assert.deepEqual(J(p.tables.map(t => `${t.phase} ${t.pair} ${t.cols.map(c => c.tap).join(',')}`)), ['A HV-MV 1', 'A HV-LV 1', 'A MV-LV ', 'B HV-MV 9A']);
  assert.deepEqual(JSON.parse(JSON.stringify(p.ukRef)), { 'A|HV-MV|1': 13.6, 'A|HV-LV|1': 43.2, 'A|MV-LV|-': 26.5, 'B|HV-MV|9A': 13 });
  assert.equal(p.relabeled, 1);
  assert.equal(p.tables[0].cols[0].zk, 13.8);
  assert.equal(p.tables[0].mA, false);
  assert.deepEqual(JSON.parse(JSON.stringify(p.serials)), { A: 'SN-A', B: 'SN-B' });
  assert.deepEqual(J(p.tables.map(t => t.ti)), [0, 1, 2, 3]);
  // khóa Uk trùng khóa ô "Uk xuất xưởng" của mục 13
  assert.equal(MbaScXlsx.ukKey('A', 'MV-LV', ''), Appendix.scUkKey('A', 'MV-LV', ''));
  assert.equal(MbaScXlsx.parse([[['Pha', 'x']]]).tables.length, 0);
});

const stateOf = att => ({ v: {}, cfg: { template: '3P', ps: { A: 'SN-A', B: 'SN-B' } }, att });

test('scSource: phụ lục Word ưu tiên; không có (hoặc tắt) thì dùng Excel', () => {
  const x = Object.assign({ use: true }, MbaScXlsx.parse([sheet]));
  const w = { use: true, tables: [{ ti: 0, title: 'HV-N Short(MV_N)', phase: 'A', cols: [{ c: 1, tap: '1', zk: 13.9 }] }] };
  assert.equal(Appendix.scSource(stateOf({ scXls: x })), x);
  assert.equal(Appendix.scSource(stateOf({ scXls: x, scDoc: w })), w);
  assert.equal(Appendix.scSource(stateOf({ scXls: x, scDoc: Object.assign({}, w, { use: false }) })), x);
  assert.equal(Appendix.scSource(stateOf({})), null);
});

test('Uk thí nghiệm (Excel) so với Uk xuất xưởng (Excel): ΔUk, đánh giá Điều 35; sửa Uk trong app thì tính lại', () => {
  const x = Object.assign({ use: true }, MbaScXlsx.parse([sheet]));
  x.ukRef = Object.fromEntries(Object.entries(x.ukRef).map(([k, v]) => [k, String(v)]));
  const r = Appendix.scDocUkResults(stateOf({ scXls: x }), null);
  const a = r.rows.find(z => z.phase === 'A' && z.pair === 'HV-MV');
  assert.equal(a.ref, 13.6);
  assert.ok(Math.abs(a.dev - (13.8 - 13.6) / 13.6 * 100) < 1e-9);
  assert.equal(a.status, 'pass');
  const b = r.rows.find(z => z.phase === 'B');
  assert.equal(b.status, 'fail'); // 14,3 so với 13,0 → +10 %
  x.edits = { [Appendix.scEditKey(x.tables[3], x.tables[3].cols[0], 'zk')]: '13,2' };
  assert.equal(Appendix.scDocUkResults(stateOf({ scXls: x }), null).rows.find(z => z.phase === 'B').status, 'pass');
  const f = Appendix.shortCircuitFindings(stateOf({ scXls: x }), null).filter(z => /Uk thí nghiệm/.test(z.item));
  assert.equal(f.length, 4);
});

test('scXlsBlocks: bảng mục 13 (Pha, cặp, nấc, U, I, Z, Uk TN, Uk XX, ΔUk, đánh giá) + câu căn cứ', () => {
  const x = Object.assign({ use: true }, MbaScXlsx.parse([sheet]));
  const st = stateOf({ scXls: x });
  const blocks = Appendix.scXlsBlocks(st, Appendix.scDocUkResults(st, null), s => String(s).replace('.', ','));
  assert.equal(blocks[0].type, 'table');
  assert.equal(blocks[0].rows.length, 4);
  assert.deepEqual(J(blocks[0].rows[0].slice(0, 3)), ['A', 'HV-MV', '1']);
  assert.equal(blocks[0].rows[0][7], '13,60');
  assert.equal(blocks[0].rows[0][9], 'Đạt');
  assert.equal(blocks[0].rows[3][9], 'Không đạt');
  assert.match(blocks[blocks.length - 1].text, /Điều 35/);
  assert.equal(Appendix.scXlsBlocks(stateOf({}), { rows: [] }, String).length, 0);
});
