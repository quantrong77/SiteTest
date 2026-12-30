'use strict';
// BBTN cũ dạng scan: tách lưới bảng trên ảnh (OcrGrid), bỏ phiếu đọc ô số, nhận lớp chữ OCR hỏng (PdfText.poorTextLayer),
// bộ đọc bảng mẫu NPTS3-CA (MbaScanReport). Ảnh và số liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, DOMAIN } = require('./harness');
const J = x => JSON.parse(JSON.stringify(x));

const ctx = load(DOMAIN.concat(['js/data/ocr-grid.js', 'js/data/pdf-text.js']));
const { OcrGrid, PdfText, MbaScanReport } = ctx;
const T = ctx.EquipmentTypes.get('MBA');

// ảnh trắng có đường kẻ đen dày 3 điểm ảnh
function canvas(w, h) {
  const g = new Uint8Array(w * h).fill(255);
  return {
    g, w, h,
    hline(y, x0, x1) { for (let t = 0; t < 3; t++) for (let x = x0; x <= x1; x++) g[(y + t) * w + x] = 0; },
    vline(x, y0, y1) { for (let t = 0; t < 3; t++) for (let y = y0; y <= y1; y++) g[y * w + x + t] = 0; },
    text(x, y) { for (let dy = 0; dy < 12; dy++) for (let dx = 0; dx < 4; dx++) g[(y + dy) * w + x + dx * 3] = 0; },
  };
}

test('tách lưới: bảng 4 hàng × 3 cột, ô cột đầu gộp 2 hàng; lưới đồ thị (nhiều cột hẹp) bị bỏ', () => {
  const c = canvas(1000, 1400);
  const ys = [100, 160, 220, 280, 340], xs = [100, 400, 650, 900];
  ys.forEach((y, i) => {
    // đường kẻ giữa hàng 1 và 2 không có ở cột đầu (ô gộp)
    if (i === 2) c.hline(y, 400, 900); else c.hline(y, 100, 900);
  });
  xs.forEach(x => c.vline(x, 100, 340));
  c.text(200, 200);
  // lưới đồ thị: 30 cột hẹp
  for (let y = 600; y <= 1000; y += 40) c.hline(y, 100, 900);
  for (let x = 100; x <= 900; x += 26) c.vline(x, 600, 1000);
  const tables = OcrGrid.detectTables(c.g, c.w, c.h);
  assert.equal(tables.length, 1);
  const t = tables[0];
  assert.deepEqual(J(t.rows.map(r => r.length)), [3, 3, 2, 3]);
  const merged = t.rows[1][0];
  assert.equal(merged.rowspan, 2);
  assert.ok(merged.y0 < 170 && merged.y1 > 270, 'ô gộp phủ hai hàng');
});

test('bỏ phiếu ô số: theo dãy chữ số, dấu thập phân lấy từ lần đọc có dấu', () => {
  assert.equal(OcrGrid.voteNumber([{ text: '2273', conf: 90 }, { text: '2273' }, { text: '227,3' }]), '227,3');
  assert.equal(OcrGrid.voteNumber([{ text: '222,5', conf: 90 }, { text: '2223', conf: 60 }, { text: '222.3', conf: 60 }]), '222,3');
  assert.equal(OcrGrid.voteNumber([{ text: 'RA,', conf: 50 }, { text: '235,9' }, { text: '2359' }]), '235,9');
  assert.equal(OcrGrid.voteNumber([{ text: 'abc' }]), '');
});

test('lớp chữ PDF hỏng (OCR tiếng Anh, tiếng Việt mất dấu) → OCR lại; lớp chữ tiếng Việt đúng hoặc ít chữ → giữ', () => {
  const words = s => s.split(' ').map((str, i) => ({ str, x: i * 10, y: 0, w: 8 }));
  const bad = words('DiQn trd c6ch diQn c6c cuQn ddy Measurement of winding insulation resistance Ddng tliQn vd t6n hao khdng tii '.repeat(3));
  const good = words('Điện trở cách điện các cuộn dây đo ở nhiệt độ môi trường Dòng điện và tổn hao không tải '.repeat(3));
  assert.equal(PdfText.poorTextLayer(bad), true);
  assert.equal(PdfText.poorTextLayer(good), false);
  assert.equal(PdfText.poorTextLayer(words('237,5 238,4 238,5 A-N B-N')), false);
});

