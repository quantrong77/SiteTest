// MC: đọc BBTN máy cắt cũ dạng PDF (dòng chữ theo toạ độ). Số liệu, số chế tạo, tên trạm đều giả; bố cục cột theo mẫu đơn vị.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, MC } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], MC));
// dòng: trang, y, [[chữ, x0, x1], …]
const L = (page, y, cells) => {
  const chunks = cells.map(([t, x0, x1]) => ({ t, x0, x1, cx: (x0 + x1) / 2 }));
  return { page, y, chunks, text: chunks.map(c => c.t).join(' ') };
};
const head = (extra = []) => [
  L(0, 640, [['BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT SF6', 161, 458]]),
  L(0, 611, [['Tên dự án/tên trạm (Project): Trạm thử X', 57, 293]]),
  L(0, 595, [['Vị trí lắp đặt (Site): Ngăn thử 1', 57, 265]]),
  L(0, 579, [['Hãng sản xuất (Manufacturer): HÃNG Y', 57, 270], ['Số chế tạo (Serial No): SN-1 (A),SN-2', 307, 504]]),
  L(0, 566, [['CÔNG NGHIỆP', 57, 120], ['(B),SN-3 (C),', 307, 400]]),
  L(0, 552, [['Năm sản xuất (Year of manufacture): 2020', 57, 246], ['Kiểu loại (Type): MC-TEST', 307, 429]]),
  L(0, 536, [['Điện áp định mức (Rated voltage): 550 kV', 57, 245], ['Dòng định mức (Rated current): 3150 A', 307, 484]]),
  L(0, 520, [['Dòng cắt ngắn mạch định mức (Short circuit breaking current): 50 kA', 57, 365]]),
  L(0, 504, [['Kiểu truyền động (Machanism type): Thủy lực, 3 pha truyền động riêng', 57, 380]]),
  L(0, 488, [['Lý do kiểm định, thí nghiệm: Định kỳ 3 năm', 57, 266], ['Ngày kiểm định, thí nghiệm (Date): 15/10/2026', 307, 518]]),
  L(0, 472, [['Điều kiện môi trường (Ambient condition): t (Temp.) = 31 ºC ,', 57, 337], ['Độ ẩm (Humidity) = 60 %', 351, 467]]),
  L(0, 426, [['1. Kiểm tra sơ bộ (Visual inspection)', 58, 221], ['✓', 470, 478], ['Đạt', 515, 531]]),
  L(0, 220, [['GHI CHÚ (Remark): Ghi chú thử', 57, 214]]),
  L(0, 204, [['KẾT LUẬN (Conclusion): Đạt yêu cầu kỹ thuật.', 57, 451]]),
  ...extra,
  L(1, 745, [['KẾT QUẢ KIỂM ĐỊNH, THÍ NGHIỆM', 185, 428]]),
  L(1, 713, [['1. Kiểm tra bên ngoài (Visual inspection):', 56, 247]]),
  L(1, 699, [['Bình thường', 56, 111]]),
  L(1, 678, [['STT', 70, 89], ['Hạng mục (Test items)', 245, 345]]),
  L(1, 656, [['1', 77, 82], ['Thao tác đóng mở bằng tay 3 lần (03 manual operating cycles)', 104, 381], ['Đạt', 514, 530]]),
  L(1, 636, [['Thao tác đóng bằng điện ở điện áp 80%U', 104, 287]]),
  L(1, 631, [['2', 77, 82], ['Đạt', 514, 530]]),
  L(1, 605, [['Thao tác cắt bằng điện ở điện áp 70%U', 104, 278]]),
  L(1, 600, [['3', 77, 82], ['Không đạt', 505, 540]]),
];
const ph3 = (pg, y, xs) => L(pg, y, xs.map(([p, x0, x1]) => [`Pha ${p}`, x0, x1]));

