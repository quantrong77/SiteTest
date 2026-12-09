// TU kiểu cuộn dây / cảm ứng (cfg.variant 'ind', QĐ 1901 Điều 11 Bảng 14 mục I, Bảng 15): biểu mẫu, đánh giá, dòng CSDL,
// xuất BBTN theo mẫu TU_CU, nhập BBTN cũ. Số liệu giả (số chế tạo, trạm, giá trị đo), không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TU } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TU));
function setup(v = {}, cfg = {}) {
  const c = ctx();
  const T = c.EquipmentTypes.get('TU');
  const state = { type: 'TU', cfg: T.normalizeCfg(Object.assign({ variant: 'ind', windings: 2 }, cfg)), sum: { tick: {}, ev: {} }, v: Object.assign({
    'meta.serial': 'SN-A1', 'meta.serialB': 'SN-B1', 'meta.serialC': 'SN-C1', 'meta.voltage': '24', 'meta.reason': 'Sau lắp đặt', 'meta.date': '15/10/2026',
    'meta.ratio': '22.000:√3 / 110:√3 / 110:3', 'meta.class': '0,5-3P',
  }, v) };
  const schema = T.buildSchema(state.cfg);
  return { c, T, state, schema, res: () => T.evaluate(state, null, schema) };
}
const find = (r, pred) => Array.from(r.findings.filter(pred));

test('TU cảm ứng: mẫu TU_CU, mục 6 thử điện áp cảm ứng thay tgδ, R một chiều có cuộn sơ cấp (Ω), không có ô điện dung', () => {
  const { T, state, schema } = setup();
  assert.equal(state.cfg.template, 'TU_CU');
  assert.equal(schema.variant, 'ind');
  assert.deepEqual(Array.from(schema.sections, s => s.id), ['visual', 'ir', 'dcr', 'pol', 'ratio', 'ind']);
  const dcr = schema.sections.find(s => s.id === 'dcr').grids[0];
  assert.deepEqual(Array.from(dcr.rows, r => r.k), ['p', 'w1', 'w2']);
  assert.equal(dcr.rows[0].label, 'Sơ cấp: A-N');
  assert.match(dcr.title, /\(Ω\)/);
  assert.ok(!schema.head.some(f => f.k === 'meta.cap'));
  assert.equal(T.normalizeCfg({ variant: 'ind', termP: ' A-X ' }).termP, 'A-X');
  // kiểu tụ giữ nguyên
  const cvt = T.buildSchema(T.normalizeCfg({}));
  assert.equal(cvt.variant, 'cvt');
  assert.ok(cvt.sections.some(s => s.id === 'tgd'));
});

test('Bảng 15: R cách điện sơ cấp theo cấp điện áp (từ tỷ số nameplate) và nhiệt độ đo (cột ≥ t đo)', () => {
  const { c } = setup();
  const t15 = c.TuEvaluate.table15;
  assert.equal(t15(22, 26).min, 500);       // 20–35 kV, cột 30 °C
  assert.equal(t15(22, 20).min, 1000);
  assert.equal(t15(110, 45).min, 150);      // >66 kV, cột 50 °C
  assert.equal(t15(6.6, 70).min, 25);       // <10 kV, cột 60 °C
  assert.equal(t15(15, 10).min, 800);       // 10–15 kV, dưới 20 °C → cột 20 °C
  assert.equal(t15(NaN, 30), null);

  const { res } = setup({ 'ir.t': '26', 'tu.ir.p.A': '450', 'tu.ir.p.B': '45000', 'tu.ir.w1.A': '150' });
  const r = res();
  const pri = find(r, f => f.sec === 'ir' && f.item === 'R cách điện sơ cấp');
  assert.equal(pri[0].status, 'fail');
  assert.match(pri[0].limit, /≥ 500 MΩ \(Bảng 15, 20 – 35 kV, cột 30 °C\)/);
  assert.equal(pri[1].status, 'pass');
  assert.equal(find(r, f => f.sec === 'ir' && /thứ cấp/.test(f.item))[0].status, 'fail');   // >200 MΩ
  // NSX nhập riêng thắng Bảng 15
  const own = setup({ 'ir.t': '26', 'tu.ir.p.A': '450' }, { irPriMin: '400' }).res();
  assert.equal(find(own, f => f.item === 'R cách điện sơ cấp')[0].status, 'pass');
});

