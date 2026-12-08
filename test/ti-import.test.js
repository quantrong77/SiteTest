// C107 GĐ 1.6: đọc ngược BBTN TI cũ (.docx) — parse() trên khối giả lập (đoạn / bảng), không dùng file thật.
// Số liệu giả (số chế tạo SN-…, giá trị đo bịa), không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TI } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TI));
const P = text => ({ type: 'p', text });
const T = rows => ({ type: 'table', rows });

function head(o = {}) {
  return T([
    ['BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN\n(Current transformer test report)'],
    ['Công trình (Project): Trạm thử nghiệm X'],
    ['Hãng sản xuất (Manufacturer): Hãng Y', `Số chế tạo (Serial No.): ${o.serial ?? 'SN-A1, SN-B1, SN-C1'}`],
    ['Năm sản xuất (Year of manufacture): 2025', 'Kiểu (Type): ABC-245'],
    ['Dung lượng (Burden): 30-30 VA', 'Điện áp định mức (Rated voltage): 245 kV'],
    ['Dòng điện định mức (Rated current): 600 A', 'Cấp chính xác (Class): 5P20'],
    ['Tỷ số (Ratio): 600/1 (A/A)'],
    ['Mục đích (Purpose of test): Sau lắp đặt', `Ngày (Date): ${o.date ?? '5/10/2026'}`],
    ['Nhiệt độ (Temp.) = 30,5 oC; Độ ẩm (Humidity) = 70 %'],
    ['1. Kiểm tra bên ngoài', '✓', 'Đạt'],
    ['5. Kiểm tra cực tính', '✓', 'Đạt'],
  ]);
}

function doc(o = {}) {
  return [
    head(o),
    P('Kiểm tra bên ngoài (Visual inspection):'), P('Sứ sạch, không nứt'),
    P('Đo điện trở cách điện (MΩ): Đo ở nhiệt độ t = 28 oC'),
    T([['Vị trí đo', 'A', 'B', 'C'], ['Sơ cấp – (Thứ cấp + Vỏ)', '50000', '51000', '52000'], ['Thứ cấp 1 – (TC 2 + Vỏ)', '1500', '1600', '1700'], ['Thứ cấp 2 – (TC 1 + Vỏ)', '1400', '1500', '1600']]),
    P('Hệ số tổn hao điện môi tgδ: Đo ở nhiệt độ t= 29 oC.'),
    T([['Pha', 'U (kV)', 'tgδ (%)', 'C (pF)', 'Sơ đồ'], ['A', '10', '0.30', '500', 'GST'], ['A', '10', '0.25', '480', 'UST']]),
    T([['B', '10', '0.31', '501', 'UST'], ['B', '10', '0.33', '502', 'GST']]),
    P('Đặc tính từ hoá (Excitation curve):'),
    ...(o.noPhase ? [] : [P('+ Pha B')]),
    T([['U(V)', '10', '20', '30', '40'], ['1S1-1S3', '0.01', '0.02', '0.03', '0.04']]),
    // bảng nối tiếp sau ngắt trang: hàng U treo sang bảng sau
    T([['U(V)', '11', '21', '31', '41']]),
    T([['2S1-2S2', '0.11', '0.12', '0.13', '0.14']]),
    P('Tỷ số biến (Ratio), (A/A):'),
    T([['Cuộn', 'Đầu', 'A', 'ε%', 'B', 'ε%', 'C', 'ε%'], ['1', '1S1-1S3', '600.6', '0.1', '599.4', '-0.1', '600', '0'], ['2', '2S1-2S2', '300', '0', '330', '0', '300', '0']]),
    P('Điện trở một chiều cuộn nhị thứ (Ω): Đo ở nhiệt độ t = 30 oC, quy đổi về 75 oC'),
    T([['Cuộn', 'Đầu', 'A', 'B', 'C'], ['1', '1S1-1S3', '1.10', '1.11', '1.12']]),
    P('Thí nghiệm điện thế xoay chiều (Power frequency withstand voltage):'),
    T([['Pha', 'Điện áp thử (kV)', 'Thời gian (phút)', 'Kết quả'], ['A', '3', '1', 'Đạt'], ['B', '3', '1', 'Đạt'], ['C', '3', '1', 'Đạt']]),
    P('THIẾT BỊ THÍ NGHIỆM (Testing instruments):'),
    T([['Thiết bị', '1S1-1S3', 'x', 'x', 'x']]),
  ];
}

test('TI nhập BBTN: trang 1 — bỏ đơn vị, tách số chế tạo, chuẩn ngày, đánh giá hạng mục', () => {
  const c = ctx();
  const { state, warnings } = c.TiImportReport.parse(doc(), 'x.docx');
  const v = state.v;
  assert.equal(v['meta.project'], 'Trạm thử nghiệm X');
  assert.equal(v['meta.burden'], '30-30');
  assert.equal(v['meta.voltage'], '245');
  assert.equal(v['meta.current'], '600');
  assert.equal(v['meta.ratio'], '600/1');
  assert.equal(v['meta.date'], '05/10/2026');
  assert.equal(v['meta.ambT'], '30,5');
  assert.deepEqual([v['meta.serial'], v['meta.serialB'], v['meta.serialC']], ['SN-A1', 'SN-B1', 'SN-C1']);
  assert.equal(v['visual.eval'], 'Đạt');
  assert.equal(v['pol.eval'], 'Đạt');
  assert.equal(v['visual.text'], 'Sứ sạch, không nứt');
  assert.equal(state.type, 'TI');
  assert.ok(!warnings.some(w => /số chế tạo|ngày/i.test(w)), warnings.join('|'));
});

