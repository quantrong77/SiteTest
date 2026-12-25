// Edge Function backup (supabase/functions/backup/index.ts) chạy trong Node với CSDL (PostgREST) và Google Drive giả:
// quyền gọi, chạy nhiều bước tự nối tiếp, đủ dòng không trùng, bảng chưa có bỏ qua, hủy, lỗi → chạy tiếp, khóa Google hết hạn.
// Số liệu, người dùng, khóa đều giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT } = require('./harness');

const SRC = fs.readFileSync(path.join(ROOT, 'supabase/functions/backup/index.ts'), 'utf8');
const URL0 = 'https://gia.supabase.example';
const ENV = { SUPABASE_URL: URL0, SUPABASE_SERVICE_ROLE_KEY: 'svc-gia', SUPABASE_ANON_KEY: 'anon-gia', GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'csec', GOOGLE_REFRESH_TOKEN: 'rt-gia', BACKUP_CRON_SECRET: 'cron-gia' };
const ADMIN = 'u-admin', VIEWER = 'u-viewer';

// ---------------------------------------------------------------- PostgREST giả (lọc eq / gt / lt / is.null / in / or, order, limit, offset)
function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
function test1(row, col, expr) {
  const [op, ...rest] = expr.split('.'); const v = rest.join('.'); const x = row[col];
  if (op === 'eq') return String(x) === v;
  if (op === 'gt') return typeof x === 'number' ? x > Number(v) : String(x) > v;
  if (op === 'lt') return x !== null && x !== undefined && (typeof x === 'number' ? x < Number(v) : String(x) < v);
  if (op === 'is') return v === 'null' ? x === null || x === undefined : String(x) === v;
  if (op === 'in') return v.replace(/^\(|\)$/g, '').split(',').map(s => s.replace(/^"|"$/g, '')).includes(String(x));
  throw new Error('op ' + op);
}
function makeDb(tables) {
  const T = tables;
  let fail = null;
  function rest(method, pathq, body, headers) {
    const [t, qs] = pathq.split('?');
    const q = new URLSearchParams(qs || '');
    if (fail && fail.t === t && fail.n > 0) { fail.n--; return { status: 503, body: 'unavailable' }; }
    if (!T[t]) return { status: 404, body: JSON.stringify({ code: 'PGRST205', message: `Could not find the table 'public.${t}' in the schema cache` }) };
    const filt = r => [...q].every(([k, v]) => {
      if (['select', 'order', 'limit', 'offset'].includes(k)) return true;
      if (k === 'or') return v.replace(/^\(|\)$/g, '').split(/,(?![^(]*\))/).some(p => { const i = p.indexOf('.'); return test1(r, p.slice(0, i), p.slice(i + 1)); });
      return test1(r, k, v);
    });
    if (method === 'POST') {
      const rows = (Array.isArray(body) ? body : [body]).map(b => Object.assign({}, t === 'backup_runs' ? { id: 'run-' + (T[t].length + 1), status: 'running', started_at: new Date().toISOString(), heartbeat_at: new Date().toISOString(), lease_until: null, n_rows: 0, n_bytes: 0, steps: 0, error: null } : {}, b));
      rows.forEach(r => { const i = T[t].findIndex(x => x.id !== undefined && x.id === r.id); if (i >= 0) Object.assign(T[t][i], r); else T[t].push(r); });
      return { status: 201, body: JSON.stringify(rows) };
    }
    let rows = T[t].filter(filt);
    if (method === 'PATCH') { rows.forEach(r => Object.assign(r, JSON.parse(JSON.stringify(body)))); return { status: 200, body: JSON.stringify(rows) }; }
    const ord = (q.get('order') || '').split(',').filter(Boolean).map(s => { const [c, d] = s.split('.'); return [c, d === 'desc' ? -1 : 1]; });
    rows = rows.slice().sort((a, b) => { for (const [c, d] of ord) { const x = cmp(a[c], b[c]) * d; if (x) return x; } return 0; });
    const off = Number(q.get('offset') || 0); rows = rows.slice(off, q.has('limit') ? off + Number(q.get('limit')) : undefined);
    const sel = q.get('select');
    if (sel && sel !== '*') rows = rows.map(r => Object.fromEntries(sel.split(',').map(c => [c, r[c] ?? null])));
    return { status: 200, body: JSON.stringify(rows) };
  }
  return { T, rest, failNext(t, n) { fail = { t, n }; } };
}

