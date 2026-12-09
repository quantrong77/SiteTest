// TU: ánh xạ biên bản sang phiếu QLTN "Thí nghiệm biến điện áp kiểu tụ" (mã ô LAB_BIEN_DIEN_AP_KIEU_TU_…). Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TU } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TU));
function make(C, cfgExtra, v) {
  const T = C.EquipmentTypes.get('TU');
  const cfg = T.normalizeCfg(Object.assign(T.defaultCfg(), cfgExtra));
  const schema = T.buildSchema(cfg);
  const state = { type: 'TU', cfg, v: Object.assign({ 'meta.ambT': '31,5', 'meta.hum': '70', 'visual.text': 'Bình thường.',
    'meta.ratio': '220000:√3/110:√3/110:√3/110:3' }, v), att: {}, sum: { tick: {}, ev: {} } };
  const res = C.TuEvaluate.evaluate(state, null, schema);
  return { state, schema, res };
}
const byName = list => Object.fromEntries([...list].map(x => [x.name, x.value]));
const F = s => `LAB_BIEN_DIEN_AP_KIEU_TU_${s}`;

test('TU QLTN: tên ô theo bảng số cuộn (1 cuộn dùng bảng 2 cuộn; bảng tỷ số 2 cuộn và mã cuộn bảng 4 cuộn đặt tên lệch)', () => {
  const Q = ctx().TuQltn;
  assert.equal(Q.blockOf(1), 2);
  assert.equal(Q.irName(3, 0, 'B'), '03_2_Biendienap_3cuon_PhaB_socap');
  assert.equal(Q.irName(4, 4, 'C'), '03_3_Biendienap_4cuon_PhaC_thucap4');
  assert.equal(Q.dcName(4, 2), '04_3_Biendienap_3cuon_thucap2_ma');
  assert.equal(Q.dcName(4, 4), '04_3_Biendienap_4cuon_thucap4_ma');
  assert.equal(Q.dcName(4, 2, 'A'), '04_3_Biendienap_4cuon_PhaA_thucap2');
  assert.equal(Q.rtName(2, 1, 'A'), '06_1_Biendienap_2cuon_Usc_Uc2_PhaA');
  assert.equal(Q.rtName(2, 1, 'A', true), '06_1_Biendienap_2cuon_Usc_Uc1_PhaA');
  assert.equal(Q.rtName(2, 2, 'B'), '06_1_Biendienap_2cuon_Saiso_PhaB');
  assert.equal(Q.rtName(2, 2, 'B', true), '06_1_Biendienap_2cuon_Saiso1_PhaB');
  assert.equal(Q.rtName(3, 3, 'C', true), '06_2_Biendienap_3cuon_Saiso2_PhaC');
  assert.equal(Q.rtName(4, 2, 'A', true), '06_3_Biendienap_4cuon_Saiso_PhaA2');
  assert.equal(Q.rtName(4, 4, 'A', true), '06_3_Biendienap_4cuon_Saiso_PhaA');
  assert.equal(Q.tgdName(1, 'B', 'nhact'), '07_1_Sodo1_nhact_PhaB');
  assert.equal(Q.tgdName(2, 'C', 'solieudo', 'ct'), '07_2_Sodo2_solieudo_PhaCCTotal');
});

