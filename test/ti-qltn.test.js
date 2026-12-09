// TI: ánh xạ biên bản sang phiếu QLTN "Thí nghiệm biến dòng điện" (mã ô LAB_BIEN_DONG_DIEN_…). Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TI } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TI));
function make(C, cfgExtra, v) {
  const T = C.EquipmentTypes.get('TI');
  const cfg = T.normalizeCfg(Object.assign(T.defaultCfg(), cfgExtra));
  const schema = T.buildSchema(cfg);
  const state = { type: 'TI', cfg, v: Object.assign({ 'meta.ambT': '31,5', 'meta.hum': '70', 'visual.text': 'Bình thường' }, v), att: {}, sum: { tick: {}, ev: {} } };
  const res = C.TiEvaluate.evaluate(state, null, schema);
  return { state, schema, res };
}
const byName = list => Object.fromEntries([...list].map(x => [x.name, x.value]));

test('TI QLTN: tên ô theo bảng số cuộn (bảng 4 và 7 cuộn đặt theo vị trí ô)', () => {
  const Q = ctx().TiQltn;
  assert.equal(Q.blockOf(2), 3);
  assert.equal(Q.irName(3, 0, 'B'), '04_dodientro_3cuonnhithu_PhaB_cuonsocap');
  assert.equal(Q.irName(4, 2, 'C'), '05_Bddc4_Cell3_3');
  assert.equal(Q.irName(7, 7, 'A'), '32_Bddc7_Cell8_1');
  assert.equal(Q.exName(3, 'A', 1, 'tap'), '13_dactinhhoa_a_PhaA_1S1_1S4');
  assert.equal(Q.exName(4, 'B', 2, 'i', 3), '14_dactinhhoa_cuon4_PhaB_2S1_2S4_giatri3');
  assert.equal(Q.exName(7, 'C', 7, 'u', 1), '33_PhaC_Cell12_1');
  assert.equal(Q.exName(7, 'C', 7, 'tap'), '33_PhaC_Cell13_0');
  assert.equal(Q.rtName(5, 2, 3, 'Ae'), '22_tysobien_5cuon_PhaA_saiso_cuon2_S1S3');
  assert.equal(Q.rtName(6, 1, 2, 'tap'), '23_tysobien_6cuon_Dauphandong_saiso_cuon1_S1S2');
  assert.equal(Q.dcName(8, 8, 6, 'C'), '30_dientro1chieu_8cuon_PhaC_cuon8_S1S6');
  assert.equal(Q.dcName(7, 1, 2, 'tap'), '35_Bddc7_Cell1_1'); // hàng đầu cuộn: lệch 1 ô
  assert.equal(Q.dcName(7, 2, 2, 'A'), '35_Bddc7_Cell6_2');
  assert.equal(Q.dcName(7, 2, 3, 'A'), '35_Bddc7_Cell7_1');
});

