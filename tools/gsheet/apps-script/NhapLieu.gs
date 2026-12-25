// Form nhập phiếu hiện trường trên điện thoại (Web App của Apps Script, trang FormNhapLieu.html; Apps Script không cho tệp HTML trùng tên tệp .gs).
// Ứng dụng Google Sheets trên điện thoại không chạy menu / sidebar của Apps Script, nên form là một trang web riêng:
// mở bằng trình duyệt điện thoại, đọc và ghi vào đúng tab phiếu của file này.
// Triển khai: Apps Script → Triển khai → Tùy chọn triển khai mới → Ứng dụng web;
//   Thực thi với tư cách: "Người dùng truy cập ứng dụng web"; Ai có quyền truy cập: "Bất kỳ ai có Tài khoản Google".
//   Mỗi người dùng quyền của chính mình: chỉ người được chia sẻ file (Người chỉnh sửa) mới đọc / ghi được phiếu.
// Chống nhầm:
//   - chỉ hiện ô nhập (ô vàng); không sửa được cột A, nhãn, thông tin phiếu (trừ Trạng thái);
//   - ghi theo KHÓA Ô ở cột A, không theo số hàng (chèn / ẩn hàng không làm ghi lệch);
//   - mỗi lần ghi gửi kèm giá trị cũ: ô đã bị người khác sửa thì không ghi đè, báo lại để người dùng chọn;
//   - số thập phân gõ dấu chấm trên bàn phím điện thoại đổi thành dấu phẩy (tránh "1.500" bị đọc thành 1500).
// Dùng chung hằng số / hàm của Code.gs (cùng dự án Apps Script): HOME, MAU, C0, NV, STATUS, INFO, SPEC, templateById,
// progressOf, sheetEval, updateProgress, writeEval, showSection.

var FORM_PROP = 'SHEET_ID';
var FORM_INFO_EDIT = ['trangthai']; // ô thông tin phiếu sửa được từ form

// ---------- Hàm thuần (test chạy trong Node) ----------

function formText(v) {
  if (v === true || v === false) return v;
  if (v instanceof Date) {
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(v.getDate()) + '/' + p(v.getMonth() + 1) + '/' + v.getFullYear();
  }
  return v == null ? '' : String(v);
}

// Chữ người dùng gõ → chữ ghi vào phiếu. Ô số: bỏ khoảng trắng thừa, "1.25" → "1,25" (bàn phím số của điện thoại gõ dấu chấm)
function formNorm(val, kind) {
  var s = String(val == null ? '' : val).replace(/\s+/g, ' ').trim();
  if (kind === 'num' && /^[-+]?\d+\.\d+$/.test(s)) s = s.replace('.', ',');
  return s;
}

// Tra cứu kiểu ô theo Spec: ô một giá trị (F) và bảng (G, R)
function formSpecIndex(t) {
  var fields = {}, grids = {}, rows = {};
  var walk = function (r) {
    if (r[0] === 'F') fields[r[1]] = r;
    else if (r[0] === 'G') grids[r[1]] = r;
    else if (r[0] === 'R') rows[r[1] + '|' + r[2]] = r;
  };
  (t.head || []).forEach(walk);
  (t.sections || []).forEach(function (s) { s.rows.forEach(walk); });
  (t.remark || []).forEach(walk);
  return { fields: fields, grids: grids, rows: rows };
}

function fieldKind(f) {
  if (!f) return 'text';
  if (Array.isArray(f[3])) return 'opt';
  return f[3] === 'long' ? 'long' : f[3] === 'num' ? 'num' : 'text';
}

// Thông tin phiếu (các hàng #I) → { id, tram, thietbi, … }
function formInfo(values) {
  var o = {};
  values.forEach(function (v) {
    var a = String(v[0] || '');
    if (a.indexOf('#I|') === 0) o[a.slice(3)] = formText(v[C0 - 1]);
  });
  return o;
}

