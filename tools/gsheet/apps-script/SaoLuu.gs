// Sao lưu dự phòng (X42): dữ liệu thô CSDL Supabase → thư mục Google Drive của chủ file (JSON, mỗi bảng một hoặc vài tệp)
// và hai tab tóm tắt dễ đọc trên Sheet (SL_THIETBI, SL_BIENBAN). Không sao tệp .docx / .pdf.
// Chạy tự động mỗi ngày (trình kích hoạt lúc 2 giờ sáng) hoặc bấm "Sao lưu ngay" ở bảng bên (BangSaoLuu.html, hiện tiến trình).
// Chỉ ĐỌC Supabase bằng tài khoản sao lưu vai trò Chỉ xem (admin tạo trong app); không ghi gì vào CSDL.
// Kết nối, mật khẩu, trạng thái lưu ở Thuộc tính NGƯỜI DÙNG của người cài: người khác cùng chỉnh Sheet không đọc được.
// Chạy theo từng bước ngắn, lưu vị trí sau mỗi tệp đã ghi → vượt giới hạn 6 phút của Apps Script, lỗi giữa chừng thì chạy tiếp từ chỗ dừng.

var SL_LOG = 'SAO_LUU';
var SL_ROOT_NAME = 'Sao lưu Site Test Report';
var SL_TZ = 'Asia/Ho_Chi_Minh';
var SL_PART_BYTES = 8 * 1024 * 1024; // mỗi tệp JSON tối đa ~8 MB
var SL_KEEP_DAYS = 30;               // giữ mọi bản trong 30 ngày gần nhất
var SL_KEEP_MONTHS = 12;             // cũ hơn: giữ bản đầu tiên mỗi tháng trong 12 tháng
var SL_AUTO_HOUR = 2;
var SL_STEP_MS = 25000;              // một bước khi bấm tay (bảng bên gọi liên tục, cập nhật tiến trình)
var SL_TRIGGER_MS = 270000;          // một lần chạy tự động (dưới 6 phút), còn dở thì hẹn chạy tiếp sau 1 phút
var SL_MAX_CONT = 40;

// Bảng sao lưu, theo thứ tự nạp lại được (bảng cha trước). key: khóa duyệt trang (> giá trị cuối); order: bảng khóa ghép (duyệt theo offset).
// page: số dòng mỗi lần đọc — biên bản (app_state) lớn nên đọc ít dòng.
var SL_TABLES = [
  { t: 'equipment_classes', key: 'code' },
  { t: 'substations', key: 'id' },
  { t: 'bays', key: 'id' },
  { t: 'equipment', key: 'id' },
  { t: 'equipment_location', key: 'id' },
  { t: 'equipment_groups', key: 'id' },
  { t: 'equipment_group_members', key: 'id' },
  { t: 'test_sessions', key: 'id', page: 20 },
  { t: 'measurements', key: 'id' },
  { t: 'test_findings', key: 'id' },
  { t: 'documents', key: 'id' },
  { t: 'field_assignments', order: 'session_id,user_id' },
  { t: 'field_edits', key: 'id', page: 500 },
  { t: 'criteria_overrides', key: 'key' },
  { t: 'maker_criteria', key: 'id', page: 200 },
  { t: 'bushing_k_tables', key: 'id', page: 200 },
  { t: 'workflow_guides', order: 'class_code,section_id,kind', page: 200 },
  { t: 'library_docs', key: 'id', page: 200 },
  { t: 'app_users', key: 'user_id' }
];
// Tab tóm tắt (đọc nhanh khi CSDL không vào được); ghi đè mỗi lần sao lưu
var SL_SUMMARY = [
  { t: 'v_equipment', sheet: 'SL_THIETBI', key: 'id', sort: [{ column: 1, ascending: true }, { column: 2, ascending: true }, { column: 4, ascending: true }],
    cols: [['substation_name', 'Trạm'], ['bay_code', 'Ngăn'], ['class_code', 'Loại'], ['name', 'Tên thiết bị'], ['serial_no', 'Số chế tạo'], ['manufacturer', 'Hãng'],
      ['model', 'Kiểu'], ['year_made', 'Năm SX'], ['status', 'Trạng thái'], ['removed_on', 'Ngày tháo'], ['n_sessions', 'Số lần TN'], ['id', 'Mã thiết bị (CSDL)']] },
  { t: 'v_session_list', sheet: 'SL_BIENBAN', key: 'id', sort: [{ column: 1, ascending: false }],
    cols: [['test_date', 'Ngày TN'], ['substation_name', 'Trạm'], ['bay_code', 'Ngăn'], ['class_code', 'Loại'], ['equipment_name', 'Thiết bị'], ['serial_no', 'Số chế tạo'],
      ['kind', 'Loại thí nghiệm'], ['status', 'Tình trạng'], ['report_no', 'Số biên bản'], ['n_fail', 'Hạng mục không đạt'], ['n_values', 'Số giá trị đo'], ['id', 'Mã lần TN (CSDL)']] }
];
var SL_KIND = { auto: 'Tự động', manual: 'Bấm tay' };
var SL_STATE_TEXT = { running: 'Đang chạy', done: 'Xong', error: 'Lỗi — chưa xong', cancelled: 'Đã hủy' };

