// Nhập từ phiếu hiện trường (js/domain/field-sheet.js, js/data/field-sheet-xlsx.js): phiếu giả dựng bằng chính Code.gs
// (tools/gsheet) như Google Sheet tạo ra, đọc lại, đối chiếu với biên bản (ô mới / trùng / khác), không ghi đè. Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const h = require('./harness.js');

const plain = x => JSON.parse(JSON.stringify(x)); // giá trị từ ngữ cảnh vm → mảng / đối tượng của Node để so sánh

const ctx = h.load(h.CORE.concat(h.TI, h.TU, h.KH, h.MC, h.DCL, h.CSV, h.KK, ['js/data/field-sheet-xlsx.js']));
const FS = ctx.FieldSheet;
const GS = (() => {
  const dir = path.join(h.ROOT, 'tools', 'gsheet', 'apps-script');
  const g = { console };
  vm.createContext(g);
  vm.runInContext(fs.readFileSync(path.join(dir, 'Spec.gs'), 'utf8') + '\n'
    + fs.readFileSync(path.join(dir, 'Code.gs'), 'utf8').replace(/if \(typeof module[\s\S]*$/, ''), g);
  return g;
})();

// Phiếu như tab Google Sheet: hàng của mẫu, ô checkbox mục = true; fill: { khóa ô app: chữ }, off: mục bỏ tích, info
function sheetAoa(tid, fill = {}, off = [], info = {}) {
  const rows = GS.layoutRows(GS.templateById(tid)).map(r => (r.check ? r.v.map((x, i) => (i === 2 ? true : x)) : r.v.slice()));
  let cols = [];
  rows.forEach(v => {
    const a = String(v[0]);
    if (a.startsWith('#I|') && info[a.slice(3)] != null) v[2] = info[a.slice(3)];
    if (a.startsWith('#S|') && off.includes(a.slice(3))) v[2] = false;
    if (a.startsWith('#F|') && fill[a.slice(3)] != null) v[2] = fill[a.slice(3)];
    if (a.startsWith('#G|')) cols = a.split('|')[2].split(',');
    if (a.startsWith('#R|')) {
      const [, g, rk, mask] = a.split('|');
      cols.forEach((c, i) => { const k = `${g}.${rk}.${c}`; if (mask[i] === '1' && fill[k] != null) v[2 + i] = fill[k]; });
    }
  });
  return rows;
}
const stateOf = (type, patch = {}, v = {}) => {
  const T = ctx.EquipmentTypes.get(type);
  const cfg = T.normalizeCfg(Object.assign(T.defaultCfg(), patch));
  return { type, cfg, v, schema: T.buildSchema(cfg) };
};
// khóa ô thật của biểu mẫu: hàng R đầu tiên của bảng `grid` trong mẫu phiếu
function firstCell(tid, grid) {
  const rows = GS.layoutRows(GS.templateById(tid));
  let cols = [];
  for (const r of rows) {
    const a = r.v[0];
    if (a.startsWith(`#G|${grid}|`)) cols = a.split('|')[2].split(',');
    if (a.startsWith(`#R|${grid}|`)) { const [, g, rk, mask] = a.split('|'); return `${g}.${rk}.${cols[mask.indexOf('1')]}`; }
  }
  throw new Error('không thấy bảng ' + grid);
}

test('danh sách mẫu của app trùng với Spec.gs của Google Sheet', () => {
  assert.deepStrictEqual(plain(GS.SPEC.templates.map(t => [t.id, t.type, t.label])), plain(FS.TEMPLATES.map(t => [t.id, t.type, t.label])));
  assert.deepStrictEqual(plain(GS.SPEC.cycles), plain(FS.CYCLES));
});

test('đọc phiếu: thông tin, ô trường, ô bảng; bỏ qua mục đã bỏ tích; số kiểu Excel đổi sang dấu phẩy', () => {
  const kCoil = firstCell('MC_SF6', 'mc.coil');
  const kAux = firstCell('MC_SF6', 'mc.aux');
  const aoa = sheetAoa('MC_SF6', { 'meta.serial': 'SN-GIA-1', [kCoil]: 1.23, [kAux]: '45' }, ['aux'], { id: 'TBA Giả_MC_2026-12-21', eqid: 'eq-gia-1' });
  const s = FS.readSheet(aoa);
  assert.strictEqual(s.template, 'MC_SF6'); assert.strictEqual(s.type, 'MC'); assert.strictEqual(s.version, 1);
  assert.strictEqual(s.info.eqid, 'eq-gia-1');
  assert.strictEqual(s.values['meta.serial'], 'SN-GIA-1');
  assert.strictEqual(s.values[kCoil], '1,23');
  assert.ok(!(kAux in s.values), 'mục bỏ tích không lấy số');
  assert.deepStrictEqual(plain(s.disabled), ['aux']);
  assert.strictEqual(FS.readSheet([['không phải phiếu']]), null);
});

test('đối chiếu: ô mới điền, ô trùng bỏ qua, ô khác số giữ số biên bản trừ khi chọn lấy theo phiếu', () => {
  const kCoil = firstCell('MC_SF6', 'mc.coil');
  const kIr = firstCell('MC_SF6', 'mc.ir');
  const s = FS.readSheet(sheetAoa('MC_SF6', { 'meta.serial': 'SN-GIA-1', 'meta.manuf': 'Hãng Giả', [kCoil]: '1,20', [kIr]: '5000' }, ['aux']));
  const st = stateOf('MC', {}, { 'meta.serial': 'SN-GIA-1', [kCoil]: '1,2', [kIr]: '4000' });
  const p = FS.plan(st.schema, st, s);
  assert.ok(p.typeOk);
  const kind = k => p.rows.find(r => r.key === k).kind;
  assert.strictEqual(kind('meta.serial'), 'same');
  assert.strictEqual(kind(kCoil), 'same', '1,20 và 1,2 là cùng số');
  assert.strictEqual(kind('meta.manuf'), 'new');
  assert.strictEqual(kind(kIr), 'diff');
  assert.deepStrictEqual(plain(p.skipSecs), ['aux']);
  const keep = FS.changes(p, new Set(), true);
  assert.strictEqual(keep.v['meta.manuf'], 'Hãng Giả');
  assert.ok(!(kIr in keep.v), 'mặc định không ghi đè');
  assert.ok(!('meta.serial' in keep.v));
  assert.deepStrictEqual(plain(keep.skip), ['aux']);
  const takeIt = FS.changes(p, new Set([kIr]), false);
  assert.strictEqual(takeIt.v[kIr], '5000');
  assert.strictEqual(takeIt.skip.length, 0);
});

test('lựa chọn có giá trị riêng (cấu hình MBA): chữ trên phiếu đổi về giá trị lưu của app', () => {
  const tpl = GS.templateById('MBA_110');
  const f = tpl.sections.flatMap(x => x.rows).find(r => r[0] === 'F' && r[1] === 'cfg.hvMeas');
  const label = f[3].find(o => Array.isArray(o) && o[0] === 'SER')[1];
  const s = FS.readSheet(sheetAoa('MBA_110', { 'cfg.hvMeas': label }));
  const st = stateOf('MBA', { template: '110' }, {});
  const p = FS.plan(st.schema, st, s);
  const row = p.rows.find(r => r.key === 'cfg.hvMeas');
  assert.strictEqual(row.val, 'SER');
  assert.strictEqual(row.kind, 'diff', 'biên bản đang SER+COM');
  assert.deepStrictEqual(plain(FS.changes(p, new Set(['cfg.hvMeas'])).cfg), [['hvMeas', 'SER']]);
});

test('phiếu khác loại thiết bị: không khớp; phiếu khác cấu hình: ô không có trong biểu mẫu liệt kê riêng', () => {
  const s = FS.readSheet(sheetAoa('MC_SF6', { 'meta.serial': 'SN-GIA-1' }));
  const st = stateOf('MBA', { template: '110' });
  assert.strictEqual(FS.plan(st.schema, st, s).typeOk, false);
  const g3p = GS.layoutRows(GS.templateById('MBA_3P')).find(r => r.v[0].startsWith('#G|')).v[0].split('|')[1];
  const k3p = firstCell('MBA_3P', g3p);
  const s3 = FS.readSheet(sheetAoa('MBA_3P', { [k3p]: '1000', 'meta.serial': 'SN-GIA-2' }));
  const p = FS.plan(stateOf('MBA', { template: '110' }).schema, stateOf('MBA', { template: '110' }), s3);
  assert.ok(p.typeOk);
  assert.ok(p.rows.length + p.unknown.length === Object.keys(s3.values).length);
});

test('xếp hạng phiếu: mã thiết bị > số chế tạo > trạm, thiết bị, ngày; số chế tạo khác → báo thiết bị khác', () => {
  const a = FS.readSheet(sheetAoa('MC_SF6', { 'meta.serial': 'SN-GIA-1', 'meta.date': '21/12/2026' }, [], { tram: 'TBA Giả', thietbi: 'MC 171', eqid: 'eq-1' }));
  const b = FS.readSheet(sheetAoa('MC_SF6', { 'meta.serial': 'SN-GIA-9' }, [], { tram: 'TBA Giả', thietbi: 'MC 172' }));
  const ctxB = { eqId: 'eq-1', serials: ['sn-gia-1'], project: 'tba gia', site: 'MC 171', date: '21/12/2026' };
  const ma = FS.match(a, ctxB), mb = FS.match(b, ctxB);
  assert.ok(ma.score > mb.score);
  assert.strictEqual(ma.other, false);
  assert.strictEqual(mb.other, true);
});

test('danh mục cho DM_THIETBI: thiết bị chính đang lắp, đúng mẫu phiếu, kèm mã thiết bị', () => {
  const eqs = [
    { id: 'e1', class_code: 'MBA', substation_name: 'TBA Giả', bay_code: 'AT1', name: 'AT1 pha A', phase: 'A', serial_no: 'SN1', manufacturer: 'Hãng Giả', model: 'M1', year_made: 2020 },
    { id: 'e2', class_code: 'MBA', substation_name: 'TBA Giả', bay_code: 'T1', name: '', phase: 'ABC', serial_no: 'SN2' },
    { id: 'e3', class_code: 'MC', substation_name: 'TBA Giả', bay_code: '171', name: 'MC', serial_no: 'SN3' },
    { id: 'e4', class_code: 'MBA', parent_id: 'e1', serial_no: 'BUSH' },
    { id: 'e5', class_code: 'MC', substation_name: 'TBA Giả', bay_code: '172', serial_no: 'SN5', is_installed: false },
    { id: 'e6', class_code: 'XYZ', substation_name: 'TBA Giả', serial_no: 'SN6' },
  ];
  const classOf = {};
  ctx.EquipmentTypes.list().forEach(t => { classOf[t.classCode] = t.code; });
  const rows = FS.catalogRows(eqs, c => classOf[c] || '');
  assert.deepStrictEqual(plain(rows.map(r => [r[1], r[2], r[8]])), [
    ['171 MC', 'Máy cắt SF6 ≥110 kV', 'e3'],
    ['AT1 pha A', 'MBA 1 pha (mỗi máy một phiếu)', 'e1'],
    ['T1', 'MBA 3 pha 110–220 kV', 'e2'],
  ]);
  assert.strictEqual(rows[1][6], '2020');
  assert.strictEqual(FS.CATALOG_HEAD.length, rows[0].length);
  assert.strictEqual(rows[0][9], '171', 'cột Ngăn (cuối) mang mã ngăn');
  assert.strictEqual(FS.CATALOG_HEAD[9], 'Ngăn');
});

test('đọc file .xlsx: lấy tab phiếu, bỏ tab mẫu MAU_, phiếu đã xóa XOA_ và tab khác', () => {
  const X = ctx.XLSX;
  const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Trạm']]), 'HOME');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(sheetAoa('TU_CVT')), 'MAU_TU_CVT');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(sheetAoa('TU_CVT', { 'meta.serial': 'SN-GIA-7' }, [], { id: 'P1' })), 'TBA Giả_TU_2026-12-21');
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(sheetAoa('TU_CVT', { 'meta.serial': 'SN-GIA-8' }, [], { id: 'P2' })), 'XOA_TBA Giả_TU_2026-12-20');
  const buf = X.write(wb, { bookType: 'xlsx', type: 'array' });
  const got = ctx.FieldSheetXlsx.read(buf, ',');
  assert.deepStrictEqual(plain(got.map(x => x.name)), ['TBA Giả_TU_2026-12-21']);
  assert.strictEqual(got[0].sheet.values['meta.serial'], 'SN-GIA-7');
  assert.strictEqual(got[0].sheet.type, 'TU');
});