test('sửa dấu thập phân theo cột, nhiệt độ trong đề mục, đối tượng đo', () => {
  assert.deepEqual(J(MbaScanReport.fixDecimals(['237,5', '2273', '229,9', '5 TẢ', '231,8'])), ['237,5', '227,3', '229,9', '', '231,8']);
  assert.deepEqual(J(MbaScanReport.fixDecimals(['7100', '8500'])), ['7100', '8500']);
  assert.equal(MbaScanReport.temperature('Đo ở nhiệt độ (Insulation resistance at the temperature) 30°C'), '30');
  assert.equal(MbaScanReport.temperature('4. Trị số tgδ các sứ đầu vào ở nhiệt độ: t=239C'), '23');
  assert.equal(MbaScanReport.temperature('t = 28 °C'), '28');
  const R = MbaScanReport.terminalRow;
  assert.deepEqual(['Cao+trung - Hạ+vỏ (HMV- LV+E)', 'Hạ - Cao+trung +vỏ (LV- HMV+E)', 'Cao+trung+Hạ-vỏ (HMLV-E)', 'Cao+trung- Hạ (HMV- LV)',
    'Cao+trung/ Hạ+Vỏ (H+MV/ LV-E)', 'Hạ/Cao+trung+Vỏ (LV/HMV - E)', 'Gông từ - Vỏ (Core – Earth)', 'Kẹp gông từ-Vỏ (Clamp – Earth)'].map(R),
  ['r0', 'r1', 'r2', 'r3', 'r0', 'r1', 'r6', 'r7']);
  assert.equal(MbaScanReport.reasonOf('TNĐK-Hạng mục sau 1 năm vận hành'), '1 năm sau lắp đặt');
});

// ---------- BBTN giả sau OCR theo ô ----------
let X = 0;
const row = (...cells) => { X = 100; return cells.map(c => { const [text, w = 200, rowspan = 1] = Array.isArray(c) ? c : [c]; const o = { x0: X, x1: X + w, text, rowspan }; X += w; return o; }); };
const page = (lines, tables) => Object.assign([], { pageWidth: 1660, pageHeight: 2340, lines: lines.map(([y0, text]) => ({ y0, text })), tables, scanned: true });

function fakeReport() {
  const cover = { y0: 300, rows: [
    row(['BIÊN BẢN THÍ NGHIỆM MÁY BIẾN ÁP LỰC (Power transformer test report)', 1400]),
    row(['Tên dự án/tên trạm (Project): Trạm thử nghiệm', 1400]),
    row(['Vị trí lắp đặt (Site): MBA-X', 1400]),
    row(['Hãng sản xuất (Manufacturer): HÃNG GIẢ', 700], ['Số chế tạo (Serial N°): SN-TEST-01', 700]),
    row(['Điện áp định mức (Rated voltage )(kV): 225/115/23', 700], ['Công suất (Rated power ) ( MVA): 250/250/50', 700]),
    row(['Tổ đấu dây (Vector group): VNa0d11', 700]),
    row(['Lý do thí nghiệm (Purpose of test): Thí nghiệm sau lắp đặt', 700], ['Ngày thí nghiệm (Dare): 5/3/2020', 700]),
    row(['Điều kiện môi trường(Ambient condition): t (Temp.) 25°C. Độ ẩm (Humidity) : 80 %', 1400]),
    row(['1. Kiểm tra bên ngoài (Visual inspection)', 1000], ['v', 100], ['Đạt/Pass', 300]),
  ] };
  const ir = { y0: 800, rows: [
    row(['Đối tượng đo (Tested terminals)', 300], 'Ris’', 'Reo’', 'Khe (DAR)', 'Điện áp đo (DC Voltage)'),
    row(['Cao+trung - Hạ+vỏ (HMV- LV+E)', 300], '7100', '8200', '1,15', '5000'),
    row(['Hạ - Cao+trung +vỏ (LV- HMV+E)', 300], '8500', '10700', '1.25', '5000'),
    row(['Gông từ - Vỏ (Core — Earth)', 300], '', '1000', '', '2500'),
  ] };
  const ir20 = { y0: 1300, rows: [row(['Đối tượng đo', 300], 'Ris’', 'Reo’', 'Khi', 'Điện áp'), row(['Cao +Trung~Hạ+vỏ (HV+MV~LV+E)', 300], '10650', '12300', '1,15', '/')] };
  const bushHead = { y0: 1700, rows: [
    row(['Pha (Phase)', 300], 'A', 'B', 'i', 'Điện áp đo (kV) (Test voltage)', 'Sơ đồ đo (Diagram)'),
    row(['Kiểu loại (type)', 300], 'SU-1', 'SU-1', 'SU-1', '/', '/'),
    row(['Số chế tạo (Serial N°)', 300], 'S-001', 'S-002', 'S-003', '/', '/'),
  ] };
  const p1 = page([[20, 'Số biên bản: 12 /NPTS3-CA']], [cover]);
  const p2 = page([[180, '1. Kiểm tra bên ngoài (Visual inspection): Bình thường'], [630, '3. Đo điện trở cách điện: (Insulation resistance): (MQ)'],
    [690, 'Đo ở nhiệt độ (Insulation resistance at the windings temperature) 30°C'],
    [1200, 'Điện trở cách điện cuộn dây quy đổi về 20°C; hệ số quy đổi K1 = 1,50'],
    [1500, '4. Tổ đấu dây (Vector group): Đúng như nhãn máy VNa0d11'],
    [1560, '4. Trị số tgd các sứ đầu vào ở nhiệt độ (tgδ of bushings at the temperature): t=239C'], [1630, 'Sứ phía 225 kV: (225kV bushings)']], [ir, ir20, bushHead]);
  // bảng sứ nối sang trang sau (không có hàng tiêu đề)
  X = 0;
  const bushCont = { y0: 80, rows: [
    row(['Giữa lõi - ty sứ (Core-test tap)', 150, 2], ['tgồi (%)', 150], '0,43', '0,45', '0,40', ['10kV', 200, 2], ['UST', 200, 2]),
    [{ x0: 250, x1: 400, text: 'Ci (pF)' }, { x0: 400, x1: 600, text: '379,8' }, { x0: 600, x1: 800, text: '378,5' }, { x0: 800, x1: 1000, text: '378,2' }],
  ] };
  const dcr = { y0: 900, rows: [
    row(['Nic (Tan)', 150], 'A-N', 'B-N', 'oN'),
    row(['1', 150], '237,5', '238,4', '238,5'),
    row(['2', 150], '2350', '235,9', '236,1'),
    row(['ló', 150], '234,4', '235,8', '5 TẢ'),
  ] };
  const dcrMv = { y0: 1500, rows: [row(['Nấc (Tap)', 150], 'Am-N', 'Bm-N', 'Cm-N'), row(['-', 150], '99,90', '99,93', '99,94')] };
  const p3 = page([[20, 'Số biên bản: /NPTS3-CA'], [600, '6. Điện trở một chiều các cuộn dây ở nhiệt độ (Winding resistance) t=30°C'],
    [700, 'a. Cuộn dây cao thế 225kV (H.V Winding): (mΩ)'], [1400, 'b. Cuộn dây trung thế 115 kV (M.V Winding): (mΩ)']], [bushCont, dcr, dcrMv]);
  const ratio = { y0: 600, rows: [
    row(['', 200], ['Pha A(Phase A)', 400], ['Pha N(Phase N)', 400]),
    row(['', 200], 'Tỷ số đo (Meas. Value)', 'Sai số (%) (Ratio error)', 'Tỷ số đo (Meas. Value)', 'Sai số (%) (Ratio error)'),
    row(['1SI-1S2', 200], '600/1,000', '-0,01', '800/1,003', '0,27'),
    row(['251-252', 200], '1200/1000', '0,11', '', ''),
  ] };
  const p4 = page([[100, '9. Kiểm tra biến dòng chân sứ (Bushing type current transformer testing)'],
    [150, 'a. Kiểm tra bên ngoài (General inspection): Bình thường'], [400, 'e. Tỷ số biến (Ratio)'], [500, 'Phía 225kV và trung tính']], [ratio]);
  return [p1, p2, p3, p4];
}

