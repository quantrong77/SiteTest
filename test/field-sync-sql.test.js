'use strict';
// Migration 20261222000100_field_sync.sql chạy trên Postgres thật (PGlite, trong bộ nhớ): nhiều người nhập chung một biên bản
// từ hiện trường, gửi từng ô kèm số cũ, gửi lại khi mất sóng, chốt chặn lưu đè. Người dùng / số chế tạo giả.
const test = require('node:test');
const assert = require('node:assert/strict');

let hasPglite = true;
try { require.resolve('@electric-sql/pglite'); } catch { hasPglite = false; }
if (!hasPglite) {
  test('field_push trên Postgres (PGlite)', { skip: 'chưa cài @electric-sql/pglite — chạy npm ci' }, () => {});
  return;
}
const { createDb, addUser, asUser } = require('./pg-harness');

const EDITOR = '00000000-0000-4000-8000-0000000000e1';
const FIELD1 = '00000000-0000-4000-8000-0000000000f1';
const FIELD2 = '00000000-0000-4000-8000-0000000000f2';
const FIELD3 = '00000000-0000-4000-8000-0000000000f3'; // không được giao
const VIEWER = '00000000-0000-4000-8000-0000000000a1';

let db, eqId, sid;
const q1 = async (user, sql, args = []) => asUser(db, user, async () => (await db.query(sql, args)).rows[0]);
const rpc = (user, fn, ...args) => q1(user, `select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(', ')}) as r`, args).then(x => x.r);
const push = (user, edits) => rpc(user, 'field_push', sid, JSON.stringify(edits));
const state = async () => (await db.query('select app_state, field_rev, field_phase from public.test_sessions where id = $1', [sid])).rows[0];
const saveAsEditor = (appState, status = 'draft') => rpc(EDITOR, 'save_session', eqId,
  JSON.stringify({ kind: 'PERIODIC', test_date: '2026-12-22', source: 'field_app', app_state: appState }),
  '[]', '[]', status, sid, 'auto', null, null, false);

test.before(async () => {
  db = await createDb();
  await addUser(db, EDITOR, 'editor');
  await addUser(db, FIELD1, 'field');
  await addUser(db, FIELD2, 'field');
  await addUser(db, FIELD3, 'field');
  await addUser(db, VIEWER, 'viewer');
  await db.query(`update public.app_users set full_name = 'Người hiện trường 1' where user_id = $1`, [FIELD1]);
  eqId = (await db.query(`insert into public.equipment (class_code, serial_no) values ('MC', 'TEST-HT-1') returning id`)).rows[0].id;
  const r = await saveAsEditor({ v: { 'meta.serial': 'TEST-HT-1' }, cfg: { breaks: 2 } });
  assert.equal(r.ok, true, JSON.stringify(r));
  sid = r.id;
});

test('văn phòng bật giai đoạn hiện trường và giao người; người hiện trường thấy phiếu của mình', async () => {
  assert.equal((await rpc(EDITOR, 'field_set_phase', sid, 'open')).ok, true);
  const people = await rpc(EDITOR, 'field_people');
  assert.ok(people.some(p => p.user_id === FIELD1) && !people.some(p => p.user_id === VIEWER));
  assert.equal((await rpc(EDITOR, 'field_set_assignees', sid, `{${VIEWER}}`)).code, 'BAD_INPUT', 'không giao cho tài khoản chỉ xem');
  assert.equal((await rpc(EDITOR, 'field_set_assignees', sid, `{${FIELD1},${FIELD2}}`)).n, 2);
  const jobs = await rpc(FIELD1, 'field_my_jobs', false);
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].serial_no, 'TEST-HT-1');
  assert.equal(jobs[0].phase, 'open');
  assert.deepEqual(await rpc(FIELD3, 'field_my_jobs', false), [], 'người không được giao không thấy');
  assert.equal((await rpc(EDITOR, 'field_my_jobs', true)).length, 1, 'văn phòng xem tất cả');
  assert.deepEqual(await rpc(FIELD1, 'field_people'), [], 'người hiện trường không xem danh sách người dùng');
});

test('gửi từng ô: ghi vào app_state.v, tăng phiên bản, giữ lịch sử', async () => {
  const rev0 = (await state()).field_rev;
  const r = await push(FIELD1, [{ cid: 'c1', k: 'v:ir.A.r60', old: '', val: '1200' }, { cid: 'c2', k: 'v:ir.B.r60', old: '', val: '1250' }]);
  assert.equal(r.ok, true);
  assert.deepEqual(r.applied, ['c1', 'c2']);
  assert.equal(r.rev, rev0 + 2);
  const s = await state();
  assert.equal(s.app_state.v['ir.A.r60'], '1200');
  assert.equal(s.app_state.v['meta.serial'], 'TEST-HT-1', 'ô khác giữ nguyên');
  assert.equal(s.app_state.cfg.breaks, 2);
  const log = (await db.query('select k, old_val, new_val, user_id from public.field_edits where session_id = $1 order by rev', [sid])).rows;
  assert.deepEqual(log.map(x => [x.k, x.old_val, x.new_val, x.user_id]), [['v:ir.A.r60', '', '1200', FIELD1], ['v:ir.B.r60', '', '1250', FIELD1]]);
});

