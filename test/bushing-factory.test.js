// Tự điền số chế tạo sứ xuyên (mục 5) theo test report xuất xưởng đang dùng đối chiếu: theo máy và vị trí đầu sứ,
// mọi mẫu BBTN (theo pha, chung 3 pha, MBA 3 pha 110–220 kV). Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');

const ctx = load(CORE.concat(['js/domain/equipment-specs.js']));
const T = ctx.EquipmentTypes.get('MBA');
const J = x => JSON.parse(JSON.stringify(x));

// test report giả: sứ của các máy TEST-A/B/C theo vị trí đầu sứ
const BUSH = [];
['TEST-A', 'TEST-B', 'TEST-C'].forEach(m => ['1.1', '2.1', '2', '3.1', '3.2'].forEach(t => BUSH.push({ mba: m, terminal: t, serial: `${m}/${t}` })));
const F = { bushingByUnit: (s, term) => BUSH.find(b => b.mba === s && b.terminal === term) || null };

function schemaOf(template) {
  const cfg = T.defaultCfg();
  cfg.template = template;
  return { cfg, schema: T.buildSchema(cfg) };
}

test('mẫu chung 3 pha: S/N sứ của từng máy A/B/C ở 5 bảng sứ (cao, trung, trung tính, hạ a-b-c, hạ x-y-z)', () => {
  const { cfg, schema } = schemaOf('3P');
  cfg.ps = { A: 'TEST-A', B: 'TEST-B', C: 'TEST-C' };
  const f = J(ctx.EquipmentSpecs.bushingFromFactory(F, schema, { v: { 'meta.serial': 'TEST-A' }, cfg }));
  assert.deepEqual(f['b.hv.meas.serial.A'], { value: 'TEST-A/1.1', src: 'Test report' });
  assert.equal(f['b.hv.meas.serial.C'].value, 'TEST-C/1.1');
  assert.equal(f['b.mv.meas.serial.B'].value, 'TEST-B/2.1');
  assert.equal(f['b.n.meas.serial.C'].value, 'TEST-C/2', 'trung tính của máy C');
  assert.equal(f['b.lv.meas.serial.b'].value, 'TEST-B/3.1');
  assert.equal(f['b.lv2.meas.serial.c'].value, 'TEST-C/3.2', 'sứ hạ áp z = 3.2 của máy C');
  assert.equal(Object.keys(f).length, 15);
  assert.ok(Object.keys(f).every(k => /\.serial\./.test(k)), 'chỉ điền S/N (test report không có kiểu loại, hãng)');
});

test('mẫu chung 3 pha: máy chưa nhập số chế tạo thì bỏ qua cột đó, không lấy sứ máy khác', () => {
  const { cfg, schema } = schemaOf('3P');
  cfg.ps = { A: 'TEST-A', B: '', C: '' };
  const f = ctx.EquipmentSpecs.bushingFromFactory(F, schema, { v: { 'meta.serial': 'TEST-A' }, cfg });
  assert.equal(f['b.hv.meas.serial.A'].value, 'TEST-A/1.1');
  assert.equal(f['b.hv.meas.serial.B'], undefined);
  assert.equal(f['b.n.meas.serial.C'], undefined);
});

test('mẫu theo pha: sứ thuộc máy đang lập, hạ áp a/b = 3.1/3.2, trung tính N', () => {
  const { cfg, schema } = schemaOf('B');
  const f = ctx.EquipmentSpecs.bushingFromFactory(F, schema, { v: { 'meta.serial': 'TEST-B' }, cfg });
  const own = Object.values(f).map(x => x.value);
  assert.ok(own.length > 0);
  assert.ok(own.every(x => x.startsWith('TEST-B/')), 'chỉ sứ của máy B');
  assert.equal(f['b.mv.meas.serial.N'].value, 'TEST-B/2');
  assert.deepEqual(['a', 'b'].map(k => (f[`b.lv.meas.serial.${k}`] || {}).value), ['TEST-B/3.1', 'TEST-B/3.2']);
});

test('MBA 3 pha 110–220 kV: một máy, mọi cột lấy sứ của máy chính', () => {
  const { cfg, schema } = schemaOf('110');
  const f = ctx.EquipmentSpecs.bushingFromFactory(F, schema, { v: { 'meta.serial': 'TEST-C' }, cfg });
  assert.equal(f['b.hv.meas.serial.A'].value, 'TEST-C/1.1');
  assert.equal(f['b.hv.meas.serial.B'].value, 'TEST-C/1.1');
  assert.ok(Object.values(f).every(x => x.value.startsWith('TEST-C/')));
});