test('đọc BBTN scan giả: bìa, cách điện (bỏ bảng quy đổi 20 °C), sứ nối trang, R một chiều, tỷ số BCT', () => {
  const pages = fakeReport();
  assert.equal(MbaScanReport.detect(pages), true);
  const r = T.importPdfReport(pages, 'gia.pdf', { ocr: true });
  const v = r.state.v;
  assert.equal(r.state.imported.templateVersion, 'NPTS3-CA (scan)');
  assert.equal(r.reportNo, '12/NPTS3-CA');
  assert.equal(v['meta.serial'], 'SN-TEST-01');
  assert.equal(v['meta.date'], '05/03/2020');
  assert.equal(v['meta.reason'], 'Sau lắp đặt');
  assert.equal(v['meta.vector'], 'YNa0d11');
  assert.equal(v['meta.voltage'], '225/115/23 kV');
  assert.equal(v['meta.ambT'], '25');
  assert.equal(r.state.sum.ev.visual, 'Đạt');
  assert.equal(v['visual.eval'], 'Đạt');
  assert.equal(v['vector.result'], 'YNa0d11');
  assert.equal(v['visual.text'], 'Bình thường');
  // cách điện: R15, R60, điện áp đo; Kht app tự tính; bảng quy đổi 20 °C không ghi đè
  assert.equal(v['ir.t'], '30');
  assert.deepEqual([v['ir.meas.r0.r15'], v['ir.meas.r0.r60'], v['ir.meas.r1.r60'], v['ir.meas.r6.r60'], v['ir.meas.r0.u']], ['7100', '8200', '10700', '1000', '5000']);
  assert.equal(v['ir.meas.r0.kht'], undefined);
  // sứ 225 kV: cột "i" (OCR của C) vẫn là pha C; phần tgδ1 / C1 ở trang sau
  assert.equal(v['b.hv.t'], '23');
  assert.deepEqual([v['b.hv.meas.serial.C'], v['b.hv.meas.tgd1.A'], v['b.hv.meas.c1.C'], v['b.hv.meas.tgd1.u'], v['b.hv.meas.c1.d']], ['S-003', '0.43', '378.2', '10', 'UST']);
  // R một chiều: "oN" là C-N, "2350" → 235,0, "ló" là nấc 3, "5 TẢ" bỏ
  assert.deepEqual([v['dcr.hv.t1.C'], v['dcr.hv.t2.A'], v['dcr.hv.t3.B'], v['dcr.hv.t3.C'], v['dcr.mv.r.C'], v['dcr.hv.t']], ['238.5', '235.0', '235.8', undefined, '99.94', '30']);
  assert.equal(r.state.cfg.oltcWinding, 'HV');
  // BCT: tỷ số 600/1,000 → 600; "1200/1000" là 1200/1,000; pha N về biểu mẫu phía trung áp
  assert.deepEqual([v['bct.hv.ratio.w1s2.A'], v['bct.hv.ratio.w1s2.Ae'], v['bct.hv.ratio.w2s2.A'], v['bct.mv.ratio.w1s2.N']], ['600', '-0.01', '1200', '797.607']);
  assert.equal(v['bct.visual'], 'Bình thường');
  assert.ok(r.count >= 20, `đếm ${r.count} ô`);
  // trạng thái dựng được biểu mẫu và đánh giá không lỗi
  const schema = T.buildSchema(r.state.cfg);
  assert.ok(T.evaluate(r.state, null, schema).findings.length > 0);
});

