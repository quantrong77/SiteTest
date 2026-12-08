// C107 GĐ 2.5: nhập BBTN TU cũ (.docx / PDF) — TuImportReport.parse trên dãy khối { type:'p'|'table' } như ReportBlocks dựng.
// Số chế tạo SN-…, trạm, số đo đều bịa, không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TU } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TU));
const P = text => ({ type: 'p', text });
const T = rows => ({ type: 'table', rows });

// bảng thông tin chung kiểu .docx: mỗi ô một dòng nhãn + giá trị
const head = (extra = []) => T([
  ['BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP KIỂU TỤ'],
  ['Tên dự án/tên trạm (Project): Trạm thử X'],
  ['Vị trí lắp đặt (Site): Ngăn TU thử'],
  ['Hãng sản xuất (Manufacturer): Hãng Y', 'Số chế tạo (Serial No): SN-A1; SN-B1; SN-C1'],
  ['Năm sản xuất (Year of manufacture): 2025', 'Kiểu loại (Type): CVT-245'],
  ['Cấp chính xác (Class): 0,2-0,5-3P;', 'Công suất (Burden): 30-30-50 VA'],
  ['Điện áp định mức (Rated voltage): 245 kV', 'Điện dung (Capacitance): 4400 pF'],
  ['Tỉ số biến (Ratio): 220000:√3/110:√3/110:√3/110:3 (V/V)', 'Ngày thí nghiệm (Date): 5/10/2026'],
  ['Lý do thí nghiệm (Purpose of test): Sau lắp đặt'],
  ['Điều kiện môi trường (Ambient condition): t (Temp.) = 30 ºC', 'Độ ẩm (Humidity) = 70 %'],
  ['1. Kiểm tra bên ngoài (Visual inspection)', '✓', 'Đạt'],
  ['4. Kiểm tra ký hiệu đầu cực (Polarity)', '✓', 'Đạt'],
  ...extra,
]);

const IR_HDR = ['Cuộn dây\n(Windings)', 'Pha A\n(Phase A)', 'Pha B\n(Phase B)', 'Pha C\n(Phase C)'];
function docxBlocks() {
  return [
    head(),
    P('Kiểm tra bên ngoài (Visual inspection):'), P('Bình thường.'),
    P('2.1 Đo điện trở cách điện (Insulation resistance), (MΩ).'), P('Biến điện áp có 3 cuộn nhị thứ.'), P('Đo ở nhiệt độ: t= 31 oC.'),
    T([IR_HDR,
      ['Sơ cấp - Thứ cấp + vỏ\n(Prim.- Sec and Earth)', '100000', '110000', '120000'],
      // ô .docx có đoạn trống đầu ô trước số liệu
      ['Thứ cấp 1 - Thứ cấp 2+Thứ cấp 3+vỏ (1st Secondary …)', '\n2100', '\n2200', '\n2300'],
      ['Thứ cấp 2 - Thứ cấp 1+Thứ cấp 3+vỏ (2nd Secondary …)', '\n3100', '\n3200', '\n3300'],
      ['Thứ cấp 3 - Thứ cấp 1+Thứ cấp 2+vỏ (3rd Secondary …)', '\n4100', '\n4200', '\n4300']]),
    P('Biến điện áp có 4 cuộn nhị thứ.'),
    P('Điện trở một chiều cuộn dây nhị thứ (Secondary winding resistance), (mΩ):'), P('Đo ở nhiệt độ: t= 32 oC.'),
    T([IR_HDR,
      ['Thứ cấp 1 (1st Secondary): 1a1n', '51,2', '51,4', '51,3'],
      ['Thứ cấp 2 (2nd Secondary): 2a2n', '61,2', '61,4', '61,3'],
      ['Thứ cấp 3 (3rd Secondary): dadn', '71,2', '71,4', '71,3']]),
    P('Kiểm tra ký hiệu đầu cực (Polarity check):'), P('Đúng ký hiệu.'),
    P('Tỷ số biến (Ratio):'),
    T([['Pha', 'TC1', 'Sai số', 'TC2', 'Sai số', 'TC3', 'Sai số'],
      ['A', '2000,4', '0,02', '2000,6', '0,03', '3464,5', '0,01'],
      ['B', '2000,2', '0,01', '2000,8', '0,04', '3464,9', '0,02'],
      ['C', '1999,8', '-0,01', '2000,2', '0,01', '3464,0', '0,00']]),
    P('Hệ số tổn hao điện môi tgδ và điện dung (Dielectric dissipation factor and capacitance):'), P('Đo ở nhiệt độ: t= 29 oC.'),
    P('Sơ đồ 1:'),
    T([['Pha', 'Tgδ (%)', 'C NSX (pF)', 'C đo (pF)', 'Sơ đồ đo'],
      ['A', '0,08', '4400', '4410', 'GST'],
      ['B', '0,09', '4400', '4420', 'GST'],
      ['C', '0,10', '4400', '4405', 'GST']]),
    P('THIẾT BỊ THÍ NGHIỆM (Testing instruments)'),
  ];
}

