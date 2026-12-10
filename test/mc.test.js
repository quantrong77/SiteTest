// C107 GĐ 4: gói Máy cắt SF6 (MC) — biểu mẫu theo cấu hình, đánh giá theo QĐ 1901 Điều 12 (Bảng 19, 20), dòng CSDL, xuất BBTN.
// Số liệu giả (số chế tạo, giá trị đo), không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, MC } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], MC));
function setup(v = {}, cfg = {}) {
  const c = ctx();
  const T = c.EquipmentTypes.get('MC');
  const state = { type: 'MC', cfg: T.normalizeCfg(Object.assign({}, cfg)), sum: { tick: {}, ev: {} }, att: {}, v: Object.assign({
    'meta.serial': 'MC-X1', 'meta.date': '2026-10-15', 'meta.reason': 'Định kỳ 3 năm', 'visual.text': 'Bình thường', 'visual.eval': 'Đạt',
  }, v) };
  const schema = T.buildSchema(state.cfg);
  const res = () => T.evaluate(state, null, schema, {});
  return { c, T, state, schema, res };
}
const num = x => +String(x).replace(',', '.');
const findAll = (r, re) => r.findings.filter(f => re.test(f.item));

test('Đăng ký MC: ma trận hạng mục Bảng 19 mục II (PDF gốc trang 35–36), mở trên trang chính', () => {
  const { c, T, schema } = setup();
  const E = c.EquipmentTypes;
  assert.equal(E.ready('MC'), true);
  assert.equal(T.groupKind, 'SET_3P');
  assert.equal([...E.itemsFor('MC', 'SAT')].join(), 'visual,ir,coil,motor,timing,aux,sf6,cap,hyd');
  assert.equal([...E.itemsFor('MC', 'P1')].join(), '');
  assert.equal([...E.itemsFor('MC', 'P3')].join(), 'visual,ir,coil,motor,timing,sf6,cap,hyd');
  assert.equal([...E.itemsFor('MC', 'P6')].join(), 'visual,aux,sf6');
  // mặc định: 1 chỗ cắt, lò xo, không tụ phân áp → không có mục 8, 10
  assert.equal(schema.sections.map(s => s.no).join(), '1,2,3,4,5,6,7,9');
  assert.ok(T.criteriaKeys.includes('MC_SYNC_C_PH'));
  assert.ok(E.catalog().find(x => x.code === 'MC').ready);
});

test('Biểu mẫu: chỗ cắt, hai trụ truyền động, 1 cuộn cắt, PIR, tụ phân áp, thủy lực', () => {
  const { T, c } = setup();
  const S = c.McSchema;
  const s4 = T.buildSchema(T.normalizeCfg({ breaks: '4', drives: '3x2', pir: '1', gradCap: '1', mech: 'hydraulic' }));
  const g = id => c.Common.findGrid(s4, id);
  assert.equal(g('mc.t').rows.map(r => r.k).join(), 'A1,A2,A3,A4,B1,B2,B3,B4,C1,C2,C3,C4');
  assert.equal(g('mc.t').cols.map(x => x.k).join(), 'rc,o1,o2,c,pir,co,dead');
  assert.equal(g('mc.ir').rows.filter(r => /^open/.test(r.k)).length, 4);
  assert.equal(g('mc.coil').rows.map(r => r.k).join(), 'close_p1,close_p2,trip1_p1,trip1_p2,trip2_p1,trip2_p2');
  assert.equal(g('mc.syncp').rows.map(r => r.k).join(), 'o1,o2,c,pir');
  assert.equal(g('mc.cap').rows.length, 4);
  assert.equal(s4.sections.map(s => s.no).join(), '1,2,3,4,5,6,7,8,9,10');
  const s1 = T.buildSchema(T.normalizeCfg({ drives: '1', trips: '1' })); // trips cũ '1' vẫn ra 2 cuộn cắt
  assert.equal(c.Common.findGrid(s1, 'mc.coil').cols.map(x => x.k).join(), 'ABC');
  assert.equal(c.Common.findGrid(s1, 'mc.coil').rows.map(r => r.k).join(), 'close,trip1,trip2');
  assert.equal(c.Common.findGrid(s1, 'mc.syncp'), null);   // 1 chỗ cắt: không có độ không đồng thời trong pha
  assert.equal(S.clampBreaks(9), 4);
  assert.equal(T.normalizeCfg({ drives: 'x', auxType: 'z' }).drives, '3');
});