test('TU cảm ứng: R một chiều sơ cấp (Ω) quy về 75 °C, mục 6 theo kết luận người thử, dòng CSDL', () => {
  const { T, state, schema, res } = setup({ 'dcr.t': '30', 'tu.dcr.p.A': '6675.1', 'tu.dcr.w1.A': '0.0888',
    'ind.u': '220', 'ind.f': '150', 'ind.time': '40', 'ind.text': 'Không phóng điện', 'ind.eval': 'Đạt' });
  const r = res();
  const p = find(r, f => f.item === 'R một chiều cuộn sơ cấp')[0];
  assert.match(p.meas, /Ω @30/);
  assert.match(p.conv, /Ω @75 °C/);
  assert.equal(r.calc['tu.dcr75.p.A'], '7808,6075');
  const ind = find(r, f => f.sec === 'ind')[0];
  assert.equal(ind.status, 'pass');
  // 220 V × Kđm 200 = 44 kV ≥ 80 % × 50 kV (Um 24 kV); f 150 Hz → t ≥ 40 s
  assert.match(ind.meas, /220 V \(sơ cấp ≈ 44,0 kV\), 150 Hz, 40 s — Không phóng điện/);
  assert.match(ind.limit, /80 % × 50 kV = 40,0 kV \(Bảng 18, Um 24,0 kV\); f > 50 Hz; t ≥ 40 s/);
  assert.equal(r.sec.ind.text, 'Đạt');
  // điều kiện thử chưa đủ: người thử chọn Đạt nhưng app báo Cần xem xét
  const weak = setup({ 'ind.u': '180', 'ind.f': '200', 'ind.time': '20', 'ind.eval': 'Đạt' }).res();
  const w = find(weak, f => f.sec === 'ind')[0];
  assert.equal(w.status, 'warn');
  assert.match(w.note, /thời gian thử 20 s < 30 s; điện áp cảm ứng sơ cấp 36,0 kV thấp hơn 80 % Bảng 18 \(40,0 kV\)/);
  const lowF = setup({ 'ind.f': '50', 'ind.eval': 'Đạt' }).res();
  assert.match(find(lowF, f => f.sec === 'ind')[0].note, /tần số thử phải lớn hơn 50 Hz/);
  assert.deepEqual([...setup().c.TuEvaluate.inducedReq(123, 50).up], [148, 184]);
  assert.ok(!r.sec.tgd);
  const rows = T.toRows.fieldRows(state, r, schema).rows;
  const dp = rows.find(x => x.item === 'TU_DCR' && x.config === 'P' && x.phase === 'A');
  assert.equal(dp.unit, 'Ω');
  assert.equal(dp.note, 'A-N');
  assert.equal(rows.find(x => x.item === 'TU_IND' && x.param === 'EVAL').value_text, 'Đạt');
  assert.ok(!rows.some(x => x.item === 'TU_TGD'));
  // phiếu QLTN TU kiểu tụ không dùng cho TU cảm ứng
  const C = ctx();
  assert.equal(C.TuQltn.supports(schema), false);
});

function fakeTpl(ind) {
  const heads = ['Kiểm tra bên ngoài (Visual inspection):', 'Đo điện trở cách điện (Insulation resistance), (MΩ):',
    'Điện trở một chiều cuộn dây (Winding resistance), (Ω):', 'Kiểm tra ký hiệu đầu cực tính các pha (Verification of terminal markings):',
    'Tỷ số biến (Ratio), (V/V):', ind ? 'Thử nghiệm cách điện vòng dây bằng điện áp cảm ứng (Induced over- voltage withstand test):'
      : 'Hệ số tổn hao tgδ và giá trị điện dung của tụ (Capacitance …):', 'THIẾT BỊ THÍ NGHIỆM (Testing instruments):'];
  const paras = heads.map(text => ({ text }));
  const log = { fields: [], cells: {}, inserted: [] };
  const tpl = {
    tables: [{ textContent: `BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP ${ind ? 'KIỂU CẢM ỨNG' : 'KIỂU TỤ'}` }],
    bodyPara: re => paras.find(p => re.test(p.text)) || null,
    writeField(spec, value) { log.fields.push({ r: spec.r, c: spec.c, value }); return true; },
    cell: (t, r, c) => ({ r, c }),
    setCellText(tc, text) { log.cells[`${tc.r},${tc.c}`] = text; return true; },
    insertBlocksAfter(el, blocks) { log.inserted.push({ head: el.text, blocks }); },
    insertBlocksBefore() {}, appendBlocks() {},
  };
  return { tpl, log };
}
const blocksOf = (log, re) => (log.inserted.find(x => re.test(x.head)) || { blocks: [] }).blocks;

