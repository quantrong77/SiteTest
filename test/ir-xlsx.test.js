'use strict';
// Nhập bảng điện trở cách điện Excel của đơn vị vào mục 3 mẫu chung 3 pha. Số liệu giả, bố cục như file mẫu
// (mỗi máy một khối PHA A/B/C, bảng đo rồi bảng quy đổi về 20 °C). File thật (không đưa lên repo) có thì kiểm tra thêm.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load, CORE, ROOT } = require('./harness');
const ctx = load(CORE);
const { MbaIrXlsx, EquipmentTypes } = ctx;
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
const T = EquipmentTypes.get('MBA');
const schema3P = T.buildSchema(Object.assign(T.defaultCfg(), { template: '3P' }));

const HEAD = ['Đối tượng đo\n(Tested teminals)', "R15''", "R60''", "R180''", "R360''", "R600''", 'Kht', 'KpI', 'Điện áp đo\n(DC Voltage)'];
const block = (ph, sn, tLine, base) => [
  [`+ PHA ${ph}: (N0: ${sn})`, '', '01/01/2026 Môi trường: 25oC'],
  [`   Đo ở nhiệt độ (Insulation resistance at the temperature)/ ${tLine} `],
  HEAD,
  ['Cao, trung/ Hạ,Vỏ\n(HV, MV/ LV & E)', base, base + 100, base + 200, base + 300, base + 400, 1.1, 1.9, 5000],
  ['Hạ/ Cao, trung,Vỏ\n(LV/ HV, MV & E)', base + 1, base + 101, base + 201, base + 301, base + 401, 1.4, 2.8, 5000],
  ['Cao, trung,Hạ/ Vỏ\n(HV, MV, LV/ E)', base + 2, base + 102, base + 202, base + 302, base + 402, 1.1, 1.3, 5000],
  ['Cao, trung/ Hạ\n(HV, MV/ LV)', base + 3, base + 103, base + 203, base + 303, base + 403, 1.0, 1.8, 5000],
  ['Cao, trung/ Vỏ\n(HV, MV/ E)', base + 4, base + 104, base + 204, base + 304, base + 404, 1.2, 1.4, 5000],
  ['Hạ/ Vỏ\n(LV/ E)', base + 5, base + 105, base + 205, base + 305, base + 405, 1.3, 1.7, 5000],
  ['Lõi từ - Gông từ +Vỏ\n(Core – Clamp + Earth)', '/', 7000, '/', '', '', '', '', 2500],
  ['Gông từ - Lõi từ +Vỏ\n(Clamp – Core + Earth)', '/', 5000, '/', '', '', '', '', 2500],
  ['Lõi từ - Gông từ\n(Core - Clamp)', '/', 8000, '/', '', '', '', '', 2500],
  [],
  [' Điện trở cách điện cuộn dây quy đổi về 20oC; hệ số quy đổi K1 =  1,3 (Winding insulation resistance corrected to 20 oC) '],
  HEAD,
  ['Cao, trung/ Hạ,Vỏ\n(HV, MV/ LV & E)', 99999, 99999, 99999, 99999, 99999, 1.1, 1.9, 5000],
  [],
];
const SHEET = [['3. Đo điện trở cách điện (Insulation resistance) / (MW)']]
  .concat(block('A', 'SN-GIA-A', '280C', 20000), block('B', 'SN-GIA-B', '26oC', 30000), block('C', 'SN-GIA-C', '26,5 °C', 40000));

test('đọc từng khối pha: số chế tạo, nhiệt độ ("280C" = 28 °C), cột R15″–R600″, bỏ bảng quy đổi về 20 °C', () => {
  const p = MbaIrXlsx.parse([SHEET]);
  same(p.units.map(u => [u.phase, u.serial, u.t]), [['A', 'SN-GIA-A', 28], ['B', 'SN-GIA-B', 26], ['C', 'SN-GIA-C', 26.5]]);
  const a = p.units[0].rows;
  same(a.r0, { r15: 20000, r60: 20100, r180: 20200, r360: 20300, r600: 20400, kht: 1.1, pi: 1.9, u: 5000 });
  same(a.r8, { r60: 8000, u: 2500 });
  same(Object.keys(a), ['r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8']);
  assert.equal(p.units[0].extra.length, 0);
});

