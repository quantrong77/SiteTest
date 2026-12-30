// @ts-nocheck — mã viết không kiểu để chạy thử được bằng Node (test/backup-function.test.js)
// Edge Function `backup` (X43): sao lưu dữ liệu thô mọi bảng CSDL sang Google Drive của chủ dự án (Gmail thường, OAuth: khóa làm mới).
// Gọi bởi: lịch pg_cron mỗi ngày 2:00 + kiểm tra 5 phút / lần (đầu `x-backup-secret`), hoặc admin bấm trên trang "Sao lưu dữ liệu" (JWT người dùng).
// Chạy từng bước ngắn: mỗi bước làm tối đa BUDGET_MS / BYTES_PER_STEP, lưu vị trí vào backup_runs.progress sau mỗi tệp đã ghi lên Drive,
// rồi tự gọi bước sau. Bước bị đứt (lỗi mạng, hết giờ) → lần kiểm tra 5 phút chạy tiếp từ chỗ dừng. Không phân tích lại dữ liệu lớn (tiết kiệm CPU).
// Quyền Google `drive.file`: chỉ thấy thư mục / tệp do chính hàm này tạo. Không sao tệp .docx / .pdf trong Storage.
// Bí mật (Edge Functions → Secrets): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, BACKUP_CRON_SECRET.
// Cài đặt và tắt "Verify JWT" cho hàm này: docs/SAO_LUU_TU_DONG.md. Mã viết không kiểu (chạy được cả trong test Node).

const TABLES = [
  { t: 'equipment_classes', key: 'code' },
  { t: 'substations', key: 'id' },
  { t: 'bays', key: 'id' },
  { t: 'equipment', key: 'id' },
  { t: 'equipment_location', key: 'id' },
  { t: 'equipment_groups', key: 'id' },
  { t: 'equipment_group_members', key: 'id' },
  { t: 'test_sessions', key: 'id', heavy: true },
  { t: 'measurements', key: 'id' },
  { t: 'test_findings', key: 'id' },
  { t: 'documents', key: 'id' },
  { t: 'field_assignments', order: 'session_id,user_id' },
  { t: 'field_edits', key: 'id' },
  { t: 'criteria_overrides', key: 'key' },
  { t: 'maker_criteria', key: 'id' },
  { t: 'bushing_k_tables', key: 'id' },
  { t: 'workflow_guides', order: 'class_code,section_id,kind' },
  { t: 'library_docs', key: 'id' },
  { t: 'app_users', key: 'user_id' },
];
const CFG = {
  PAGE: 1000,            // dòng mỗi lần đọc (giới hạn PostgREST)
  HEAVY_PAGE: 20,        // biên bản (app_state lớn)
  PART_BYTES: 4000000,   // mỗi tệp JSON ~4 MB (tải lên Drive một lần)
  BUDGET_MS: 45000,      // mỗi bước
  BYTES_PER_STEP: 16000000,
  LEASE_MS: 120000,
  STALE_MS: 180000,      // bước im lặng quá 3 phút → lần kiểm tra chạy tiếp
  MAX_STEPS: 2000,
  KEEP_DAYS: 30,
  KEEP_MONTHS: 12,
  ROOT_NAME: 'Sao lưu Site Test Report',
  TZ_OFFSET_H: 7,
};
const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
// CORS: chỉ trang của app gọi từ trình duyệt (admin bấm Sao lưu). Thêm nguồn khác: bí mật APP_ORIGINS (cách nhau dấu phẩy).
// pg_cron gọi từ máy chủ, không qua CORS. Hàm vẫn bắt buộc JWT admin hoặc x-backup-secret dù nguồn nào.
const APP_ORIGINS = ['https://sitetest.ptc3.workers.dev', 'https://quantrong77.github.io'];
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
function corsFor(origin) {
  const extra = (env('APP_ORIGINS') || '').split(',').map(s => s.trim()).filter(Boolean);
  const ok = !!origin && (APP_ORIGINS.includes(origin) || extra.includes(origin) || LOCAL_ORIGIN.test(origin));
  return Object.assign({ 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' },
    ok ? { 'Access-Control-Allow-Origin': origin } : {});
}
// So bí mật theo thời gian không đổi (không lộ độ dài phần khớp qua thời gian trả lời)
function sameSecret(a, b) {
  const x = new TextEncoder().encode(String(a || '')), y = new TextEncoder().encode(String(b || ''));
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0);
  return d === 0;
}

