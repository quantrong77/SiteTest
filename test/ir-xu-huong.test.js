// Xu hướng R60@20 cách điện cuộn dây: QĐ 1901 Điều 29 mục 3 (Điều 9 mục 4) — không giảm quá 30% so với giá trị khởi đầu
// hoặc lần thí nghiệm trước; vượt thì "Không đạt" + hướng xử lý. Lịch sử giả (dạng dòng v_trend_delta).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const F = require('./mba-fixture');

function setup(reason) {
  const ctx = load(CORE.concat(['js/domain/trend-inline.js']));
  const { state, schema } = F.fullState(ctx.Schema, reason ? { reason } : {});
  const r60 = Number(String(state.v['ir.meas.r0.r60']).replace(',', '.'));
  const r20 = ctx.QD.convIR(r60, Number(state.v['ir.t']), 20).val;
  const cfg = ctx.MbaRows.IR_CFG.r0;
  const row = (value, date, kind, extra) => Object.assign({ serial_no: 'SN-A', item: 'IR', param: 'R60', config: cfg, phase: '', tap: '',
    value_cmp: value, cmp_basis: 'norm', kind, test_date: date, session_id: 's-' + date }, extra || {});
  const run = history => ctx.Evaluate.evaluate(state, F.fakeFactory(), schema, { history });
  const trend = res => res.findings.find(f => f.sec === 'ir' && /^Xu hướng R60@20 /.test(f.item) && f.keys[0] === 'ir.meas.r0.r60');
  return { ctx, state, schema, r20, row, run, trend };
}

test('giảm >30% so với lần trước → Không đạt, hướng xử lý theo Điều 29 / Điều 9, kết luận nêu người có thẩm quyền', () => {
  const { ctx, state, schema, r20, row, run, trend } = setup('Định kỳ 3 năm');
  const res = run([row(r20 * 1.1, '2020-05-01', 'SAT'), row(r20 / 0.6, '2023-05-01', 'PERIODIC')]);
  const f = trend(res);
  assert.ok(f, 'có dòng xu hướng R60');
  assert.equal(f.status, 'fail');
  assert.equal(f.trendFail, true);
  assert.match(f.basis, /Điều 29 mục 3/);
  assert.match(f.note, /PI/);
  assert.match(f.note, /Điều 9 ghi chú d/);
  assert.match(f.note, /người có thẩm quyền/);
  // liệt kê mọi lần đo trước (cũ → mới): loại lần đo, ngày, giá trị @20 °C, % thay đổi; đánh dấu khởi đầu / lần trước
  assert.match(f.ref, /^sau lắp đặt 01\/05\/2020: \d+ MΩ \(-9,1 %, khởi đầu\); định kỳ 01\/05\/2023: \d+ MΩ \(-40,0 %, lần trước\)$/);
  assert.match(f.dev, /^-40/);
  assert.equal(res.sec.ir.status, 'fail');
  assert.match(ctx.Evaluate.autoConclusion(res, schema, state), /đóng điện MBA do người có thẩm quyền quyết định \(QĐ 1901 Điều 29 mục 3\)/);
});

test('giảm >30% so với giá trị khởi đầu dù lần trước gần bằng → vẫn Không đạt', () => {
  const { r20, row, run, trend } = setup();
  const f = trend(run([row(r20 / 0.5, '2019-01-10', 'FAT'), row(r20 * 1.02, '2024-01-10', 'PERIODIC')]));
  assert.equal(f.status, 'fail');
  assert.match(f.ref, /^xuất xưởng 10\/01\/2019: \d+ MΩ \(-50,0 %, khởi đầu\); định kỳ 10\/01\/2024: \d+ MΩ \(-2,0 %, lần trước\)$/);
});

test('giảm ≤30% so với cả hai mốc → Đạt; tăng không phải dấu hiệu xấu', () => {
  const { r20, row, run, trend } = setup();
  const f = trend(run([row(r20 / 0.8, '2020-01-01', 'SAT'), row(r20 / 0.75, '2023-01-01', 'PERIODIC')]));
  assert.equal(f.status, 'pass');
  assert.equal(f.trendFail, undefined);
  assert.equal(trend(run([row(r20 * 0.5, '2020-01-01', 'SAT')])).status, 'pass');
});

