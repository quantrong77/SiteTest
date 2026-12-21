// GĐ 5–6: gói Dao cách ly (DCL, QĐ 1901 Điều 13 Bảng 22) và Chống sét van (CSV, Điều 15 Bảng 26 mục II) — biểu mẫu theo cấu
// hình, đánh giá, dòng CSDL, xuất BBTN theo mẫu của đơn vị. Số liệu giả (số chế tạo, giá trị đo), không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, DCL, CSV } = require('./harness');

const ctx = () => load(CORE.concat(DCL, CSV));
function setup(type, v = {}, cfg = {}) {
  const c = ctx();
  const T = c.EquipmentTypes.get(type);
  const state = { type, cfg: T.normalizeCfg(Object.assign({}, cfg)), sum: { tick: {}, ev: {} }, att: {}, v: Object.assign({
    'meta.serial': `${type}-X1`, 'meta.date': '2026-10-15', 'meta.reason': 'Định kỳ 3 năm', 'visual.text': 'Bình thường', 'visual.eval': 'Đạt',
  }, v) };
  const schema = T.buildSchema(state.cfg);
  const res = () => T.evaluate(state, null, schema, {});
  return { c, T, state, schema, res };
}
const find = (r, re, loc) => r.findings.find(f => re.test(f.item) && (loc === undefined || f.loc === loc || (f.loc || '').startsWith(loc)));