// ---------------------------------------------------------------- Google giả (OAuth, Drive: thư mục, tải tệp multipart, liệt kê, Thùng rác)
function makeDrive() {
  const files = new Map(); let n = 0; const D = { files, tokenError: null, uploads: 0 };
  D.handle = (url, o) => {
    if (url === 'https://oauth2.googleapis.com/token') {
      if (D.tokenError) return { status: 400, body: JSON.stringify({ error: D.tokenError }) };
      const p = new URLSearchParams(o.body); assert.strictEqual(p.get('refresh_token'), 'rt-gia');
      return { status: 200, body: JSON.stringify({ access_token: 'gtok', expires_in: 3600 }) };
    }
    assert.strictEqual(o.headers.Authorization, 'Bearer gtok');
    if (url.startsWith('https://www.googleapis.com/upload/drive/v3/files')) {
      const b = /boundary=(\S+)/.exec(o.headers['Content-Type'])[1];
      const parts = o.body.split(`--${b}`).slice(1, 3).map(s => s.split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, ''));
      const meta = JSON.parse(parts[0]); const id = 'd' + (++n); D.uploads++;
      files.set(id, { id, name: meta.name, parent: meta.parents[0], text: parts[1], trashed: false });
      return { status: 200, body: JSON.stringify({ id }) };
    }
    const u = new URL(url);
    if (u.pathname === '/drive/v3/files' && o.method === 'POST') {
      const meta = JSON.parse(o.body); const id = 'd' + (++n);
      files.set(id, { id, name: meta.name, parent: (meta.parents || [])[0] || null, folder: true, trashed: false });
      return { status: 200, body: JSON.stringify({ id }) };
    }
    if (u.pathname === '/drive/v3/files') {
      const parent = /'(\w+)' in parents/.exec(u.searchParams.get('q'))[1];
      return { status: 200, body: JSON.stringify({ files: [...files.values()].filter(f => f.parent === parent && f.folder && !f.trashed).map(f => ({ id: f.id, name: f.name })) }) };
    }
    const m = /^\/drive\/v3\/files\/(\w+)$/.exec(u.pathname);
    const f = m && files.get(m[1]);
    if (!f) return { status: 404, body: '{"error":"notFound"}' };
    if (o.method === 'PATCH') { Object.assign(f, JSON.parse(o.body)); return { status: 200, body: '{}' }; }
    return { status: 200, body: JSON.stringify({ id: f.id, trashed: f.trashed }) };
  };
  return D;
}

function setup(tables, opts = {}) {
  const db = makeDb(tables), drive = makeDrive();
  const pending = [];
  const ctx = { console: { warn() {}, log() {}, error() {} }, URL, URLSearchParams, TextEncoder, setTimeout: (f) => setTimeout(f, 0), Request, Response, Headers,
    Deno: { env: { get: k => (opts.env || ENV)[k] } }, EdgeRuntime: { waitUntil: p => pending.push(p) } };
  const res = (r) => new Response(r.body, { status: r.status });
  ctx.fetch = async (url, o = {}) => {
    o = Object.assign({ method: 'GET', headers: {} }, o);
    if (url.startsWith(URL0 + '/rest/v1/')) {
      assert.strictEqual(o.headers.Authorization, 'Bearer svc-gia', 'CSDL đọc bằng khóa service role');
      return res(db.rest(o.method, url.slice((URL0 + '/rest/v1/').length), o.body ? JSON.parse(o.body) : null, o.headers));
    }
    if (url === URL0 + '/auth/v1/user') {
      const tok = (o.headers.Authorization || '').replace('Bearer ', '');
      return tok.startsWith('jwt-') ? res({ status: 200, body: JSON.stringify({ id: tok.slice(4) }) }) : res({ status: 401, body: '{}' });
    }
    if (url === URL0 + '/functions/v1/backup') return ctx.__backup.handler(new Request(url, { method: 'POST', headers: o.headers, body: o.body }));
    return res(drive.handle(url, o));
  };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  const f = ctx.__backup;
  Object.assign(f.CFG, { PART_BYTES: 3000, BYTES_PER_STEP: 6000 }, opts.cfg || {});
  const call = (body, who) => f.handler(new Request(URL0 + '/functions/v1/backup', { method: 'POST', body: JSON.stringify(body),
    headers: who === 'cron' ? { 'x-backup-secret': 'cron-gia' } : who ? { authorization: 'Bearer jwt-' + who } : {} })).then(async r => ({ status: r.status, body: await r.json() }));
  const drain = async () => { while (pending.length) await pending.shift(); };
  return { db, drive, f, call, drain, pending };
}

