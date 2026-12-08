// C107 GĐ 1.6: đọc BBTN TI cũ dạng PDF — dựng lại bảng từ toạ độ chữ (TiImportReport.blocksOfPdf / readPdf).
// Trang PDF giả lập bằng mảng { str, x, y, w } như PdfText.extract trả về; số chế tạo SN-…, số đo bịa, không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TI } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TI));
// một dòng: [[x, chữ], …] — bề rộng ước 5 pt/ký tự
const L = (y, cells) => cells.map(([x, s]) => ({ str: s, x, y, w: s.length * 5 }));
const page = (n, total, ...lines) => [
  ...L(812, [[493, 'MAU/BM.01']]), ...L(796, [[386, 'Số biên bản: 001/TEST']]),
  ...lines.flat(),
  ...L(16, [[286, `Trang ${n}/${total}`]]),
];

function pages() {
  const p1 = page(1, 3,
    L(659, [[194, 'BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN']]),
    L(626, [[57, 'Tên dự án/tên trạm (Project): Trạm thử X']]),
    L(594, [[57, 'Hãng sản xuất (Manufacturer):'], [205, 'Hãng Y'], [307, 'Số chế tạo (Serial N0): SN-A1; SN-B1; SN-C1']]),
    L(578, [[57, 'Năm sản xuất (Year of manufacture): 2025'], [307, 'Kiểu loại (Type): ABC-123']]),
    L(546, [[57, 'Dòng định mức (Rated current): 600 A']]),
    L(514, [[57, 'Lý do thí nghiệm (Purpose of test): Sau lắp đặt'], [307, 'Ngày thí nghiệm (Date): 5/10/2026']]),
    L(498, [[57, 'Điều kiện môi trường (Ambient condition): t (Temp.) = 30 ºC , Độ ẩm (Humidity) = 70 %']]),
    L(452, [[58, '1. Kiểm tra bên ngoài'], [156, '(Visual inspection)'], [466, '✓'], [515, 'Đạt']]),
  );
  const p2 = page(2, 3,
    L(761, [[228, 'KẾT QUẢ THÍ NGHIỆM']]),
    L(730, [[56, '1. Kiểm tra bên ngoài'], [160, '(Visual inspection) :']]),
    L(712, [[56, 'Bình thường.']]),
    L(695, [[56, '2. Đo điện trở cách điện'], [170, '(Measurement of insulation resistance), (MΩ):']]),
    L(678, [[147, 'o']]),
    L(674, [[57, 'Đo ở nhiệt độ t = 31'], [161, 'C']]),
    L(657, [[56, '2.1 Biến dòng điện có ≤3 cuộn nhị thứ:']]),
    L(567, [[172, 'Cuộn dây'], [356, 'Pha A'], [432, 'Pha B'], [507, 'Pha C']]),
    L(555, [[171, '(Winding)'], [348, '(Phase A)'], [423, '(Phase B)'], [498, '(Phase C)']]),
    // nhãn hai dòng: chữ nhãn cao hơn số liệu 8 pt, dòng tiếng Anh nằm dưới
    L(539, [[124, 'Sơ cấp – (TC 1, 2 + Vỏ)']]),
    L(531, [[353, '50000'], [428, '60000'], [504, '70000']]),
    L(524, [[106, '(Pri.-1st'], [162, ', 2nd Sec. + Earth)']]),
    L(507, [[122, 'Thứ cấp 1 – (TC 2 + Vỏ)']]),
    L(499, [[358, '1100'], [436, '1200'], [509, '1300']]),
    L(492, [[87, '(1st Sec. Winding - 2nd Sec+ Earth)']]),
    L(476, [[122, 'Thứ cấp 2 – (TC 1 + Vỏ)']]),
    L(468, [[361, '2100'], [436, '2200'], [512, '2300']]),
    L(244, [[56, '3. Hệ số tổn hao điện môi tgδ và điện dung'], [258, '(Dielectric dissipation factor and capacitance) :']]),
    L(224, [[57, 'Đo ở nhiệt độ t= 21 C.']]),
    L(206, [[56, '3.1 Sơ đồ 1:']]),
    L(187, [[78, 'Pha'], [135, 'Điện áp đo (kV)'], [263, 'Tgδ (%)'], [358, 'Điện dung (pF)'], [483, 'Sơ đồ đo']]),
    L(158, [[82, 'A'], [166, '10'], [269, '0.301'], [374, '1001.5'], [492, 'GST']]),
    L(141, [[82, 'B'], [166, '10'], [269, '0.302'], [374, '1002.5'], [492, 'GST']]),
    L(108, [[56, '3.2 Sơ đồ 2:']]),
    L(89, [[78, 'Pha'], [135, 'Điện áp đo (kV)'], [263, 'Tgδ (%)'], [358, 'Điện dung (pF)'], [483, 'Sơ đồ đo']]),
    L(60, [[82, 'A'], [166, '10'], [269, '0.401'], [377, '301.5'], [492, 'UST']]),
  );
  const p3 = page(3, 3,
    // bảng tgδ sơ đồ 2 ngắt trang: hàng nối tiếp không tiêu đề
    L(778, [[82, 'B'], [166, '10'], [269, '0.402'], [377, '302.5'], [492, 'UST']]),
    L(746, [[56, '4. Đặc tính từ hoá'], [142, '(Excitation curve) :']]),
    L(735, [[56, '+ Pha B']]),
    L(722, [[79, 'U(V) / I(mA)'], [220, '11.1'], [352, '22.2'], [479, '33.3']]),
    L(705, [[90, '1S1-1S2'], [223, '0.11'], [354, '0.22'], [482, '0.33']]),
    L(690, [[56, '5. Kiểm tra ký hiệu đầu cực tính các pha'], [249, '(Verification of terminal markings) :']]),
    L(675, [[57, 'Ký hiệu cực tính: + P1 ; P2 –']]),
    L(660, [[56, '6. Tỷ số biến'], [118, '(Ratio), (A/A) :']]),
    // "Pha A (Phase A)" trùm hai cột "Tỷ số đo" / "Sai số"
    L(640, [[203, 'Pha A (Phase A)'], [331, 'Pha B (Phase B)'], [457, 'Pha C (Phase C)']]),
    L(626, [[59, 'Cuộn dây'], [107, 'Đầu phân dòng'], [190, 'Tỷ số đo'], [250, 'Sai số (%)'], [317, 'Tỷ số đo'], [377, 'Sai số (%)'], [444, 'Tỷ số đo'], [504, 'Sai số (%)']]),
    L(600, [[122, '1S1-1S2'], [194, '601.2'], [263, '0.2'], [321, '600.6'], [390, '0.1'], [448, '599.4'], [517, '-0.1']]),
    L(583, [[77, '1'], [122, '1S1-1S3']]),
    L(566, [[122, '2S1-2S2'], [194, '600'], [321, '600.6'], [448, '601.2']]),
    L(540, [[56, '7. Điện trở một chiều cuộn nhị thứ'], [220, '(Measurement of secondary winding resistance), (Ω):']]),
    L(524, [[57, 'Đo ở nhiệt độ t = 30 oC, quy đổi về 75 oC']]),
    L(508, [[85, 'Cuộn dây'], [173, 'Đầu phân dòng'], [293, 'Pha A'], [394, 'Pha B'], [494, 'Pha C']]),
    L(490, [[187, '1S1-1S2'], [294, '1.11'], [395, '1.12'], [495, '1.13']]),
    L(473, [[103, '1'], [187, '1S1-1S3']]),
    L(456, [[187, '2S1-2S2'], [294, '2.11'], [395, '2.12'], [495, '2.13']]),
    L(430, [[56, '8. Thí nghiệm điện thế xoay chiều'], [216, '(Power frequency withstand voltage) :']]),
    // tiêu đề ba tầng so le: cột thời gian mỗi dòng một ô
    L(414, [[362, 'Thời gian thử (phút)']]),
    L(408, [[98, 'Pha'], [185, 'Cuộn dây'], [269, 'Điện áp thử (kV)'], [490, 'Kết quả']]),
    L(401, [[376, '(Testing time)']]),
    L(395, [[89, '(Phase)'], [180, '(Windings)'], [276, '(Test voltage)'], [480, '(Conclution)']]),
    L(389, [[386, '(minutes)']]),
    L(372, [[102, 'A'], [188, 'Cuộn hạ'], [304, '3'], [404, '1'], [500, 'Đạt']]),
    L(330, [[58, 'THIẾT BỊ THÍ NGHIỆM (Testing instruments):']]),
  );
  return [p1, p2, p3];
}