test('không có lịch sử phù hợp → không có dòng xu hướng, kết quả như trước', () => {
  const { ctx, state, schema, r20, row, run, trend } = setup();
  const base = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema);
  assert.equal(trend(base), undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(run([]).findings)), JSON.parse(JSON.stringify(base.findings)));
  // khác số chế tạo / sơ đồ đo / cơ sở chưa quy đổi → không so
  assert.equal(trend(run([row(r20 * 3, '2020-01-01', 'SAT', { serial_no: 'SN-KHAC' })])), undefined);
  assert.equal(trend(run([row(r20 * 3, '2020-01-01', 'SAT', { config: 'LV-TANK' })])), undefined);
  assert.equal(trend(run([row(r20 * 3, '2020-01-01', 'SAT', { cmp_basis: 'raw' })])), undefined);
  // lần đo sau ngày thí nghiệm của biên bản không dùng làm mốc so
  assert.equal(trend(run([row(r20 * 3, '2099-01-01', 'PERIODIC')])), undefined);
  // phiên đang mở (đã lưu CSDL) bị loại khỏi lịch sử
  const res = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema, { history: [row(r20 * 3, '2020-01-01', 'SAT', { session_id: 'dang-mo' })], sessionId: 'dang-mo' });
  assert.equal(trend(res), undefined);
});

test('hạng mục cách điện bỏ tích "Thực hiện" → không đánh giá xu hướng', () => {
  const { state, r20, row, run, trend } = setup();
  state.cfg.skip = { ir: true };
  assert.equal(trend(run([row(r20 / 0.5, '2020-01-01', 'SAT')])), undefined);
});

test('sơ đồ "Hạ ~ Cao, Trung": XX ghi "HV/MV ~ LV" (HV+MV+N-LV) so cùng dãy với biểu mẫu (LV-HV+MV); chỉ có lần định kỳ → ghi rõ lần sớm nhất cùng sơ đồ', () => {
  const { ctx, state, schema, run } = setup('Định kỳ 3 năm');
  assert.equal(ctx.TrendInline.canonCfg('HV+MV+N-LV'), 'LV-HV+MV');
  const v = Number(String(state.v['ir.meas.r3.r60']).replace(',', '.'));
  const r20 = ctx.QD.convIR(v, Number(state.v['ir.t']), 20).val;
  const h = (value, date, kind, config) => ({ serial_no: 'SN-A', item: 'IR', param: 'R60', config, phase: '', tap: '', value_cmp: value, cmp_basis: 'norm', kind, test_date: date, session_id: 's-' + date });
  const find = res => res.findings.find(f => /^Xu hướng R60@20 /.test(f.item) && f.keys[0] === 'ir.meas.r3.r60');
  const f = find(run([h(r20 / 2, '2019-06-25', 'FAT', 'HV+MV+N-LV'), h(r20 * 1.25, '2023-11-27', 'PERIODIC', 'LV-HV+MV')]));
  assert.match(f.ref, /^xuất xưởng 25\/06\/2019: \d+ MΩ \(\+100,0 %, khởi đầu\); định kỳ 27\/11\/2023: \d+ MΩ \(-20,0 %, lần trước\)$/);
  const g = find(run([h(r20 * 1.25, '2023-11-27', 'PERIODIC', 'LV-HV+MV')]));
  assert.match(g.ref, /^định kỳ 27\/11\/2023: \d+ MΩ \(-20,0 %, khởi đầu — lần sớm nhất cùng sơ đồ, lần trước\)$/);
  // file XX có sơ đồ HV/MV ~ LV → hàng "Hạ ~ Cao, Trung" so R60@20 với xuất xưởng
  const D = F.fakeFactory();
  assert.ok(D.ins('LV-HV+MV', 'r60', 'SN-A') !== null || D.ins('HV+MV+N-LV', 'r60', 'SN-A') !== null);
});

