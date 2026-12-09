// C107 GĐ 2: gói Biến điện áp kiểu tụ (TU, CVT) — biểu mẫu, đánh giá theo QĐ 1901 Điều 11, dòng CSDL, xuất BBTN.
// Số liệu giả (số chế tạo, trạm, giá trị đo), không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TU } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TU));
function setup(v = {}, cfg = {}) {
  const c = ctx();
  const T = c.EquipmentTypes.get('TU');
  const state = { type: 'TU', cfg: T.normalizeCfg(Object.assign({}, cfg)), sum: { tick: {}, ev: {} }, v: Object.assign({
    'meta.serial': 'SN-A1', 'meta.serialB': 'SN-B1', 'meta.serialC': 'SN-C1', 'meta.voltage': '220/√3', 'meta.reason': 'Sau lắp đặt', 'meta.date': '15/10/2026',
    'meta.ratio': '220000:√3/110:√3/110:√3/110:3', 'meta.class': '0,2-0,5-3P', 'meta.cap': '4400 (+10%;-5%)',
  }, v) };
  const schema = T.buildSchema(state.cfg);
  const res = opts => T.evaluate(state, null, schema, opts);
  return { c, T, state, schema, res };
}
const find = (r, pred) => Array.from(r.findings.filter(pred));

test('Đăng ký TU: bộ 3 máy hoặc 1 máy, ma trận hạng mục Bảng 14 mục II, ngưỡng TU_*', () => {
  const { c, T, schema } = setup();
  assert.equal(T.groupKind, 'SET_3P');
  assert.equal([...T.units].join(), 'set3,single');
  const E = c.EquipmentTypes;
  assert.equal(E.ready('TU'), true); // ô TU mở trên trang chính
  assert.equal([...E.itemsFor('TU', 'SAT')].join(), 'visual,ir,dcr,pol,ratio,tgd');
  assert.equal([...E.itemsFor('TU', 'Y1')].join(), 'visual,ir,tgd');
  assert.equal([...E.itemsFor('TU', 'P1')].join(), '');
  assert.equal([...E.itemsFor('TU', 'P3')].join(), 'visual,ir,dcr,ratio,tgd');
  assert.equal([...E.itemsFor('TU', 'P6')].join(), 'visual,ir,dcr,ratio');
  assert.deepEqual(Object.keys(T.cycleMatrix).sort(), Array.from(schema.sections, s => s.id).sort());
  assert.equal(T.criteriaKeys.length, 14);
  assert.ok(T.criteriaKeys.every(k => /^TU_/.test(k)));
});

test('Biểu mẫu: 1–4 cuộn, nhãn đầu cuộn như template, TU 1 pha, sơ đồ tgδ 1 / 2', () => {
  const { c, T, schema } = setup();
  const g = (s, id) => c.Common.findGrid(s, id);
  assert.equal(schema.windings, 3);
  assert.equal(Array.from(g(schema, 'tu.ir').rows, r => r.k).join(), 'p,w1,w2,w3');
  assert.equal(g(schema, 'tu.ir').rows[1].label, 'Thứ cấp 1 – Thứ cấp 2 + Thứ cấp 3 + vỏ');
  assert.equal(Array.from(g(schema, 'tu.dcr').rows, r => r.label).join('|'), 'Thứ cấp 1: 1a1n|Thứ cấp 2: 2a2n|Thứ cấp 3: dadn');
  assert.equal(Array.from(g(schema, 'tu.ratio').cols, x => x.k).join(), 'w1,w1e,w2,w2e,w3,w3e');
  assert.ok(g(schema, 'tgd.s1') && !g(schema, 'tgd.s2'));
  const s2 = T.buildSchema(T.normalizeCfg({ windings: 2, onePhase: true, tgdDiag: '2' }));
  assert.equal(Array.from(g(s2, 'tu.dcr').rows, r => r.label).join('|'), 'Thứ cấp 1: an|Thứ cấp 2: dadn');
  assert.equal(s2.phases.join(), 'A');
  assert.equal(Array.from(g(s2, 'tgd.s2').rows, r => r.k).join(), 'Ac1,Ac2,Act');
  assert.equal(T.buildSchema(T.normalizeCfg({ windings: 9 })).windings, 4);
  assert.equal(T.normalizeCfg({ diel: 'N.9' }).diel, 'N.1');
});

