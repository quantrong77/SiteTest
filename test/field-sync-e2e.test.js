'use strict';
// Hàng chờ của điện thoại (js/domain/field-sync.js) chạy với migration thật (PGlite): hai máy nhập chung một biên bản,
// một máy mất sóng rồi gửi lại, hai máy sửa cùng ô, văn phòng mở lại. Người dùng / số chế tạo giả.
const test = require('node:test');
const assert = require('node:assert/strict');

let hasPglite = true;
try { require.resolve('@electric-sql/pglite'); } catch { hasPglite = false; }
if (!hasPglite) {
  test('hàng chờ hiện trường với CSDL (PGlite)', { skip: 'chưa cài @electric-sql/pglite — chạy npm ci' }, () => {});
  return;
}
const h = require('./harness.js');
const { createDb, addUser, asUser } = require('./pg-harness');
const F = h.load(['js/domain/field-sync.js']).FieldSync;

const EDITOR = '00000000-0000-4000-8000-0000000000e1';
const P1 = '00000000-0000-4000-8000-0000000000f1';
const P2 = '00000000-0000-4000-8000-0000000000f2';

let db, sid;
const rpc = (user, fn, ...args) => asUser(db, user, async () =>
  (await db.query(`select public.${fn}(${args.map((_, i) => '$' + (i + 1)).join(', ')}) as r`, args)).rows[0].r);
const serverState = async () => (await db.query('select app_state from public.test_sessions where id = $1', [sid])).rows[0].app_state;

// Một điện thoại: biên bản đang mở (st) + phiên đồng bộ (S)
function device(user, tag) {
  let n = 0;
  const d = { user, st: null, S: null, online: true };
  const mk = () => `${tag}-${++n}`;
  d.open = async () => {
    const r = await rpc(user, 'field_pull', sid, 0);
    d.st = JSON.parse(JSON.stringify(r.app_state));
    d.S = F.create(sid, r.rev, d.st);
    d.S.cfg = !!r.cfg;
  };
  d.type = (k, val) => { d.st.v[k] = val; };
  d.capture = () => F.enqueue(d.S, F.capture(d.S, F.snapshot(d.st)).edits, mk);
  d.flush = async () => {
    d.capture();
    const sent = F.batch(d.S);
    if (!sent.length) return null;
    const r = await rpc(user, 'field_push', sid, JSON.stringify(sent));
    if (d.online) F.afterPush(d.S, r); // mất sóng: CSDL đã ghi nhưng máy không nhận được trả lời
    return r;
  };
  d.pull = async () => {
    d.capture();
    const r = F.afterPull(d.S, await rpc(user, 'field_pull', sid, d.S.rev));
    if (r.full) d.st = r.state;
    r.apply.forEach(x => F.setIn(d.st, x.k, x.val));
    return r;
  };
  d.resolve = (k, choice) => { const x = F.resolve(d.S, k, choice, mk); if (x) F.setIn(d.st, x.k, x.val); };
  return d;
}

test.before(async () => {
  db = await createDb();
  await addUser(db, EDITOR, 'editor');
  await addUser(db, P1, 'field');
  await addUser(db, P2, 'field');
  const eqId = (await db.query(`insert into public.equipment (class_code, serial_no) values ('MC', 'TEST-HT-2') returning id`)).rows[0].id;
  const r = await rpc(EDITOR, 'save_session', eqId,
    JSON.stringify({ kind: 'PERIODIC', test_date: '2026-12-22', source: 'field_app', app_state: { v: { 'meta.serial': 'TEST-HT-2' }, cfg: { skip: {} } } }),
    '[]', '[]', 'draft', null, 'auto', null, null, false);
  sid = r.id;
  await rpc(EDITOR, 'field_set_phase', sid, 'open');
  await rpc(EDITOR, 'field_set_assignees', sid, `{${P1},${P2}}`);
});

test('hai máy nhập ô khác nhau: mỗi máy thấy số của máy kia sau khi lấy số', async () => {
  const a = device(P1, 'a'), b = device(P2, 'b');
  await a.open(); await b.open();
  a.type('ir.A', '1200'); a.type('ir.B', '1210');
  b.type('ir.C', '1190');
  await a.flush(); await b.flush();
  await a.pull(); await b.pull();
  for (const d of [a, b]) {
    assert.equal(d.st.v['ir.A'], '1200');
    assert.equal(d.st.v['ir.C'], '1190');
    assert.equal(F.state(d.S), 'synced');
  }
  const sv = (await serverState()).v;
  assert.deepEqual([sv['ir.A'], sv['ir.B'], sv['ir.C'], sv['meta.serial']], ['1200', '1210', '1190', 'TEST-HT-2']);
});