test('Xuất BBTN TU cảm ứng: ô trang 1 theo mẫu cảm ứng, hàng sơ cấp R một chiều, mục 6; mẫu sai kiểu → báo', () => {
  const { T, state, schema, res } = setup({ 'meta.project': 'Trạm thử X', 'dcr.t': '75', 'tu.dcr.p.A': '6675.1', 'tu.dcr.w1.A': '0.0888',
    'ind.u': '220', 'ind.text': 'Không phóng điện', 'ind.eval': 'Đạt' });
  const r = res();
  const { tpl, log } = fakeTpl(true);
  assert.equal(T.report.check(tpl).length, 0);
  const out = T.report.fill(tpl, { state, res: r, schema });
  const field = (rr, cc) => (log.fields.find(f => f.r === rr && f.c === cc) || {}).value;
  assert.equal(field(7, 2), '22.000:√3 / 110:√3 / 110:3 (V/V)');   // tỷ số: hàng 7 cột phải
  assert.equal(field(8, 0), 'Sau lắp đặt');
  assert.equal(log.cells['16,3'], '✓');                            // mục 6 ở hàng 10 + 6
  assert.equal(log.cells['16,4'], 'Đạt');
  const d = blocksOf(log, /^Điện trở một chiều/);
  assert.equal(d[d.length - 1].rows[0].join('|'), 'Sơ cấp (Primary): A-N|6675,1||');
  const six = blocksOf(log, /^Thử nghiệm cách điện vòng dây/);
  assert.equal(six.map(b => b.text).join(' / '), 'U thử = 220 V. / Không phóng điện');
  assert.ok(!out.miss.some(m => /mẫu BBTN là/.test(m)));
  // dùng nhầm mẫu kiểu tụ
  const wrong = fakeTpl(false);
  assert.ok(T.report.fill(wrong.tpl, { state, res: r, schema }).miss.some(m => /mẫu BBTN là TU kiểu tụ nhưng biên bản là TU kiểu cảm ứng/.test(m)));
});