// Gợi ý chọn nhanh trên form (chỉ gợi ý: vẫn gõ được số khác; app và Spec.gs không đổi)
//   cách điện cao thế: cột Điện áp đo (V) của bảng điện trở cách điện (trừ hàng lõi từ / gông từ MBA)
//   cuộn thứ cấp TU / TI: ô Điện áp đo cuộn thứ cấp (V DC)
var FORM_QUICK = [
  { grid: /^(csv|dcl|mc|kh|kk)\.ir$|^ir(\.[A-C])?\.meas$/, col: 'u', skipRow: /lõi từ|gông từ|core|clamp/i, vals: ['2500', '5000'], unit: 'V' },
  { field: /^ir\.u$/, vals: ['500', '1000'], unit: 'V' },
];
function formQuick(gridId, colKey, rowLabel, fieldKey) {
  for (var k = 0; k < FORM_QUICK.length; k++) {
    var q = FORM_QUICK[k];
    if (fieldKey != null ? q.field && q.field.test(fieldKey)
      : q.grid && q.grid.test(gridId) && q.col === colKey && !(q.skipRow && q.skipRow.test(rowLabel))) return { vals: q.vals, unit: q.unit };
  }
  return null;
}

// Cột A..J của tab phiếu → mô hình form: mục, ô nhập (theo thứ tự trên phiếu), đánh giá nhanh, tiến độ
function formModel(t, values) {
  var ix = formSpecIndex(t);
  var info = formInfo(values);
  var sections = [], cells = [];
  var sec = null, grid = null, heads = [], group = '';
  values.forEach(function (v, r) {
    var a = String(v[0] || '');
    if (a.indexOf('#S|') === 0) {
      var id = a.slice(3), fixed = id === 'head' || id === 'tail';
      sec = { id: id, title: formText(v[1]), on: fixed || v[C0 - 1] === true, check: !fixed, cells: [] };
      sections.push(sec); grid = null; group = '';
      return;
    }
    if (!sec) return;
    if (a === '#P') { group = formText(v[1]); grid = null; return; }
    if (a.indexOf('#G|') === 0) { var g = a.split('|'); grid = { id: g[1], keys: (g[2] || '').split(','), title: formText(v[1]), n: r }; return; }
    if (a.indexOf('#H|') === 0) { heads = v.slice(C0 - 1, C0 - 1 + NV).map(formText); return; }
    var add = function (c) {
      c.id = c.key + '|' + c.i; c.sec = sections.length - 1; c.group = group; c.val = formText(v[C0 - 1 + c.i]);
      sec.cells.push(cells.length); cells.push(c);
    };
    if (a.indexOf('#F|') === 0) {
      var f = ix.fields[a.slice(3)], kind = fieldKind(f);
      add({ key: a, i: 0, k: a.slice(3), label: formText(v[1]), kind: kind, opts: kind === 'opt' ? optLabels(f[3]) : null, quick: formQuick(null, null, null, a.slice(3)) });
      return;
    }
    if (a.indexOf('#R|') === 0 && grid) {
      var p = a.split('|'), mask = p[3] || '', G = ix.grids[p[1]] || [], R = ix.rows[p[1] + '|' + p[2]] || [];
      var types = String(G[6] || ''), textRow = R[6] === 't';
      for (var i = 0; i < mask.length && i < NV; i++) {
        if (mask.charAt(i) !== '1') continue;
        var o = G[5] && G[5][i] ? optLabels(G[5][i]) : null;
        var kind2 = o ? 'opt' : (textRow || types.charAt(i) === 't') ? 'text' : 'num';
        add({ key: a, i: i, k: p[1] + '.' + p[2] + '.' + (grid.keys[i] || i), gid: grid.n, grid: grid.title, row: formText(v[1]), col: heads[i] || '',
          colKey: grid.keys[i] || '', kind: kind2, opts: o, quick: kind2 !== 'opt' ? formQuick(p[1], grid.keys[i] || '', formText(v[1])) : null });
      }
    }
  });
  sections.forEach(function (s) { s.n = s.cells.length; s.f = s.cells.filter(function (j) { return String(cells[j].val).trim() !== ''; }).length; });
  return { tpl: { id: t.id, label: t.label }, info: info, status: STATUS, sections: sections,
    cells: cells, evals: formEvals(t, values), progress: progressOf(values).text };
}