test('MC nhập PDF: mẫu cũ, 4 chỗ cắt, hai trụ truyền động, PIR, thủy lực — trang 1, cách điện, cuộn, thời gian, không đồng thời, tiếp điểm phụ, SF6', () => {
  const C = ctx();
  const lines = head().concat([
    L(1, 576, [['2. Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):', 56, 377]]),
    L(1, 561, [['2.1 Máy cắt có 1 tiếp điểm/1 pha.', 56, 203]]),
    L(1, 545, [['2.4 Máy cắt có 4 tiếp điểm/1 pha.', 56, 203]]),
    L(1, 436, [['Sơ đồ đo', 121, 160], ['Điện áp đo (VDC)', 233, 315], ['Pha A', 348, 375], ['Pha B', 427, 454], ['Pha C', 505, 532]]),
    L(1, 408, [['Phần dẫn điện sơ cấp – Đất', 80, 200]]),
    L(1, 401, [['5000', 263, 285], ['11000', 345, 378], ['12000', 424, 457], ['13000', 502, 535]]),
    L(1, 379, [['A1:101', 337, 387], ['B1:201', 416, 465], ['C1:301', 494, 543]]),
    L(1, 367, [['Giữa các tiếp điểm khi MC cắt', 73, 208], ['A2:102', 337, 387], ['B2:202', 416, 465], ['C2:302', 494, 543]]),
    L(1, 360, [['5000', 263, 285]]),
    L(1, 354, [['(Between open contacts)', 86, 194], ['A3:103', 337, 387], ['B3:203', 416, 465], ['C3:303', 494, 543]]),
    L(1, 341, [['A4:104', 337, 387], ['B4:204', 416, 465], ['C4:304', 494, 543]]),
    L(1, 326, [['Mạch điều khiển', 103, 177]]),
    L(1, 320, [['500', 266, 282], ['230', 354, 370], ['240', 432, 448], ['250', 510, 527]]),
    L(1, 298, [['A1:1001', 343, 381], ['B1:1002', 421, 459], ['C1:1003', 500, 538]]),
    L(1, 291, [['Cuộn đóng (Close coil)', 89, 192], ['500', 266, 282]]),
    L(1, 285, [['A2:2001', 343, 381], ['B2:2002', 421, 459], ['C2:2003', 500, 538]]),
    L(1, 212, [['Động cơ tích năng (Motor)', 81, 200], ['500', 266, 282], ['220', 354, 370], ['250', 432, 448], ['230', 510, 527]]),
    L(1, 197, [['3. Đo điện trở 1 chiều cuộn đóng, cuộn cắt (Measurement of DC resistance of close coil, trip coil), (Ω):', 56, 520]]),
    L(1, 181, [['3.1 Máy cắt 3 pha 1 bộ truyền động.', 56, 215]]),
    L(1, 119, [['3.3 Máy cắt 3 pha 3 bộ truyền động (hai trụ truyền động/1 pha).', 56, 337]]),
    ph3(1, 102, [['A', 230, 258], ['B', 356, 383], ['C', 482, 508]]),
    L(1, 73, [['A1:1.1', 229, 259], ['B1:1.2', 355, 384], ['C1:1.3', 480, 510]]),
    L(1, 67, [['Cuộn đóng (Close coil)', 67, 170]]),
    L(1, 61, [['A2:2.1', 229, 259], ['B2:2.2', 355, 384], ['C2:2.3', 480, 510]]),
    // bảng tiếp sang trang sau
    L(2, 779, [['A1:3.1', 229, 259], ['B1:3.2', 355, 384], ['C1:3', 484, 506]]),
    L(2, 773, [['Cuộn cắt 2 (Trip coil 2)', 66, 171]]),
    L(2, 766, [['A2:4.1', 229, 259], ['B2:4.2', 355, 384], ['C2:4.3', 480, 510]]),
    L(2, 723, [['4. Kiểm tra động cơ tích năng (Motor testing):', 56, 268]]),
    L(2, 677, [['4.2 Máy cắt 3 pha 3 bộ truyền động.', 56, 215]]),
    ph3(2, 659, [['A', 293, 320], ['B', 394, 420], ['C', 494, 521]]),
    L(2, 630, [['Điện trở 1 chiều (DC resistance) (Ω)', 75, 237], ['5.5', 300, 314], ['6.5', 400, 414], ['4.8', 501, 514]]),
    L(2, 597, [['Thời gian tích năng (Charging time) (s)', 69, 243], ['53.6', 297, 316], ['48.2', 398, 417], ['49.5', 498, 517]]),
    L(2, 581, [['5. Đo thời gian vận hành và điện trở tiếp xúc mạch chính (Measurement of operating times and contact', 56, 526]]),
    L(2, 462, [['5.4 Máy cắt có 4 tiếp điểm/1 pha.', 56, 203]]),
    ph3(2, 445, [['A', 394, 421], ['B', 454, 481], ['C', 514, 541]]),
    L(2, 416, [['A1:35.8', 389, 425], ['B1: 35.5', 450, 485], ['C1:35.4', 510, 545]]),
    L(2, 404, [['A2:35.5', 389, 425], ['B2:35.6', 450, 485], ['C2:35.6', 510, 545]]),
    L(2, 398, [['Điện trở tiếp xúc (Contact resistance) (μΩ)', 121, 312]]),
    L(2, 391, [['A3:35.4', 389, 425], ['B3:35.4', 450, 485], ['C3:35.9', 510, 545]]),
    L(2, 379, [['A4:35.7', 389, 425], ['B4:35.5', 450, 485], ['C4:35.1', 510, 545]]),
    L(2, 363, [['A1:19', 393, 421], ['B1:19.1', 454, 481], ['C1:19.4', 510, 545]]),
    L(2, 350, [['A2:19.2', 389, 425], ['B2:19.3', 450, 485], ['C2:19.1', 510, 545]]),
    L(2, 344, [['Thời gian cắt cuộn 2 (Opening time coil 2) (ms)', 111, 322]]),
    L(2, 338, [['A3:19.3', 389, 425], ['B3:19.3', 450, 485], ['C3:19.2', 510, 545]]),
    L(2, 325, [['A4:19.7', 389, 425], ['B4:19', 454, 481], ['C4:19.5', 510, 545]]),
    L(2, 202, [['A1:52.6', 389, 425], ['B1:53', 454, 481], ['C1:54.5', 510, 545]]),
    L(2, 190, [['Thời gian tham gia của điện trở đóng trước (Duration of mechanical', 66, 367], ['A2:52.7', 389, 425], ['B2:53', 454, 481], ['C2:54.6', 510, 545]]),
    L(2, 177, [['effect of closing resistor) (ms)', 150, 283], ['A3:53.8', 389, 425], ['B3:53.2', 450, 485], ['C3:53.3', 510, 545]]),
    L(2, 164, [['A4:53.9', 389, 425], ['B4:53.1', 450, 485], ['C4:53.4', 510, 545]]),
    L(3, 778, [['Cuộn cắt 1 (Open coil 1)', 262, 371], ['0.7', 400, 414], ['0.3', 461, 474], ['0.4', 521, 535]]),
    L(3, 768, [['Độ không đồng thời trong 1 pha', 85, 227]]),
    L(3, 762, [['Cuộn cắt 2 (Open coil 2)', 262, 371], ['0.4', 400, 414], ['1.2', 461, 474], ['0.7', 521, 535]]),
    L(3, 755, [['(Diff. time in phase) (ms)', 100, 212]]),
    L(3, 745, [['Đóng (Close coil)', 277, 356], ['2.3', 400, 414], ['0.1', 461, 474], ['2.9', 521, 535]]),
    L(3, 728, [['Cuộn cắt 1 (Open coil 1)', 262, 371], ['0.8', 461, 474]]),
    L(3, 717, [['Độ không đồng thời giữa các pha', 83, 230]]),
    L(3, 711, [['Cuộn cắt 2 (Open coil 2)', 262, 371], ['1.5', 461, 474]]),
    L(3, 704, [['(Diff. time between phases) (ms)', 85, 228]]),
    L(3, 694, [['Đóng (Close coil)', 277, 356], ['2.9', 461, 474]]),
    L(3, 678, [['6. Đo điện trở tiếp xúc tiếp điểm phụ (Contact resistance of auxiliary contacts):', 56, 416]]),
    L(3, 661, [['Hàng kẹp', 110, 153], ['Tiếp điểm', 264, 309], ['Điện trở (Ω)', 434, 489]]),
    L(3, 648, [['(Clamps)', 111, 152], ['(Contact)', 265, 307], ['(Resistance)', 435, 489]]),
    L(3, 629, [['X1 13-14', 110, 152], ['a', 284, 289], ['1,5', 455, 469]]),
    L(3, 608, [['X1 11-12', 110, 152], ['b', 284, 289], ['0.3/0.3/0.5', 452, 499]]),
    L(3, 373, [['7. Kiểm tra khí SF6 (Gas pressure monitoring densimeter inspection):', 56, 370]]),
    L(3, 326, [['7.2 Máy cắt 3 pha 3 bộ truyền động.', 56, 215]]),
    L(3, 309, [['Pha', 148, 164]]),
    L(3, 302, [['A', 303, 311], ['B', 403, 411], ['C', 504, 511]]),
    L(3, 280, [['Áp lực khí SF6 (SF6 pressure) (bar)', 77, 236], ['7.5', 300, 314], ['7.4', 400, 414], ['7.3', 501, 514]]),
    L(3, 263, [['Độ ẩm khí (Moisture content) (ppm)', 76, 237], ['90', 301, 312], ['91', 402, 413], ['95', 502, 513]]),
    L(3, 246, [['Độ ẩm khí (Moisture content) (0F)', 80, 233]]),
    L(3, 168, [['Tiếp điểm áp lực khí cấp 1', 97, 215]]),
    L(3, 161, [['6.2', 300, 314], ['6.2', 400, 414], ['6.1', 501, 514]]),
    L(3, 155, [['(Contact gas pressure level 1) (bar)', 77, 235]]),
    L(3, 112, [['8. Đo điện dung tụ phân áp (Capacitance of grading capacitor):', 56, 346]]),
    L(3, 81, [['9. Thí nghiệm điện áp xoay chiều tăng cao tần số công nghiệp (Power frequency withstand voltage):', 56, 511]]),
    L(4, 781, [['10. Kiểm tra đặc tính áp lực làm việc đối với bộ truyền động thủy lực, khí nén (Pressure characteristic of', 56, 541]]),
    L(4, 753, [['Pha', 123, 139]]),
    L(4, 747, [['A', 261, 269], ['B', 379, 386], ['C', 496, 503]]),
    L(4, 725, [['Độ tổn hao áp lực cho 1 lần đóng', 58, 204]]),
    L(4, 693, [['20/15', 255, 275], ['15', 377, 388], ['16', 494, 505]]),
    L(4, 687, [['∆P/t (bar/s)', 106, 156]]),
    L(4, 646, [['Thời gian nạp áp lực từ P=0 đến', 60, 202]]),
    L(4, 640, [['180', 258, 273], ['175', 375, 390], ['178', 492, 507]]),
    L(4, 590, [['((END))', 288, 325]]),
    L(4, 571, [['THIẾT BỊ THÍ NGHIỆM (Testing instruments):', 59, 291]]),
    L(4, 555, [['- Mêgôm (Insulation resistance tester): 1000', 59, 344]]),
  ]);
  const out = C.McImportReport.parseLines(lines, 'mc.pdf'), v = out.state.v, cfg = out.state.cfg;
  // trang 1
  assert.equal(v['meta.manuf'], 'HÃNG Y CÔNG NGHIỆP');
  assert.equal(v['meta.serial'], 'SN-1');
  assert.equal(v['meta.serialB'], 'SN-2');
  assert.equal(v['meta.serialC'], 'SN-3');
  assert.equal(v['meta.voltage'], '550');
  assert.equal(v['meta.current'], '3150');
  assert.equal(v['meta.isc'], '50');
  assert.equal(v['meta.reason'], 'Định kỳ 3 năm');
  assert.equal(v['meta.date'], '15/10/2026');
  assert.equal(v['meta.ambT'], '31');
  assert.equal(v['meta.hum'], '60');
  assert.equal(v['meta.remark'], 'Ghi chú thử');
  assert.equal(v['visual.eval'], 'Đạt');
  assert.equal(v['visual.text'], 'Bình thường');
  assert.equal(v['mc.op.man.eval'], 'Đạt');
  assert.equal(v['mc.op.close.u'], '80');
  assert.equal(v['mc.op.open.eval'], 'Không đạt');
  // cấu hình theo số liệu và đề mục con
  assert.equal(cfg.breaks, 4);
  assert.equal(cfg.drives, '3x2');
  assert.equal(cfg.trips, 2);
  assert.equal(cfg.pir, '1');
  assert.equal(cfg.gradCap, '');
  assert.equal(cfg.mech, 'hydraulic');
  // cách điện
  assert.equal(v['mc.ir.main.u'], '5000');
  assert.equal(v['mc.ir.main.C'], '13000');
  assert.equal(v['mc.ir.open3.B'], '203');
  assert.equal(v['mc.ir.open4.C'], '304');
  assert.equal(v['mc.ir.ctrl.B'], '240');
  assert.equal(v['mc.ir.close_p2.A'], '2001');
  assert.equal(v['mc.ir.close_p1.u'], '500');
  assert.equal(v['mc.ir.motor.C'], '230');
  // cuộn: trụ 1 / trụ 2 theo nhãn A1 / A2, bảng qua trang
  assert.equal(v['mc.coil.close_p1.A'], '1.1');
  assert.equal(v['mc.coil.close_p2.C'], '2.3');
  assert.equal(v['mc.coil.trip2_p1.C'], '3');
  assert.equal(v['mc.coil.trip2_p2.B'], '4.2');
  assert.equal(v['mc.motor.r.B'], '6.5');
  assert.equal(v['mc.motor.t.C'], '49.5');
  // thời gian: nhãn chỗ cắt; "B1: 35.5" có dấu cách
  assert.equal(v['mc.t.B1.rc'], '35.5');
  assert.equal(v['mc.t.C4.rc'], '35.1');
  assert.equal(v['mc.t.A1.o2'], '19');
  assert.equal(v['mc.t.B4.o2'], '19');
  assert.equal(v['mc.t.C4.pir'], '53.4');
  assert.equal(v['mc.t.A1.o1'], undefined);
  // không đồng thời: trong pha / giữa các pha
  assert.equal(v['mc.syncp.c.C'], '2.9');
  assert.equal(v['mc.syncp.o2.B'], '1.2');
  assert.equal(v['mc.synca.o1.v'], '0.8');
  assert.equal(v['mc.synca.c.v'], '2.9');
  // tiếp điểm phụ, SF6, thủy lực
  assert.equal(v['mc.aux.r1.clamp'], 'X1 13-14');
  assert.equal(v['mc.aux.r1.r'], '1,5');
  assert.equal(v['mc.aux.r2.ab'], 'b');
  assert.equal(v['mc.aux.r2.r'], '0.3/0.3/0.5');
  assert.equal(v['mc.aux.r3.clamp'], undefined);
  assert.equal(v['mc.sf6.p.C'], '7.3');
  assert.equal(v['mc.sf6.ppm.B'], '91');
  assert.equal(v['mc.sf6.lv1.C'], '6.1');
  assert.equal(v['mc.sf6.dew.A'], undefined);
  assert.equal(v['mc.hyd.loss.A'], '20/15');
  assert.equal(v['mc.hyd.fill.C'], '178');
  assert.equal(out.warnings.join(' | '), '');
  // đánh giá chạy được trên biên bản nhập
  const T = C.EquipmentTypes.get('MC'), schema = T.buildSchema(cfg);
  const res = T.evaluate(out.state, null, schema, {});
  assert.ok(res.sec.timing.status);
});

