// Gói Kháng điện khô (KK, QĐ 1901 Điều 16 Bảng 27): kháng trung tính nhiều tầng (T1, T1+T2, …) và kháng hạn dòng (pha A, B, C)
// — biểu mẫu theo kết cấu, nhãn sửa được, đánh giá, dòng CSDL, xuất BBTN theo mẫu đơn vị, đọc BBTN cũ, mẫu phiếu hiện trường.
// Số liệu giả (số chế tạo, giá trị đo), không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, KK } = require('./harness');

const ctx = () => load(CORE.concat(KK));
function setup(v = {}, cfg = {}) {
  const c = ctx();
  const T = c.EquipmentTypes.get('KK');
  const state = { type: 'KK', cfg: T.normalizeCfg(Object.assign({}, cfg)), sum: { tick: {}, ev: {} }, att: {}, v: Object.assign({
    'meta.serial': 'KK-X1', 'meta.date': '2026-10-15', 'meta.reason': 'Định kỳ 3 năm', 'visual.text': 'Bình thường', 'visual.eval': 'Đạt',
  }, v) };
  const schema = T.buildSchema(state.cfg);
  const res = () => T.evaluate(state, null, schema, {});
  return { c, T, state, schema, res };
}
const find = (r, re, loc) => r.findings.find(f => re.test(f.item) && (loc === undefined || f.loc === loc || (f.loc || '').startsWith(loc)));
const grid = (schema, id) => schema.sections.flatMap(s => s.grids || []).find(g => g.id === id);