test('Kht, PI: có số XX cùng sơ đồ → so % lệch; không có → ghi rõ không có số liệu XX; ô xu hướng không lặp cùng % ở khởi đầu và lần trước', () => {
  const { ctx, state, schema } = setup('Định kỳ 3 năm');
  const base = F.fakeFactory();
  const FX = Object.assign({}, base, { ins: (cfg, p, s) => (cfg === 'HV+MV+N-LV+TANK' && p === 'kht' ? 1.5 : cfg === 'HV+MV+N-LV+TANK' && p === 'pi' ? 2 : base.ins(cfg, p, s)) });
  const res = ctx.Evaluate.evaluate(state, FX, schema, {});
  const kht0 = res.findings.find(f => /^Kht/.test(f.item) && f.keys[0] === 'ir.meas.r0.kht');
  assert.equal(kht0.ref, '1,50 (XX)');
  assert.match(kht0.note, /So với XX 1,50: [+-]?\d+,\d %/);
  const kht4 = res.findings.find(f => /^Kht/.test(f.item) && f.keys[0] === 'ir.meas.r4.kht');
  assert.equal(kht4.ref, 'XX không có số liệu sơ đồ này');
  const none = ctx.Evaluate.evaluate(state, null, schema, {}).findings.find(f => /^PI/.test(f.item) && f.keys[0] === 'ir.meas.r0.pi');
  assert.equal(none.ref, 'Không có số liệu XX');
  const nf = Object.assign({}, state, { cfg: Object.assign({}, state.cfg, { noFactory: true }) });
  assert.match(ctx.Evaluate.evaluate(nf, null, schema, {}).findings.find(f => /^Kht/.test(f.item)).ref, /Chưa có số liệu xuất xưởng/);
  // chỉ một lần đo trước: khởi đầu = lần trước → chỉ một %; nhãn ngắn "ĐK 2023"
  const T = ctx.TrendInline;
  const h = { serial_no: 'SN-A', item: 'IR', param: 'KHT', config: 'HV+MV-TANK', phase: '', tap: '', value_cmp: 1.2, cmp_basis: 'raw', kind: 'PERIODIC', test_date: '2023-11-27', session_id: 's1' };
  const s = T.series([h], { item: 'IR', param: 'KHT', config: 'HV+MV-TANK', phase: '', tap: '', serial_no: 'SN-A', value_cmp: 1.26, cmp_basis: 'raw' });
  assert.equal(s.fromPrevious, null);
  assert.equal(s.fromBase, 5);
  assert.equal(T.shortOf(s.base), 'ĐK 2023');
});

test('lõi từ / gông từ: chỉ ngưỡng tối thiểu; xu hướng giảm >30% chỉ tham khảo (không Không đạt)', () => {
  const { ctx, state, schema, run } = setup('Định kỳ 3 năm');
  state.v['ir.meas.r6.r60'] = '800';
  const r20 = ctx.QD.convIR(800, Number(state.v['ir.t']), 20).val;
  const hist = [{ serial_no: 'SN-A', item: 'IR', param: 'R60', config: 'CORE', phase: '', tap: '', value_cmp: r20 / 0.4, cmp_basis: 'norm', kind: 'PERIODIC', test_date: '2023-05-01', session_id: 's-1' }];
  const res = run(hist);
  const f = res.findings.find(x => /^Xu hướng R60@20 /.test(x.item) && x.keys[0] === 'ir.meas.r6.r60');
  assert.ok(f, 'vẫn có dòng xu hướng để tham khảo');
  assert.equal(f.status, 'info');
  assert.ok(!f.trendFail);
  assert.match(f.dev, /^-60/);
  assert.match(f.limit, /Tham khảo/);
  const hard = res.findings.find(x => x.item === 'R cách điện Lõi từ – Vỏ (Core–Earth)' || (/^R cách điện /.test(x.item) && (x.keys || [])[0] === 'ir.meas.r6.r60'));
  assert.equal(hard.status, 'pass', 'tiêu chuẩn cứng > 100 MΩ vẫn đánh giá');
  // ô nhập không tô vàng; dự báo không có ngưỡng
  assert.equal(ctx.TrendInline.warn({ item: 'IR', param: 'R60', config: 'CORE' }, -60, ctx.Criteria.limits()), false);
  assert.equal(ctx.TrendInline.warn({ item: 'IR', param: 'R60', config: 'CLAMP' }, 5, ctx.Criteria.limits(), -60), false);
  assert.equal(ctx.TrendInline.warn({ item: 'IR', param: 'R60', config: 'HV+MV+N-LV+TANK' }, -60, ctx.Criteria.limits()), true);
  assert.equal(ctx.TrendForecast.limitsFor('IR', 'R60', 1000, ctx.Criteria.limits(), 'CORE-CLAMP').length, 0);
  assert.equal(ctx.TrendForecast.limitsFor('IR', 'R60', 1000, ctx.Criteria.limits(), 'LV-TANK').length, 1);
});