test('ghi vào ir.<pha>.meas: hàng có trong mẫu 3 pha, không ghi Kht / PI; hàng HV,MV~E và LV~E báo bỏ qua', () => {
  const w = MbaIrXlsx.writes(MbaIrXlsx.parse([SHEET]), schema3P);
  same(w.phases, ['A', 'B', 'C']);
  assert.equal(w.writes['ir.A.t'], '28');
  assert.equal(w.writes['ir.C.t'], '26,5');
  assert.equal(w.writes['ir.B.meas.r3.r600'], '30403');
  assert.equal(w.writes['ir.A.meas.r6.r60'], '7000');
  assert.equal(w.writes['ir.A.meas.r6.u'], '2500');
  assert.equal(w.writes['ir.A.meas.r0.kht'], undefined);
  assert.equal(w.writes['ir.A.meas.r0.pi'], undefined);
  assert.ok(!Object.keys(w.writes).some(k => /\.r[45]\./.test(k)));
  // mỗi pha: nhiệt độ + 4 hàng × 6 ô (R15…R600, U) + 3 hàng lõi × 2 ô (R60, U)
  assert.equal(Object.keys(w.writes).length, 3 * (1 + 4 * 6 + 3 * 2));
  same([...new Set(w.skipped.map(x => x.row))], ['Cao, trung ~ Vỏ (HV,MV~E)', 'Hạ ~ Vỏ (LV~E)']);
  // khóa ghi đều là ô có trong biểu mẫu
  const keys = new Set();
  ctx.Common.eachGrid(schema3P, g => g.rows.forEach(r => g.cols.forEach(c => keys.add(`${g.id}.${r.k}.${c.k}`))));
  Object.keys(w.writes).filter(k => !/\.t$/.test(k)).forEach(k => assert.ok(keys.has(k), k));
});

test('nhận dạng hàng, cột, nhiệt độ; báo số chế tạo khác mục 0', () => {
  assert.equal(MbaIrXlsx.rowKey('Hạ/ Cao, trung,Vỏ\n(LV/ HV,MV & E)'), 'r1');
  assert.equal(MbaIrXlsx.rowKey('Cao, trung, Hạ/ Vỏ'), 'r2');
  assert.equal(MbaIrXlsx.rowKey('Thiết bị khác'), null);
  same(["R15''", "R60''", "R600''", 'R180″', 'KpI', 'Kht', 'Điện áp đo\n(DC Voltage)'].map(MbaIrXlsx.colKey), ['r15', 'r60', 'r600', 'r180', 'pi', 'kht', 'u']);
  assert.equal(MbaIrXlsx.tempOf('nhiệt độ / 100oC'), 100);
  assert.ok(Number.isNaN(MbaIrXlsx.tempOf('không có')));
  const p = MbaIrXlsx.parse([SHEET]);
  same(MbaIrXlsx.serialMismatch(p, { A: 'SN-GIA-A', B: 'SN-KHAC', C: '' }), [{ phase: 'B', file: 'SN-GIA-B', form: 'SN-KHAC' }]);
});

const REAL = path.join(ROOT, '..', 'Template', 'Rcachdien', 'Điện trở cách điện MBA AT2 900MVA Di Linh.xlsx');
test('file Excel thật (nếu có trên máy)', { skip: !fs.existsSync(REAL) && 'không có file thật' }, () => {
  const p = MbaIrXlsx.parse(ctx.IrXlsxFile.read(fs.readFileSync(REAL)));
  same(p.units.map(u => u.phase), ['A', 'B', 'C']);
  const w = MbaIrXlsx.writes(p, schema3P);
  assert.equal(Object.keys(w.writes).length, 93);
});