test('MC nhập PDF: BBTN app xuất — 1 bộ truyền động (cột chung), 1 cuộn cắt, 2 chỗ cắt ghi "A1:… A2:…" trong một ô, tụ phân áp', () => {
  const C = ctx();
  const lines = head().concat([
    L(1, 576, [['Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):', 56, 377]]),
    L(1, 561, [['Máy cắt có 2 tiếp điểm/1 pha.', 56, 203]]),
    L(1, 545, [['Máy cắt 3 pha 1 bộ truyền động.', 56, 206]]),
    L(1, 530, [['Đo ở nhiệt độ: t = 25 oC.', 56, 200]]),
    L(1, 497, [['Sơ đồ đo', 121, 160], ['Điện áp đo (VDC)', 233, 315], ['Pha A', 348, 376], ['Pha B', 427, 454], ['Pha C', 505, 532]]),
    L(1, 469, [['Phần dẫn điện sơ cấp – Đất', 80, 200], ['5000', 263, 285], ['50000', 345, 378], ['60000', 424, 457], ['70000', 502, 535]]),
    L(1, 441, [['Giữa các tiếp điểm khi MC cắt', 73, 208], ['5000', 263, 285], ['A1:10000 A2:11000', 330, 395], ['B1:20000 B2:21000', 410, 470], ['C1:30000 C2:31000', 490, 550]]),
    L(1, 383, [['Cuộn cắt 1 (Trip coil 1)', 88, 192], ['500', 266, 282], ['800', 351, 373], ['810', 429, 451], ['820', 508, 530]]),
    L(1, 224, [['Đo điện trở 1 chiều cuộn đóng, cuộn cắt (Measurement of DC resistance of close coil, trip coil), (Ω):', 56, 520]]),
    L(1, 208, [['Máy cắt 3 pha 1 bộ truyền động.', 56, 215]]),
    L(1, 160, [['Đối tượng đo', 89, 148], ['Bộ truyền động chung', 300, 420]]),
    L(1, 131, [['Cuộn đóng (Close coil)', 67, 170], ['55,2', 350, 372]]),
    L(1, 114, [['Cuộn cắt 1 (Trip coil 1)', 66, 171], ['56,1', 350, 372]]),
    L(2, 639, [['Đo thời gian vận hành và điện trở tiếp xúc mạch chính (Measurement of operating times and contact', 56, 526]]),
    L(2, 613, [['Máy cắt có 2 tiếp điểm/1 pha.', 56, 203]]),
    ph3(2, 595, [['A', 394, 421], ['B', 454, 481], ['C', 514, 541]]),
    L(2, 567, [['Điện trở tiếp xúc (Contact resistance) (µΩ)', 121, 312], ['A1:28,2 A2:27', 385, 430], ['B1:30 B2:31', 445, 490], ['C1:32 C2:33', 505, 550]]),
    L(2, 550, [['Thời gian cắt (Opening time) (ms)', 111, 322], ['A1:20 A2:21', 385, 430], ['B1:22 B2:23', 445, 490], ['C1:24 C2:25', 505, 550]]),
    L(2, 465, [['Độ không đồng thời trong 1 pha (Diff. time in phase) (ms)', 60, 250], ['Cắt (Open)', 262, 371], ['1', 400, 414], ['1', 461, 474], ['1', 521, 535]]),
    L(2, 448, [['Độ không đồng thời giữa các pha (Diff. time between phases) (ms)', 60, 250], ['Cắt (Open)', 262, 371], ['4', 461, 474]]),
    L(3, 475, [['Đo điện dung tụ phân áp (Capacitance of grading capacitor):', 56, 346]]),
    L(3, 349, [['Tụ', 130, 142], ['Pha A', 259, 286], ['Pha B', 373, 399], ['Pha C', 487, 513]]),
    L(3, 321, [['1 (pF)', 122, 149], ['2040,6', 257, 287], ['2039', 368, 404], ['2025', 482, 518]]),
    L(3, 304, [['2 (pF)', 122, 149], ['2086', 254, 290], ['2087', 368, 404], ['2092', 485, 515]]),
    L(3, 244, [['THIẾT BỊ THÍ NGHIỆM (Testing instruments):', 59, 291]]),
  ]);
  const out = C.McImportReport.parseLines(lines, 'mc-app.pdf'), v = out.state.v, cfg = out.state.cfg;
  assert.equal(cfg.breaks, 2);
  assert.equal(cfg.drives, '1');
  assert.equal(cfg.trips, 2, 'BBTN một cột cắt: máy cắt vẫn 2 cuộn cắt, cột cuộn 2 trống');
  assert.equal(cfg.gradCap, '1');
  assert.equal(v['ir.t'], '25');
  assert.equal(v['mc.ir.main.B'], '60000');
  assert.equal(v['mc.ir.open1.A'], '10000');
  assert.equal(v['mc.ir.open2.C'], '31000');
  assert.equal(v['mc.ir.trip1.B'], '810');
  assert.equal(v['mc.coil.close.ABC'], '55,2');
  assert.equal(v['mc.coil.trip1.ABC'], '56,1');
  assert.equal(v['mc.t.A1.rc'], '28,2');
  assert.equal(v['mc.t.A2.rc'], '27');
  assert.equal(v['mc.t.C2.o1'], '25');
  assert.equal(v['mc.syncp.o1.B'], '1');
  assert.equal(v['mc.synca.o1.v'], '4');
  assert.equal(v['mc.cap.c1.A'], '2040,6');
  assert.equal(v['mc.cap.c2.C'], '2092');
});

