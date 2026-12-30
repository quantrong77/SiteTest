// Nhập BBTN cũ: cách ghi nhãn khác mẫu thường gặp — "Đóng 1 (Close coil 1)" ở BBTN máy cắt, nhiệt độ đo ghi "30 °C" / "30 ºC".
// Số liệu, số chế tạo, tên trạm đều giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TI, MC, DCL, KK } = require('./harness');

const P = text => ({ type: 'p', text });
const T = rows => ({ type: 'table', rows });
const L = (page, y, cells) => {
  const chunks = cells.map(([t, x0, x1]) => ({ t, x0, x1, cx: (x0 + x1) / 2 }));
  return { page, y, chunks, text: chunks.map(c => c.t).join(' ') };
};

// Bảng thời gian máy cắt 1 bộ, nhãn hàng Đóng truyền vào
const mcLines = close => [
  L(0, 640, [['BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT SF6', 161, 458]]),
  L(0, 579, [['Hãng sản xuất (Manufacturer): HÃNG Y', 57, 270], ['Số chế tạo (Serial No): SN-1', 307, 504]]),
  L(1, 745, [['KẾT QUẢ KIỂM ĐỊNH, THÍ NGHIỆM', 185, 428]]),
  L(1, 581, [['5. Đo thời gian vận hành và điện trở tiếp xúc mạch chính (Measurement of operating times and contact', 56, 526]]),
  L(1, 562, [['5.4 Máy cắt có 4 tiếp điểm/1 pha.', 56, 203]]),
  L(1, 545, [['Pha A', 394, 421], ['Pha B', 454, 481], ['Pha C', 514, 541]]),
  L(1, 478, [['Cuộn cắt 1 (Open coil 1)', 262, 371], ['0.7', 400, 414], ['0.3', 461, 474], ['0.4', 521, 535]]),
  L(1, 468, [['Độ không đồng thời trong 1 pha', 85, 227]]),
  L(1, 462, [['Cuộn cắt 2 (Open coil 2)', 262, 371], ['0.4', 400, 414], ['1.2', 461, 474], ['0.6', 521, 535]]),
  L(1, 455, [['(Diff. time in phase) (ms)', 100, 212]]),
  L(1, 445, [[close, 262, 371], ['2.3', 400, 414], ['0.1', 461, 474], ['2.8', 521, 535]]),
  L(1, 428, [['Cuộn cắt 1 (Open coil 1)', 262, 371], ['0.8', 461, 474]]),
  L(1, 417, [['Độ không đồng thời giữa các pha', 83, 230]]),
  L(1, 411, [['Cuộn cắt 2 (Open coil 2)', 262, 371], ['1.5', 461, 474]]),
  L(1, 404, [['(Diff. time between phases) (ms)', 85, 228]]),
  L(1, 394, [[close, 262, 371], ['2.9', 461, 474]]),
  L(1, 300, [['THIẾT BỊ THÍ NGHIỆM (Testing instruments):', 59, 291]]),
];

test('MC: hàng không đồng thời ghi "Đóng 1 (Close coil 1)" đọc như "Đóng (Close coil)", không lẫn vào cuộn cắt', () => {
  const c = load(CORE.concat(['js/domain/equipment-specs.js'], MC));
  const read = close => c.McImportReport.parseLines(mcLines(close), 'mc.pdf').state.v;
  const keys = ['mc.syncp.o1.A', 'mc.syncp.o2.B', 'mc.syncp.c.A', 'mc.syncp.c.B', 'mc.syncp.c.C', 'mc.synca.o1.v', 'mc.synca.o2.v', 'mc.synca.c.v'];
  const want = ['0.7', '1.2', '2.3', '0.1', '2.8', '0.8', '1.5', '2.9'];
  ['Đóng (Close coil)', 'Đóng 1 (Close coil 1)', 'Cuộn đóng 1 (Close coil 1)', 'Cuộn Đóng (Close coil)'].forEach(label => {
    const v = read(label);
    assert.deepEqual(keys.map(k => v[k]), want, label);
  });
});

const TEMPS = ['30 oC', '30 o C', '30 °C', '30°C', '30 ºC', '30 C'];

test('KK: nhiệt độ đo ghi "30 °C", "30 ºC" như "30 oC"', () => {
  const c = load(CORE.concat(['js/domain/equipment-specs.js'], KK));
  TEMPS.forEach(t => {
    const v = c.KkImportReport.parse([
      T([['BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ'], ['Số chế tạo (Serial No): SN-1']]),
      P(`Đo điện trở cách điện (Measurement of insulation resistance), (MΩ): Đo ở nhiệt độ t = ${t}`),
      P('Điện trở một chiều cuộn dây (Winding resistance measurement):'), P(`Đo ở nhiệt độ: t = ${t}.`),
      T([['Đối tượng đo', 'T1', 'T1+T2'], ['Điện trở 1 chiều (mΩ)', '1,1', '2,2']]),
    ], 'kk.pdf').state.v;
    assert.deepEqual([v['ir.t'], v['dcr.t']], ['30', '30'], t);
  });
});

test('TI, DCL: nhiệt độ đo ghi "30 °C", "30 ºC" như "30 oC"', () => {
  const ti = load(CORE.concat(['js/domain/equipment-specs.js'], TI)), dcl = load(CORE.concat(DCL));
  TEMPS.forEach(t => {
    const a = ti.TiImportReport.parse([
      T([['BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN'], ['Số chế tạo (Serial No.): SN-1']]),
      P(`Đo điện trở cách điện (MΩ): Đo ở nhiệt độ t = ${t}`),
      P(`Điện trở một chiều cuộn nhị thứ (Ω): Đo ở nhiệt độ t = ${t}`),
    ], 'ti.pdf').state.v;
    assert.deepEqual([a['ir.t'], a['dcr.t']], ['30', '30'], `TI ${t}`);
    const b = dcl.DclImportReport.parse([
      T([['BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY'], ['Số chế tạo (Serial No): SN-1']]),
      P(`Đo điện trở cách điện (Measurement of insulation resistance), (MΩ): Đo ở nhiệt độ t = ${t}`),
    ], 'dcl.pdf').state.v;
    assert.equal(b['ir.t'], '30', `DCL ${t}`);
  });
});
