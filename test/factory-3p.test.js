'use strict';
// Test Report MBA 3 pha chung một vỏ (một số chế tạo, số liệu theo Pha A / B / C): đọc file, tra số liệu theo pha
// (phaseKey), đánh giá biểu mẫu 110–220 kV so đúng pha, lưu CSDL (factorySessions) rồi dựng lại (fromRows). Số liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const ctx = load(CORE);
const { Factory, MbaRows, XLSX } = ctx;
const T = ctx.EquipmentTypes.get('MBA');
const J = x => JSON.parse(JSON.stringify(x));
const SN = 'SN3P-0001';

function workbook() {
  const wb = XLSX.utils.book_new();
  const add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  add('Overview & Summary', [
    ['TỔNG HỢP KẾT QUẢ THỬ NGHIỆM XUẤT XƯỞNG MÁY BIẾN ÁP 220kV (3 PHA)'],
    [`Trạm biến áp: Trạm giả | Nhà sản xuất: Hãng giả | Serial No: ${SN}`],
    ['STT', 'Hạng mục thử nghiệm / Thông số kỹ thuật', 'Đơn vị', 'Giá trị bảo đảm (Guaranteed)', 'Giá trị thực đo (Measured)', 'Tiêu chuẩn', 'Kết luận'],
    [1, 'Tổn hao không tải (No-load loss P0)', 'kW', '≤ 60', 50.5, 'IEC', 'Đạt'],
    [2, 'Dòng điện không tải (No-load current I0)', '%', '≤ 0.15', 0.04, 'IEC', 'Đạt'],
  ]);
  add('1. Specs & Nameplate', [
    ['THÔNG SỐ KỸ THUẬT'], [''],
    ['Hạng mục thông số', 'Ký hiệu / Đơn vị', 'Cuộn Cao áp (HV)', 'Cuộn Trung áp (MV)', 'Cuộn Hạ áp (LV)', 'Ghi chú'],
    ['Kiểu máy biến áp (Type)', 'Model', 'MBA tự ngẫu 3 pha', null, null, ''],
    ['Mã số chế tạo (Serial Number)', 'S/N', SN, SN, SN, 'Job No: J-1 | Năm chế tạo: 2020'],
    ['Dung lượng định mức theo phương thức làm mát', 'MVA', null, null, null, null],
    ['  - Chế độ ONAN', 'MVA', 150, 150, 30, ''],
    ['  - Chế độ ONAF2', 'MVA', 250, 250, 50, ''],
    ['Điện áp định mức (Rated Voltage)', 'kV', '225', '115', '23', ''],
    ['Tổ đấu dây (Connection Symbol)', 'Vector', 'YNa0d11', 'YNa0d11', 'YNa0d11', ''],
  ]);
  add('3. Voltage Ratio & Polarity', [
    ['ĐO TỶ SỐ ĐIỆN ÁP'], [''],
    ['1. TỶ SỐ ĐIỆN ÁP CUỘN CAO ÁP - TRUNG ÁP (HV - MV: 225kV / 115kV)'],
    ['Nấc phân áp (Tap)', 'Điện áp HV (V)', 'Điện áp MV (V)', 'Tỷ số định mức (Nameplate)', 'Pha A Thực đo', 'Pha A Sai số (%)', 'Pha B Thực đo', 'Pha B Sai số (%)', 'Pha C Thực đo', 'Pha C Sai số (%)', 'Kết luận'],
    [1, '247500/√3', '115000/√3', 2.1522, 2.1504, -0.08, 2.15, -0.1, 2.1503, -0.09, 'Đạt'],
    ['9A', '225000/√3', '115000/√3', 1.9565, 1.9557, -0.04, 1.9561, -0.02, 1.9557, -0.04, 'Đạt'],
    ['2. TỶ SỐ ĐIỆN ÁP CUỘN CAO ÁP - HẠ ÁP (HV - LV: 225kV / 23kV)'],
    ['Nấc phân áp (Tap)', 'Điện áp HV (V)', 'Điện áp LV (V)', 'Tỷ số định mức (Nameplate)', 'Pha A-N/a-c', 'Sai số (%)', 'Pha B-N/b-a', 'Sai số (%)', 'Pha C-N/c-b', 'Sai số (%)', 'Kết luận'],
    [1, '247500/√3', '23000', 6.2128, 6.2196, 0.11, 6.2197, 0.11, 6.2189, 0.1, 'Đạt'],
    ['3. TỶ SỐ ĐIỆN ÁP MV - LV & KIỂM TRA TỔ ĐẤU DÂY'],
    ['Cuộn dây', 'Điện áp MV (V)', 'Điện áp LV (V)', 'Tỷ số định mức', 'Pha Am-N/a-c', 'Sai số (%)', 'Pha Bm-N/b-a', 'Sai số (%)', 'Pha Cm-N/c-b', 'Sai số (%)', 'Kết luận'],
    ['MV - LV', '115000/√3', '23000', 2.8868, 2.8908, 0.14, 2.8907, 0.13, 2.8909, 0.15, 'Đạt'],
  ]);
  add('4. DC Resistance', [
    ['ĐO ĐIỆN TRỞ MỘT CHIỀU CUỘN DÂY (NHIỆT ĐỘ THỰC TẾ 30°C & QUY ĐỔI 75°C)'],
    ['R75 = R_t × (235 + 75) / (235 + 30)'],
    ['Cuộn dây (Winding)', 'Vị trí nấc (Tap)', 'Pha A (Ω)', 'Pha B (Ω)', 'Pha C (Ω)', 'Giá trị Trung bình (Ω)', 'Quy đổi 75°C (Ω)', 'Độ lệch (%)', 'Đánh giá'],
    ['HV (Ser: A-Am, B-Bm, C-Cm)', 1, 0.137, 0.138, 0.139, null, null, null, 'Đạt'],
    ['HV (Ser: A-Am, B-Bm, C-Cm)', '9A', 0.118, 0.12, 0.119, null, null, null, 'Đạt'],
    ['MV (Com: Am-N, Bm-N, Cm-N)', '-', 0.098, 0.099, 0.0985, null, null, null, 'Đạt'],
    ['LV (a-c, b-a, c-b)', '-', 0.0176, 0.0177, 0.0175, null, null, null, 'Đạt'],
  ]);
  add('5. Insulation & TanDelta', [
    ['ĐIỆN TRỞ CÁCH ĐIỆN & TG ĐENTA'],
    ['Nhiệt độ dầu đo điện trở cách điện: 28°C (Megger 5000V) | Nhiệt độ dầu đo Tanδ: 29.0°C'],
    [],
    ['1. ĐIỆN TRỞ CÁCH ĐIỆN CUỘN DÂY'],
    ['15 giây (R15)', 3000, 2500, 2600, 5000, '-', 'Ghi nhận'],
    ['1 phút (R60)', 3900, 3300, 4000, 6700, '> 600', 'Đạt'],
    ['10 phút (R600)', 7000, 6300, 12000, 14000, '-', 'Ghi nhận'],
    ['2. ĐIỆN TRỞ CÁCH ĐIỆN MẠCH TỪ & GÔNG TỪ'],
    ['Hạng mục đo', 'Điện áp thử', 'Thời gian đo', 'Giá trị đo được (MΩ)', 'Nhiệt độ dầu (°C)', 'Tiêu chuẩn', 'Kết luận'],
    ['Mạch từ đến vỏ thùng (Core ~ Tank, Ground)', '2500V DC', '1 phút', 1400, 28, '≥ 1000', 'Đạt'],
    ['Gông từ đến vỏ thùng (Clamp ~ Tank, Ground)', '2500V DC', '1 phút', 1700, 28, '≥ 1000', 'Đạt'],
    ['3. ĐIỆN DUNG & TANδ CUỘN DÂY'],
    ['Mạch đo (Connection)', 'Hệ số tổn hao Tanδ (%)', 'Điện dung C (pF)', 'Nhiệt độ dầu (°C)', 'Tiêu chuẩn', 'Phương pháp', 'Đánh giá'],
    ['HV/MV ~ LV, Ground', 0.2, 13400, 29, '≤ 1.5', 'Schering', 'Đạt'],
    ['LV ~ HV/MV, Ground', 0.22, 20100, 29, '≤ 1.5', 'Schering', 'Đạt'],
    ['HV/MV, LV ~ Ground', 0.23, 24400, 29, '≤ 1.5', 'Schering', 'Đạt'],
    ['HV/MV ~ LV', 0.18, 4570, 29, '≤ 1.5', 'Schering', 'Đạt'],
  ]);
  add('6. Losses & Impedance', [
    ['TỔN HAO'], [''],
    ['1. THỬ NGHIỆM TỔN HAO KHÔNG TẢI'],
    ['% Điện áp định mức', "Điện áp TB U' (V)", 'Điện áp RMS U (V)', 'Dòng pha a (A)', 'Dòng pha b (A)', 'Dòng pha c (A)', 'Dòng TB (A)', 'Dòng I0 (%)', 'Tổn hao đo (kW)', 'Tổn hao hiệu chỉnh P0 (kW)'],
    ['100% Un (23.0 kV)', 23000, 23050, 1.7, 1.8, 2.3, 1.93, 0.03, 50.7, 50.5],
    ['2. THỬ NGHIỆM TRỞ KHÁNG NGẮN MẠCH'],
    ['Cặp cuộn dây', 'Nấc (Tap)', 'Dung lượng Base (MVA)', 'Dòng thử (A)', 'Điện áp trở kháng TB (V)', '%IZ thực đo (%)', 'Tổn hao đo Pk (kW)', 'Nhiệt độ đo (°C)', '%IZ ở 75°C (%)', 'Tổn hao Pk 75°C (kW)', 'Giá trị bảo đảm'],
    ['HV - MV', '9A', 250, 642, 24440, 10.86, 339.6, 28.5, 10.86, 372.5, '%IZ: 11.0 (±5%) | Pk ≤ 380 kW'],
    ['HV - LV', '9A', '50 (250)', 128, 16000, 7.11, 61.9, 28.5, '7.11 (35.56%)', 69.6, '%IZ quy đổi: 35.0 (±10%)'],
  ]);
  add('10. Bushings (Sứ xuyên)', [
    ['SỨ XUYÊN'], ['Điện áp thử nghiệm: 10 kV, nhiệt độ dầu 29.0°C | Tiêu chuẩn: Tanδ ≤ 0.7%, sai số C1 ≤ ±3.0%'],
    ['1. BẢNG SỐ LIỆU ĐO C1 VÀ TAN ĐENTA'],
    ['Vị trí sứ', 'Pha', 'Mã hiệu chủng loại (Type)', 'Nhà sản xuất', 'Số chế tạo (Serial No.)', 'Điện áp định mức Um', 'Điện dung C1 nhãn (pF)', 'Điện dung C1 đo (pF)', 'Sai số C1 (%)', 'Tanδ đo (%)', 'Kết luận'],
    ['Cao áp (HV)', 'A', 'SU-HV', 'Hãng sứ', 'BS-A', '252 kV', 384, 379.5, null, 0.256, 'Đạt'],
    ['Cao áp (HV)', 'B', 'SU-HV', 'Hãng sứ', 'BS-B', '252 kV', 383, 379.6, null, 0.271, 'Đạt'],
    ['Trung tính (Neutral)', 'N', 'SU-N', 'Hãng sứ', 'BS-N', '72.5 kV', 469, 466, null, 0.218, 'Đạt'],
    ['Trung áp (MV)', 'Am', 'SU-MV', 'Hãng sứ', 'BS-AM', '126 kV', 394, 391.9, null, 0.187, 'Đạt'],
  ]);
  add('11. FRA & Test Conditions', [['FRA'], ['Đánh giá cách điện FDS: Độ ẩm giấy 0.8%']]);
  add('12. BCT (Biến dòng sứ)', [
    ['BCT'], [''],
    ['Vị trí sứ / Pha', 'Số hiệu CT', 'Ký hiệu đầu ra', 'Tỷ số định mức', 'Điện trở DC 75°C (Ω)', 'Tỷ số thực đo', 'Cực tính', 'Cấp chính xác', 'Kết luận'],
    ['HV - Pha A', 'CT 1', 'A1S1 - A1S2', '600/1', 5.99, '600/1', 'Subtractive', '5P20', 'Đạt'],
    ['HV - Pha B', 'CT 1', 'B1S1 - B1S2', '600/1', 5.95, '600/1', 'Subtractive', '5P20', 'Đạt'],
    ['MV - Pha Am', 'CT 6', 'Am1S1 - Am1S2', '800/1', 6.45, '800/1', 'Subtractive', '5P20', 'Đạt'],
  ]);
  return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
}

