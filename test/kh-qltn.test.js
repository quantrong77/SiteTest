// KH: ánh xạ biên bản sang phiếu QLTN "Thí nghiệm kháng dầu" (mã ô LAB_KHANG_DAU_…). Số liệu giả.
// Tên ô đối chiếu với phiếu thật (chỉ đọc DOM), kể cả các chỗ phiếu đặt tên lệch quy luật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, KH } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], KH));
function make(C, cfgExtra, v) {
  const T = C.EquipmentTypes.get('KH');
  const cfg = T.normalizeCfg(Object.assign(T.defaultCfg(), cfgExtra));
  const schema = T.buildSchema(cfg);
  const state = { type: 'KH', cfg, v: Object.assign({ 'meta.ambT': '31,5', 'meta.hum': '70', 'visual.text': 'Bình thường.', 'meta.imp': '3700' }, v),
    att: {}, sum: { tick: {}, ev: {} } };
  const res = C.KhEvaluate.evaluate(state, null, schema);
  return { state, schema, res };
}
const byName = list => Object.fromEntries([...list].map(x => [x.name, x.value]));
const F = s => `LAB_KHANG_DAU_${s}`;

test('KH QLTN: tên ô BCT theo số cuộn, kể cả các ô phiếu đặt tên lệch', () => {
  const Q = ctx().KhQltn;
  assert.equal(Q.irName(5, 'B', 3), '08_b_2_dodientro_5cuonnhithu_PhaB_cuonthucap3');
  assert.equal(Q.exName(4, 'A', 1, 'u', 2), '08_c_1_dactinhhoa_a_PhaA_UI1_giatri2');
  assert.equal(Q.exName(7, 'N', 3, 'i', 1), '08_c_4_dactinhhoa_c4_PhaN_3S1_3S4_giatri1');
  assert.equal(Q.exName(6, 'C', 4, 'i', 3), '08_c_3_dactinhhoa_c3_Phac_3S1_4S4_giatri3'); // phiếu: "Phac_3S1_4S4"
  assert.equal(Q.rtName(6, 'A', 2, 2), '08_e_3_tysobien_e_6cuon_PhaA_tyso_cuon2_S1S2');
  assert.equal(Q.rtName(6, 'A', 2, 2, true), '08_e_3_tysobien_e_6cuon_PhaA_saiso_cuon2_S1S2');
  assert.equal(Q.rtName(5, '', 1, 4), '08_e_2_tysobien_e_5cuon_Dauphandong_cuon1_S1S4');
  assert.equal(Q.dcName(5, 'C', 5, 2), '08_f_2_dientro1chieu_f_5cuon_PhaC_cuon5_5S1S2');
  assert.equal(Q.dcName(6, 'A', 6, 2), '08_f_3_dientro1chieu_f_6cuon_PhaA_cuon6_5S1S2');
  assert.equal(Q.dcName(6, '', 6, 2), '08_f_3_dientro1chieu_f_6cuon_Dauphandong_cuon6_5S1S1');
  assert.equal(Q.dcName(7, 'B', 6, 2), '08_f_4_dientro1chieu_f_6cuon_PhaB_cuon6_4S1S2'); // bảng 7 cuộn mang chữ "6cuon"
  assert.equal(Q.dcName(7, '', 7, 2), '08_f_4_dientro1chieu_f_7cuon_Dauphandong_cuon7_7S1S2');
});