const env = k => (globalThis.Deno && Deno.env.get(k)) || '';
const now = () => Date.now();
const json = (o, status = 200, cors = {}) => new Response(JSON.stringify(o), { status, headers: Object.assign({ 'Content-Type': 'application/json' }, cors) });
const later = p => { const w = globalThis.EdgeRuntime; if (w && w.waitUntil) w.waitUntil(p); return p; };

// ---------------------------------------------------------------- hàm thuần

/** Đường dẫn PostgREST một trang: theo khóa (> giá trị cuối) hoặc offset cho khóa ghép */
function pagePath(spec, cur, select) {
  const n = spec.heavy ? CFG.HEAVY_PAGE : CFG.PAGE;
  let p = `${spec.t}?select=${encodeURIComponent(select || '*')}`;
  if (spec.key) {
    p += `&order=${spec.key}.asc&limit=${n}`;
    if (cur.last !== null && cur.last !== undefined) p += `&${spec.key}=gt.${encodeURIComponent(String(cur.last))}`;
  } else p += `&order=${spec.order.split(',').map(c => c + '.asc').join(',')}&limit=${n}&offset=${cur.off || 0}`;
  return p;
}
/** Ghép các trang JSON (mảng) thành một mảng mà không phân tích lại */
function joinPages(pages) {
  const inner = pages.map(s => s.trim().slice(1, -1).trim()).filter(Boolean);
  return '[' + inner.join(',') + ']';
}
function stampOf(d) {
  const v = new Date(d.getTime() + CFG.TZ_OFFSET_H * 3600000), p = n => String(n).padStart(2, '0');
  return `${v.getUTCFullYear()}-${p(v.getUTCMonth() + 1)}-${p(v.getUTCDate())}_${p(v.getUTCHours())}${p(v.getUTCMinutes())}`;
}
/** Thư mục cần bỏ vào Thùng rác: ngoài 30 ngày gần nhất; trong 12 tháng giữ bản đầu tiên mỗi tháng.
 * bad: thư mục của lần sao lưu Lỗi (dở dang) — không được chiếm chỗ bản giữ của tháng */
function pruneList(names, at, bad = []) {
  const parsed = names.map(n => { const m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})/.exec(n); return m ? { n, d: Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - CFG.TZ_OFFSET_H, +m[5]), ym: m[1] + m[2], y: +m[1], mo: +m[2] } : null; })
    .filter(Boolean).sort((a, b) => a.d - b.d);
  const first = {};
  parsed.forEach(p => { if (!first[p.ym] && !bad.includes(p.n)) first[p.ym] = p.n; });
  const local = new Date(at.getTime() + CFG.TZ_OFFSET_H * 3600000);
  const minYm = (local.getUTCFullYear() * 12 + local.getUTCMonth()) - CFG.KEEP_MONTHS;
  return parsed.filter(p => {
    if (at - p.d < CFG.KEEP_DAYS * 86400000) return false;
    if (first[p.ym] === p.n && p.y * 12 + (p.mo - 1) >= minYm) return false;
    return true;
  }).map(p => p.n);
}
function newProgress() { return { i: 0, tasks: TABLES.map(s => ({ t: s.t, rows: 0, bytes: 0, files: [], done: false, skipped: '', last: null, off: 0 })) }; }
const missing = (code, body) => code === 404 || /PGRST205|42P01|does not exist|schema cache/i.test(String(body || ''));