test('Đánh giá: cách điện sơ cấp ≥1000 MΩ, mạch điều khiển ≥2 MΩ; giữa tiếp điểm chỉ ghi nhận', () => {
  const { res } = setup({ 'mc.ir.main.A': '200000', 'mc.ir.main.B': '800', 'mc.ir.open1.A': '50', 'mc.ir.ctrl.B': '1,5', 'mc.ir.trip1.C': '>1000' });
  const r = res();
  const st = item => findAll(r, item).map(f => f.status).join();
  assert.equal(st(/sơ cấp – đất/), 'pass,fail');
  assert.equal(st(/giữa các tiếp điểm/), 'info');
  assert.equal(st(/mạch điều khiển/), 'fail');
  assert.equal(st(/cuộn cắt 1/), 'pass');
  assert.equal(r.sec.ir.text, 'Không đạt');
});

test('Thời gian MC 2 chỗ cắt: độ không đồng thời tự tính (Bảng 20), R tiếp xúc lệch giữa các pha', () => {
  const v = {};
  const T = { A1: [28.2, 21.8, 62.4], A2: [27, 21.6, 62.5], B1: [27.1, 21.5, 63.7], B2: [28, 21.4, 63.1], C1: [27.7, 24.5, 63], C2: [45, 21.6, 63.3] };
  Object.entries(T).forEach(([k, [rc, o1, cl]]) => { v[`mc.t.${k}.rc`] = String(rc); v[`mc.t.${k}.o1`] = String(o1); v[`mc.t.${k}.c`] = String(cl); });
  const { res } = setup(v, { breaks: 2 });
  const r = res();
  // trong pha C: cắt 24,5 − 21,6 = 2,9 > 2,5 ms → không đạt; giữa các pha: cắt 24,5 − 21,4 = 3,1 ≤ 3,3; đóng 63,7 − 62,4 = 1,3 ≤ 5
  assert.equal(num(r.calc['mc.syncp.o1.C']), 2.9);
  assert.equal(num(r.calc['mc.synca.o1.v']), 3.1);
  assert.equal(num(r.calc['mc.synca.c.v']), 1.3);
  const inC = r.findings.find(f => /trong pha — cắt/.test(f.item) && f.loc === 'Pha C');
  assert.equal(inC.status, 'fail');
  assert.match(inC.limit, /2,5 ms/);
  assert.equal(r.findings.find(f => /giữa các pha — cắt/.test(f.item)).status, 'pass');
  // R tiếp xúc chỗ cắt 2: (45 − 27) / 27 = 66,7 % > 50 %
  assert.equal(num(r.calc['mc.t.rcdev2']), 66.7);
  assert.equal(findAll(r, /R tiếp xúc — lệch/).map(f => f.status).join(), 'pass,fail');
  // thời gian chưa có giới hạn NSX: chỉ ghi nhận
  assert.equal(findAll(r, /^Thời gian đóng$/)[0].status, 'info');
  // ô nhập tay ưu tiên hơn giá trị tự tính
  const { res: res2 } = setup(Object.assign({}, v, { 'mc.syncp.o1.C': '0,4' }), { breaks: 2 });
  assert.equal(res2().findings.find(f => /trong pha — cắt/.test(f.item) && f.loc === 'Pha C').status, 'pass');
});

