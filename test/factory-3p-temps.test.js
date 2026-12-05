'use strict';
// Test Report MBA 3 pha, bố cục thứ hai: bảng R15…R600 có tiêu đề cột là sơ đồ đo, bảng tgδ "Sơ đồ đo mạch" có cột nhiệt độ
// riêng, bảng mạch từ / gông từ cột "Điện trở cách điện", bảng sứ "C1 thực đo" / "Số sê-ri (S/N)" / "Hệ số Tanδ", nhiệt độ
// đo R một chiều ghi "khi đo: t°C". Nhiệt độ đo nhập bổ sung cho file (Factory.withTemps) khi file không ghi. Số liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const ctx = load(CORE);
const { Factory, XLSX } = ctx;
const SN = 'SN3P-0002';

function workbook({ dcrT = true } = {}) {
  const wb = XLSX.utils.book_new();
  const add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  add('Overview & Summary', [['TỔNG HỢP'], [`Nhà sản xuất: Hãng giả | Serial No: ${SN}`]]);
  add('1. Specs & Nameplate', [['THÔNG SỐ'], [''], ['Hạng mục thông số', 'Đơn vị', 'HV', 'MV', 'LV', 'Ghi chú'], ['Mã số chế tạo (Serial Number)', 'S/N', SN, SN, SN, '']]);
  add('4. DC Resistance', [
    ['ĐO ĐIỆN TRỞ MỘT CHIỀU CUỘN DÂY (QUY ĐỔI VỀ 75°C)'],
    dcrT ? ['Nhiệt độ dầu khi đo: 29.1°C', 'Hệ số quy đổi về 75°C: K = (235 + 75) / (235 + 29.1)'] : ['Hệ số quy đổi về 75°C theo nhiệt độ dầu'],
    ['Cuộn dây (Winding)', 'Vị trí nấc (Tap)', 'Pha A-Am (Ω)', 'Pha B-Bm (Ω)', 'Pha C-Cm (Ω)', 'Giá trị Trung bình (Ω)', 'Điện trở quy đổi 75°C (Ω)', 'Độ lệch pha (%)', 'Đánh giá'],
    ['Cao áp SER (HV)', 1, 0.1364, 0.1376, 0.1376, null, null, null, 'Đạt'],
    ['Trung áp COM (MV)', 'Am,Bm,Cm-N', 0.1008, 0.1015, 0.1014, null, null, null, 'Đạt'],
    ['Hạ áp LV', 'a-c, b-a, c-b', 0.01755, 0.01751, 0.01745, null, null, null, 'Đạt'],
  ]);
  add('5. Insulation & TanDelta', [
    ['ĐO ĐIỆN TRỞ CÁCH ĐIỆN, HỆ SỐ TỔN HAO'],
    ['Tiêu chuẩn: R60 > 600 MΩ ở 20°C'],
    ['1. ĐIỆN TRỞ CÁCH ĐIỆN CUỘN DÂY'],
    ['Thời gian đo (Time)', 'HV/MV ~ LV, G', 'HV/MV, LV ~ G', 'LV ~ HV/MV, G', 'HV/MV ~ LV', 'Nhiệt độ dầu (°C)', 'Ghi chú'],
    ['15 giây (R15)', 3600, 3200, 2500, 6000, 27.7, '-'],
    ['1 phút (R60)', 4200, 4100, 3900, 7000, 27.7, '-'],
    ['10 phút (R600)', 7800, 7500, 12600, 15200, 27.7, '-'],
    ['2. ĐIỆN TRỞ CÁCH ĐIỆN MẠCH TỪ'],
    ['Hạng mục kiểm tra', 'Thời gian đo', 'Điện trở cách điện (MΩ)', 'Tiêu chuẩn đánh giá', 'Nhiệt độ dầu (°C)', 'Kết luận', 'Ghi chú'],
    ['Mạch từ đến vỏ và đất', '1 phút', 1770, '> 600 MΩ', 27.7, 'Satisfactory', ''],
    ['Gông từ đến vỏ và đất', '1 phút', 2010, '> 600 MΩ', 27.7, 'Satisfactory', ''],
    ['3. TỔN HAO ĐIỆN MÔI (TANδ)'],
    ['Sơ đồ đo mạch', 'Hệ số Tanδ thực đo (%)', 'Điện dung C (pF)', 'Tiêu chuẩn Tanδ ở 20°C', 'Nhiệt độ dầu (°C)', 'Kết luận', 'Ghi chú'],
    ['HV/MV ~ LV, G', 0.193, 13440, '≤ 1.5 %', 29.4, 'Satisfactory', ''],
    ['LV ~ HV/MV, G', 0.213, 20260, '≤ 1.5 %', 29.4, 'Satisfactory', ''],
    ['HV/MV, LV ~ G', 0.214, 24520, '≤ 1.5 %', 29.4, 'Satisfactory', ''],
  ]);
  add('10. Bushings (Sứ xuyên)', [
    ['THÔNG SỐ KỸ THUẬT VÀ KẾT QUẢ ĐO KIỂM SỨ XUYÊN'],
    ['Tổng số 4 bộ sứ | Tiêu chuẩn: C1 sai số cho phép ≤ ±3.0%, Tanδ ≤ 0.7% | Dầu khi đo: 29.4°C'],
    ['Vị trí đầu sứ', 'Pha', 'Mã hiệu sứ (Type)', 'Nhà sản xuất', 'Số sê-ri (S/N)', 'Cấp điện áp', 'Điện dung C1 nhãn (pF)', 'Điện dung C1 thực đo (pF)', 'Sai số C1 (%)', 'Hệ số Tanδ (%)', 'Đánh giá'],
    ['Cao áp (HV)', 'A', 'SU-HV', 'Hãng sứ', 'BS-1', '252 kV', 386, 381.7, null, 0.276, 'Passed'],
    ['Trung tính (Neutral)', 'N', 'SU-N', 'Hãng sứ', 'BS-2', '72.5 kV', 470, 467.6, null, 0.218, 'Passed'],
    ['Trung áp (MV)', 'Bm', 'SU-MV', 'Hãng sứ', 'BS-3', '126 kV', 390, 390.4, null, 0.219, 'Passed'],
    ['Hạ áp (LV)', 'c', 'SU-LV', 'Hãng sứ', 'BS-4', '24 kV', 430, 426.2, null, 0.256, 'Passed'],
  ]);
  return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
}

