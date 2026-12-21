// Nhập BBTN cũ dao cách ly (DCL) và chống sét van (CSV): khối .docx (bảng gọn) và khối PDF (nhãn hàng tách nhiều dòng, số ở
// dòng không nhãn, ô pha gộp dọc). Số liệu giả, không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, DCL, CSV } = require('./harness');

const ctx = () => load(CORE.concat(DCL, CSV));
const T = rows => ({ type: 'table', rows });
const P = text => ({ type: 'p', text });
const head = (title, extra) => T([
  ['', 'CÔNG TY GIẢ'], [title],
  ['Tên dự án/tên trạm (Project): Trạm thử X'], ['Vị trí lắp đặt (Site): Ngăn thử 171'],
].concat(extra, [
  ['Lý do kiểm định, thí nghiệm: Định kỳ 3 năm', 'Ngày kiểm định, thí nghiệm (Date): 15/10/2026'],
  ['Điều kiện môi trường (Ambient condition): t (Temp.) = 30 ºC ,Độ ẩm (Humidity) = 70 %'],
  ['1. Kiểm tra bên ngoài (Visual inspection)', '✓', 'Đạt'],
  ['GHI CHÚ (Remark): Dòng một của ghi chú,'], ['dòng hai của ghi chú.'],
  ['KẾT LUẬN (Conclusion): Đạt yêu cầu.'], ['Khánh Hòa, ngày 15 tháng 10 năm 2026'],
]));

test('DCL: đọc BBTN .docx — cơ khí, thời gian, cách điện, tiếp xúc, động cơ, tiếp điểm phụ theo pha; suy cấu hình', () => {
  const c = ctx();
  const out = c.DclImportReport.parse([
    head('BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY', [
      ['Hãng sản xuất (Manufacturer): HÃNG GIẢ', 'Số chế tạo (Serial No): DX1, DX2, DX3'],
      ['Điện áp định mức (Rated voltage): 123 kV', 'Dòng định mức (Rated current): 2000 A']]),
    P('Kiểm tra bên ngoài (Visual inspection):'), P('Bình thường'),
    P('Kiểm tra sự hoạt động cơ khí (Mechanical operations test):'),
    T([['STT', 'Hạng mục\n(Test items)', 'Pha A', 'Pha B', 'Pha C'], ['1', 'Thao tác đóng mở bằng tay 3 lần', 'Đạt', 'Đạt', 'Đạt'],
      ['3', 'Kiểm tra liên động giữa lưỡi chính của DCL với lưỡi dao tiếp đất', 'Đạt', 'Không đạt', 'Đạt'],
      ['5', 'Kiểm tra thời gian thao tác (s)', 'Đóng (Close)', '5.9', '5.8', '6.0'], ['', '', 'Mở (Open)', '5.7', '5.7', '5.8']]),
    P('Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):'),
    T([['Đối tượng đo', 'Điện áp đo (VDC)', 'Pha A', 'Pha B', 'Pha C'], ['Phần dẫn điện sơ cấp – Đất\n(Main circuit - earth)', '5000', '200000', '150000', '180000'],
      ['Mạch điều khiển', '500', '320', '450', '1000']]),
    P('Đo điện trở tiếp xúc (Contact resistance test):'),
    T([['Đối tượng đo', 'Pha A', 'Pha B', 'Pha C'], ['Dòng đo (A DC)', '100', '100', '100'], ['Tiếp điểm chính (µΩ)', '85,2', '88,1', '95,3'], ['Dao tiếp địa 1 (µΩ)', '', '', '']]),
    P('Thí nghiệm động cơ (Motor testing):'),
    T([['Đối tượng đo', 'Pha A', 'Pha B', 'Pha C', 'Ghi chú'], ['Điện trở cách điện cuộn dây ở 1000V DC (MΩ)', '1000', '1000', '900', ''], ['Điện trở một chiều cuộn dây (Ω)', '20.2', '20.1', '19.5', '']]),
    P('Thí nghiệm điện áp xoay chiều tăng cao tần số công nghiệp (Power frequency withstand voltage):'),
    P('Đo điện trở tiếp xúc tiếp điểm phụ (Contact resistance of auxiliary contacts):'),
    P('- Pha A'), T([['Hàng kẹp', 'Tiếp điểm', 'Điện trở (Ω)'], ['X1: 21-22', 'b', '0,3'], ['X1: 25-26', 'a', '0,2']]),
    P('Pha C'), T([['Hàng kẹp', 'Tiếp điểm', 'Điện trở (Ω)'], ['X1: 21-22', 'b', '0,4']]), T([['X1: 25-26', 'a', '0,1'], ['((END))', '', '']]),
    P('THIẾT BỊ THÍ NGHIỆM (Testing instruments):'),
  ], 'dcl-gia.docx');
  const v = out.state.v, cfg = out.state.cfg;
  assert.equal([cfg.drives, cfg.es, cfg.motor, cfg.auxRows].join(), '3,1,1,2');
  assert.equal([v['meta.serial'], v['meta.serialB'], v['meta.serialC']].join(), 'DX1,DX2,DX3');
  assert.equal([v['meta.voltage'], v['meta.current'], v['meta.reason'], v['meta.date']].join(), '123,2000,Định kỳ 3 năm,15/10/2026');
  assert.equal(v['meta.remark'], 'Dòng một của ghi chú, dòng hai của ghi chú.');
  assert.equal(v['visual.text'], 'Bình thường');
  assert.equal(v['dcl.op.lock.B'], 'Không đạt');
  assert.equal(v['dcl.time.open.C'], '5.8');
  assert.equal([v['dcl.ir.main.u'], v['dcl.ir.main.B'], v['dcl.ir.ctrl.C']].join(), '5000,150000,1000');
  assert.equal(v['dcl.rc.main.C'], '95,3');
  assert.equal(v['dcl.motor.r.C'], '19.5');
  assert.equal([v['dcl.aux.A2.clamp'], v['dcl.aux.A2.ab'], v['dcl.aux.A2.r']].join('|'), 'X1: 25-26|a|0,2');
  assert.equal(v['dcl.aux.C2.r'], '0,1');
  assert.equal(v['dcl.aux.C3.clamp'], undefined);
  // đánh giá được ngay
  const D = c.EquipmentTypes.get('DCL'), r = D.evaluate(out.state, null, D.buildSchema(out.state.cfg), {});
  assert.equal(r.sec.op.text, 'Không đạt');
  assert.equal(r.sec.ir.text, 'Đạt');
});