test('Giới hạn NSX: nhập cho thiết bị → tiêu chuẩn theo hãng; PIR theo Bảng 20', () => {
  const { res, c } = setup({ 'meta.manuf': 'Hãng Thử', 'mc.t.A1.o1': '19', 'mc.t.B1.o1': '26', 'mc.t.A1.c': '62', 'mc.coil.close.A': '150',
    'mc.synca.pir.v': '8', 'mc.synca.c.v': '6' }, { pir: '1', mk: { toMax: '25' } });
  let r = res();
  assert.equal(findAll(r, /^Thời gian cắt cuộn 1$/).map(f => f.status).join(), 'pass,fail');
  assert.equal(findAll(r, /^Thời gian đóng$/)[0].status, 'info');
  assert.equal(r.findings.find(f => /giữa các pha — tiếp điểm điện trở/.test(f.item)).status, 'pass'); // 8 ≤ 10
  assert.equal(r.findings.find(f => /giữa các pha — đóng/.test(f.item)).status, 'fail');                // 6 > 5
  c.MakerCriteria.setRows([{ class_code: 'MC', maker: 'Hãng Thử', key: 'T_CLOSE_MAX', value: 60 }, { class_code: 'MC', maker: 'Hãng Thử', key: 'COIL_R_MAX', value: 160 }], 'db');
  r = res();
  const cl = findAll(r, /^Thời gian đóng$/)[0];
  assert.equal(cl.status, 'fail');
  assert.match(cl.limit, /tiêu chuẩn theo hãng: Hãng Thử/);
  assert.equal(findAll(r, /R một chiều cuộn đóng/)[0].status, 'pass');
});

test('Thao tác điện áp thấp, tiếp điểm phụ, khí SF6 (MC mới / đã vận hành), tụ phân áp', () => {
  const v = {
    'mc.op.man.eval': 'Đạt', 'mc.op.close.u': '75', 'mc.op.close.eval': 'Đạt', 'mc.op.open.u': '80', 'mc.op.open.eval': 'Đạt',
    'mc.aux.r1.clamp': 'X1: 111-112', 'mc.aux.r1.ab': 'b', 'mc.aux.r1.r': '0,3/0,3/0,5', 'mc.aux.r2.r': '60',
    'mc.sf6.ppm.A': '105', 'mc.sf6.ppm.B': '250', 'mc.sf6.pur.A': '98', 'mc.sf6.so2.A': '5', 'mc.sf6.dew.C': '-30',
    'mc.cap.c1.A': '2040,6', 'mc.cap.c2.A': '2186',
  };
  let { res } = setup(Object.assign({ 'cap.cn': '2050', 'cap.tol': '5' }, v), { gradCap: '1', breaks: 2 });
  let r = res();
  const op = r.findings.filter(f => f.sec === 'visual' && /^Thao tác/.test(f.item));
  assert.equal(op.map(f => f.status).join(), 'pass,pass,warn');   // cắt ở 80 % > 70 % (nguồn DC)
  assert.equal(findAll(r, /tiếp điểm phụ/).map(f => f.status).join(), 'pass,fail');
  assert.equal(findAll(r, /Độ ẩm/).map(f => f.status).join(), 'pass,fail');
  assert.equal(findAll(r, /tinh khiết/)[0].status, 'pass');            // định kỳ: > 97 %
  assert.equal(findAll(r, /SO2/)[0].status, 'pass');                    // định kỳ: < 12 ppmv
  assert.equal(findAll(r, /điểm sương/)[0].status, 'pass');
  assert.equal(findAll(r, /tụ phân áp/).map(f => f.status).join(), 'pass,fail');
  ({ res } = setup(Object.assign({ 'meta.reason': 'Sau lắp đặt', 'op.src': 'AC' }, v), { gradCap: '1', breaks: 2 }));
  r = res();
  assert.equal(findAll(r, /tinh khiết/)[0].status, 'fail');            // MC mới: > 98,5 %
  assert.equal(findAll(r, /SO2/)[0].status, 'fail');                    // MC mới: < 2 ppmv
  assert.equal(r.findings.filter(f => /^Thao tác cắt/.test(f.item))[0].status, 'pass'); // nguồn AC: 85 %
  // hạng mục 200 mA: ≤1 Ω
  ({ res } = setup({ 'mc.aux.r1.r': '0,8', 'mc.aux.r2.r': '1,2' }, { auxType: 'B' }));
  assert.equal(findAll(res(), /tiếp điểm phụ/).map(f => f.status).join(), 'pass,fail');
});