// Đánh giá nhanh theo hàng (mẫu có quy tắc): { khóa hàng (cột A): { status, text } }
function formEvals(t, values) {
  var out = {};
  if (!templateHasRules(t)) return out;
  sheetEval(t, values).forEach(function (r, i) { if (r) out[String(values[i][0])] = r; });
  return out;
}

// Áp các thay đổi của form vào bảng giá trị (sửa tại chỗ). Mỗi thay đổi { key, i, old, val, force }:
//   key = cột A của hàng; i = chỉ số cột giá trị (0 = cột C); old = giá trị form thấy lúc sửa.
// → { writes: [{ row, col, val }], toggles: [{ row, on }], conflicts: [{ key, i, cur, val }], errors: [{ key, i, msg }] }
function formApply(values, edits) {
  var out = { writes: [], toggles: [], conflicts: [], errors: [] };
  var rowOf = {};
  values.forEach(function (v, r) { var a = String(v[0] || ''); if (a && !(a in rowOf)) rowOf[a] = r; });
  (edits || []).forEach(function (e) {
    var key = String(e.key || ''), i = +e.i || 0, r = rowOf[key];
    var bad = function (msg) { out.errors.push({ key: key, i: i, msg: msg }); };
    if (r === undefined) return bad('Không thấy ô trên phiếu (phiếu đã đổi mẫu?)');
    var col = C0 - 1 + i, isSec = key.indexOf('#S|') === 0;
    if (isSec) {
      if (key === '#S|head' || key === '#S|tail' || i !== 0) return bad('Mục này không bỏ được');
      var on = e.val === true || e.val === 'true';
      if (!e.force && (values[r][col] === true) !== (e.old === true || e.old === 'true')) {
        out.conflicts.push({ key: key, i: i, cur: values[r][col] === true, val: on }); return;
      }
      values[r][col] = on; out.writes.push({ row: r + 1, col: col + 1, val: on }); out.toggles.push({ row: r + 1, on: on });
      return;
    }
    if (key.indexOf('#I|') === 0) {
      if (FORM_INFO_EDIT.indexOf(key.slice(3)) < 0 || i !== 0) return bad('Thông tin phiếu không sửa từ form');
      if (key === '#I|trangthai' && STATUS.indexOf(String(e.val)) < 0) return bad('Trạng thái không hợp lệ');
    } else if (key.indexOf('#F|') === 0) {
      if (i !== 0) return bad('Ô không hợp lệ');
    } else if (key.indexOf('#R|') === 0) {
      var mask = key.split('|')[3] || '';
      if (i < 0 || i >= NV || mask.charAt(i) !== '1') return bad('Ô không áp dụng');
    } else return bad('Ô không nhập được');
    var cur = formText(values[r][col]), val = formNorm(e.val, e.kind);
    if (cur.trim() === val) return; // không đổi
    if (!e.force && cur.trim() !== String(e.old == null ? '' : e.old).trim()) { out.conflicts.push({ key: key, i: i, cur: cur, val: val }); return; }
    values[r][col] = val; out.writes.push({ row: r + 1, col: col + 1, val: val });
  });
  return out;
}

// Danh mục cho màn hình Tạo phiếu: trạm → thiết bị (mẫu, số chế tạo từ DM_THIETBI), mẫu và chu kỳ hợp lệ
function formCatalog(rows, templates, cycles) {
  var labels = templates.map(function (t) { return t.label; }), by = {}, order = [];
  (rows || []).forEach(function (r) {
    var tram = String(formText(r[0])).trim(), tb = String(formText(r[1])).trim();
    if (!tram || !tb) return;
    if (!by[tram]) { by[tram] = []; order.push(tram); }
    if (by[tram].some(function (d) { return d.tb === tb; })) return;
    var mau = String(formText(r[2])).trim();
    by[tram].push({ tb: tb, mau: labels.indexOf(mau) >= 0 ? mau : '', serial: formText(r[5]), eqid: formText(r[DM_EQID]), bay: String(formText(r[DM_BAY] == null ? '' : r[DM_BAY])).trim() });
  });
  return {
    trams: order.map(function (t) { return { tram: t, devices: by[t] }; }),
    templates: labels,
    cycles: cycles.map(function (c) { return c[1]; }),
  };
}