test('mất sóng lúc gửi: gửi lại không ghi hai lần, không báo xung đột với chính mình', async () => {
  const a = device(P1, 'a2');
  await a.open();
  a.type('dcr.A', '0.351');
  a.online = false;
  await a.flush();
  assert.equal(a.S.queue.length, 1, 'không nhận trả lời: vẫn chờ');
  a.online = true;
  a.type('dcr.A', '0.352'); // sửa tiếp khi chưa biết lượt trước đã ghi
  await a.flush();
  assert.equal(F.state(a.S), 'synced', JSON.stringify(a.S));
  assert.equal((await serverState()).v['dcr.A'], '0.352');
  const log = (await db.query(`select count(*)::int n from public.field_edits where session_id = $1 and k = 'v:dcr.A'`, [sid])).rows[0].n;
  assert.equal(log, 2);
});

test('hai máy sửa cùng ô: máy sau thấy xung đột; giữ số của mình thì ghi đè, máy kia nhận số mới', async () => {
  const a = device(P1, 'a3'), b = device(P2, 'b3');
  await a.open(); await b.open();
  a.type('tan.A', '0.31'); b.type('tan.A', '0.33');
  await a.flush(); await b.flush();
  assert.equal(F.state(b.S), 'conflict');
  assert.deepEqual([b.S.conflicts[0].cur, b.S.conflicts[0].val], ['0.31', '0.33']);
  await b.pull();
  assert.equal(b.st.v['tan.A'], '0.33', 'đang xung đột: máy giữ số mình gõ cho tới khi chọn');
  b.resolve('v:tan.A', 'mine');
  await b.flush();
  assert.equal(F.state(b.S), 'synced');
  await a.pull();
  assert.equal(a.st.v['tan.A'], '0.33');
  // máy A chọn nhận số trên CSDL ở lần xung đột sau
  a.type('tan.B', '0.40'); b.type('tan.B', '0.41');
  await b.flush(); await a.flush();
  a.resolve('v:tan.B', 'theirs');
  assert.equal(a.st.v['tan.B'], '0.41');
  await a.flush(); await a.pull();
  assert.equal(F.state(a.S), 'synced');
  assert.equal((await serverState()).v['tan.B'], '0.41');
});

test('văn phòng mở lại: máy lấy cả biên bản, số chưa gửi vẫn giữ; báo xong khóa nhập', async () => {
  const a = device(P1, 'a4');
  await a.open();
  assert.equal((await rpc(P1, 'field_set_phase', sid, 'done')).ok, true);
  a.type('x.A', '5');
  await a.flush();
  assert.equal(F.state(a.S), 'stop');
  assert.equal(a.S.stop.code, 'CLOSED');
  assert.equal(a.S.queue.length, 1, 'số chưa gửi không mất');
  await rpc(EDITOR, 'field_set_phase', sid, 'open');
  const r = await a.pull();
  assert.equal(r.full, true);
  assert.equal(a.st.v['x.A'], '5');
  assert.equal(a.st.v['ir.A'], '1200');
  await a.flush();
  assert.equal(F.state(a.S), 'synced');
  assert.equal((await serverState()).v['x.A'], '5');
});

test('đổi cấu hình ở một máy: máy kia và CSDL nhận được, không gửi vòng lại', async () => {
  const a = device(P1, 'a5'), b = device(P2, 'b5');
  await a.open(); await b.open();
  a.st.cfg.oltcWinding = 'MV'; a.st.cfg.bctCores = { mv: 3, hv: 4 };
  await a.flush();
  assert.deepEqual((await serverState()).cfg.bctCores, { hv: 4, mv: 3 });
  await b.pull();
  assert.equal(b.st.cfg.oltcWinding, 'MV');
  assert.equal(await b.flush(), null, 'không gửi ngược');
  await a.pull();
  assert.equal(await a.flush(), null);
  assert.equal(F.state(a.S), 'synced');
});