test('Nhập .docx: thông tin chung, cách điện (ô có đoạn trống đầu), R một chiều, tỷ số, tgδ sơ đồ 1', () => {
  const c = ctx();
  const { state, layout, count, warnings } = c.TuImportReport.parse(docxBlocks(), 'tu.docx');
  const v = state.v;
  assert.equal(layout, 'TU');
  assert.equal(v['meta.project'], 'Trạm thử X');
  assert.equal([v['meta.serial'], v['meta.serialB'], v['meta.serialC']].join(), 'SN-A1,SN-B1,SN-C1');
  assert.equal(v['meta.ratio'], '220000:√3/110:√3/110:√3/110:3');
  assert.equal(v['meta.burden'], '30-30-50');
  assert.equal(v['meta.voltage'], '245');
  assert.equal(v['meta.cap'], '4400');
  assert.equal(v['meta.class'], '0,2-0,5-3P');
  assert.equal(v['meta.date'], '05/10/2026');
  assert.equal(v['meta.reason'], 'Sau lắp đặt');
  assert.equal(v['ir.t'], '31'); assert.equal(v['dcr.t'], '32'); assert.equal(v['tgd.t'], '29');
  assert.equal(v['tu.ir.p.B'], '110000');
  assert.equal([v['tu.ir.w1.A'], v['tu.ir.w2.B'], v['tu.ir.w3.C']].join(), '2100,3200,4300');
  assert.equal(v['tu.dcr.w3.B'], '71,4');
  assert.equal([v['tu.ratio.C.w1'], v['tu.ratio.C.w1e'], v['tu.ratio.A.w3']].join(), '1999,8,-0,01,3464,5');
  assert.equal([v['tgd.s1.B.tgd'], v['tgd.s1.B.cn'], v['tgd.s1.B.c'], v['tgd.s1.B.d']].join(), '0,09,4400,4420,GST');
  assert.equal(v['visual.text'], 'Bình thường.');
  assert.equal(v['pol.text'], 'Đúng ký hiệu.');
  assert.equal(v['visual.eval'], 'Đạt'); assert.equal(v['pol.eval'], 'Đạt');
  assert.equal(state.cfg.windings, 3);
  assert.equal(state.cfg.tgdDiag, '1');
  assert.ok(!state.cfg.onePhase);
  assert.equal(count, 12 + 9 + 18 + 9);
  assert.deepEqual(Array.from(warnings), []);
  // đánh giá chạy được trên trạng thái nhập
  const TT = c.EquipmentTypes.get('TU');
  const r = TT.evaluate(state, null, TT.buildSchema(state.cfg));
  assert.ok(r.findings.length > 0);
});