// ---------- hàm thuần (test được ngoài Google) ----------

function slSpec(t) {
  return SL_TABLES.concat(SL_SUMMARY).filter(function (x) { return x.t === t; })[0] || null;
}
function slPageSize(spec) { return spec.page || 1000; }

/** Đường dẫn PostgREST của một trang: duyệt theo khóa (nhanh, ổn định) hoặc offset (khóa ghép) */
function slPagePath(spec, cur) {
  var n = slPageSize(spec);
  var sel = spec.cols ? spec.cols.map(function (c) { return c[0]; }).join(',') : '*';
  var p = spec.t + '?select=' + encodeURIComponent(sel);
  if (spec.key) {
    p += '&order=' + spec.key + '.asc&limit=' + n;
    if (cur.last !== null && cur.last !== undefined) p += '&' + spec.key + '=gt.' + encodeURIComponent(String(cur.last));
  } else {
    p += '&order=' + spec.order.split(',').map(function (c) { return c + '.asc'; }).join(',') + '&limit=' + n + '&offset=' + (cur.off || 0);
  }
  return p;
}

/** Danh sách việc của một lần sao lưu */
function slPlan() {
  return SL_TABLES.concat(SL_SUMMARY).map(function (s) {
    return { t: s.t, sheet: s.sheet || '', last: null, off: 0, rows: 0, bytes: 0, files: [], done: false, skipped: '' };
  });
}

/** Bảng chưa có trên CSDL (chưa chạy migration) → bỏ qua, không coi là lỗi */
function slMissing(code, body) {
  if (code === 404) return true;
  return /PGRST205|42P01|does not exist|schema cache/i.test(String(body || ''));
}

/** Thư mục cần bỏ (vào Thùng rác, khôi phục được 30 ngày): ngoài 30 ngày gần nhất; trong 12 tháng giữ bản đầu tiên mỗi tháng.
 * @param {string[]} names tên thư mục yyyy-MM-dd_HHmm… @param {Date} now */
function slPrune(names, now) {
  var day = 86400000, out = [], firstOfMonth = {};
  var parsed = names.map(function (n) {
    var m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})/.exec(n);
    return m ? { n: n, d: new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]), ym: m[1] + '-' + m[2] } : null;
  }).filter(Boolean).sort(function (a, b) { return a.d - b.d; });
  parsed.forEach(function (p) { if (!firstOfMonth[p.ym]) firstOfMonth[p.ym] = p.n; });
  var limitMonth = new Date(now.getFullYear(), now.getMonth() - SL_KEEP_MONTHS, 1); // tính theo tháng: tháng 12 năm trước vẫn giữ
  parsed.forEach(function (p) {
    if (now - p.d < SL_KEEP_DAYS * day) return;
    if (firstOfMonth[p.ym] === p.n && p.d >= limitMonth) return;
    out.push(p.n);
  });
  return out;
}

function slFmtBytes(b) {
  if (b >= 1048576) return (Math.round(b / 104857.6) / 10).toString().replace('.', ',') + ' MB';
  return Math.max(1, Math.round(b / 1024)) + ' kB';
}