test('TI nhập BBTN: số chế tạo cách "/" chỉ nhận khi đủ 3; thiếu thì cảnh báo', () => {
  const c = ctx();
  let r = c.TiImportReport.parse(doc({ serial: 'SN-A1/SN-B1/SN-C1' }), 'x');
  assert.equal(r.state.v['meta.serialC'], 'SN-C1');
  r = c.TiImportReport.parse(doc({ serial: 'SN-A1, SN-B1' }), 'x');
  assert.ok(r.warnings.some(w => /Chỉ đọc được 2 số chế tạo/.test(w)));
  r = c.TiImportReport.parse(doc({ serial: '', date: '' }), 'x');
  assert.ok(r.warnings.some(w => /Không đọc được số chế tạo/.test(w)));
  assert.ok(r.warnings.some(w => /ngày thí nghiệm/.test(w)));
  assert.equal(c.TiImportReport.normDate('ngày 3 tháng 4 năm 2026'), '03/04/2026');
});

test('TI nhập BBTN: cách điện, tgδ (UST → sơ đồ 2, đổi chỗ khi trùng), nhãn hàng', () => {
  const c = ctx();
  const { state } = c.TiImportReport.parse(doc(), 'x');
  const v = state.v;
  assert.equal(v['ir.t'], '28');
  assert.equal(v['ti.ir.p.B'], '51000');
  assert.equal(v['ti.ir.w2.C'], '1600');
  assert.equal(state.cfg.lbl_ir.w1, 'Thứ cấp 1 – (TC 2 + Vỏ)');
  assert.equal(v['tgd.t'], '29');
  assert.equal(v['tgd.s1.A.tgd'], '0.30');
  assert.equal(v['tgd.s2.A.tgd'], '0.25');
  // pha B: UST đến trước → s2; GST → s1
  assert.equal(v['tgd.s2.B.c'], '501');
  assert.equal(v['tgd.s1.B.c'], '502');
});

test('TI nhập BBTN: từ hóa theo "+ Pha", hàng U treo qua bảng nối tiếp; không ghi pha → A + cảnh báo', () => {
  const c = ctx();
  let r = c.TiImportReport.parse(doc(), 'x');
  const v = r.state.v;
  assert.equal(v['ti.ex.B.w1u.p1'], '10');
  assert.equal(v['ti.ex.B.w1i.p4'], '0.04');
  assert.equal(v['ti.ex.B.w2u.p3'], '31');
  assert.equal(v['ti.ex.B.w2i.p1'], '0.11');
  assert.ok(!r.warnings.some(w => /Pha X/.test(w)));
  r = c.TiImportReport.parse(doc({ noPhase: true }), 'x');
  assert.equal(r.state.v['ti.ex.A.w1i.p2'], '0.02');
  assert.ok(r.warnings.some(w => /Pha X/.test(w)));
});

test('TI nhập BBTN: tỷ số (suy định mức khi các pha khớp), R một chiều quy đổi, điện áp xoay chiều', () => {
  const c = ctx();
  const { state, warnings, count } = c.TiImportReport.parse(doc(), 'x');
  const v = state.v;
  assert.equal(v['ti.ratio.w1s3.A'], '600.6');
  assert.equal(v['ti.ratio.w1s3.n'], '600');
  assert.equal(v['ti.ratio.w2s2.B'], '330');
  assert.equal(v['ti.ratio.w2s2.n'], undefined, 'pha B 330 sai số 0 % ≠ các pha khác → không suy');
  assert.ok(warnings.some(w => /Tỷ số định mức 1 hàng/.test(w)));
  assert.equal(v['dcr.t'], '75');
  assert.equal(v['ti.dcr.w1s3.C'], '1.12');
  assert.ok(warnings.some(w => /quy về 75/.test(w)));
  assert.equal(v['hv.meas.A.u'], '3');
  assert.equal(v['hv.meas.B.t'], '60');
  assert.equal(v['hv.meas.C.res'], 'Đạt');
  // bảng sau "THIẾT BỊ THÍ NGHIỆM" không đọc
  assert.ok(count > 20);
  // cấu hình cuộn: 2 cuộn; w1 đầu 3, w2 đầu 2 (khác mặc định)
  assert.equal(state.cfg.cores, 2);
  assert.equal(state.cfg.taps.w1, '3');
  assert.equal(state.cfg.taps.w2, '2');
});

test('TI nhập BBTN: file không có bảng thông tin chung → cảnh báo, ít ô số liệu', () => {
  const c = ctx();
  const r = c.TiImportReport.parse([P('Đo điện trở cách điện (MΩ):'), T([['Sơ cấp', '1', '2', '3']])], 'x');
  assert.ok(r.warnings.some(w => /BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG/.test(w)));
  assert.ok(r.warnings.some(w => /Chỉ đọc được 3 ô/.test(w)));
});