// Phiếu chưa lấy vào app của cùng trạm + thiết bị: hỏi trước khi tạo thêm (tránh hai phiếu cho một lần thí nghiệm)
function formDupes(list, tram, tb) {
  var f = function (s) { return String(formText(s)).replace(/\s+/g, ' ').trim().toLowerCase(); };
  return (list || []).filter(function (x) { return !x.deleted && f(x.tram) === f(tram) && f(x.thietbi) === f(tb) && x.trangthai !== STATUS[2]; });
}

// 'yyyy-mm-dd' → Date (giữa trưa: đổi múi giờ không lùi sang ngày trước)
function formDate(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(formText(s));
  if (!m) return null;
  var d = new Date(+m[1], +m[2] - 1, +m[3], 12);
  return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null;
}

function isFormSheet(name, a1) { return name.indexOf(MAU) !== 0 && name.indexOf(XOA) !== 0 && String(a1 || '').indexOf('#T|') === 0; }
function isDeletedSheet(name, a1) { return name.indexOf(XOA) === 0 && String(a1 || '').indexOf('#T|') === 0; }

// ---------- Google Sheet ----------

function doGet() {
  return HtmlService.createHtmlOutputFromFile('FormNhapLieu')
    .setTitle('Nhập phiếu hiện trường')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

// Bảng tính của form: ID ghi khi chạy Cài đặt (Web App không có "bảng tính đang mở")
function formBook() {
  var id = typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties().getProperty(FORM_PROP) : '';
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.getActive();
  if (ss) return ss;
  throw new Error('Chưa cài đặt form: chủ file mở Google Sheet, chọn menu Phiếu hiện trường → Cài đặt / dựng lại mẫu.');
}

function formRememberBook(ss) {
  if (typeof PropertiesService === 'undefined' || !ss.getId) return;
  try { PropertiesService.getScriptProperties().setProperty(FORM_PROP, ss.getId()); } catch (e) { /* không chặn Cài đặt */ }
}

function formSheet(ss, name) {
  var sh = ss.getSheetByName(String(name || ''));
  if (!sh || !isGridSheet(sh) || !isFormSheet(sh.getName(), sh.getRange(1, 1).getValue())) throw new Error('Không thấy phiếu “' + name + '” (đã đổi tên hoặc xóa?). Tải lại danh sách.');
  return sh;
}

function formValues(sh) { return sh.getRange(1, 1, Math.max(1, sh.getLastRow()), C0 - 1 + NV).getValues(); }

// Danh sách phiếu (mới nhất trước)
function apiList() {
  var ss = formBook(), out = [];
  ss.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (name.indexOf(MAU) === 0 || name === HOME || !isGridSheet(sh)) return;
    var n = Math.min(sh.getLastRow(), INFO.length + 2);
    if (n < 2) return;
    var top = sh.getRange(1, 1, n, C0).getValues();
    var del = isDeletedSheet(name, top[0][0]);
    if (!del && !isFormSheet(name, top[0][0])) return;
    var t = templateById(String(top[0][0]).split('|')[1]);
    var o = formInfo(top);
    out.push({ name: name, tpl: t ? t.label : '', tram: o.tram || '', thietbi: o.thietbi || '', chuky: o.chuky || '', ngay: o.ngay || '',
      nguoi: o.nguoi || '', trangthai: o.trangthai || '', tiendo: o.tiendo || '', deleted: del });
  });
  return { list: out, title: ss.getName() };
}

function apiOpen(name) {
  var sh = formSheet(formBook(), name);
  var values = formValues(sh);
  var t = templateById(String(values[0][0]).split('|')[1]);
  if (!t) throw new Error('Phiếu dùng mẫu không còn trong Spec.gs. Chủ file dán lại Spec.gs rồi chạy Cài đặt.');
  var m = formModel(t, values);
  m.name = sh.getName();
  return m;
}

