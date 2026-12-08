// C107 GĐ 1.4: Tiêu chuẩn theo hãng (maker_criteria) — tra giới hạn theo hãng / kiểu / cấp điện áp, thứ tự ưu tiên khi
// đánh giá R cách điện cuộn thứ cấp TI, trạng thái "Kiểm tra lại". Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { load, CORE, TI } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TI));
function setup(v = {}, cfg = {}, rows) {
  const c = ctx();
  if (rows) c.MakerCriteria.setRows(rows, 'db');
  const T = c.EquipmentTypes.get('TI');
  const state = { type: 'TI', cfg: T.normalizeCfg(Object.assign({}, cfg)), v: Object.assign({
    'meta.serial': 'SN-A1', 'meta.serialB': 'SN-B1', 'meta.serialC': 'SN-C1', 'meta.voltage': '245', 'meta.reason': 'Định kỳ 3 năm', 'meta.date': '15/10/2026',
  }, v) };
  const schema = T.buildSchema(state.cfg);
  return { c, res: () => T.evaluate(state, null, schema) };
}
const sec = r => Array.from(r.findings.filter(f => f.item === 'R cách điện cuộn thứ cấp'));

test('Tra theo hãng: khớp theo từ (không theo chuỗi con), kiểu theo tiền tố, dòng có kiểu được ưu tiên', () => {
  const M = ctx().MakerCriteria;
  assert.equal(M.find('TI', 'SEC_IR_MIN', { maker: 'GE Grid Solutions', model: 'IOSK 245' }).value, 25);
  assert.equal(M.find('TI', 'SEC_IR_MIN', { maker: 'GEC Alsthom', model: 'IOSK 245' }), null); // "GE" không khớp "GEC"
  assert.equal(M.find('TI', 'SEC_IR_MIN', { maker: 'GE', model: 'OSKF' }), null); // khác kiểu
  assert.equal(M.find('TI', 'SEC_IR_MIN', { maker: 'Hitachi Energy', model: 'IMB-245' }).value, 1); // tên thứ hai của dòng
  assert.equal(M.find('TI', 'SEC_IR_MIN', { maker: 'ARTECHE', model: 'ka 245' }).value, 200);
  assert.equal(M.find('TI', 'SEC_IR_MIN', { maker: 'Emek', model: '' }).value, 50); // dòng không ghi kiểu: mọi kiểu
  assert.equal(M.find('TU', 'SEC_IR_MIN', { maker: 'GE', model: 'CCV 245' }).value, 50);
  assert.equal(M.find('TI', 'SEC_IR_MIN', { maker: '', model: 'IOSK' }), null);
  // dòng có kiểu / cấp điện áp được ưu tiên hơn dòng chỉ có hãng
  M.setRows([
    { class_code: 'TI', maker: 'Hãng X', model_pattern: null, voltage_kv: null, key: 'SEC_IR_MIN', value: 100 },
    { class_code: 'TI', maker: 'Hãng X', model_pattern: 'AB', voltage_kv: null, key: 'SEC_IR_MIN', value: 300 },
    { class_code: 'TI', maker: 'Hãng X', model_pattern: 'AB', voltage_kv: '245', key: 'SEC_IR_MIN', value: 400 },
    { class_code: 'TI', maker: '', key: 'SEC_IR_MIN', value: 1 }, // thiếu hãng: bỏ qua
  ], 'db');
  assert.equal(M.list('TI').length, 3);
  assert.equal(M.find('TI', 'SEC_IR_MIN', { maker: 'Hãng X', model: 'CD1' }).value, 100);
  assert.equal(M.find('TI', 'SEC_IR_MIN', { maker: 'Hãng X', model: 'AB1', kv: 123 }).value, 300);
  const hit = M.find('TI', 'SEC_IR_MIN', { maker: 'Hãng X', model: 'AB1', kv: 245 });
  assert.equal(hit.value, 400);
  assert.equal(hit.label, 'Hãng X AB 245 kV');
  M.reset();
  assert.equal(M.source, 'default');
  assert.equal(M.list().length, M.DEFAULTS.length);
});