const F = Factory.fromBase64(workbook(), 'gia-3p.xlsx');

test('đọc Test Report 3 pha: một số chế tạo, số liệu riêng từng pha theo phaseKey', () => {
  const D = F.data;
  assert.deepEqual(J(D.order), [SN]);
  assert.equal(F.threePhase(SN), true);
  assert.equal(F.phaseKey(SN, 'B'), `${SN}#B`);
  assert.equal(F.phaseKey(SN, 'a', 'lv'), `${SN}#LV:A`);
  assert.equal(D.specs.manufacturer, 'Hãng giả');
  assert.equal(D.specs.power.HV, 250, 'công suất theo chế độ làm mát lớn nhất');
  assert.equal(D.units[SN].jobNo, 'J-1');
  assert.equal(D.units[SN].noLoadLoss, 50.5);
  // tỷ số: điện áp nấc V → kV; sai số theo pha; bảng HV-LV riêng
  const t1 = F.ratioTap('1');
  assert.deepEqual([t1.hvKV, t1.mvKV, t1.nominal, t1.err[F.phaseKey(SN, 'B')]], [247.5, 115, 2.1522, -0.1]);
  assert.equal(D.ratio.taps.length, 2);
  assert.equal(D.ratio.hl.length, 1);
  assert.deepEqual([D.ratio.mvlv.lvKV, D.ratio.mvlv.err[`${SN}#C`]], [23, 0.15]);
  // R một chiều: quy về 75 °C theo công thức của sheet (235 + 75) / (235 + 30)
  const r = F.dcr('SER', '9A', F.phaseKey(SN, 'B'));
  assert.ok(Math.abs(r.r75 - 0.12 * 310 / 265) < 1e-6);
  assert.equal(r.measT, 30);
  assert.equal(F.dcr('LV', null, F.phaseKey(SN, 'C')).meas, 0.0175);
  // cách điện: các cột R15…R600 theo thứ tự sơ đồ của bảng tgδ; Kht, PI tính
  assert.deepEqual([F.ins('HV+MV+N-LV+TANK', 'r60', SN), F.ins('LV-HV+MV+N+TANK', 'r60', SN), F.ins('HV+MV+N+LV-TANK', 'tgd', SN), F.ins('CORE', 'r60', SN)], [3900, 3300, 0.23, 1400]);
  assert.equal(F.ins('HV+MV+N-LV+TANK', 'kht', SN), 1.3);
  assert.equal(F.ins('HV+MV+N-LV+TANK', 'pi', SN), 1.79);
  assert.equal(F.insT(SN), 28);
  assert.equal(F.moisture(SN), 0.8);
  // sứ theo pha + vị trí; BCT theo phía + pha, bỏ tên pha trong số hiệu đầu ra
  assert.equal(F.bushingByUnit(F.phaseKey(SN, 'B'), '1.1').serial, 'BS-B');
  assert.equal(F.bushingByUnit(F.phaseKey(SN, 'N'), '2').serial, 'BS-N');
  assert.equal(F.bushingByUnit(F.phaseKey(SN, 'A'), '2.1').serial, 'BS-AM');
  assert.equal(F.bct(F.phaseKey(SN, 'B', 'hv'), '1S1-1S2').r75, 5.95);
  assert.equal(F.bct(F.phaseKey(SN, 'A', 'mv'), '1S1-1S2').r75, 6.45);
  // không tải theo mức điện áp, ngắn mạch
  assert.equal(F.noLoadAt(SN, { kv: 23.0 }).p0, 50.5);
  const sc = F.shortCircuitFor(SN)[0];
  assert.deepEqual([sc.pair, sc.tap, sc.ukPct, sc.pkKw, sc.ukGuarantee], ['HV-MV', '9A', 10.86, 372.5, '11.0 (±5%)']);
  // HV-LV đo ở 50 MVA: Uk lấy giá trị quy đổi 250 MVA ghi trong ngoặc
  const hl = F.shortCircuitFor(SN).find(x => x.pair === 'HV-LV');
  assert.deepEqual([hl.ukPct, hl.ukMeasPct, hl.ukConverted, hl.ukGuarantee], [35.56, 7.11, true, '35.0 (±10%)']);
});