test('hai người sửa cùng ô: người sau thấy xung đột (số trên CSDL, ai nhập), chọn ghi đè thì mới ghi', async () => {
  const r = await push(FIELD2, [{ cid: 'd1', k: 'v:ir.A.r60', old: '', val: '1300' }]);
  assert.deepEqual(r.applied, []);
  assert.equal(r.conflicts.length, 1);
  assert.equal(r.conflicts[0].cur, '1200');
  assert.equal(r.conflicts[0].by, 'Người hiện trường 1');
  assert.equal((await state()).app_state.v['ir.A.r60'], '1200', 'không ghi đè');
  const rev1 = (await state()).field_rev;
  const same = await push(FIELD2, [{ cid: 'd2', k: 'v:ir.B.r60', old: '', val: '1250' }]);
  assert.deepEqual(same.applied, ['d2'], 'nhập trùng số người kia: không báo xung đột');
  assert.equal(same.rev, rev1, 'trùng số không tăng phiên bản');
  const f = await push(FIELD2, [{ cid: 'd3', k: 'v:ir.A.r60', old: '', val: '1300', force: true }]);
  assert.deepEqual(f.applied, ['d3']);
  assert.equal((await state()).app_state.v['ir.A.r60'], '1300');
});

test('mất sóng gửi lại cùng mã lần sửa: không ghi hai lần', async () => {
  const a = await push(FIELD1, [{ cid: 'e1', k: 'v:dcr.A', old: '', val: '45,2' }]);
  const b = await push(FIELD1, [{ cid: 'e1', k: 'v:dcr.A', old: '', val: '45,2' }]);
  assert.deepEqual(b.applied, ['e1']);
  assert.equal(b.rev, a.rev);
  assert.equal((await db.query(`select count(*)::int n from public.field_edits where client_id = 'e1'`)).rows[0].n, 1);
});

test('xóa số và bỏ / bật hạng mục (cfg.skip)', async () => {
  await push(FIELD1, [{ cid: 'g1', k: 'v:dcr.A', old: '45,2', val: '' }, { cid: 'g2', k: 'skip:oltc', old: '', val: '1' }]);
  let s = await state();
  assert.ok(!('dcr.A' in s.app_state.v));
  assert.equal(s.app_state.cfg.skip.oltc, true);
  await push(FIELD1, [{ cid: 'g3', k: 'skip:oltc', old: '1', val: '' }]);
  s = await state();
  assert.ok(!('oltc' in s.app_state.cfg.skip));
});

test('cấu hình thiết bị (cfg:…): ghi vào app_state.cfg, so theo nội dung JSON, có xung đột; khóa / JSON lạ bị từ chối', async () => {
  assert.equal((await rpc(FIELD1, 'field_pull', sid, 0)).cfg, true);
  let r = await push(FIELD1, [{ cid: 'k1', k: 'cfg:breaks', old: '2', val: '4' }, { cid: 'k2', k: 'cfg:hdr', old: '{}', val: '{"b":"x","a":1}' }]);
  assert.deepEqual(r.applied, ['k1', 'k2'], 'khóa chưa có trên CSDL (app dùng mặc định) không tính là xung đột');
  let s = await state();
  assert.equal(s.app_state.cfg.breaks, 4);
  assert.deepEqual(s.app_state.cfg.hdr, { a: 1, b: 'x' });
  r = await push(FIELD2, [{ cid: 'k3', k: 'cfg:breaks', old: '2', val: '1' }, { cid: 'k4', k: 'cfg:hdr', old: '{"a":1,"b":"x"}', val: '{"a":2}' }]);
  assert.deepEqual(r.conflicts.map(c => [c.k, c.cur, c.val]), [['cfg:breaks', '4', '1']]);
  assert.deepEqual(r.applied, ['k4']);
  r = await push(FIELD1, [{ cid: 'k5', k: 'cfg:x', val: 'không phải json' }, { cid: 'k6', k: 'cfg:skip', val: '{}' }, { cid: 'k7', k: 'cfg:pickSub', val: '"a"' }, { cid: 'k8', k: 'v:cfg.ok', old: '', val: '1' }]);
  assert.deepEqual(r.errors.map(e => e.cid), ['k5', 'k6', 'k7']);
  assert.deepEqual(r.applied, ['k8'], 'ô khác trong lượt vẫn ghi');
  await push(FIELD1, [{ cid: 'k9', k: 'cfg:hdr', old: '{"a":2}', val: '' }, { cid: 'k10', k: 'cfg:breaks', old: '4', val: '2' }]);
  s = await state();
  assert.deepEqual(s.app_state.cfg, { breaks: 2, skip: {} });
});