test('Nhập PDF: số chế tạo xuống dòng không bị nhận nhầm là tỷ số; tỷ số xuống dòng; nhãn cách điện hai dòng', () => {
  const c = ctx();
  const blocks = [
    T([['BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP KIỂU TỤ'],
      ['Hãng sản xuất (Manufacturer): Hãng Y', 'Số chế tạo (Serial No): 1234567/1; 1234567/2;'],
      ['1234567/3'],
      ['Tỉ số biến (Ratio):'],
      ['220000:√3/110:√3/110:√3(V/V)', 'Ngày thí nghiệm (Date): 07/10/2026']]),
    P('Đo điện trở cách điện (Insulation resistance), (MΩ).'),
    T([IR_HDR,
      ['Sơ cấp - Thứ cấp + vỏ'], ['(Prim.- Sec and Earth)', '90000', '91000', '92000'],
      ['Thứ cấp 1 - Thứ cấp 2+vỏ'], ['(1st Secondary - 2nd Sec and Earth)', '1500', '1600', '1700'],
      ['Thứ cấp 2 - Thứ cấp 1+vỏ'], ['(2nd Secondary - 1st Sec and Earth)', '2500', '2600', '2700']]),
  ];
  const { state } = c.TuImportReport.parse(blocks, 'tu.pdf');
  const v = state.v;
  assert.equal([v['meta.serial'], v['meta.serialB'], v['meta.serialC']].join(), '1234567/1,1234567/2,1234567/3');
  assert.equal(v['meta.ratio'], '220000:√3/110:√3/110:√3');
  assert.equal([v['tu.ir.p.A'], v['tu.ir.w1.B'], v['tu.ir.w2.C']].join(), '90000,1600,2700');
  assert.equal(state.cfg.windings, 2);
});

test('Nhập sơ đồ 2, TU 1 pha: nhóm C1 → C2 → Ctổng, cảnh báo R ở 75 °C và thiếu tỷ số', () => {
  const c = ctx();
  const blocks = [
    T([['BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP KIỂU TỤ'], ['Hãng sản xuất (Manufacturer): Hãng Y', 'Số chế tạo (Serial No): SN-A1']]),
    P('Điện trở một chiều cuộn dây nhị thứ (Secondary winding resistance), (mΩ):'), P('Đo ở nhiệt độ: t= 75 oC.'),
    T([IR_HDR, ['Thứ cấp 1 (1st Secondary): 1a1n', '40,1', '/', '/'], ['Thứ cấp 2 (2nd Secondary): dadn', '50,1', '/', '/']]),
    P('Hệ số tổn hao điện môi tgδ và điện dung'),
    P('Sơ đồ 2:'),
    T([['Pha', 'Tgδ (%)', 'Đối tượng', 'C NSX', 'C đo', 'Sơ đồ đo'],
      ['0,05', 'C1', '9000', '9050', 'UST'],
      ['A', '0,06', 'C2', '60000', '60300', 'GST'],
      ['0,055', 'Ctổng', '8000', '8030', 'GST']]),
  ];
  const { state, warnings } = c.TuImportReport.parse(blocks, 'tu1p.docx');
  const v = state.v;
  assert.equal(state.cfg.tgdDiag, '2');
  assert.equal(state.cfg.onePhase, '1');
  assert.equal(state.cfg.windings, 2);
  assert.equal(state.cfg.term.w1, '1a1n'); // khác mặc định "an" của TU 2 cuộn
  assert.equal([v['tgd.s2.Ac1.tgd'], v['tgd.s2.Ac1.cn'], v['tgd.s2.Ac1.c'], v['tgd.s2.Ac1.d']].join(), '0,05,9000,9050,UST');
  assert.equal([v['tgd.s2.Ac2.tgd'], v['tgd.s2.Act.c']].join(), '0,06,8030');
  assert.ok(!('tu.dcr.w1.B' in v));
  assert.ok(warnings.some(w => /75 °C/.test(w)));
  assert.ok(warnings.some(w => /không ghi tỷ số/.test(w)));
});

test('Không phải BBTN TU → báo lỗi', () => {
  const c = ctx();
  assert.throws(() => c.TuImportReport.readPdf([[{ str: 'BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN', x: 50, y: 700, w: 200 }]], 'x.pdf'), /không phải BBTN biến điện áp/);
});