// ---------------------------------------------------------------- CSDL (khóa service role, chỉ chạy trên máy chủ)
function db(path, opts = {}) {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  return fetch(`${env('SUPABASE_URL')}/rest/v1/${path}`, Object.assign({}, opts, {
    headers: Object.assign({ apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, opts.headers || {}),
  }));
}
async function dbJson(path, opts) {
  const r = await db(path, opts);
  const t = await r.text();
  if (!r.ok) throw new Error(`CSDL ${path.split('?')[0]}: HTTP ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}
const getRun = async id => ((await dbJson(`backup_runs?id=eq.${id}&select=*`)) || [])[0] || null;
const patchRun = (id, patch, extra = '') => dbJson(`backup_runs?id=eq.${id}${extra}`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(patch) });

/** Đọc một trang (văn bản gốc) → { text, n, last } | { missing } — thử lại khi mạng / CSDL tạm lỗi */
async function readPage(spec, cur) {
  let path = pagePath(spec, cur);
  if (spec.heavy) {
    // dòng lớn: lấy khóa trước (nhỏ), rồi lấy đủ cột theo danh sách khóa — không phải phân tích dữ liệu lớn
    const keys = await readText(pagePath(spec, cur, spec.key));
    if (keys.missing) return keys;
    const ids = JSON.parse(keys.text).map(r => r[spec.key]);
    if (!ids.length) return { text: '[]', n: 0, last: cur.last };
    path = `${spec.t}?select=*&order=${spec.key}.asc&${spec.key}=in.(${ids.map(x => encodeURIComponent(`"${x}"`)).join(',')})`;
    const full = await readText(path);
    if (full.missing) return full;
    return { text: full.text, n: ids.length, last: ids[ids.length - 1], short: ids.length < CFG.HEAVY_PAGE };
  }
  const r = await readText(path);
  if (r.missing) return r;
  const rows = JSON.parse(r.text);
  return { text: r.text, n: rows.length, last: spec.key && rows.length ? rows[rows.length - 1][spec.key] : cur.last, short: rows.length < CFG.PAGE };
}
async function readText(path) {
  for (let a = 0; a < 3; a++) {
    let r;
    try { r = await db(path, { headers: { Accept: 'application/json' } }); } catch (e) { if (a < 2) { await sleep(1500 * (a + 1)); continue; } throw new Error(`Không đọc được CSDL: ${e.message || e}`); }
    const t = await r.text();
    if (r.ok) return { text: t };
    if (missing(r.status, t)) return { missing: 'Chưa có trên CSDL' };
    if ((r.status === 429 || r.status >= 500) && a < 2) { await sleep(2000 * (a + 1)); continue; }
    throw new Error(`Đọc ${path.split('?')[0]} lỗi HTTP ${r.status}: ${t.slice(0, 200)}`);
  }
  throw new Error('Đọc CSDL không được sau 3 lần thử');
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------- Google Drive (OAuth: khóa làm mới của chủ dự án)
let gTok = null;
async function gToken() {
  if (gTok && gTok.exp > now() + 60000) return gTok.v;
  const id = env('GOOGLE_CLIENT_ID'), sec = env('GOOGLE_CLIENT_SECRET'), rt = env('GOOGLE_REFRESH_TOKEN');
  if (!id || !sec || !rt) throw new Error('Chưa nhập đủ bí mật Google (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN) cho Edge Function backup');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: sec, refresh_token: rt, grant_type: 'refresh_token' }).toString() });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === 'invalid_grant') throw new Error('Google từ chối khóa làm mới (invalid_grant): khóa đã hết hạn hoặc bị thu hồi. Màn hình xin quyền OAuth phải ở chế độ "In production" (chế độ Testing: khóa hết hạn sau 7 ngày). Lấy lại khóa theo hướng dẫn rồi nhập lại GOOGLE_REFRESH_TOKEN.');
    throw new Error(`Không lấy được quyền Google Drive: ${j.error_description || j.error || r.status}`);
  }
  gTok = { v: j.access_token, exp: now() + (j.expires_in || 3600) * 1000 };
  return gTok.v;
}
async function g(url, opts = {}) {
  for (let a = 0; a < 3; a++) {
    const r = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: `Bearer ${await gToken()}` }, opts.headers || {}) }));
    if (r.ok) return r.status === 204 ? null : r.json();
    const t = await r.text();
    if (r.status === 401 && a === 0) { gTok = null; continue; }
    if ((r.status === 429 || r.status >= 500 || (r.status === 403 && /rateLimit|userRateLimit/i.test(t))) && a < 2) { await sleep(2000 * (a + 1)); continue; }
    if (r.status === 403 && /storageQuotaExceeded/i.test(t)) throw new Error('Google Drive đầy dung lượng: dọn bớt Drive rồi bấm Chạy tiếp');
    throw new Error(`Google Drive lỗi HTTP ${r.status}: ${t.slice(0, 200)}`);
  }
  throw new Error('Google Drive không phản hồi sau 3 lần thử');
}
const folderUrl = id => `https://drive.google.com/drive/folders/${id}`;
async function mkFolder(name, parent) {
  const meta = { name, mimeType: 'application/vnd.google-apps.folder' };
  if (parent) meta.parents = [parent];
  return (await g(`${DRIVE}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) })).id;
}
async function upload(folder, name, text) {
  const b = 'sl' + Math.random().toString(36).slice(2);
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [folder], mimeType: 'application/json' })}\r\n`
    + `--${b}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${b}--`;
  return (await g(UPLOAD, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body })).id;
}
/** Thư mục gốc "Sao lưu Site Test Report": nhớ id trong backup_settings; bị xóa / vào Thùng rác thì tạo lại */
async function rootFolder() {
  const s = ((await dbJson('backup_settings?id=eq.1&select=root_folder_id')) || [])[0];
  if (s && s.root_folder_id) {
    try { const f = await g(`${DRIVE}/files/${s.root_folder_id}?fields=id,trashed`); if (f && !f.trashed) return f.id; } catch (e) { if (!/HTTP 404/.test(String(e.message))) throw e; }
  }
  const id = await mkFolder(CFG.ROOT_NAME, null);
  await dbJson('backup_settings', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ id: 1, root_folder_id: id, updated_at: new Date().toISOString() }) });
  return id;
}
async function pruneOld(root) {
  const q = encodeURIComponent(`'${root}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const list = (await g(`${DRIVE}/files?q=${q}&fields=files(id,name)&pageSize=1000`)).files || [];
  const bad = ((await dbJson('backup_runs?status=eq.error&select=folder_name')) || []).map(r => r.folder_name);
  const drop = new Set(pruneList(list.map(f => f.name), new Date(), bad));
  for (const f of list) if (drop.has(f.name)) await g(`${DRIVE}/files/${f.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
  return drop.size;
}

// ---------------------------------------------------------------- các bước sao lưu
async function startRun(kind, userId) {
  const cur = ((await dbJson('backup_runs?status=eq.running&select=*&order=started_at.desc&limit=1')) || [])[0];
  if (cur) return { run: cur, existing: true };
  await gToken(); // kiểm tra quyền Google trước khi tạo lần sao lưu
  const root = await rootFolder();
  const name = stampOf(new Date()) + (kind === 'manual' ? '_tay' : '');
  const fid = await mkFolder(name, root);
  const run = (await dbJson('backup_runs', { method: 'POST', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ kind, requested_by: userId || null, folder_id: fid, folder_name: name, folder_url: folderUrl(fid), progress: newProgress() }) }))[0];
  return { run, existing: false };
}

/** Một bước: giữ chỗ (lease) → đọc / ghi đến hết giờ → lưu vị trí → tự gọi bước sau. Trả 'done' | 'more' | 'busy' | 'stopped' */
async function step(id) {
  const t0 = now();
  const leased = await patchRun(id, { lease_until: new Date(t0 + CFG.LEASE_MS).toISOString(), heartbeat_at: new Date(t0).toISOString() },
    `&status=eq.running&or=(lease_until.is.null,lease_until.lt.${encodeURIComponent(new Date(t0).toISOString())})`);
  const run = leased && leased[0];
  if (!run) return 'busy';
  const p = run.progress && run.progress.tasks ? run.progress : newProgress();
  let nRows = Number(run.n_rows) || 0, nBytes = Number(run.n_bytes) || 0, used = 0;
  try {
    if ((run.steps || 0) >= CFG.MAX_STEPS) throw new Error('Quá số bước cho phép — kiểm tra dữ liệu / kết nối');
    while (p.i < p.tasks.length && now() - t0 < CFG.BUDGET_MS && used < CFG.BYTES_PER_STEP) {
      const k = p.tasks[p.i], spec = TABLES.find(s => s.t === k.t);
      const cur = { last: k.last, off: k.off }, pages = [];
      let bytes = 0, rows = 0, done = false, skip = '';
      do {
        const r = await readPage(spec, cur);
        if (r.missing) { skip = r.missing; break; }
        if (r.n) { pages.push(r.text); bytes += r.text.length; rows += r.n; }
        cur.last = r.last; cur.off += r.n;
        if (r.short || !r.n) { done = true; break; }
      } while (bytes < CFG.PART_BYTES && now() - t0 < CFG.BUDGET_MS);
      if (pages.length) {
        const name = `${k.t}.${String(k.files.length + 1).padStart(4, '0')}.json`;
        await upload(run.folder_id, name, joinPages(pages));
        k.files.push(name); k.rows += rows; k.bytes += bytes; k.last = cur.last; k.off = cur.off; // vị trí chỉ ghi nhận khi tệp đã lên Drive
        nRows += rows; nBytes += bytes; used += bytes; p.fails = 0;
      }
      if (skip) k.skipped = skip;
      if (done) k.done = true;
      if (k.done || k.skipped) p.i++;
      // lưu tiến trình sau mỗi tệp; lần sao lưu đã bị hủy → dừng
      const saved = await patchRun(id, { progress: p, n_rows: nRows, n_bytes: nBytes, heartbeat_at: new Date().toISOString() }, '&status=eq.running');
      if (!saved || !saved.length) return 'stopped';
    }
    if (p.i >= p.tasks.length) {
      const manifest = { app: 'site-test-report', kind: 'supabase-raw-backup', version: 1, run: id, folder: run.folder_name, started: run.started_at, finished: new Date().toISOString(),
        note: 'Dữ liệu thô từng bảng (JSON, PostgREST). Thứ tự tables = thứ tự nạp lại (bảng cha trước). Không gồm tệp trong Storage.',
        tables: p.tasks.map(k => ({ table: k.t, rows: k.rows, files: k.files, skipped: k.skipped || undefined })) };
      await upload(run.folder_id, 'manifest.json', JSON.stringify(manifest, null, 1));
      await patchRun(id, { status: 'done', finished_at: manifest.finished, lease_until: null, steps: (run.steps || 0) + 1, error: null, progress: p }, '&status=eq.running');
      try { await pruneOld(await rootFolder()); } catch (e) { console.warn('Dọn bản cũ lỗi', e); }
      return 'done';
    }
    await patchRun(id, { lease_until: null, steps: (run.steps || 0) + 1, error: null }, '&status=eq.running');
    return 'more';
  } catch (e) {
    await patchRun(id, { progress: p, n_rows: nRows, n_bytes: nBytes, lease_until: null, steps: (run.steps || 0) + 1, error: String(e && e.message || e) }, '&status=eq.running').catch(() => {});
    throw e;
  }
}

/** Chạy một bước rồi gọi bước sau (yêu cầu mới, thời gian chạy riêng); lỗi → để lần kiểm tra 5 phút thử lại, quá 5 lỗi liền → Lỗi */
async function chain(id) {
  let res;
  try { res = await step(id); } catch (e) {
    try {
      const run = await getRun(id);
      const fails = ((run && run.progress && run.progress.fails) || 0) + 1;
      if (run) await patchRun(id, fails >= 5 ? { status: 'error', finished_at: new Date().toISOString(), lease_until: null } : { progress: Object.assign({}, run.progress, { fails }) }, '&status=eq.running');
    } catch (e2) { console.warn('Không ghi được lỗi sao lưu', e2); }
    return 'error';
  }
  if (res === 'more') await callSelf({ action: 'step', id });
  return res;
}
function callSelf(body) {
  return fetch(`${env('SUPABASE_URL')}/functions/v1/backup`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-backup-secret': env('BACKUP_CRON_SECRET') }, body: JSON.stringify(body) })
    .then(r => r.text()).catch(e => console.warn('Không gọi được bước sau (lần kiểm tra 5 phút sẽ chạy tiếp)', e));
}

// ---------------------------------------------------------------- quyền gọi
async function adminOf(req) {
  const auth = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+/.test(auth)) return null;
  const r = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers: { Authorization: auth, apikey: env('SUPABASE_ANON_KEY') || env('SUPABASE_SERVICE_ROLE_KEY') } });
  if (!r.ok) return null;
  const u = await r.json();
  const row = ((await dbJson(`app_users?user_id=eq.${u.id}&select=role`)) || [])[0];
  return row && row.role === 'admin' ? u.id : null;
}
const isCron = req => { const s = env('BACKUP_CRON_SECRET'); return !!s && sameSecret(req.headers.get('x-backup-secret'), s); };

