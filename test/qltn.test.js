// Ánh xạ biên bản MBA 3 pha 110–220 kV sang phiếu nhập QLTN (mã ô LAB_MBA220_500_…) và nút dấu trang điền phiếu.
// Số liệu giả; không chứa tên trạm, số chế tạo thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const F = require('./mba-fixture');

function make(ctx, extra = {}, cfgExtra = {}) {
  const cfg = Object.assign(ctx.EquipmentTypes.get('MBA').defaultCfg(), { template: '110' }, cfgExtra);
  const schema = ctx.Schema.build(cfg);
  const v = Object.assign({
    'meta.serial': 'SN-X', 'meta.reason': 'Định kỳ', 'meta.ambT': '30', 'meta.hum': '70', 'meta.remark': 'ghi chú',
    'visual.text': 'Bình thường', 'ir.t': '32', 'ir.meas.r0.r15': '8000', 'ir.meas.r0.r60': '12000', 'ir.meas.r6.r60': '5000', 'ir.meas.r6.u': '2500',
    'nl.lv.ab.u': '380', 'nl.lv.ab.p': '100', 'nl.hv.BC.i': '1,2', 'nl.rated.r1.p0': '60',
    'dcr.hv.t': '30', 'dcr.hv.t1.A': '200', 'dcr.hv.t1.B': '201', 'dcr.hv.t1.C': '202',
    'ratio.hm.t1.A': '2,2', 'b.hv.meas.tgd1.A': '0,35', 'b.hv.meas.serial.B': 'S-1', 'b.hv.t': '35', 'b.ac.u.N': '28',
    'wtgd.t': '32', 'wtgd.meas.r0.tgd': '0,25', 'oltc.type': 'VUCGN', 'oltc.d1from': '1', 'moist.val': '1,5', 'vector.result': 'YNa0d11',
  }, extra);
  const state = { type: 'MBA', cfg, v, att: {}, sum: { tick: {}, ev: {} } };
  const res = ctx.Evaluate.evaluate(state, null, schema);
  return { state, schema, res };
}

test('QLTN: mỗi ô của phiếu ánh xạ tới một khóa có trong lưới / trường của mẫu 110–220 kV, không trùng tên ô', () => {
  const ctx = load(CORE), Q = ctx.MbaQltn;
  const { schema } = make(ctx);
  assert.ok(Q.supports(schema));
  // mẫu theo pha (500 kV) cùng khóa số liệu, mẫu chung 3 pha chọn pha khi chép
  assert.ok(Q.supports(ctx.Schema.build(Object.assign(ctx.EquipmentTypes.get('MBA').defaultCfg(), { template: 'A' }))));
  assert.ok(Q.supports(ctx.Schema.build(Object.assign(ctx.EquipmentTypes.get('MBA').defaultCfg(), { template: '3P' }))));
  assert.equal(Q.phases(schema), null);
  const keys = new Set();
  ctx.Common.eachGrid(schema, g => g.rows.forEach(r => g.cols.forEach(c => keys.add(`${g.id}.${r.k}.${c.k}`))));
  ctx.Common.eachField(schema, f => keys.add(f.k));
  const rules = Q.rules();
  const names = rules.map(r => r.name);
  assert.equal(new Set(names).size, names.length, 'tên ô không trùng');
  rules.forEach(r => {
    assert.match(r.name, /^LAB_MBA220_500_/);
    if (r.key.startsWith('@')) return;
    assert.ok(keys.has(r.key), `${r.name} → ${r.key}: khóa có trong mẫu`);
  });
  assert.ok(rules.length > 700, `đủ các mục 1–10 (${rules.length} ô)`);
});

