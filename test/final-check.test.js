'use strict';
// Soát trước khi chốt / báo xong hiện trường (js/domain/final-check.js). Số liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const J = x => JSON.parse(JSON.stringify(x));

function make(v, cfg = {}, sum = {}) {
  const ctx = load(CORE), T = ctx.EquipmentTypes.get('MBA');
  const c = T.normalizeCfg(Object.assign(T.defaultCfg(), { template: '110' }, cfg)), schema = T.buildSchema(c);
  const state = { type: 'MBA', cfg: c, v: Object.assign({ 'meta.serial': 'SN-GIA', 'meta.date': '01/11/2026' }, v), att: {}, sum: Object.assign({ tick: {}, ev: {} }, sum) };
  return { F: ctx.FinalCheck, state, schema, T, res: ctx.Evaluate.evaluate(state, null, schema) };
}
const DCR_BAD = { 'dcr.hv.t': '30', 'dcr.hv.t1.A': '200', 'dcr.hv.t1.B': '201', 'dcr.hv.t1.C': '240' };

test('liệt kê hạng mục Không đạt, chưa nhập, còn ô trống, ô không phải số; không đổi kết quả đánh giá', () => {
  const m = make(Object.assign({ 'ir.meas.r0.r60': 'abc' }, DCR_BAD)), before = JSON.stringify(m.res);
  const r = m.F.review(m.state, m.res, m.schema);
  assert.deepEqual(J(r.fail.map(s => s.id)), ['dcr']);
  assert.ok(r.empty.some(s => s.id === 'ratio'));
  assert.ok(r.partial.some(x => x.sec.id === 'dcr' && x.n === 4 && x.total > 50), JSON.stringify(r.partial.map(x => [x.sec.id, x.n])));
  assert.equal(r.notNumber.length, 1);
  assert.match(m.F.finalLines(r).join('\n'), /Không đạt: .*[\s\S]*Chưa nhập: [\s\S]*không phải số/);
  assert.match(m.F.fieldLines(r).join('\n'), /Còn ô trống/);
  assert.equal(JSON.stringify(m.res), before);
});

test('ghi tay Đạt cho hạng mục tự động Không đạt: bắt buộc lý do; ghi khác thì chỉ cảnh báo; hạng mục bỏ không tính', () => {
  const a = make(DCR_BAD, {}, { ev: { dcr: 'Đạt' } });
  assert.deepEqual(J(a.F.review(a.state, a.res, a.schema).needReason.map(s => s.id)), ['dcr']);
  a.state.sum.why = { dcr: 'Đo lại đạt, số cũ ghi nhầm' };
  const r = a.F.review(a.state, a.res, a.schema);
  assert.equal(r.needReason.length, 0);
  assert.match(a.F.finalLines(r).join('\n'), /ghi Đạt, tự động Không đạt \(Đo lại đạt/);
  const b = make(DCR_BAD, {}, { ev: { dcr: 'Cần xem xét' } }), rb = b.F.review(b.state, b.res, b.schema);
  assert.equal(rb.needReason.length, 0);
  assert.equal(rb.manual.length, 1);
  const c = make(DCR_BAD, { skip: { dcr: true } }, { ev: { dcr: 'Đạt' } }), rc = c.F.review(c.state, c.res, c.schema);
  assert.ok(![...rc.fail, ...rc.empty, ...rc.needReason].some(s => s.id === 'dcr'));
  assert.equal(a.F.needsReason('pass', 'Đạt'), false);
});

test('ô ẩn do đổi cấu hình: đếm theo hạng mục; nhiệt độ, ô đang hiện không tính', () => {
  const v = Object.assign({ 'ratio.hl.t1.A': '9' }, DCR_BAD);
  const hv = make(v), mv = make(v, { oltcWinding: 'MV' });
  assert.deepEqual(J(hv.F.hiddenCells(hv.schema, null, v)), []);
  assert.deepEqual(J(mv.F.hiddenCells(mv.schema, 'dcr', v)).sort(), ['dcr.hv.t1.A', 'dcr.hv.t1.B', 'dcr.hv.t1.C']);
  assert.deepEqual(J(mv.F.hiddenCells(mv.schema, 'ratio', v)), ['ratio.hl.t1.A']);
});
