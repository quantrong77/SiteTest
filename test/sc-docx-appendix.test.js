'use strict';
// Phụ lục thí nghiệm ngắn mạch dạng Word (mẫu MBA 3 pha rời chung BBTN): nhận dạng file, máy theo pha, thứ tự phụ lục,
// dòng "PHỤ LỤC" đổi theo số phụ lục, BBTN tách từng pha không kèm file. Số liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, DOMAIN } = require('./harness');
const { Appendix } = load(DOMAIN);
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
const L = texts => texts.map(text => ({ style: '', text }));

test('scDocSummary: tiêu đề ngắn mạch, số chế tạo từng pha', () => {
  const sum = Appendix.scDocSummary(L(['PHỤ LỤC', 'THÍ NGHIỆM NGẮN MẠCH', 'PHA A SN-GIA-A', 'HV-N', 'Utest(V)', '37,42',
    'PHA B SN-GIA-B', 'PHA C: SN-GIA-C', 'PHA A lặp lại không lấy']));
  assert.equal(sum.isSc, true);
  same(sum.phases, [{ phase: 'A', serial: 'SN-GIA-A' }, { phase: 'B', serial: 'SN-GIA-B' }, { phase: 'C', serial: 'SN-GIA-C' }]);
  same(Appendix.scDocSummary(L(['Biên bản khác', 'Pha trộn'])), { isSc: false, phases: [] });
});

test('scDocMismatch: chỉ báo pha có số chế tạo cả hai bên và khác nhau', () => {
  const phases = [{ phase: 'A', serial: 'SN-GIA-A' }, { phase: 'B', serial: 'sn-gia-b ' }, { phase: 'C', serial: 'SN-X' }];
  same(Appendix.scDocMismatch(phases, { A: 'SN-GIA-A', B: 'SN-GIA-B', C: 'SN-GIA-C' }), [{ phase: 'C', file: 'SN-X', form: 'SN-GIA-C' }]);
  same(Appendix.scDocMismatch(phases, {}), []);
  same(Appendix.scDocMismatch([{ phase: 'A', serial: '' }], { A: 'SN' }), []);
});

test('list: phụ lục ngắn mạch Word sau phụ lục dầu và ngắn mạch dựng từ số liệu, trước BCT; tắt / thiếu file thì bỏ', () => {
  const sc = { rows: [{ id: 'r', pair: 'HV-MV', testVoltage: '380', testCurrentA: '1' }] };
  const state = { att: { fra: { id: 'f' }, oil: { items: [{ id: 'o1', use: true }] }, shortCircuit: sc, scDoc: { id: 'd', use: true } } };
  const has = { fra: true, oil: new Set(['o1']), bct: true, shortCircuit: Appendix.shortCircuitHasData(sc), scDoc: true };
  const kinds = Appendix.list(state, has).map(x => x.kind);
  assert.deepEqual(kinds.slice(-2).join(), 'scDoc,bct');
  assert.ok(kinds.indexOf('oil') < kinds.indexOf('scDoc'));
  same(Appendix.list({ att: { scDoc: { id: 'd' } } }), [{ kind: 'scDoc', label: 'PHỤ LỤC' }]);
  same(Appendix.list({ att: { scDoc: { id: 'd', use: false } } }), []);
  same(Appendix.list({ att: { scDoc: { id: 'd' } } }, { scDoc: false }), []);
});

test('SC_LABEL_RE: chỉ khớp dòng "PHỤ LỤC" (có / không số), không khớp câu khác', () => {
  const re = Appendix.SC_LABEL_RE;
  assert.equal(re.exec('PHỤ LỤC ').groups.v, 'PHỤ LỤC');
  assert.equal(re.exec('PHỤ LỤC 3').groups.v, 'PHỤ LỤC 3');
  assert.equal(re.test('PHỤ LỤC THÍ NGHIỆM NGẮN MẠCH'), false);
  assert.equal(re.test('Xem phụ lục kèm theo'), false);
});