test('QLTN: giá trị như BBTN — R một chiều quy đổi, ô trống bỏ qua, ✓ và đánh giá trang 1, đầu phiếu theo id', () => {
  const ctx = load(CORE), Q = ctx.MbaQltn;
  const { state, schema, res } = make(ctx);
  const list = Q.values(state, res, schema);
  const m = Object.fromEntries(list.map(x => [x.name, x.value]));
  const P = s => `LAB_MBA220_500_${s}`;
  assert.equal(m['#formDlg:txtWt_input'], '30');
  assert.equal(m['#formDlg:txtWh_input'], '70');
  assert.equal(m['#formDlg:txtNote'], 'ghi chú');
  assert.ok(m['#formDlg:txtResult'], 'kết luận tự động khi chưa nhập');
  assert.equal(m[P('01_kiemtrabenngoai')], 'Bình thường');
  assert.equal(m[P('02_1_Dienapthap_Uo_1')], '380');
  assert.equal(m[P('02_1_Dienapthap_Po_1')], '100');
  assert.equal(m[P('02_2_Dienapthap_110kv_Io_2')], '1,2');
  assert.equal(m[P('02_3_Dodienapdm_Po_2')], '60');
  assert.equal(m[P('03_1_cacsodochinh_R60_1')], '12000');
  assert.equal(m[P('03_1_cacsodochinh_R60_loitu_vo')], '5000');
  assert.equal(m[P('03_1_cacsodochinh_dienapdo_loitu_vo')], '2500');
  assert.equal(m[P('04_Todauday')], 'YNa0d11');
  assert.equal(m[P('05_1_Suphia110kv_trungtinh_Pha1_loi_tgd')], '0,35');
  assert.equal(m[P('05_1_Suphia110kv_trungtinh_Pha2_sochetao')], 'S-1');
  assert.equal(m[P('05_1_Nhietdo')], '35');
  assert.equal(m[P('05_3_Suphia22kv_Pha4_dienapthu')], '28');
  assert.equal(m[P('06_1_cacsododochinh_tgd_tgd_dt1')], '0,25');
  assert.equal(m[P('07_1_Nhietdo')], '30');
  // R một chiều ghi giá trị quy về nhiệt độ quy đổi (khác số đo 200 ở 30 °C)
  const rA = m[P('07_1_cuoncaothe110kv_AN_nac1')];
  assert.equal(rA, res.calc['dcr.hv.t1.r75A']);
  assert.notEqual(rA, '200');
  assert.ok(m[P('07_1_cuoncaothe110kv_DeltaRabc_nac1')] !== undefined, 'ΔR giữa các pha lấy từ kết quả tính');
  assert.equal(m[P('08_1_cuonHV_MV_Uab_Uambm_nac1')], '2,2');
  assert.equal(m[P('09_Kieuloai')], 'VUCGN');
  assert.equal(m[P('09_nac1_batdau')], '1');
  assert.equal(m[P('10_Dohamluongam')], '1,5');
  // trang 1: hạng mục có số liệu được đánh dấu; mục 3 (cách điện) dùng ô 12_2 / 12_1
  assert.equal(m[P('1_1')], true);
  assert.equal(m[P('12_2')], true);
  assert.equal(typeof m[P('12_1')], 'string');
  // ô trống không đưa vào danh sách
  assert.ok(!(P('09_Sochetao') in m));
  assert.ok(list.every(x => x.value !== '' && x.value !== undefined));
});

test('QLTN: hạng mục không thực hiện (cfg.skip) không gửi số liệu; gói dán có dấu nhận dạng', () => {
  const ctx = load(CORE), Q = ctx.MbaQltn;
  const { state, schema, res } = make(ctx, {}, { skip: { oltc: true } });
  const m = Object.fromEntries(Q.values(state, res, schema).map(x => [x.name, x.value]));
  assert.ok(!('LAB_MBA220_500_09_Kieuloai' in m));
  assert.ok(!('LAB_MBA220_500_9_1' in m));
  const p = Q.payload(state, res, schema);
  assert.equal(p.mark, 'SITETEST-QLTN');
  assert.equal(p.form, 'LAB_MBA220_500');
  assert.equal(p.serial, 'SN-X');
  assert.equal(p.values['LAB_MBA220_500_10_Dohamluongam'], '1,5');
});

