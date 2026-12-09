// KH: đọc BBTN kháng dầu cũ dạng PDF (dòng chữ theo toạ độ). Số liệu, số chế tạo, tên trạm đều giả; bố cục cột theo mẫu đơn vị.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, KH } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], KH));
// dòng: [trang, y, [[chữ, x0, x1], …]]
const L = (page, y, cells) => {
  const chunks = cells.map(([t, x0, x1]) => ({ t, x0, x1, cx: (x0 + x1) / 2 }));
  return { page, y, chunks, text: chunks.map(c => c.t).join(' ') };
};

function head(serial, extra = []) {
  return [
    L(0, 660, [['BIÊN BẢN THÍ NGHIỆM KHÁNG DẦU', 220, 426]]),
    L(0, 624, [['Tên dự án/tên trạm (Project): Trạm thử X', 84, 300]]),
    L(0, 592, [[`Hãng sản xuất (Manufacturer): HÃNG Y Số chế tạo (Serial N0): ${serial}`, 84, 475]]),
    L(0, 576, [['Năm sản xuất (Year of manufacture): 2020', 84, 273], ['Kiểu loại (Type): Shunt reactor', 320, 515]]),
    L(0, 560, [['Công suất (Rated power): 65 (MVAr)', 84, 250], ['Điện áp định mức (Rated voltage): 500 (kV)', 320, 516]]),
    L(0, 545, [['Dòng định mức (Rated current): 75 (A)', 84, 257], ['Tổ đấu dây (Vector group): YN', 320, 460]]),
    L(0, 528, [['Lý do thí nghiệm (Purpose of test): Định kỳ 3 năm Ngày thí nghiệm (Date): 15/10/2026', 84, 481]]),
    L(0, 512, [['Điều kiện môi trường (Ambient condition): t (Temp.) = 31 ºC ,', 84, 364], ['Độ ẩm (Humidity) = 60 %', 378, 494]]),
    L(0, 468, [['1. Kiểm tra bên ngoài (Visual inspection)', 85, 270], ['✓', 466, 474], ['Đạt', 513, 529]]),
    L(0, 300, [['KẾT LUẬN (Conclusion): Đạt yêu cầu', 82, 367]]),
    ...extra,
    L(1, 761, [['KẾT QUẢ THÍ NGHIỆM', 242, 398]]),
    L(1, 729, [['1. Kiểm tra bên ngoài (Visual inspection):', 83, 274]]),
    L(1, 714, [['Bình thường', 83, 138]]),
  ];
}
const irHdr = y => [
  L(1, y, [['Đối tượng đo', 125, 183], ['Điện áp đo (V)', 477, 543]]),
  L(1, y - 6, [['R', 239, 246], ['R', 287, 294], ['R', 332, 339], ['K', 384, 392], ['PI', 434, 444]]),
  L(1, y - 9, [['15', 246, 255], ['60', 294, 303], ['600', 339, 353], ['ht', 392, 399]]),
];
const bHdr = y => [
  L(1, y, [['Pha', 136, 152], ['(kV)', 470, 490], ['Sơ đồ đo', 513, 552]]),
  L(1, y - 7, [['A', 232, 240], ['B', 293, 301], ['C', 355, 362], ['N', 417, 425]]),
  L(1, y - 13, [['(Phase)', 127, 161], ['(Test', 469, 491], ['(Diagram)', 509, 556]]),
];
const dcrHdr = (pg, y) => [
  L(pg, y, [['∆R', 228, 242], ['∆R', 343, 357], ['∆R', 458, 472], ['∆R', 508, 522]]),
  L(pg, y - 2, [['AN', 242, 255], ['BN', 357, 370], ['CN', 472, 485], ['(A,B,C)', 522, 551]]),
  L(pg, y - 6, [['(Tested', 102, 135], ['AN', 177, 193], ['BN', 291, 306], ['CN', 406, 421]]),
];