test('Bảng mặc định trong app trùng số liệu với migration maker_criteria', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'migrations', '20261208000200_maker_criteria.sql'), 'utf8');
  const rows = [...sql.matchAll(/\('(TI|TU)', '([^']+)', +(null|'[^']*'), +'(\w+)', +(\d+), '[^']*'\)/g)]
    .map(m => [m[1], m[2], m[3] === 'null' ? null : m[3].slice(1, -1), m[4], +m[5]].join('|'));
  const M = ctx().MakerCriteria;
  assert.deepEqual(rows, Array.from(M.DEFAULTS, r => [r.class_code, r.maker, r.model_pattern, r.key, r.value].join('|')));
});

test('Đánh giá R cách điện thứ cấp: nhập riêng cho thiết bị → theo hãng → QĐ 1901', () => {
  // theo hãng (GE IOSK ≥25 MΩ)
  let r = setup({ 'meta.manuf': 'GE', 'meta.type': 'IOSK 245', 'ti.ir.w1.A': '30', 'ti.ir.w1.B': '20' }).res();
  assert.deepEqual(sec(r).map(f => f.status), ['pass', 'fail']);
  assert.match(sec(r)[0].limit, /≥ 25 MΩ \(tiêu chuẩn theo hãng: GE IOSK\)/);
  // nhập riêng cho thiết bị thắng bảng hãng
  r = setup({ 'meta.manuf': 'GE', 'meta.type': 'IOSK 245', 'ti.ir.w1.A': '30' }, { irSecMin: '40' }).res();
  assert.equal(sec(r)[0].status, 'fail');
  assert.match(sec(r)[0].limit, /≥ 40 MΩ \(NSX, nhập cho thiết bị\)/);
  // hãng không có trong bảng → QĐ 1901 ≥200 MΩ
  r = setup({ 'meta.manuf': 'Hãng Z', 'meta.type': 'Q1', 'ti.ir.w1.A': '150' }).res();
  assert.match(sec(r)[0].limit, /≥ 200 MΩ \(NSX không quy định\)/);
  // bảng từ CSDL (Admin sửa) được dùng thay bảng mặc định
  r = setup({ 'meta.manuf': 'GE', 'meta.type': 'IOSK', 'ti.ir.w1.A': '30' }, {}, [{ class_code: 'TI', maker: 'GE', model_pattern: 'IOSK', voltage_kv: null, key: 'SEC_IR_MIN', value: 50 }]).res();
  assert.equal(sec(r)[0].status, 'fail');
});

test('Thứ cấp không đạt: hướng xử lý; chọn "Kiểm tra lại" → cần xem xét, hạng mục ghi "Kiểm tra lại"', () => {
  let r = setup({ 'ti.ir.w1.A': '150', 'ti.ir.w2.A': '300' }).res();
  const bad = sec(r).find(f => f.status === 'fail');
  assert.match(bad.note, /vệ sinh và sấy hộp đấu dây → đo lại → ghi giá trị đo thực tế/);
  assert.equal(r.sec.ir.text, 'Không đạt');
  r = setup({ 'ti.ir.w1.A': '150', 'ti.ir.w2.A': '300', 'ir.recheck': 'Kiểm tra lại (đã vệ sinh, sấy, chờ đo lại)' }).res();
  const re = sec(r).find(f => f.recheck);
  assert.equal(re.status, 'warn');
  assert.match(re.note, /chờ đo lại/);
  assert.equal(r.sec.ir.text, 'Kiểm tra lại');
  // sơ cấp không đạt thì hạng mục vẫn "Không đạt"
  r = setup({ 'ir.t': '30', 'ti.ir.p.A': '100', 'ti.ir.w1.A': '150', 'ir.recheck': 'Kiểm tra lại (đã vệ sinh, sấy, chờ đo lại)' }).res();
  assert.equal(r.sec.ir.text, 'Không đạt');
});