/** Tóm tắt cho bảng bên (không có mật khẩu) */
function slView(st, cfg, auto) {
  var o = { configured: !!(cfg && cfg.url && cfg.anon && cfg.email && cfg.pass), auto: !!auto,
    cfg: cfg ? { url: cfg.url || '', anon: cfg.anon || '', email: cfg.email || '', passSet: !!cfg.pass } : { url: '', anon: '', email: '', passSet: false },
    state: st ? st.state : 'idle' };
  if (!st) return o;
  var rows = 0;
  st.tasks.forEach(function (k) { rows += k.rows; });
  var cur = st.tasks[Math.min(st.i, st.tasks.length - 1)];
  o.run = { id: st.id, kind: SL_KIND[st.kind] || st.kind, started: st.started, finished: st.finished || '', i: st.i, n: st.tasks.length,
    current: st.state === 'running' && cur ? cur.t : '', currentRows: cur ? cur.rows : 0, rows: rows, size: slFmtBytes(st.bytes || 0), err: st.err || '',
    folderUrl: st.folderUrl || '', tasks: st.tasks.map(function (k) { return { t: k.t, rows: k.rows, done: k.done, skipped: k.skipped, sheet: k.sheet }; }) };
  return o;
}

// ---------- Google: kết nối, tệp, trạng thái ----------

function slUserProps() { return PropertiesService.getUserProperties(); }
function slCfg() { try { return JSON.parse(slUserProps().getProperty('SL_CFG') || 'null'); } catch (e) { return null; } }
function slLoad() { try { return JSON.parse(slUserProps().getProperty('SL_RUN') || 'null'); } catch (e) { return null; } }
function slSave(st) { slUserProps().setProperty('SL_RUN', JSON.stringify(st)); }
function slAutoOn() { return ScriptApp.getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'slTuDong'; }); }

function slCleanUrl(u) { return String(u || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''); }

/** Đăng nhập tài khoản sao lưu → access token (giữ 50 phút trong bộ nhớ đệm của người dùng) */
function slToken(cfg, fresh) {
  var cache = CacheService.getUserCache();
  if (!fresh) { var t = cache.get('SL_TOKEN'); if (t) return t; }
  var r = UrlFetchApp.fetch(cfg.url + '/auth/v1/token?grant_type=password', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { apikey: cfg.anon }, payload: JSON.stringify({ email: cfg.email, password: cfg.pass })
  });
  var code = r.getResponseCode(), body = r.getContentText();
  if (code !== 200) {
    var msg = ''; try { var j = JSON.parse(body); msg = j.error_description || j.msg || j.message || ''; } catch (e) { msg = body.slice(0, 200); }
    throw new Error('Không đăng nhập được Supabase bằng tài khoản sao lưu (HTTP ' + code + (msg ? ': ' + msg : '') + '). Kiểm tra email, mật khẩu, địa chỉ dự án.');
  }
  var tok = JSON.parse(body).access_token;
  cache.put('SL_TOKEN', tok, 3000);
  return tok;
}

/** Đọc một trang; token hết hạn thì đăng nhập lại một lần → { rows, bytes } | { missing } */
function slFetchPage(cfg, spec, cur) {
  var url = cfg.url + '/rest/v1/' + slPagePath(spec, cur);
  for (var attempt = 0; attempt < 3; attempt++) {
    var r;
    try {
      r = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { apikey: cfg.anon, Authorization: 'Bearer ' + slToken(cfg, attempt > 0), Accept: 'application/json' } });
    } catch (e) {
      if (attempt < 2) { Utilities.sleep(2000 * (attempt + 1)); continue; } // mạng chập chờn: thử lại
      throw new Error('Không kết nối được Supabase khi đọc ' + spec.t + ': ' + (e.message || e));
    }
    var code = r.getResponseCode(), body = r.getContentText();
    if (code === 200) return { rows: JSON.parse(body), bytes: body.length };
    if (code === 401 && attempt === 0) continue;
    if (slMissing(code, body)) return { missing: 'Chưa có trên CSDL' };
    if ((code === 429 || code >= 500) && attempt < 2) { Utilities.sleep(3000 * (attempt + 1)); continue; }
    throw new Error('Đọc ' + spec.t + ' lỗi HTTP ' + code + ': ' + body.slice(0, 200));
  }
  throw new Error('Đọc ' + spec.t + ' không được sau 3 lần thử');
}

function slRootFolder() {
  var p = slUserProps(), id = p.getProperty('SL_ROOT');
  if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* đã xóa: tạo lại */ } }
  var it = DriveApp.getFoldersByName(SL_ROOT_NAME);
  var root = it.hasNext() ? it.next() : DriveApp.createFolder(SL_ROOT_NAME);
  p.setProperty('SL_ROOT', root.getId());
  return root;
}

