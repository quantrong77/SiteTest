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
    create table cron.job (jobid bigserial primary key, jobname text, schedule text, command text, active boolean not null default true);
    create function cron.alter_job(job_id bigint, schedule text default null, command text default null, database text default null,
                                   username text default null, active boolean default null) returns void language sql as
      $f$ update cron.job set schedule = coalesce(alter_job.schedule, job.schedule), command = coalesce(alter_job.command, job.command),
                 active = coalesce(alter_job.active, job.active) where jobid = job_id $f$;`);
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

test('backup_set_schedule: các ngày trong tháng — giờ VN từ 07:00 giữ ngày; trước 07:00 lùi một ngày UTC, ngày 1 → 28–31 kèm điều kiện ngày VN', async () => {
  const set = (u, en, h, d) => asUser(db, u, async () => (await db.query('select public.backup_set_schedule($1, $2, $3) as j', [en, h, d])).rows[0].j);
  const cmd = async () => (await db.query(`select command from cron.job where jobname = 'sao-luu-hang-ngay'`)).rows[0].command;
  assert.deepEqual(await set(ADMIN, true, 9, [20, 1, 10, 10]), { name: 'sao-luu-hang-ngay', schedule: '0 2 1,10,20 * *', active: true });
  assert.match(await cmd(), /net\.http_post[\s\S]*"kind":"auto"[\s\S]*Asia\/Ho_Chi_Minh[\s\S]*'\{1,10,20\}'::int\[\]/);
  assert.deepEqual(await set(ADMIN, true, 2, [1, 15]), { name: 'sao-luu-hang-ngay', schedule: '0 19 14,28,29,30,31 * *', active: true });
  assert.match(await cmd(), /'\{1,15\}'::int\[\]/);
  assert.deepEqual(await set(ADMIN, true, 6, [5, 28]), { name: 'sao-luu-hang-ngay', schedule: '0 23 4,27 * *', active: true });
  // Tắt giữ nguyên lịch và lệnh; hằng ngày bỏ điều kiện ngày
  assert.deepEqual(await set(ADMIN, false, null, null), { name: 'sao-luu-hang-ngay', schedule: '0 23 4,27 * *', active: false });
  assert.match(await cmd(), /'\{5,28\}'/);
  assert.deepEqual(await set(ADMIN, true, 2, []), { name: 'sao-luu-hang-ngay', schedule: '0 19 * * *', active: true });
  const c = await cmd();
  assert.match(c, /net\.http_post/);
  assert.doesNotMatch(c, /where extract/);
  await assert.rejects(set(ADMIN, true, 2, [29]), /1 đến 28/);
  await assert.rejects(set(ADMIN, true, 2, [0]), /1 đến 28/);
  await assert.rejects(set(ADMIN, true, null, [3]), /giờ/);
  await assert.rejects(set(EDITOR, true, 2, [3]), /admin/);
  // Điều kiện ngày trong lệnh là SQL hợp lệ
  await set(ADMIN, true, 9, [3]);
  const where = /where (extract[\s\S]*)$/.exec(await cmd())[1];
  const r = await db.query(`select (${where}) as ok, extract(day from now() at time zone 'Asia/Ho_Chi_Minh')::int as d`);
  assert.equal(r.rows[0].ok, r.rows[0].d === 3);
});
