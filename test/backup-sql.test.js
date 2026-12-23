'use strict';
// Migration 20261223000200_backup_runs.sql trên Postgres thật (PGlite): chạy được khi chưa bật pg_cron / pg_net (chỉ báo),
// chỉ admin xem nhật ký sao lưu, không ai sửa được qua API, bảng cài đặt bị khóa, hàm kiểm tra cài đặt chỉ cho admin.
// Người dùng giả.
const test = require('node:test');
const assert = require('node:assert/strict');

let hasPglite = true;
try { require.resolve('@electric-sql/pglite'); } catch { hasPglite = false; }
if (!hasPglite) {
  test('backup_runs trên Postgres (PGlite)', { skip: 'chưa cài @electric-sql/pglite — chạy npm ci' }, () => {});
  return;
}
const { createDb, addUser, asUser } = require('./pg-harness');

const ADMIN = '00000000-0000-4000-8000-0000000000b1';
const EDITOR = '00000000-0000-4000-8000-0000000000b2';
const VIEWER = '00000000-0000-4000-8000-0000000000b3';
let db;

test.before(async () => {
  db = await createDb();
  await addUser(db, ADMIN, 'admin');
  await addUser(db, EDITOR, 'editor');
  await addUser(db, VIEWER, 'viewer');
  // Edge Function ghi bằng service role (vượt RLS)
  await db.query(`insert into public.backup_runs (kind, status, folder_name, n_rows) values ('auto', 'done', '2026-12-23_0200', 123)`);
});

test('migration chạy khi chưa có pg_cron / pg_net; bảng có sẵn', async () => {
  const r = await db.query(`select count(*)::int n from public.backup_runs`);
  assert.equal(r.rows[0].n, 1);
});

test('chỉ admin xem nhật ký sao lưu; biên tập / chỉ xem thấy trống', async () => {
  const see = (u) => asUser(db, u, async () => (await db.query('select folder_name from public.backup_runs')).rows);
  assert.equal((await see(ADMIN)).length, 1);
  assert.equal((await see(EDITOR)).length, 0);
  assert.equal((await see(VIEWER)).length, 0);
});

test('không ai thêm / sửa / xóa nhật ký qua API (kể cả admin) — chỉ Edge Function', async () => {
  await assert.rejects(asUser(db, ADMIN, () => db.query(`insert into public.backup_runs (kind) values ('manual')`)), /row-level security/);
  await asUser(db, ADMIN, () => db.query(`update public.backup_runs set status = 'error'`));
  await asUser(db, ADMIN, () => db.query(`delete from public.backup_runs`));
  const r = await db.query(`select status from public.backup_runs`);
  assert.deepEqual(r.rows.map(x => x.status), ['done']);
});

test('bảng cài đặt (thư mục Drive) không đọc / ghi được qua API', async () => {
  await db.query(`insert into public.backup_settings (id, root_folder_id) values (1, 'thu-muc-gia')`);
  const rows = await asUser(db, ADMIN, async () => (await db.query('select * from public.backup_settings')).rows);
  assert.equal(rows.length, 0);
  await assert.rejects(asUser(db, ADMIN, () => db.query(`insert into public.backup_settings (id) values (2)`)), /row-level security/);
});

test('backup_setup_status: admin xem tình trạng cài đặt (chưa có pg_cron → false), người khác bị chặn', async () => {
  const r = await asUser(db, ADMIN, async () => (await db.query('select public.backup_setup_status() as s')).rows[0].s);
  assert.equal(r.cron, false);
  assert.equal(r.net, false);
  assert.deepEqual(r.jobs, []);
  await assert.rejects(asUser(db, VIEWER, () => db.query('select public.backup_setup_status()')), /admin|quyền/i);
  await assert.rejects(asUser(db, EDITOR, () => db.query('select public.backup_setup_status()')), /admin|quyền/i);
});
