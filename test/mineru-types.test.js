// BBTN scan qua OCR MinerU cho các loại ngoài MBA: bảng HTML → khối (.docx) / dòng toạ độ → bộ đọc từng loại.
// Nhãn cố ý sai dấu tiếng Việt như OCR thật. Số liệu, số chế tạo, tên trạm đều giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TI, TU, KH, MC, DCL, CSV, KK } = require('./harness');
const J = x => JSON.parse(JSON.stringify(x));
const c = load(CORE.concat(['js/domain/equipment-specs.js'], CSV, DCL, KK, KH, MC, TI, TU));
const { MineruPages: M, MineruBlocks: B } = c;

const td = x => (Array.isArray(x) ? `<td ${x[1]}>${x[0]}</td>` : `<td>${x}</td>`);
const html = rows => '<table>' + rows.map(r => '<tr>' + r.map(td).join('') + '</tr>').join('') + '</table>';
// trang: chữ = đoạn, mảng = bảng; xếp lần lượt từ trên xuống
const page = parts => {
  let y = 0.1;
  return { blocks: parts.map(p => {
    const h = Array.isArray(p) ? 0.02 * p.length : 0.015, bbox = [0.1, y, 0.9, y + h];
    y += h + 0.005;
    return Array.isArray(p) ? { type: 'table', bbox, content: [{ type: 'table_body', bbox, content: html(p) }] } : { type: 'text', bbox, content: [{ type: 'text', content: p }] };
  }) };
};
const pages = (...ps) => M.toPages({ schema: 'docvortex.middle', schema_version: '2.1', pages: ps.map(page) });
const read = (code, ...ps) => c.EquipmentTypes.get(code).importPdfReport(pages(...ps), 'x.pdf', { ocr: true });
const w2 = t => [[t, 'colspan="3"']];
const head = (title, serial, extra = []) => [[
  w2(title), w2('Tên dự án/tên trạm (Project): Trạm thử X'), w2('Vị trí lăp đặt (Site): Ngăn thử 1'),
  ['Hãng sản xuất (Manufacturer): HÃNG Y', [`Số chế tạo (Serial No): ${serial}`, 'colspan="2"']], ...extra,
  ['1. Kiểm tra bên ngoài (Visual inspection)', '✓', 'Đạt'],
  w2('GHI CHỨ (Remark): Ghi chú thử'), w2('KẾT LUẬN (Conclusion): Đạt yêu cầu. Khánh Hòa, ngày 16 tháng 10 năm 2026 Người thực hiện (Testers)'),
], 'Người thực hiện (Testers)', 'Trần Văn Giả'];
const when = re => [`${re}: Định kỳ 3 năm`, ['Ngày thí nghiệm (Date): 15/10/2026', 'colspan="2"']];

test('trả dấu cho nhãn OCR sai dấu, giữ hoa / thường; không đụng tên riêng, mã hiệu, số', () => {
  assert.equal(B.repair('BIÊN BẢN THÍ NGHIỆM CHỐNG SẾT VAN'), 'BIÊN BẢN THÍ NGHIỆM CHỐNG SÉT VAN');
  assert.equal(B.repair('2. Do diện trở cách điện (MΩ)'), '2. Đo điện trở cách điện (MΩ)');
  assert.equal(B.repair('Phần để chống sét'), 'Phần đế chống sét');
  assert.equal(B.repair('Đat'), 'Đạt');
  ['Trạm Đồng Nai', 'Võ Văn Mơ', 'DAT-110', 'Cát Lái', '25,4', 'X1: 21-22'].forEach(t => assert.equal(B.repair(t), t));
});

test('bảng → hàng như .docx: ô bị gộp dọc che là ô rỗng, gộp ngang là một ô; bỏ đầu trang lặp lại', () => {
  const ps = pages(['BIÊN BẢN'], ['KẾT QUẢ THÍ NGHIỆM', [['Pha', 'Phần tử', 'I'], [['A', 'rowspan="2"'], '1', '10'], ['2', '20'], [['chung', 'colspan="3"']]]]);
  ps.forEach(p => p.lines.unshift({ text: 'Số biên bản: 01/2026', x0: 0, x1: 10, y0: 10, y1: 20 }));
  const bl = J(B.blocks(ps));
  assert.deepEqual(bl.map(b => b.type), ['table', 'p', 'table']);
  assert.deepEqual(bl[0].rows, [['BIÊN BẢN']]);
  assert.deepEqual(bl[2].rows, [['Pha', 'Phần tử', 'I'], ['A', '1', '10'], ['', '2', '20'], ['chung']]);
  // dòng toạ độ: ô gộp dọc nằm giữa hai hàng
  const ls = B.lines(ps).filter(l => l.page === 1), y = t => ls.find(l => l.chunks.some(k => k.t === t)).y;
  assert.ok(y('A') < y('10') && y('A') > y('20'));
});