test('Nhập BBTN TU cảm ứng cũ: tiêu đề → kiểu cảm ứng, R một chiều sơ cấp, cực tính viết liền đề mục, đánh giá mục 6', () => {
  const C = ctx();
  const P = text => ({ type: 'p', text });
  const Tb = rows => ({ type: 'table', rows });
  const HDR = ['Cuộn dây\n(Windings)', 'Pha A\n(Phase A)', 'Pha B\n(Phase B)', 'Pha C\n(Phase C)'];
  const blocks = [
    Tb([['BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP KIỂU CẢM ỨNG(Inductive voltage transformer test report)'],
      ['Tên dự án/tên trạm (Project): Trạm thử X'],
      ['Hãng sản xuất (Manufacturer): Hãng Y', 'Số chế tạo (Serial No): SN-A1 /SN-B1 /SN-C1'],
      ['Điện áp định mức (Rated voltage): 24 kV', 'Tỉ số biến (Ratio): 22.000:√3 / 110:√3/ 110:√3 (V/V)'],
      ['Lý do thí nghiệm (Purpose of test): Sau lắp đặt', 'Ngày thí nghiệm (Date): 19/08/2026'],
      ['6. Thử nghiệm cách điện vòng dây bằng điện áp cảm ứng (Induced over - voltage withstand test)', '✓', 'Đạt']]),
    P('Đo điện trở cách điện (Insulation resistance), (MΩ):'), P('Đo ở nhiệt độ t = 26 oC'),
    Tb([HDR, ['Sơ cấp - Thứ cấp + vỏ(Prim.- Sec and Eath)', '45000', '48000', '38000'], ['Thứ cấp 1 - Thứ cấp 2 + vỏ', '2000', '2000', '2000'],
      ['Thứ cấp 2 - Thứ cấp 1 + vỏ', '2000', '2000', '2000']]),
    P('Điện trở một chiều cuộn dây (Winding resistance), (Ω):'), P('Đo ở nhiệt độ t = 30 oC'),
    Tb([HDR, ['Sơ cấp (Primary): A-X', '6675.095', '6627.586', '6437.547'], ['Thứ cấp 1 (1st Secondary): an', '0.0888', '0.087', '0.0877'],
      ['Thứ cấp 2 (2nd Secondary): dadn', '0.0776', '0.078', '0.0778']]),
    P('Kiểm tra ký hiệu đầu cực tính các pha (Verification of terminal markings): Ký hiệu cực tính cuộn sơ cấp: +A ; N-'),
    P('Thử nghiệm cách điện vòng dây bằng điện áp cảm ứng (Induced over- voltage withstand test):'), P('Không phóng điện.'),
    P('THIẾT BỊ THÍ NGHIỆM (Testing instruments):'),
  ];
  const out = C.TuImportReport.parse(blocks, 'tu.docx');
  const { cfg, v } = out.state;
  assert.equal(cfg.variant, 'ind');
  assert.equal(cfg.template, 'TU_CU');
  assert.equal(cfg.windings, 2);
  assert.equal(cfg.termP, 'A-X');
  assert.equal(v['tu.dcr.p.B'], '6627.586');
  assert.equal(v['tu.dcr.w2.C'], '0.0778');
  assert.equal(v['tu.ir.p.C'], '38000');
  assert.equal(v['pol.text'], 'Ký hiệu cực tính cuộn sơ cấp: +A ; N-');
  assert.equal(v['ind.text'], 'Không phóng điện.');
  assert.equal(v['ind.eval'], 'Đạt');
  assert.equal(v['meta.serialC'], 'SN-C1');
  assert.equal(v['meta.voltage'], '24');
  // BBTN kiểu tụ: không có biến thể cảm ứng, không đọc đánh giá mục 6
  const cvt = C.TuImportReport.parse([Tb([['BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP KIỂU TỤ'], ['6. Hệ số tổn hao tgδ (…)', '✓', 'Đạt']])], 'c.docx');
  assert.equal(cvt.state.cfg.variant, 'cvt');
  assert.equal(cvt.state.v['ind.eval'], undefined);
});