function fakeTpl(title, heads) {
  const paras = heads.concat(['THIẾT BỊ THÍ NGHIỆM (Testing instruments):']).map(text => ({ text }));
  const log = { fields: [], cells: {}, inserted: [] };
  const tpl = {
    tables: [{ textContent: title }],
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

// ---------------- Dao cách ly
test('DCL: đăng ký, ma trận Bảng 22 (PDF gốc trang 39–40), biểu mẫu theo cấu hình', () => {
  const { c, T, schema } = setup('DCL');
  const E = c.EquipmentTypes;
  assert.equal(E.ready('DCL'), true);
  assert.ok(E.catalog().find(x => x.code === 'DCL').ready);
  assert.equal([...E.itemsFor('DCL', 'SAT')].join(), 'visual,op,ir,rc,motor,hv,aux');
  assert.equal([...E.itemsFor('DCL', 'P1')].join(), '');
  assert.equal([...E.itemsFor('DCL', 'P3')].join(), 'visual,op,ir,rc,motor,aux');
  assert.equal(schema.sections.map(s => s.no).join(), '1,2,3,4,5,6,7');
  assert.ok(T.criteriaKeys.includes('DCL_RC_PHASE'));
  const g = (s, id) => s.sections.flatMap(x => x.grids || []).find(x => x.id === id);
  assert.equal(g(schema, 'dcl.rc').rows.map(r => r.k).join(), 'i,main,es1');
  assert.equal(g(schema, 'dcl.aux').rows.length, 36); // 3 bộ truyền động × 12 dòng
  const one = setup('DCL', {}, { drives: '1', es: 2, motor: '', auxRows: 5 }).schema;
  assert.equal(one.sections.map(s => s.no).join(), '1,2,3,4,6,7');
  assert.equal(g(one, 'dcl.rc').rows.map(r => r.k).join(), 'i,main,es1,es2');
  assert.equal(g(one, 'dcl.aux').rows.length, 5);
  assert.equal(g(one, 'dcl.ir').skip('ctrl', 'B'), true);
});

test('DCL: cách điện, R tiếp xúc lệch giữa các pha ≤50 %, dòng đo ≥100 A, tiếp điểm phụ theo loại, giới hạn NSX', () => {
  const { res, state } = setup('DCL', {
    'dcl.ir.main.A': '200000', 'dcl.ir.main.B': '800', 'dcl.ir.ctrl.A': '1,5', 'dcl.ir.ctrl.B': '320',
    'dcl.rc.i.A': '100', 'dcl.rc.i.B': '50', 'dcl.rc.main.A': '85,2', 'dcl.rc.main.B': '88,1', 'dcl.rc.main.C': '140',
    'dcl.aux.A1.clamp': 'X1: 21-22', 'dcl.aux.A1.ab': 'b', 'dcl.aux.A1.r': '0,3', 'dcl.aux.B2.r': '1,5',
    'dcl.op.man.A': 'Đạt', 'dcl.op.lock.C': 'Không đạt', 'dcl.time.close.A': '5,91',
  });
  let r = res();
  assert.equal(find(r, /sơ cấp/, 'Pha A').status, 'pass');
  assert.equal(find(r, /sơ cấp/, 'Pha B').status, 'fail');
  assert.equal(find(r, /mạch điều khiển/, 'Pha A').status, 'fail'); // 1,5 < 2
  assert.equal(find(r, /mạch điều khiển/, 'Pha B').status, 'pass');
  assert.equal(find(r, /lệch giữa các pha/).status, 'fail'); // (140 − 85,2)/85,2 = 64 %
  assert.equal(find(r, /Dòng đo/, 'Pha B').status, 'warn');
  assert.equal(find(r, /tiếp điểm phụ/, 'Pha A').status, 'pass');
  assert.equal(find(r, /tiếp điểm phụ/, 'Pha B').status, 'pass'); // 1,5 ≤ 50 (loại 2–10 A)
  assert.equal(find(r, /Liên động/, 'Pha C').status, 'fail');
  assert.equal(find(r, /Thời gian thao tác đóng/).status, 'info');
  assert.equal(r.sec.rc.status, 'fail');
  state.v['aux.type'] = 'Dòng định mức 200 mA (≤1 Ω)';
  state.v['rc.max'] = '150';
  r = res();
  assert.equal(find(r, /tiếp điểm phụ/, 'Pha B').status, 'fail'); // 1,5 > 1
  assert.equal(find(r, /tiếp điểm chính/, 'Pha C').status, 'pass'); // 140 ≤ 150 NSX
  assert.equal(find(r, /lệch giữa các pha/).status, 'info');       // đã có giới hạn NSX: chỉ tham khảo
});

test('DCL: cao áp Bảng 23 (24 kV → 50 kV; đã vận hành 80 %)', () => {
  const c = ctx();
  assert.equal(c.DclEvaluate.hvTest(24), 50);
  const { res } = setup('DCL', { 'meta.voltage': '24', 'hv.u': '38', 'hv.eval': 'Đạt' });
  const f = find(res(), /cao 1 phút/);
  assert.equal(f.status, 'pass');
  assert.match(f.ref, /40(,0)? kV/);
  assert.match(f.note, /thấp hơn 40(,0)? kV/);
});

test('DCL: dòng CSDL theo pha, xuất BBTN theo mẫu đơn vị', () => {
  const v = { 'meta.serialB': 'DCL-X2', 'meta.serialC': 'DCL-X3', 'meta.project': 'Trạm thử X', 'meta.voltage': '123', 'meta.current': '2000',
    'dcl.op.man.A': 'Đạt', 'dcl.op.man.B': 'Đạt', 'dcl.op.man.C': 'Đạt', 'dcl.time.close.A': '5,9', 'dcl.time.open.A': '5,7',
    'dcl.ir.main.A': '200000', 'dcl.ir.ctrl.A': '320', 'dcl.rc.i.A': '100', 'dcl.rc.main.A': '85,2', 'dcl.rc.main.B': '88,1', 'dcl.rc.main.C': '95,3',
    'dcl.motor.r.B': '20,2', 'dcl.aux.A1.clamp': 'X1: 21-22', 'dcl.aux.A1.ab': 'b', 'dcl.aux.A1.r': '0,3', 'dcl.aux.C1.clamp': 'X1: 27-28', 'dcl.aux.C1.r': '0,2' };
  const { T, state, schema, res } = setup('DCL', v);
  const r = res();
  const out = T.toRows.fieldRows(state, r, schema);
  assert.equal(out.refs.map(x => `${x.serial_no}:${x.phase}`).join(), 'DCL-X1:A,DCL-X2:B,DCL-X3:C');
  const row = (item, param, config, phase) => out.rows.find(x => x.item === item && x.param === param && x.config === config && x.phase === phase);
  assert.equal(row('DCL_RC', 'R', 'MAIN', 'B').value, 88.1);
  assert.equal(row('DCL_RC', 'R', 'MAIN', 'B').eq, 'DCL|DCL-X2');
  assert.equal(row('DCL_TIME', 'T', 'CLOSE', 'A').value, 5.9);
  assert.equal(row('DCL_AUX', 'R', 'X1: 21-22', 'A').note, 'b');
  assert.equal(out.session.template_code, 'DCL');

  const { tpl, log } = fakeTpl('BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY', ['Kiểm tra bên ngoài (Visual inspection):', 'Kiểm tra sự hoạt động cơ khí (Mechanical operations test):',
    'Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):', 'Đo điện trở tiếp xúc (Contact resistance test):', 'Thí nghiệm động cơ (Motor testing):',
    'Thí nghiệm điện áp xoay chiều tăng cao tần số công nghiệp (Power frequency withstand voltage):', 'Đo điện trở tiếp xúc tiếp điểm phụ (Contact resistance of auxiliary contacts):']);
  assert.equal(T.report.check(tpl).length, 0);
  T.report.fill(tpl, { state, res: r, schema });
  assert.equal(field(log, 2, 0), 'Trạm thử X');
  assert.equal(field(log, 4, 2), 'DCL-X1, DCL-X2, DCL-X3');
  assert.equal(field(log, 6, 0), '123 kV');
  assert.equal(field(log, 7, 0), 'Định kỳ 3 năm');
  assert.equal(field(log, 7, 2), '15/10/2026');
  assert.equal(log.cells['10,3'], '✓');  // 1. bên ngoài
  assert.equal(log.cells['13,4'], 'Đạt'); // 4. R tiếp xúc
  assert.equal(log.cells['15,3'], '');    // 6. cao áp: không làm
  const op = blocksOf(log, /^Kiểm tra sự hoạt động/)[0];
  assert.equal(op.rows.length, 3);
  assert.equal(op.rows[1].slice(2).join('|'), 'Đóng (Close)|5,9||');
  const rc = blocksOf(log, /^Đo điện trở tiếp xúc \(/)[0];
  assert.equal(rc.rows[1].slice(1).join('|'), '85,2|88,1|95,3');
  const aux = blocksOf(log, /tiếp điểm phụ/);
  assert.equal(aux.filter(b => b.type === 'p').map(b => b.text).join('|'), 'Dao cách ly 3 pha 3 bộ truyền động.|- Pha A|- Pha C');
});

// ---------------- Chống sét van
test('CSV: đăng ký, ma trận Bảng 26 mục II (PDF gốc trang 43), biểu mẫu theo số phần tử', () => {
  const { c, T, schema } = setup('CSV');
  const E = c.EquipmentTypes;
  assert.equal(E.ready('CSV'), true);
  assert.equal([...E.itemsFor('CSV', 'SAT')].join(), 'visual,ir,leak,ref,counter');
  assert.equal([...E.itemsFor('CSV', 'P1')].join(), 'leak');
  assert.equal([...E.itemsFor('CSV', 'P3')].join(), 'visual,ir,leak,counter');
  assert.equal(schema.sections.map(s => s.no).join(), '1,2,3,4,5,6');
  assert.ok(T.criteriaKeys.includes('CSV_LEAK_WARN'));
  const g = (s, id) => s.sections.flatMap(x => x.grids || []).find(x => x.id === id);
  assert.equal(g(schema, 'csv.ir').rows.map(r => r.k).join(), 'all,e1,e2,base');
  assert.equal(g(schema, 'csv.loss').rows.length, 6);
  const one = setup('CSV', {}, { elems: 1 }).schema;
  assert.equal(g(one, 'csv.ir').rows.map(r => r.k).join(), 'e1,base');
});

test('CSV: cách điện phần chính / đế, dòng rò tổng 3 mức, thành phần điện trở ≤4 lần, nhiệt độ 3 pha ≤10 °C', () => {
  const { res } = setup('CSV', {
    'csv.ir.e1.A': '25000', 'csv.ir.e1.B': '6,8', 'csv.ir.base.A': '86', 'csv.ir.base.C': '1,5',
    'csv.leak.it.A': '1,2', 'csv.leak.it.B': '2,5', 'csv.leak.it.C': '3,1', 'csv.leak.im.C': '2,4', 'csv.leak.i0.C': '2',
    'csv.leak.ir.A': '150', 'csv.leak.ir0.A': '30', 'csv.leak.ir.B': '80',
    'csv.therm.t.A': '31', 'csv.therm.t.B': '43', 'csv.therm.t.C': '32',
    'csv.cntok.cnt.A': 'Đạt', 'csv.cnt.before.A': '12', 'csv.cnt.after.A': '13',
  });
  const r = res();
  assert.equal(find(r, /phần chính/, 'Pha A').status, 'pass');
  assert.equal(find(r, /phần chính/, 'Pha B').status, 'fail');
  assert.equal(find(r, /phần đế/, 'Pha C').status, 'fail');
  assert.equal(find(r, /^Dòng rò tổng Irò/, 'Pha A').status, 'pass');
  assert.equal(find(r, /^Dòng rò tổng Irò/, 'Pha B').status, 'warn');
  assert.equal(find(r, /^Dòng rò tổng Irò/, 'Pha C').status, 'fail');
  assert.equal(find(r, /đồng hồ dòng rò/, 'Pha C').status, 'pass'); // 2,4 ≤ 1,3 × 2
  assert.equal(find(r, /thành phần điện trở/, 'Pha A').status, 'fail'); // 5 lần
  assert.equal(find(r, /thành phần điện trở/, 'Pha B').status, 'info'); // chưa có khởi đầu
  const t = find(r, /Chênh lệch nhiệt độ/);
  assert.equal(t.status, 'fail');
  assert.match(t.note, /pha B/);
  assert.match(find(r, /Bộ đếm sét/).meas, /12 → 13/);
  assert.equal(r.sec.leak.status, 'fail');
});

test('CSV: dòng CSDL, xuất BBTN theo mẫu đơn vị (bảng phần tử, tổn hao công suất)', () => {
  const v = { 'meta.serialB': 'CSV-X2', 'meta.serialC': 'CSV-X3', 'meta.voltage': '192', 'meta.uc': '154', 'meta.idn': '10',
    'csv.ir.e1.A': '25000', 'csv.ir.e2.A': '35000', 'csv.ir.base.A': '86', 'csv.leak.it.B': '0,8',
    'csv.loss.A1.i': '110', 'csv.loss.A1.p': '91', 'csv.loss.A1.c': '35,24', 'csv.loss.A1.u': '10', 'csv.loss.A1.mode': 'UST' };
  const { T, state, schema, res } = setup('CSV', v);
  const r = res();
  const out = T.toRows.fieldRows(state, r, schema);
  assert.equal(out.refs.map(x => `${x.serial_no}:${x.phase}`).join(), 'CSV-X1:A,CSV-X2:B,CSV-X3:C');
  const row = (item, param, config, phase) => out.rows.find(x => x.item === item && x.param === param && x.config === config && x.phase === phase);
  assert.equal(row('CSV_IR', 'R', 'E2', 'A').value, 35000);
  assert.equal(row('CSV_IR', 'R', 'BASE', 'A').note, '1000');
  assert.equal(row('CSV_LEAK', 'I_TOTAL', '', 'B').eq, 'CSV|CSV-X2');
  assert.equal(row('CSV_LOSS', 'P', 'E1', 'A').note, 'UST');

  const { tpl, log } = fakeTpl('BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN', ['Kiểm tra bên ngoài (Visual inspection):', 'Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):',
    'Đo dòng rò tổng ở điện áp vận hành (Measurement of total leak current at continuous operating voltage):', 'Đo điện áp AC/DC tại dòng điện tham chiếu (Measurement of AC/DC voltage at reference current):',
    'Kiểm tra thiết bị đếm sét và đồng hồ đo dòng rò (Counter and earth leakage device check):', 'Đo tổn hao công suất (Measurement of power loss):']);
  assert.equal(T.report.check(tpl).length, 0);
  T.report.fill(tpl, { state, res: r, schema });
  assert.equal(field(log, 5, 2), '192 kV');
  assert.equal(field(log, 6, 0), '10 kA');
  assert.equal(field(log, 7, 0), 'Pha A: CSV-X1, Pha B: CSV-X2, Pha C: CSV-X3');
  assert.equal(log.cells['12,3'], '✓'); // 2. cách điện
  assert.equal(log.cells['16,3'], '✓'); // 6. tổn hao
  const ir = blocksOf(log, /^Đo điện trở cách điện/);
  const t = ir[ir.length - 1];
  assert.equal(t.rows.map(x => x[0]).join('|'), 'Tầng dưới (phần tử 1)|Tầng trên (phần tử 2)|Phần đế chống sét');
  assert.equal(t.rows[2].slice(1).join('|'), '86|||Đo ở 1000 VDC');
  const loss = blocksOf(log, /^Đo tổn hao/)[0];
  assert.equal(loss.rows[0].join('|'), 'A|1|110|91|35,24|10|UST');
});

test('CSV, DCL: nhãn hàng / đề mục cột sửa trên bảng nhập được dùng khi xuất BBTN', () => {
  const v = { 'csv.ir.e1.A': '25000', 'csv.loss.A1.p': '91' };
  const cfg = { hdr: { 'csv.ir.A': 'Pha A sửa', 'csv.loss.p': 'P sửa (mW)' }, rowLbl: { 'csv.ir.e1': 'Tầng 1 sửa' } };
  const { T, state, schema, res } = setup('CSV', v, cfg);
  const { tpl, log } = fakeTpl('BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN', ['Kiểm tra bên ngoài (Visual inspection):', 'Đo điện trở cách điện (Measurement of insulation resistance), (MΩ):',
    'Đo dòng rò tổng ở điện áp vận hành (Measurement of total leak current at continuous operating voltage):', 'Đo điện áp AC/DC tại dòng điện tham chiếu (Measurement of AC/DC voltage at reference current):',
    'Kiểm tra thiết bị đếm sét và đồng hồ đo dòng rò (Counter and earth leakage device check):', 'Đo tổn hao công suất (Measurement of power loss):']);
  T.report.fill(tpl, { state, res: res(), schema });
  const ir = blocksOf(log, /^Đo điện trở cách điện/);
  const t = ir[ir.length - 1];
  assert.equal(t.head[1], 'Pha A sửa');
  assert.match(t.head[2], /^Pha B\n/); // cột chưa sửa giữ chữ mẫu
  assert.equal(t.rows[0][0], 'Tầng 1 sửa');
  assert.equal(blocksOf(log, /^Đo tổn hao/)[0].head[3], 'P sửa (mW)');
});