test('thông tin chung: hai ô dính liền tách theo nhãn; ghi chú trống không nuốt kết luận', () => {
  const rows = J(B.blocks(pages([[['Tên trạm (Project): Trạm X Vị trí lắp đặt (Site): Ngăn 1'], ['GHI CHÚ (Remark): KẾT LUẬN (Conclusion): Đạt']]], ['KẾT QUẢ THÍ NGHIỆM'])))[0].rows;
  assert.deepEqual(rows.slice(0, 2), [['Tên trạm (Project): Trạm X', 'Vị trí lắp đặt (Site): Ngăn 1'], ['GHI CHÚ (Remark):', 'KẾT LUẬN (Conclusion): Đạt']]);
});

test('CSV: số liệu, kết luận không dính hàng ký tên', () => {
  const r = read('CSV', head('BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SẾT VAN', 'S1, S2, S3', [when('Lý do kiểm định')]),
    ['KẾT QUẢ KIỂM ĐỊNH, THÍ NGHIỆM', '2. Do diện trở cách điện (Measurement of insulation resistance), (MΩ):',
      [['Phần tử (Elements)', 'Pha A', 'Pha B', 'Pha C', 'Ghi chú'], ['Tầng dưới (phần tử 1)', '101', '102', '103', 'Đo ở 5000 VDC'], ['Phần để chống sét', '11', '12', '13', 'Đo ở 1000 VDC']],
      '6. Đo tồn hao công suất (Measurement of power loss):',
      [['Pha', 'Phần tử', 'I', 'P', 'C', 'U', 'Sơ đồ'], ...['A', 'B', 'C'].flatMap((p, i) => [[[p, 'rowspan="2"'], '1', `${i + 1}1`, '5', '30', '10', 'UST'], ['2', `${i + 1}2`, '6', '40', '10', 'GAR']])]]);
  const v = r.state.v;
  assert.deepEqual([v['meta.serial'], v['meta.serialC'], v['meta.date'], v['meta.conclusion'], v['visual.eval']], ['S1', 'S3', '15/10/2026', 'Đạt yêu cầu.', 'Đạt']);
  assert.deepEqual([v['csv.ir.e1.B'], v['csv.ir.base.C'], v['csv.ir.base.u'], v['csv.loss.B2.i'], v['csv.loss.C1.mode']], ['102', '13', '1000', '22', 'UST']);
});

test('DCL: OCR sót nhãn "- Pha B" → bảng tiếp điểm phụ kế tiếp cùng trang thuộc pha B, có nhắc soát', () => {
  const aux = r => [['Hàng kep(Clamps)', 'Tiếp điểm(Contact)', 'Điện trở (Ω)'], ['X1: 1-2', 'a', r]];
  const p3 = ['KẾT QUẢ KIỂM ĐỊNH, THÍ NGHIỆM', '7. Do điện trở tiếp xúc tiếp điểm phụ (Contact resistance of auxiliary contacts):', '- Pha A', aux('0,1'), aux('0,2'), '- Pha C', aux('0,3')];
  const r = read('DCL', head('BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY', 'D1, D2, D3', [when('Lý do kiểm định')]), p3);
  assert.deepEqual(['A1', 'B1', 'C1'].map(k => r.state.v[`dcl.aux.${k}.r`]), ['0,1', '0,2', '0,3']);
  assert.ok(r.warnings.some(w => /nhãn pha/.test(w)));
  // bảng nối sang trang sau có lặp tiêu đề vẫn thuộc pha đang đọc
  const r2 = read('DCL', head('BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY', 'D1'), p3.slice(0, 4), [aux('0,4'), '- Pha B', aux('0,2')]);
  assert.deepEqual(['A1', 'A2', 'B1'].map(k => r2.state.v[`dcl.aux.${k}.r`]), ['0,1', '0,4', '0,2']);
});

test('KK và TU: bảng R một chiều, tỷ số định mức giữ dấu √', () => {
  const kk = read('KK', head('BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ', 'K1', [when('Lý do thí nghiệm (Purpose of test)')]),
    ['KẾT QUẢ THÍ NGHIỆM', '3. Diện trở một chiều (DC resistance): t = 30 °C', [['Đối tượng đo', 'T1', 'T1+T2'], ['Diện trở 1 chiều (mΩ)', '1,1', '2,2']]]).state;
  assert.deepEqual([kk.v['kk.dcr.r.t1'], kk.v['kk.dcr.r.t2'], kk.v['dcr.t'], kk.cfg.variant], ['1,1', '2,2', '30', 'kt']);
  const tu = read('TU', head('BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP', 'U1, U2, U3', [['Tỷ số (Ratio): <eq>110:\\sqrt{3}/0,11:\\sqrt{3}</eq>', ['', 'colspan="2"']], when('Lý do thí nghiệm (Purpose of test)')]),
    ['KẾT QUẢ THÍ NGHIỆM', '3. Diện trở một chiều (DC resistance):', 'Đo ở nhiệt độ: t= 34 °C', [['Cuộn dây', 'Pha A', 'Pha B', 'Pha C'], ['Thứ câp 1 (1st Secondary): 1a1n', '0,11', '0,12', '0,13']]]).state.v;
  assert.deepEqual([tu['meta.ratio'], tu['dcr.t'], tu['tu.dcr.w1.B']], ['110:√3/0,11:√3', '34', '0,12']);
});

