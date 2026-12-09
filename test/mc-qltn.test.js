// MC: ánh xạ biên bản sang phiếu QLTN "Thí nghiệm máy cắt SF6" (mã ô LAB_MAY_CAT_SF6_…). Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, MC } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], MC));
function make(C, cfgExtra, v) {
  const T = C.EquipmentTypes.get('MC');
  const cfg = T.normalizeCfg(Object.assign({}, cfgExtra));
  const schema = T.buildSchema(cfg);
  const state = { type: 'MC', cfg, v: Object.assign({ 'meta.ambT': '28,5', 'meta.hum': '75', 'visual.text': 'Bình thường.', 'visual.eval': 'Đạt' }, v),
    att: {}, sum: { tick: {}, ev: {} } };
  const res = T.evaluate(state, null, schema, {});
  return { state, schema, res };
}
const byName = list => Object.fromEntries([...list].map(x => [x.name, x.value]));
const F = s => `LAB_MAY_CAT_SF6_${s}`;

test('MC QLTN: tên ô theo số chỗ cắt và số bộ truyền động', () => {
  const Q = ctx().McQltn;
  assert.equal(Q.irName(1, '1', 'main', 'B'), '02_1_a_Mc3p1_Cell1_3');
  assert.equal(Q.irName(1, '1', 'trip1', 'A'), '02_1_a_Mc3p1_Cell5_2');
  assert.equal(Q.irName(1, '1', 'trip1', 'B'), null);
  assert.equal(Q.irName(1, '3', 'motor', 'C'), '02_1_b_Mc3p3_Cell7_4');
  assert.equal(Q.irName(1, '3x2', 'close', 'A', 0, 2), null);
  assert.equal(Q.irName(2, '3', 'open', 'B', 2), '02_2_2tiepdiem_giuatiepdiemMC_phaB2');
  assert.equal(Q.irName(3, '3', 'ctrl', 'u'), '02_3_3tiepdiem_machdieukhien_dienapdo');
  assert.equal(Q.irName(4, '3x2', 'trip2', 'C', 0, 2), '02_4_4tiepdiem_cuoncat2_phaC2');
  assert.equal(Q.irName(2, '3x2', 'trip2', 'C', 0, 2), null);
  assert.equal(Q.coilName('1', 'trip2', 'ABC'), '03_1_3pha1bo_phaA_cuoncat2');
  assert.equal(Q.coilName('3', 'close', 'B'), '03_2_3pha3bo_phaB_cuondong');
  assert.equal(Q.coilName('3x2', 'trip1', 'C', 2), '03_3_3pha3bo_1pha_PhaC2_cuoncat1');
  assert.equal(Q.motorName('1', 't', 'ABC'), '04_1_3pha1bo_PhaA_thoigian');
  assert.equal(Q.motorName('3', 'i', 'B'), '04_2_3pha3bo_PhaB_dong');
  assert.equal(Q.timeName(1, 'B', 1, 'dead'), '05_1_1tiepdiem_1pha_PhaB_tgngungtx3s_CO');
  assert.equal(Q.timeName(1, 'B', 1, 'pir'), null);
  assert.equal(Q.timeName(4, 'C', 3, 'pir'), '05_4_4tiepdiem_1pha_PhaC3_tgdtdong');
  assert.equal(Q.syncName(1, 'ph', 'c'), '05_1_1tiepdiem_1pha_PhaA_dong');
  assert.equal(Q.syncName(1, 'in', 'c', 'A'), null);
  assert.equal(Q.syncName(2, 'in', 'o2', 'B'), '05_2_2tiepdiem_1pha_PhaB1_1phacuoncat2');
  assert.equal(Q.syncName(3, 'ph', 'o1'), '05_3_3tiepdiem_1pha_PhaA1_cacphacuoncat1');
  assert.equal(Q.syncName(3, 'ph', 'pir'), null);
  assert.equal(Q.sf6Name('1', 'lv2'), '07_1_3pha1bo_PhaA_tdal2');
  assert.equal(Q.sf6Name('3', 'lv1', 'B'), '07_2_3pha3bo_PhaB_tphfC1');
});