// Ghi các thay đổi; trả xung đột / lỗi, tiến độ và đánh giá nhanh mới
function apiSave(name, edits) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = formBook(), sh = formSheet(ss, name);
    var values = formValues(sh);
    var t = templateById(String(values[0][0]).split('|')[1]);
    var res = formApply(values, edits);
    res.writes.forEach(function (w) { sh.getRange(w.row, w.col).setValue(cellSafe(w.val)); });
    res.toggles.forEach(function (x) { showSection(sh, x.row, x.on); });
    var p = res.writes.length ? updateProgress(ss, sh) : progressOf(values);
    if (res.writes.length) writeEval(sh);
    SpreadsheetApp.flush();
    return { saved: res.writes.length, conflicts: res.conflicts, errors: res.errors, progress: p.text, evals: t ? formEvals(t, values) : {} };
  } finally {
    lock.releaseLock();
  }
}

// Xóa phiếu (xóa mềm, xem deletePhieu ở Code.gs) / khôi phục phiếu đã xóa
function apiDelete(name) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = formBook(), sh = formSheet(ss, name);
    var n = deletePhieu(ss, sh);
    SpreadsheetApp.flush();
    return { name: n };
  } finally {
    lock.releaseLock();
  }
}
function apiRestore(name) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = formBook(), sh = ss.getSheetByName(String(name || ''));
    if (!sh || !isGridSheet(sh) || !isDeletedSheet(sh.getName(), sh.getRange(1, 1).getValue())) throw new Error('Không thấy phiếu đã xóa “' + name + '” (có thể chủ file đã xóa hẳn). Tải lại danh sách.');
    var n = restorePhieu(ss, sh);
    SpreadsheetApp.flush();
    return { name: n };
  } finally {
    lock.releaseLock();
  }
}

// Màn hình Tạo phiếu: danh mục trạm / thiết bị, mẫu, chu kỳ, ngày hôm nay theo múi giờ của file
function apiNewInfo() {
  var ss = formBook(), dm = ss.getSheetByName(DM);
  if (!ss.getSheetByName(HOME) || !dm) throw new Error('Chưa cài đặt: chủ file chạy menu Phiếu hiện trường → Cài đặt.');
  var c = formCatalog(dmRows(dm), SPEC.templates, SPEC.cycles);
  c.today = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  return c;
}

// Tạo phiếu ở hiện trường. Chưa `force` mà thiết bị đã có phiếu đang mở → trả { dupes } để người dùng chọn
function apiCreate(o) {
  o = o || {};
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = formBook();
    if (!o.force) {
      var d = formDupes(apiList().list, o.tram, o.thietbi);
      if (d.length) return { dupes: d };
    }
    var ngay = formDate(o.ngay);
    if (!ngay) throw new Error('Ngày thí nghiệm không hợp lệ.');
    var sh = createPhieu(ss, { tram: o.tram, thietbi: o.thietbi, mau: o.mau, chuky: o.chuky, ngay: ngay, nguoi: o.nguoi });
    SpreadsheetApp.flush();
    return { name: sh.getName() };
  } finally {
    lock.releaseLock();
  }
}

// Menu trên máy tính: hiện link form để mở trên điện thoại
function moFormDienThoai() {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  var body = url
    ? '<p style="font:14px Arial">Mở link này trên điện thoại (nên thêm vào màn hình chính):</p><p style="font:14px Arial;word-break:break-all"><a href="'
      + url + '" target="_blank">' + url + '</a></p><p style="font:13px Arial;color:#555">Người mở phải được chia sẻ file này với quyền Người chỉnh sửa.</p>'
    : '<p style="font:14px Arial">Chưa triển khai form. Trong Apps Script: Triển khai → Tùy chọn triển khai mới → Ứng dụng web; Thực thi với tư cách: Người dùng truy cập ứng dụng web; '
      + 'Ai có quyền truy cập: Bất kỳ ai có Tài khoản Google. Xem tools/gsheet/README.md.</p>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(body).setWidth(460).setHeight(220), 'Form nhập trên điện thoại');
}

if (typeof module !== 'undefined') {
  module.exports = { formModel: formModel, formApply: formApply, formNorm: formNorm, formInfo: formInfo, formCatalog: formCatalog, formDupes: formDupes, formDate: formDate };
}