test('Dòng CSDL: mã MC_*, chỗ cắt B1..Bn, số chế tạo riêng từng pha, độ không đồng thời tự tính', () => {
  const { T, state, schema, res } = setup({ 'meta.serialB': 'MC-X2', 'mc.t.A1.rc': '28,2', 'mc.t.A2.rc': '27', 'mc.t.B2.o1': '21,4', 'mc.t.A1.o1': '21,8', 'mc.t.A2.o1': '21,6',
    'mc.ir.open2.A': '200000', 'mc.coil.trip2_p2.C': '245', 'mc.sf6.ppm.B': '100', 'mc.aux.r1.clamp': 'X1: 1-2', 'mc.aux.r1.r': '0,3/0,4' },
  { breaks: 2, drives: '3x2' });
  const r = res();
  const out = T.toRows.fieldRows(state, r, schema);
  assert.equal(out.refs.map(x => `${x.serial_no}:${x.phase}`).join(), 'MC-X1:A,MC-X2:B');
  const row = (item, param, config, phase) => out.rows.find(x => x.item === item && x.param === param && x.config === config && x.phase === phase);
  assert.equal(row('MC_RC', 'R', 'B2', 'A').value, 27);
  assert.equal(row('MC_T', 'OPEN1', 'B2', 'B').eq, 'MC|MC-X2');
  assert.equal(row('MC_IR', 'R', 'OPEN-B2', 'A').value, 200000);
  assert.equal(row('MC_COIL', 'R', 'TRIP2-P2', 'C').value, 245);
  assert.equal(row('MC_SF6', 'H2O', '', 'B').unit, 'ppmv');
  assert.equal(row('MC_SYNC', 'OPEN1', 'IN-PHASE', 'A').value, 0.2);
  assert.equal(row('MC_SYNC', 'OPEN1', 'IN-PHASE', 'A').note, 'tự tính');
  const aux = row('MC_AUX', 'R', 'X1: 1-2', '');
  assert.equal(aux.value, null);
  assert.equal(aux.value_text, '0,3/0,4');
  assert.equal(out.session.template_code, 'MC');
  // một số chế tạo chung: máy cắt 3 pha một thiết bị
  const one = setup({ 'mc.t.A1.rc': '30' });
  assert.equal(one.T.toRows.fieldRows(one.state, one.res(), one.schema).refs.map(x => `${x.serial_no}:${x.phase}`).join(), 'MC-X1:');
});

