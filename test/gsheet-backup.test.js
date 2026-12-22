// Sao lưu dự phòng Supabase → Google Drive (tools/gsheet/apps-script/SaoLuu.gs): duyệt trang theo khóa, chia tệp,
// bỏ qua bảng chưa có, lỗi giữa chừng chạy tiếp không trùng / không mất dòng, tab tóm tắt, dọn bản cũ, chạy tự động nhiều lần.
// Dịch vụ Google và Supabase đều giả; số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const h = require('./harness.js');

const SRC = fs.readFileSync(path.join(h.ROOT, 'tools', 'gsheet', 'apps-script', 'SaoLuu.gs'), 'utf8');
const J = x => JSON.parse(JSON.stringify(x));
const pad = (n, w) => String(n).padStart(w, '0');

// ---------------------------------------------------------------- Supabase giả (PostgREST: order, limit, offset, khóa=gt.)
function fakeSupabase(tables, opts = {}) {
  const calls = [];
  let failLeft = 0, failTable = '';
  const api = {
    calls,
    failNext(table, n) { failTable = table; failLeft = n; },
    fetch(url, o) {
      calls.push(url);
      if (/\/auth\/v1\/token/.test(url)) {
        const b = JSON.parse(o.payload);
        if (b.password !== 'mat-khau-gia') return resp(400, JSON.stringify({ error_description: 'Invalid login credentials' }));
        return resp(200, JSON.stringify({ access_token: 'tok-gia' }));
      }
      const m = /\/rest\/v1\/(\w+)\?(.*)$/.exec(url);
      const t = m[1], q = new URLSearchParams(m[2]);
      if (!o.headers || o.headers.Authorization !== 'Bearer tok-gia') return resp(401, '{}');
      if (failLeft && t === failTable) { failLeft--; return resp(503, 'Service Unavailable'); }
      if (!tables[t]) return resp(404, JSON.stringify({ code: 'PGRST205', message: `Could not find the table 'public.${t}' in the schema cache` }));
      let rows = tables[t].slice();
      const order = (q.get('order') || '').split(',').filter(Boolean).map(s => s.replace(/\.asc$/, ''));
      rows.sort((a, b) => { for (const c of order) { if (a[c] < b[c]) return -1; if (a[c] > b[c]) return 1; } return 0; });
      for (const [k, v] of q) if (/^gt\./.test(v)) rows = rows.filter(r => r[k] > (typeof r[k] === 'number' ? Number(v.slice(3)) : v.slice(3)));
      const off = Number(q.get('offset') || 0), lim = Number(q.get('limit') || 1000);
      rows = rows.slice(off, off + lim);
      const sel = q.get('select');
      if (sel && sel !== '*') rows = rows.map(r => Object.fromEntries(sel.split(',').map(c => [c, r[c] ?? null])));
      return resp(200, JSON.stringify(rows));
    },
  };
  return api;
  function resp(code, body) { return { getResponseCode: () => code, getContentText: () => body }; }
}

