'use strict';
// Migration 20261220000100_session_dedupe.sql + hàm save_session chạy trên Postgres thật (PGlite, trong bộ nhớ).
// Số liệu giả, số chế tạo / số BB giả. Kịch bản theo docs/hieu_chinh_trung.md mục D.
const test = require('node:test');
const assert = require('node:assert/strict');

// PGlite là gói dev: chưa `npm ci` thì bỏ qua (các test khác chạy không cần cài gói). CI chạy `npm ci` trước `npm test`.
let hasPglite = true;
try { require.resolve('@electric-sql/pglite'); } catch { hasPglite = false; }
if (!hasPglite) {
  test('save_session trên Postgres (PGlite)', { skip: 'chưa cài @electric-sql/pglite — chạy npm ci' }, () => {});
  return;
}
const { createDb, runMigration, addUser, asUser } = require('./pg-harness');

const MIG = '20261220000100_session_dedupe.sql';
const EDITOR = '00000000-0000-4000-8000-000000000001';
const VIEWER = '00000000-0000-4000-8000-000000000002';
const ADMIN = '00000000-0000-4000-8000-000000000003';

let db;
const eq = {};
test.before(async () => {
  db = await createDb({ until: MIG });
  await runMigration(db, MIG);
  await addUser(db, EDITOR, 'editor');
  await addUser(db, VIEWER, 'viewer');
  await addUser(db, ADMIN, 'admin');
  for (const sn of ['TEST-1', 'TEST-2', 'TEST-3', 'TEST-A', 'TEST-B', 'TEST-C', 'TEST-F']) {
    eq[sn] = (await db.query(`insert into public.equipment (class_code, serial_no) values ('MBA', $1) returning id`, [sn])).rows[0].id;
  }
});

const rows = (equipmentId, value) => [{ equipment_id: equipmentId, item: 'IR', param: 'R60', config: 'HV-LV+E', value: String(value) }];
async function save(user, o) {
  return asUser(db, user, async () => {
    const r = await db.query('select public.save_session($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) as r', [
      o.eq, JSON.stringify(Object.assign({ kind: 'PERIODIC', test_date: o.date || '2026-01-10', source: 'manual' }, o.session || {})),
      JSON.stringify(o.rows || rows(o.eq, o.value || 1000)), '[]', o.status || 'draft', o.id || null, o.mode || 'auto',
      o.reason || null, o.supersede || null, !!o.confirm]);
    return r.rows[0].r;
  });
}
const sessionsOf = async (equipmentId, all) => (await db.query(
  `select * from public.test_sessions where equipment_id = $1 ${all ? '' : "and status <> 'superseded'"} order by created_at`, [equipmentId])).rows;
const valueOf = async sessionId => Number((await db.query(
  "select value from public.measurements where session_id = $1 and item = 'IR' and param = 'R60'", [sessionId])).rows[0].value);

test('1. cùng một BBTN lưu 2 lần → 1 bản, lần 2 là cập nhật', async () => {
  const a = await save(EDITOR, { eq: eq['TEST-1'], session: { report_no: '12/BB-TN' }, value: 1000 });
  assert.equal(a.ok, true); assert.equal(a.action, 'inserted');
  const b = await save(EDITOR, { eq: eq['TEST-1'], session: { report_no: '12/BB-TN' }, value: 1100 });
  assert.equal(b.ok, true); assert.equal(b.action, 'updated'); assert.equal(b.id, a.id);
  assert.equal((await sessionsOf(eq['TEST-1'])).length, 1);
  assert.equal(await valueOf(a.id), 1100);
});

test('2. số BB khác khoảng trắng / chữ thường, tên file khác → nhận là trùng, cập nhật', async () => {
  const b = await save(EDITOR, { eq: eq['TEST-1'], session: { report_no: ' 12 / bb-tn ', source_file: 'ban sao.pdf' }, value: 1200 });
  assert.equal(b.action, 'updated');
  const s = await sessionsOf(eq['TEST-1']);
  assert.equal(s.length, 1);
  assert.equal(s[0].source_file, 'ban sao.pdf');
  assert.equal(s[0].report_no_norm, '12/BB-TN');
});