test('Test Report 3 pha bố cục thứ hai: sơ đồ đo theo tiêu đề cột, nhiệt độ riêng tgδ, mạch từ, sứ, nhiệt độ R một chiều', () => {
  const F = Factory.fromBase64(workbook(), 'gia-3p-b.xlsx'), D = F.data;
  assert.deepEqual(Array.from(D.order), [SN]);
  // R15…R600 theo đúng tiêu đề cột (không theo thứ tự bảng tgδ)
  assert.equal(F.ins('HV+MV+N-LV+TANK', 'r60', SN), 4200);
  assert.equal(F.ins('HV+MV+N+LV-TANK', 'r60', SN), 4100);
  assert.equal(F.ins('LV-HV+MV+N+TANK', 'r60', SN), 3900);
  assert.equal(F.ins('HV+MV+N-LV', 'r60', SN), 7000);
  assert.equal(F.ins('LV-HV+MV+N+TANK', 'kht', SN), 1.56);
  assert.equal(F.ins('HV+MV+N-LV+TANK', 'pi', SN), 1.86);
  assert.deepEqual([F.ins('CORE', 'r60', SN), F.ins('CLAMP', 'r60', SN)], [1770, 2010]);
  assert.deepEqual([F.ins('LV-HV+MV+N+TANK', 'tgd', SN), F.ins('HV+MV+N+LV-TANK', 'c', SN)], [0.213, 24520]);
  // nhiệt độ: cách điện 27,7 °C (cột bảng R), tgδ 29,4 °C (cột bảng tgδ)
  assert.equal(F.insT(SN), 27.7);
  assert.equal(F.tgdT(SN), 29.4);
  // R một chiều: "khi đo: 29.1°C" → quy 75 °C
  const r = F.dcr('SER', '1', F.phaseKey(SN, 'B'));
  assert.equal(r.measT, 29.1);
  assert.ok(Math.abs(r.r75 - 0.1376 * 310 / 264.1) < 1e-6);
  // sứ: số sê-ri, C1 thực đo, tanδ, nhiệt độ dầu ở dòng tiêu đề
  const b = F.bushingBySerial('BS-3');
  assert.deepEqual([b.c1, b.td, b.t, b.terminal, b.mba], [390.4, 0.219, 29.4, '2.1', F.phaseKey(SN, 'B')]);
  assert.equal(F.bushingByUnit(F.phaseKey(SN, 'N'), '2').serial, 'BS-2');
  assert.ok(!D.warnings.some(w => /sơ đồ đo|nhiệt độ đo/i.test(w)), D.warnings.join('; '));
  assert.deepEqual(Array.from(Factory.missingTemps(F)), []);
});