test('PDF có lớp chữ thường (không có bảng OCR) → vẫn dùng bộ đọc mẫu BM.01', () => {
  const pages = [Object.assign([{ str: 'không phải BBTN', x: 0, y: 0, w: 10 }], { pageWidth: 595, pageHeight: 842 })];
  assert.equal(MbaScanReport.detect(pages), false);
  assert.throws(() => T.importPdfReport(pages, 'x.pdf', {}), /PTC3\/BM\.01/);
});

// ---------- OLTC ở cuộn trung áp, máy tự ngẫu, ba bảng tỷ số biến ----------
const RATIO = { hl: ['UAO/Uac', 'UBO/Uba', 'UCO/Ucb'], hm: ['UAO/UAmO', 'UBO/UBmO', 'UCO/UCmO'], ml: ['UAmO/Uac', 'UBmO/Uba', 'UCmO/Ucb'] };
const TAPS = [1, 2, 3, 4];
const tbl = (y0, ...rows) => ({ y0, rows });
function fakeMvReport(vector) {
  const p1 = page([[20, 'Số biên bản: 7/NPTS3-CA'], [600, '3. Đo điện trở cách điện (Insulation resistance)'], [900, 'Trị số tgδ các cuộn dây (tgδ of windings) t = 23⁰C'],
    [1200, '6. Winding DC resistance t=30°C'], [1250, 'a. Cuộn dây cao thế 225kV (H.V Winding)'], [1450, 'b. Cuộn dây trung thế 115kV (M.V Winding)']], [
    tbl(200, row(['BIÊN BẢN THÍ NGHIỆM MÁY BIẾN ÁP LỰC (Power transformer test report)', 1400]), row(['Điện áp định mức (kV): 225/115/23', 700], ['Tổ đấu dây (Vector group): ' + vector, 700])),
    tbl(700, row('Đối tượng đo', 'R15', 'R60', 'Kht', 'Điện áp đo'), row('Cao/Hạ,Vỏ (HV/LV&E)', '7000', '9000', '1,29', '5000'), row('Hạ/Cao,Vỏ (LV/HV&E)', '8000', '9900', '1,24', '5000')),
    tbl(1000, row('Đối tượng đo', 'tgδ (%)', 'C (pF)', 'Điện áp đo (kV)'), row('Cao/Hạ,Vỏ (HV/LV&E)', '0,21', '13000', '10'), row('Hạ/Cao,Vỏ (LV/HV&E)', '0,22', '14000', '10')),
    // cuộn cao áp không có bộ điều áp: cột đầu là pha A, không phải nấc
    tbl(1300, row('AO', 'BO', 'CO', 'ΔRmax (%)'), row('600,5', '601,2', '599,8', '0,2')),
    tbl(1500, row('Nắc (Tap)', 'AmO', 'BmO', 'CmO', 'ΔRmax (%)'), row('1', '310,0', '310,4', '309,8', '0,2'), row('2', '305,0', '305,3', '325,0', '6,4')),
  ]);
  // bảng R một chiều nối tiếp không tiêu đề; bảng cao/trung có phần trung/hạ bắt đầu ở giữa
  const p2 = page([[500, '7. Tỷ số biến (Voltage ratio)']], [
    tbl(60, row('3', '300,0', '300,2', '299,9', '0,1'), row('4', '295,0', '295,1', '294,9', '0,1')),
    tbl(600, row(...RATIO.hl), row('12,601', '12,602', '12,600')),
    tbl(900, row('Nấc', ...RATIO.hm), row('1', '1,700', '1,701', '1,700'), row('2', '1,730', '1,830', '1,731'), row('3', '1,760', '1,760', '1,761')),
  ]);
  const p3 = page([], [
    tbl(60, row('4', '1,790', '1,791', '1,790'), row('Nấc', ...RATIO.ml), ...TAPS.map(t => row(String(t), `7,${t}00`, `7,${t}01`, `7,${t}00`))),
    tbl(700, row('Nấc', 'Cột lạ', 'Cột khác'), row('1', '9,111', '9,222')),
  ]);
  return [p1, p2, p3];
}
const vals = (v, key) => ['A', 'B', 'C'].map(p => v[`${key}.${p}`]);