test('MC nhập PDF: 1 chỗ cắt, mạch điều khiển ghi một ô chung; thiếu số chế tạo / ngày; không phải BBTN máy cắt', () => {
  const C = ctx();
  const lines = [
    L(0, 640, [['BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT SF6', 161, 458]]),
    L(1, 745, [['KẾT QUẢ KIỂM ĐỊNH, THÍ NGHIỆM', 185, 428]]),
    L(1, 576, [['2. Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):', 56, 377]]),
    L(1, 514, [['b. Máy cắt 3 pha 3 bộ truyền động', 56, 207]]),
    L(1, 497, [['Sơ đồ đo', 121, 160], ['Điện áp đo (VDC)', 233, 315], ['Pha A', 348, 376], ['Pha B', 427, 454], ['Pha C', 505, 532]]),
    L(1, 441, [['Giữa các tiếp điểm khi MC cắt', 73, 208]]),
    L(1, 434, [['5000', 263, 285], ['1000', 345, 378], ['2000', 424, 457], ['3000', 502, 535]]),
    L(1, 412, [['Mạch điều khiển', 103, 177]]),
    L(1, 406, [['500', 266, 282], ['440', 432, 449]]),
  ];
  const out = C.McImportReport.parseLines(lines, 'mc1.pdf'), v = out.state.v;
  assert.equal(out.state.cfg.breaks, 1);
  assert.equal(out.state.cfg.drives, '3');
  assert.equal(v['mc.ir.open1.B'], '2000');
  assert.equal(v['mc.ir.ctrl.A'], '440');
  assert.equal(v['mc.ir.ctrl.B'], undefined);
  const w = out.warnings.join(' | ');
  assert.match(w, /mạch điều khiển ghi một giá trị chung/);
  assert.match(w, /số chế tạo/);
  assert.match(w, /ngày thí nghiệm/);
  assert.match(w, /Chỉ đọc được/);
  assert.throws(() => C.McImportReport.readPdf([[{ str: 'BIÊN BẢN THÍ NGHIỆM KHÁNG DẦU', x: 100, y: 700, w: 200 }]], 'x.pdf'), /không phải BBTN máy cắt/);
  assert.throws(() => C.McImportReport.read({}, 'x.docx'), /chỉ đọc BBTN dạng PDF/);
  assert.equal(C.EquipmentTypes.get('MC').features.importReport, true);
});