function slLogSheet() {
  var ss = slBook(), sh = ss.getSheetByName(SL_LOG);
  if (!sh) {
    sh = ss.insertSheet(SL_LOG);
    var head = ['Mã lần', 'Kiểu', 'Bắt đầu', 'Kết thúc', 'Trạng thái', 'Số bảng', 'Số dòng', 'Dung lượng', 'Thư mục Drive', 'Ghi chú'];
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#e8eef7');
    sh.setFrozenRows(1);
  }
  return sh;
}
function slBook() {
  var ss = SpreadsheetApp.getActive();
  if (ss) return ss;
  var id = PropertiesService.getScriptProperties().getProperty(typeof FORM_PROP !== 'undefined' ? FORM_PROP : 'FORM_BOOK');
  if (id) return SpreadsheetApp.openById(id);
  throw new Error('Không thấy file Google Sheet: mở file, chạy menu Phiếu hiện trường → Cài đặt / dựng lại mẫu.');
}
function slStamp(d) { return Utilities.formatDate(d || new Date(), SL_TZ, 'dd/MM/yyyy HH:mm:ss'); }

function slLogRow(st) {
  var sh = slLogSheet(), rows = 0, okT = 0;
  st.tasks.forEach(function (k) { rows += k.rows; if (k.done || k.skipped) okT++; });
  var skipped = st.tasks.filter(function (k) { return k.skipped; }).map(function (k) { return k.t; });
  var note = st.err || (skipped.length ? 'Bỏ qua (chưa có trên CSDL): ' + skipped.join(', ') : '');
  var v = [[st.id, SL_KIND[st.kind] || st.kind, st.startedText || '', st.finishedText || '', SL_STATE_TEXT[st.state] || st.state, okT + '/' + st.tasks.length, rows, slFmtBytes(st.bytes || 0), st.folderUrl || '', note]];
  if (!st.logRow) st.logRow = Math.max(2, sh.getLastRow() + 1);
  sh.getRange(st.logRow, 1, 1, v[0].length).setValues(v);
}

function slSheetStart(spec) {
  var ss = slBook(), sh = ss.getSheetByName(spec.sheet) || ss.insertSheet(spec.sheet);
  sh.clear();
  var head = spec.cols.map(function (c) { return c[1]; });
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#e8eef7');
  sh.setFrozenRows(1);
}
function slSheetAppend(spec, rows) {
  if (!rows.length) return;
  var sh = slBook().getSheetByName(spec.sheet);
  var v = rows.map(function (r) { return spec.cols.map(function (c) { var x = r[c[0]]; return x === null || x === undefined ? '' : (typeof x === 'object' ? JSON.stringify(x) : x); }); });
  sh.getRange(sh.getLastRow() + 1, 1, v.length, spec.cols.length).setNumberFormat('@').setValues(v);
}
function slSheetEnd(spec, k) {
  var sh = slBook().getSheetByName(spec.sheet);
  if (!sh) return;
  if (k.rows > 1) sh.getRange(2, 1, k.rows, spec.cols.length).sort(spec.sort);
  sh.getRange(1, 1).setNote('Bản sao từ CSDL lúc ' + slStamp() + ' (' + k.rows + ' dòng). Chỉ để xem khi CSDL không vào được — sửa ở đây không cập nhật CSDL.');
}

// ---------- các bước sao lưu ----------

/** Bắt đầu lần sao lưu mới (đang có lần dở thì trả lần đó) */
function slStart(kind) {
  var cfg = slCfg();
  if (!cfg || !cfg.url || !cfg.pass) throw new Error('Chưa cài đặt kết nối Supabase cho tài khoản Google này. Mở bảng Sao lưu → Kết nối.');
  var st = slLoad();
  if (st && (st.state === 'running' || st.state === 'error')) return st; // lần dở: chạy tiếp từ chỗ dừng
  var now = new Date(), id = Utilities.formatDate(now, SL_TZ, 'yyyy-MM-dd_HHmm');
  slToken(cfg, true); // kiểm tra đăng nhập trước khi tạo thư mục
  var folder = slRootFolder().createFolder(id);
  st = { id: id, kind: kind, state: 'running', started: now.toISOString(), startedText: slStamp(now), folderId: folder.getId(), folderUrl: folder.getUrl(),
    tasks: slPlan(), i: 0, bytes: 0, err: '', logRow: 0, cont: 0 };
  slLogRow(st);
  slSave(st);
  return st;
}

