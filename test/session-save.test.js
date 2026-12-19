'use strict';
// Lưu biên bản không tạo bản trùng — phía app (js/domain/session-save.js, DB.saveField gọi save_session).
// CSDL thật (hàm save_session) được thử ở test/session-dedupe-sql.test.js. Số chế tạo / số BB giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, DOMAIN } = require('./harness');

const plain = x => JSON.parse(JSON.stringify(x));
const codeErr = (w, info) => new w.SessionSave.SaveCodeError(info);
const EXIST = { id: 'ts-old', report_no: 'BB-01', status: 'draft', test_date: '2026-03-01', day_seq: 1 };

test('run: lưu thẳng khi CSDL không hỏi gì', async () => {
  const w = load(DOMAIN), calls = [];
  const r = await w.SessionSave.run(async o => { calls.push(plain(o)); return { id: 'a', action: 'inserted' }; }, w.SessionSave.silentAsk);
  assert.equal(r.id, 'a');
  assert.deepEqual(calls, [{}]);
});

test('run: bản đã chốt → hỏi; đồng ý thì gửi lại kèm xác nhận, từ chối thì không ghi', async () => {
  const w = load(DOMAIN);
  const save = calls => async o => { calls.push(plain(o)); if (!o.confirmFinal) throw codeErr(w, { code: 'FINAL_EXISTS', existing: EXIST }); return { id: 'x', action: 'updated' }; };
  const yes = [], no = [];
  assert.equal((await w.SessionSave.run(save(yes), { confirmFinal: async () => true })).action, 'updated');
  assert.deepEqual(yes, [{}, { confirmFinal: true }]);
  assert.equal(await w.SessionSave.run(save(no), { confirmFinal: async () => false }), null);
  assert.equal(no.length, 1);
});

test('run: khác số BB cùng ngày → 3 lựa chọn đổi đúng tham số gửi CSDL', async () => {
  const w = load(DOMAIN);
  const conflict = { code: 'CONFLICT_REPORT_NO', existing: EXIST, report_no: 'BB-02' };
  const runWith = async choice => {
    const calls = [];
    await w.SessionSave.run(async o => { calls.push(plain(o)); if (calls.length === 1) throw codeErr(w, conflict); return { id: 'n' }; },
      { confirmFinal: async () => true, conflict: async () => choice });
    return calls[1];
  };
  assert.deepEqual(await runWith({ choice: 'update' }), { sessionId: 'ts-old' });
  assert.deepEqual(await runWith({ choice: 'same_day_new', reason: ' Đo lại sau sấy ' }), { mode: 'same_day_new', sameDayReason: 'Đo lại sau sấy' });
  assert.deepEqual(await runWith({ choice: 'supersede' }), { mode: 'supersede', supersedeId: 'ts-old' });
  assert.equal(await w.SessionSave.run(async () => { throw codeErr(w, conflict); }, w.SessionSave.silentAsk), null, 'tự lưu hàng loạt: không hỏi, không ghi');
});

test('run: "Lưu thành biên bản mới" khi đã có bản cùng ngày → hỏi trước, không có lựa chọn cập nhật', async () => {
  const w = load(DOMAIN), seen = [], calls = [];
  const r = await w.SessionSave.run(async o => { calls.push(plain(o)); return { id: 'n2', action: 'inserted' }; },
    { conflict: async (info, o) => { seen.push(plain(o)); return { choice: 'same_day_new', reason: 'Lần 2' }; } },
    { asNew: true, existing: EXIST, reportNo: 'BB-02' });
  assert.equal(r.id, 'n2');
  assert.deepEqual(seen, [{ asNew: true }]);
  assert.deepEqual(calls, [{ mode: 'same_day_new', sameDayReason: 'Lần 2' }], 'không gửi lần lưu thường (sẽ cập nhật bản cũ)');
  const calls2 = [];
  await w.SessionSave.run(async o => { calls2.push(plain(o)); return { id: 'n3' }; }, w.SessionSave.silentAsk, { asNew: true });
  assert.deepEqual(calls2, [{ newOnly: true }], 'chưa có bản cùng ngày: lưu mới, không gửi bản đang mở');
});

test('run: lỗi không có mã hỏi được (DUPLICATE, lỗi mạng) → báo lỗi nguyên văn', async () => {
  const w = load(DOMAIN);
  await assert.rejects(w.SessionSave.run(async () => { throw codeErr(w, { code: 'DUPLICATE', message: 'Đã có biên bản trùng' }); }, w.SessionSave.silentAsk), /Đã có biên bản trùng/);
  await assert.rejects(w.SessionSave.run(async () => { throw new Error('mất mạng'); }, w.SessionSave.silentAsk), /mất mạng/);
});

test('describe: câu báo tiếng Việt nêu ngày, số chế tạo, hai số BB', () => {
  const w = load(DOMAIN);
  const t = w.SessionSave.describe({ code: 'CONFLICT_REPORT_NO', existing: EXIST, report_no: 'BB-02' }, 'TEST-9');
  assert.equal(t, 'Đã có biên bản ngày 01/03/2026 của TEST-9, số BB BB-01 (nháp). Biên bản đang mở có số BB BB-02.');
  assert.match(w.SessionSave.describe({ code: 'FINAL_EXISTS', existing: Object.assign({}, EXIST, { status: 'final' }) }, 'TEST-9'), /đã chốt\. Cập nhật bản đã chốt\?$/);
  assert.equal(w.SessionSave.normReportNo(' 12 / bb-tn '), '12/BB-TN');
});

