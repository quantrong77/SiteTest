// Tách dòng đánh giá theo tiêu chuẩn (bước 6) và xu hướng (bước 7) — C105. Chỉ phân loại hiển thị, không đổi trạng thái.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const F = require('./mba-fixture');

test('FindingKind: dòng có trend là xu hướng, còn lại là tiêu chuẩn; đếm theo trạng thái', () => {
  const K = load(['js/domain/finding-kind.js']).FindingKind;
  const list = [{ status: 'pass' }, { status: 'fail', trend: true }, { status: 'warn' }, { status: 'pass', trend: true }];
  const s = K.split(list);
  assert.equal(s.standard.length, 2);
  assert.equal(s.trend.length, 2);
  assert.equal(K.kindOf(list[1]), 'trend');
  assert.deepEqual({ ...K.counts(s.trend) }, { pass: 1, warn: 0, fail: 1, missing: 0, info: 0 });
});

test('FindingKind: với đánh giá MBA có lịch sử — tách đủ, không mất dòng, trạng thái hạng mục giữ nguyên', () => {
  const ctx = load(CORE.concat(['js/domain/trend-inline.js', 'js/domain/finding-kind.js']));
  const { state, schema } = F.fullState(ctx.Schema, { reason: 'Định kỳ 3 năm' });
  const r60 = Number(String(state.v['ir.meas.r0.r60']).replace(',', '.'));
  const r20 = ctx.QD.convIR(r60, Number(state.v['ir.t']), 20).val;
  const history = [{ serial_no: 'SN-A', item: 'IR', param: 'R60', config: ctx.MbaRows.IR_CFG.r0, phase: '', tap: '', value_cmp: r20 / 0.5,
    cmp_basis: 'norm', kind: 'FAT', test_date: '2019-01-10', session_id: 's1' }];
  const res = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema, { history });
  const s = ctx.FindingKind.split(res.findings);
  assert.equal(s.standard.length + s.trend.length, res.findings.length);
  assert.ok(s.trend.some(f => f.trendFail), 'R60@20 giảm 50 % so với khởi đầu là dòng xu hướng vượt ngưỡng');
  assert.equal(res.sec.ir.status, 'fail', 'hạng mục vẫn gộp cả xu hướng như BBTN');
});
