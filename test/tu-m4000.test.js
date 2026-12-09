// TU nhiều tầng tụ: sơ đồ tgδ 3, 4, 5 và nhập file .txt Doble M4000 (js/domain/types/tu/import-m4000.js). Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TU } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TU));

// File M4000 giả theo đúng bố cục "M4000 - Clipboard"
const row = (no, id, mode, pf, cap) => `${String(no).padStart(3)} ${id.padEnd(19)} E ${mode.padEnd(8)}  10.00  58.000 0.700    ${pf.toFixed(3)}   1.00   ${pf.toFixed(3)}  ${cap.toFixed(2)} pF`;
const head = (no, t) => `${String(no).padStart(3)} ${t.padEnd(63)}1.00          `;
function file(blocks) {
  const lines = ['M4000 - Clipboard', '', 'Date (DD/MM/YY)         14/12/25                      Time      09:18', 'Location                TRAM X',
    'Equipment               TU 999', '', 'Weather               Sunny               Air Temperature         28 °C',
    'Humidity              58 %                Oil Temperature         27 °C', '', '                                  Test Results',
    'No  Test ID             C Desc.     kV     mA      Watts  %PF     Fctr   %PF      Ind.     T', '-'.repeat(92)];
  let no = 1;
  blocks.forEach(([ph, list]) => { lines.push(head(no++, `PHA ${ph}`)); list.forEach(([id, mode, pf, cap]) => lines.push(row(no++, id, mode, pf, cap))); no++; });
  lines.push('', 'LC (Line Configuration) Parameters:');
  return lines.join('\r\n');
}
const three = [['A', [['C11+C2', 'GAR-R', 0.483, 18770.15], ['C12', 'UST-R', 0.134, 18632.05], ['C13', 'GAR-R', 0.134, 18836.15]]],
  ['B', [['C11+C2', 'GAR-R', 0.499, 18787.05], ['C1', 'UST-R', 0.123, 18684.85], ['C13', 'GAR-R', 0.126, 18871.2]]],
  ['C', [['C11+C2', 'GAR-R', 0.5, 18776.4], ['C12', 'UST-R', 0.132, 18631.85], ['C13', 'UST-R', 0.122, 18682.25]]]];

test('TU sơ đồ 3, 4, 5: hàng C11…C14, C2, Ctổng; cột đối tượng đo; cấu hình cũ giữ nguyên', () => {
  const C = ctx(), T = C.EquipmentTypes.get('TU');
  const rowsOf = d => C.TuSchema.build(T.normalizeCfg({ tgdDiag: String(d) })).sections.find(s => s.id === 'tgd').grids[0];
  assert.deepEqual([...rowsOf(3).rows.filter(r => r.ph === 'A').map(r => r.k)], ['Ac11', 'Ac12', 'Ac2', 'Act']);
  assert.deepEqual([...rowsOf(4).rows.filter(r => r.ph === 'B').map(r => r.k)], ['Bc11', 'Bc12', 'Bc13', 'Bc2', 'Bct']);
  assert.deepEqual([...rowsOf(5).rows.filter(r => r.ph === 'C').map(r => r.k)], ['Cc11', 'Cc12', 'Cc13', 'Cc14', 'Cc2', 'Cct']);
  assert.equal(rowsOf(4).id, 'tgd.s4');
  assert.ok(rowsOf(4).cols.some(c => c.k === 'o'));
  assert.ok(!rowsOf(2).cols.some(c => c.k === 'o'));
  assert.equal(T.normalizeCfg({ tgdDiag: '9' }).tgdDiag, '1');
});