test('danh mục cho phiếu: CSV, DCL dùng mẫu sinh từ biểu mẫu app; phiếu DCL đổi cấu hình biên bản (dao tiếp địa, động cơ)', () => {
  const rows = FS.catalogRows([
    { id: 'eq-cs', class_code: 'CSV', substation_name: 'TBA Giả', bay_code: '171', name: 'CS 171', serial_no: 'SN-CS' },
    { id: 'eq-dcl', class_code: 'DCL', substation_name: 'TBA Giả', bay_code: '171', name: '171-1', serial_no: 'SN-DCL' },
  ], c => c);
  assert.deepStrictEqual(plain(rows.map(r => [r[1], r[2]])), [['171-1', 'Dao cách ly 3 pha 3 bộ truyền động'], ['CS 171', 'Chống sét van không khe hở, 2 phần tử/pha']]);
  assert.strictEqual(FS.isManual('CSV_ZNO'), false);
  const sheet = FS.readSheet(sheetAoa('DCL_1', { 'dcl.rc.es2.A': '120', 'dcl.motor.r.ABC': '20,2' }));
  assert.strictEqual(sheet.type, 'DCL');
  const st = stateOf('DCL', { motor: '' }); // biên bản: 3 bộ truyền động, 1 dao tiếp địa, không động cơ
  const patch = plain(FS.cfgPatch(sheet, st.cfg));
  assert.deepStrictEqual(Object.fromEntries(patch), { drives: '1', es: 2, motor: '1' });
  const T = ctx.EquipmentTypes.get('DCL');
  const schema = T.buildSchema(T.normalizeCfg(Object.assign({}, st.cfg, Object.fromEntries(patch))));
  assert.deepStrictEqual(plain(FS.plan(schema, st, sheet).unknown), []);
  const cs = FS.readSheet(sheetAoa('CSV_ZNO_4', { 'csv.ir.e4.B': '30000' }));
  assert.deepStrictEqual(plain(FS.cfgPatch(cs, stateOf('CSV').cfg)), [['elems', 4]]);
});