// test report có thêm bảng thông số theo chứng chỉ sứ (kiểu loại, Um, Ir); máy C ghi S/N vị trí 2.1 khác bảng C1, tanδ
const RATE = BUSH.map(b => ({ mba: b.mba, terminal: b.terminal, serial: b.mba === 'TEST-C' && b.terminal === '2.1' ? 'KHAC-21' : b.serial,
  type: `KIEU-${b.terminal}`, um: 550, ir: 1600 }));
const norm = x => String(x || '').trim().toUpperCase();
const F2 = Object.assign({}, F, {
  bushingRating: s => RATE.find(r => norm(r.serial) === norm(s)) || null,
  bushingRatingByUnit: (s, term) => RATE.find(r => r.mba === s && r.terminal === term) || null,
});

test('thông số chứng chỉ sứ: kiểu loại, mã hiệu, dòng định mức theo S/N, từng pha', () => {
  const { cfg, schema } = schemaOf('3P');
  cfg.ps = { A: 'TEST-A', B: 'TEST-B', C: 'TEST-C' };
  const f = J(ctx.EquipmentSpecs.bushingFromFactory(F2, schema, { v: { 'meta.serial': 'TEST-A' }, cfg }));
  assert.equal(f['b.hv.meas.type.A'].value, 'KIEU-1.1');
  assert.equal(f['b.hv.meas.type.B'].value, 'KIEU-1.1', 'kiểu loại nhập riêng từng pha');
  assert.equal(f['b.mv.meas.type.C'], undefined, 'S/N lệch → không điền kiểu loại pha C');
  assert.equal(f['b.lv2.meas.code.c'].value, 'KIEU-3.2');
  assert.equal(f['b.n.meas.ir.B'].value, '1600');
  assert.equal(f['b.mv.meas.code.C'], undefined, 'S/N bảng C1 không có trong bảng chứng chỉ → không đoán kiểu loại');
  // S/N đã nhập tay → tra chứng chỉ theo S/N đó
  const g = J(ctx.EquipmentSpecs.bushingFromFactory(F2, schema, { v: { 'meta.serial': 'TEST-A', 'b.mv.meas.serial.C': 'KHAC-21' }, cfg }));
  assert.equal(g['b.mv.meas.code.C'].value, 'KIEU-2.1');
  // S/N ở cột trung áp là sứ trung tính theo chứng chỉ (vị trí 2) → không điền kiểu loại / dòng định mức của sứ trung tính
  const h = J(ctx.EquipmentSpecs.bushingFromFactory(F2, schema, { v: { 'meta.serial': 'TEST-A', 'b.mv.meas.serial.C': 'TEST-C/2' }, cfg }));
  assert.equal(h['b.mv.meas.code.C'], undefined);
  assert.equal(h['b.mv.meas.ir.C'], undefined);
  const bad = ctx.EquipmentSpecs.bushingFactoryConflicts(F2, schema, { v: { 'meta.serial': 'TEST-A' }, cfg });
  assert.deepEqual(J(bad), ['TEST-C vị trí 2.1: TEST-C/2.1 (bảng C1, tanδ) ≠ KHAC-21 (bảng thông số chứng chỉ)']);
});

test('mẫu theo pha: kiểu loại từng sứ của máy đang lập; không có dòng định mức trong bảng', () => {
  const { cfg, schema } = schemaOf('A');
  const f = J(ctx.EquipmentSpecs.bushingFromFactory(F2, schema, { v: { 'meta.serial': 'TEST-A' }, cfg }));
  assert.equal(f['b.hv.meas.type.A'].value, 'KIEU-1.1');
  assert.equal(f['b.mv.meas.type.N'].value, 'KIEU-2');
  assert.ok(!Object.keys(f).some(k => /\.(ir|code)\./.test(k)));
});

test('không có test report / chưa có số chế tạo: không điền gì', () => {
  const { cfg, schema } = schemaOf('3P');
  assert.deepEqual(J(ctx.EquipmentSpecs.bushingFromFactory(null, schema, { v: {}, cfg })), {});
  cfg.ps = {};
  assert.deepEqual(J(ctx.EquipmentSpecs.bushingFromFactory(F, schema, { v: {}, cfg })), {});
});