test('MC QLTN: 1 chỗ cắt, 1 bộ truyền động — đầu phiếu, trang 1, thao tác, cách điện, cuộn, thời gian, SF6', () => {
  const C = ctx();
  const { state, schema, res } = make(C, { drives: '1', pir: '1' }, {
    'mc.op.man.eval': 'Đạt', 'mc.op.close.u': '70', 'mc.op.close.eval': 'Đạt', 'mc.op.open.u': '75', 'mc.op.open.eval': 'Đạt',
    'mc.ir.main.A': '200000', 'mc.ir.main.B': '>10000', 'mc.ir.open1.C': '150000', 'mc.ir.ctrl.B': '50', 'mc.ir.trip1.A': '80',
    'mc.coil.close.ABC': '45,2', 'mc.motor.r.ABC': '1,8',
    'mc.t.A1.rc': '38', 'mc.t.A1.o1': '21,5', 'mc.t.A1.pir': '9', 'mc.t.B1.c': '55',
    'mc.sf6.p.B': '6,1', 'mc.sf6.ppm.A': '120',
  });
  assert.equal(C.McQltn.supports(schema), true);
  const list = C.McQltn.values(state, res, schema);
  const m = byName(list);
  assert.equal(m['#formDlg:txtWt_input'], '28.5');
  assert.equal(m['#formDlg:txtWh_input'], '75');
  assert.ok(m['#formDlg:txtResult']);
  assert.equal(m[F('00_1_1')], true);
  assert.equal(m[F('00_2_1')], true);
  assert.equal(m[F('01_kiemtrabenngoai')], 'Bình thường.');
  assert.equal(m[F('01_ThaoTacDongMo_Tay3Lan_DanhGia_02_03')], 'Đạt');
  assert.equal(m[F('01_DienAp_70UDK_DanhGia_03_02')], '70');
  assert.equal(m[F('01_DienAp_75UDK_DanhGia_03_03')], 'Đạt');
  assert.equal(m[F('02_1_a_Mc3p1_Cell1_1')], '5000');
  assert.equal(m[F('02_1_a_Mc3p1_Cell1_2')], '200000');
  assert.equal(m[F('02_1_a_Mc3p1_Cell1_3')], '10000');
  assert.equal(m[F('02_1_a_Mc3p1_Cell2_4')], '150000');
  assert.equal(m[F('02_1_a_Mc3p1_Cell3_1')], '500');
  assert.equal(m[F('02_1_a_Mc3p1_Cell3_2')], '50');            // 1 bộ: một ô chung, lấy pha có số
  assert.equal(m[F('02_1_a_Mc3p1_Cell5_2')], '80');
  assert.equal(m[F('03_1_3pha1bo_phaA_cuondong')], '45.2');
  assert.equal(m[F('04_1_3pha1bo_PhaA_dientro')], '1.8');
  assert.equal(m[F('05_1_1tiepdiem_1pha_PhaA_dientrotx')], '38');
  assert.equal(m[F('05_1_1tiepdiem_1pha_PhaA_tgcatcuon1')], '21.5');
  assert.equal(m[F('05_1_1tiepdiem_1pha_PhaB_tgdong')], '55');
  assert.equal(m[F('07_1_3pha1bo_PhaA_apluc')], '6.1');
  assert.equal(m[F('07_1_3pha1bo_PhaA_doamppm')], '120');
  assert.ok(list.skipped.some(s => /A1: 9$/.test(s)), list.skipped.join(' | '));  // PIR 1 chỗ cắt: phiếu không có ô
  assert.ok(!Object.keys(m).some(k => /undefined|null/.test(k)));
  const g = C.McQltn.groups(list, schema).map(x => x.id).join();
  assert.equal(g, 'head,visual,ir,coil,motor,timing,sf6');
});