test('MC nhiều chỗ cắt: phiếu 2 / 4 chỗ cắt đổi cấu hình biên bản theo phiếu rồi điền đủ ô (PIR, tụ phân áp, thủy lực)', () => {
  const fill = { 'mc.t.A2.rc': '45', 'mc.t.C2.pir': '8,2', 'mc.cap.c2.B': '1600', 'mc.hyd.loss.A': '0,3', 'meta.mech': 'Thủy lực, 3 pha riêng' };
  const sheet = FS.readSheet(sheetAoa('MC_SF6_2', fill));
  const st = stateOf('MC'); // biên bản đang 1 chỗ cắt, lò xo, không PIR, không tụ
  const patch = plain(FS.cfgPatch(sheet, st.cfg));
  assert.deepStrictEqual(Object.fromEntries(patch), { breaks: 2, pir: '1', gradCap: '1', mech: 'hydraulic' });
  // không đổi cấu hình: các ô chỗ cắt 2, PIR, tụ, áp lực không có trong biểu mẫu → bỏ qua
  assert.ok(FS.plan(st.schema, st, sheet).unknown.includes('mc.t.A2.rc'));
  // đổi theo phiếu: biểu mẫu nhận đủ, changes ghi cấu hình trước
  const T = ctx.EquipmentTypes.get('MC');
  const schema = T.buildSchema(T.normalizeCfg(Object.assign({}, st.cfg, Object.fromEntries(patch))));
  const p = FS.plan(schema, st, sheet);
  p.cfgPatch = patch;
  assert.deepStrictEqual(plain(p.unknown), []);
  const ch = FS.changes(p, new Set(), false);
  assert.strictEqual(ch.v['mc.t.C2.pir'], '8,2');
  assert.deepStrictEqual(plain(ch.cfg).slice(0, 4), patch);
  assert.deepStrictEqual(plain(FS.cfgText('breaks', 1, 2)), { label: 'Số chỗ cắt mỗi pha', cur: '1', val: '2' });
  // biên bản đã đúng cấu hình: không đổi gì; không tắt tùy chọn đang bật khi phiếu để trống
  const st2 = stateOf('MC', { breaks: 4, drives: '3x2', pir: '1', gradCap: '1', mech: 'pneumatic' });
  assert.deepStrictEqual(plain(FS.cfgPatch(FS.readSheet(sheetAoa('MC_SF6_4H', { 'mc.t.A4.rc': '50' })), st2.cfg)), []);
  // mẫu 1 chỗ cắt cũ: không tự đổi cấu hình
  assert.deepStrictEqual(plain(FS.cfgPatch(FS.readSheet(sheetAoa('MC_SF6', { 'mc.t.A1.rc': '40' })), st2.cfg)), []);
});

