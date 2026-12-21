// Phiếu nhập liệu hiện trường trên Google Sheet (Apps Script gắn với bảng tính).
// Sheet HOME: chọn Trạm → Thiết bị → Mẫu phiếu → Chu kỳ → tích "Tạo phiếu" → sao mẫu MAU_<mã> thành tab phiếu mới.
// Sheet DM_THIETBI: danh mục thiết bị (văn phòng nhập). Mẫu phiếu sinh từ SPEC (Spec.gs, tự sinh từ biểu mẫu app).
// Cột A của mẫu / phiếu (ẩn) ghi khóa số liệu của app để phiếu tải về (.xlsx) nhập lại vào app:
//   #T|<mã mẫu>|<phiên bản>  #I|<thông tin phiếu>  #S|<mục>  #P (nhóm)  #F|<khóa ô>  #G|<bảng>|<khóa cột,…>  #H|<bảng>
//   #R|<bảng>|<khóa hàng>|<1 = ô nhập, 0 = không áp dụng theo từng cột>
// Không bao giờ ghi đè tab phiếu đã có: "Cài đặt" chỉ tạo HOME / DM_THIETBI khi chưa có và dựng lại các tab MAU_*.

var HOME = 'HOME';
var DM = 'DM_THIETBI';
var MAU = 'MAU_';
var NV = 8;            // số cột giá trị (C…J)
var C0 = 3;            // cột giá trị đầu tiên (C)
var NCOL = C0 + NV;    // cột Ghi chú (K)
var COLOR = { input: '#fff4c2', na: '#e3e3e3', sec: '#1f4e79', secText: '#ffffff', grid: '#dbe7f3', head: '#eef3f8', info: '#f4f4f4' };
var REASON = { REP: 'Sau sửa chữa/đại tu', ABN: 'Đột xuất' }; // chu kỳ → chữ "Lý do thí nghiệm" của app (còn lại trùng tên chu kỳ)
var STATUS = ['Đang nhập', 'Xong hiện trường', 'Đã lấy vào app'];
var INFO = [['id', 'Mã phiếu'], ['tram', 'Trạm'], ['thietbi', 'Thiết bị'], ['mau', 'Mẫu phiếu'], ['chuky', 'Chu kỳ'],
  ['ngay', 'Ngày thí nghiệm'], ['nguoi', 'Người thí nghiệm'], ['trangthai', 'Trạng thái'], ['tiendo', 'Tiến độ nhập'],
  ['eqid', 'Mã thiết bị (CSDL)']];
// HOME: ô nhập ở cột B
var H = { tram: 3, thietbi: 4, mau: 5, chuky: 6, ngay: 7, nguoi: 8, tao: 9, msg: 10, listHead: 12 };
var LIST_COLS = ['Mã phiếu', 'Trạm', 'Thiết bị', 'Mẫu phiếu', 'Chu kỳ', 'Ngày TN', 'Người TN', 'Tiến độ', 'Trạng thái', 'Cập nhật'];
// Cột của DM_THIETBI: giống FieldSheet.CATALOG_HEAD của app (nút "Danh mục cho phiếu hiện trường" chép đúng thứ tự này)
var DM_COLS = ['Trạm', 'Thiết bị', 'Mẫu phiếu', 'Hãng sản xuất', 'Kiểu loại', 'Số chế tạo', 'Năm sản xuất', 'Ghi chú', 'Mã thiết bị (CSDL)'];
var DM_EQID = 8; // cột (từ 0) mã thiết bị trong CSDL: phiếu mang mã này để app khớp đúng thiết bị
var DM_META = { 3: 'meta.manuf', 4: 'meta.type', 5: 'meta.serial', 6: 'meta.year' }; // cột DM (từ 0) → ô phần đầu phiếu

// ---------- Hàm thuần (test chạy trong Node) ----------

function templateById(id) { return SPEC.templates.filter(function (t) { return t.id === id; })[0] || null; }
function templateByLabel(label) { return SPEC.templates.filter(function (t) { return t.label === label; })[0] || null; }
function cycleCode(label) { var c = SPEC.cycles.filter(function (x) { return x[1] === label || x[0] === label; })[0]; return c ? c[0] : ''; }
function cycleLabel(code) { var c = SPEC.cycles.filter(function (x) { return x[0] === code; })[0]; return c ? c[1] : code; }
function optLabels(o) { return (o || []).map(function (x) { return Array.isArray(x) ? x[1] : x; }); }