test('DCL: đọc BBTN PDF — nhãn hàng tách dòng, số ở dòng không nhãn', () => {
  const c = ctx();
  const v = c.DclImportReport.readPdf ? c.DclImportReport.parse([
    head('BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY', [['Số chế tạo (Serial No): DX9']]),
    P('Kiểm tra sự hoạt động cơ khí (Mechanical operations test):'),
    T([['Hạng mục', 'Pha A', 'Pha B', 'Pha C'], ['Thao tác đóng mở bằng tay', '', '', ''], ['1', 'Đạt', 'Đạt', 'Đạt'], ['(03 manual operating cycles)', '', '', ''],
      ['Đóng (Close)', '5.91', '5.85', '5.97'], ['Kiểm tra thời gian thao tác', '', '', ''], ['Mở (Open)', '5.73', '5.7', '5.74']]),
    P('Thí nghiệm động cơ (Motor testing):'),
    T([['(Test object) Điện trở cách điện cuộn dây', 'Pha A (Phase A)', 'Pha B (Phase B)', 'Pha C (Phase C)', '(Remark) Ghi chú'],
      ['', '1000', '1000', '1000', ''], ['(Insulation resistance of winding)', '', '', '', ''], ['Điện trở một chiều cuộn dây', '20.2', '20.2', '19.5', '']]),
  ], 'dcl-gia.pdf').state.v : {};
  assert.equal(v['dcl.op.man.B'], 'Đạt');
  assert.equal(v['dcl.time.close.A'], '5.91');
  assert.equal(v['dcl.time.open.B'], '5.7');
  assert.equal(v['dcl.motor.ir.A'], '1000');
  assert.equal(v['dcl.motor.r.C'], '19.5');
});

