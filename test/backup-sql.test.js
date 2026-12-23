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

// PGlite không có pg_cron: dựng schema cron giả (cron.job, cron.alter_job cùng chữ ký) để thử backup_set_schedule
test('backup_set_schedule: báo lỗi rõ khi chưa có pg_cron', async () => {
  await assert.rejects(asUser(db, ADMIN, () => db.query('select public.backup_set_schedule(true, 2)')), /pg_cron/);
});

test('backup_set_schedule: admin đổi giờ (giờ VN → UTC), tắt, bật lại; người khác bị chặn; giờ sai bị từ chối', async () => {
  await db.exec(`
    create schema if not exists cron;
    create table cron.job (jobid bigserial primary key, jobname text, schedule text, active boolean not null default true);
    create function cron.alter_job(job_id bigint, schedule text default null, command text default null, database text default null,
                                   username text default null, active boolean default null) returns void language sql as
      $f$ update cron.job set schedule = coalesce(alter_job.schedule, job.schedule), active = coalesce(alter_job.active, job.active) where jobid = job_id $f$;`);
  await assert.rejects(asUser(db, ADMIN, () => db.query('select public.backup_set_schedule(true, 2)')), /lịch sao lưu hằng ngày/);
  await db.query(`insert into cron.job (jobname, schedule) values ('sao-luu-hang-ngay', '0 19 * * *'), ('sao-luu-kiem-tra', '*/5 * * * *')`);
  const set = (u, en, h) => asUser(db, u, async () => (await db.query('select public.backup_set_schedule($1, $2) as j', [en, h])).rows[0].j);
  assert.deepEqual(await set(ADMIN, true, 22), { name: 'sao-luu-hang-ngay', schedule: '0 15 * * *', active: true });
  assert.deepEqual(await set(ADMIN, true, 3), { name: 'sao-luu-hang-ngay', schedule: '0 20 * * *', active: true });
  assert.deepEqual(await set(ADMIN, false, null), { name: 'sao-luu-hang-ngay', schedule: '0 20 * * *', active: false });
  assert.deepEqual(await set(ADMIN, true, 0), { name: 'sao-luu-hang-ngay', schedule: '0 17 * * *', active: true });
  await assert.rejects(set(ADMIN, true, 24), /0 đến 23/);
  await assert.rejects(set(EDITOR, false, null), /admin/);
  await assert.rejects(set(VIEWER, true, 5), /admin/);
  const k = await db.query(`select schedule, active from cron.job where jobname = 'sao-luu-kiem-tra'`);
  assert.deepEqual(k.rows[0], { schedule: '*/5 * * * *', active: true });
});