// Mục có làm trong chu kỳ này không (mẫu không có ma trận chu kỳ, hoặc Sau sửa chữa / Bất thường: làm tất cả)
function sectionInCycle(t, secId, code) {
  if (!t.cycles || !code || code === 'REP' || code === 'ABN' || !(secId in t.cycles)) return true;
  return t.cycles[secId].indexOf(code) >= 0;
}

// Dựng các hàng của một mẫu → [{ v: [A…K], kind, mask, opts, long }]
function layoutRows(t) {
  var out = [];
  var row = function (a, b, kind, extra) {
    var v = [a, b]; for (var i = 0; i < NV + 1; i++) v.push('');
    var r = { v: v, kind: kind }; for (var k in (extra || {})) r[k] = extra[k];
    out.push(r); return r;
  };
  var blank = function () { row('', '', 'blank'); };
  var field = function (f) {
    var r = row('#F|' + f[1], f[2], 'field', { mask: '1' });
    if (Array.isArray(f[3])) r.opts = optLabels(f[3]);
    if (f[3] === 'long') r.long = true;
  };
  row('#T|' + t.id + '|' + SPEC.version, 'PHIẾU NHẬP LIỆU HIỆN TRƯỜNG — ' + t.label, 'title');
  INFO.forEach(function (x) {
    var r = row('#I|' + x[0], x[1], 'info');
    if (x[0] === 'mau') r.v[C0 - 1] = t.label;
    if (x[0] === 'trangthai') { r.v[C0 - 1] = STATUS[0]; r.opts = STATUS; }
  });
  blank();
  row('#S|head', 'Thông tin thiết bị', 'sec');
  t.head.forEach(field);
  t.sections.forEach(function (s) {
    blank();
    var sr = row('#S|' + s.id, (s.no ? s.no + '. ' : '') + s.title, 'sec', { check: true });
    sr.v[C0] = 'Thực hiện';
    s.rows.forEach(function (r) {
      if (r[0] === 'F') field(r);
      else if (r[0] === 'P') row('#P', r[1], 'group');
      else if (r[0] === 'G') {
        row('#G|' + r[1] + '|' + r[3].join(','), r[2], 'gridTitle');
        var hr = row('#H|' + r[1], '', 'gridHead');
        r[4].forEach(function (lbl, i) { hr.v[C0 - 1 + i] = lbl; });
        hr.colOpts = r[5].map(function (o) { return o ? optLabels(o) : null; });
      } else if (r[0] === 'R') {
        var gr = row('#R|' + r[1] + '|' + r[2] + '|' + r[4], r[3], 'gridRow', { mask: r[4] });
        for (var j = out.length - 1; j >= 0; j--) if (out[j].kind === 'gridHead') { gr.colOpts = out[j].colOpts; break; }
      }
    });
  });
  blank();
  row('#S|tail', 'Ghi chú', 'sec');
  t.remark.forEach(field);
  return out;
}

// Đọc cột A: số ô nhập và số ô đã nhập (bỏ mục bỏ tích "Thực hiện")
function progressOf(values) {
  var on = true, n = 0, f = 0;
  values.forEach(function (v) {
    var a = String(v[0] || '');
    if (a.indexOf('#S|') === 0) { on = a === '#S|head' || a === '#S|tail' || v[C0 - 1] === true; return; }
    if (!on) return;
    var mask = a.indexOf('#F|') === 0 ? '1' : a.indexOf('#R|') === 0 ? a.split('|')[3] : '';
    for (var i = 0; i < mask.length; i++) {
      if (mask.charAt(i) !== '1') continue;
      n++;
      if (String(v[C0 - 1 + i] == null ? '' : v[C0 - 1 + i]).trim() !== '') f++;
    }
  });
  return { n: n, f: f, text: f + '/' + n + (n ? ' (' + Math.round(f * 100 / n) + '%)' : '') };
}