test('MC nhập PDF: BBTN đánh số cuộn cắt 2, 3 (Y2, Y3) → cuộn cắt 1, 2 của app', () => {
  const C = ctx();
  const coilRow = (y, t, a, b, c) => L(1, y, [[t, 66, 171], [a, 350, 372], [b, 470, 492], [c, 590, 612]]);
  const lines = [
    L(0, 640, [['BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT SF6', 161, 458]]),
    L(1, 745, [['KẾT QUẢ KIỂM ĐỊNH, THÍ NGHIỆM', 185, 428]]),
    L(1, 300, [['3. Đo điện trở 1 chiều cuộn đóng, cuộn cắt (Measurement of DC resistance of close coil, trip coil), (Ω):', 56, 520]]),
    L(1, 280, [['Đối tượng đo', 66, 130], ['Pha A', 350, 372], ['Pha B', 470, 492], ['Pha C', 590, 612]]),
    coilRow(260, 'Cuộn đóng (Close coil)', '101', '102', '103'),
    coilRow(243, 'Cuộn cắt 2 (Trip coil 2)', '201', '202', '203'),
    coilRow(226, 'Cuộn cắt 3 (Trip coil 3)', '301', '302', '303'),
  ];
  const out = C.McImportReport.parseLines(lines, 'mc-y23.pdf'), v = out.state.v;
  assert.equal(v['mc.coil.close.A'], '101');
  assert.equal(v['mc.coil.trip1.A'], '201');
  assert.equal(v['mc.coil.trip1.C'], '203');
  assert.equal(v['mc.coil.trip2.B'], '302');
  assert.match(out.warnings.join(' | '), /cuộn cắt 2, 3/);
});