test('ô không hợp lệ bị từ chối riêng, các ô khác vẫn ghi', async () => {
  const r = await push(FIELD1, [{ cid: 'h1', k: 'meta:x', val: '1' }, { cid: 'h2', k: "v:x'; drop table", val: '1' }, { cid: 'h3', k: 'v:ir.C.r60', old: '', val: '1180' }]);
  assert.equal(r.errors.length, 2);
  assert.deepEqual(r.applied, ['h3']);
  assert.equal((await push(FIELD1, { not: 'array' })).code, 'BAD_INPUT');
});

test('lấy số mới: cả biên bản lần đầu, sau đó chỉ ô đổi (giá trị mới nhất, ai nhập)', async () => {
  const full = await rpc(FIELD2, 'field_pull', sid, 0);
  assert.equal(full.full, true);
  assert.equal(full.app_state.v['ir.C.r60'], '1180');
  const since = full.rev;
  await push(FIELD1, [{ cid: 'p1', k: 'v:ir.C.r60', old: '1180', val: '1190' }, { cid: 'p2', k: 'v:ir.C.r60', old: '1190', val: '1195' }]);
  const d = await rpc(FIELD2, 'field_pull', sid, since);
  assert.equal(d.full, false);
  assert.deepEqual(d.changes.map(c => [c.k, c.val, c.by]), [['v:ir.C.r60', '1195', 'Người hiện trường 1']]);
});

test('quyền: chỉ xem / không được giao thì không nhập, không đọc; không ghi thẳng vào lịch sử', async () => {
  await assert.rejects(() => push(VIEWER, [{ cid: 'x1', k: 'v:a', val: '1' }]), /quyền/);
  await assert.rejects(() => push(FIELD3, [{ cid: 'x2', k: 'v:a', val: '1' }]), /quyền/);
  await assert.rejects(() => rpc(FIELD3, 'field_pull', sid, 0), /quyền/);
  await assert.rejects(() => q1(FIELD1, `insert into public.field_edits (session_id, rev, client_id, k) values ($1, 99, 'z', 'v:a')`, [sid]), /row-level security/);
  await assert.rejects(() => rpc(FIELD1, 'save_session', eqId, JSON.stringify({ kind: 'PERIODIC', test_date: '2026-12-22' }), '[]', '[]', 'draft', sid, 'auto', null, null, false), /quyền/);
  await assert.rejects(() => rpc(FIELD1, 'field_set_phase', sid, 'open'), /quyền/, 'người hiện trường không mở / bật giai đoạn');
  await assert.rejects(() => rpc(FIELD1, 'field_set_assignees', sid, `{${FIELD3}}`), /quyền/);
});

test('chốt chặn: đang nhập hiện trường thì văn phòng không lưu đè cả biên bản; báo xong rồi thì lưu được', async () => {
  await assert.rejects(() => saveAsEditor({ v: { 'meta.serial': 'TEST-HT-1' }, cfg: {} }), /đang nhập ở hiện trường/);
  assert.equal((await state()).app_state.v['ir.A.r60'], '1300', 'số hiện trường còn nguyên');
  const done = await rpc(FIELD1, 'field_set_phase', sid, 'done');
  assert.equal(done.ok, true);
  assert.equal((await push(FIELD2, [{ cid: 'y1', k: 'v:ir.A.r60', old: '1300', val: '1' }])).code, 'CLOSED', 'đã báo xong: hiện trường không nhập tiếp');
  const s = await state();
  const r = await saveAsEditor(Object.assign({}, s.app_state, { v: Object.assign({}, s.app_state.v, { 'meta.temp': '30' }) }));
  assert.equal(r.ok, true, JSON.stringify(r));
});

test('văn phòng mở lại: máy hiện trường có phiên bản cũ phải tải lại cả biên bản', async () => {
  const before = (await state()).field_rev;
  const o = await rpc(EDITOR, 'field_set_phase', sid, 'open');
  assert.equal(o.rev, before + 1);
  const p = await rpc(FIELD2, 'field_pull', sid, before);
  assert.equal(p.full, true);
  assert.equal(p.app_state.v['meta.temp'], '30', 'thấy số văn phòng vừa lưu');
  assert.equal((await rpc(FIELD2, 'field_pull', sid, o.rev)).full, false);
});

test('biên bản đã chốt: không nhập hiện trường nữa', async () => {
  assert.equal((await rpc(EDITOR, 'field_set_phase', sid, null)).ok, true);
  const s = await state();
  const fin = await saveAsEditor(s.app_state, 'final');
  assert.equal(fin.ok, true, JSON.stringify(fin));
  assert.equal((await push(EDITOR, [{ cid: 'z1', k: 'v:a', val: '1' }])).code, 'FINAL');
  assert.equal((await rpc(EDITOR, 'field_set_phase', sid, 'open')).code, 'FINAL');
  assert.deepEqual(await rpc(FIELD1, 'field_my_jobs', false), []);
});

test('vai trò field hợp lệ trong app_users; vai trò lạ bị chặn', async () => {
  await assert.rejects(() => db.query(`update public.app_users set role = 'boss' where user_id = $1`, [FIELD3]), /app_users_role_check/);
});