test('Tỷ số định mức từ nameplate: ":√3", "/√3", ":3", sơ cấp kV', () => {
  const { c } = setup();
  const n = s => Array.from(c.TuSchema.nominals(s), x => +x.toFixed(2)).join();
  assert.equal(n('220000:√3/110:√3/110:√3/110:3'), '2000,2000,3464.1');
  assert.equal(n('500000/√3 / 100/√3 / 100'), '5000,2886.75');
  assert.equal(n('220/√3 / 0,11/√3'), '2000');
  assert.equal(n(''), '');
  assert.equal(n('abc'), '');
});

test('R cách điện: sơ cấp TU kiểu tụ >50 MΩ; thứ cấp theo hãng / NSX / 200 MΩ; Kiểm tra lại', () => {
  let { res } = setup({ 'ir.t': '30', 'tu.ir.p.A': '100000', 'tu.ir.p.B': '40', 'tu.ir.w1.A': '150', 'tu.ir.w1.B': '> 2000' });
  let r = res();
  assert.equal(find(r, f => f.item === 'R cách điện sơ cấp').map(f => f.status).join(), 'pass,fail');
  const sec = find(r, f => f.item === 'R cách điện cuộn thứ cấp');
  assert.equal(sec.map(f => f.status).join(), 'fail,pass');
  assert.match(sec[0].note, /vệ sinh và sấy hộp đấu dây/);
  // hãng ABB kiểu WN… → ≥5 MΩ theo bảng Tiêu chuẩn theo hãng
  ({ res } = setup({ 'meta.manuf': 'ABB', 'meta.type': 'WN 245', 'tu.ir.w1.A': '150' }));
  r = find(res(), f => f.item === 'R cách điện cuộn thứ cấp')[0];
  assert.equal(r.status, 'pass');
  assert.match(r.limit, /≥ 5 MΩ \(tiêu chuẩn theo hãng/);
  // đã vệ sinh, sấy, chờ đo lại
  ({ res } = setup({ 'tu.ir.w1.A': '150', 'ir.recheck': 'Kiểm tra lại (đã vệ sinh, sấy, chờ đo lại)' }));
  r = res();
  assert.equal(r.sec.ir.text, 'Kiểm tra lại');
});

test('Tỷ số: sai số tự tính so với định mức; vượt cấp chính xác → cần xem xét', () => {
  const { res } = setup({ 'tu.ratio.A.w1': '1998.8', 'tu.ratio.B.w1': '1990', 'tu.ratio.A.w3': '3470', 'tu.ratio.A.w2': '2005', 'tu.ratio.A.w2e': '0.1' });
  const r = res();
  assert.equal(r.calc['tu.ratio.A.w1e'], '0,060'); // IEC 61869: (Kđm / Kđo − 1) × 100 = 2000 / 1998,8 − 1
  const f = find(r, x => x.sec === 'ratio');
  const at = loc => f.find(x => x.loc.startsWith(loc));
  assert.equal(at('Pha A – cuộn 1').status, 'pass');
  assert.equal(at('Pha B – cuộn 1').status, 'warn'); // −0,5 % > cấp 0,2
  assert.match(at('Pha B – cuộn 1').note, /kiểm tra đo lường/);
  assert.equal(at('Pha A – cuộn 2').status, 'pass'); // sai số nhập tay 0,1 % (cấp 0,5)
  assert.match(at('Pha A – cuộn 3').limit, /3,0 % \(cấp 3P\)/);
  // tỷ số định mức nhập ở mục 5 thay cho nameplate
  const { res: res2 } = setup({ 'meta.ratio': '', 'tu.ratio.n.w1': '500000/100', 'tu.ratio.A.w1': '4990' });
  assert.equal(res2().calc['tu.ratio.A.w1e'], '0,200');
  const { res: res3 } = setup({ 'meta.ratio': '', 'tu.ratio.A.w1': '4990' });
  assert.equal(find(res3(), x => x.sec === 'ratio')[0].status, 'missing');
});

test('tgδ: sơ đồ 1 cả TU ≤1 %; sơ đồ 2 theo điện môi N.1…N.4, mới / vận hành; ≥0,7 % đo hằng năm', () => {
  let { res } = setup({ 'tgd.s1.A.tgd': '0.339', 'tgd.s1.B.tgd': '0.75', 'tgd.s1.C.tgd': '1.1' });
  let t = find(res(), f => f.item === 'tgδ toàn bộ TU');
  assert.equal(t.map(f => f.status).join(), 'pass,warn,fail');
  ({ res } = setup({ 'tgd.s2.Ac1.tgd': '0.45', 'tgd.s2.Ac2.tgd': '0.55', 'tgd.s2.Act.tgd': '0.236' }, { tgdDiag: '2' }));
  t = find(res(), f => f.item === 'tgδ khối tụ');
  assert.equal(t.map(f => f.status).join(), 'pass,fail,pass');
  assert.match(t[0].limit, /≤ 0,50 % \(điện môi N\.1, TU mới\)/);
  ({ res } = setup({ 'meta.reason': 'Định kỳ 3 năm', 'tgd.s2.Ac1.tgd': '0.25' }, { tgdDiag: '2', diel: 'N.3' }));
  t = find(res(), f => f.item === 'tgδ khối tụ')[0];
  assert.equal(t.status, 'pass');
  assert.match(t.limit, /≤ 0,30 % \(điện môi N\.3, TU đã vận hành\)/);
  ({ res } = setup({ 'tgd.s2.Ac1.tgd': '0.15' }, { tgdDiag: '2', diel: 'N.4' }));
  assert.equal(find(res(), f => f.item === 'tgδ khối tụ')[0].status, 'fail');
});

test('Điện dung: −5 … +10 % định mức (cột NSX hoặc nameplate cho cả TU / Ctổng)', () => {
  let { res } = setup({ 'tgd.s1.A.c': '4492.84', 'tgd.s1.B.c': '4900', 'tgd.s1.C.c': '4100' });
  let f = find(res(), x => x.item === 'Điện dung');
  assert.equal(f.map(x => x.status).join(), 'pass,fail,fail');
  assert.match(f[0].ref, /4.?400,0 pF \(nameplate\)/);
  ({ res } = setup({ 'tgd.s2.Ac1.c': '3271.45', 'tgd.s2.Ac1.cn': '3108', 'tgd.s2.Ac2.c': '29124' }, { tgdDiag: '2' }));
  f = find(res(), x => x.item === 'Điện dung');
  assert.equal(f.map(x => x.status).join(), 'pass,missing');
  assert.equal(f[0].dev, '+5,26 %');
});

test('R một chiều: quy về 75 °C, lưu làm giá trị khởi đầu; xu hướng ≤5 % so với giá trị khởi đầu', () => {
  const { res, c } = setup({ 'dcr.t': '26', 'tu.dcr.w1.A': '64.38', 'tu.dcr.w1.B': '64.61', 'tu.dcr.w1.C': '64.73' });
  let r = res();
  const d = find(r, f => f.item === 'R một chiều cuộn thứ cấp');
  assert.equal(d.length, 3);
  assert.equal(d[0].status, 'info');
  assert.match(d[0].conv, /@75 °C/);
  assert.match(d[0].note, /giá trị khởi đầu/);
  assert.equal(find(r, f => f.item === 'Chênh lệch R một chiều giữa các pha').length, 1);
  // lịch sử CSDL: giá trị khởi đầu thấp hơn 10 % → không đạt
  const r75 = c.QD.convDCR(64.38, 26, 75);
  const hist = [{ item: 'TU_DCR', param: 'R', config: 'W1', phase: 'A', tap: '', serial_no: 'SN-A1', value: 0, value_norm: r75 / 1.1, value_cmp: r75 / 1.1,
    test_date: '2025-01-10', session_id: 's0', kind: 'SAT', cmp_basis: 'norm' }];
  r = res({ history: hist, sessionId: 'cur' });
  const tr = find(r, f => f.trend);
  assert.equal(tr.length, 1);
  assert.equal(tr[0].status, 'fail');
  assert.equal(r.sec.dcr.status, 'fail');
});

test('Dòng CSDL: mỗi pha một thiết bị TU; khóa xu hướng ổn định; phiên mang mã TU', () => {
  const { T, state, schema, res } = setup({ 'ir.t': '30', 'tu.ir.p.A': '100000', 'tu.ir.w2.C': '2000', 'dcr.t': '26', 'tu.dcr.w1.B': '64.6',
    'tu.ratio.A.w1': '1998.8', 'tgd.s1.A.tgd': '0.3', 'tgd.s1.A.c': '4490', 'pol.text': '+A; N-', 'pol.eval': 'Đạt' });
  const pack = T.toRows.fieldRows(state, res(), schema);
  assert.equal(pack.refs.map(x => `${x.serial_no}:${x.phase}`).join(), 'SN-A1:A,SN-B1:B,SN-C1:C');
  assert.ok(pack.refs.every(x => x.class_code === 'TU'));
  const row = (item, param) => pack.rows.find(x => x.item === item && x.param === param);
  assert.equal(row('TU_IR', 'R').config, 'P-S+E');
  assert.equal(row('TU_DCR', 'R').config, 'W1');
  assert.equal(row('TU_DCR', 'R').tap, '');
  assert.equal(row('TU_DCR', 'R').unit, 'mΩ');
  assert.ok(row('TU_DCR', 'R').value_norm > 64.6);
  assert.equal(row('TU_RATIO', 'ERR').value, 0.06);
  assert.equal(row('TU_TGD', 'C').config, 'TU');
  assert.equal(row('TU_POL', 'EVAL').value_text, 'Đạt');
  assert.equal(pack.session.template_code, 'TU');
  assert.throws(() => T.toRows.fieldRows(Object.assign({}, state, { v: {} }), res(), schema), /số chế tạo pha A/);
});

// ---- Xuất BBTN: template giả lập
function fakeTpl() {
  const heads = ['Kiểm tra bên ngoài (Visual inspection):', 'Đo điện trở cách điện (Insulation resistance), (MΩ).',
    'Điện trở một chiều cuộn dây nhị thứ (Secondary winding resistance), (mΩ):', 'Kiểm tra ký hiệu đầu cực tính các pha (Verification of terminal markings):',
    'Tỷ số biến (Ratio), (V/V):', 'Hệ số tổn hao tgδ và giá trị điện dung của tụ (Capacitance and dielectric dissipation factor for capacitor):',
    'THIẾT BỊ THÍ NGHIỆM (Testing instruments):'];
  const paras = heads.map(text => ({ text }));
  const log = { fields: [], cells: {}, inserted: [] };
  const tpl = {
    tables: [{ textContent: 'BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP KIỂU TỤ' }],
    bodyPara: re => paras.find(p => re.test(p.text)) || null,
    setSlot: () => false,
    writeField(spec, value) { log.fields.push({ r: spec.r, c: spec.c, value }); return true; },
    cell: (t, r, c) => ({ r, c }),
    setCellText(tc, text) { log.cells[`${tc.r},${tc.c}`] = text; return true; },
    insertBlocksAfter(el, blocks) { log.inserted.push({ head: el.text, blocks }); },
    insertBlocksBefore() {}, appendBlocks() {},
  };
  return { tpl, log };
}
const blocksOf = (log, re) => (log.inserted.find(x => re.test(x.head)) || { blocks: [] }).blocks;

test('Xuất BBTN: trang 1, bảng hạng mục, bảng theo số cuộn và sơ đồ; TU 1 pha để trống cột B, C', () => {
  const { T, state, schema } = setup({ 'meta.project': 'Trạm thử X', 'meta.burden': '200-200-200', 'ir.t': '34', 'tu.ir.p.A': '100000', 'tu.ir.w1.A': '2000',
    'dcr.t': '34', 'tu.dcr.w3.A': '67.5', 'tu.ratio.A.w1': '1998.8', 'pol.text': '+A ; N-', 'tgd.t': '30', 'tgd.s1.A.tgd': '0.339', 'tgd.s1.A.c': '4492.84' },
  { onePhase: true });
  const r = T.evaluate(state, null, schema);
  const { tpl, log } = fakeTpl();
  assert.equal(T.report.check(tpl).length, 0);
  const out = T.report.fill(tpl, { state, res: r, schema });
  const field = (rr, cc) => (log.fields.find(f => f.r === rr && f.c === cc) || {}).value;
  assert.equal(field(2, 0), 'Trạm thử X');
  assert.equal(field(4, 2), 'SN-A1, SN-B1, SN-C1');
  assert.equal(field(6, 2), '200-200-200 VA');
  assert.equal(field(7, 2), '4400 (+10%;-5%) (pF)');
  assert.equal(field(8, 0), '220000:√3/110:√3/110:√3/110:3 (V/V)');
  assert.equal(field(8, 2), '15/10/2026');
  assert.equal(log.cells['13,3'], '✓');
  assert.equal(log.cells['13,4'], 'Đạt');
  const ir = blocksOf(log, /^Đo điện trở cách điện/);
  assert.equal(ir[0].text, 'Biến điện áp có 3 cuộn nhị thứ.');
  assert.equal(ir[1].text, 'Đo ở nhiệt độ: t = 34 oC.');
  assert.equal(ir[2].rows[0].join('|'), 'Sơ cấp – Thứ cấp + vỏ|100000||');
  const dcr = blocksOf(log, /^Điện trở một chiều/)[2];
  assert.equal(dcr.rows[2].join('|'), 'Thứ cấp 3 (3rd Secondary): dadn|67,5||');
  const ratio = blocksOf(log, /^Tỷ số biến/)[1];
  assert.equal(ratio.head.length, 7);
  assert.equal(ratio.rows[0].slice(0, 3).join('|'), 'A|1998,8|0,060');
  assert.equal(ratio.rows[1].join(''), 'B');
  assert.equal(blocksOf(log, /^Kiểm tra ký hiệu/)[0].text, '+A ; N-');
  const tg = blocksOf(log, /^Hệ số tổn hao/);
  assert.equal(tg[1].text, 'Sơ đồ 1');
  assert.equal(tg[2].rows[0].join('|'), 'A|0,339||4492,84|GND');
  assert.equal(tg[2].head2[2], 'Nhà chế tạo\n(Manufacturer value)');
  assert.ok(Array.isArray(out.miss));
});

test('Xuất BBTN sơ đồ 2: mỗi pha 3 hàng C1, C2, Ctổng; hạng mục không thực hiện', () => {
  const { T, state, schema } = setup({ 'tgd.s2.Ac1.tgd': '0.143', 'tgd.s2.Ac1.cn': '3108', 'tgd.s2.Ac1.c': '3271.45', 'tgd.s2.Bct.tgd': '0.221' },
    { tgdDiag: '2', windings: 2, skip: { pol: true } });
  const r = T.evaluate(state, null, schema);
  const { tpl, log } = fakeTpl();
  T.report.fill(tpl, { state, res: r, schema });
  const tg = blocksOf(log, /^Hệ số tổn hao/);
  const t = tg[tg.length - 1];
  assert.equal(t.rows.length, 9);
  assert.equal(t.rows[0].join('|'), 'A|0,143|C1|3108|3271,45|GST');
  assert.equal(t.rows[1].join('|'), '|||||');
  assert.equal(t.rows[5].join('|'), '|0,221|Ctổng|||GST');
  assert.equal(blocksOf(log, /^Kiểm tra ký hiệu/)[0].text, 'Không thực hiện.');
  assert.equal(log.cells['15,3'], '');
});

test('Xuất BBTN sơ đồ 4: mỗi pha 5 hàng C11, C12, C13, C2, Ctổng; đối tượng đo theo tên trên máy', () => {
  const { T, state, schema } = setup({ 'tgd.s4.Ac11.tgd': '0.483', 'tgd.s4.Ac11.c': '18770.15', 'tgd.s4.Ac11.d': 'GAR-R', 'tgd.s4.Ac11.o': 'C11+C2',
    'tgd.s4.Ac12.tgd': '0.134', 'tgd.s4.Ac12.o': 'C12' }, { tgdDiag: '4', windings: 2 });
  const r = T.evaluate(state, null, schema);
  const { tpl, log } = fakeTpl();
  T.report.fill(tpl, { state, res: r, schema });
  const tg = blocksOf(log, /^Hệ số tổn hao/);
  assert.ok(tg.some(b => b.text === 'Sơ đồ 4.'));
  const t = tg[tg.length - 1];
  assert.equal(t.rows.length, 15);
  assert.equal(t.rows[0].join('|'), 'A|0,483|C11+C2||18770,15|GAR-R');
  assert.equal(t.rows[1].join('|'), '|0,134|C12|||GST');
  assert.equal(t.rows[3].join('|'), '|||||');
});

test('Khởi tạo: cấu hình cuộn, 1 pha, sơ đồ tgδ, điện môi lấy theo BBTN TU gần nhất; ô đã nhập giữ nguyên', () => {
  const { c, T } = setup();
  const cfg = T.normalizeCfg({ cls: { w1: '0,2' } });
  const hist = T.normalizeCfg({ windings: 2, onePhase: true, tgdDiag: '2', diel: 'N.2', term: { w1: 'a-n' }, cls: { w1: '0,5', w2: '3P' }, irSecMin: '5' });
  const n = c.EquipmentSpecs.cfgFromHist(cfg, hist);
  assert.ok(n > 0);
  assert.equal([cfg.windings, cfg.onePhase, cfg.tgdDiag, cfg.diel, cfg.term.w1, cfg.cls.w1, cfg.cls.w2, cfg.irSecMin].join('|'), '2|1|2|N.2|a-n|0,2|3P|5');
});

test('Tỷ số đo ở điện áp thấp: U thứ cấp 2 lần → trung bình, tỷ số đo, quy đổi về U sơ cấp định mức; điền tỷ số khi ô để trống', () => {
  // định mức 220000/√3 : 110/√3 → Kđm 2000; U sơ cấp pha 127 017 V
  const { state, schema, res, c } = setup({ 'tu.rlv.ut': '10', 'tu.rlv.Aw1.u1': '5.004', 'tu.rlv.Aw1.u2': '4.996',
    'tu.rlv.Bw1.ut': '9.5', 'tu.rlv.Bw1.u1': '4.76', 'tu.rlv.Cw1.u1': '5', 'tu.ratio.C.w1': '1999' });
  assert.ok(c.Common.findGrid(schema, 'tu.rlv'));
  const r = res();
  assert.equal(r.calc['tu.rlv.Aw1.avg'], '5,000');
  assert.equal(r.calc['tu.rlv.Aw1.m'], '2000,00');
  assert.equal(r.calc['tu.rlv.Aw1.q'], '63,509'); // 5 V × 127 017 V / 10 000 V = 110/√3
  assert.equal(r.calc['tu.ratio.A.w1'], '2000,00');
  assert.equal(r.calc['tu.ratio.A.w1e'], '0,000');
  assert.equal(r.calc['tu.rlv.Bw1.ut'], '10,000');           // gợi ý U chung trên ô của hàng
  assert.equal(r.calc['tu.rlv.Bw1.m'], '1995,80');            // U của hàng 9,5 kV thay cho U chung; chỉ một lần đo
  assert.equal(r.calc['tu.ratio.B.w1e'], '0,211');
  assert.equal(r.calc['tu.ratio.C.w1'], undefined);           // nhập tay → giữ số nhập
  const f = find(r, x => x.sec === 'ratio' && x.loc.startsWith('Pha B'))[0];
  assert.match(f.meas, /đo ở 9,50 kV, quy đổi/);
  assert.equal(f.status, 'warn');                              // 0,21 % > cấp 0,2
  // BBTN, dòng CSDL và phiếu QLTN dùng tỷ số tính được
  const T = c.EquipmentTypes.get('TU');
  const pack = T.toRows.fieldRows(state, r, schema);
  const rr = pack.rows.find(x => x.item === 'TU_RATIO' && x.param === 'RATIO' && x.phase === 'A');
  assert.ok(rr && Math.abs(c.Common.toNum(rr.value) - 2000) < 1e-6);
  const q = Object.fromEntries([...c.TuQltn.values(state, r, schema)].map(x => [x.name, x.value]));
  assert.equal(q.LAB_BIEN_DIEN_AP_KIEU_TU_06_2_Biendienap_3cuon_Usc_Uc1_PhaB, '1995.8');
  assert.ok(T);
});

test('Tỷ số định mức từ Uđm HV (kV) và Uđm LVk (V): HV pha = ÷√3; LV pha ÷√3 (mặc định) hoặc ÷3; ô trống theo nameplate', () => {
  const { schema, res, c } = setup({ 'meta.ratio': '', 'tu.rated.hv.u': '220', 'tu.rated.w1.u': '110', 'tu.rated.w3.u': '110', 'tu.rated.w3.div': '÷ 3',
    'tu.ratio.A.w1': '1998.8', 'tu.ratio.A.w3': '3462' });
  const g = c.Common.findGrid(schema, 'tu.rated');
  assert.equal(Array.from(g.rows, r => r.k).join(), 'hv,w1,w2,w3');
  assert.equal(Array.from(g.cols, x => x.k).join(), 'u,div,p,kn');
  assert.ok(g.skip('hv', 'div') && !g.skip('w1', 'div'));
  assert.ok(!schema.sections.find(s => s.id === 'ratio').fields.some(f => /^tu\.ratio\.n\./.test(f.k)));
  const r = res();
  assert.equal(r.calc['tu.rated.hv.p'], '127017,059');
  assert.equal(r.calc['tu.rated.w1.p'], '63,509');
  assert.equal(r.calc['tu.rated.w3.p'], '36,667');
  assert.equal(r.calc['tu.rated.w1.kn'], '2000,00');
  assert.equal(r.calc['tu.rated.w3.kn'], '3464,10');
  assert.equal(r.calc['tu.rated.w2.kn'], undefined);          // chưa nhập Uđm LV2, không có nameplate
  assert.equal(r.calc['tu.ratio.A.w1e'], '0,060');
  assert.equal(r.calc['tu.ratio.A.w3e'], '0,061');
  // ô trống → theo nameplate; Uđm HV nhập thay phần sơ cấp của nameplate
  const { res: res2 } = setup({ 'tu.rated.hv.u': '230' });
  const r2 = res2();
  assert.equal(r2.calc['tu.rated.w1.p'], '63,509');
  assert.equal(r2.calc['tu.rated.w1.kn'], '2090,91');
  assert.equal(r2.calc['tu.rated.w3.kn'], '3621,56');        // nameplate 110:3
  assert.equal(c.TuSchema.lvDivisor(''), Math.sqrt(3));
});