test('TU cảm ứng: phiếu QLTN riêng (LAB_BIEN_DIEN_AP_KIEU_CAM_UNG) — tên ô theo số cuộn, cực tính, thử cảm ứng', () => {
  const v = {
    'meta.ambT': '30', 'visual.text': 'Bình thường', 'visual.eval': 'Đạt',
    'ir.t': '26', 'tu.ir.p.A': '20000', 'tu.ir.w1.A': '5000', 'tu.ir.w2.A': '5000', 'tu.ir.w3.A': '4000',
    'dcr.t': '26', 'tu.dcr.p.A': '1234,5', 'tu.dcr.w1.A': '0,123', 'tu.dcr.w3.A': '0,456',
    'pol.text': 'Ký hiệu cực tính cuộn sơ cấp: +A ; N- , thứ cấp: + (a, da) ; (n, dn) -', 'pol.eval': 'Đạt',
    'tu.ratio.A.w1': '200,1', 'tu.ratio.A.w3': '346,5',
    'ind.u': '200', 'ind.f': '150', 'ind.time': '40', 'ind.i': '0,85', 'ind.eval': 'Đạt',
  };
  const { c, state, schema, res } = setup(v, { windings: 3, onePhase: '1' });
  const r = res();
  assert.equal(c.TuQltn.formFor(schema), c.TuIndQltn);
  assert.equal(c.TuIndQltn.supports(schema), true);
  const list = c.TuIndQltn.values(state, r, schema);
  const m = Object.fromEntries([...list].map(x => [x.name.replace('LAB_BIEN_DIEN_AP_KIEU_CAM_UNG_', ''), x.value]));
  assert.equal(m['DANH_GIA_KTBN_02_02_1'], true);
  assert.equal(m['DANH_GIA_KTBN_02_02'], 'Đạt');
  assert.equal(m['DANH_GIA_TNCDVDBDCU_07_02_1'], true);
  assert.equal(m['02'], 'Bình thường');
  assert.equal(m['03_2_nhietdo'], '26');
  assert.equal(m['03_2_Socap_Thucap_vo_PhaA'], '20000');
  assert.equal(m['03_2_Thucap2_Thucap1_Thucap3_vo_PhaA'], '5000');
  assert.equal(m['03_2_Thucap3_Thucap1_Thucap2_vo_PhaA'], '4000');
  assert.equal(m['04_2_Cuonday_Socap'], 'A-N');
  assert.equal(m['04_2_Cuonday_Socap_PhaA'], '1234.5');
  assert.equal(m['04_2_Cuonday_Thucap3_PhaA'], '0.456');
  assert.ok(m['04_2_Cuonday_Thucap1']);
  assert.ok(!('04_2_Cuonday_Thucap2' in m));                 // cuộn không có số đo: bỏ
  assert.equal(m['05_Cuonsocap'], '+A ; N-');
  assert.equal(m['05_Cuonthucap'], '+ (a, da) ; (n, dn) -');
  assert.equal(m['06_2_Pha_A_Usocap_Uthucap1'], '200.1');
  assert.equal(m['06_2_Pha_A_Usocap_Uthucap3'], '346.5');
  assert.ok('06_2_Pha_A_Saiso' in m);                           // sai số app tính từ tỷ số định mức
  assert.equal(m['07_Pha_A_Dienapduavao'], '200');
  assert.equal(m['07_Pha_A_Diendoduoc'], '0.85');
  assert.equal(m['07_Pha_A_Ketqua'], 'Đạt');
  assert.ok(!('07_Pha_B_Dienapduavao' in m));                 // TU 1 pha: chỉ pha có số liệu
  assert.ok(!Object.keys(m).some(k => /undefined|null/.test(k)));
  assert.equal(c.TuIndQltn.groups(list, schema).map(x => x.id).join(), 'head,visual,ir,dcr,pol,ratio,ind');
  // TU 2 cuộn: bảng _1 và bảng tỷ số 06_
  const two = setup({ 'tu.ir.w2.B': '3000', 'tu.ratio.B.w2': '346', 'tu.dcr.w2.B': '0,2' }, { windings: 2 });
  const m2 = Object.fromEntries([...two.c.TuIndQltn.values(two.state, two.res(), two.schema)].map(x => [x.name.replace('LAB_BIEN_DIEN_AP_KIEU_CAM_UNG_', ''), x.value]));
  assert.equal(m2['03_1_Thucap2_Thucap1_vo_PhaB'], '3000');
  assert.equal(m2['06_Pha_B_Usocap_Uthucap2'], '346');
  assert.equal(m2['04_1_Cuonday_Thucap2_PhaB'], '0.2');
  // bộ 3 pha chỉ thử pha B (thay TU sau lắp đặt): chỉ cột B, mục 6 chỉ pha B
  const pb = setup({ 'tu.ir.p.B': '9000', 'tu.ratio.B.w1': '200', 'ind.u': '190', 'ind.eval': 'Đạt' }, { windings: 2 });
  const mb = Object.fromEntries([...pb.c.TuIndQltn.values(pb.state, pb.res(), pb.schema)].map(x => [x.name.replace('LAB_BIEN_DIEN_AP_KIEU_CAM_UNG_', ''), x.value]));
  assert.equal(mb['07_Pha_B_Dienapduavao'], '190');
  assert.equal(mb['07_an_txt'], pb.c.TuSchema.termOf(pb.state.cfg, 1));   // mặc định: ký hiệu cuộn thứ cấp 1
  pb.state.v['ind.term'] = 'a2-n2';                                        // sửa tay
  const me = [...pb.c.TuIndQltn.values(pb.state, pb.res(), pb.schema)].find(x => /07_an_txt$/.test(x.name));
  assert.equal(me.value, 'a2-n2');
  assert.ok(!('07_Pha_A_Dienapduavao' in mb) && !('03_1_Socap_Thucap_vo_PhaA' in mb));
  // TU 4 cuộn: phiếu không có bảng → danh sách nhập tay
  const four = setup({ 'tu.ir.w4.A': '3000' }, { windings: 4 });
  const l4 = four.c.TuIndQltn.values(four.state, four.res(), four.schema);
  assert.ok(l4.skipped.some(s => /Thứ cấp 4 pha A: 3000/.test(s)), l4.skipped.join(' | '));
  const pay = c.TuIndQltn.payload(state, r, schema);
  assert.equal(pay.form, 'LAB_BIEN_DIEN_AP_KIEU_CAM_UNG');
});