test('3. bản đã chốt: cần xác nhận; lưu nháp không hạ xuống nháp, ô đã đổi', async () => {
  const f = await save(EDITOR, { eq: eq['TEST-2'], status: 'final', value: 500 });
  assert.equal(f.status, 'final');
  const ask = await save(EDITOR, { eq: eq['TEST-2'], id: f.id, value: 550 });
  assert.equal(ask.ok, false); assert.equal(ask.code, 'FINAL_EXISTS');
  assert.equal(await valueOf(f.id), 500, 'chưa xác nhận thì không ghi');
  const ok = await save(EDITOR, { eq: eq['TEST-2'], id: f.id, value: 550, confirm: true });
  assert.equal(ok.action, 'updated'); assert.equal(ok.status, 'final');
  const s = await sessionsOf(eq['TEST-2']);
  assert.equal(s.length, 1); assert.equal(s[0].status, 'final');
  assert.equal(await valueOf(f.id), 550);
});

test('4. bấm "Lưu & chốt" 2 lần liền → 1 bản', async () => {
  const a = await save(EDITOR, { eq: eq['TEST-3'], status: 'final', date: '2026-02-01' });
  const b = await save(EDITOR, { eq: eq['TEST-3'], status: 'final', date: '2026-02-01', confirm: true });
  assert.equal(b.id, a.id);
  assert.equal((await sessionsOf(eq['TEST-3'])).length, 1);
});

test('5. cùng ngày khác số BB → CONFLICT_REPORT_NO; lần khác cần lý do → day_seq = 2', async () => {
  const a = await save(EDITOR, { eq: eq['TEST-3'], date: '2026-03-01', session: { report_no: 'BB-01' } });
  assert.equal(a.action, 'inserted');
  const c = await save(EDITOR, { eq: eq['TEST-3'], date: '2026-03-01', session: { report_no: 'BB-02' } });
  assert.equal(c.ok, false); assert.equal(c.code, 'CONFLICT_REPORT_NO');
  assert.equal(c.existing.id, a.id); assert.equal(c.existing.report_no, 'BB-01'); assert.equal(c.report_no, 'BB-02');
  const noReason = await save(EDITOR, { eq: eq['TEST-3'], date: '2026-03-01', session: { report_no: 'BB-02' }, mode: 'same_day_new' });
  assert.equal(noReason.code, 'NEED_REASON');
  const blank = await save(EDITOR, { eq: eq['TEST-3'], date: '2026-03-01', session: { report_no: 'BB-02' }, mode: 'same_day_new', reason: '   ' });
  assert.equal(blank.code, 'NEED_REASON');
  const second = await save(EDITOR, { eq: eq['TEST-3'], date: '2026-03-01', session: { report_no: 'BB-02' }, mode: 'same_day_new', reason: 'Đo lại sau khi sấy' });
  assert.equal(second.ok, true); assert.equal(second.day_seq, 2);
  const row = (await db.query('select day_seq, same_day_reason from public.test_sessions where id = $1', [second.id])).rows[0];
  assert.deepEqual(row, { day_seq: 2, same_day_reason: 'Đo lại sau khi sấy' });
  // lưu lại bản thứ 2 theo số BB → cập nhật đúng bản đó
  const again = await save(EDITOR, { eq: eq['TEST-3'], date: '2026-03-01', session: { report_no: 'BB-02' } });
  assert.equal(again.id, second.id); assert.equal(again.action, 'updated');
  // CSDL chặn trực tiếp lần 2 không lý do (ràng buộc CHECK)
  await assert.rejects(db.query(`insert into public.test_sessions (equipment_id, kind, test_date, day_seq) values ($1, 'PERIODIC', '2026-03-01', 3)`, [eq['TEST-3']]),
    /ck_day_seq_reason/);
});

test('6. thay thế → bản cũ superseded, không còn trong xu hướng / bản hiệu lực', async () => {
  const old = await save(EDITOR, { eq: eq['TEST-1'], date: '2026-04-01', value: 300, session: { report_no: 'BB-OLD' } });
  const nu = await save(EDITOR, { eq: eq['TEST-1'], date: '2026-04-01', value: 333, session: { report_no: 'BB-NEW' }, mode: 'supersede', supersede: old.id });
  assert.equal(nu.ok, true); assert.equal(nu.action, 'superseded'); assert.equal(nu.superseded_id, old.id);
  const o = (await db.query('select status, superseded_by from public.test_sessions where id = $1', [old.id])).rows[0];
  assert.deepEqual(o, { status: 'superseded', superseded_by: nu.id });
  const trend = (await db.query('select session_id from public.v_trend_delta where equipment_id = $1', [eq['TEST-1']])).rows.map(x => x.session_id);
  assert.ok(trend.includes(nu.id)); assert.ok(!trend.includes(old.id));
  const list = (await db.query('select id, status, superseded_by from public.v_session_list where id = $1', [old.id])).rows[0];
  assert.equal(list.superseded_by, nu.id, 'danh sách vẫn có bản cũ (app ẩn mặc định)');
  // mở lại bản cũ rồi lưu → báo đã thay thế, không ghi
  const stale = await save(EDITOR, { eq: eq['TEST-1'], date: '2026-04-01', id: old.id, session: { report_no: 'BB-OLD' } });
  assert.equal(stale.code, 'SUPERSEDED'); assert.equal(stale.superseded_by, nu.id);
  // số BB cũ được dùng lại sau khi thay thế (bản superseded không giữ khóa)
  assert.equal((await save(EDITOR, { eq: eq['TEST-1'], date: '2026-04-02', session: { report_no: 'BB-OLD' } })).action, 'inserted');
});