test('sứ Hitachi: lệch tanδ ghi % so với xuất xưởng; tiêu chí Bảng 15 ghi thành khoảng tanδ cho phép', () => {
  const X = ctx.XLSX, wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['TEST REPORT'], [],
    ['Trạm / Thiết bị', 'Pha / Vị trí', 'Số chế tạo sứ (Serial)', 'Ur (kV)', 'Trạng thái lắp', 'T môi trường (°C)', 'C1 đo (pF)', 'tanδ1 đo (%)', 'C2 đo (pF)', 'tanδ2 đo (%)'],
    ['MBA TEST-A', 'A/1', 'SU-T1', 550, 'Chưa lắp', 20, 736, 0.35, 805, 0.89]]), 'TestReport');
  ctx.HitachiBushing.fromBase64(X.write(wb, { type: 'base64', bookType: 'xlsx' }), 'tr-gia.xlsx');
  const { cfg, schema } = schemaOf('3P');
  cfg.ps = { A: 'TEST-A', B: 'TEST-B', C: 'TEST-C' };
  const v = { 'meta.serial': 'TEST-A', 'b.hv.t': '30', 'b.hv.tamb': '30', 'b.hv.meas.serial.A': 'SU-T1',
    'b.hv.meas.c1.A': '732', 'b.hv.meas.tgd1.A': '0,30', 'b.hv.meas.c2.A': '858', 'b.hv.meas.tgd2.A': '0,80' };
  // trong vận hành: đánh giá đủ 4 chỉ tiêu theo Bảng 15
  const res = ctx.Evaluate.evaluate({ type: 'MBA', cfg, v: Object.assign({ 'meta.reason': 'Định kỳ' }, v), att: {} }, null, schema);
  const f = res.findings.find(x => x.item === 'tgδ C2 sứ');
  // sau lắp đặt: C2, tanδ2 không đánh giá — chỉ độ lệch tham khảo; kết luận theo C1, tanδ1
  const vNew = Object.assign({ 'meta.reason': 'Sau lắp đặt' }, v, { 'b.hv.meas.c2.A': '1000' }); // C2 lệch xa (> dung sai)
  const resNew = ctx.Evaluate.evaluate({ type: 'MBA', cfg, v: vNew, att: {} }, null, schema);
  ctx.HitachiBushing.clear();
  // 0,80 % @30 °C chưa lắp → /fc 0,85 = 0,941 % @20 °C; XX 0,890 % → +5,8 %; cho phép 0,890 ± 0,15 % = 0,740–1,040 %
  assert.equal(f.dev, '+5,8 %');
  assert.match(f.limit, /^0,740–1,040 % \(XX 0,890 % ± 0,15 %; Bảng 15 HD Hitachi/);
  assert.equal(f.status, 'pass');
  const c2 = resNew.findings.find(x => x.item === 'Điện dung C2 sứ'), t2 = resNew.findings.find(x => x.item === 'tgδ C2 sứ');
  assert.equal(c2.status, 'info');
  assert.ok(c2.dev, 'vẫn hiện độ lệch C2');
  assert.match(c2.limit, /^Tham khảo/);
  assert.match(c2.note, /Sau lắp đặt: không đánh giá C2 — độ lệch để tham khảo, lưu làm giá trị tham chiếu trong vận hành/);
  assert.equal(t2.status, 'info');
  assert.equal(t2.dev, '+5,8 %');
  const verdict = resNew.findings.find(x => x.item === 'Kết luận sứ theo HD Hitachi');
  const c1 = resNew.findings.find(x => x.item === 'Điện dung C1 sứ'), t1 = resNew.findings.find(x => x.item === 'tgδ C1 sứ');
  assert.equal(verdict.meas, c1.status === 'pass' && t1.status === 'pass' ? 'Đạt' : verdict.meas);
  assert.notEqual(verdict.status, 'fail', 'C2 lệch xa không làm sứ Không đạt sau lắp đặt');
  assert.match(verdict.note, /kết luận theo C1, tanδ1/);
});

test('HitachiBushing.compare: kết luận theo các chỉ tiêu được chọn', () => {
  const H = ctx.HitachiBushing;
  const tr = { c1: 700, tgd1: 0.30, c2: 800, tgd2: 0.80 };
  const f = { c1rel: 702, tgd1: 0.31, c2: 1000, tgd2: 0.81 }; // C2 lệch +25 %
  assert.match(H.compare(f, tr, 550).verdict, /^Không đạt/);
  assert.equal(H.compare(f, tr, 550, ['c1', 'tgd1']).verdict, 'Đạt');
  assert.equal(H.compare({ c1rel: 702 }, tr, 550, ['c1', 'tgd1']).verdict, 'Chưa đủ dữ liệu');
});