test('OLTC ở cuộn trung áp: chọn đúng cuộn, bảng nối trang tiếp nấc, ba bảng tỷ số về đúng chỗ', () => {
  const r = MbaScanReport.read(fakeMvReport('YNa0d11'), 'gia.pdf'), v = r.state.v;
  assert.equal(r.state.cfg.oltcWinding, 'MV');
  assert.deepEqual(vals(v, 'dcr.hv.r'), ['600.5', '601.2', '599.8']);
  assert.deepEqual(TAPS.map(t => v[`dcr.mv.t${t}.A`]), ['310.0', '305.0', '300.0', '295.0']);
  assert.equal(v['dcr.hv.t'], '30');
  assert.deepEqual(vals(v, 'ratio.hl.r'), ['12.601', '12.602', '12.600']);
  assert.deepEqual(TAPS.map(t => v[`ratio.hm.t${t}.A`]), ['1.700', '1.730', '1.760', '1.790']);
  assert.deepEqual(TAPS.map(t => v[`ratio.ml.t${t}.B`]), ['7.101', '7.201', '7.301', '7.401']);
  // tiêu đề không nhận ra: không đoán bảng, chỉ nhắc
  assert.ok(!Object.values(v).includes('9.111'));
  assert.ok(r.warnings.some(w => /không nhận ra tiêu đề bảng/.test(w)));
});

test('lệch pha bất thường: chỉ nhắc soát, giữ nguyên số trên biên bản', () => {
  const r = MbaScanReport.read(fakeMvReport('YNa0d11'), 'gia.pdf'), v = r.state.v;
  assert.equal(v['ratio.hm.t2.B'], '1.830');
  assert.equal(v['dcr.mv.t2.C'], '325.0');
  const w = r.warnings.filter(x => /lệch bất thường/.test(x));
  assert.equal(w.length, 2);
  assert.ok(w.some(x => /cao \/ trung, nấc 2.*pha B/.test(x)) && w.some(x => /trung áp, nấc 2.*pha C/.test(x)));
  assert.equal(MbaScanReport.phaseOutlier({ A: '100', B: '100', C: '101.9' }, 2), null);
});

test('"Cao/Hạ,Vỏ": máy tự ngẫu → hàng Cao+Trung kèm nhắc; máy khác → không ghi, liệt kê số', () => {
  const a = MbaScanReport.read(fakeMvReport('YNa0d11'), 'gia.pdf');
  assert.deepEqual(['ir.meas.r0.r60', 'ir.meas.r1.r60', 'wtgd.meas.r0.tgd', 'wtgd.meas.r1.c', 'wtgd.t'].map(k => a.state.v[k]), ['9000', '9900', '0.21', '14000', '23']);
  assert.ok(a.warnings.some(w => /tự ngẫu/.test(w)));
  const b = MbaScanReport.read(fakeMvReport('YNyn0d11'), 'gia.pdf');
  assert.ok(!Object.keys(b.state.v).some(k => /^(ir|wtgd)\.meas\./.test(k)));
  assert.equal(b.warnings.filter(w => /không nêu cuộn trung áp/.test(w)).length, 4);
  assert.ok(b.warnings.some(w => w.includes('9000')));
});

test('biểu mẫu thiếu hàng cho nấc: liệt kê số chưa nhập', () => {
  const p = fakeMvReport('YNa0d11');
  p[2].tables[0].rows.push(row('40', '6,000', '6,001', '6,000'));
  const r = MbaScanReport.read(p, 'gia.pdf');
  assert.ok(r.warnings.some(w => /không có chỗ cho 1 hàng.*nấc 40: 6,000/.test(w)));
});