test('đánh giá mẫu 110–220 kV: R một chiều, sai số tỷ số so đúng pha của Test Report 3 pha', () => {
  const cfg = Object.assign(T.defaultCfg(), { template: '110', layout: '110', topology: 'threePhase' });
  const schema = T.buildSchema(cfg);
  const row9 = Common => Common.findGrid(schema, 'dcr.hv').rows.find(r => String(r.tap || r.label).toUpperCase() === '9A' || r.k === 't9');
  const rk = row9(ctx.Common).k;
  const v = { 'meta.serial': SN, 'dcr.hv.t': '30', [`dcr.hv.${rk}.A`]: '216', [`dcr.hv.${rk}.B`]: '219', [`dcr.hv.${rk}.C`]: '217.5' };
  const res = T.evaluate({ type: 'MBA', v, cfg, sum: { tick: {}, ev: {} }, att: {} }, F, schema);
  const xx = res.findings.filter(f => f.sec === 'dcr' && / so với xuất xưởng|XX/.test(`${f.item} ${f.ref}`) && f.ref);
  assert.ok(xx.length >= 3, 'có dòng so với xuất xưởng cho cả ba pha');
  // pha B: SER + COM của pha B (0,12 + 0,099 Ω ở 30 °C → 75 °C)
  const refB = (0.12 + 0.099) * 310 / 265 * 1000;
  const fB = xx.find(f => /pha B|B-N/.test(`${f.loc} ${f.item}`)) || xx[1];
  assert.match(fB.ref, new RegExp(String(Math.round(refB))));
});