test('danh mục cho phiếu: MC chọn mẫu theo số chỗ cắt đã lưu; MC ≥220 kV chưa rõ số chỗ cắt có ghi chú nhắc chọn lại', () => {
  const mc = (id, rated) => ({ id, class_code: 'MC', substation_name: 'TBA Giả', bay_code: id, name: `MC ${id}`, serial_no: `SN-${id}`, rated });
  const rows = FS.catalogRows([
    mc('571', { breaks: 4, drives: '3x2', voltage_kv: '525' }), mc('572', { breaks: 4, drives: '3' }), mc('573', { breaks: 2 }),
    mc('574', { voltage_kv: '500' }), mc('171', { voltage_kv: '123' }), mc('175', null),
  ], c => c);
  const got = Object.fromEntries(rows.map(r => [r[1], [r[2], r[7] ? 'note' : '']]));
  assert.deepStrictEqual(plain(got), {
    'MC 571': ['Máy cắt SF6 4 chỗ cắt/pha, hai trụ truyền động mỗi pha', ''], 'MC 572': ['Máy cắt SF6 4 chỗ cắt/pha', ''],
    'MC 573': ['Máy cắt SF6 2 chỗ cắt/pha', ''], 'MC 574': ['Máy cắt SF6 ≥110 kV', 'note'],
    'MC 171': ['Máy cắt SF6 ≥110 kV', ''], 'MC 175': ['Máy cắt SF6 ≥110 kV', ''],
  });
});