test('TU QLTN: 3 cuộn, sơ đồ 1 — đầu phiếu, trang 1, cách điện, R một chiều (số đo + nhiệt độ), tỷ số và sai số app tính, tgδ', () => {
  const C = ctx();
  const { state, res, schema } = make(C, { windings: 3, tgdDiag: '1' }, {
    'ir.t': '30,4', 'tu.ir.p.A': '100000', 'tu.ir.w3.C': '2500',
    'dcr.t': '32', 'tu.dcr.w1.A': '51,24', 'tu.dcr.w1.B': '51,3', 'tu.dcr.w1.C': '51,2',
    'tu.ratio.A.w1': '2000,4', 'tu.ratio.B.w3': '3464,9', 'tu.ratio.B.w3e': '0,02',
    'tgd.t': '29', 'tgd.s1.A.tgd': '0,085', 'tgd.s1.A.cn': '4400', 'tgd.s1.A.c': '4410', 'tgd.s1.A.d': 'GST',
  });
  const list = C.TuQltn.values(state, res, schema), m = byName(list);
  assert.equal(m['#formDlg:txtWt_input'], '31.5');
  assert.ok(m['#formDlg:txtResult']);
  assert.equal(m[F('02_1')], 'Bình thường.');
  assert.equal(m[F('01_03_01')], true);
  assert.equal(m[F('03_2_nhietdo')], '30');
  assert.equal(m[F('03_2_Biendienap_3cuon_PhaA_socap')], '100000');
  assert.equal(m[F('03_2_Biendienap_3cuon_PhaC_thucap3')], '2500');
  assert.equal(m[F('04_2_nhietdo')], '32');
  assert.equal(m[F('04_2_Biendienap_3cuon_thucap1_ma')], '1a1n');
  assert.equal(m[F('04_2_Biendienap_3cuon_PhaA_thucap1')], '51.24'); // số đo như BBTN, không quy về 75 °C
  assert.ok(!(F('04_2_Biendienap_3cuon_thucap2_ma') in m)); // cuộn không có số liệu → không điền mã cuộn
  assert.equal(m[F('06_2_Biendienap_3cuon_Usc_Uc1_PhaA')], '2000.4');
  assert.equal(m[F('06_2_Biendienap_3cuon_Saiso_PhaA')], '-0.02'); // 2000 / 2000,4 − 1 — app tính (IEC 61869)
  assert.equal(m[F('06_2_Biendienap_3cuon_Saiso2_PhaB')], '0.02');
  assert.equal(m[F('07_1_Sodo1_tgd_PhaA')], '0.085');
  assert.equal(m[F('07_1_Sodo1_nhact_PhaA')], '4400');
  assert.equal(m[F('07_1_Sodo1_solieudo_PhaA')], '4410');
  assert.equal(m[F('07_1_Sodo1_sodo_PhaA')], 'GST');
  assert.ok(list.every(x => !/_05_|07_2_/.test(x.name)));
  assert.ok(list.every(x => x.name.startsWith('#') || x.name.startsWith('LAB_BIEN_DIEN_AP_KIEU_TU_')));
  const p = C.TuQltn.payload(state, res, schema);
  assert.equal(p.form, 'LAB_BIEN_DIEN_AP_KIEU_TU');
  assert.equal(C.QltnForms.TU, C.TuQltn);
});

test('TU QLTN: 1 pha, 1 cuộn, sơ đồ 2 — bảng 2 cuộn, chỉ pha A, nhóm C1 / C2 / Ctổng; hạng mục bỏ qua không điền', () => {
  const C = ctx();
  const { state, res, schema } = make(C, { windings: 1, onePhase: '1', tgdDiag: '2', skip: { dcr: true } }, {
    'tu.ir.p.A': '90000', 'tu.ir.w1.A': '1500', 'tu.dcr.w1.A': '40',
    'tgd.s2.Ac1.tgd': '0,05', 'tgd.s2.Ac1.c': '9050', 'tgd.s2.Act.c': '8030', 'tgd.s2.Act.d': 'GST',
  });
  const m = byName(C.TuQltn.values(state, res, schema));
  assert.equal(m[F('03_1_Biendienap_2cuon_PhaA_thucap1')], '1500');
  assert.ok(!Object.keys(m).some(k => /Pha[BC]/.test(k)));
  assert.ok(!Object.keys(m).some(k => /_04_/.test(k)));
  assert.equal(m[F('07_2_Sodo2_tgd_PhaAC1')], '0.05');
  assert.equal(m[F('07_2_Sodo2_solieudo_PhaACTotal')], '8030');
  assert.equal(m[F('07_2_Sodo2_sodo_PhaACTotal')], 'GST');
  assert.ok(!(F('07_2_Sodo2_sodo_PhaAC2') in m));
  assert.ok(!(F('01_04_01') in m));
  assert.equal(C.EquipmentTypes.get('TU').features.qltn, true);
});