function fakeTpl() {
  const heads = ['Kiểm tra bên ngoài (Visual inspection):', 'Đo điện trở cách điện (Measurement of insulation resistance):',
    'Điện trở một chiều cuộn dây (Winding resistance measurement):', 'Đo trở kháng (Measurement of impedance):', 'THIẾT BỊ THÍ NGHIỆM (Testing instruments):'];
  const paras = heads.map(text => ({ text }));
  const log = { fields: [], cells: {}, inserted: [] };
  const tpl = {
    tables: [{ textContent: 'BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ (Air core reactor test report)' }],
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
const field = (log, r, c) => (log.fields.find(f => f.r === r && f.c === c) || {}).value;

test('KK: đăng ký, ma trận Bảng 27, biểu mẫu theo kết cấu', () => {
  const { c, T, schema } = setup();
  const E = c.EquipmentTypes;
  assert.equal(E.ready('KK'), true);
  assert.equal(T.classCode, 'KK');
  assert.equal([...E.itemsFor('KK', 'SAT')].join(), 'visual,ir,dcr,imp');
  assert.equal([...E.itemsFor('KK', 'P1')].join(), '');
  assert.equal([...E.itemsFor('KK', 'P3')].join(), 'visual,ir,dcr,imp');
  // mặc định: kháng hạn dòng, cột pha, 3 số chế tạo
  assert.equal(schema.kind, 'ki');
  assert.equal(grid(schema, 'kk.dcr').cols.map(x => x.label).join('|'), 'Pha A|Pha B|Pha C');
  assert.ok(schema.head.some(f => f.k === 'meta.serialC'));
  // kháng trung tính: cột tầng tích lũy, một số chế tạo; cách điện một giá trị
  const kt = setup({}, { variant: 'kt', taps: 4 }).schema;
  assert.equal(grid(kt, 'kk.imp').cols.map(x => x.label).join('|'), 'T1|T1+T2|T1+T2+T3|T1+T2+T3+T4');
  assert.equal(grid(kt, 'kk.ir').cols.map(x => x.k).join(), 'u,r');
  assert.ok(!kt.head.some(f => f.k === 'meta.serialB'));
  assert.equal(T.normalizeCfg({ variant: 'kt', taps: 9 }).taps, 6);
});

test('KK: nhãn cột sửa ở một bảng áp cho mọi bảng (kể cả bảng tự tính); nhãn hàng sửa được; khóa số liệu không đổi', () => {
  const { schema } = setup({}, { variant: 'kt', hdr: { 'kk.col.t1': 'Tầng dưới' }, rowLbl: { 'kk.imp.z': 'Z đo (Ω)' } });
  ['kk.dcr', 'kk.imp', 'kk.dcr0', 'kk.imp0'].forEach(id => assert.equal(grid(schema, id).cols[0].label, 'Tầng dưới', id));
  assert.equal(grid(schema, 'kk.dcr').cols[0].defLabel, 'T1');
  assert.equal(grid(schema, 'kk.dcr').cols[0].k, 't1');
  const z = grid(schema, 'kk.imp').rows.find(r => r.k === 'z');
  assert.equal(z.label, 'Z đo (Ω)');
  assert.equal(z.defLabel, 'Trở kháng (Ω)');
});

test('KK: R một chiều quy về 20 °C (đồng / nhôm), so NSX; trở kháng −0/+10 % và ±5 %', () => {
  const { res } = setup({
    'meta.serialB': 'KK-X2', 'meta.serialC': 'KK-X3', 'meta.zr': '15', 'meta.lr': '48',
    'dcr.t': '30', 'kk.dcr.r.A': '40', 'kk.dcr.r.B': '40', 'kk.dcr.fx.A': '38,5', 'kk.dcr.fx.B': '36', 'dcr.tol': '2',
    'kk.imp.z.A': '15,3', 'kk.imp.z.B': '14,9', 'kk.imp.z.C': '16,6', 'kk.imp.l.A': '48,7',
    'kk.ir.main.A': '> 50000', 'ir.min': '1000',
  });
  const r = res();
  // 40 × (20 + 234,5) / (30 + 234,5) = 38,488
  assert.equal(r.calc['kk.dcr0.r0.A'], '38,49');
  assert.equal(find(r, /^Điện trở một chiều/, 'Pha A').status, 'pass');   // lệch −0,03 % ≤ 2 %
  assert.equal(find(r, /^Điện trở một chiều/, 'Pha B').status, 'fail');   // lệch +6,9 %
  assert.equal(find(r, /^Điện trở một chiều/, 'Pha A').loc, 'Pha A – KK-X1');
  // −0/+10 %: 15,3 (+2 %) đạt; 14,9 (−0,67 %) không đạt; 16,6 (+10,67 %) không đạt
  assert.equal(find(r, /^Trở kháng/, 'Pha A').status, 'pass');
  assert.equal(find(r, /^Trở kháng/, 'Pha B').status, 'fail');
  assert.equal(find(r, /^Trở kháng/, 'Pha C').status, 'fail');
  assert.equal(r.calc['kk.imp0.dl.A'], '1,46');
  assert.equal(find(r, /^R cách điện/).status, 'pass');
  assert.equal(r.sec.imp.text, 'Không đạt');

  const sym = setup({ 'meta.zr': '15', 'imp.tol': '±5 %', 'kk.imp.z.B': '14,9', 'dcr.mat': 'Nhôm (Al)', 'dcr.t': '30', 'kk.dcr.r.A': '40' }).res();
  assert.equal(find(sym, /^Trở kháng/, 'Pha B').status, 'pass');
  // nhôm: 40 × 245 / 255 = 38,431
  assert.equal(sym.calc['kk.dcr0.r0.A'], '38,43');
  // chưa có nhiệt độ đo → thiếu dữ liệu
  const noT = setup({ 'kk.dcr.r.A': '40' }).res();
  assert.equal(find(noT, /^Điện trở một chiều/).status, 'missing');
});

test('KK: kháng trung tính — định mức chung áp cho cột cuối, tầng trung gian chỉ ghi nhận', () => {
  const r = setup({ 'meta.zr': '1200', 'kk.imp.z.t1': '823,7', 'kk.imp.z.t3': '1220,4', 'kk.imp.zn.t1': '800' }, { variant: 'kt' }).res();
  assert.equal(find(r, /^Trở kháng/, 'T1+T2+T3').status, 'pass');   // +1,7 %
  assert.equal(find(r, /^Trở kháng/, 'T1').dev, '+2,96 %');           // theo định mức riêng của tầng
  const r2 = setup({ 'kk.imp.z.t1': '823,7', 'kk.imp.z.t2': '1014,9' }, { variant: 'kt' }).res();
  assert.equal(find(r2, /^Trở kháng/, 'T1+T2').status, 'info');
});

test('KK: dòng CSDL — kháng hạn dòng tách thiết bị theo pha; kháng trung tính ghi tầng theo nhãn gốc', () => {
  const { T, state, schema, res } = setup({ 'meta.serialB': 'KK-X2', 'meta.serialC': 'KK-X3', 'dcr.t': '28', 'kk.dcr.r.B': '42,9', 'kk.imp.z.C': '15,17', 'kk.ir.main.A': '50000', 'kk.ir.main.u': '2500' });
  const out = T.toRows.fieldRows(state, res(), schema);
  assert.equal(out.refs.map(x => `${x.serial_no}:${x.phase}:${x.class_code}`).join(), 'KK-X1:A:KK,KK-X2:B:KK,KK-X3:C:KK');
  const dcr = out.rows.find(x => x.item === 'KK_DCR' && x.param === 'R');
  assert.equal(dcr.eq, 'KK|KK-X2');
  assert.equal(dcr.value, 42.9);
  assert.equal(dcr.temp_c, 28);
  assert.equal(dcr.norm_temp_c, 20);
  assert.ok(Math.abs(dcr.value_norm - 42.9 * 254.5 / 262.5) < 0.01);
  assert.equal(out.rows.find(x => x.item === 'KK_IR').note, '2500');
  assert.equal(out.session.template_code, 'KK');

  const kt = setup({ 'kk.dcr.r.t2': '39500', 'kk.imp.z.t2': '1014,9' }, { variant: 'kt', hdr: { 'kk.col.t2': 'Tầng 1 + 2' } });
  const o2 = kt.T.toRows.fieldRows(kt.state, kt.res(), kt.schema);
  assert.equal(o2.refs.length, 1);
  assert.equal(o2.refs[0].phase, '');
  assert.equal(o2.rows.filter(x => x.item !== 'VISUAL').map(x => `${x.item}/${x.param}/${x.config}`).join(), 'KK_DCR/R/T1+T2,KK_IMP/Z/T1+T2');
});

test('KK: xuất BBTN theo mẫu đơn vị — trang 1, bảng hạng mục, bảng số liệu dùng nhãn đã sửa', () => {
  const { T, state, schema, res } = setup({
    'meta.project': 'Trạm thử X', 'meta.current': '7,5', 'meta.voltage': '110', 'meta.lr': '48', 'meta.zr': '1200', 'meta.ambT': '28', 'meta.hum': '75',
    'ir.t': '28', 'kk.ir.main.u': '2500', 'kk.ir.main.r': '50000', 'dcr.t': '28',
    'kk.dcr.r.t1': '33350', 'kk.dcr.r.t2': '39500', 'kk.dcr.r.t3': '45790', 'kk.imp.z.t1': '823,7', 'kk.imp.z.t3': '1220,4',
  }, { variant: 'kt', hdr: { 'kk.col.t2': 'Tầng 1 + 2' }, rowLbl: { 'kk.imp.z': 'Trở kháng đo (Ω)' } });
  const r = res();
  const { tpl, log } = fakeTpl();
  assert.equal(T.report.check(tpl).length, 0);
  T.report.fill(tpl, { state, res: r, schema });
  assert.equal(field(log, 2, 0), 'Trạm thử X');
  assert.equal(field(log, 4, 2), 'KK-X1');
  assert.equal(field(log, 6, 0), '7,5 A');
  assert.equal(field(log, 6, 2), '110 kV');
  assert.equal(field(log, 7, 0), '48 mH');
  assert.equal(field(log, 7, 2), '1200 Ω');
  assert.equal(field(log, 8, 2), '15/10/2026');
  assert.equal(log.cells['11,3'], '✓');
  assert.equal(log.cells['14,4'], 'Đạt');
  const dcr = blocksOf(log, /^Điện trở một chiều/);
  assert.equal(dcr[0].text, 'Đo ở nhiệt độ: t = 28 oC.');
  assert.equal(dcr[1].head.join('|'), 'Đối tượng đo\n(Tested terminals)|T1|Tầng 1 + 2|T1+T2+T3');
  assert.equal(dcr[1].rows[0].join('|'), 'Điện trở 1 chiều (mΩ)\n(DC resistance)|33350|39500|45790');
  assert.match(dcr[1].rows[1][0], /^Quy đổi về 20 oC/);
  const imp = blocksOf(log, /^Đo trở kháng/)[0];
  assert.equal(imp.rows.length, 1);
  assert.equal(imp.rows[0].join('|'), 'Trở kháng đo (Ω)|823,7||1220,4');
  const ir = blocksOf(log, /^Đo điện trở cách điện/);
  assert.equal(ir[1].head.join('|'), 'Điện áp đo (V)\n(Test voltage)|Điện trở cách điện (MΩ)\n(Insulation resistance)');
  assert.equal(ir[1].rows[0].join('|'), '2500|50000');
});

test('KK: đọc BBTN cũ — kháng trung tính (bảng trong text box) và kháng hạn dòng 3 pha', () => {
  const c = ctx();
  const I = c.KkImportReport;
  const t0 = r => ({ type: 'table', rows: r });
  const head = (site, serial, extra = []) => t0([
    ['', 'CÔNG TY GIẢ'], ['BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ(Air core reactor test repor)'],
    ['Tên dự án/tên trạm (Project): Trạm thử X'], [`Vị trí lắp đặt (Site): ${site}`],
    ['Hãng sản xuất (Manufacturer): HÃNG GIẢ', `Số chế tạo (Serial No): ${serial}`],
    ['Năm sản xuất (Year of manufacture): 2020', 'Kiểu loại (Type): KIỂU GIẢ'],
    ['Dòng định mức (Rated current): 2000 (A)', 'Điện áp định mức (Rated voltage): 245 (kV)'],
    ['Điện cảm định mức (Rated inductance): 48 (mH)', 'Trở kháng định mức (Rated impedance): 15,08 (Ω)'],
    ['Lý do thí nghiệm (Purpose of test): 1 năm sau lắp đặt', 'Ngày thí nghiệm (Date): 03/04/2026'],
    ['Điều kiện môi trường (Ambient condition): t (Temp.) = 30 ºC ,Độ ẩm (Humidity) = 70 %'],
    ['1. Kiểm tra bên ngoài (Visual inspection)', '✓', 'Đạt'],
  ].concat(extra));
  const kt = I.parse([
    head('Kháng điện KT-X', 'SN-KT-1'),
    { type: 'p', text: 'Kiểm tra bên ngoài (Visual inspection):' }, { type: 'p', text: 'Bình thường' },
    { type: 'p', text: 'Đo điện trở cách điện (Measurement of insulation resistance), (MΩ): Đo ở nhiệt độ t= 28 o C.' },
    t0([['Điện áp đo (V)\n(Test voltage)', 'Điện trở cách điện (MΩ)'], ['', 'Pha A', 'Pha B', 'Pha C'], ['2500', '', '50000', '']]),
    { type: 'p', text: 'Điện trở một chiều cuộn dây (Winding resistance mesuament): Đo ở nhiệt độ t= 28 o C.' },
    t0([['Đối tượng đo\n(Tested terminals)', 'T1', 'T1+T2', 'Tầng 3'], ['Điện trở 1 chiều (mΩ)\n(DC resistance)', '33350', '39500', '45790']]),
    { type: 'p', text: 'Đo trở kháng (Measurement of impedance):' },
    t0([['Đối tượng đo\n(Tested terminals)', 'T1', 'T1+T2', 'Tầng 3'], ['Trở kháng (Ω)\n(Impedance)', '823.7', '1014.9', '1220.4'], ['Điện cảm (mH)\n(Inductance)', '', '', '']]),
    { type: 'p', text: 'THIẾT BỊ THÍ NGHIỆM (Testing instruments):' },
  ], 'KT-gia.docx');
  const v = kt.state.v;
  assert.equal(kt.state.cfg.variant, 'kt');
  assert.equal(kt.state.cfg.taps, 3);
  assert.equal(JSON.stringify(kt.state.cfg.hdr), JSON.stringify({ 'kk.col.t3': 'Tầng 3' }));
  assert.equal(v['meta.serial'], 'SN-KT-1');
  assert.equal(v['meta.current'], '2000');
  assert.equal(v['meta.zr'], '15,08');
  assert.equal(v['meta.reason'], '1 năm sau lắp đặt');
  assert.equal(v['meta.date'], '03/04/2026');
  assert.equal(v['meta.ambT'], '30');
  assert.equal(v['visual.text'], 'Bình thường');
  assert.equal(v['visual.eval'], 'Đạt');
  assert.equal(v['ir.t'], '28');
  assert.equal(v['kk.ir.main.u'], '2500');
  assert.equal(v['kk.ir.main.r'], '50000');
  assert.equal(v['dcr.t'], '28');
  assert.equal(v['kk.dcr.r.t3'], '45790');
  assert.equal(v['kk.imp.z.t2'], '1014.9');
  assert.equal(v['kk.imp.l.t1'], undefined);
  assert.equal(kt.warnings.length, 0, kt.warnings.join('; '));

  const ki = I.parse([
    head('Bộ kháng KI-X', 'SN100-4/...-5/...-6;'),
    { type: 'p', text: 'Đo điện trở cách điện (Measurement of insulation resistance), (MΩ): Đo ở nhiệt độ t= 30 o C.' },
    t0([['Điện áp đo (V)', 'Điện trở cách điện (MΩ)'], ['', 'Pha A', 'Pha B', 'Pha C'], ['2500', '50000', '40000', '30000']]),
    t0([['Đối tượng đo', 'Pha A', 'Pha B', 'Pha C'], ['Điện trở 1 chiều (mΩ)', '42.88', '42.89', '42.42']]),
    t0([['Đối tượng đo', 'Pha A', 'Pha B', 'Pha C'], ['Trở kháng (Ω)', '15.13', '15.22', '15.17'], ['Điện cảm (mH)', '48.21', '48.48', '48.32']]),
  ], 'KI-gia.pdf');
  const w = ki.state.v;
  assert.equal(ki.state.cfg.variant, 'ki');
  assert.equal([w['meta.serial'], w['meta.serialB'], w['meta.serialC']].join(), 'SN100-4,SN100-5,SN100-6');
  assert.equal(w['kk.ir.main.C'], '30000');
  assert.equal(w['kk.dcr.r.B'], '42.89');
  assert.equal(w['kk.imp.l.C'], '48.32');
  assert.ok(ki.warnings.some(x => /nhiệt độ đo R một chiều/.test(x)));
  // PDF: nhãn hàng tách thành đoạn riêng trước hàng số có ô nhãn trống; BBTN do app xuất: nhiệt độ ở dòng riêng sau đề mục
  const pdf = I.parse([
    head('Bộ kháng KI-X', 'SN1, SN2, SN3'),
    { type: 'p', text: 'Điện trở một chiều cuộn dây (Winding resistance measurement):' }, { type: 'p', text: 'Đo ở nhiệt độ: t = 31 oC.' },
    t0([['Đối tượng đo (Tested terminals)', 'Pha A', 'Pha B', 'Pha C']]),
    { type: 'p', text: 'Điện trở 1 chiều (mΩ)' },
    t0([['', '42.88', '42.89', '42.42'], ['(DC resistance)', '', '', '']]),
  ], 'KI-gia.pdf').state.v;
  assert.equal(pdf['dcr.t'], '31');
  assert.equal([pdf['kk.dcr.r.A'], pdf['kk.dcr.r.C']].join(), '42.88,42.42');
  assert.equal(pdf['meta.serialC'], 'SN3');
  // số liệu đọc được đánh giá được ngay
  const T = c.EquipmentTypes.get('KK');
  const r = T.evaluate(ki.state, null, T.buildSchema(ki.state.cfg), {});
  assert.equal(r.findings.filter(f => /^Trở kháng/.test(f.item)).map(f => f.status).join(), 'pass,pass,pass');
});

test('KK: mẫu phiếu hiện trường theo tên thiết bị; tổ kháng hạn dòng một pha gộp một hàng DM_THIETBI', () => {
  const c = load(CORE.concat(KK));
  const F = c.FieldSheet;
  assert.equal(F.templateForEquipment('KK', { name: 'KT-X01' }), 'KK_KT');
  assert.equal(F.templateForEquipment('KK', { name: 'Kháng trung tính X' }), 'KK_KT');
  assert.equal(F.templateForEquipment('KK', { name: 'KI-X13', rated: {} }), 'KK_KI');
  assert.equal(F.templateForEquipment('KK', { name: 'X', rated: { kind: 'kt' } }), 'KK_KT');
  const eqs = ['A', 'B', 'C'].map(p => ({ id: `eq-${p}`, class_code: 'KK', substation_name: 'TBA Giả', bay_code: 'X13', name: `KI-X13 pha ${p}`, phase: p, serial_no: `TAM-0000000000-${p}` }));
  const rows = F.catalogRows(eqs, code => (code === 'KK' ? 'KK' : ''));
  assert.equal(rows.length, 1);
  assert.equal(rows[0][2], 'Kháng khô — kháng hạn dòng (pha A, B, C)');
  assert.equal(rows[0][5], '');
  assert.equal(rows[0][8], 'eq-A');
});