// DOM giả tối thiểu: ô theo name / id, khung con, sự kiện
function fakeEl(props) {
  const ev = [];
  return Object.assign({ tagName: 'INPUT', type: 'text', value: '', style: {}, ev, dispatchEvent(e) { ev.push(e.type); }, click() { this.checked = !this.checked; ev.push('click'); } }, props);
}
function fakeWin(els, frames = []) {
  const W = { Event: class { constructor(type) { this.type = type; } }, frames };
  W.document = {
    defaultView: W,
    getElementsByName: n => els.filter(e => e.name === n),
    getElementById: id => els.find(e => e.id === id) || null,
  };
  els.forEach(e => { e.ownerDocument = W.document; });
  return W;
}

test('QLTN: mã dấu trang ghi ô trong khung con (số đổi dấu thập phân, chọn theo chữ, ô đánh dấu), không bấm lưu', () => {
  const ctx = load(['js/ui/qltn-ui.js']);
  const { fillPage, bookmarklet } = ctx.QltnUI;
  const num = fakeEl({ name: 'N1', type: 'number' });
  const txt = fakeEl({ name: 'T1' });
  const dup = [fakeEl({ name: 'D' }), fakeEl({ name: 'D' })];
  const sel = fakeEl({ name: 'S1', tagName: 'SELECT', options: [{ text: '', value: '' }, { text: 'Đạt', value: '1' }, { text: 'Không đạt', value: '2' }], selectedIndex: 0 });
  const chk = fakeEl({ name: 'C1', type: 'checkbox', checked: false });
  const bad = fakeEl({ name: 'N2', type: 'number' });
  const hdr = fakeEl({ id: 'formDlg:txtWt_input' }), hid = fakeEl({ id: 'formDlg:txtWt_hinput', type: 'hidden' });
  const sub = fakeWin([num, txt, sel, chk, bad, ...dup]);
  const top = fakeWin([hdr, hid], [sub]);
  const r = fillPage({ mark: 'SITETEST-QLTN', values: { N1: '1,5', T1: 'Bình thường', S1: 'Đạt', C1: true, N2: '>1000', D: '7', X: '1', '#formDlg:txtWt_input': '30,5' } }, top);
  assert.equal(r.frames, 2);
  assert.equal(num.value, '1.5');
  assert.deepEqual(num.ev.slice(0, 2), ['input', 'change']);
  assert.equal(txt.value, 'Bình thường');
  assert.equal(sel.selectedIndex, 1);
  assert.equal(chk.checked, true);
  assert.deepEqual(dup.map(e => e.value), ['7', '7']);
  assert.equal(hdr.value, '30,5'); assert.equal(hid.value, '30.5');
  assert.deepEqual(Array.from(r.missing), ['X']);
  assert.deepEqual(Array.from(r.bad), ['N2']);
  assert.equal(r.filled, 6);
  // chạy lại: ô đã đúng không ghi lại, ô đánh dấu không bị bỏ chọn
  // ô giới hạn chữ số thập phân (ng-pattern của QLTN): làm tròn và báo; ô trang không nhận (Angular $invalid) → không ghi được
  const pat = p => k => (k === 'ng-pattern' ? p : null);
  const intEl = fakeEl({ name: 'I1', type: 'number', getAttribute: pat('/^[+-]?[0-9]+([0-9]{0})?$/') });
  const d3 = fakeEl({ name: 'D3', type: 'number', getAttribute: pat('/^[+-]?[0-9]+(.[0-9]{1,3})?$/') });
  const ok3 = fakeEl({ name: 'D4', type: 'number', getAttribute: pat('/^[+-]?[0-9]+(.[0-9]{1,3})?$/') });
  const rej = fakeEl({ name: 'R1' });
  const W2 = fakeWin([intEl, d3, ok3, rej]);
  W2.angular = { element: el => ({ controller: () => ({ $invalid: el === rej }) }) };
  const r3 = fillPage({ mark: 'SITETEST-QLTN', values: { I1: '32,5', D3: '0,123456', D4: '1,25', R1: 'x' } }, W2);
  assert.equal(intEl.value, '33'); assert.equal(d3.value, '0.123'); assert.equal(ok3.value, '1.25');
  assert.equal(r3.rounded.length, 2); assert.deepEqual(Array.from(r3.bad), ['R1']); assert.equal(r3.filled, 3);
  const r2 = fillPage({ mark: 'SITETEST-QLTN', values: { C1: true, N1: '1,5' } }, top);
  assert.equal(r2.same, 2); assert.equal(chk.checked, true);
  assert.ok(fillPage({ values: {} }, top).error, 'gói không có dấu nhận dạng → không điền');
  // dấu trang: tự chứa, không tải mã ngoài, không gửi mạng, không bấm nút trên trang
  const src = decodeURIComponent(bookmarklet().replace(/^javascript:/, ''));
  // "Ghi phiếu" … .click trong cùng một câu lệnh (không xuyên qua thẻ HTML hay ';'): bản nén gộp nhiều dòng thành một dòng
  assert.ok(!/fetch\(|XMLHttpRequest|<script|\.src\s*=|sendBeacon|submit\(|Ghi phiếu[^;<\n]*\.click/i.test(src));
  assert.doesNotThrow(() => new Function(src));
});

test('QLTN: nhóm theo hạng mục, chép một phần, lần sau mặc định chỉ chọn ô chưa chép / đã đổi', () => {
  const ctx = load(CORE.concat(['js/domain/types/mba/qltn.js']));
  const Q = ctx.MbaQltn;
  const { state, res, schema } = make(ctx);
  const list = Q.values(state, res, schema);
  // mỗi ô có nhóm; ô đánh dấu / đánh giá trang 1 đi cùng hạng mục; đầu phiếu là nhóm riêng
  assert.ok(list.every(x => x.group));
  assert.equal(list.find(x => x.key === 'ir.t').group, 'ir');
  assert.equal(list.find(x => x.key === 'meta.ambT').group, 'head');
  assert.equal(list.find(x => x.key === '@tick.ir').group, 'ir');
  assert.equal(list.find(x => x.key === 'moist.val').group, 'moisture');
  const G = Q.groups(list, schema);
  assert.equal(G[0].id, 'head');
  assert.equal(G.reduce((a, g) => a + g.n, 0), list.length);
  assert.match(G.find(g => g.id === 'ir').label, /^3\. /);
  // lần đầu: chọn tất cả
  assert.equal(Q.defaultPick(list, {}).length, list.length);
  // chép riêng hạng mục 3 → gói chỉ có ô của hạng mục 3
  const ir = list.filter(x => x.group === 'ir').map(x => x.name);
  const p = Q.payload(state, res, schema, ir);
  assert.deepEqual(Array.from(Object.keys(p.values)).sort(), Array.from(ir).sort());
  assert.equal(Object.keys(Q.payload(state, res, schema).values).length, list.length);
  // lần sau: ô đã chép không chọn lại; đổi giá trị → chọn lại
  const sent = Q.markSent({}, list, ir, 1);
  const pick = Q.defaultPick(list, sent);
  assert.ok(ir.every(n => !pick.includes(n)));
  assert.equal(pick.length, list.length - ir.length);
  state.v['ir.meas.r0.r60'] = '13000';
  const list2 = Q.values(state, ctx.Evaluate.evaluate(state, null, schema), schema);
  const x = list2.find(y => y.key === 'ir.meas.r0.r60');
  assert.equal(Q.statusOf(x, sent), 'changed');
  assert.ok(Q.defaultPick(list2, sent).includes(x.name));
});

test('QLTN: tổ 3 MBA một pha (mẫu 3P) — mục theo máy lấy máy của pha chọn, R một chiều / tỷ số biến ghi cả 3 pha', () => {
  const ctx = load(CORE), Q = ctx.MbaQltn;
  const cfg = Object.assign(ctx.EquipmentTypes.get('MBA').defaultCfg(), { template: '3P', topology: 'bank1p', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const schema = ctx.Schema.build(cfg);
  assert.deepEqual([...Q.phases(schema)], ['A', 'B', 'C']);
  const v = { 'meta.serial': 'SN-A', 'meta.reason': 'Định kỳ', 'meta.date': '01/02/2026',
    'ir.A.t': '30', 'ir.B.t': '31', 'ir.A.meas.r0.r60': '11000', 'ir.B.meas.r0.r60': '22000',
    'wtgd.B.t': '31', 'wtgd.B.meas.r0.tgd': '0,31', 'moist.r.B': '1,2',
    'dcr.A.t': '30', 'dcr.B.t': '32', 'dcr.C.t': '34', 'dcr.hv.t1.A': '100', 'dcr.hv.t1.B': '101', 'dcr.hv.t1.C': '102',
    'ratio.hm.t1.A': '1,9', 'ratio.hm.t1.B': '1,91', 'ratio.hm.t1.C': '1,92' };
  const state = { type: 'MBA', cfg, v, att: {}, sum: { tick: {}, ev: {} } };
  const res = ctx.Evaluate.evaluate(state, null, schema);
  const get = (ph, n) => { const x = Q.values(state, res, schema, { phase: ph }).find(o => o.name === 'LAB_MBA220_500_' + n); return x && x.value; };
  assert.equal(get('A', '03_1_cacsodochinh_R60_1'), '11000');
  assert.equal(get('B', '03_1_cacsodochinh_R60_1'), '22000');
  assert.equal(get('B', '03_1_dienapdo_Nhietdo'), '31');
  assert.equal(get('B', '06_1_cacsododochinh_tgd_tgd_dt1'), '0,31');
  assert.equal(get('B', '10_Dohamluongam'), '1,2');
  // cả 3 pha, R quy về nhiệt độ quy đổi theo nhiệt độ từng máy
  ['AN', 'BN', 'CN'].forEach(c => assert.ok(get('B', `07_1_cuoncaothe110kv_${c}_nac1`), c));
  assert.ok(get('B', '07_1_cuoncaothe110kv_DeltaRabc_nac1'));
  assert.equal(get('B', '08_1_cuonHV_MV_Ubc_Ubmcm_nac1'), '1,91');
  const p = Q.payload(state, res, schema, null, { phase: 'C' });
  assert.equal(p.serial, 'SN-C');
  assert.equal(p.phase, 'C');
});

test('QLTN: OLTC ở cuộn trung áp — bảng nấc 7.1 / 8.2 ghi cuộn trung áp, MV:LV; bảng một hàng ghi cao áp, HV:LV; đổi tiêu đề', () => {
  const ctx = load(CORE), Q = ctx.MbaQltn;
  const { state, schema, res } = make(ctx, {
    // số liệu còn sót từ lúc chọn OLTC cao áp: dcr.hv.t1, ratio.hl.t1 (không còn trên biểu mẫu)
    'ratio.hl.t1.A': '9,9', 'dcr.mv.t': '31',
    'dcr.mv.t1.A': '300', 'dcr.mv.t1.B': '301', 'dcr.mv.t1.C': '302', 'dcr.hv.r.A': '700', 'dcr.hv.r.B': '701', 'dcr.hv.r.C': '702',
    'ratio.ml.t1.A': '6,1', 'ratio.hl.r.A': '12,1',
  }, { oltcWinding: 'MV' });
  const list = Q.values(state, res, schema), m = Object.fromEntries(list.map(x => [x.name, x.value]));
  const P = s => m[`LAB_MBA220_500_${s}`];
  assert.equal(P('07_1_Nhietdo'), '31');
  assert.equal(P('07_2_Nhietdo'), '30');
  assert.equal(P('07_1_cuoncaothe110kv_AN_nac1'), res.calc['dcr.mv.t1.r75A']);
  assert.equal(P('07_2_cuoncaothe22kv_AmN_nac1'), res.calc['dcr.hv.r.r75A']);
  assert.equal(P('08_2_cuonHV_MV_Uab_Uambm_nac1'), '6,1');
  assert.equal(P('08_3_cuonMV_LV_Uambm_Uab_giatri'), '12,1');
  assert.deepEqual([P('07_1_caothe'), P('07_1_HV'), P('07_2_caothe'), P('07_2_MV')], ['trung thế', 'MV', 'cao thế', 'HV']);
  assert.deepEqual([P('07_1_cuoncaothe110kv_AN_txt'), P('07_1_cuoncaothe110kv_DeltaRAN_txt'), P('07_2_cuoncaothe22kv_AmN_txt')], ['AmN', 'ΔRAmN', 'AN']);
  assert.deepEqual([P('08_2_cuonHV_MV_Uab_Uambm_txt'), P('08_3_cuonMV_LV_Uambm_Uab_txt')], ['UAmBm/Uab', 'UAB/Uab']);
  assert.ok(!list.some(x => /^(dcr\.hv\.t1|ratio\.hl\.t1)\./.test(x.key) || x.value === '9,9'), 'không gửi số liệu cũ đã ẩn');
  assert.match(Q.noteFor(schema), /trung áp/);
  // mọi khóa số liệu có trong lưới; tên ô không trùng
  const keys = new Set(); ctx.Common.eachGrid(schema, g => g.rows.forEach(r => g.cols.forEach(c => keys.add(`${g.id}.${r.k}.${c.k}`))));
  const rules = Q.rules(schema);
  assert.equal(new Set(rules.map(r => r.name)).size, rules.length);
  rules.filter(r => /^(dcr|ratio)\./.test(r.key)).forEach(r => assert.ok(keys.has(r.key), r.key));
});

test('QLTN: OLTC ở cuộn cao áp — không ghi ô tiêu đề; số liệu ẩn của cuộn trung áp theo nấc không gửi', () => {
  const ctx = load(CORE), Q = ctx.MbaQltn;
  const { state, schema, res } = make(ctx, { 'dcr.mv.t1.A': '300', 'dcr.hv.r.A': '700' });
  const list = Q.values(state, res, schema);
  assert.ok(!list.some(x => /_txt$|_caothe$|07_1_HV$|07_2_MV$/.test(x.name)));
  assert.ok(!list.some(x => ['300', '700'].includes(x.value)));
  assert.equal(Q.noteFor(schema), '');
});

test('QLTN: chiếu từng máy của tổ (mẫu 3P) đánh giá với lịch sử đo như biên bản đang mở', () => {
  const ctx = load(CORE), Q = ctx.MbaQltn;
  const cfg = Object.assign(ctx.EquipmentTypes.get('MBA').defaultCfg(), { template: '3P', topology: 'bank1p', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const schema = ctx.Schema.build(cfg), IR = ctx.MbaRows.IR_CFG.r0;
  const state = { type: 'MBA', cfg, v: { 'meta.serial': 'SN-A', 'meta.date': '01/02/2026', 'ir.B.t': '20', 'ir.B.meas.r0.r15': '4000', 'ir.B.meas.r0.r60': '6000' }, att: {}, sum: { tick: {}, ev: {} } };
  const history = [{ session_id: 's1', serial_no: 'SN-B', item: 'IR', param: 'R60', config: IR, phase: '', tap: '', value_cmp: 20000, cmp_basis: 'norm', kind: 'FAT', test_date: '2020-01-01' }];
  const res = ctx.Evaluate.evaluate(state, null, schema, { history });
  const ev = opts => (Q.values(state, res, schema, Object.assign({ phase: 'B' }, opts)).find(x => x.key === '@ev.ir') || {}).value;
  assert.equal(res.sec.ir.status, 'fail');
  assert.equal(ev({ history }), 'Không đạt');
  assert.notEqual(ev({}), 'Không đạt');
  assert.notEqual(ev({ history, sessionId: 's1' }), 'Không đạt'); // phiên đang mở không tính là lần trước
});