test('CSV: đọc BBTN — cách điện từng phần tử, phần đế, dòng rò, bộ đếm, tổn hao (ô pha gộp dọc); suy số phần tử', () => {
  const c = ctx();
  const out = c.CsvImportReport.parse([
    head('BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN', [
      ['Hãng sản xuất (Manufacturer): HÃNG GIẢ', 'Kiểu loại (Type): KIỂU GIẢ'],
      ['Năm sản xuất (Year of manufacture): 2011', 'Điện áp định mức (Rated voltage): 192kV'],
      ['Dòng phóng danh định (Nominal discharge current): 10kA', 'Điện áp vận hành liên tục (Continuous operating voltage): 154kV'],
      ['Số chế tạo (Serial No): Pha A: CX1, Pha B: CX2, Pha B: CX3']]),
    P('Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):'), P('Đo trên từng phần tử của chống sét van:'),
    T([['Phần tử', 'Pha A', 'Pha B', 'Pha C', 'Ghi chú'], ['Tầng dưới (phần tử 1)', '25000', '6.8', '11000', 'Đo ở 5000 VDC'],
      ['Tầng trên (phần tử 2)', '35000', '5700', '15000', 'Đo ở 5000 VDC'], ['', '', '', '', ''], ['Phần đế chống sét', '86', '140', '23', 'Đo ở 1000 VDC']]),
    P('Đo dòng rò tổng ở điện áp vận hành (Measurement of total leak current at continuous operating voltage):'), P('Điện áp đặt khi đo: 127 kV. Cách đo: Online (CSV mang điện áp lưới).'),
    T([['Hạng mục', 'Pha A', 'Pha B', 'Pha C'], ['Dòng rò tổng Irò (Total leakage current) (mA)', '0,61', '0,63', '0,6'],
      ['Irò* sau đóng điện lần đầu (Initial total leakage current) (mA)', '0,5', '0,5', '0,5'], ['Thành phần điện trở (Resistive current) (µA)', '80', '85', '79']]),
    P('Kiểm tra thiết bị đếm sét và đồng hồ đo dòng rò (Counter and earth leakage device check):'),
    T([['Hạng mục', 'Pha A', 'Pha B', 'Pha C'], ['Số đếm trước khi thử (Counter reading before test)', '12', '9', '15'],
      ['Số đếm sau khi thử (Counter reading after test)', '13', '10', '16'], ['Kiểm tra bộ đếm sét (Counter device check)', 'Đạt', 'Đạt', 'Không đạt']]),
    P('Đo tổn hao công suất (Measurement of power loss):'),
    T([['Pha', 'Phần tử', 'I (µA)', 'P (mW)', 'C (pF)', 'Điện áp đo', 'Sơ đồ đo'],
      ['', '1', '110', '91', '35.24', '10', 'UST'], ['A', '2', '261', '136', '83.8', '10', 'GAR'], ['', '3', '', '', '', '', ''],
      ['', '1', '1641', '16203', '84.99', '10', 'UST'], ['B', '2', '306', '224', '97.98', '10', 'GAR'], ['', '3', '', '', '', '', ''],
      ['C', '1', '107', '81', '34.43', '10', 'UST'], ['', '2', '279', '208', '89.35', '10', 'GAR'], ['', '', '', '', '((END))', '', '']]),
  ], 'csv-gia.docx');
  const v = out.state.v;
  assert.equal(out.state.cfg.elems, 2);
  assert.equal([v['meta.serial'], v['meta.serialB'], v['meta.serialC']].join(), 'CX1,CX2,CX3');
  assert.equal([v['meta.voltage'], v['meta.idn'], v['meta.uc']].join(), '192,10,154');
  assert.equal([v['csv.ir.e1.B'], v['csv.ir.e2.C'], v['csv.ir.base.A'], v['csv.ir.base.u']].join(), '6.8,15000,86,1000');
  assert.equal([v['leak.u'], v['leak.online']].join('|'), '127|Online (CSV mang điện áp lưới)');
  assert.equal([v['csv.leak.it.B'], v['csv.leak.i0.A'], v['csv.leak.ir.C']].join(), '0,63,0,5,79');
  assert.equal([v['csv.cnt.before.C'], v['csv.cnt.after.A'], v['csv.cntok.cnt.C']].join(), '15,13,Không đạt');
  assert.equal([v['csv.loss.A2.p'], v['csv.loss.B1.i'], v['csv.loss.C2.c'], v['csv.loss.C1.mode']].join(), '136,1641,89.35,UST');
  assert.equal(v['csv.loss.A3.i'], undefined);
  const C = c.EquipmentTypes.get('CSV'), r = C.evaluate(out.state, null, C.buildSchema(out.state.cfg), {});
  assert.equal(r.sec.ir.text, 'Không đạt'); // phần tử 1 pha B 6,8 MΩ
  assert.equal(r.sec.counter.text, 'Không đạt');
});

test('ImportCommon: số chế tạo 3 pha, ngày, gán hàng theo nhãn', () => {
  const { ImportCommon: I } = ctx();
  assert.equal(I.serials('Pha A: X1, Pha B: X2, Pha C: X3').join(), 'X1,X2,X3');
  assert.equal(I.serials('SN-4/...-5/...-6;').join(), 'SN-4,SN-5,SN-6');
  assert.equal(I.serials('A1/A2/A3').join(), 'A1,A2,A3');
  assert.equal(I.normDate('ngày 5 tháng 2 năm 2023'), '05/02/2023');
  const m = I.assignRows([['Nhãn một'], ['', '1', '2'], ['Nhãn hai', '3', '4'], ['', 'x', 'y']], [['a', /một/], ['b', /hai/]], r => r.slice(1));
  assert.equal(JSON.stringify(m), JSON.stringify({ a: ['1', '2'], b: ['3', '4'] }));
});