const pad = (n) => String(n).padStart(4, '0');
const tables = () => ({
  app_users: [{ user_id: ADMIN, role: 'admin' }, { user_id: VIEWER, role: 'viewer' }],
  equipment_classes: [{ code: 'MC' }, { code: 'TI' }],
  substations: [{ id: 's1', name: 'Trạm Giả' }],
  bays: [{ id: 'b1' }],
  equipment: Array.from({ length: 50 }, (_, i) => ({ id: 'e' + pad(i), serial_no: 'SN-GIA-' + i })),
  test_sessions: Array.from({ length: 45 }, (_, i) => ({ id: 't' + pad(i), app_state: { v: { 'meta.x': 'x'.repeat(50) } } })),
  measurements: Array.from({ length: 2600 }, (_, i) => ({ id: i + 1, value: i })),
  test_findings: [{ id: 1, status: 'pass' }],
  field_assignments: [{ session_id: 't0002', user_id: 'u2' }, { session_id: 't0001', user_id: 'u1' }],
  backup_runs: [], backup_settings: [],
});
const runFiles = (drive, run, t) => [...drive.files.values()].filter(x => x.parent === run.folder_id && x.name.startsWith(t + '.'));
const rowsIn = (drive, run, t) => runFiles(drive, run, t).flatMap(x => JSON.parse(x.text));

test('chỉ admin (JWT) hoặc lịch CSDL (bí mật) gọi được; người Chỉ xem / không đăng nhập bị chặn', async () => {
  const { call } = setup(tables());
  assert.strictEqual((await call({ action: 'start' })).status, 403);
  assert.strictEqual((await call({ action: 'start' }, VIEWER)).status, 403);
  const bad = setup(tables()).f.handler(new Request(URL0, { method: 'POST', body: '{}', headers: { 'x-backup-secret': 'sai' } }));
  assert.strictEqual((await bad).status, 403);
});

test('admin bấm Sao lưu ngay: các bước tự nối tiếp đến xong, đủ dòng mọi bảng, không trùng, bảng chưa có bỏ qua, manifest', async () => {
  const { call, drain, db, drive } = setup(tables());
  const r = await call({ action: 'start' }, ADMIN);
  assert.strictEqual(r.status, 200);
  await drain();
  const run = db.T.backup_runs[0];
  assert.strictEqual(run.status, 'done', run.error || '');
  assert.strictEqual(run.kind, 'manual');
  assert.ok(run.steps > 3, 'chạy nhiều bước');
  const t = tables();
  for (const name of ['equipment', 'test_sessions', 'measurements', 'field_assignments', 'app_users']) {
    const got = rowsIn(drive, run, name);
    assert.strictEqual(got.length, t[name].length, name);
    const key = name === 'field_assignments' ? r => r.session_id + r.user_id : name === 'app_users' ? r => r.user_id : r => r.id;
    assert.strictEqual(new Set(got.map(key)).size, got.length, name + ': không trùng');
  }
  assert.ok(runFiles(drive, run, 'measurements').length >= 3, 'số đo chia nhiều tệp (1000 dòng mỗi trang)');
  assert.deepStrictEqual(rowsIn(drive, run, 'test_sessions')[7], t.test_sessions[7], 'biểu mẫu giữ nguyên');
  const man = JSON.parse([...drive.files.values()].find(x => x.parent === run.folder_id && x.name === 'manifest.json').text);
  assert.strictEqual(man.tables.find(x => x.table === 'measurements').rows, 2600);
  assert.strictEqual(man.tables.find(x => x.table === 'library_docs').skipped, 'Chưa có trên CSDL');
  assert.strictEqual(run.n_rows, Object.entries(t).filter(([k]) => !/^backup_/.test(k)).reduce((n, [, v]) => n + v.length, 0));
  const root = drive.files.get(db.T.backup_settings[0].root_folder_id);
  assert.strictEqual(root.name, 'Sao lưu Site Test Report');
  assert.match(drive.files.get(run.folder_id).name, /^\d{4}-\d{2}-\d{2}_\d{4}_tay$/);
});

test('bấm khi đang có lần chạy → trả lần đó, không tạo lần mới', async () => {
  const { call, db, pending } = setup(tables());
  await call({ action: 'start' }, ADMIN);
  pending.length = 0; // chưa cho chạy
  const r = await call({ action: 'start' }, 'cron');
  assert.strictEqual(r.body.existing, true);
  assert.strictEqual(db.T.backup_runs.length, 1);
});