test('file thiếu nhiệt độ đo R một chiều: báo thiếu, nhập bổ sung cho file thì quy đổi 75 °C', () => {
  const F = Factory.fromBase64(workbook({ dcrT: false }), 'gia-3p-b.xlsx');
  const k = F.phaseKey(SN, 'A');
  assert.equal(F.dcr('SER', '1', k), null, 'chưa quy đổi được: không có số liệu so sánh');
  assert.ok(F.data.warnings.some(w => /một chiều: không đọc được nhiệt độ đo/.test(w)));
  const miss = Factory.missingTemps(F);
  assert.equal(miss.length, 1);
  assert.deepEqual([miss[0].serial, miss[0].dcr, miss[0].ins], [SN, true, false]);
  // nhiệt độ kiểu VN "30,5"; K = 235 (đồng) theo công thức ghi ở sheet
  const G = Factory.withTemps(F, { [SN]: { dcr: '30,5' } });
  const r = G.dcr('SER', '1', k);
  assert.equal(r.measT, 30.5);
  assert.ok(Math.abs(r.r75 - 0.1364 * 310 / 265.5) < 1e-6);
  assert.ok(Math.abs(G.dcr('LV', null, F.phaseKey(SN, 'C')).r75 - 0.01745 * 310 / 265.5) < 1e-6);
  assert.ok(!G.data.warnings.some(w => /một chiều: không đọc được nhiệt độ đo/.test(w)), 'bỏ cảnh báo đã bổ sung');
  assert.deepEqual(Array.from(Factory.missingTemps(G)), []);
  // file gốc không đổi; không nhập gì → trả nguyên file
  assert.equal(F.dcr('SER', '1', k), null, 'chưa quy đổi được: không có số liệu so sánh');
  assert.equal(Factory.withTemps(F, { [SN]: { dcr: '' } }), F);
  assert.equal(Factory.withTemps(F, null), F);
  // nhập nhiệt độ cách điện / tgδ bổ sung: ghi đè nhiệt độ đọc từ file
  const H = Factory.withTemps(F, { [SN]: { ins: '25', tgd: '26' } });
  assert.deepEqual([H.insT(SN), H.tgdT(SN), H.insT(F.phaseKey(SN, 'B'))], [25, 26, 25]);
});

test('đánh giá tgδ cuộn dây quy đổi số liệu xuất xưởng theo nhiệt độ đo tgδ của Test Report', () => {
  const T = ctx.EquipmentTypes.get('MBA');
  const F = Factory.fromBase64(workbook(), 'gia-3p-b.xlsx');
  const cfg = Object.assign(T.defaultCfg(), { template: '110', layout: '110', topology: 'threePhase' });
  const schema = T.buildSchema(cfg);
  const g = ctx.Common.findGrid(schema, 'wtgd.meas'), row = g.rows.find(r => r.fcfg === 'HV+MV+N-LV+TANK');
  const v = { 'meta.serial': SN, 'meta.reason': 'Định kỳ', 'wtgd.t': '29.4', [`wtgd.meas.${row.k}.tgd`]: '0.193', [`wtgd.meas.${row.k}.c`]: '13440' };
  const res = T.evaluate({ type: 'MBA', v, cfg, sum: { tick: {}, ev: {} }, att: {} }, F, schema);
  const f = res.findings.filter(x => x.sec === 'wtgd' && /xuất xưởng|XX/.test(`${x.item} ${x.ref || ''} ${x.basis || ''} ${x.note || ''}`));
  assert.ok(f.length, 'có so sánh với xuất xưởng');
  // cùng nhiệt độ với tgδ xuất xưởng (29,4 °C) → không lệch
  assert.ok(f.every(x => x.status !== 'fail'), f.map(x => `${x.item}: ${x.status} ${x.note || ''}`).join(' | '));
});