// ---------------------------------------------------------------- Google giả
function fakeGoogle(sb) {
  const userProps = new Map(), scriptProps = new Map(), cache = new Map();
  const folders = new Map(); let fid = 0;
  const mkFolder = (name, parent) => {
    const f = { id: 'f' + (++fid), name, parent, files: [], trashed: false,
      getId: () => f.id, getName: () => f.name, getUrl: () => 'https://drive.example/' + f.id, isTrashed: () => f.trashed, setTrashed: v => { f.trashed = v; },
      createFolder: n => mkFolder(n, f), createFile: (n, text) => { f.files.push({ name: n, text }); },
      getFolders: () => iter([...folders.values()].filter(x => x.parent === f && !x.trashed)) };
    folders.set(f.id, f);
    return f;
  };
  const iter = list => { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; };
  const sheets = new Map();
  const mkSheet = name => {
    const sh = { name, data: [], note: '', sorted: 0,
      getRange: (r, c, nr = 1) => {
        const o = {
          setValues: v => { v.forEach((row, i) => { sh.data[r - 1 + i] = sh.data[r - 1 + i] || []; row.forEach((x, j) => { sh.data[r - 1 + i][c - 1 + j] = x; }); }); return o; },
          setFontWeight: () => o, setBackground: () => o, setNumberFormat: () => o, setNote: n => { sh.note = n; return o; },
          sort: spec => { sh.sorted++; const body = sh.data.slice(r - 1, r - 1 + nr); const s = spec[0]; body.sort((a, b) => (a[s.column - 1] < b[s.column - 1] ? -1 : a[s.column - 1] > b[s.column - 1] ? 1 : 0) * (s.ascending ? 1 : -1)); body.forEach((row, i) => { sh.data[r - 1 + i] = row; }); return o; },
        };
        return o;
      },
      getLastRow: () => sh.data.length, clear: () => { sh.data = []; }, setFrozenRows: () => {} };
    sheets.set(name, sh);
    return sh;
  };
  const triggers = [];
  const trig = fn => ({ fn, timeBased: () => ({ after: () => ({ create: () => { triggers.push({ getHandlerFunction: () => fn }); } }),
    everyDays: () => ({ atHour: () => ({ inTimezone: () => ({ create: () => { triggers.push({ getHandlerFunction: () => fn }); } }) }) }) }) });
  const mapProps = m => ({ getProperty: k => (m.has(k) ? m.get(k) : null), setProperty: (k, v) => { m.set(k, String(v)); } });
  const g = {
    console, JSON, Date, Math, String, Number, Object, Array, RegExp, Error,
    PropertiesService: { getUserProperties: () => mapProps(userProps), getScriptProperties: () => mapProps(scriptProps) },
    CacheService: { getUserCache: () => ({ get: k => cache.get(k) || null, put: (k, v) => cache.set(k, v) }) },
    UrlFetchApp: { fetch: (u, o) => sb.fetch(u, o) },
    DriveApp: {
      getFolderById: id => { const f = folders.get(id); if (!f) throw new Error('no folder'); return f; },
      getFoldersByName: n => iter([...folders.values()].filter(f => f.name === n && !f.parent && !f.trashed)),
      createFolder: n => mkFolder(n, null),
    },
    SpreadsheetApp: { getActive: () => ({ getSheetByName: n => sheets.get(n) || null, insertSheet: n => mkSheet(n) }) },
    LockService: { getUserLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    Utilities: { sleep: () => {}, formatDate: (d, tz, f) => f === 'yyyy-MM-dd_HHmm'
      ? `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}_${pad(d.getHours(), 2)}${pad(d.getMinutes(), 2)}` : d.toISOString() },
    ScriptApp: { getProjectTriggers: () => triggers.slice(), newTrigger: fn => trig(fn), deleteTrigger: t => { triggers.splice(triggers.indexOf(t), 1); } },
  };
  vm.createContext(g);
  vm.runInContext(SRC, g);
  g._ = { userProps, folders, sheets, triggers, cache };
  return g;
}

const DB = () => ({
  equipment_classes: [{ code: 'MC', name_vi: 'Máy cắt' }, { code: 'TI', name_vi: 'Biến dòng' }],
  substations: [{ id: 's-1', name: 'Trạm Giả 1' }],
  bays: [{ id: 'b-1', substation_id: 's-1', code: '901' }],
  equipment: Array.from({ length: 30 }, (_, i) => ({ id: 'e-' + pad(i, 3), class_code: 'MC', serial_no: 'SN-GIA-' + i })),
  test_sessions: Array.from({ length: 45 }, (_, i) => ({ id: 't-' + pad(i, 3), equipment_id: 'e-001', app_state: { v: { x: i } } })),
  measurements: Array.from({ length: 2500 }, (_, i) => ({ id: i + 1, session_id: 't-001', value: i })),
  test_findings: [{ id: 1, session_id: 't-001', status: 'pass' }],
  field_assignments: [{ session_id: 't-002', user_id: 'u-2' }, { session_id: 't-001', user_id: 'u-1' }],
  v_equipment: [{ id: 'e-002', substation_name: 'Trạm B', bay_code: '902', name: 'MC 902' }, { id: 'e-001', substation_name: 'Trạm A', bay_code: '901', name: 'MC 901' }],
  v_session_list: [{ id: 't-001', test_date: '2025-01-01' }, { id: 't-002', test_date: '2026-06-01' }],
});
const CFG = { url: 'https://gia.supabase.example', anon: 'anon-gia', email: 'saoluu@gia.example', pass: 'mat-khau-gia' };
function setup(tables = DB()) {
  const sb = fakeSupabase(tables);
  const g = fakeGoogle(sb);
  g._.userProps.set('SL_CFG', JSON.stringify(CFG));
  return { g, sb, tables };
}
const runAll = g => { let v = g.slBatDau(); for (let i = 0; i < 200 && v.state === 'running'; i++) v = g.slBuoc(); return v; };
const files = (g, st) => g._.folders.get(st.folderId).files;
const rowsOf = (g, st, t) => files(g, st).filter(f => f.name.startsWith(t + '.')).flatMap(f => JSON.parse(f.text));

test('đường dẫn trang: duyệt theo khóa (gt.) hoặc offset cho khóa ghép; tab tóm tắt chỉ lấy cột cần', () => {
  const { g } = setup();
  assert.strictEqual(g.slPagePath(g.slSpec('measurements'), { last: null }), 'measurements?select=*&order=id.asc&limit=1000');
  assert.strictEqual(g.slPagePath(g.slSpec('measurements'), { last: 1000 }), 'measurements?select=*&order=id.asc&limit=1000&id=gt.1000');
  assert.strictEqual(g.slPagePath(g.slSpec('test_sessions'), { last: 't-019' }), 'test_sessions?select=*&order=id.asc&limit=20&id=gt.t-019');
  assert.strictEqual(g.slPagePath(g.slSpec('field_assignments'), { off: 1000 }), 'field_assignments?select=*&order=session_id.asc,user_id.asc&limit=1000&offset=1000');
  assert.match(g.slPagePath(g.slSpec('v_equipment'), { last: null }), /^v_equipment\?select=substation_name%2Cbay_code%2C/);
});

test('sao lưu bấm tay: đủ dòng mọi bảng, chia tệp theo dung lượng, bảng chưa có thì bỏ qua, manifest + nhật ký', () => {
  const { g } = setup();
  vm.runInContext('SL_PART_BYTES = 40000;', g); // tệp nhỏ để thử chia tệp
  const v = runAll(g);
  assert.strictEqual(v.state, 'done');
  const st = JSON.parse(g._.userProps.get('SL_RUN'));
  const t = DB();
  ['equipment_classes', 'substations', 'bays', 'equipment', 'test_sessions', 'measurements', 'test_findings', 'field_assignments'].forEach(name => {
    const got = rowsOf(g, st, name);
    assert.strictEqual(got.length, t[name].length, name);
    if (name !== 'field_assignments') assert.strictEqual(new Set(got.map(r => r.id ?? r.code)).size, got.length, `${name}: không trùng dòng`);
  });
  assert.deepStrictEqual(J(rowsOf(g, st, 'test_sessions')[3].app_state), { v: { x: 3 } }, 'giữ nguyên dữ liệu JSON của biên bản');
  assert.ok(files(g, st).filter(f => f.name.startsWith('measurements.')).length > 1, 'measurements chia nhiều tệp');
  const man = JSON.parse(files(g, st).find(f => f.name === 'manifest.json').text);
  assert.strictEqual(man.tables.find(x => x.table === 'measurements').rows, 2500);
  assert.strictEqual(man.tables.find(x => x.table === 'library_docs').skipped, 'Chưa có trên CSDL');
  assert.ok(!man.tables.some(x => /^v_/.test(x.table)), 'tab tóm tắt không nằm trong bản khôi phục');
  // tab tóm tắt: tiêu đề + dòng, sắp xếp; nhật ký trạng thái Xong
  const eq = g._.sheets.get('SL_THIETBI');
  assert.strictEqual(eq.data[0][0], 'Trạm');
  assert.deepStrictEqual(eq.data.slice(1).map(r => r[0]), ['Trạm A', 'Trạm B']);
  assert.deepStrictEqual(g._.sheets.get('SL_BIENBAN').data.slice(1).map(r => r[0]), ['2026-06-01', '2025-01-01'], 'biên bản mới nhất lên đầu');
  const log = g._.sheets.get('SAO_LUU').data;
  assert.strictEqual(log.length, 2);
  assert.strictEqual(log[1][4], 'Xong');
  assert.match(log[1][9], /library_docs/);
  assert.strictEqual(v.run.rows, Object.values(t).reduce((n, r) => n + r.length, 0));
});

test('mất kết nối giữa chừng → trạng thái Lỗi, bấm chạy tiếp: không mất, không trùng dòng', () => {
  const { g, sb } = setup();
  vm.runInContext('SL_PART_BYTES = 40000; SL_STEP_MS = 0;', g); // mỗi bước một trang
  let v = g.slBatDau();
  for (let i = 0; i < 200 && v.state === 'running'; i++) {
    const st = JSON.parse(g._.userProps.get('SL_RUN'));
    if (st.tasks[st.i].t === 'measurements' && st.tasks[st.i].files.length === 1) sb.failNext('measurements', 3);
    v = g.slBuoc();
  }
  assert.strictEqual(v.state, 'error');
  assert.match(v.run.err, /measurements lỗi HTTP 503/);
  assert.strictEqual(g._.sheets.get('SAO_LUU').data[1][4], 'Lỗi — chưa xong');
  v = runAll(g);
  assert.strictEqual(v.state, 'done');
  const st = JSON.parse(g._.userProps.get('SL_RUN'));
  const got = rowsOf(g, st, 'measurements');
  assert.strictEqual(got.length, 2500);
  assert.strictEqual(new Set(got.map(r => r.id)).size, 2500);
});

test('chưa cài kết nối / sai mật khẩu → báo rõ, không tạo thư mục', () => {
  const { g } = setup();
  g._.userProps.delete('SL_CFG');
  assert.throws(() => g.slBatDau(), /Chưa cài đặt kết nối/);
  assert.strictEqual(g.slTrangThai().configured, false);
  g._.userProps.set('SL_CFG', JSON.stringify(Object.assign({}, CFG, { pass: 'sai' })));
  assert.throws(() => g.slBatDau(), /Không đăng nhập được Supabase.*Invalid login/);
  assert.strictEqual(g._.folders.size, 0);
});

test('lưu kết nối: kiểm tra địa chỉ, đăng nhập và đọc thử; mật khẩu để trống giữ mật khẩu cũ; trạng thái không trả mật khẩu', () => {
  const { g } = setup();
  assert.throws(() => g.slLuuCaiDat({ url: 'http://x', anon: 'a', email: 'e', pass: 'p' }), /https:\/\//);
  const v = g.slLuuCaiDat({ url: CFG.url + '/rest/v1/', anon: CFG.anon, email: CFG.email, pass: '' });
  assert.strictEqual(JSON.parse(g._.userProps.get('SL_CFG')).url, CFG.url);
  assert.strictEqual(JSON.parse(g._.userProps.get('SL_CFG')).pass, CFG.pass);
  assert.strictEqual(v.cfg.passSet, true);
  assert.ok(!JSON.stringify(v).includes(CFG.pass));
  const empty = setup({ substations: [] }).g;
  assert.throws(() => empty.slLuuCaiDat(CFG), /không thấy trạm nào/);
});

test('tự động: một lần chạy không xong → hẹn chạy tiếp; bật / tắt lịch hằng ngày', () => {
  const { g } = setup();
  vm.runInContext('SL_TRIGGER_MS = 0;', g); // mỗi lần chạy chỉ kịp một phần
  g.slTuDong();
  assert.ok(g._.triggers.some(t => t.getHandlerFunction() === 'slTiepTuc'));
  for (let i = 0; i < 39 && JSON.parse(g._.userProps.get('SL_RUN')).state === 'running'; i++) g.slTiepTuc();
  assert.strictEqual(g._.triggers.filter(t => t.getHandlerFunction() === 'slTiepTuc').length <= 1, true);
  vm.runInContext('SL_TRIGGER_MS = 60000;', g);
  g.slTiepTuc();
  assert.strictEqual(JSON.parse(g._.userProps.get('SL_RUN')).state, 'done');
  assert.strictEqual(JSON.parse(g._.userProps.get('SL_RUN')).kind, 'auto');
  assert.strictEqual(g.slDatTuDong(true).auto, true);
  assert.strictEqual(g._.triggers.filter(t => t.getHandlerFunction() === 'slTuDong').length, 1);
  g.slDatTuDong(true);
  assert.strictEqual(g._.triggers.filter(t => t.getHandlerFunction() === 'slTuDong').length, 1, 'không tạo trùng lịch');
  assert.strictEqual(g.slDatTuDong(false).auto, false);
});

test('hủy lần đang dở: thư mục vào Thùng rác, nhật ký Đã hủy', () => {
  const { g } = setup();
  vm.runInContext('SL_STEP_MS = 0;', g);
  let v = g.slBatDau();
  v = g.slBuoc();
  assert.strictEqual(v.state, 'running');
  const st = JSON.parse(g._.userProps.get('SL_RUN'));
  v = g.slHuy();
  assert.strictEqual(v.state, 'cancelled');
  assert.strictEqual(g._.folders.get(st.folderId).trashed, true);
  assert.strictEqual(g._.sheets.get('SAO_LUU').data[1][4], 'Đã hủy');
});

test('dọn bản cũ: giữ 30 ngày gần nhất và bản đầu mỗi tháng trong 12 tháng', () => {
  const { g } = setup();
  const now = new Date(2026, 11, 22, 3, 0);
  const names = ['2026-12-21_0200', '2026-11-25_0200', '2026-11-20_0200', '2026-11-01_0200', '2026-11-02_0200', '2026-10-05_0200', '2026-10-06_1015',
    '2025-12-01_0200', '2025-11-30_0200', 'khong-phai-ban-sao-luu'];
  assert.deepStrictEqual(J(g.slPrune(names, now)).sort(), ['2025-11-30_0200', '2026-10-06_1015', '2026-11-02_0200', '2026-11-20_0200'].sort());
});
