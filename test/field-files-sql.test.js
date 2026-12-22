'use strict';
// Migration 20261223000100_field_files.sql (PGlite): người hiện trường gửi ảnh / file vào biên bản được giao.
// Người dùng / số chế tạo giả.
const test = require('node:test');
const assert = require('node:assert/strict');

let hasPglite = true;
try { require.resolve('@electric-sql/pglite'); } catch { hasPglite = false; }
if (!hasPglite) {
  test('gửi file hiện trường (PGlite)', { skip: 'chưa cài @electric-sql/pglite — chạy npm ci' }, () => {});
  return;
}
const { createDb, addUser, asUser } = require('./pg-harness');

const EDITOR = '00000000-0000-4000-8000-0000000000e1';
const P1 = '00000000-0000-4000-8000-0000000000f1';
const P2 = '00000000-0000-4000-8000-0000000000f2'; // không được giao
const VIEWER = '00000000-0000-4000-8000-0000000000a1';

let db, sid, eqId;
const rpc = (user, fn, ...args) => asUser(db, user, async () =>
  (await db.query(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(', ')}) as r`, args)).rows[0].r);
// thử ghi như người dùng: true = được, false = RLS chặn
const tryAs = (user, sql, args) => asUser(db, user, async () => {
  await db.exec('savepoint t');
  try { await db.query(sql, args); await db.exec('release savepoint t'); return true; }
  catch (e) { await db.exec('rollback to savepoint t'); if (/row-level security|permission denied/i.test(e.message)) return false; throw e; }
});
const putObj = (user, name) => tryAs(user, `insert into storage.objects (bucket_id, name) values ('test-documents', $1)`, [name]);
const putDoc = (user, path, kind = 'PHOTO', session = sid) => tryAs(user,
  'insert into public.documents (session_id, equipment_id, kind, storage_path, file_name) values ($1, $2, $3, $4, $5)', [session, eqId, kind, path, 'anh.jpg']);

test.before(async () => {
  db = await createDb();
  await db.exec('grant select, insert on storage.objects to authenticated;');
  await db.exec('begin');
  await addUser(db, EDITOR, 'editor');
  await addUser(db, P1, 'field');
  await addUser(db, P2, 'field');
  await addUser(db, VIEWER, 'viewer');
  eqId = (await db.query(`insert into public.equipment (class_code, serial_no) values ('MC', 'TEST-HT-3') returning id`)).rows[0].id;
  const r = await rpc(EDITOR, 'save_session', eqId,
    JSON.stringify({ kind: 'PERIODIC', test_date: '2026-12-23', source: 'field_app', app_state: { v: {}, cfg: {} } }),
    '[]', '[]', 'draft', null, 'auto', null, null, false);
  sid = r.id;
  await rpc(EDITOR, 'field_set_assignees', sid, `{${P1}}`);
});
test.after(async () => { await db.exec('rollback'); });

test('đường dẫn field/<mã biên bản>/tên: nhận đúng dạng, từ chối thư mục con và tên lạ', async () => {
  const q = async p => (await db.query('select public.field_path_session($1) as s', [p])).rows[0].s;
  assert.equal(await q(`field/${sid}/a.jpg`), sid);
  assert.equal(await q(`field/${sid}/x/a.jpg`), null);
  assert.equal(await q(`other/${sid}/a.jpg`), null);
  assert.equal(await q('field/khong-phai-uuid/a.jpg'), null);
});

test('chưa mở hiện trường: người được giao chưa gửi được', async () => {
  assert.equal(await putObj(P1, `field/${sid}/1.jpg`), false);
});

test('đang nhập hiện trường: người được giao gửi ảnh / file; người khác, người chỉ xem, sai thư mục thì không', async () => {
  await rpc(EDITOR, 'field_set_phase', sid, 'open');
  assert.equal(await putObj(P1, `field/${sid}/2.jpg`), true);
  assert.equal(await putDoc(P1, `field/${sid}/2.jpg`), true);
  assert.equal(await putDoc(P1, `field/${sid}/3.arc`, 'OTHER'), true);
  assert.equal(await putDoc(P1, `field/${sid}/4.docx`, 'BBTN_DOCX'), false, 'chỉ ảnh / file khác');
  assert.equal(await putObj(P1, `${sid}/5.jpg`), false, 'ngoài thư mục field/');
  assert.equal(await putDoc(P1, `field/00000000-0000-4000-8000-000000000999/6.jpg`), false, 'đường dẫn của biên bản khác');
  assert.equal(await putObj(P2, `field/${sid}/7.jpg`), false, 'không được giao');
  assert.equal(await putObj(VIEWER, `field/${sid}/8.jpg`), false, 'chỉ xem');
  assert.equal(await putObj(EDITOR, `field/${sid}/9.jpg`), true, 'văn phòng vẫn ghi được');
});

test('báo xong hiện trường: không gửi thêm', async () => {
  await rpc(P1, 'field_set_phase', sid, 'done');
  assert.equal(await putObj(P1, `field/${sid}/10.jpg`), false);
  assert.equal(await putDoc(P1, `field/${sid}/10.jpg`), false);
});