test('7. một số BB cho tổ 3 máy một pha A/B/C → 3 bản hợp lệ', async () => {
  for (const sn of ['TEST-A', 'TEST-B', 'TEST-C']) {
    const r = await save(EDITOR, { eq: eq[sn], date: '2026-05-05', session: { report_no: 'BB-TO-3P' } });
    assert.equal(r.ok, true, sn); assert.equal(r.action, 'inserted', sn);
  }
  const n = (await db.query("select count(*)::int n from public.test_sessions where report_no_norm = 'BB-TO-3P'")).rows[0].n;
  assert.equal(n, 3);
});

test('8. FAT không bị khóa trùng và không lưu được qua save_session', async () => {
  const fat = async () => db.query(`insert into public.test_sessions (equipment_id, kind, test_date, report_no, source, status)
    values ($1, 'FAT', '2020-01-01', 'TR-1', 'factory_import', 'final') returning id`, [eq['TEST-F']]);
  await fat(); await fat(); // hai bản FAT cùng ngày, cùng số → vẫn ghi được (luồng importFactory không đổi)
  const r = await save(EDITOR, { eq: eq['TEST-F'], date: '2020-01-01', session: { kind: 'FAT' } });
  assert.equal(r.code, 'BAD_INPUT');
  // FAT cùng ngày không chặn biên bản hiện trường cùng ngày
  assert.equal((await save(EDITOR, { eq: eq['TEST-F'], date: '2020-01-01' })).action, 'inserted');
});

test('9. tài khoản chỉ xem không gọi được hàm ghi', async () => {
  await assert.rejects(save(VIEWER, { eq: eq['TEST-2'], date: '2026-06-01' }), /Không có quyền ghi dữ liệu/);
  const n = (await db.query("select count(*)::int n from public.test_sessions where test_date = '2026-06-01'")).rows[0].n;
  assert.equal(n, 0);
});

test('lỗi trùng do sửa ngày đè lên bản khác → mã DUPLICATE, không lỗi thô', async () => {
  const a = await save(EDITOR, { eq: eq['TEST-2'], date: '2026-07-01' });
  const b = await save(EDITOR, { eq: eq['TEST-2'], date: '2026-07-02' });
  const r = await save(EDITOR, { eq: eq['TEST-2'], id: b.id, date: '2026-07-01' });
  assert.equal(r.ok, false); assert.equal(r.code, 'DUPLICATE');
  assert.equal((await db.query('select test_date::text d from public.test_sessions where id = $1', [b.id])).rows[0].d, '2026-07-02');
  assert.ok(a.id);
});

test('cập nhật giữ số BB cũ khi lần lưu không có số BB; khóa không gửi giữ giá trị cũ', async () => {
  const a = await save(EDITOR, { eq: eq['TEST-2'], date: '2026-08-01', session: { report_no: 'BB-K', remark: 'ghi chú', ambient_temp_c: 30 } });
  const b = await save(EDITOR, { eq: eq['TEST-2'], date: '2026-08-01', session: { ambient_temp_c: 31 } });
  assert.equal(b.id, a.id);
  const s = (await db.query('select report_no, remark, ambient_temp_c::float t, created_by from public.test_sessions where id = $1', [a.id])).rows[0];
  assert.deepEqual([s.report_no, s.remark, s.t, s.created_by], ['BB-K', 'ghi chú', 31, EDITOR]);
});

test('migration dừng khi CSDL còn biên bản trùng', async () => {
  const fresh = await createDb({ until: MIG });
  const e = (await fresh.query(`insert into public.equipment (class_code, serial_no) values ('MBA', 'TEST-D') returning id`)).rows[0].id;
  for (let i = 0; i < 2; i++) await fresh.query(`insert into public.test_sessions (equipment_id, kind, test_date) values ($1, 'PERIODIC', '2026-01-01')`, [e]);
  await assert.rejects(runMigration(fresh, MIG), /Còn 1 nhóm trùng/);
  await fresh.close();
});

test.after(async () => { if (db) await db.close(); });