// ---- Xuất BBTN: template giả lập
function fakeTpl() {
  const heads = ['Kiểm tra bên ngoài (Visual inspection):', 'Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):',
    'Đo điện trở 1 chiều cuộn đóng, cuộn cắt (Measurement of DC resistance of close coil, trip coil), (Ω):', 'Kiểm tra động cơ tích năng (Motor testing):',
    'Đo thời gian vận hành và điện trở tiếp xúc mạch chính (Measurement of operating times):', 'Đo điện trở tiếp xúc tiếp điểm phụ (Contact resistance of auxiliary contacts):',
    'Kiểm tra khí SF6 (Gas pressure monitoring densimeter inspection):', 'Đo điện dung tụ phân áp (Capacitance of grading capacitor):',
    'Thí nghiệm điện áp xoay chiều tăng cao tần số công nghiệp (Power frequency withstand voltage):',
    'Kiểm tra đặc tính áp lực làm việc đối với bộ truyền động thủy lực, khí nén:', 'THIẾT BỊ THÍ NGHIỆM (Testing instruments):'];
  const paras = heads.map(text => ({ text }));
  const log = { fields: [], cells: {}, inserted: [] };
  const tpl = {
    tables: [{ textContent: 'BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT SF6' }],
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

test('Xuất BBTN MC 2 chỗ cắt, hai trụ: ô "A1:… A2:…", không đồng thời giữa các pha gộp 3 ô, tụ phân áp', () => {
  const v = { 'meta.project': 'Trạm thử X', 'meta.voltage': '550', 'meta.serialB': 'MC-X2', 'meta.serialC': 'MC-X3', 'ir.t': '30',
    'mc.op.man.eval': 'Đạt', 'mc.op.close.u': '75', 'mc.op.close.eval': 'Đạt',
    'mc.ir.main.A': '200000', 'mc.ir.open1.A': '200000', 'mc.ir.open2.A': '190000', 'mc.ir.close_p1.B': '1000', 'mc.ir.close_p2.B': '900',
    'mc.coil.trip1_p1.A': '244,3', 'mc.coil.trip1_p2.A': '244,7',
    'mc.t.A1.rc': '28,2', 'mc.t.A2.rc': '27', 'mc.t.A1.o1': '21,8', 'mc.t.A2.o1': '21,6', 'mc.t.B1.o1': '21,5', 'mc.t.B2.o1': '21,4', 'mc.t.C1.o1': '21,5', 'mc.t.C2.o1': '21,6',
    'mc.aux.r1.clamp': 'X1: 111-112', 'mc.aux.r1.ab': 'b', 'mc.aux.r1.r': '0,4', 'mc.sf6.p.A': '6,4', 'mc.cap.c1.A': '2040,6' };
  const { T, state, schema, res } = setup(v, { breaks: 2, drives: '3x2', gradCap: '1' });
  const r = res();
  const { tpl, log } = fakeTpl();
  assert.equal(T.report.check(tpl).length, 0);
  T.report.fill(tpl, { state, res: r, schema });
  const field = (rr, cc) => (log.fields.find(f => f.r === rr && f.c === cc) || {}).value;
  assert.equal(field(2, 0), 'Trạm thử X');
  assert.equal(field(4, 2), 'MC-X1 (A), MC-X2 (B), MC-X3 (C)');
  assert.equal(field(6, 0), '550 kV');
  assert.equal(field(8, 0), 'Lò xo, 3 pha 3 bộ truyền động (hai trụ truyền động/1 pha)');
  assert.equal(field(9, 0), 'Định kỳ 3 năm');
  assert.equal(field(9, 2), '15/10/2026');
  assert.equal(log.cells['13,3'], '✓');
  assert.equal(log.cells['19,3'], '✓');   // 8. tụ phân áp
  const vis = blocksOf(log, /^Kiểm tra bên ngoài/);
  assert.equal(vis[0].text, 'Bình thường');
  assert.match(vis[1].rows[1][1], /^Thao tác đóng bằng điện ở điện áp 75%UĐK/);
  const ir = blocksOf(log, /^Đo điện trở cách điện/);
  assert.equal(ir[0].text, 'Máy cắt có 2 tiếp điểm/1 pha.');
  const irT = ir[ir.length - 1];
  assert.equal(irT.rows[1].slice(1).join('|'), '5000|A1:200000 A2:190000||');
  assert.equal(irT.rows[3].slice(2).join('|'), '|B1:1000 B2:900|');
  const coil = blocksOf(log, /^Đo điện trở 1 chiều/);
  assert.equal(coil[coil.length - 1].rows[1].join('|'), 'Cuộn cắt 1 (Trip coil 1)|A1:244,3 A2:244,7||');
  const tm = blocksOf(log, /^Đo thời gian/)[1];
  assert.equal(tm.rows[0].slice(2).join('|'), 'A1:28,2 A2:27||');
  assert.equal(JSON.stringify(tm.rows[0][0]), JSON.stringify({ t: 'Điện trở tiếp xúc (Contact resistance) (µΩ)', span: 2, left: true }));
  const inA = tm.rows.find(x => /trong 1 pha/.test(x[0]) && /cắt 1/.test(x[1]));
  assert.equal(inA.slice(2).join('|'), '0,20|0,10|0,10');
  const ph = tm.rows.find(x => /giữa các pha/.test(x[0]) && /cắt 1/.test(x[1]));
  assert.equal(JSON.stringify(ph[2]), JSON.stringify({ t: '0,40', span: 3 }));
  assert.equal(blocksOf(log, /^Đo điện trở tiếp xúc tiếp điểm phụ/)[0].rows[0].join('|'), 'X1: 111-112|b|0,4');
  assert.equal(blocksOf(log, /^Kiểm tra khí SF6/)[0].rows[0].slice(1).join('|'), '6,4||');
  assert.equal(blocksOf(log, /^Đo điện dung/)[0].rows[0].join('|'), '1 (pF)|2040,6||');
  assert.equal(blocksOf(log, /^Kiểm tra đặc tính/).length, 0);
});

test('Thời gian MC có PIR: độ không đồng thời tiếp điểm điện trở đóng trước tự tính (Bảng 20: trong pha ≤6,7, giữa pha ≤10); ghi tiếp điểm chậm / nhanh nhất', () => {
  const v = {};
  // cột pir = thời điểm tiếp điểm PIR chạm tính từ lệnh đóng (như TM1800)
  const T = { A1: [60.1, 53.0], A2: [61.0, 54.2], B1: [61.8, 52.1], B2: [62.0, 55.0], C1: [60.6, 53.6], C2: [62.2, 60.4] };
  Object.entries(T).forEach(([k, [cl, pir]]) => { v[`mc.t.${k}.c`] = String(cl); v[`mc.t.${k}.pir`] = String(pir); });
  const { res } = setup(v, { breaks: 2, pir: '1' });
  const r = res();
  assert.equal(num(r.calc['mc.syncp.pir.C']), 6.8);   // 60,4 − 53,6
  assert.equal(num(r.calc['mc.synca.pir.v']), 8.3);   // 60,4 − 52,1
  const inC = r.findings.find(f => /trong pha — tiếp điểm điện trở/.test(f.item) && f.loc === 'Pha C');
  assert.equal(inC.status, 'fail');                    // 6,8 > 6,7
  assert.match(inC.meas, /tự tính/);
  assert.equal(inC.ref, 'chậm nhất C2 60,4 ms − nhanh nhất C1 53,6 ms');
  const ph = r.findings.find(f => /giữa các pha — tiếp điểm điện trở/.test(f.item));
  assert.equal(ph.status, 'pass');                     // 8,3 ≤ 10
  assert.equal(ph.ref, 'chậm nhất C2 60,4 ms − nhanh nhất B1 52,1 ms');
  // thiếu một ô của pha B → không tính giữa các pha (chưa đủ số liệu), trong pha A, C vẫn tính
  const { res: res2 } = setup(Object.assign({}, v, { 'mc.t.B2.pir': '' }), { breaks: 2, pir: '1' });
  const r2 = res2();
  assert.equal(r2.calc['mc.synca.pir.v'], undefined);
  assert.equal(r2.calc['mc.syncp.pir.B'], undefined);
  assert.equal(num(r2.calc['mc.syncp.pir.A']), 1.2);
  // nhập tay ưu tiên hơn giá trị tự tính, không ghi tiếp điểm
  const { res: res3 } = setup(Object.assign({}, v, { 'mc.syncp.pir.C': '3' }), { breaks: 2, pir: '1' });
  const m = res3().findings.find(f => /trong pha — tiếp điểm điện trở/.test(f.item) && f.loc === 'Pha C');
  assert.equal(m.status, 'pass');
  assert.equal(m.ref, '');
});

test('MC 1 chỗ cắt: độ không đồng thời giữa 3 pha tự tính cho cắt, đóng, PIR', () => {
  const v = { 'mc.t.A1.o1': '20,1', 'mc.t.B1.o1': '23,6', 'mc.t.C1.o1': '21', 'mc.t.A1.c': '60', 'mc.t.B1.c': '61', 'mc.t.C1.c': '62', 'mc.t.A1.pir': '52', 'mc.t.B1.pir': '50', 'mc.t.C1.pir': '55' };
  const r = setup(v, { pir: '1' }).res();
  assert.equal(num(r.calc['mc.synca.o1.v']), 3.5);
  assert.equal(r.findings.find(f => /giữa các pha — cắt/.test(f.item)).status, 'fail'); // 3,5 > 3,3
  assert.equal(r.findings.find(f => /giữa các pha — cắt/.test(f.item)).ref, 'chậm nhất pha B 23,6 ms − nhanh nhất pha A 20,1 ms');
  assert.equal(num(r.calc['mc.synca.c.v']), 2);
  assert.equal(num(r.calc['mc.synca.pir.v']), 5);
});