test('blocksOfPdf: trang 1 thành bảng thông tin chung, bỏ đầu/chân trang lặp lại', () => {
  const w = ctx();
  const blocks = w.TiImportReport.blocksOfPdf(pages());
  const head = blocks[0];
  assert.equal(head.type, 'table');
  assert.ok(head.rows.some(r => r.some(c => /BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG/.test(c))));
  // nhãn và giá trị sát nhau (khe < 8 pt) nối thành một ô
  assert.ok(head.rows.some(r => r[0] === 'Hãng sản xuất (Manufacturer): Hãng Y'));
  const all = JSON.stringify(blocks);
  assert.ok(!/MAU\/BM\.01|Số biên bản|Trang \d\/3/.test(all), 'đầu / chân trang phải bị bỏ');
  // tên hàng "1S1-1S2" lặp giữa bảng tỷ số và bảng R một chiều không bị coi là đầu trang
  assert.equal((all.match(/1S1-1S2/g) || []).length, 3);
});

test('readPdf: đọc đủ thông tin chung và các bảng kết quả', () => {
  const w = ctx();
  const { state, warnings, count } = w.TiImportReport.readPdf(pages(), 'BBTN_TI.pdf');
  const v = state.v;
  assert.equal(v['meta.manuf'], 'Hãng Y');
  assert.deepEqual([v['meta.serial'], v['meta.serialB'], v['meta.serialC']], ['SN-A1', 'SN-B1', 'SN-C1']);
  assert.equal(v['meta.date'], '05/10/2026');
  assert.equal(v['meta.current'], '600');
  assert.equal(v['meta.ambT'], '30');
  assert.equal(v['visual.text'], 'Bình thường.');
  assert.equal(v['visual.eval'], 'Đạt');
  // cách điện: nhãn hai dòng ghép với dòng số liệu; nhiệt độ ở dòng riêng, chữ "o" tách lên dòng trên
  assert.equal(v['ir.t'], '31');
  assert.deepEqual(['p', 'w1', 'w2'].map(k => v[`ti.ir.${k}.A`]), ['50000', '1100', '2100']);
  assert.equal(v['ti.ir.p.C'], '70000');
  assert.equal(state.cfg.lbl_ir.w2, 'Thứ cấp 2 – (TC 1 + Vỏ)');
  // tgδ: bảng sơ đồ 2 ngắt trang vẫn đọc tiếp
  assert.equal(v['tgd.t'], '21');
  assert.equal(v['tgd.s1.B.c'], '1002.5');
  assert.equal(v['tgd.s2.B.tgd'], '0.402');
  assert.equal(v['tgd.s2.A.d'], 'UST');
  // từ hoá (không có tiêu đề cột)
  assert.equal(v['ti.ex.B.w1u.p3'], '33.3');
  assert.equal(v['ti.ex.B.w1i.p2'], '0.22');
  assert.equal(v['pol.text'], 'Ký hiệu cực tính: + P1 ; P2 –');
  // tỷ số: cột sai số tách khỏi tỷ số đo nhờ tiêu đề; tỷ số định mức suy ra ở hàng có sai số
  assert.equal(v['ti.ratio.w1s2.B'], '600.6');
  assert.equal(v['ti.ratio.w1s2.n'], '600');
  assert.equal(v['ti.ratio.w2s2.C'], '601.2');
  assert.equal(v['ti.ratio.w2s2.n'], undefined);
  // R một chiều: đã quy đổi về 75 °C
  assert.equal(v['dcr.t'], '75');
  assert.equal(v['ti.dcr.w2s2.C'], '2.13');
  assert.ok(warnings.some(x => /quy về 75/.test(x)));
  // điện áp xoay chiều: tiêu đề ba tầng, thời gian theo phút → giây
  assert.deepEqual([v['hv.meas.A.u'], v['hv.meas.A.t'], v['hv.meas.A.res']], ['3', '60', 'Đạt']);
  // cấu hình: 2 cuộn, đầu phân dòng chỉ lấy hàng có số liệu
  assert.equal(state.cfg.cores, 2);
  assert.equal(state.cfg.taps.w1, '2');
  assert.ok(count > 20);
});

test('readPdf: PDF không phải BBTN TI → báo lỗi; PDF OCR thêm cảnh báo soát', () => {
  const w = ctx();
  assert.throws(() => w.TiImportReport.readPdf([L(700, [[100, 'BIÊN BẢN THÍ NGHIỆM MÁY CẮT']])], 'x.pdf'), /không phải BBTN biến dòng/);
  const out = w.TiImportReport.readPdf(pages(), 'scan.pdf', { ocr: true });
  assert.ok(out.warnings.some(x => /OCR/.test(x)));
});