test('mất kết nối CSDL giữa chừng: bước lỗi, lần kiểm tra 5 phút chạy tiếp, đủ dòng không trùng; 5 lỗi liền → Lỗi, admin bấm Chạy tiếp', async () => {
  const { call, drain, db, drive, f } = setup(tables());
  await call({ action: 'start' }, ADMIN);
  let guard = 0;
  // chạy từng bước tay để chèn lỗi đúng lúc đang ở bảng số đo
  db.failNext('measurements', 3);
  await drain();
  const run = db.T.backup_runs[0];
  assert.strictEqual(run.status, 'running');
  assert.match(run.progress && JSON.stringify(run.progress), /"fails":1/);
  // lần kiểm tra: bước im lặng quá 3 phút
  run.heartbeat_at = new Date(Date.now() - 4 * 60000).toISOString();
  await call({ action: 'resume' }, 'cron');
  await drain();
  assert.strictEqual(run.status, 'done', run.error || '');
  const got = rowsIn(drive, run, 'measurements');
  assert.strictEqual(got.length, 2600);
  assert.strictEqual(new Set(got.map(r => r.id)).size, 2600);

  // 5 lỗi liền → trạng thái Lỗi; admin bấm Chạy tiếp
  const s2 = setup(tables());
  await s2.call({ action: 'start' }, ADMIN);
  for (let i = 0; i < 5; i++) {
    s2.db.failNext('measurements', 3);
    await s2.drain();
    const r2 = s2.db.T.backup_runs[0];
    if (r2.status !== 'running') break;
    r2.heartbeat_at = new Date(Date.now() - 4 * 60000).toISOString();
    await s2.call({ action: 'resume' }, 'cron');
  }
  const r2 = s2.db.T.backup_runs[0];
  assert.strictEqual(r2.status, 'error');
  assert.match(r2.error, /measurements lỗi HTTP 503/);
  const again = await s2.call({ action: 'retry', id: r2.id }, ADMIN);
  assert.strictEqual(again.body.ok, true);
  await s2.drain();
  assert.strictEqual(r2.status, 'done');
  assert.strictEqual(new Set(rowsIn(s2.drive, r2, 'measurements').map(r => r.id)).size, 2600);
});

test('hai bước cùng lúc (lịch kiểm tra trùng lúc bước đang chạy) → bước sau thấy giữ chỗ, bỏ qua', async () => {
  const { call, db, f, pending } = setup(tables());
  await call({ action: 'start' }, ADMIN);
  pending.length = 0;
  const id = db.T.backup_runs[0].id;
  db.T.backup_runs[0].lease_until = new Date(Date.now() + 60000).toISOString();
  assert.strictEqual(await f.step(id), 'busy');
});

test('admin hủy: trạng thái Đã hủy, thư mục dở dang vào Thùng rác, bước sau dừng', async () => {
  const { call, db, drive, pending, f } = setup(tables());
  await call({ action: 'start' }, ADMIN);
  pending.length = 0;
  const run = db.T.backup_runs[0];
  const r = await call({ action: 'cancel', id: run.id }, ADMIN);
  assert.strictEqual(r.body.ok, true);
  assert.strictEqual(run.status, 'cancelled');
  assert.strictEqual(drive.files.get(run.folder_id).trashed, true);
  assert.strictEqual(await f.step(run.id), 'busy');
});

test('khóa Google hết hạn (invalid_grant) → báo rõ phải để màn hình xin quyền ở In production; kiểm tra cài đặt không lộ giá trị khóa', async () => {
  const { call, drive } = setup(tables());
  drive.tokenError = 'invalid_grant';
  const r = await call({ action: 'start' }, ADMIN);
  assert.strictEqual(r.status, 500);
  assert.match(r.body.error, /invalid_grant.*In production/);
  const c = await call({ action: 'check' }, ADMIN);
  assert.strictEqual(c.body.google, false);
  assert.deepStrictEqual(c.body.secrets, { GOOGLE_CLIENT_ID: true, GOOGLE_CLIENT_SECRET: true, GOOGLE_REFRESH_TOKEN: true, BACKUP_CRON_SECRET: true });
  assert.ok(!JSON.stringify(c.body).includes('rt-gia') && !JSON.stringify(c.body).includes('csec'));
  const missing = setup(tables(), { env: Object.assign({}, ENV, { GOOGLE_REFRESH_TOKEN: '' }) });
  const m = await missing.call({ action: 'start' }, ADMIN);
  assert.match(m.body.error, /Chưa nhập đủ bí mật Google/);
});
