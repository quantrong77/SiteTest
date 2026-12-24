'use strict';
// Migration 20261224000100_backup_restore.sql trên Postgres thật (PGlite): khôi phục bản sao lưu JSON vào CSDL mới (dự án mới,
// chỉ có tài khoản admin) và vào CSDL đang có. Chỉ thêm dòng còn thiếu, không ghi đè; giữ id; bộ đếm id; tài khoản không còn;
// dòng con trước dòng cha (gửi lại); không chạy trigger; xem trước không ghi; chỉ admin. Dữ liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');

let hasPglite = true;
try { require.resolve('@electric-sql/pglite'); } catch { hasPglite = false; }
if (!hasPglite) {
  test('khôi phục sao lưu trên Postgres (PGlite)', { skip: 'chưa cài @electric-sql/pglite — chạy npm ci' }, () => {});
  return;
}
const { createDb, addUser, asUser } = require('./pg-harness');

const ADMIN = '00000000-0000-4000-8000-0000000000c1';
const EDITOR = '00000000-0000-4000-8000-0000000000c2';
const FIELD = '00000000-0000-4000-8000-0000000000c3';
const ORDER = ['equipment_classes', 'substations', 'bays', 'equipment', 'equipment_location', 'equipment_groups', 'equipment_group_members',
  'test_sessions', 'measurements', 'test_findings', 'documents', 'field_assignments', 'field_edits', 'criteria_overrides', 'maker_criteria',
  'bushing_k_tables', 'workflow_guides', 'library_docs', 'app_users'];

let backup; // { bảng: [dòng] } — như các tệp JSON của bản sao lưu
const count = async (db, t) => (await db.query(`select count(*)::int n from public.${t}`)).rows[0].n;

test.before(async () => {
  const src = await createDb();
  await addUser(src, ADMIN, 'admin');
  await addUser(src, EDITOR, 'editor');
  await addUser(src, FIELD, 'viewer');
  const sub = (await src.query(`insert into public.substations (name) values ('Trạm giả') returning id`)).rows[0].id;
  const bay = (await src.query(`insert into public.bays (substation_id, code) values ($1, 'AT-GIA') returning id`, [sub])).rows[0].id;
  const p = (await src.query(`insert into public.equipment (class_code, serial_no, bay_id) values ('MBA', 'TEST-KP-ME', $1) returning id`, [bay])).rows[0].id;
  await src.query(`insert into public.equipment (class_code, serial_no, parent_id) values ('TI', 'TEST-KP-CON', $1)`, [p]);
  const s = (await src.query(`insert into public.test_sessions (equipment_id, kind, test_date) values ($1, 'PERIODIC', '2026-06-01') returning id`, [p])).rows[0].id;
  for (const [ph, v] of [['A', 1.1], ['B', 1.2], ['C', 1.3]]) {
    await src.query(`insert into public.measurements (session_id, equipment_id, item, param, phase, value) values ($1, $2, 'IR', 'R60', $3, $4)`, [s, p, ph, v]);
  }
  await src.query(`insert into public.field_assignments (session_id, user_id, assigned_by) values ($1, $2, $3)`, [s, FIELD, EDITOR]);
  await src.query(`insert into public.field_edits (session_id, rev, client_id, k, new_val, user_id) values ($1, 1, 'may-1', 'v:o1', '5', $2)`, [s, FIELD]);
  backup = {};
  for (const t of ORDER) backup[t] = (await src.query(`select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) j from public.${t} x`)).rows[0].j;
  // dòng con đứng trước dòng cha trong tệp (như thứ tự duyệt theo id ngẫu nhiên)
  backup.equipment.sort((a, b) => (a.parent_id ? 0 : 1) - (b.parent_id ? 0 : 1));
});

/** Như trang Khôi phục: từng bảng theo thứ tự, dòng thiếu dòng cha gửi lại sau khi nạp xong bảng */
async function restore(db, dry) {
  const out = {};
  for (const t of ORDER) {
    let res = await asUser(db, ADMIN, async () => (await db.query('select public.backup_restore_rows($1, $2, $3) j', [t, JSON.stringify(backup[t]), dry])).rows[0].j);
    const sum = { inserted: res.inserted, existing: res.existing, nouser: res.nouser, nulled: res.nulled, errors: res.errors };
    while (res.retry.length) {
      const again = await asUser(db, ADMIN, async () => (await db.query('select public.backup_restore_rows($1, $2, false) j', [t, JSON.stringify(res.retry)])).rows[0].j);
      if (again.retry.length === res.retry.length) { sum.failed = again.retry.length; break; }
      sum.inserted += again.inserted; res = again;
    }
    out[t] = sum;
  }
  return out;
}