test('MC nhập PDF: bảng cách điện ghi cuộn cắt 1, 2 nhưng bảng điện trở ghi cuộn cắt 2, 3 — xét riêng từng bảng', () => {
  const C = ctx();
  const row = (y, t, a, b, c, x = 66) => L(1, y, [[t, x, x + 105], [a, 350, 372], [b, 470, 492], [c, 590, 612]]);
  const lines = [
    L(0, 640, [['BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT SF6', 161, 458]]),
    L(1, 745, [['KẾT QUẢ KIỂM ĐỊNH, THÍ NGHIỆM', 185, 428]]),
    L(1, 576, [['2. Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):', 56, 377]]),
    L(1, 497, [['Sơ đồ đo', 121, 160], ['Pha A', 350, 372], ['Pha B', 470, 492], ['Pha C', 590, 612]]),
    row(470, 'Cuộn cắt 1 (Trip coil 1)', '1001', '1002', '1003'),
    row(453, 'Cuộn cắt 2 (Trip coil 2)', '2001', '2002', '2003'),
    L(1, 300, [['3. Đo điện trở 1 chiều cuộn đóng, cuộn cắt (Measurement of DC resistance of close coil, trip coil), (Ω):', 56, 520]]),
    L(1, 280, [['Đối tượng đo', 66, 130], ['Pha A', 350, 372], ['Pha B', 470, 492], ['Pha C', 590, 612]]),
    row(243, 'Cuộn cắt 2 (Trip coil 1)', '201', '202', '203'),
    row(226, 'Cuộn cắt 3 (Trip coil 2)', '301', '302', '303'),
  ];
  const out = C.McImportReport.parseLines(lines, 'mc-mix.pdf'), v = out.state.v;
  assert.equal(v['mc.ir.trip1.A'], '1001');
  assert.equal(v['mc.ir.trip2.C'], '2003');
  assert.equal(v['mc.coil.trip1.A'], '201');
  assert.equal(v['mc.coil.trip2.B'], '302');
  assert.match(out.warnings.join(' | '), /điện trở một chiều cuộn/);
  assert.doesNotMatch(out.warnings.join(' | '), /cách điện cuộn/);
});