test('MC QLTN: 4 chỗ cắt, hai trụ, PIR, tụ, thủy lực — cuộn trụ 2, đồng thời, hạng mục bỏ', () => {
  const C = ctx();
  const { state, schema, res } = make(C, { breaks: '4', drives: '3x2', pir: '1', gradCap: '1', mech: 'hydraulic', skip: { aux: true } }, {
    'mc.ir.open3.B': '90000', 'mc.ir.trip1_p2.C': '200', 'mc.ir.trip1_p1.C': '300',
    'mc.coil.close_p2.A': '60', 'mc.t.C4.pir': '8,5', 'mc.t.A2.co': '30',
    'mc.syncp.o1.B': '1,2', 'mc.synca.c.v': '2',
    'mc.aux.r1.clamp': 'X1', 'mc.aux.r1.r': '0,3',
    'mc.cap.c2.A': '1650', 'mc.hyd.loss.A': '20/15', 'mc.hyd.fill.B': '180',
  });
  const list = C.McQltn.values(state, res, schema);
  const m = byName(list);
  assert.equal(m[F('02_4_4tiepdiem_giuatiepdiemMC_phaB3')], '90000');
  assert.equal(m[F('02_4_4tiepdiem_cuoncat1_phaC2')], '200');
  assert.equal(m[F('02_4_4tiepdiem_cuoncat1_phaC')], '300');
  assert.equal(m[F('02_4_4tiepdiem_cuoncat1_dienapdo')], '500');
  assert.equal(m[F('03_3_3pha3bo_1pha_PhaA2_cuondong')], '60');
  assert.equal(m[F('05_4_4tiepdiem_1pha_PhaC4_tgdtdong')], '8.5');
  assert.equal(m[F('05_4_4tiepdiem_1pha_PhaA2_tgtx')], '30');
  assert.equal(m[F('05_4_4tiepdiem_1pha_PhaB1_1phacuoncat1')], '1.2');
  assert.equal(m[F('05_4_4tiepdiem_1pha_PhaA1_cacphadong')], '2');
  assert.equal(m[F('08_diendungtuphanap_PhaA_2')], '1650');
  assert.equal(m[F('10_apluc_thuyluc_PhaB_tgapluc')], '180');
  assert.equal(m[F('06_Dodientro_hangkep_1')], undefined);     // tiếp điểm phụ: không thực hiện
  assert.equal(m[F('00_6_1')], undefined);
  assert.ok(list.skipped.some(s => /20\/15/.test(s)));        // ∆P/t ghi chữ: nhập tay
  // payload: chọn một phần
  const p = C.McQltn.payload(state, res, schema, [F('08_diendungtuphanap_PhaA_2')]);
  assert.equal(p.form, 'LAB_MAY_CAT_SF6');
  assert.equal(JSON.stringify(p.values), JSON.stringify({ [F('08_diendungtuphanap_PhaA_2')]: '1650' }));
});

test('MC QLTN: tiếp điểm phụ quá 12 dòng ghi vào danh sách nhập tay; đăng ký QltnForms', () => {
  const C = ctx();
  const v = {};
  for (let i = 1; i <= 14; i++) { v[`mc.aux.r${i}.clamp`] = `X${i}`; v[`mc.aux.r${i}.r`] = '0,2'; }
  const { state, schema, res } = make(C, { auxRows: 14 }, v);
  const list = C.McQltn.values(state, res, schema);
  const m = byName(list);
  assert.equal(m[F('06_Dodientro_hangkep_12')], 'X12');
  assert.equal(m[F('06_Dodientro_dientro_12')], '0,2');
  assert.equal(list.skipped.filter(s => /^6\./.test(s)).length, 2);
  assert.equal(C.QltnForms.MC, C.McQltn);
  assert.equal(C.EquipmentTypes.get('MC').features.qltn, true);
});

test('MC QLTN: cao áp mục 9 — hàng sơ cấp–đất và hàng giữa 2 tiếp điểm mở', () => {
  const C = ctx();
  const { state, schema, res } = make(C, { drives: '3' }, {
    'meta.serial': 'SN-A1', 'hv.u': '28', 'hv.eval': 'Đạt', 'hv.ou': '32', 'hv.oeval': 'Đạt',
  });
  const list = C.McQltn.values(state, res, schema);
  const m = byName(list);
  assert.equal(m[F('09_dienapxoaychieu_Dienapdo_dandiensc')], '28');
  assert.equal(m[F('09_dienapxoaychieu_Dienapdo_2tiepdiemmo')], '32');
  assert.equal(m[F('09_dienapxoaychieu_Tgthu_2tiepdiemmo')], '60');
  ['A_03_04', 'B_03_05', 'C_03_06'].forEach(s => assert.equal(m[F(`09_2TiepDiem_TrangThaiMo_Pha${s}`)], 'Đạt'));
  const items = res.findings.filter(x => x.sec === 'hv');
  assert.equal(items.length, 2);
  assert.ok(items.some(x => /tiếp điểm/.test(x.loc) && x.status === 'pass'));
  const rows = C.McRows.fieldRows(state, res, schema).rows.filter(r => r.item === 'MC_HV' && r.config === 'OPEN');
  assert.equal(rows.map(r => r.param).sort().join(), 'EVAL,U');
});