test('BBTN tách riêng từng pha từ mẫu chung 3 pha: không kèm phụ lục ngắn mạch Word (file gồm cả ba máy)', () => {
  const { load: ld, CORE } = require('./harness');
  const ctx = ld(CORE);
  const M = ctx.EquipmentTypes.get('MBA');
  const cfg3 = Object.assign(M.defaultCfg(), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const tgt = M.buildSchema(Object.assign(M.defaultCfg(), { template: 'C', topology: 'bank1p' }));
  const st = { type: 'MBA', v: { 'meta.serial': 'SN-A' }, cfg: cfg3, sum: { tick: {}, ev: {} }, att: { scDoc: { id: 'd', name: 'x.docx', use: true } } };
  const out = ctx.MbaReport.phaseState(st, M.buildSchema(cfg3), tgt, 'B');
  assert.equal(out.att.scDoc, undefined);
  assert.ok(st.att.scDoc, 'không đổi biên bản chung');
});

test('scDocTables + scZCheck: đọc bảng theo pha, I mA → A, dấu phẩy / chấm; Impedance lệch U/I quá 1 % thì đánh dấu', () => {
  const tbl = rows => ({ type: 'table', rows });
  const blocks = [
    { type: 'p', text: 'PHỤ LỤC' }, { type: 'p', text: 'PHA A SN-GIA-A' },
    tbl([['HV-N Short(MV_N) Open LV', '1', '9a', '17'], ['Utest(V)', '40,00', '32,00', '28,00'], ['I(mA)', '800,0', '800,0', '800,0'],
      ['Impedance (Ω)', '50,00', '40,20', '30,00'], ['Zk(%)', '13,8', '14,3', '15,3']]),
    { type: 'p', text: 'PHA B SN-GIA-B' },
    tbl([['MV-N Short LV Open HV', '', '', ''], ['Utest(V)', '12.00', '', ''], ['I(mA)', '800.0', '', ''], ['Impedance (Ω)', '', '', ''], ['Zk (%)', '27.3', '', '']]),
    tbl([['Bảng khác', 'x'], ['Ghi chú', 'y']]),
  ];
  const t = Appendix.scDocTables(blocks);
  same(t.map(x => [x.phase, x.serial, x.title, x.cols.length]), [['A', 'SN-GIA-A', 'HV-N Short(MV_N) Open LV', 3], ['B', 'SN-GIA-B', 'MV-N Short LV Open HV', 1]]);
  same(t[0].cols[0], { c: 1, tap: '1', u: 40, i: 0.8, z: 50, zk: 13.8 });
  same([t[0].ti, t[0].rowAt, t[0].mA], [0, { u: 1, i: 2, z: 3, zk: 4 }, true]);
  assert.equal(t[1].ti, 1, 'bảng thứ 2 (bỏ qua bảng không có U, I)');
  const k = t[0].cols.map(c => Appendix.scZCheck(c));
  same(k.map(x => x.flag), [false, false, true]); // 40/0,8 = 50 ✓; 40,2 vs 40 (+0,5 %) ✓; 30 vs 35 (−14 %) ✗
  assert.equal(Math.round(k[2].dev * 10) / 10, -14.3);
  // thiếu Z trong file nhưng có U, I: đánh dấu để nhập bổ sung
  const miss = Appendix.scZCheck(t[1].cols[0]);
  assert.equal(miss.zCalc, 15);
  assert.equal(miss.flag, true);
  assert.equal(Appendix.SC_Z_TOL, 1);
});

test('Zk phụ lục Word so với Uk Test Report (Điều 35 ±3 %) và lệch giữa các pha; nấc 9a ↔ 9 của Test Report', () => {
  same(['HV-N Short(MV_N) Open LV', 'HV-N Short LVOpen (MV', 'MV-N Short LVOpen HV', 'Ghi chú'].map(Appendix.scDocPair), ['HV-MV', 'HV-LV', 'MV-LV', null]);
  const col = (tap, zk) => ({ tap, u: 1, i: 1, z: 1, zk });
  const tables = ['A', 'B', 'C'].map((phase, i) => ({ phase, serial: `SN-${phase}`, title: 'HV-N Short(MV_N) Open LV',
    cols: [col('1', [13.8, 13.7, 13.8][i]), col('9a', [14.3, 14.2, 15.0][i])] }))
    .concat([{ phase: 'A', serial: 'SN-A', title: 'MV-N Short LV Open HV', cols: [col('', 27.3)] }]);
  const refs = { 'SN-A': [{ pair: 'HV-MV', tap: '1', ukPct: 13.9 }, { pair: 'HV-MV', tap: '9', ukPct: 14.3 }, { pair: 'MV-LV', tap: '-', ukPct: 27.0 }],
    'SN-B': [{ pair: 'HV-MV', tap: '1', ukPct: 13.9 }, { pair: 'HV-MV', tap: '9', ukPct: 14.3 }],
    'SN-C': [{ pair: 'HV-MV', tap: '17', ukPct: 15.3 }] };
  const factory = { shortCircuitFor: sn => refs[sn] || [] };
  const state = { v: {}, cfg: { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } }, att: { scDoc: { id: 'd', tables } } };
  const r = Appendix.scDocUkResults(state, factory);
  same(r.rows.map(x => [x.phase, x.pair, x.tap, x.ref, x.status]), [
    ['A', 'HV-MV', '1', 13.9, 'pass'], ['A', 'HV-MV', '9a', 14.3, 'pass'],
    ['B', 'HV-MV', '1', 13.9, 'pass'], ['B', 'HV-MV', '9a', 14.3, 'pass'],
    ['C', 'HV-MV', '1', null, 'warn'], ['C', 'HV-MV', '9a', null, 'warn'], // Test Report pha C chỉ có nấc 17 → không so nhầm nấc
    ['A', 'MV-LV', '', 27.0, 'pass'],
  ]);
  // nấc 9a: 14,3 / 14,2 / 15,0 → trung bình 14,5; pha C lệch 3,45 % > 3 %
  const g9 = r.phase.find(g => g.tap === '9a');
  assert.equal(g9.status, 'fail');
  assert.equal(Math.round(g9.dev * 100) / 100, 3.45);
  assert.equal(r.phase.find(g => g.tap === '1').status, 'pass');
  // lệch Test Report quá 3 % → không đạt; đưa vào kết quả đánh giá mục ngắn mạch
  tables[0].cols[0].zk = 14.5; // 14,5 vs 13,9 = +4,3 %
  const f = Appendix.shortCircuitFindings(state, factory).filter(x => /phụ lục Word/.test(x.item));
  assert.ok(f.some(x => x.status === 'fail' && /pha A/.test(x.loc) && /nấc 1/.test(x.loc)));
  assert.ok(f.some(x => x.item === 'Độ lệch Uk giữa các pha (phụ lục Word)' && x.status === 'fail'));
  // tắt nối file hoặc chưa đọc bảng: không đánh giá
  same(Appendix.scDocUkResults({ v: {}, cfg: {}, att: { scDoc: { id: 'd', use: false, tables } } }, factory), { rows: [], phase: [] });
});