// Tên tab phiếu: bỏ ký tự Google Sheet không cho phép, thêm -2, -3… khi trùng
function sheetName(tram, thietbi, ymd, exists) {
  var base = (String(tram).trim() + '_' + String(thietbi).trim() + '_' + ymd).replace(/[\[\]\*\?\/\\:']/g, '-').replace(/\s+/g, ' ').slice(0, 90);
  var name = base, i = 2;
  while (exists(name)) name = base + '-' + (i++);
  return name;
}

// Hàng [đầu, cuối] của các hàng thuộc mục bắt đầu ở hàng `r` (1-based), theo cột A
function sectionSpan(keys, r) {
  var end = r;
  for (var i = r; i < keys.length; i++) { if (String(keys[i][0] || '').indexOf('#S|') === 0) break; end = i + 1; }
  return [r + 1, end];
}

// ---------- Google Sheet ----------

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Phiếu hiện trường')
    .addItem('Cài đặt / dựng lại mẫu', 'caiDat')
    .addItem('Tạo phiếu theo lựa chọn ở HOME', 'taoPhieu')
    .addItem('Cập nhật tiến độ mọi phiếu', 'capNhatTienDo')
    .addToUi();
}

function caiDat() {
  var ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetLocale('vi_VN');
  ss.setSpreadsheetTimeZone('Asia/Ho_Chi_Minh');
  var dm = ss.getSheetByName(DM) || buildDm(ss);
  dm.getRange(1, 1, 1, DM_COLS.length).setValues([DM_COLS]).setFontWeight('bold').setBackground(COLOR.grid);
  var home = ss.getSheetByName(HOME) || buildHome(ss);
  SPEC.templates.forEach(function (t) { buildTemplate(ss, t); });
  refreshHomeLists(ss, home, dm);
  ss.setActiveSheet(home);
  say(home, 'Đã cài đặt: ' + SPEC.templates.length + ' mẫu phiếu. Nhập danh mục ở ' + DM + ' rồi chọn Trạm.', false);
}

function buildDm(ss) {
  var sh = ss.insertSheet(DM);
  sh.getRange(1, 1, 1, DM_COLS.length).setValues([DM_COLS]).setFontWeight('bold').setBackground(COLOR.grid);
  sh.getRange(2, 1, 1, 3).setValues([['TBA Mẫu', 'AT1', SPEC.templates[0].label]]);
  sh.setFrozenRows(1);
  sh.setColumnWidths(1, DM_COLS.length, 150);
  sh.getRange(2, 3, 500, 1).setDataValidation(listRule(SPEC.templates.map(function (t) { return t.label; })));
  return sh;
}

function buildHome(ss) {
  var sh = ss.insertSheet(HOME, 0);
  sh.getRange(1, 1).setValue('PHIẾU NHẬP LIỆU HIỆN TRƯỜNG').setFontSize(14).setFontWeight('bold');
  var labels = [['Trạm'], ['Thiết bị'], ['Mẫu phiếu'], ['Chu kỳ'], ['Ngày thí nghiệm'], ['Người thí nghiệm'], ['Tạo phiếu']];
  sh.getRange(H.tram, 1, labels.length, 1).setValues(labels).setFontWeight('bold');
  sh.getRange(H.tram, 2, H.nguoi - H.tram + 1, 1).setBackground(COLOR.input);
  sh.getRange(H.chuky, 2).setDataValidation(listRule(SPEC.cycles.map(function (c) { return c[1]; })));
  sh.getRange(H.ngay, 2).setNumberFormat('dd/MM/yyyy')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  sh.getRange(H.tao, 2).insertCheckboxes();
  sh.getRange(H.tram, 3, 7, 1).setValues([['Chọn trạm (lấy từ ' + DM + ')'], ['Chọn thiết bị của trạm'], ['Tự điền theo danh mục, sửa được'],
    ['Hạng mục ngoài chu kỳ sẽ được ẩn'], [''], [''], ['Tích để tạo tab phiếu mới']]).setFontColor('#666666');
  sh.getRange(H.listHead, 1, 1, LIST_COLS.length).setValues([LIST_COLS]).setFontWeight('bold').setBackground(COLOR.grid);
  sh.setColumnWidth(1, 170); sh.setColumnWidth(2, 240); sh.setColumnWidths(3, LIST_COLS.length - 2, 120);
  sh.setFrozenRows(H.listHead);
  return sh;
}

function listRule(list) {
  return SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).build();
}