// ---------- mẫu nhãn "(…)/ trị số", BCT ghi theo số hiệu CT, R một chiều đã quy về 75 °C ----------
function fakeSlashReport() {
  const p1 = page([[20, 'Số biên bản : 12.34 / NPTS 3/CA'], [900, '2. Dòng điện và tổn hao không tải ở điện áp thấp (No load current and no load loss)/']], [
    tbl(200, row(['BIÊN BẢN THÍ NGHIỆM MÁY BIẾN ÁP LỰC (Power transformer test report)', 1400]),
      row(['Tên dự án/tên trạm (Project)/ Trạm giả', 700], ['Số chế tạo (Serial N°)/ SN-GIA', 700]),
      row(['Điện áp định mức (Rated voltage)(kV)/(225±8x1,25%)/115/(24±2x2,5%)/11', 700], ['Tổ đấu dây (Vector group)/ YNa0d11', 700]),
      row(['Lý do thí nghiệm (Purpose of test)/ Sau lắp đặt', 700], ['Ngày thí nghiệm (Date)/ 7/11/2018', 700]),
      row(['Điều kiện môi trường(Ambient condition)/ t (Temp.)/ 31°C, Độ ẩm (Humidity)/ 61%', 1400])),
    tbl(1000, row('Đối tượng đo (Tested terminals)', 'U_o (V)', 'I_o (mA)', 'P_o (W)', 'Nối tắt (Short)'), row('A-B', '10,000', '12,1', '61,5', 'C-N'), row('B-C', '10,000', '12,2', '61,6', 'A-N'), row('A-C', '10,000', '17,3', '91,7', 'B-N')),
  ]);
  const p2 = page([[20, 'Số biên bản : 1234 / NPTS 3/CA'], [40, '5. Trị số tgδ các sứ đầu vào ở nhiệt độ (tgδ of bushings at the temperature)/ t= 30°C'], [60, 'a. Súr phía 220kV / (220kV bushings)'],
    [700, '7. Điện trở một chiều các cuộn dây ở nhiệt độ (Winding DC resistance) t = 35°C, qui đổi về 75°C'], [720, 'a. Cuộn dây cao thế 220kV (H,V Winding)/ (mΩ)'],
    [1200, '8. Tỷ số biến (Voltage ratio) (V/V)']], [
    tbl(100, row(['Số chế tạo (Serial N°)', 300], 'S-1', 'S-2', 'S-3', 'Điện áp đo (kV) (Test voltage)', 'Sơ đồ đo (Diagram)'),
      row(['Điện áp định mức (kV) (Rated voltage)', 300], '252', '252', '252', '/', '/'),
      row(['Giữa lõi - ty sứ (Core-test tap)', 150, 2], ['tgδ (%)', 150], '0,21', '0,22', '0,23', ['10', 200, 2], ['UST', 200, 2]),
      [{ x0: 250, x1: 400, text: 'C1 (pF)' }, { x0: 400, x1: 600, text: '301,1' }, { x0: 600, x1: 800, text: '302,2' }, { x0: 800, x1: 1000, text: '303,3' }],
      row(['Ty sứ - Vỏ (Test tap-Earth)', 150], ['tgδ (%)', 150], '0,51', '0,52', '0,53', '0,5', 'GAR')),
    tbl(800, row('', 'AN', 'BN', 'CN', 'ΔR_max(%)'), row('1', '641,00', '640,00', '640,50', '0,16'), row('2', '633,00', '632,00', '632,50', '0,16')),
    tbl(1300, row('Nấc (Tap)', 'UAN/UMnN', 'UBN/UBmN', 'UCN/UCmN'), row('1', '2,151', '2,152', '2,153')),
  ]);
  const three = (kind, ...p) => row('Cuộn dây (Winding)', 'Đầu phân dòng (Teminal)', ...p.map(x => [`Pha ${x} (Phase ${x})`, kind === 'ratio' ? 400 : 200]));
  const sub = n => [{ x0: 0, x1: 0, text: '' }].slice(1).concat(Array.from({ length: n * 2 }, (_, i) => ({ x0: 500 + i * 200, x1: 700 + i * 200, text: i % 2 ? 'Sai số (%) (Ratio error)' : 'Tỷ số đo (Meas, value)' })));
  // hàng nằm dưới ô gộp "CT…": thiếu ô đầu, vị trí cột giữ nguyên
  const under = (...c) => c.map((text, i) => ({ x0: 300 + i * 200, x1: 500 + i * 200, text }));
  const p3 = page([[20, 'Số biên bản : 12/34 / NPTS 3/CA'], [60, '12.Kiểm tra biến dòng chân sứ (Bushing type current transformer testing)/'], [100, 'd. Tỷ số biến (Ratio) /'], [150, '+ Sứ xuyên 220kV ( 220kV bushing)'],
    [600, '+ Sứ xuyên trung tính (neutral bushing)'], [900, 'e. Điện trở một chiều ở nhiệt độ (Winding resistance at the temperature) t = 75°C; (Ω)'], [950, '+ Phía 110kV và trung tính']], [
    tbl(200, three('ratio', 'A', 'B', 'C'), sub(3), row('CT1,CT2,CT3', 'S1-S2', '400/0,9950', '-0,50', '400/1,0000', '0,00', '400/1,0000', '0,00'),
      under('S1-S3', '800/10000', '0,00', '800/1,0000', '0,00', '800/1,0000', '0,00'), under('S2-S3', '400/0,9970', '-0,30', '400/1,0000', '0,00', '400/1,0000', '0,00'),
      row('CT15', 'S1-S2', '-', '-', '400/1,0100', '1,00', '-', '-')),
    tbl(700, row('Cuộn dây (Winding)', 'Đầu', ['Pha N (Phase N)', 400], 'Cuộn dây (Winding)', 'Đầu', ['Pha N (Phase N)', 400]),
      [500, 700, 1300, 1500].map((x, i) => ({ x0: x, x1: x + 200, text: i % 2 ? 'Sai số (%)' : 'Tỷ số đo' })),
      row('CT13', 'S1-S2', '400/1,0020', '0,20', 'CT14', 'S1-S2', '400/1,0010', '0,10')),
    tbl(1000, three('dcr', 'Am', 'Bm', 'Cm', 'N'), row('CT7,CT8', 'S1-S2', '1,901', '1,902', '1,903', '1,9406'), under('S1-S3', '3,201', '3,202', '3,203', '-'), under('S1-S4', '1,501', '1,502', '1,503', '-')),
  ]);
  return [p1, p2, p3];
}
test('mẫu nhãn "(…)/": bìa, số biên bản nhiều trang, sứ không ghi pha, không tải, tỷ số thiếu một tiêu đề', () => {
  const r = MbaScanReport.read(fakeSlashReport(), 'gia.pdf'), v = r.state.v;
  assert.deepEqual(['project', 'serial', 'voltage', 'vector', 'reason', 'date', 'ambT', 'hum'].map(k => v['meta.' + k]),
    ['Trạm giả', 'SN-GIA', '225/115/24/11 kV', 'YNa0d11', 'Sau lắp đặt', '07/11/2018', '31', '61']);
  assert.equal(r.reportNo, '1234/NPTS3-CA');
  assert.deepEqual([v['b.hv.meas.serial.C'], v['b.hv.meas.tgd1.A'], v['b.hv.meas.c1.B'], v['b.hv.meas.c1.d'], v['b.hv.meas.tgd2.C'], v['b.hv.meas.tgd2.d']], ['S-3', '0.21', '302.2', 'UST', '0.53', 'GAR']);
  assert.deepEqual([...vals(v, 'b.hv.meas.ur'), v['b.hv.meas.ur.u']], ['252', '252', '252', undefined]);
  // "Uo (V)" = 10,000 mà P > U·I → thật ra là kV; "A-C" là cặp C-A
  assert.deepEqual([v['nl.hv.AB.u'], v['nl.hv.CA.i'], v['nl.hv.CA.p']], ['10', '0.0173', '91.7']);
  assert.deepEqual(vals(v, 'ratio.hm.t1'), ['2.151', '2.152', '2.153']);
});
test('không tải trên cuộn cao áp in "Uo (V)", "Io (A)": nhập theo kV và mA', () => {
  const pages = fakeSlashReport(), t = pages[0].tables[1];
  t.rows[0][2].text = 'I_o (A)';
  const r = MbaScanReport.read(pages, 'gia.pdf'), v = r.state.v;
  assert.deepEqual([v['nl.hv.AB.u'], v['nl.hv.AB.i'], v['nl.hv.CA.i'], v['nl.hv.AB.p']], ['10', '0.0121', '0.0173', '61.5']);
  assert.ok(r.warnings.some(w => /đã nhập theo kV và mA/.test(w)));
});
test('R một chiều ghi "qui đổi về 75 °C": lưu số đo, quy đổi lại đúng số trên biên bản', () => {
  const r = MbaScanReport.read(fakeSlashReport(), 'gia.pdf'), v = r.state.v;
  assert.equal(v['dcr.hv.t'], '35');
  assert.equal(r.state.cfg.dcrRefT, '75');
  assert.deepEqual(vals(v, 'dcr.hv.t1').map(x => (x * (235 + 75) / (235 + 35)).toFixed(2)), ['641.00', '640.00', '640.50']);
});
test('biến dòng chân sứ ghi theo số hiệu CT: nhóm CT → cuộn, hai nhóm trung tính cạnh nhau, đoạn không từ S1 chỉ nhắc', () => {
  const r = MbaScanReport.read(fakeSlashReport(), 'gia.pdf'), v = r.state.v, g = k => v['bct.' + k];
  assert.deepEqual([g('hv.ratio.w1s2.A'), g('hv.ratio.w1s2.Ae'), g('hv.ratio.w1s3.A'), g('hv.ratio.w2s2.B'), g('hv.ratio.w2s2.A')], ['402.01', '-0.50', '800', '396.04', undefined]);
  assert.deepEqual([g('mv.ratio.w1s2.N'), g('mv.ratio.w2s2.N'), g('mv.ratio.w2s2.Ne')], ['399.202', '399.6', '0.10']);
  assert.deepEqual([g('t_dcr'), g('mv.dcr.w1s2.N'), g('mv.dcr.w1s3.C'), g('mv.dcr.w1s4.A')], ['75', '1.9406', '3.203', undefined]);
  assert.ok(r.warnings.some(w => /S2-S3: 400\/0,9970/.test(w)) && r.warnings.some(w => /S1-S4.*ghi nhầm đầu dây/.test(w)));
});
test('số biên bản viết tay: ưu tiên số có trong tên file, không thì số nhiều trang đọc giống nhau', () => {
  const L = ['Số biên bản : 5648 / NPTS 3/CA', 'Số biên bản : 56/78 / NPTS 3/CA', 'Số biên bản : 5648 / NPTS 3/CA'];
  assert.equal(MbaScanReport.reportNoOf(L, 'x_5678-NPTS3-CA.pdf').no, '5678');
  assert.deepEqual([MbaScanReport.reportNoOf(L, 'x.pdf').no, MbaScanReport.reportNoOf(L, 'x.pdf').sure], ['5648', false]);
});
test('tên biên bản ở trang 1 → loại thiết bị', () => {
  const t = ctx.ImportCommon.titleType;
  assert.deepEqual(['BIÊN BẢN THÍ NGHIỆM MÁY BIỂN ÁP LỰC', 'BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT', 'BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN', 'BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP',
    'BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY', 'BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ', 'BIÊN BẢN THÍ NGHIỆM KHÁNG DẦU', 'KẾT QUẢ THÍ NGHIỆM'].map(t), ['MBA', 'MC', 'TI', 'TU', 'DCL', 'KK', 'KH', '']);
});