test('mục 13: sửa U, I, Z, Zk của phụ lục Word — đánh giá dùng số đã sửa, xuất BBTN ghi vào đúng ô của phụ lục', () => {
  const tbl = rows => ({ type: 'table', rows });
  const blocks = [{ type: 'p', text: 'PHA A SN-A' },
    tbl([['HV-N Short(MV_N) Open LV', '1', '9a'], ['Utest(V)', '40,00', '32,00'], ['I(mA)', '800,0', '800,0'], ['Impedance (Ω)', '50,00', '40,00'], ['Zk(%)', '13,8', '14,3']])];
  const d = { id: 'd', tables: Appendix.scDocTables(blocks) };
  const t = d.tables[0], c = t.cols[0];
  // sửa Zk nấc 1 thành 14,9 và I nấc 9a thành 790 (mA — đơn vị của file)
  d.edits = { [Appendix.scEditKey(t, c, 'zk')]: '14,9', [Appendix.scEditKey(t, t.cols[1], 'i')]: '790' };
  const e = Appendix.scDocEdited(d)[0];
  assert.equal(e.cols[0].zk, 14.9); same(e.cols[0].edited, { zk: true });
  assert.equal(e.cols[1].i, 0.79);
  assert.equal(d.tables[0].cols[0].zk, 13.8, 'bảng gốc giữ nguyên');
  // ΔUk dùng Zk đã sửa (= Uk thí nghiệm): 14,9 vs Test Report 13,9 → +7,2 % > 3 % Không đạt
  const state = { v: {}, cfg: { template: '3P', ps: { A: 'SN-A' } }, att: { scDoc: d } };
  const r = Appendix.scDocUkResults(state, { shortCircuitFor: () => [{ pair: 'HV-MV', tap: '1', ukPct: 13.9 }] }).rows[0];
  assert.equal(r.zk, 14.9); assert.equal(r.status, 'fail');
  // ghi ngược: bảng 0, hàng Zk (4) cột 1 = "14,9"; hàng I (2) cột 2 = "790"
  same(Appendix.scDocWrites(d), [{ ti: 0, row: 4, col: 1, text: '14,9' }, { ti: 0, row: 2, col: 2, text: '790' }]);
  same(Appendix.scDocWrites({ tables: d.tables }), []);
});

