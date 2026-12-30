'use strict';
// Giao diện đồng bộ hiện trường (js/ui/field-sync-ui.js) chạy với CSDL và App giả: đổi biên bản trong lúc chờ mạng,
// ô gõ ngay trước khi báo xong / đổi phiếu, ảnh gửi khi đang mở phiếu khác. Số chế tạo giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const copy = x => JSON.parse(JSON.stringify(x));
const tickUntil = async f => { for (let i = 0; i < 200 && !f(); i++) await new Promise(r => setTimeout(r, 5)); assert.ok(f(), 'hết giờ chờ'); };

function setup(opts = {}) {
  const server = {
    A: { rev: 1, app_state: { v: { 'meta.serial': 'GIA-A', 'ir.x': '100' }, cfg: {} } },
    B: { rev: 1, app_state: { v: { 'meta.serial': 'GIA-B', 'ir.x': '200' }, cfg: {} } },
  };
  const mem = new Map(), on = {}, log = { push: [], phase: [], toast: [], upload: [], notify: [] };
  const el = { addEventListener() {}, appendChild() {} };
  const ctx = {
    console, setTimeout, clearTimeout, setInterval() {}, navigator: { onLine: true }, CSS: { escape: s => s }, Blob,
    document: { visibilityState: 'visible', activeElement: null, body: el, querySelector: () => null, querySelectorAll: () => [],
      addEventListener: (t, f) => { (on[t] = on[t] || []).push(f); } },
    addEventListener() {},
    LocalStore: { getJSON: (k, d) => (mem.has(k) ? JSON.parse(mem.get(k)) : d), setJSON: (k, v) => { if (opts.full) return false; mem.set(k, JSON.stringify(v)); return true; } },
    Notify: { show: o => log.notify.push(o) },
    AppDialog: { confirm: async m => { log.ask = m; if (ctx.onConfirm) ctx.onConfirm(); return true; } },
    FileStore: { put: async (k, v) => { mem.set(k, v); }, get: async k => mem.get(k), del: async k => { mem.delete(k); } },
    Common: { isTempSerial: () => false },
    FinalCheck: { review: () => ({}), fieldLines: () => ['Chưa nhập: 3. Hạng mục giả'] },
  };
  ctx.window = ctx;
  ctx.App = {
    state: { v: {}, cfg: {}, db: null }, schema: { sections: [] },
    esc: String, toast: m => log.toast.push(m), go() {}, render() {}, rebuild() {}, recompute() {}, persist() {}, currentSection: () => 'field',
    confirmReplace: async () => true, cellLabel: k => k,
    openState(st, db) { ctx.FieldSyncUI.capture(); ctx.App.state = { v: copy(st.v), cfg: copy(st.cfg || {}), db }; },
  };
  ctx.DB = {
    user: { id: 'u' }, role: 'field', canEdit: () => false,
    fieldJobs: async () => [{ id: 'A', equipment_id: 'eqA', phase: 'open' }, { id: 'B', equipment_id: 'eqB', phase: 'open' }],
    fieldPull: async (sid, rev) => {
      if (ctx.hold && rev) await ctx.hold;
      const s = server[sid];
      return rev && !s.full ? { ok: true, full: false, rev: s.rev, phase: 'open', status: 'draft', changes: s.changes || [] }
        : { ok: true, full: true, rev: s.rev, phase: 'open', status: 'draft', app_state: copy(s.app_state) };
    },
    fieldPush: async (sid, list) => { log.push.push(...list.map(e => ({ sid, k: e.k, val: e.val }))); return { ok: true, applied: list.map(e => e.cid), conflicts: [], errors: [] }; },
    fieldSetPhase: async (sid, p) => { log.phase.push([sid, p]); return { ok: true }; },
    fieldUpload: async (sid, eq) => { log.upload.push([sid, eq]); },
  };
  vm.createContext(ctx);
  ['js/domain/field-sync.js', 'js/domain/field-trip.js', 'js/ui/field-sync-ui.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f }));
  const click = dataset => (on.click || []).forEach(f => f({ target: { closest: () => ({ dataset }) } }));
  const open = async id => { click({ fsOpen: id }); await tickUntil(() => ctx.App.state.db && ctx.App.state.db.sessionId === id); };
  return { ctx, server, log, click, open, S: id => ctx.FieldSyncUI.store.s[id] };
}

test('đổi sang phiếu khác trong lúc chờ lấy số: số của phiếu cũ không ghi vào phiếu mới', async () => {
  const t = setup();
  t.ctx.FieldSyncUI.jobsHTML(); await tickUntil(() => t.ctx.FieldSyncUI.jobsHTML().includes('data-fs-open'));
  await t.open('A');
  let release; t.ctx.hold = new Promise(r => { release = r; });
  Object.assign(t.server.A, { rev: 5, changes: [{ k: 'v:ir.x', val: '999', by: 'người khác' }] });
  const p = t.ctx.FieldSyncUI.tick(true);
  await new Promise(r => setTimeout(r, 20));
  await t.open('B');
  release(); await p;
  assert.equal(t.ctx.App.state.v['ir.x'], '200');
  assert.equal(t.S('A').rev, 1, 'chưa ghi được thì lần sau phải lấy lại');
  t.ctx.hold = null;
  await t.ctx.FieldSyncUI.tick(true);
  assert.deepEqual(t.log.push, []);
});

test('văn phòng mở lại (lấy cả biên bản): không gửi ngược số cũ trên máy', async () => {
  const t = setup();
  await t.open('A');
  Object.assign(t.server.A, { rev: 7, full: true, app_state: { v: { 'meta.serial': 'GIA-A', 'ir.x': '555' }, cfg: {} } });
  await t.ctx.FieldSyncUI.tick(true);
  assert.equal(t.ctx.App.state.v['ir.x'], '555');
  t.server.A.full = false;
  await t.ctx.FieldSyncUI.tick(true);
  assert.deepEqual(t.log.push, []);
});

test('ô vừa gõ (chưa vào hàng chờ) không mất khi đổi phiếu', async () => {
  const t = setup();
  await t.open('A');
  t.ctx.App.state.v['ir.y'] = '42';
  await t.open('B');
  await t.ctx.FieldSyncUI.tick(true);
  assert.deepEqual(copy(t.log.push), [{ sid: 'A', k: 'v:ir.y', val: '42' }]);
});

test('báo xong: gửi cả ô gõ trong lúc hỏi rồi mới báo', async () => {
  const t = setup();
  await t.open('A');
  t.ctx.App.state.v['ir.y'] = '1';
  t.ctx.onConfirm = () => { t.ctx.App.state.v['ir.z'] = '2'; };
  t.click({ fs: 'finish' });
  await tickUntil(() => t.log.phase.length);
  assert.deepEqual(t.log.push.map(x => x.k), ['v:ir.y', 'v:ir.z']);
  assert.deepEqual(t.log.phase, [['A', 'done']]);
});

test('ảnh gửi sau khi đã mở phiếu khác vẫn gắn đúng thiết bị', async () => {
  const t = setup();
  t.ctx.FieldSyncUI.jobsHTML(); await tickUntil(() => t.ctx.FieldSyncUI.jobsHTML().includes('data-fs-open'));
  await t.open('A');
  t.S('A').files.push({ id: 'f1', name: 'a.jpg', type: 'image/jpeg', kind: 'PHOTO', path: 'field/A/a.jpg', eq: 'eqA', err: '' });
  await t.ctx.FileStore.put('fsync-f1', { bytes: new ArrayBuffer(2), type: 'image/jpeg' });
  await t.open('B');
  await t.ctx.FieldSyncUI.tick(true);
  assert.deepEqual(t.log.upload, [['A', 'eqA']]);
});

test('máy không ghi được hàng chờ: báo một lần', async () => {
  const t = setup({ full: true });
  await t.open('A');
  t.ctx.App.state.v['ir.y'] = '1'; t.ctx.FieldSyncUI.capture();
  assert.equal(t.log.notify.length, 1);
});

test('cấu hình đổi ở hiện trường: CSDL cũ thì báo chưa gửi, CSDL mới thì gửi; cấu hình máy khác đổi thì dựng lại biểu mẫu', async () => {
  const t = setup();
  let built = null;
  t.ctx.App.rebuild = s => { built = s; };
  t.ctx.Common.eachField = () => {};
  t.server.A.app_state.cfg = { oltcWinding: 'HV' };
  await t.open('A');
  t.ctx.App.state.cfg.oltcWinding = 'MV'; t.ctx.FieldSyncUI.capture();
  assert.equal(t.S('A').queue.length, 0);
  assert.ok(t.S('A').hold['cfg:oltcWinding']);
  const pull = t.ctx.DB.fieldPull;
  t.ctx.DB.fieldPull = async (sid, rev) => Object.assign(await pull(sid, rev), { cfg: true });
  await t.ctx.FieldSyncUI.tick(true); await t.ctx.FieldSyncUI.tick(true);
  assert.ok(t.log.push.some(x => x.k === 'cfg:oltcWinding' && x.val === '"MV"'));
  t.server.A.rev = 2; t.server.A.changes = [{ k: 'cfg:hvMeas', val: '"SER"', by: 'Người khác' }];
  await t.ctx.FieldSyncUI.tick(true);
  assert.equal(t.ctx.App.state.cfg.hvMeas, 'SER');
  assert.equal(built, true, 'biểu mẫu dựng lại theo cấu hình mới');
});

test('báo xong: hộp hỏi liệt kê hạng mục chưa nhập; báo xong rồi thì khóa nhập với người hiện trường, văn phòng vẫn nhập được', async () => {
  const t = setup();
  await t.open('A');
  assert.equal(t.ctx.FieldSyncUI.locked(), '');
  t.click({ fs: 'finish' });
  await tickUntil(() => t.log.phase.length);
  assert.match(t.log.ask, /Chưa nhập: 3\. Hạng mục giả/);
  await tickUntil(() => t.S('A').phase === 'done');
  assert.match(t.ctx.FieldSyncUI.locked(), /báo xong/);
  t.ctx.DB.canEdit = () => true;
  assert.equal(t.ctx.FieldSyncUI.locked(), '');
  t.S('A').status = 'final';
  assert.match(t.ctx.FieldSyncUI.locked(), /chốt/);
});