test('TI QLTN: điền đầu phiếu, trang 1, cách điện, từ hóa 3 điểm, tỷ số + sai số, R một chiều @75 °C, cao áp (phút)', () => {
  const C = ctx();
  const { state, schema, res } = make(C, { cores: 2, taps: { w1: '2,3', w2: '2' } }, {
    'ir.t': '30', 'ti.ir.p.A': '> 10000', 'ti.ir.w2.C': '5000',
    'tgd.t': '28', 'tgd.s1.A.tgd': '0,25', 'tgd.s1.A.d': 'GST',
    'ti.ex.B.w1u.p1': '100', 'ti.ex.B.w1i.p1': '1,5', 'ti.ex.B.w1u.p4': '420',
    'pol.text': 'P1+, S1+',
    'ti.ratio.w1s3.n': '1200/1', 'ti.ratio.w1s3.A': '1198,8',
    'dcr.t': '35', 'ti.dcr.w2s2.B': '2,7',
    'hv.meas.A.u': '3', 'hv.meas.A.t': '60', 'hv.meas.A.res': 'Đạt',
  });
  const Q = C.TiQltn;
  assert.ok(Q.supports(schema));
  const list = Q.values(state, res, schema), w = byName(list), P = s => `LAB_BIEN_DONG_DIEN_${s}`;
  assert.equal(w['#formDlg:txtWt_input'], '31.5');
  assert.ok(w['#formDlg:txtResult']);
  assert.equal(w[P('01_1_1')], true);
  assert.equal(w[P('02_kiemtrabenngoai')], 'Bình thường');
  assert.equal(w[P('03_1_nhietdo')], '30');
  assert.equal(w[P('04_dodientro_3cuonnhithu_PhaA_cuonsocap')], '10000');
  assert.equal(w[P('04_dodientro_3cuonnhithu_PhaC_cuonthucap2')], '5000');
  assert.equal(w[P('10_sodo1_tgd_PhaA')], '0.25');
  assert.equal(w[P('10_sodo1_sododo_PhaA')], 'GST');
  assert.equal(w[P('13_dactinhhoa_a_PhaB_1S1_1S4')], '1S1-1S3', 'đầu đo theo đầu cuối của cuộn');
  assert.equal(w[P('13_dactinhhoa_a_PhaB_UI1_giatri1')], '100');
  assert.equal(w[P('13_dactinhhoa_a_PhaB_1S1_1S4_giatri1')], '1.5');
  assert.ok(!Object.values(w).includes('420'), 'điểm khuỷu không có ô trên phiếu');
  assert.equal(w['LAB_CAP_LUC_18_kyhieucuctinh'], 'P1+, S1+');
  assert.equal(w[P('20_tysobien_3cuon_PhaA_tyso_cuon1_S1S3')], '1198.8');
  assert.equal(w[P('20_tysobien_3cuon_PhaA_saiso_cuon1_S1S3')], '0.1'); // IEC: 1200 / 1198,8 − 1
  assert.equal(w[P('20_tysobien_3cuon_Dauphandong_cuon1_S1S3')], '1S1-1S3');
  assert.equal(w[P('26_dientro1chieu_3cuon_PhaB_cuon2_S1S2')], String(+(2.7 * 310 / 270).toFixed(3)));
  assert.equal(w[P('25_Nhietdo')], '35');
  assert.equal(w[P('31_thinghiemdienthe_tgthu_PhaA')], '1');
  assert.equal(w[P('31_thinghiemdienthe_ketqua_PhaA')], 'Đạt');
  assert.equal(new Set(list.map(x => x.name)).size, list.length, 'tên ô không trùng');
  const g = Q.groups(list, schema).map(x => x.id).join();
  assert.equal(g, 'head,visual,ir,tgd,ex,pol,ratio,dcr,hv');
  const pl = Q.payload(state, res, schema, [P('25_Nhietdo')]);
  assert.equal(pl.mark, 'SITETEST-QLTN');
  assert.equal(Object.keys(pl.values).length, 1);
});

test('TI QLTN: 7 cuộn dùng bảng theo vị trí ô; đầu S7 trở lên báo không có ô; hạng mục không thực hiện bỏ qua', () => {
  const C = ctx();
  const { state, schema, res } = make(C, { cores: 7, taps: { w7: '2-7' }, skip: { ir: true } }, {
    'ir.t': '30', 'ti.ir.p.A': '9000', 'ti.dcr.w7s7.A': '1', 'ti.dcr.w2s2.A': '1,2346',
  });
  const list = C.TiQltn.values(state, res, schema), w = byName(list);
  assert.ok(!Object.keys(w).some(k => /_0[3-8]_|_32_/.test(k)), 'mục 2 không thực hiện');
  assert.equal(w['LAB_BIEN_DONG_DIEN_35_Bddc7_Cell6_2'], '1.235', 'chưa có nhiệt độ: ghi giá trị đo, 3 chữ số thập phân');
  assert.equal(w['LAB_BIEN_DONG_DIEN_35_Bddc7_Cell6_1'], '2S1-2S2');
  assert.ok(list.skipped.some(s => /7S1-7S7/.test(s)));
});
