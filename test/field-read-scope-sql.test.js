'use strict';
// Migration 20261225000100_field_read_scope.sql (PGlite): vai trò Hiện trường chỉ đọc biên bản được giao và lịch sử
// của chính thiết bị đó; trạm / ngăn / thiết bị / biên bản khác bị ẩn. Viewer đọc như cũ. Tên, số chế tạo giả.
const test = require('node:test');
const assert = require('node:assert/strict');

let hasPglite = true;
try { require.resolve('@electric-sql/pglite'); } catch { hasPglite = false; }
if (!hasPglite) {
  test('phạm vi đọc của vai trò Hiện trường (PGlite)', { skip: 'chưa cài @electric-sql/pglite — chạy npm ci' }, () => {});
  return;
}
const { createDb, addUser, asUser } = require('./pg-harness');

const EDITOR = '00000000-0000-4000-8000-0000000000e1';
const P1 = '00000000-0000-4000-8000-0000000000f1';     // được giao biên bản của MBA-A và TI pha A
const P2 = '00000000-0000-4000-8000-0000000000f2';     // hiện trường, chưa được giao gì
const VIEWER = '00000000-0000-4000-8000-0000000000a1';
const NONE = '00000000-0000-4000-8000-0000000000b1';

let db;
const id = {};
const one = async (sql, args) => (await db.query(sql, args)).rows[0].id;
const rpc = (user, fn, ...args) => asUser(db, user, async () =>
  (await db.query(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(', ')}) as r`, args)).rows[0].r);
// tên / mã thấy được khi đọc bảng như người dùng
const seen = (user, sql) => asUser(db, user, async () => (await db.query(sql)).rows.map(r => r.k).sort());

test.before(async () => {
  db = await createDb();
  await db.exec('grant select, insert on storage.objects to authenticated;');
  await db.exec('begin');
  await addUser(db, EDITOR, 'editor');
  await addUser(db, P1, 'field');
  await addUser(db, P2, 'field');
  await addUser(db, VIEWER, 'viewer');
  await addUser(db, NONE, 'none');
  // danh mục giả: trạm A (ngăn A1), trạm B (ngăn B1)
  id.stA = await one(`insert into public.substations (name) values ('TRAM-GIA-A') returning id`);
  id.stB = await one(`insert into public.substations (name) values ('TRAM-GIA-B') returning id`);
  id.bayA = await one('insert into public.bays (substation_id, code) values ($1, $2) returning id', [id.stA, 'A1']);
  id.bayB = await one('insert into public.bays (substation_id, code) values ($1, $2) returning id', [id.stB, 'B1']);
  const eq = (cls, sn, bay, st, parent = null) => one(
    'insert into public.equipment (class_code, serial_no, bay_id, substation_id, parent_id) values ($1, $2, $3, $4, $5) returning id',
    [cls, sn, bay, st, parent]);
  id.mba = await eq('MBA', 'MBA-A', id.bayA, id.stA);
  id.su = await eq('SU', 'SU-A-1', null, id.stA, id.mba);             // sứ của MBA-A
  id.other = await eq('MBA', 'MBA-B', id.bayB, id.stB);
  id.tiA = await eq('TI', 'TI-A', id.bayA, id.stA);
  id.tiB = await eq('TI', 'TI-B', id.bayA, id.stA);
  id.tiC = await eq('TI', 'TI-C', id.bayA, id.stA);
  id.grp = await one(`insert into public.equipment_groups (kind, class_code, name, bay_id) values ('SET_3P', 'TI', 'Bộ TI giả', $1) returning id`, [id.bayA]);
  for (const [e, ph] of [[id.tiA, 'A'], [id.tiB, 'B'], [id.tiC, 'C']])
    await db.query('insert into public.equipment_group_members (group_id, equipment_id, phase) values ($1, $2, $3)', [id.grp, e, ph]);

  const ses = (e, kind, date, status) => one(
    'insert into public.test_sessions (equipment_id, kind, test_date, status) values ($1, $2, $3, $4) returning id', [e, kind, date, status]);
  id.fat = await ses(id.mba, 'FAT', '2020-01-10', 'final');            // xuất xưởng của MBA-A
  id.prev = await ses(id.mba, 'PERIODIC', '2023-05-01', 'final');      // lần trước của MBA-A
  id.job = await ses(id.mba, 'PERIODIC', '2026-12-25', 'draft');       // việc được giao
  id.x = await ses(id.other, 'PERIODIC', '2026-12-20', 'final');       // thiết bị khác
  id.tiPrev = await ses(id.tiB, 'PERIODIC', '2023-06-01', 'final');    // lịch sử TI pha B (cùng bộ)
  id.tiJob = await ses(id.tiA, 'PERIODIC', '2026-12-26', 'draft');
  const meas = (s, e, p) => db.query('insert into public.measurements (session_id, equipment_id, item, param, value) values ($1, $2, $3, $4, 1)', [s, e, 'IR', p]);
  await meas(id.fat, id.mba, 'fat'); await meas(id.prev, id.mba, 'prev'); await meas(id.job, id.su, 'su');
  await meas(id.x, id.other, 'x'); await meas(id.tiPrev, id.tiB, 'tiB');
  const find = (s, it) => db.query(`insert into public.test_findings (session_id, section, item, status) values ($1, 'S', $2, 'pass')`, [s, it]);
  await find(id.prev, 'prev'); await find(id.x, 'x');
  const doc = async (s, e, p) => {
    await db.query(`insert into public.documents (session_id, equipment_id, kind, storage_path, file_name) values ($1, $2, 'FACTORY_REPORT', $3, 'f.pdf')`, [s, e, p]);
    await db.query(`insert into storage.objects (bucket_id, name) values ('test-documents', $1)`, [p]);
  };
  await doc(id.fat, id.mba, 'mba-a/fat.pdf'); await doc(id.x, id.other, 'mba-b/x.pdf');
  await db.query(`insert into storage.objects (bucket_id, name) values ('test-documents', $1)`, [`field/${id.job}/anh.jpg`]);
  await db.query(`insert into storage.objects (bucket_id, name) values ('test-documents', $1)`, [`field/${id.x}/anh.jpg`]);
  await rpc(EDITOR, 'field_set_assignees', id.job, `{${P1}}`);
  await rpc(EDITOR, 'field_set_assignees', id.tiJob, `{${P1}}`);
});
test.after(async () => { await db.exec('rollback'); });

const Q = {
  eq: 'select serial_no as k from public.equipment',
  ses: 'select kind || ' + "'/'" + ' || test_date as k from public.test_sessions',
  meas: 'select param as k from public.measurements',
  find: 'select item as k from public.test_findings',
  st: 'select name as k from public.substations',
  bay: 'select code as k from public.bays',
  doc: 'select storage_path as k from public.documents',
  obj: `select name as k from storage.objects where bucket_id = 'test-documents'`,
  grp: 'select name as k from public.equipment_groups',
  mem: 'select phase as k from public.equipment_group_members',
  cls: `select code as k from public.equipment_classes where code in ('MBA', 'TI')`,
};

test('hiện trường được giao: thấy thiết bị của việc (cả sứ, cả bộ 3 pha) và lịch sử của nó; không thấy thiết bị / trạm khác', async () => {
  assert.deepEqual(await seen(P1, Q.eq), ['MBA-A', 'SU-A-1', 'TI-A', 'TI-B', 'TI-C']);
  assert.deepEqual(await seen(P1, Q.ses), ['FAT/2020-01-10', 'PERIODIC/2023-05-01', 'PERIODIC/2023-06-01', 'PERIODIC/2026-12-25', 'PERIODIC/2026-12-26']);
  assert.deepEqual(await seen(P1, Q.meas), ['fat', 'prev', 'su', 'tiB']);
  assert.deepEqual(await seen(P1, Q.find), ['prev']);
  assert.deepEqual(await seen(P1, Q.st), ['TRAM-GIA-A']);
  assert.deepEqual(await seen(P1, Q.bay), ['A1']);
  assert.deepEqual(await seen(P1, Q.grp), ['Bộ TI giả']);
  assert.deepEqual(await seen(P1, Q.mem), ['A', 'B', 'C']);
  assert.deepEqual(await seen(P1, Q.doc), ['mba-a/fat.pdf']);
  assert.deepEqual(await seen(P1, Q.obj), [`field/${id.job}/anh.jpg`, 'mba-a/fat.pdf']);
  assert.deepEqual(await seen(P1, Q.cls), ['MBA', 'TI'], 'bảng tham chiếu vẫn xem');
});

test('view (security_invoker) theo cùng phạm vi', async () => {
  const n = await asUser(db, P1, async () => (await db.query('select count(*)::int as n from public.v_session_list')).rows[0].n);
  assert.equal(n, 5);
});

test('hiện trường chưa được giao: không thấy số liệu nào; viewer thấy hết; none không thấy gì', async () => {
  for (const k of ['eq', 'ses', 'meas', 'find', 'st', 'bay', 'doc', 'obj', 'grp', 'mem']) assert.deepEqual(await seen(P2, Q[k]), [], k);
  assert.deepEqual(await seen(P2, Q.cls), ['MBA', 'TI']);
  assert.equal((await seen(VIEWER, Q.eq)).length, 6);
  assert.equal((await seen(VIEWER, Q.ses)).length, 6);
  assert.deepEqual(await seen(VIEWER, Q.st), ['TRAM-GIA-A', 'TRAM-GIA-B']);
  assert.equal((await seen(VIEWER, Q.obj)).length, 4);
  assert.equal((await seen(EDITOR, Q.meas)).length, 5);
  for (const k of ['eq', 'ses', 'st', 'obj']) assert.deepEqual(await seen(NONE, Q[k]), [], k);
});

test('báo xong hiện trường vẫn xem; văn phòng bỏ giao thì mất quyền', async () => {
  await rpc(EDITOR, 'field_set_phase', id.job, 'open');
  await rpc(P1, 'field_set_phase', id.job, 'done');
  assert.ok((await seen(P1, Q.eq)).includes('MBA-A'), 'sau Xong hiện trường');
  await rpc(EDITOR, 'field_set_assignees', id.job, '{}');
  assert.deepEqual(await seen(P1, Q.eq), ['TI-A', 'TI-B', 'TI-C'], 'chỉ còn bộ TI đang được giao');
  assert.deepEqual(await seen(P1, Q.st), ['TRAM-GIA-A']);
  assert.deepEqual(await seen(P1, Q.doc), []);
  await rpc(EDITOR, 'field_set_assignees', id.tiJob, '{}');
  assert.deepEqual(await seen(P1, Q.ses), []);
  assert.deepEqual(await seen(P1, Q.st), []);
});

test('hàm field_equipment_ids: anon không gọi được', async () => {
  const r = await db.query(`select has_function_privilege('anon', 'public.field_equipment_ids()', 'execute') as ok`);
  assert.equal(r.rows[0].ok, false);
});