// Dựng lại một tab mẫu MAU_<mã> (ẩn). Mẫu không chứa số liệu nên dựng lại an toàn.
function buildTemplate(ss, t) {
  var name = MAU + t.id;
  var old = ss.getSheetByName(name);
  if (old) ss.deleteSheet(old);
  var sh = ss.insertSheet(name, ss.getNumSheets());
  var rows = layoutRows(t);
  var n = rows.length;
  if (sh.getMaxRows() < n) sh.insertRowsAfter(sh.getMaxRows(), n - sh.getMaxRows());
  if (sh.getMaxColumns() < NCOL) sh.insertColumnsAfter(sh.getMaxColumns(), NCOL - sh.getMaxColumns());
  var all = sh.getRange(1, 1, n, NCOL);
  var cb = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  var bg = [], fw = [], fc = [], nf = [], dv = [];
  rows.forEach(function (r) {
    var b = [], w = [], c = [], f = [], d = [];
    for (var col = 1; col <= NCOL; col++) {
      var i = col - C0; // chỉ số cột giá trị
      var isVal = i >= 0 && i < NV;
      var color = null, weight = 'normal', font = '#000000', fmt = 'General', rule = null;
      if (r.kind === 'title') { weight = 'bold'; }
      else if (r.kind === 'sec') { color = COLOR.sec; font = COLOR.secText; weight = 'bold'; }
      else if (r.kind === 'group') { weight = 'bold'; color = COLOR.head; }
      else if (r.kind === 'gridTitle') { weight = 'bold'; color = COLOR.grid; }
      else if (r.kind === 'gridHead') { weight = 'bold'; color = COLOR.head; }
      else if (r.kind === 'info') { color = col >= C0 ? COLOR.input : COLOR.info; if (col < C0) weight = 'bold'; fmt = '@'; }
      if (r.kind === 'field' && isVal) { color = COLOR.input; fmt = '@'; if (i === 0 && r.opts) rule = listRule(r.opts); }
      if (r.kind === 'gridRow' && isVal) {
        var on = r.mask.charAt(i) === '1';
        color = i < r.mask.length ? (on ? COLOR.input : COLOR.na) : null;
        if (on) { fmt = '@'; if (r.colOpts && r.colOpts[i]) rule = listRule(r.colOpts[i]); }
      }
      if (r.kind === 'info' && r.opts && i === 0) rule = listRule(r.opts);
      if (r.check && i === 0) { rule = cb; fmt = 'General'; color = COLOR.secText; }
      b.push(color); w.push(weight); c.push(font); f.push(fmt); d.push(rule);
    }
    bg.push(b); fw.push(w); fc.push(c); nf.push(f); dv.push(d);
  });
  all.setNumberFormats(nf);
  all.setValues(rows.map(function (r) { return r.check ? r.v.map(function (x, i) { return i === C0 - 1 ? true : x; }) : r.v; }));
  all.setBackgrounds(bg).setFontWeights(fw).setFontColors(fc).setDataValidations(dv).setVerticalAlignment('middle');
  sh.getRange(1, 2, n, 1).setWrap(true);
  // ô thông tin phiếu và ô một giá trị (trường) chiếm hết bề ngang cột giá trị
  rows.forEach(function (r, k) {
    if (r.kind === 'info' || r.kind === 'field') sh.getRange(k + 1, C0, 1, NV).merge().setWrap(!!r.long);
  });
  sh.getRange(1, NCOL).setValue('Ghi chú');
  sh.setColumnWidth(2, 210); sh.setColumnWidths(C0, NV, 92); sh.setColumnWidth(NCOL, 160);
  sh.hideColumns(1);
  sh.setFrozenRows(1); sh.setFrozenColumns(2);
  if (sh.getMaxColumns() > NCOL) sh.deleteColumns(NCOL + 1, sh.getMaxColumns() - NCOL);
  sh.hideSheet();
  return sh;
}

function dmRows(dm) {
  var last = dm.getLastRow();
  if (last < 2) return [];
  return dm.getRange(2, 1, last - 1, DM_COLS.length).getValues().filter(function (r) { return String(r[0]).trim() && String(r[1]).trim(); });
}

function uniq(a) { var s = {}; return a.filter(function (x) { x = String(x).trim(); if (!x || s[x]) return false; s[x] = 1; return true; }); }

function refreshHomeLists(ss, home, dm) {
  var rows = dmRows(dm);
  var trams = uniq(rows.map(function (r) { return String(r[0]).trim(); }));
  home.getRange(H.tram, 2).setDataValidation(trams.length ? listRule(trams) : null);
  home.getRange(H.mau, 2).setDataValidation(listRule(SPEC.templates.map(function (t) { return t.label; })));
  refreshDevices(home, dm);
}