test('danh mục cho phiếu: máy một pha cùng tên được thêm pha; còn trùng trong trạm thì thêm số chế tạo', () => {
  const ti = (id, phase, serial) => ({ id, class_code: 'TI', substation_name: 'TBA Giả', bay_code: 'TD9', name: 'TI TD9', phase, serial_no: serial });
  const rows = FS.catalogRows([ti('t1', 'A', 'SN-1'), ti('t2', 'B', 'SN-2'), ti('t3', 'A', 'SN-3'),
    { id: 'm1', class_code: 'MBA', substation_name: 'TBA Giả', bay_code: 'AT9', name: 'Máy biến áp AT9 (Pha C)', phase: 'C', serial_no: 'SN-4' }], c => c);
  assert.deepStrictEqual(plain(rows.map(r => r[1])), ['Máy biến áp AT9 (Pha C)', 'TI TD9 pha A (SN-1)', 'TI TD9 pha A (SN-3)', 'TI TD9 pha B']);
});

test('danh mục cho phiếu: thiết bị tạo trước (TAM-…) không đưa số tạm; kháng 3 máy một pha một hàng; tên trùng đánh số', () => {
  const e = (id, cls, bay, name, phase, serial) => ({ id, class_code: cls, substation_name: 'TBA Giả', bay_code: bay, name, phase, serial_no: serial });
  const rows = FS.catalogRows([
    e('k-a', 'KH', 'KH509', 'KH509 pha A', 'A', 'TAM-K1'), e('k-b', 'KH', 'KH509', 'KH509 pha B', 'B', 'TAM-K2'), e('k-c', 'KH', 'KH509', 'KH509 pha C', 'C', 'TAM-K3'),
    e('kt', 'KH', 'KH509', 'KT509', null, 'TAM-K4'),
    e('t1', 'TI', '131', 'TI trung gian', null, 'TAM-T1'), e('t2', 'TI', '131', 'TI trung gian', null, 'TAM-T2'),
    e('m1', 'MBA', 'AT9', 'MBA AT9 pha B', 'B', 'TAM-M1'),
  ], c => c);
  const got = rows.map(r => [r[1], r[2], r[5], r[7], r[8]]);
  assert.deepStrictEqual(plain(got), [
    ['131 TI trung gian (1)', 'TI cách điện dầu ≥110 kV', '', 'Chưa có số chế tạo', 't1'],
    ['131 TI trung gian (2)', 'TI cách điện dầu ≥110 kV', '', 'Chưa có số chế tạo', 't2'],
    ['KH509', 'Kháng điện dầu 3 pha', '', 'Chưa có số chế tạo', 'k-a'],
    ['KH509 KT509', 'Kháng điện dầu 3 pha', '', 'Chưa có số chế tạo', 'kt'],
    ['MBA AT9 pha B', 'MBA 1 pha (mỗi máy một phiếu)', '', 'Chưa có số chế tạo', 'm1'],
  ]);
});