test('KH nhập PDF: kháng 3 pha chung — trang 1, cách điện + lõi, sứ (nhãn nhiều dòng, U / sơ đồ gộp hàng), tgδ, R, trở kháng, BCT', () => {
  const C = ctx();
  const lines = head('KH-T01').concat(
    [L(1, 699, [['2. Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):', 83, 404]]), L(1, 681, [['Đo ở nhiệt độ: 52 C', 84, 174]])],
    irHdr(662),
    [
      L(1, 634, [['(A,B,C,N) – Vỏ (A,B,C,N –', 92, 216]]),
      L(1, 627, [['11000', 235, 263], ['15000', 283, 310], ['1.364', 379, 404], ['5000', 499, 521]]),
      L(1, 606, [['Lõi từ - Vỏ', 129, 179]]),
      L(1, 599, [['/', 247, 250], ['6000', 285, 307], ['/', 342, 345], ['/', 390, 393], ['/', 437, 440], ['2500', 499, 521]]),
      L(1, 549, [['Lõi từ - Gông từ', 118, 190]]),
      L(1, 543, [['/', 247, 250], ['5000', 285, 307], ['/', 342, 345], ['/', 390, 393], ['/', 437, 440], ['2500', 499, 521]]),
      L(1, 519, [['Điện trở cách điện quy đổi về 20 C (…); Hệ số quy đổi K=', 83, 548]]),
      L(1, 457, [['40000', 231, 267], ['55000', 279, 314], ['5000', 499, 521]]),
      L(1, 435, [['3. Trị số tgδ các sứ đầu vào (Tgδ of bushings):', 83, 296]]),
      L(1, 417, [['Đo ở nhiệt độ: t= 41 C', 84, 186]]),
    ],
    bHdr(386),
    [
      L(1, 345, [['KIEU 1550-', 210, 261], ['KIEU 1550-', 272, 323], ['KIEU 1550-', 333, 384], ['OIP', 412, 430]]),
      L(1, 332, [['Kiểu loại (Type)', 108, 180], ['550-B', 215, 257], ['550-B', 276, 318], ['550-B', 337, 380], ['Condenser', 398, 445], ['/', 478, 481]]),
      L(1, 304, [['Hãng sản xuất', 112, 175]]),
      L(1, 298, [['HANG', 226, 246], ['HANG', 287, 307], ['HANG', 348, 369], ['HANG2', 406, 436]]),
      L(1, 277, [['0', 184, 189]]),
      L(1, 274, [['Số chế tạo (Serial N )', 95, 192], ['S-A', 219, 252], ['S-B', 281, 314], ['S-C', 342, 375], ['S-N', 407, 435]]),
      L(1, 256, [['tgδ (%)', 162, 195], ['0.35', 223, 248], ['0.29', 285, 310], ['0.31', 346, 371], ['0.19', 409, 433]]),
      L(1, 248, [['10', 474, 485], ['UST', 522, 543]]),
      L(1, 245, [['Giữa lõi - ty sứ', 84, 151]]),
      L(1, 239, [['C1 (pF)', 161, 196], ['580.5', 221, 251], ['577.8', 282, 312], ['570.7', 346, 371], ['269.3', 406, 436]]),
      L(1, 222, [['Rcđ (MΩ)', 156, 201], ['/', 531, 534]]),
      L(1, 205, [['tgδ (%)', 162, 195], ['1.4', 223, 248], ['1.6', 285, 310], ['1.3', 349, 368], ['0.5', 409, 433]]),
      L(1, 201, [['Ty sứ - Vỏ', 93, 141]]),
      L(1, 197, [['0.5', 473, 487], ['GAR', 521, 544]]),
      L(1, 188, [['(Test tap-', 96, 139], ['C2 (pF)', 161, 196], ['910', 221, 251], ['968', 282, 312], ['914', 343, 374], ['670', 406, 436]]),
      L(1, 171, [['Rcđ (MΩ)', 156, 201], ['2000', 225, 247], ['2000', 286, 308], ['2000', 347, 369], ['2000', 410, 432], ['1', 477, 483]]),
      L(1, 153, [['Trị số tgδ sứ quy đổi về 20 C (…); loại sứ: OIP; Hệ số quy đổi K = 1.2', 83, 534]]),
      L(1, 119, [['A', 232, 240], ['B', 293, 301], ['C', 355, 362], ['N', 417, 425]]),
      L(1, 100, [['tgδ (%)', 162, 195], ['0.29', 223, 248]]),
      L(2, 658, [['4. Trị số tgδ các cuộn dây (Tgδ of windings):', 83, 289]]),
      L(2, 639, [['Đo ở nhiệt độ: t= 52 C', 84, 186]]),
      L(2, 621, [['Đối tượng đo', 139, 198], ['tgδ (%)', 285, 318], ['C (pF)', 373, 402], ['Điện áp đo (kV)', 426, 498], ['Sơ đồ đo', 510, 550]]),
      L(2, 592, [['(A,B,C,N) – Vỏ (A,B,C,N – Earth)', 91, 245], ['0.25', 289, 314], ['9200.5', 370, 400], ['10', 456, 467], ['GND', 518, 542]]),
      L(2, 574, [['Trị số tgδ cuộn dây quy đổi về 20 C (…); Hệ số quy đổi K =4.092', 83, 519]]),
      L(2, 530, [['0.06', 289, 314], ['9200.5', 370, 400]]),
      L(2, 514, [['5. Điện trở một chiều các cuộn dây (Winding resistance mesuament):', 83, 395]]),
      L(2, 496, [['Đo ở nhiệt độ: t= 50 C', 84, 186]]),
    ],
    dcrHdr(2, 470),
    [
      L(2, 411, [['(DC', 109, 128], ['5440', 168, 199], ['5408', 284, 314], ['5421', 399, 429], ['0.59', 517, 541]]),
      L(2, 371, [['6. Đo trở kháng (Measurement of impedance):', 83, 294]]),
      L(2, 347, [['AN', 290, 306], ['BN', 393, 409], ['CN', 498, 513]]),
      L(2, 319, [['3708', 276, 317], ['3707', 383, 419], ['3711', 485, 526]]),
      L(2, 297, [['7. Đo hàm lượng ẩm trong cách điện cứng (Moisture content in solid insulation):', 83, 450]]),
      L(2, 280, [['Độ ẩm cách điện cứng: 1,2 %', 83, 250]]),
      L(2, 266, [['8. Kiểm tra biến dòng chân sứ (Bushing type current transformer testing):', 83, 417]]),
      L(2, 251, [['a. Kiểm tra bên ngoài (General inspection):', 83, 282]]),
      L(2, 235, [['Bình thường', 83, 138]]),
      L(2, 217, [['b. Đo điện trở cách điện ở nhiệt độ (Insulation resistance at the temperature) t= 41 C, (MΩ).', 84, 505]]),
      L(2, 200, [['b.1 Biến dòng có 4 cuộn nhị thứ:', 83, 235]]),
      L(2, 120, [['Cuộn dây', 156, 199], ['Pha A', 295, 322], ['Pha B', 366, 393], ['Pha C', 438, 464], ['Pha N', 508, 536]]),
      L(2, 92, [['Thứ cấp 1 – (TC 2, 3, 4 + Vỏ)', 101, 255]]),
      L(2, 78, [['(1', 90, 99], ['Sec. Winding - 2', 108, 181], ['1000', 297, 319], ['1100', 369, 391], ['1200', 440, 462], ['1300', 511, 533]]),
      L(3, 779, [['Thứ cấp 4 – (TC 1, 2, 3 + Vỏ)', 101, 255], ['900', 371, 388]]),
      L(3, 558, [['b.2 Biến dòng có 5 cuộn nhị thứ:', 83, 235]]),
      L(3, 387, [['d. Kiểm tra ký hiệu đầu cực tính các pha (Verification of terminal markings):', 83, 435]]),
      L(3, 370, [['Đúng cực tính S1-S2', 83, 200]]),
      L(3, 57, [['((END))', 301, 339]]),
    ]);
  const out = C.KhImportReport.parseLines(lines, 'kh.pdf'), v = out.state.v, cfg = out.state.cfg;
  assert.equal(cfg.unit, '');
  assert.equal(cfg.coreGround, '1');
  assert.equal(cfg.bctCores, '4');
  assert.equal(v['meta.serial'], 'KH-T01');
  assert.equal(v['meta.manuf'], 'HÃNG Y');
  assert.equal(v['meta.reason'], 'Định kỳ 3 năm');
  assert.equal(v['meta.date'], '15/10/2026');
  assert.equal(v['meta.power'], '65');
  assert.equal(v['meta.voltage'], '500');
  assert.equal(v['meta.ambT'], '31');
  assert.equal(v['visual.eval'], 'Đạt');
  assert.equal(v['visual.text'], 'Bình thường');
  // cách điện: chỉ số dưới "15 60 600" không phải số liệu; Kht app tự tính; bảng quy đổi 20 °C bỏ qua
  assert.equal(v['ir.t'], '52');
  assert.equal(v['kh.ir.w.r15'], '11000');
  assert.equal(v['kh.ir.w.r60'], '15000');
  assert.equal(v['kh.ir.w.r600'], undefined);
  assert.equal(v['kh.ir.w.u'], '5000');
  assert.equal(v['kh.core.core.r60'], '6000');
  assert.equal(v['kh.core.cc.r60'], '5000');
  // sứ
  assert.equal(v['b.t'], '41');
  assert.equal(v['b.btype'], 'OIP');
  assert.equal(v['kh.b.type.A'], 'KIEU 1550-550-B');
  assert.equal(v['kh.b.type.N'], 'OIP Condenser');
  assert.equal(v['kh.b.manuf.N'], 'HANG2');
  assert.equal(v['kh.b.serial.C'], 'S-C');
  assert.equal(v['kh.b.tgd1.A'], '0.35');
  assert.equal(v['kh.b.c1.N'], '269.3');
  assert.equal(v['kh.b.tgd2.B'], '1.6');
  assert.equal(v['kh.b.c2.C'], '914');
  assert.equal(v['kh.b.r2.N'], '2000');
  assert.equal(v['kh.b.tgd1.u'], '10');
  assert.equal(v['kh.b.tgd1.d'], 'UST');
  assert.equal(v['kh.b.tgd2.u'], '0.5');
  assert.equal(v['kh.b.tgd2.d'], 'GAR');
  assert.equal(v['kh.b.r2.u'], '1');
  // tgδ cuộn dây, R một chiều (cột ∆R bỏ), trở kháng, độ ẩm
  assert.equal(v['kh.wtgd.w.tgd'], '0.25');
  assert.equal(v['kh.wtgd.w.c'], '9200.5');
  assert.equal(v['kh.wtgd.w.d'], 'GND');
  assert.equal(v['dcr.t'], '50');
  assert.deepEqual(['A', 'B', 'C'].map(p => v[`kh.dcr.m.${p}`]), ['5440', '5408', '5421']);
  assert.deepEqual(['A', 'B', 'C'].map(p => v[`kh.imp.z.${p}`]), ['3708', '3707', '3711']);
  assert.equal(v['moist.val'], '1,2');
  // BCT
  assert.equal(v['bct.visual'], 'Bình thường');
  assert.equal(v['bct.t_ir'], '41');
  assert.equal(v['bct.ir.w1.N'], '1300');
  assert.equal(v['bct.ir.w4.B'], '900');   // số liệu trên dòng nhãn, sang trang
  assert.equal(v['bct.polarity'], 'Đúng cực tính S1-S2');
  assert.ok(out.count > 20);
  assert.ok(!out.warnings.some(w => /số chế tạo|ngày/i.test(w)));
});