test('KH QLTN: 3 pha, 4 cuộn — đầu phiếu, trang 1, cách điện + quy đổi, sứ, R một chiều, trở kháng, BCT', () => {
  const C = ctx();
  const { state, res, schema } = make(C, {}, {
    'ir.t': '52', 'kh.ir.w.r15': '12300', 'kh.ir.w.r60': '16200', 'kh.ir.w.u': '5000',
    'b.t': '41', 'b.btype': 'OIP', 'kh.b.serial.N': 'S-N1', 'kh.b.tgd1.N': '0,187', 'kh.b.c1.N': '269',
    'dcr.t': '50', 'kh.dcr.m.A': '5439,9', 'kh.dcr.m.B': '5408,1', 'kh.dcr.m.C': '5421,6',
    'kh.imp.z.A': '3708', 'kh.imp.z.B': '3707,9', 'kh.imp.z.C': '3711',
    'bct.t_ir': '41', 'bct.ir.w2.C': '> 10000', 'bct.ratio.w1s4.B': '1999,5',
    'bct.ex.N.w3u.p2': '150', 'bct.dcr.w4s2.A': '3,2',
  });
  const list = C.KhQltn.values(state, res, schema), m = byName(list);
  assert.deepEqual([...list.skipped], []);
  assert.equal(m['#formDlg:txtWt_input'], '31.5');
  assert.ok(m['#formDlg:txtResult']);
  assert.equal(m[F('01_kiemtrabenngoai')], 'Bình thường.');
  assert.equal(m[F('00_hmtn_Cell2_1')], true);
  assert.equal(m[F('02_Nhietdo')], '52');
  assert.equal(m[F('02_dodientrocachdien_R60_abcn_vo')], '16200');
  assert.equal(m[F('02_dodientrocachdien_Doituongdo1')], '(A,B,C,N) – Vỏ');
  assert.equal(m[F('02_QuydoiK')], '3.672');
  assert.equal(m[F('03_trisotgd_PhaN_sochetao')], 'S-N1');
  assert.equal(m[F('03_trisotgd_PhaN_loi_tgd')], '0.187');
  assert.equal(m[F('03_trisotgd_dienapdo_loi_tgd')], '10');
  assert.equal(m[F('03_trisotgd_sododo_loi_tgd')], 'UST');
  assert.equal(m[F('03_chonloaisu')], 'OIP');
  assert.equal(m[F('05_dientro1chieu_AN_dt1chieu')], '5439.9');
  assert.equal(m[F('05_dientro1chieu_DeltaRabc_dt1chieu')], '0.586');
  assert.equal(m[F('06_dotrokhang_BN_trokhang')], '3707.9');
  assert.equal(m[F('08_b_1_dodientro_4cuonnhithu_PhaC_cuonthucap2')], '10000'); // "> 10000" → số
  assert.equal(m[F('08_e_1_tysobien_e_4cuon_PhaB_tyso_cuon1_S1S4')], '1999.5');
  assert.equal(m[F('08_e_1_tysobien_e_4cuon_Dauphandong_cuon1_S1S4')], 'S1-S4');
  assert.equal(m[F('08_c_1_dactinhhoa_a_PhaN_UI3_giatri2')], '150');
  assert.equal(m[F('08_f_1_dientro1chieu_f_4cuon_PhaA_cuon4_4S1S2')], '3.2');
  assert.equal(m[F('08_f_1_dientro1chieu_f_4cuon_Dauphandong_cuon4_4S1S2')], '4S1-4S2');
  assert.ok(!(F('04_trisotgd_tgd_abcn_vo') in m)); // hạng mục chưa có số liệu → không điền
});

test('KH QLTN: kháng 3 pha rời (pha B) chỉ điền cột B và N', () => {
  const C = ctx();
  const { state, res, schema } = make(C, { unit: 'B', bctCores: '5' }, {
    'dcr.t': '30', 'kh.dcr.m.A': '1', 'kh.dcr.m.B': '5408,1', 'kh.imp.z.B': '3707,9', 'kh.imp.z.A': '3700',
    'bct.t_ir': '30', 'bct.ir.w1.B': '2000', 'bct.ir.w1.N': '2100',
  });
  const m = byName(C.KhQltn.values(state, res, schema));
  assert.equal(m[F('05_dientro1chieu_BN_dt1chieu')], '5408.1');
  assert.ok(!(F('05_dientro1chieu_AN_dt1chieu') in m));
  assert.ok(!(F('06_dotrokhang_AN_trokhang') in m));
  assert.equal(m[F('08_b_2_dodientro_5cuonnhithu_PhaB_cuonthucap1')], '2000');
  assert.equal(m[F('08_b_2_dodientro_5cuonnhithu_PhaN_cuonthucap1')], '2100');
});

test('KH QLTN: BCT 7 cuộn — ô sai số cuộn 1 S1-S4 pha A, B trùng tên trên phiếu → không điền, báo nhập tay', () => {
  const C = ctx();
  const { state, res, schema } = make(C, { bctCores: '7' }, {
    'bct.ratio.w1s4.A': '2000', 'bct.ratio.w1s4.B': '2001', 'bct.ratio.w1s4.C': '2002',
    'bct.ratio.w1s4.Ae': '0,1', 'bct.ratio.w1s4.Be': '0,2', 'bct.ratio.w1s4.Ce': '0,3',
  });
  const list = C.KhQltn.values(state, res, schema), m = byName(list);
  assert.equal(m[F('08_e_4_tysobien_e_7cuon_PhaA_tyso_cuon1_S1S4')], '2000');
  assert.ok(!(F('08_e_4_tysobien_e_7cuon_PhaA_saiso_cuon1_S1S4') in m));
  assert.ok(!(F('08_e_4_tysobien_e_7cuon_PhaB_saiso_cuon1_S1S4') in m));
  assert.equal(m[F('08_e_4_tysobien_e_7cuon_PhaC_saiso_cuon1_S1S4')], '0.3');
  assert.equal(list.skipped.length, 2);
  assert.match(list.skipped[0], /pha A = 0\.1 %.*nhập tay/);
});