async function handler(req) {
  // header CORS theo nguồn gọi, gắn vào mọi phản hồi
  const cors = corsFor(req.headers.get('origin'));
  const reply = (o, status = 200) => json(o, status, cors);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply({ error: 'POST' }, 405);
  let body = {};
  try { body = await req.json(); } catch (e) { body = {}; }
  const cron = isCron(req);
  const admin = cron ? null : await adminOf(req);
  if (!cron && !admin) return reply({ error: 'Chỉ admin (hoặc lịch chạy của CSDL) gọi được hàm sao lưu' }, 403);
  try {
    if (body.action === 'start') {
      const { run, existing } = await startRun(cron ? 'auto' : 'manual', admin);
      later(chain(run.id));
      return reply({ id: run.id, existing });
    }
    if (body.action === 'step' && cron) { later(chain(body.id)); return reply({ ok: true }, 202); }
    if (body.action === 'resume') {
      const runs = (await dbJson(`backup_runs?status=eq.running&heartbeat_at=lt.${encodeURIComponent(new Date(now() - CFG.STALE_MS).toISOString())}&select=id`)) || [];
      runs.forEach(r => later(chain(r.id)));
      return reply({ resumed: runs.length });
    }
    if (body.action === 'retry' && admin) {
      // lần bị Lỗi: chạy tiếp từ chỗ dừng (vị trí đã lưu sau mỗi tệp)
      const run = await getRun(body.id);
      if (!run || run.status !== 'error') return reply({ ok: false, error: 'Chỉ chạy tiếp được lần sao lưu đang ở trạng thái Lỗi' });
      const busy = ((await dbJson('backup_runs?status=eq.running&select=id&limit=1')) || [])[0];
      if (busy) return reply({ ok: false, error: 'Đang có lần sao lưu khác chạy' });
      await patchRun(body.id, { status: 'running', finished_at: null, lease_until: null, progress: Object.assign({}, run.progress, { fails: 0 }) }, '&status=eq.error');
      later(chain(body.id));
      return reply({ ok: true, id: body.id });
    }
    if (body.action === 'cancel' && admin) {
      const run = await getRun(body.id);
      if (!run || run.status !== 'running') return reply({ ok: false, error: 'Lần sao lưu không còn chạy' });
      await patchRun(body.id, { status: 'cancelled', finished_at: new Date().toISOString(), lease_until: null, error: 'Admin hủy — thư mục dở dang chuyển vào Thùng rác Drive' });
      if (run.folder_id) await g(`${DRIVE}/files/${run.folder_id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }).catch(() => {});
      return reply({ ok: true });
    }
    if (body.action === 'check' && admin) {
      const o = { secrets: { GOOGLE_CLIENT_ID: !!env('GOOGLE_CLIENT_ID'), GOOGLE_CLIENT_SECRET: !!env('GOOGLE_CLIENT_SECRET'), GOOGLE_REFRESH_TOKEN: !!env('GOOGLE_REFRESH_TOKEN'), BACKUP_CRON_SECRET: !!env('BACKUP_CRON_SECRET') }, google: false, root: '' };
      try { await gToken(); o.google = true; o.root = folderUrl(await rootFolder()); } catch (e) { o.googleError = String(e.message || e); }
      return reply(o);
    }
    return reply({ error: 'Lệnh không hợp lệ' }, 400);
  } catch (e) {
    // chỉ admin / lịch chạy tới được đây (đã qua kiểm tra quyền): trả lời nhắn lỗi để admin xử lý, chi tiết ghi nhật ký hàm
    console.error('backup', e);
    return reply({ error: String(e && e.message || e).slice(0, 500) }, 500);
  }
}

globalThis.__backup = { handler, corsFor, sameSecret, pagePath, joinPages, pruneList, stampOf, step, chain, CFG, TABLES };
if (globalThis.Deno && Deno.serve) Deno.serve(handler);
