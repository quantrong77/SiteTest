// Bảng đối chiếu số liệu (bước 5, C105): lần này cạnh XX, khởi đầu, lần trước, % lệch. Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const F = require('./mba-fixture');

function setup() {
  const ctx = load(CORE.concat(['js/domain/trend-inline.js', 'js/domain/compare.js']));
  const { state, schema } = F.fullState(ctx.Schema, { reason: 'Định kỳ 3 năm' });
  const res = ctx.Evaluate.evaluate(state, null, schema);
  const pack = ctx.MbaRows.fieldRows(state, res, schema, { withKey: true });
  const ser = new Map(pack.refs.map(r => [r.key, r.serial_no]));
  const ir = pack.rows.find(r => r.key === 'ir.meas.r0.r60');
  return { ctx, pack, ser, ir };
}
const h = (ir, serial, value, kind, date, extra) => Object.assign({ serial_no: serial, item: ir.item, param: ir.param, config: ir.config, phase: ir.phase, tap: ir.tap,
  value_cmp: value, cmp_basis: 'norm', kind, test_date: date, session_id: 's-' + date }, extra || {});

test('Đối chiếu: XX, khởi đầu, lần trước và % lệch cùng cách ghép với xu hướng', () => {
  const { ctx, pack, ser, ir } = setup();
  const sn = ser.get(ir.eq);
  const cur = ir.value_norm;
  const rows = ctx.Compare.table({ rows: pack.rows, serialOf: eq => ser.get(eq), testDate: '2026-12-01',
    history: [h(ir, sn, cur * 2, 'FAT', '2019-01-10'), h(ir, sn, cur * 1.25, 'PERIODIC', '2023-01-10'), h(ir, sn, cur, 'PERIODIC', '2027-01-01')] });
  const r = rows.find(x => x.key === 'ir.meas.r0.r60');
  assert.equal(r.basis, 'norm');
  assert.equal(r.xx.kind, 'FAT');
  assert.equal(r.xx.src, 'db');
  assert.equal(Math.round(r.fromXX), -50);
  assert.equal(r.base.kind, 'FAT');
  assert.equal(r.previous.kind, 'PERIODIC');
  assert.equal(Math.round(r.fromPrevious), -20);
  assert.equal(r.n, 2, 'bỏ lần sau ngày thí nghiệm');
  // không có lịch sử: vẫn có dòng, cột so sánh trống
  const none = ctx.Compare.table({ rows: pack.rows, serialOf: eq => ser.get(eq), history: [] }).find(x => x.key === 'ir.meas.r0.r60');
  assert.equal(none.xx, null);
  assert.equal(none.fromBase, null);
});

test('Đối chiếu: XX từ file trên máy khi CSDL chưa có lần FAT; có FAT trong CSDL thì không dùng file', () => {
  const { ctx, pack, ser, ir } = setup();
  const sn = ser.get(ir.eq);
  const factory = [{ serial: sn, session: { test_date: '2019-01-10' }, rows: [{ item: ir.item, param: ir.param, config: ir.config, phase: ir.phase, tap: ir.tap, value: null, value_norm: ir.value_norm * 4 }] }];
  const r = ctx.Compare.table({ rows: pack.rows, serialOf: eq => ser.get(eq), history: [], factory }).find(x => x.key === 'ir.meas.r0.r60');
  assert.equal(r.xx.src, 'file');
  assert.equal(Math.round(r.fromXX), -75);
  // XX từ file chỉ ở cột Xuất xưởng: không làm mốc khởi đầu, không bật cờ xu hướng (khớp dòng xu hướng bước 6–7)
  assert.equal(r.base, null);
  assert.equal(r.fromBase, null);
  assert.equal(r.trendWarn, false);
  const r2 = ctx.Compare.table({ rows: pack.rows, serialOf: eq => ser.get(eq), history: [h(ir, sn, ir.value_norm * 2, 'FAT', '2019-01-10')], factory })
    .find(x => x.key === 'ir.meas.r0.r60');
  assert.equal(r2.xx.src, 'db');
  assert.equal(Math.round(r2.fromXX), -50);
});