test('TI: tgδ và tỷ số theo pha', () => {
  const v = read('TI', head('BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIÊN', 'T1, T2, T3', [when('Lý do thí nghiệm (Purpose of test)')]),
    ['KẾT QUẢ THÍ NGHIỆM', '3. Hệ số tồn hao điện môi (Dissipation factor): t = 30 °C',
      [['Pha', 'U (kV)', 'Tgδ (%)', 'C (pF)', 'Sơ đồ đo'], ['A', '10', '0,31', '401', 'UST'], ['B', '10', '0,32', '402', 'UST'], ['C', '10', '0,33', '403', 'UST']],
      '6. Tỷ sô biến (Ratio):',
      [['Cuộn dây', 'Đầu phân dòng', 'Tỷ số đo', 'Sai số', 'Tỷ số đo', 'Sai số', 'Tỷ số đo', 'Sai số'], ['1', '1S1-1S2', '800,8', '0,1', '801,6', '0,2', '799,2', '-0,1']]]).state.v;
  assert.deepEqual([v['tgd.s2.B.tgd'], v['tgd.s2.C.c'], v['tgd.t'], v['ti.ratio.w1s2.C'], v['ti.ratio.w1s2.n']], ['0,32', '403', '30', '799,2', '800']);
});

test('TI: OCR sót nhãn "+ Pha B" → không ghi đè số từ hóa pha A, có nhắc soát', () => {
  const ex = i => [['U(V) / I(mA)', '100', '200'], ['1S1-1S2', `${i},1`, `${i},2`]];
  const r = read('TI', head('BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN', 'T1'), ['KẾT QUẢ THÍ NGHIỆM', '4. Đặc tính từ hoá (Excitation curve):', '+ Pha A', ex(1), ex(2), '+ Pha C', ex(3)]);
  assert.deepEqual(['A', 'B', 'C'].map(p => r.state.v[`ti.ex.${p}.w1i.p2`]), ['1,2', '2,2', '3,2']);
  assert.ok(r.warnings.some(w => /nhãn pha/.test(w)));
});

test('sót cả tiêu đề và thông tin chung trang 1: vẫn đọc số liệu, nhắc nhập; tiêu đề của loại khác thì từ chối', () => {
  const body = ['KẾT QUẢ THÍ NGHIỆM', '3. Điện trở một chiều (DC resistance): t = 30 oC', [['Đối tượng đo', 'T1', 'T1+T2'], ['Điện trở 1 chiều (mΩ)', '1,1', '2,2']]];
  const r = read('KK', [[['1. Kiểm tra bên ngoài (Visual inspection)', '✓', 'Đạt'], w2('KẾT LUẬN (Conclusion): Đạt')]], body);
  assert.deepEqual([r.state.v['kk.dcr.r.t2'], r.state.v['visual.eval'], r.state.v['meta.conclusion']], ['2,2', 'Đạt', 'Đạt']);
  assert.ok(r.warnings.some(w => /số chế tạo/.test(w)));
  assert.throws(() => read('KK', head('BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP', 'U1'), body), /không phải BBTN kháng khô/);
});

test('MC: nhiều chỗ cắt trong một ô; "Đóng 1 (Close coil 1)"; ô gộp 3 pha', () => {
  const g = t => [t, 'rowspan="2"'], all = x => [x, 'colspan="3"'];
  const v = read('MC', head('BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẤT SF6', 'M1', [when('Lý do kiểm định, thí nghiệm')]),
    ['KẾT QUẢ KIỂM ĐỊNH, THÍ NGHIỆM', '5. Do thời gian vận hành và điện trở tiếp xúc mạch chính (Measurement of operating times):', '5.2 Máy cắt có 2 tiếp điểm/1 pha.',
      [[['Hạng mục', 'colspan="2"'], 'Pha A', 'Pha B', 'Pha C'], [['Diện trở tiếp xúc (µΩ)', 'colspan="2"'], 'A1:31A2:32', 'B1: 33B2:34', 'C1:35C2:36'],
        [g('Độ không đồng thời trong 1 pha (Diff. time in phase)'), 'Cuộn cắt 1 (Open coil 1)', '0.3', '0', '0.1'], ['Đóng 1 (Close coil 1)', '0.2', '0.4', '0.5'],
        [g('Độ không đồng thời giữa các pha (Diff. time between phases)'), 'Cuộn cắt 1 (Open coil 1)', all('0.7')], ['Đóng 1 (Close coil 1)', all('0.9')]]]).state.v;
  assert.deepEqual([v['mc.t.A2.rc'], v['mc.t.C1.rc'], v['mc.syncp.o1.A'], v['mc.syncp.c.C'], v['mc.synca.o1.v'], v['mc.synca.c.v']], ['32', '35', '0.3', '0.5', '0.7', '0.9']);
});

test('mọi loại đọc được PDF đều nhận tệp MinerU', () => {
  c.EquipmentTypes.list().filter(t => t.importPdfReport).forEach(t => assert.equal(c.EquipmentTypes.feature(t.code, 'ocrSidecar'), true, t.code));
});