/** Làm một phần việc của bảng đang sao (đến khi đủ một tệp ~8 MB, hết bảng hoặc hết giờ) */
function slRunTask(st, cfg, end) {
  var k = st.tasks[st.i], spec = slSpec(k.t);
  if (spec.sheet && !k.started) { slSheetStart(spec); k.started = true; }
  var cur = { last: k.last, off: k.off, rows: k.rows }, rows = [], bytes = 0, finished = false, missing = '';
  var n = slPageSize(spec);
  do { // ít nhất một trang mỗi bước
    var r = slFetchPage(cfg, spec, cur);
    if (r.missing) { missing = r.missing; break; }
    var page = r.rows;
    if (spec.sheet) {
      slSheetAppend(spec, page);
      k.rows += page.length; k.off += page.length; if (page.length && spec.key) k.last = page[page.length - 1][spec.key];
      cur = { last: k.last, off: k.off, rows: k.rows };
    } else {
      for (var j = 0; j < page.length; j++) rows.push(page[j]);
      bytes += r.bytes;
      cur.rows += page.length; cur.off += page.length; if (page.length && spec.key) cur.last = page[page.length - 1][spec.key];
    }
    if (page.length < n) { finished = true; break; }
    if (!spec.sheet && bytes >= SL_PART_BYTES) break;
  } while (Date.now() < end);
  if (rows.length) {
    var name = k.t + '.' + ('000' + (k.files.length + 1)).slice(-4) + '.json';
    DriveApp.getFolderById(st.folderId).createFile(name, JSON.stringify(rows), 'application/json');
    k.files.push(name); k.bytes += bytes; st.bytes += bytes;
    k.last = cur.last; k.off = cur.off; k.rows = cur.rows; // chỉ ghi nhận vị trí sau khi tệp đã ghi xong
  }
  if (missing) k.skipped = missing;
  if (finished) k.done = true;
  if (k.done || k.skipped) { if (spec.sheet && k.done) slSheetEnd(spec, k); st.i++; }
}

function slFinish(st) {
  var manifest = { app: 'site-test-report', kind: 'supabase-raw-backup', version: 1, id: st.id, started: st.started, finished: new Date().toISOString(),
    source: slCfg() ? slCfg().url : '', note: 'Dữ liệu thô từng bảng (PostgREST, JSON). Bảng cha trước bảng con theo thứ tự tables. Không gồm tệp .docx / .pdf trong Storage.',
    tables: st.tasks.filter(function (k) { return !k.sheet; }).map(function (k) { return { table: k.t, rows: k.rows, files: k.files, skipped: k.skipped || undefined }; }) };
  DriveApp.getFolderById(st.folderId).createFile('manifest.json', JSON.stringify(manifest, null, 1), 'application/json');
  st.state = 'done'; st.finished = manifest.finished; st.finishedText = slStamp(); st.err = '';
  slLogRow(st);
  try { slPruneFolders(); } catch (e) { /* dọn bản cũ lỗi: không ảnh hưởng bản vừa sao */ }
}

function slPruneFolders() {
  var root = slRootFolder(), it = root.getFolders(), all = {};
  while (it.hasNext()) { var f = it.next(); all[f.getName()] = f; }
  slPrune(Object.keys(all), new Date()).forEach(function (n) { all[n].setTrashed(true); });
}

/** Chạy tiếp lần sao lưu trong khoảng thời gian cho phép → trạng thái cho bảng bên */
function slStep(budgetMs) {
  var lock = LockService.getUserLock();
  if (!lock.tryLock(3000)) { var v = slView(slLoad(), slCfg(), slAutoOn()); v.busy = true; return v; }
  try {
    var st = slLoad();
    if (!st || (st.state !== 'running' && st.state !== 'error')) return slView(st, slCfg(), slAutoOn());
    var cfg = slCfg(), end = Date.now() + budgetMs;
    st.state = 'running'; st.err = '';
    try {
      do { if (st.i < st.tasks.length) slRunTask(st, cfg, end); } while (st.i < st.tasks.length && Date.now() < end);
      if (st.i >= st.tasks.length) slFinish(st);
    } catch (e) {
      st.state = 'error'; st.err = String(e && e.message || e);
      try { slLogRow(st); } catch (e2) { /* ghi nhật ký lỗi: bỏ qua */ }
    }
    slSave(st);
    return slView(st, cfg, slAutoOn());
  } finally { lock.releaseLock(); }
}