function refreshDevices(home, dm) {
  var tram = String(home.getRange(H.tram, 2).getValue()).trim();
  var list = uniq(dmRows(dm).filter(function (r) { return String(r[0]).trim() === tram; }).map(function (r) { return String(r[1]).trim(); }));
  home.getRange(H.thietbi, 2).setDataValidation(list.length ? listRule(list) : null);
}

function say(home, msg, bad) {
  home.getRange(H.msg, 1, 1, 2).setValues([[bad ? 'Chưa tạo được' : 'Thông báo', msg]]).setFontColor(bad ? '#b00020' : '#1b5e20');
}

function onEdit(e) {
  var sh = e.range.getSheet();
  var name = sh.getName();
  var ss = sh.getParent();
  var row = e.range.getRow(), col = e.range.getColumn();
  if (name === HOME && col === 2) {
    var dm = ss.getSheetByName(DM);
    if (row === H.tram && dm) { sh.getRange(H.thietbi, 2, 2, 1).clearContent(); refreshDevices(sh, dm); }
    if (row === H.thietbi && dm) {
      var tram = String(sh.getRange(H.tram, 2).getValue()).trim(), tb = String(e.range.getValue()).trim();
      var hit = dmRows(dm).filter(function (r) { return String(r[0]).trim() === tram && String(r[1]).trim() === tb; })[0];
      if (hit && templateByLabel(String(hit[2]).trim())) sh.getRange(H.mau, 2).setValue(String(hit[2]).trim());
    }
    if (row === H.tao && e.range.getValue() === true) {
      try { taoPhieu(); } finally { sh.getRange(H.tao, 2).setValue(false); }
    }
    return;
  }
  if (name === DM) { var home = ss.getSheetByName(HOME); if (home) refreshHomeLists(ss, home, sh); return; }
  if (String(sh.getRange(1, 1).getValue()).indexOf('#T|') !== 0 || name.indexOf(MAU) === 0) return;
  var key = String(sh.getRange(row, 1).getValue());
  if (col === C0 && key.indexOf('#S|') === 0 && key !== '#S|head' && key !== '#S|tail') showSection(sh, row, e.range.getValue() === true);
  updateProgress(ss, sh);
}

function showSection(sh, row, on) {
  var keys = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  var span = sectionSpan(keys, row);
  if (span[1] < span[0]) return;
  if (on) sh.showRows(span[0], span[1] - span[0] + 1); else sh.hideRows(span[0], span[1] - span[0] + 1);
}

function infoRow(values, k) {
  for (var i = 0; i < values.length; i++) if (values[i][0] === '#I|' + k) return i + 1;
  return 0;
}

function updateProgress(ss, sh) {
  var values = sh.getRange(1, 1, sh.getLastRow(), C0 - 1 + NV).getValues();
  var p = progressOf(values);
  var rp = infoRow(values, 'tiendo');
  if (rp) sh.getRange(rp, C0).setValue(p.text);
  var home = ss.getSheetByName(HOME);
  if (!home) return p;
  var id = values[infoRow(values, 'id') - 1][C0 - 1];
  var st = values[infoRow(values, 'trangthai') - 1][C0 - 1];
  var last = home.getLastRow();
  if (last > H.listHead) {
    var ids = home.getRange(H.listHead + 1, 1, last - H.listHead, 1).getDisplayValues();
    for (var i = 0; i < ids.length; i++) {
      if (ids[i][0] === id) {
        home.getRange(H.listHead + 1 + i, 8, 1, 3).setValues([[p.text, st, new Date()]]);
        home.getRange(H.listHead + 1 + i, 10).setNumberFormat('dd/MM HH:mm');
        break;
      }
    }
  }
  return p;
}