test('KH nhập PDF: một máy của tổ 3 pha rời — nhận pha theo số liệu, tỷ số / R một chiều BCT theo đầu phân dòng', () => {
  const C = ctx();
  const ratioHdr = [
    L(3, 406, [['Pha A', 219, 246], ['Pha B', 312, 339], ['Pha C', 405, 432], ['Pha N', 498, 525]]),
    L(3, 386, [['Đầu phân', 139, 181]]),
    L(3, 380, [['Cuộn dây', 86, 129], ['Tỷ số đo', 191, 229], ['Sai số', 243, 270], ['Tỷ số đo', 284, 322], ['Sai số', 336, 363],
      ['Tỷ số đo', 377, 415], ['Sai số', 429, 456], ['Tỷ số đo', 470, 508], ['Sai số', 522, 549]]),
  ];
  const lines = head('KH-T02/2').concat(
    [L(2, 514, [['5. Điện trở một chiều các cuộn dây (Winding resistance mesuament):', 83, 395]]), L(2, 496, [['Đo ở nhiệt độ: t= 42 C', 84, 186]])],
    dcrHdr(2, 470),
    [
      L(2, 440, [['2.6', 285, 310]]),
      L(2, 371, [['6. Đo trở kháng (Measurement of impedance):', 83, 294]]),
      L(2, 347, [['AN', 290, 306], ['BN', 393, 409], ['CN', 498, 513]]),
      L(2, 319, [['1917', 383, 419]]),
      L(2, 266, [['8. Kiểm tra biến dòng chân sứ (Bushing type current transformer testing):', 83, 417]]),
      L(3, 470, [['e. Tỷ số biến (Ratio):', 83, 178]]),
      L(3, 455, [['e.1 Biến dòng có 4 cuộn nhị thứ:', 83, 233]]),
      L(3, 424, [['e.2 Biến dòng có 5 cuộn nhị thứ:', 83, 233]]),
    ],
    ratioHdr,
    [
      L(3, 324, [['S1-S2', 146, 173]]), L(3, 307, [['S1-S3', 146, 173], ['192.5', 288, 318], ['0.1', 340, 360]]), L(3, 298, [['1', 105, 110]]),
      L(3, 290, [['S1-S4', 146, 173]]), L(3, 273, [['S1-S5', 146, 173]]),
      L(3, 256, [['S1-S2', 146, 173], ['96.2', 288, 318]]), L(3, 231, [['2', 105, 110]]), L(3, 222, [['S1-S4', 146, 173]]), L(3, 205, [['S1-S5', 146, 173]]),
      L(4, 778, [['5', 105, 110], ['S1-S3', 146, 173], ['193.2', 288, 318]]),
      L(4, 701, [['f. Điện trở một chiều cuộn nhị thứ (Measurement of secondary winding resistance):', 81, 459]]),
      L(4, 683, [['Đo ở nhiệt độ: 33 C:', 82, 177]]),
      L(4, 634, [['f.2 Biến dòng điện có 5 cuộn nhị thứ:', 81, 254]]),
      L(4, 617, [['Cuộn dây', 100, 142], ['Đầu phân dòng', 167, 234], ['Pha A', 267, 294], ['Pha B', 346, 373], ['Pha C', 425, 452], ['Pha N', 504, 532]]),
      L(4, 571, [['1S1-1S3', 182, 220], ['0.43', 350, 369]]),
      L(4, 486, [['2S1-1S4', 182, 220], ['0.5', 350, 369]]),     // phiếu gõ nhầm "1S4": cuộn theo chữ số đầu
      L(4, 317, [['5', 118, 124], ['5S1-5S2', 182, 220], ['0.38', 350, 369], ['0.2', 510, 530]]),
      L(4, 220, [['THIẾT BỊ THÍ NGHIỆM (Testing instruments):', 71, 304]]),
    ]);
  const out = C.KhImportReport.parseLines(lines, 'kh-b.pdf'), v = out.state.v, cfg = out.state.cfg;
  assert.equal(cfg.unit, 'B');
  assert.equal(cfg.bctCores, '5');
  assert.equal(v['meta.serial'], 'KH-T02/2');
  assert.equal(v['kh.dcr.m.B'], '2.6');
  assert.equal(v['kh.imp.z.B'], '1917');
  assert.equal(v['bct.ratio.w1s3.B'], '192.5');
  assert.equal(v['bct.ratio.w1s3.Be'], '0.1');
  assert.equal(v['bct.ratio.w2s2.B'], '96.2');
  // cuộn cuối chỉ có một hàng (S1-S2) trong biểu mẫu → số liệu "S1-S3" đưa vào hàng đó, kèm cảnh báo
  assert.equal(v['bct.ratio.w5s2.B'], '193.2');
  assert.ok(out.warnings.some(w => /cuộn 5 S1-S3/.test(w)));
  assert.equal(v['bct.t_dcr'], '33');
  assert.equal(v['bct.dcr.w1s3.B'], '0.43');
  assert.equal(v['bct.dcr.w2s4.B'], '0.5');
  assert.equal(v['bct.dcr.w5s2.B'], '0.38');
  assert.equal(v['bct.dcr.w5s2.N'], '0.2');
  // dùng được ngay: đánh giá chạy với cấu hình đọc được
  const T = C.EquipmentTypes.get('KH');
  const res = T.evaluate(out.state, null, T.buildSchema(out.state.cfg), {});
  assert.equal(res.sec.dcr.text, 'Đạt');
});

test('KH nhập: không phải BBTN kháng → báo lỗi; .docx chưa hỗ trợ', () => {
  const C = ctx();
  const T = C.EquipmentTypes.get('KH');
  assert.equal(T.features.importReport, true);
  const page = [{ str: 'BIÊN BẢN THÍ NGHIỆM MÁY BIẾN ÁP', x: 100, y: 700, w: 200 }];
  assert.throws(() => T.importPdfReport([page], 'x.pdf'), /không phải BBTN kháng dầu/);
  assert.throws(() => T.importReport({}, 'x.docx'), /chỉ đọc BBTN dạng PDF/);
});