// ---------- chạy tự động ----------

function slTuDong() {
  var st = slLoad();
  if (!st || (st.state !== 'running' && st.state !== 'error')) slStart('auto');
  slContinue(true);
}
function slTiepTuc() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'slTiepTuc') ScriptApp.deleteTrigger(t); });
  slContinue(false);
}
function slContinue(first) {
  var st = slLoad();
  if (st && !first) { st.cont = (st.cont || 0) + 1; slSave(st); }
  var v = slStep(SL_TRIGGER_MS);
  st = slLoad();
  if (v.state === 'running' && (st.cont || 0) < SL_MAX_CONT) { ScriptApp.newTrigger('slTiepTuc').timeBased().after(60000).create(); return; }
  if (v.state === 'error' || v.state === 'running') throw new Error('Sao lưu chưa xong: ' + (st.err || 'quá số lần chạy tiếp')); // Google gửi thư báo lỗi trình kích hoạt
}

// ---------- gọi từ bảng bên (BangSaoLuu.html) ----------

function slMenu() {
  SpreadsheetApp.getUi().createMenu('Sao lưu dữ liệu').addItem('Mở bảng sao lưu', 'slMoBang').addToUi();
}
function slMoBang() {
  SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutputFromFile('BangSaoLuu').setTitle('Sao lưu dữ liệu CSDL'));
}
function slTrangThai() { return slView(slLoad(), slCfg(), slAutoOn()); }
function slBatDau() { slStart('manual'); return slStep(SL_STEP_MS); }
function slBuoc() { return slStep(SL_STEP_MS); }
function slHuy() {
  var lock = LockService.getUserLock();
  lock.waitLock(30000);
  try {
    var st = slLoad();
    if (!st || (st.state !== 'running' && st.state !== 'error')) return slTrangThai();
    st.state = 'cancelled'; st.finishedText = slStamp(); st.err = 'Đã hủy — thư mục dở dang chuyển vào Thùng rác Drive';
    try { DriveApp.getFolderById(st.folderId).setTrashed(true); } catch (e) { /* đã xóa tay */ }
    st.folderUrl = '';
    slLogRow(st); slSave(st);
    return slTrangThai();
  } finally { lock.releaseLock(); }
}
function slDatTuDong(on) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'slTuDong') ScriptApp.deleteTrigger(t); });
  if (on) {
    var cfg = slCfg();
    if (!cfg || !cfg.pass) throw new Error('Cài đặt kết nối trước khi bật sao lưu tự động.');
    ScriptApp.newTrigger('slTuDong').timeBased().everyDays(1).atHour(SL_AUTO_HOUR).inTimezone(SL_TZ).create();
  }
  return slTrangThai();
}
/** Lưu kết nối (mật khẩu để trống: giữ mật khẩu đã lưu); kiểm tra đăng nhập + đọc thử trước khi lưu */
function slLuuCaiDat(o) {
  var old = slCfg() || {};
  var cfg = { url: slCleanUrl(o.url), anon: String(o.anon || '').trim(), email: String(o.email || '').trim(), pass: o.pass ? String(o.pass) : (old.pass || '') };
  if (!/^https:\/\/[\w.-]+$/.test(cfg.url)) throw new Error('Địa chỉ dự án Supabase dạng https://<mã dự án>.supabase.co');
  if (!cfg.anon || !cfg.email || !cfg.pass) throw new Error('Nhập đủ khóa anon, email và mật khẩu tài khoản sao lưu.');
  var tok = slToken(cfg, true);
  var r = UrlFetchApp.fetch(cfg.url + '/rest/v1/substations?select=id&limit=1', { muteHttpExceptions: true, headers: { apikey: cfg.anon, Authorization: 'Bearer ' + tok } });
  if (r.getResponseCode() !== 200) throw new Error('Đăng nhập được nhưng không đọc được danh mục (HTTP ' + r.getResponseCode() + '). Tài khoản cần vai trò Chỉ xem trở lên.');
  if (!JSON.parse(r.getContentText()).length) throw new Error('Tài khoản đăng nhập được nhưng không thấy trạm nào: kiểm tra admin đã cấp vai trò Chỉ xem chưa.');
  slUserProps().setProperty('SL_CFG', JSON.stringify(cfg));
  return slTrangThai();
}