test('nhiệt độ với số 0 viết trên, đề mục "Winding DC resistance", tiêu đề tỷ số', () => {
  assert.equal(MbaScanReport.temperature('t = 23⁰C'), '23');
  assert.equal(MbaScanReport.heading('Winding DC resistance', []).sec, 'dcr');
  const g = t => { const c = MbaScanReport.ratioCol(t); return c && c.grid + c.ph; };
  assert.deepEqual(['UAB/UAmBm', 'UCO/UCmO', 'UBO/Uba', 'UAmBm/Uab', 'UBmO/Uba', 'Sai số (%)'].map(g),
    ['ratio.hmA', 'ratio.hmC', 'ratio.hlB', 'ratio.mlA', 'ratio.mlB', null]);
});

test('biến dòng chân sứ: bảng nối trang dùng tiêu đề trang trước; đầu "S1-S2" chỉ nhắc', () => {
  const p1 = page([[20, 'BIÊN BẢN THÍ NGHIỆM MÁY BIẾN ÁP LỰC'], [500, '9. Kiểm tra biến dòng chân sứ (Bushing type current transformer testing)'], [550, 'b. Đo điện trở cách điện (Insulation resistance)'],
    [900, 'e. Tỷ số biến (Ratio)'], [950, 'Phía 115kV']], [
    tbl(100, row('Điện áp định mức (kV): 225/115/23')),
    tbl(600, row('Cuộn dây', 'Pha A', 'Pha B', 'Pha C'), row('Phía 115kV', '', '', ''), row('Thứ cấp 1', '>2000', '>2000', '>2000')),
    tbl(1000, row(['', 200], ['Pha Am', 400], ['Pha Bm', 400]), row('', 'Tỷ số đo', 'Sai số (%)', 'Tỷ số đo', 'Sai số (%)'), row('1S1-1S2', '800/1,000', '0,02', '800/1,001', '0,03')),
  ]);
  const p2 = page([], [tbl(60, row('1S1-1S3', '1200/1,000', '0,04', '1200/1,000', '0,05'), row('S1-S2', '2000/3,000', '0,17', '', ''))]);
  const r = MbaScanReport.read([p1, p2], 'gia.pdf'), v = r.state.v;
  assert.deepEqual([v['bct.mv.ir.w1.C'], v['bct.mv.ratio.w1s2.B'], v['bct.mv.ratio.w1s3.A'], v['bct.mv.ratio.w1s3.Be']], ['>2000', '799.201', '1200', '0.05']);
  assert.ok(r.warnings.some(w => /S1-S2.*2000\/3,000.*chưa nhập/.test(w)));
});