function taoPhieu() {
  var ss = SpreadsheetApp.getActive();
  var home = ss.getSheetByName(HOME), dm = ss.getSheetByName(DM);
  if (!home || !dm) { SpreadsheetApp.getActive().toast('Chưa cài đặt: chạy menu Phiếu hiện trường → Cài đặt.'); return null; }
  var v = home.getRange(H.tram, 2, H.nguoi - H.tram + 1, 1).getValues().map(function (r) { return r[0]; });
  var tram = String(v[0]).trim(), tb = String(v[1]).trim(), mau = String(v[2]).trim(), chuky = String(v[3]).trim(), ngay = v[4], nguoi = String(v[5]).trim();
  var miss = [];
  if (!tram) miss.push('Trạm'); if (!tb) miss.push('Thiết bị'); if (!mau) miss.push('Mẫu phiếu'); if (!chuky) miss.push('Chu kỳ');
  if (!(ngay instanceof Date)) miss.push('Ngày thí nghiệm');
  if (miss.length) { say(home, 'Thiếu: ' + miss.join(', ') + '.', true); return null; }
  var t = templateByLabel(mau);
  var src = t && ss.getSheetByName(MAU + t.id);
  if (!src) { say(home, 'Không có mẫu “' + mau + '”. Chạy menu Phiếu hiện trường → Cài đặt.', true); return null; }
  var tz = ss.getSpreadsheetTimeZone();
  var name = sheetName(tram, tb, Utilities.formatDate(ngay, tz, 'yyyy-MM-dd'), function (x) { return !!ss.getSheetByName(x); });
  var sh = src.copyTo(ss).setName(name);
  sh.showSheet();
  var values = sh.getRange(1, 1, sh.getLastRow(), C0 - 1 + NV).getValues();
  var put = function (r, x) { if (r) sh.getRange(r, C0).setValue(x); };
  var code = cycleCode(chuky);
  put(infoRow(values, 'id'), name); put(infoRow(values, 'tram'), tram); put(infoRow(values, 'thietbi'), tb);
  put(infoRow(values, 'chuky'), cycleLabel(code)); put(infoRow(values, 'ngay'), Utilities.formatDate(ngay, tz, 'dd/MM/yyyy'));
  put(infoRow(values, 'nguoi'), nguoi);
  var hit = dmRows(dm).filter(function (r) { return String(r[0]).trim() === tram && String(r[1]).trim() === tb; })[0];
  if (hit && String(hit[DM_EQID]).trim()) put(infoRow(values, 'eqid'), String(hit[DM_EQID]).trim());
  var meta = { 'meta.project': tram, 'meta.site': tb, 'meta.date': Utilities.formatDate(ngay, tz, 'dd/MM/yyyy') };
  if (hit) for (var c in DM_META) if (String(hit[c]).trim()) meta[DM_META[c]] = String(hit[c]).trim();
  // Lý do thí nghiệm của biên bản: theo chu kỳ đã chọn, khi danh sách lựa chọn của mẫu có mục đó
  var reason = REASON[code] || cycleLabel(code);
  var rf = t.head.filter(function (f) { return f[1] === 'meta.reason'; })[0];
  if (rf && optLabels(rf[3]).indexOf(reason) >= 0) meta['meta.reason'] = reason;
  values.forEach(function (r, i) {
    var a = String(r[0]);
    if (a.indexOf('#F|') === 0 && meta[a.slice(3)] != null) put(i + 1, meta[a.slice(3)]);
    if (a.indexOf('#S|') === 0 && !sectionInCycle(t, a.slice(3), code)) { sh.getRange(i + 1, C0).setValue(false); showSection(sh, i + 1, false); }
  });
  // Apps Script đặt công thức theo cú pháp tiếng Anh (dấu phẩy ngăn đối số) dù bảng tính dùng ngôn ngữ Việt Nam
  var link = '=HYPERLINK("#gid=' + sh.getSheetId() + '","' + name.replace(/"/g, '""') + '")';
  var at = Math.max(home.getLastRow(), H.listHead) + 1;
  home.getRange(at, 1, 1, 7).setValues([[link, tram, tb, mau, cycleLabel(code), Utilities.formatDate(ngay, tz, 'dd/MM/yyyy'), nguoi]]);
  updateProgress(ss, sh);
  say(home, 'Đã tạo phiếu ' + name + ' — bấm link ở danh sách bên dưới để mở.', false);
  return sh;
}

function capNhatTienDo() {
  var ss = SpreadsheetApp.getActive();
  ss.getSheets().forEach(function (sh) {
    if (sh.getName().indexOf(MAU) === 0) return;
    if (String(sh.getRange(1, 1).getValue()).indexOf('#T|') === 0) updateProgress(ss, sh);
  });
}

// Node (test): xuất hàm thuần; trên Apps Script không có `module`
if (typeof module !== 'undefined') {
  module.exports = { layoutRows: layoutRows, progressOf: progressOf, sheetName: sheetName, sectionSpan: sectionSpan, sectionInCycle: sectionInCycle,
    cycleCode: cycleCode, templateById: templateById, NV: NV, C0: C0 };
}