test('lưu CSDL rồi dựng lại: số liệu từng pha giữ đúng pha', () => {
  const pack = MbaRows.factorySessions(F).find(p => p.serial === SN);
  const rows = J(pack.rows);
  assert.deepEqual([...new Set(rows.filter(r => r.item === 'DCR').map(r => r.phase))].sort(), ['A', 'B', 'C']);
  assert.equal(rows.find(r => r.item === 'RATIO' && r.param === 'ERR' && r.config === 'HV/MV' && r.tap === '1' && r.phase === 'B').value, -0.1);
  const bct = rows.find(r => r.item === 'BCT_DCR' && r.phase === 'B');
  assert.ok(bct && /^HV\//.test(bct.config));
  const R = Factory.fromRows([{ serial: SN, phase: '', testDate: '2020-05-01', rows: pack.rows.map(r => Object.assign({ serial_no: r.eq === pack.mainRef ? SN : (pack.refs.find(x => x.key === r.eq) || {}).serial_no }, r)) }], 'CSDL');
  assert.equal(R.threePhase(SN), true);
  assert.ok(Math.abs(R.dcr('SER', '9A', R.phaseKey(SN, 'B')).r75 - F.dcr('SER', '9A', F.phaseKey(SN, 'B')).r75) < 1e-6);
  assert.equal(R.ratioTap('1').err[R.phaseKey(SN, 'B')], -0.1);
  assert.equal(R.bct(R.phaseKey(SN, 'B', 'hv'), '1S1-1S2').r75, 5.95);
  assert.equal(R.bushingBySerial('BS-B').c1, 379.6);
  // tỷ số HV:LV theo nấc: lưu CSDL rồi dựng lại vẫn có sai số, tỷ số đo, tỷ số định mức (K / (1 + sai số))
  const hlB = R.ratioHl('1');
  assert.equal(hlB.err[R.phaseKey(SN, 'B')], 0.11);
  assert.equal(hlB.k[R.phaseKey(SN, 'B')], 6.2197);
  assert.ok(Math.abs(hlB.nominal - 6.2128) < 0.001);
});

test('tỷ số HV:LV, MV:LV hiện trường so với Test Report 3 pha: tỷ số định mức, tỷ số đo và sai số XX theo nấc, đúng pha', () => {
  const cfg = Object.assign(T.defaultCfg(), { template: '110', layout: '110', topology: 'threePhase' });
  const schema = T.buildSchema(cfg);
  const hl = ctx.Common.findGrid(schema, 'ratio.hl'), ml = ctx.Common.findGrid(schema, 'ratio.ml');
  const r1 = hl.rows.find(r => String(r.tap) === '1');
  const v = { 'meta.serial': SN, [`ratio.hl.${r1.k}.B`]: '6.2210', [`ratio.ml.${ml.rows[0].k}.C`]: '2.8915' };
  const res = T.evaluate({ type: 'MBA', v, cfg, sum: { tick: {}, ev: {} }, att: {} }, F, schema);
  const fHl = res.findings.find(f => f.item === 'Tỷ số biến HV:LV' && /pha B/.test(f.loc));
  assert.match(fHl.ref, /Kđm = 6,2128; XX đo 6,2197; sai số XX \+0,11 %/);
  assert.equal(fHl.status, 'pass');
  const fMl = res.findings.find(f => f.item === 'Tỷ số biến MV:LV' && /pha C/.test(f.loc));
  assert.match(fMl.ref, /Kđm = 2,8868; XX đo 2,8909; sai số XX \+0,15 %/);
});

test('Test Report 1 pha (cột "Máy N") không đổi: phaseKey trả lại số chế tạo', () => {
  const Fx = require('./mba-fixture').fakeFactory();
  const s = Fx.data.order[0];
  assert.equal(Fx.phaseKey ? Fx.phaseKey(s, 'A') : s, s);
});

test('C1 sứ: Test Report có sứ nhưng không có C1 đo lẫn C1 nhãn → Thiếu dữ liệu, không ghi Đạt; có một trong hai thì vẫn so', () => {
  const cfg = Object.assign(T.defaultCfg(), { template: '110', layout: '110', topology: 'threePhase' });
  const schema = T.buildSchema(cfg);
  const run = patch => {
    const G = Factory.withTemps(F, { [SN]: { ins: '28' } }); // bản sao, không sửa F
    Object.assign(G.bushingBySerial('BS-B'), patch);
    const v = { 'meta.serial': SN, 'b.hv.kmode': 'Nhập K', 'b.hv.meas.serial.B': 'BS-B', 'b.hv.meas.c1.B': '380' };
    return T.evaluate({ type: 'MBA', v, cfg, sum: { tick: {}, ev: {} }, att: {} }, G, schema).findings.find(f => f.item === 'Điện dung C1 sứ');
  };
  const none = run({ c1: null, c1np: null });
  assert.equal(none.status, 'missing');
  assert.deepEqual([none.ref, none.dev], ['', '']);
  assert.match(none.note, /không có C1 đo và C1 nhãn/);
  assert.equal(run({ c1: null, c1np: 380 }).status, 'pass');
  assert.equal(run({ c1: 380, c1np: null }).status, 'pass');
  assert.equal(run({ c1: null, c1np: 300 }).status, 'fail');
});