test('Doble M4000 → TU 3 tầng tụ: sơ đồ 4, xếp tầng theo số trong tên, dòng thiếu số vào tầng trống, nhiệt độ / ngày', () => {
  const C = ctx(), T = C.EquipmentTypes.get('TU');
  const parsed = C.DobleM4000.parse(file(three), 'tu.txt');
  const cfg = T.normalizeCfg({});
  const p = C.TuImportM4000.plan(parsed, cfg, {});
  assert.equal(p.diag, 4);
  assert.deepEqual({ ...p.cfg }, { tgdDiag: '4' });
  assert.equal(p.writes['tgd.s4.Ac11.tgd'], '0.483');
  assert.equal(p.writes['tgd.s4.Ac11.c'], '18770.15');
  assert.equal(p.writes['tgd.s4.Ac11.d'], 'GAR-R');
  assert.equal(p.writes['tgd.s4.Ac11.o'], 'C11+C2');
  assert.equal(p.writes['tgd.s4.Cc13.d'], 'UST-R');
  // pha B ghi "C1": vào C12 (tầng còn trống), đối tượng đo ghi tên chuẩn, có nhắc
  assert.equal(p.writes['tgd.s4.Bc12.tgd'], '0.123');
  assert.equal(p.writes['tgd.s4.Bc12.o'], 'C12');
  assert.ok(p.notes.some(n => /Pha B.*"C1".*C12/.test(n)));
  assert.equal(p.writes['tgd.s4.Ac2.tgd'], undefined);
  assert.equal(p.writes['tgd.t'], '27');
  assert.equal(p.writes['meta.ambT'], '28');
  assert.equal(p.writes['meta.hum'], '58');
  assert.equal(p.writes['meta.date'], '14/12/2025');
  // ô đã có giữ nguyên
  assert.equal(C.TuImportM4000.plan(parsed, cfg, { 'tgd.t': '30', 'meta.date': '01/01/2026' }).writes['tgd.t'], undefined);

  // điền vào biểu mẫu → đánh giá, BBTN to-rows, QLTN sơ đồ 4
  cfg.tgdDiag = '4';
  const schema = T.buildSchema(cfg);
  const state = { type: 'TU', cfg, v: Object.assign({ 'meta.serial': 'SN 1', 'meta.serialB': 'SN 2', 'meta.serialC': 'SN 3' }, p.writes), att: {}, sum: { tick: {}, ev: {} } };
  const res = C.TuEvaluate.evaluate(state, null, schema);
  const f = res.findings.find(x => x.sec === 'tgd' && /tgδ/.test(x.item) && /A – C11 \(C11\+C2\)/.test(x.loc));
  assert.ok(f, 'có dòng đánh giá tgδ pha A C11');
  assert.equal(f.status, 'pass');
  const q = Object.fromEntries([...C.TuQltn.values(state, res, schema)].map(x => [x.name, x.value]));
  assert.equal(q.LAB_BIEN_DIEN_AP_KIEU_TU_07_4_Sodo4_tgd_PhaAC11, '0.483');
  assert.equal(q.LAB_BIEN_DIEN_AP_KIEU_TU_07_4_Sodo4_doituongdo_PhaAC11, 'C11+C2');
  assert.equal(q.LAB_BIEN_DIEN_AP_KIEU_TU_07_4_Sodo4_solieudo_PhaCC13, '18682.25');
  assert.equal(q.LAB_BIEN_DIEN_AP_KIEU_TU_07_4_Sodo4_sodo_PhaBC12, 'UST-R');
  const rows = C.TuRows.fieldRows(state, res, schema).rows || [];
  assert.ok(JSON.stringify(rows).includes('C11'));
});

test('Doble M4000 → TU 4 tầng (C1-1+C2 … C1-4): sơ đồ 5; một máy chọn pha; đổi sơ đồ tay', () => {
  const C = ctx(), T = C.EquipmentTypes.get('TU');
  const four = ['A', 'B', 'C'].map(ph => [ph, [['C1-4', 'GAR-R', 0.08, 23429.5], ['C1-3', 'UST-R', 0.081, 22548.6], ['C1-2', 'UST-R', 0.087, 22539.5], ['C1-1+C2', 'GAR-R', 0.231, 23232.6]]]);
  const parsed = C.DobleM4000.parse(file(four), 'tu4.txt');
  const p = C.TuImportM4000.plan(parsed, T.normalizeCfg({}), {});
  assert.equal(p.diag, 5);
  assert.equal(p.writes['tgd.s5.Bc14.c'], '23429.5');
  assert.equal(p.writes['tgd.s5.Bc11.o'], 'C1-1+C2');
  assert.ok(p.notes.some(n => /QLTN/.test(n)));
  // biên bản một máy: chỉ pha chọn, ghi vào A
  const one = C.TuImportM4000.plan(parsed, T.normalizeCfg({ onePhase: '1' }), {}, { phaseMap: { A: 'C' } });
  assert.ok(Object.keys(one.writes).filter(k => k.startsWith('tgd.s')).every(k => k.startsWith('tgd.s5.A')));
  assert.ok(one.notes.some(n => /chỉ ghi pha C/.test(n)));
  // người dùng chọn sơ đồ 4: tầng thứ 4 thừa → không ghi, có nhắc
  const s4 = C.TuImportM4000.plan(parsed, T.normalizeCfg({}), {}, { diag: 4 });
  assert.equal(s4.writes['tgd.s4.Ac13.o'], 'C1-3');
  assert.ok(s4.notes.some(n => /thừa so với sơ đồ 4/.test(n)));
  // một dòng mỗi pha → sơ đồ 1
  const whole = C.DobleM4000.parse(file(['A', 'B', 'C'].map(ph => [ph, [['TU', 'GND', 0.2, 4400]]])), 'w.txt');
  const w = C.TuImportM4000.plan(whole, T.normalizeCfg({}), {});
  assert.equal(w.diag, 1);
  assert.equal(w.writes['tgd.s1.B.c'], '4400');
});

test('Số tầng trong tên: C1-3, C11+C2, C1 (thiếu số); sơ đồ 5 hợp lệ', () => {
  const C = ctx();
  assert.equal(C.TuSchema.diagramOf({ tgdDiag: '5' }), 5);
  assert.equal(C.TuImportM4000.partNo('C1-3'), 3);
  assert.equal(C.TuImportM4000.partNo('C11+C2'), 1);
  assert.equal(C.TuImportM4000.partNo('C1'), 0);
});
