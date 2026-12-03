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

test('nạp Excel → thẻ phép đo: mỗi hàng "Lần đo" một thẻ theo pha · cặp cuộn · nấc, kèm Uk thí nghiệm và Uk xuất xưởng', () => {
  const p = MbaScXlsx.parse([sheet]);
  const cards = J(MbaScXlsx.cards(p, { testCase: 'new' }));
  assert.equal(cards.length, 4);
  const a = cards[0];
  assert.equal(a.src, 'xls');
  assert.deepEqual([a.phase, a.pair, a.tap, a.ukPct, a.factoryUkPct, a.testVoltage, a.testCurrentA, a.ratedVoltageKV, a.ratedCurrentA, a.tapRole],
    ['A', 'HV-MV', '1', '13,8', '13,6', '37,42', '0,8', '300', '945', 'main']);
  assert.equal(cards[2].tap, '');
  assert.equal(cards[3].factoryUkPct, '13');
  // thẻ là số liệu đánh giá: Uk đọc sẵn được dùng, sửa một thẻ không đổi thẻ khác
  const rows = cards.map((c, i) => Object.assign({ id: `r${i}` }, c));
  const st = stateOf({ shortCircuit: { rows }, scXls: Object.assign({ use: true, cards: true }, p) });
  assert.equal(Appendix.scSource(st), null, 'Excel đã thành thẻ phép đo → không đánh giá trùng bảng Excel');
  rows[0].ukPct = '15,5';
  const res = Appendix.shortCircuitResults(st, null);
  assert.deepEqual(res.map(r => r.ukPct), [15.5, 43.5, 27.3, 14.3]);
  assert.ok(Math.abs(res[0].deltaUkPct - (15.5 - 13.6) / 13.6 * 100) < 1e-9);
  assert.ok(Math.abs(res[1].deltaUkPct - (43.5 - 43.2) / 43.2 * 100) < 1e-9);
  assert.equal(res[1].refUkSrc, 'xuất xưởng, file Excel');
  rows[1].factoryUkPct = '44';
  assert.equal(Appendix.shortCircuitResults(st, null)[1].refUkSrc, 'xuất xưởng, nhập tay');
  // để trống Uk thí nghiệm → tính từ U, I
  rows[0].ukPct = '';
  assert.ok(Math.abs(Appendix.shortCircuitResults(st, null)[0].ukPct - 37.42 / 300000 * 945 / 0.8 * 100) < 1e-9);
});

test('Uk xuất xưởng sửa theo từng ô: phụ lục không ghi pha / nấc (cùng khóa pha|cặp|nấc) vẫn chỉ đổi ô được sửa', () => {
  // ba bảng (ba pha) không nhận được pha, mỗi bảng hai cột không ghi nấc → mọi ô cùng khóa "-|HV-MV|-"
  const tables = [0, 1, 2].map(ti => ({ ti, title: 'HV-MV', pair: 'HV-MV', cols: [0, 1].map(c => ({ c, tap: '', zk: 13.7 + ti / 10 + c / 100 })) }));
  const d = { use: true, tables, ukRef: { '-|HV-MV|-': '13,6' }, edits: { [Appendix.scEditKey(tables[1], tables[1].cols[0], 'ukxx')]: '14' } };
  const uk = Appendix.scDocUkResults(stateOf({ scDoc: d }), null);
  assert.deepEqual(J(uk.rows.map(r => r.ref)), [13.6, 13.6, 14, 13.6, 13.6, 13.6]);
  assert.equal(uk.rows[2].refSrc, 'xuất xưởng, nhập tay');
  assert.deepEqual(J(uk.rows.map(r => [r.ti, r.c])), [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]]);
  // không ghi ô Uk xuất xưởng vào file phụ lục (không có hàng tương ứng)
  assert.deepEqual(J(Appendix.scDocWrites(d)), []);
});

test('nạp Excel trước rồi nạp phụ lục Word: bảng phụ lục vẫn lấy Uk xuất xưởng của Excel; có thẻ từ Excel thì không đánh giá trùng', () => {
  const p = MbaScXlsx.parse([sheet]);
  const word = { use: true, tables: [{ ti: 0, phase: 'A', title: 'HV-MV', pair: 'HV-MV', cols: [{ c: 1, tap: '1', zk: 13.8 }] }] };
  const xls = Object.assign({ use: true, cards: true }, p, { ukRef: { 'A|HV-MV|1': '13.6' } });
  const st = stateOf({ scDoc: word, scXls: xls });
  const r = Appendix.scDocUkResults(st, null).rows[0];
  assert.equal(r.ref, 13.6);
  assert.equal(r.refSrc, 'xuất xưởng, file Excel');
  assert.ok(Math.abs(r.dev - (13.8 - 13.6) / 13.6 * 100) < 1e-9);
  // có thẻ phép đo từ Excel: dòng đánh giá theo thẻ, bảng phụ lục Word không sinh dòng đánh giá trùng
  st.att.shortCircuit = { rows: J(MbaScXlsx.cards(p)).map((c, i) => Object.assign({ id: `r${i}` }, c)) };
  const items = Appendix.shortCircuitFindings(st, null).map(f => f.item);
  assert.ok(!items.some(i => /phụ lục Word/.test(i)));
  assert.ok(items.includes('Trở kháng ngắn mạch Uk so với xuất xưởng'));
});

test('thẻ từ Excel (dòng thử nhỏ, I < 25 % In): vẫn tính độ lệch Uk giữa các pha; vượt ngưỡng → Không đạt, trong ngưỡng → Cần xem xét', () => {
  const rows = ['A', 'B', 'C'].map((ph, i) => ({ id: ph, src: 'xls', pair: 'HV-MV', tap: '1', phase: ph, frequencyHz: '50', ratedFrequencyHz: '50',
    ratedVoltageKV: '300', ratedCurrentA: '945', testVoltage: '37', testCurrentA: '0,8', ukPct: ['13,8', '13,75', '13,7'][i], factoryUkPct: '13,6' }));
  const st = stateOf({ shortCircuit: { rows } });
  let res = Appendix.shortCircuitResults(st, null);
  assert.ok(res[0].phaseDeltaPct > 0 && res[0].phaseDeltaPct < 1);
  assert.equal(res[0].phaseStatus, 'warn');
  assert.equal(res[0].ukStatus, 'warn');
  const ph = Appendix.shortCircuitFindings(st, null).find(f => f.item === 'Độ lệch Uk giữa các pha');
  assert.match(ph.meas, /%$/);
  assert.match(ph.note, /A: 13,800 %; B: 13,750 %; C: 13,700 %/);
  rows[0].ukPct = '15';
  res = Appendix.shortCircuitResults(st, null);
  assert.equal(res[0].ukStatus, 'fail');
  assert.equal(res[0].phaseStatus, 'fail');
});