test('diffValues / mergeValues: mặc định chỉ điền ô trống; ô đọc mới trống không xóa số đã lưu', () => {
  const w = load(DOMAIN);
  const T = w.EquipmentTypes.get('MBA'), schema = T.buildSchema(T.defaultCfg());
  const saved = { 'meta.serial': 'TEST-1', 'ir.meas.r0.r60': '29200', 'ir.meas.r0.r15': '', 'ir.t': '30', 'b.hv.meas.c1.A': '537.78' };
  const fresh = { 'meta.serial': 'TEST-1', 'ir.meas.r0.r60': '29300', 'ir.meas.r0.r15': '22400', 'ir.t': '30.0', 'b.hv.meas.c1.A': '' };
  const d = w.SessionSave.diffValues(saved, fresh, schema);
  assert.deepEqual(plain(d.map(x => [x.key, x.fill])), [['ir.meas.r0.r15', true], ['ir.meas.r0.r60', false]], '30 ≡ 30.0; ô đọc mới trống bỏ qua');
  assert.match(d[0].label, /R15/);
  assert.deepEqual(plain(w.SessionSave.mergeValues(saved, fresh)), Object.assign({}, saved, { 'ir.meas.r0.r15': '22400' }));
  assert.equal(w.SessionSave.mergeValues(saved, fresh, ['ir.meas.r0.r60'])['ir.meas.r0.r60'], '29300');
  assert.equal(w.SessionSave.mergeValues(saved, fresh, ['ir.meas.r0.r60'])['ir.meas.r0.r15'], '', 'ô không chọn giữ nguyên');
});

// ---------------------------------------------------------------- DB.saveField → rpc save_session
function setupDb(rpcResult) {
  const log = [];
  const api = () => {
    const q = { op: 'select', single: false };
    const b = {
      select() { return b; }, eq() { return b; }, neq() { return b; }, ilike() { return b; }, limit() { return b; },
      insert(x) { q.op = 'insert'; q.body = x; return b; }, update() { q.op = 'update'; return b; },
      single() { q.single = true; return b; },
      then(res, rej) {
        const data = q.op === 'insert' ? (q.single ? { id: 'eq-new' } : [{ id: 'eq-new' }]) : [];
        return Promise.resolve({ data, error: null }).then(res, rej);
      },
    };
    return b;
  };
  const client = { from: () => api(), rpc: async (fn, args) => { log.push([fn, args]); return typeof rpcResult === 'function' ? rpcResult(args) : rpcResult; }, auth: {} };
  const ctx = load(['js/domain/common.js', 'js/domain/session-save.js', 'js/data/db.js'], { localStorage: { 'bbtn-mba.supabase': JSON.stringify({ url: 'https://demo.supabase.co', key: 'k' }) } });
  ctx.document.dispatchEvent = () => {};
  ctx.CustomEvent = function () {};
  ctx.supabase = { createClient: () => client };
  assert.ok(ctx.DB.connect());
  return { ctx, log };
}
const pack = () => ({ mainRef: 'm', refs: [{ key: 'm', class_code: 'MBA', serial_no: 'TEST-1' }],
  rows: [{ eq: 'm', item: 'IR', param: 'R60', value: 1 }], session: { test_date: '2026-01-02', source: 'field_app', report_no: 'BB-1' }, findings: [] });

test('DB.saveField gửi save_session: bản đang mở, chế độ, lý do; không gửi state.db trong app_state', async () => {
  const { ctx, log } = setupDb({ data: { ok: true, id: 'ts-9', action: 'updated', status: 'final', n: 1, day_seq: 1 }, error: null });
  const state = { v: {}, cfg: {}, db: { sessionId: 'ts-9' } };
  const r = await ctx.DB.saveField(pack(), state, 'draft');
  assert.deepEqual(plain(r), { id: 'ts-9', n: 1, equipmentId: 'eq-new', action: 'updated', status: 'final', daySeq: 1, supersededId: null });
  const [fn, a] = log[0];
  assert.equal(fn, 'save_session');
  assert.equal(a.p_session_id, 'ts-9'); assert.equal(a.p_mode, 'auto'); assert.equal(a.p_status, 'draft');
  assert.equal(a.p_session.baseline_reset, null, 'biên bản lập trên app luôn gửi baseline_reset');
  assert.equal(a.p_session.app_state.db, undefined);
  assert.equal(a.p_measurements[0].equipment_id, 'eq-new');
  await ctx.DB.saveField(pack(), state, 'draft', { newOnly: true });
  assert.equal(log[1][1].p_session_id, null, 'Lưu thành biên bản mới không gửi bản đang mở');
  await ctx.DB.saveField(pack(), state, 'draft', { mode: 'same_day_new', sameDayReason: 'Lần 2', confirmFinal: true });
  assert.equal(log[2][1].p_mode, 'same_day_new'); assert.equal(log[2][1].p_same_day_reason, 'Lần 2'); assert.equal(log[2][1].p_confirm_final, true);
});

test('DB.saveField: CSDL trả mã → lỗi có mã; CSDL chưa chạy migration → chặn lưu, báo rõ', async () => {
  const a = setupDb({ data: { ok: false, code: 'CONFLICT_REPORT_NO', message: 'khác số BB', existing: EXIST }, error: null });
  await assert.rejects(a.ctx.DB.saveField(pack(), { v: {}, cfg: {} }, 'draft'), e => e.code === 'CONFLICT_REPORT_NO' && e.info.existing.id === 'ts-old');
  const b = setupDb({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.save_session' } });
  await assert.rejects(b.ctx.DB.saveField(pack(), { v: {}, cfg: {} }, 'draft'), /CSDL chưa cập nhật.*20261220000100/);
});