test('dự án mới (chỉ có admin): nạp đủ dòng, giữ id, dòng con trước dòng cha vẫn nạp được', async () => {
  const db = await createDb();
  await addUser(db, ADMIN, 'admin');
  const r = await restore(db, false);
  assert.equal(r.equipment.inserted, 2);
  assert.equal(r.measurements.inserted, 3);
  for (const t of ['substations', 'bays', 'equipment', 'equipment_location', 'test_sessions', 'measurements']) {
    assert.equal(await count(db, t), backup[t].length, t);
  }
  const ids = (await db.query('select id from public.measurements order by id')).rows.map(x => Number(x.id));
  assert.deepEqual(ids, backup.measurements.map(x => Number(x.id)).sort((a, b) => a - b));
  const child = (await db.query(`select parent_id from public.equipment where serial_no = 'TEST-KP-CON'`)).rows[0];
  assert.equal(child.parent_id, backup.equipment.find(x => x.serial_no === 'TEST-KP-ME').id);
  // bộ đếm id: số đo thêm sau không trùng id đã nạp
  const e = backup.measurements[0];
  const nid = (await db.query(`insert into public.measurements (session_id, equipment_id, item, param, phase) values ($1, $2, 'IR', 'R60', 'N') returning id`, [e.session_id, e.equipment_id])).rows[0].id;
  assert.ok(Number(nid) > Math.max(...ids));
});

test('tài khoản không còn: phân công hiện trường bỏ qua, người sửa để trống, vai trò của tài khoản khác bỏ qua', async () => {
  const db = await createDb();
  await addUser(db, ADMIN, 'admin');
  const r = await restore(db, false);
  assert.equal(r.field_assignments.nouser, 1);
  assert.equal(await count(db, 'field_assignments'), 0);
  assert.equal(r.field_edits.inserted, 1);
  assert.equal(r.field_edits.nulled, 1);
  assert.equal((await db.query('select user_id from public.field_edits')).rows[0].user_id, null);
  assert.equal(r.app_users.nouser, 2);
  assert.equal(r.app_users.existing, 1);
});

test('trigger không chạy khi nạp: không sinh thêm lịch sử vị trí lắp', async () => {
  const db = await createDb();
  await addUser(db, ADMIN, 'admin');
  await restore(db, false);
  assert.equal(await count(db, 'equipment_location'), backup.equipment_location.length);
  // nạp xong trigger bật lại: thiết bị mới lắp vào ngăn → có lịch sử vị trí
  const bay = backup.bays[0].id;
  await db.query(`insert into public.equipment (class_code, serial_no, bay_id) values ('MC', 'TEST-KP-MOI', $1)`, [bay]);
  assert.equal(await count(db, 'equipment_location'), backup.equipment_location.length + 1);
});

test('CSDL đang có dữ liệu: chỉ thêm dòng thiếu, dòng đã sửa giữ nguyên, nạp lại lần hai không thêm gì', async () => {
  const db = await createDb();
  await addUser(db, ADMIN, 'admin');
  await restore(db, false);
  await db.query(`update public.measurements set value = 9.9 where phase = 'A'`);
  await db.query(`delete from public.measurements where phase = 'C'`);
  const r = await restore(db, false);
  assert.equal(r.measurements.inserted, 1);
  assert.equal(r.measurements.existing, 2);
  assert.equal(r.equipment.inserted, 0);
  assert.equal(Number((await db.query(`select value from public.measurements where phase = 'A'`)).rows[0].value), 9.9);
  const again = await restore(db, false);
  for (const t of ORDER) assert.equal(again[t].inserted, 0, t);
});

test('xem trước: đếm số dòng sẽ thêm / đã có, không ghi gì', async () => {
  const db = await createDb();
  await addUser(db, ADMIN, 'admin');
  const r = await restore(db, true);
  assert.equal(r.measurements.inserted, 3);
  assert.equal(r.equipment.inserted, 2);
  assert.equal(r.app_users.existing, 1);
  for (const t of ['substations', 'equipment', 'test_sessions', 'measurements']) assert.equal(await count(db, t), 0, t);
});

test('chỉ admin khôi phục; bảng ngoài danh sách bị từ chối', async () => {
  const db = await createDb();
  await addUser(db, ADMIN, 'admin');
  await addUser(db, EDITOR, 'editor');
  await assert.rejects(asUser(db, EDITOR, () => db.query(`select public.backup_restore_rows('substations', '[]'::jsonb)`)), /admin/);
  await assert.rejects(asUser(db, ADMIN, () => db.query(`select public.backup_restore_rows('backup_settings', '[]'::jsonb)`)), /không được khôi phục/);
  await assert.rejects(asUser(db, ADMIN, () => db.query(`select public.backup_restore_rows('substations', '{}'::jsonb)`)), /mảng/);
});
