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
var XOA = 'XOA_';     // phiếu đã xóa: tab ẩn, tên XOA_…; khôi phục được; menu "Xóa hẳn" mới xóa tab
var DELETED = 'Đã xóa';
var NV = 8;            // số cột giá trị (C…J)
var C0 = 3;            // cột giá trị đầu tiên (C)
var NCOL = C0 + NV;    // cột Ghi chú (K)
var EV = NCOL + 1;     // cột Đánh giá nhanh (L): tự tính theo quy tắc của mẫu (SPEC, phần tử thứ 6 của hàng bảng)
var COLOR = { input: '#fff4c2', na: '#e3e3e3', sec: '#1f4e79', secText: '#ffffff', grid: '#dbe7f3', head: '#eef3f8', info: '#f4f4f4',
  pass: '#d9f2d9', warn: '#ffe9a8', fail: '#f6c7c7' };
var EV_WORD = { pass: 'Đạt', warn: 'Cảnh báo', fail: 'Không đạt', info: '' };
var REASON = { REP: 'Sau sửa chữa/đại tu', ABN: 'Đột xuất' }; // chu kỳ → chữ "Lý do thí nghiệm" của app (còn lại trùng tên chu kỳ)
var STATUS = ['Đang nhập', 'Xong hiện trường', 'Đã lấy vào app'];
var INFO = [['id', 'Mã phiếu'], ['tram', 'Trạm'], ['thietbi', 'Thiết bị'], ['mau', 'Mẫu phiếu'], ['chuky', 'Chu kỳ'],
  ['ngay', 'Ngày thí nghiệm'], ['nguoi', 'Người thí nghiệm'], ['trangthai', 'Trạng thái'], ['tiendo', 'Tiến độ nhập'],
  ['eqid', 'Mã thiết bị (CSDL)']];
// HOME: ô nhập ở cột B
var H = { tram: 3, thietbi: 4, mau: 5, chuky: 6, ngay: 7, nguoi: 8, tao: 9, msg: 10, listHead: 12 };
var LIST_COLS = ['Mã phiếu', 'Trạm', 'Thiết bị', 'Mẫu phiếu', 'Chu kỳ', 'Ngày TN', 'Người TN', 'Tiến độ', 'Trạng thái', 'Cập nhật'];
// Cột của DM_THIETBI: giống FieldSheet.CATALOG_HEAD của app (nút "Danh mục cho phiếu hiện trường" chép đúng thứ tự này)
var DM_COLS = ['Trạm', 'Thiết bị', 'Mẫu phiếu', 'Hãng sản xuất', 'Kiểu loại', 'Số chế tạo', 'Năm sản xuất', 'Ghi chú', 'Mã thiết bị (CSDL)', 'Ngăn'];
var DM_EQID = 8; // cột (từ 0) mã thiết bị trong CSDL: phiếu mang mã này để app khớp đúng thiết bị
var DM_BAY = 9;  // cột (từ 0) ngăn lộ: cột cuối để DM_THIETBI dán trước đây không lệch; trống → form bỏ bước chọn ngăn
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
        hr.evalHead = s.rows.some(function (x) { return x[0] === 'R' && x[1] === r[1] && x[5]; });
      } else if (r[0] === 'R') {
        var gr = row('#R|' + r[1] + '|' + r[2] + '|' + r[4], r[3], 'gridRow', { mask: r[4], rule: r[5] || null });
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

// ---------- Đánh giá nhanh (chỉ ngưỡng QĐ 1901 ghi trong quy tắc của mẫu; không thay biên bản) ----------

// Chữ nhập trên phiếu → số: "1,25" / "1.500" / "> 10000" ; không phải số → NaN
function parseNum(x) {
  if (typeof x === 'number') return isFinite(x) ? x : NaN;
  var t = String(x == null ? '' : x).replace(/\s/g, '').replace(/^[<>≤≥]=?/, '');
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '');
  t = t.replace(',', '.');
  return /^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(t) ? Number(t) : NaN;
}
function fmtNum(x) { return String(Math.round(x * 100) / 100).replace('.', ','); }
function foldText(x) { return String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim(); }

// Một hàng bảng: vals (chữ theo cột), labels (tên cột), ref (hàng tham chiếu cùng bảng), fields (ô một giá trị), fopts (lựa chọn của ô)
// → { status: 'pass'|'warn'|'fail'|'info', text } ; hàng chưa nhập → null
function evalRule(rule, vals, labels, ref, fields, fopts) {
  var idx = [];
  vals.forEach(function (v, i) { if (String(v == null ? '' : v).trim() !== '') idx.push(i); });
  if (!rule || !idx.length) return null;
  var checks = [];
  var add = function (status, text) { checks.push({ status: status, text: text }); };
  var n = function (i) { return parseNum(vals[i]); };
  var bad = idx.filter(function (i) { return rule.ok === undefined && isNaN(n(i)); });
  if (bad.length) add('info', 'không đọc được số ở ' + bad.map(function (i) { return labels[i]; }).join(', '));
  var good = idx.filter(function (i) { return !isNaN(n(i)); });
  var u = rule.unit ? ' ' + rule.unit : '';
  if (rule.ok !== undefined) {
    var ng = idx.filter(function (i) { var f = foldText(vals[i]); return f.indexOf('khong') === 0 || f.indexOf('hong') === 0; });
    if (ng.length) add('fail', 'không đạt ở ' + ng.map(function (i) { return labels[i]; }).join(', '));
    else add('pass', 'kiểm tra đạt');
  }
  var limit = function (lim, isMin, what) {
    var out = good.filter(function (i) { return isMin ? n(i) < lim : n(i) > lim; });
    if (out.length) add('fail', out.map(function (i) { return labels[i] + ' ' + fmtNum(n(i)); }).join(', ') + (isMin ? ' < ' : ' > ') + fmtNum(lim) + u + (what || ''));
    else if (good.length) add('pass', (isMin ? '≥ ' : '≤ ') + fmtNum(lim) + u + (what || ''));
  };
  if (rule.min !== undefined) limit(rule.min, true);
  if (rule.max !== undefined) limit(rule.max, false);
  if (rule.maxField) {
    var lf = parseNum(fields[rule.maxField]);
    if (!isNaN(lf)) limit(lf, false, ' (NSX)');
    else if (!rule.spreadMin) add('info', 'chưa nhập giới hạn NSX');
  }
  if (rule.maxOpt) {
    var k = (fopts[rule.maxOpt] || []).indexOf(String(fields[rule.maxOpt] || '').trim());
    if (k >= 0 && rule.limits[k] !== undefined) limit(rule.limits[k], false);
    else add('info', 'chọn loại ở ô phía trên để đánh giá');
  }
  if (rule.spreadMin !== undefined && good.length >= 2) {
    var xs = good.map(n), mn = Math.min.apply(null, xs), mx = Math.max.apply(null, xs);
    var sp = mn > 0 ? (mx - mn) / mn * 100 : NaN;
    if (!isNaN(sp)) add(sp <= rule.spreadMin ? 'pass' : 'fail', 'lệch giữa các pha ' + fmtNum(sp) + ' %' + (sp <= rule.spreadMin ? ' ≤ ' : ' > ') + rule.spreadMin + ' %');
  }
  if (rule.range !== undefined && good.length >= 2) {
    var ys = good.map(n), d = Math.max.apply(null, ys) - Math.min.apply(null, ys);
    add(d <= rule.range ? 'pass' : 'fail', 'chênh giữa các pha ' + fmtNum(d) + u + (d <= rule.range ? ' ≤ ' : ' > ') + rule.range + u
      + (d <= rule.range ? '' : ': tách khỏi vận hành pha nóng nhất'));
  }
  if (rule.leak) {
    var a = rule.leak[0], b = rule.leak[1], warn = [], fail = [];
    good.forEach(function (i) {
      var r0 = parseNum((ref || [])[i]);
      if (n(i) <= a || (!isNaN(r0) && n(i) <= 1.3 * r0)) return;
      (n(i) <= b ? warn : fail).push(labels[i] + ' ' + fmtNum(n(i)) + ' mA');
    });
    if (fail.length) add('fail', fail.join(', ') + ' > ' + fmtNum(b) + ' mA: soi phát nhiệt, đo thành phần điện trở, tách CSV ra đo cách điện');
    if (warn.length) add('warn', warn.join(', ') + ' trong ' + fmtNum(a) + '–' + fmtNum(b) + ' mA: soi phát nhiệt, đo thành phần điện trở, đưa vào danh mục cảnh báo');
    if (!fail.length && !warn.length && good.length) add('pass', 'Irò ≤ ' + fmtNum(a) + ' mA hoặc ≤ 1,3 × Irò*');
  }
  if (rule.times) {
    var over = [], noRef = [];
    good.forEach(function (i) {
      var r1 = parseNum((ref || [])[i]);
      if (isNaN(r1)) noRef.push(labels[i]); else if (n(i) > rule.times * r1) over.push(labels[i] + ' ' + fmtNum(n(i) / r1) + ' lần');
    });
    if (over.length) add('fail', over.join(', ') + ' > ' + rule.times + ' lần giá trị khởi đầu');
    else if (noRef.length < good.length) add('pass', '≤ ' + rule.times + ' lần giá trị khởi đầu');
    if (noRef.length) add('info', 'chưa có giá trị khởi đầu ' + noRef.join(', '));
  }
  if (!checks.length) return null;
  var rank = { info: 0, pass: 1, warn: 2, fail: 3 };
  var worst = checks.reduce(function (w, c) { return rank[c.status] > rank[w] ? c.status : w; }, 'info');
  var shown = worst === 'pass' ? checks : checks.filter(function (c) { return c.status !== 'pass'; });
  var text = shown.map(function (c) { return c.text; }).join('; ');
  return { status: worst, text: (EV_WORD[worst] ? EV_WORD[worst] + ': ' : '') + text };
}

function templateHasRules(t) {
  return t.sections.some(function (s) { return s.rows.some(function (r) { return r[0] === 'R' && r[5]; }); });
}

// Cột A..J của phiếu → kết quả đánh giá theo từng hàng (null: không đánh giá / chưa nhập / mục bỏ tích)
function sheetEval(t, values) {
  var rules = {}, labels = {}, gkeys = {}, fopts = {};
  var walkF = function (f) { if (Array.isArray(f[3])) fopts[f[1]] = optLabels(f[3]); };
  t.head.forEach(walkF);
  t.sections.forEach(function (s) {
    s.rows.forEach(function (r) {
      if (r[0] === 'F') walkF(r);
      if (r[0] === 'G') { labels[r[1]] = r[4]; gkeys[r[1]] = r[3]; }
      if (r[0] === 'R' && r[5]) rules[r[1] + '|' + r[2]] = r[5];
    });
  });
  var fields = {}, rowVals = {};
  values.forEach(function (v) {
    var a = String(v[0] || '');
    if (a.indexOf('#F|') === 0) fields[a.slice(3)] = v[C0 - 1];
    if (a.indexOf('#R|') === 0) {
      var p = a.split('|');
      rowVals[p[1] + '|' + p[2]] = p[3].split('').map(function (m, i) { return m === '1' ? v[C0 - 1 + i] : ''; });
    }
  });
  var on = true;
  return values.map(function (v) {
    var a = String(v[0] || '');
    if (a.indexOf('#S|') === 0) { on = a === '#S|head' || a === '#S|tail' || v[C0 - 1] === true; return null; }
    if (!on || a.indexOf('#R|') !== 0) return null;
    var p = a.split('|'), rule = rules[p[1] + '|' + p[2]];
    if (!rule) return null;
    var vals = rowVals[p[1] + '|' + p[2]], lbls = labels[p[1]] || [], ref = rule.ref ? rowVals[p[1] + '|' + rule.ref] : null;
    if (rule.cols) { // quy tắc chỉ xét một số cột (vd bỏ cột điện áp đo, hàng kẹp)
      var keep = (gkeys[p[1]] || []).map(function (k, i) { return rule.cols.indexOf(k) >= 0 ? i : -1; }).filter(function (i) { return i >= 0; });
      var pick = function (a) { return a ? keep.map(function (i) { return a[i]; }) : a; };
      vals = pick(vals); lbls = pick(lbls); ref = pick(ref);
    }
    return evalRule(rule, vals, lbls, ref, fields, fopts);
  });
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
    .addItem('Cập nhật tiến độ và đánh giá nhanh mọi phiếu', 'capNhatTienDo')
    .addSeparator()
    .addItem('Form nhập trên điện thoại (link)', 'moFormDienThoai') // NhapLieu.gs
    .addSeparator()
    .addItem('Xóa hẳn các phiếu đã xóa (tab XOA_…)', 'xoaHanPhieu')
    .addToUi();
  if (typeof slMenu === 'function') slMenu(); // menu Sao lưu dữ liệu (SaoLuu.gs)
}

function caiDat() {
  var ss = SpreadsheetApp.getActive();
  ss.setSpreadsheetLocale('vi_VN');
  ss.setSpreadsheetTimeZone('Asia/Ho_Chi_Minh');
  if (typeof formRememberBook === 'function') formRememberBook(ss); // form nhập trên điện thoại (NhapLieu.gs) cần ID file
  var dm = ss.getSheetByName(DM) || buildDm(ss);
  dm.getRange(1, 1, 1, DM_COLS.length).setValues([DM_COLS]).setFontWeight('bold').setBackground(COLOR.grid);
  setDmRule(dm);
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
  setDmRule(sh);
  return sh;
}

// Danh sách chọn cột Mẫu phiếu của DM_THIETBI: làm lại mỗi lần cài đặt để có mẫu mới (Spec.gs cập nhật)
function setDmRule(dm) {
  var n = Math.max(500, dm.getLastRow() + 200);
  dm.getRange(2, 3, n, 1).setDataValidation(listRule(SPEC.templates.map(function (t) { return t.label; })));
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
  var ncol = templateHasRules(t) ? EV : NCOL;
  if (sh.getMaxColumns() < ncol) sh.insertColumnsAfter(sh.getMaxColumns(), ncol - sh.getMaxColumns());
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
  if (ncol === EV) {
    sh.getRange(1, EV).setValue('Đánh giá nhanh').setFontWeight('bold');
    rows.forEach(function (r, k) { if (r.evalHead) sh.getRange(k + 1, EV).setValue('Đánh giá nhanh').setFontWeight('bold').setBackground(COLOR.head); });
    sh.setColumnWidth(EV, 260);
    sh.getRange(1, EV, n, 1).setWrap(true);
  }
  sh.hideColumns(1);
  sh.setFrozenRows(1); sh.setFrozenColumns(2);
  if (sh.getMaxColumns() > ncol) sh.deleteColumns(ncol + 1, sh.getMaxColumns() - ncol);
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
  if (String(sh.getRange(1, 1).getValue()).indexOf('#T|') !== 0 || name.indexOf(MAU) === 0 || name.indexOf(XOA) === 0) return;
  var key = String(sh.getRange(row, 1).getValue());
  if (col === C0 && key.indexOf('#S|') === 0 && key !== '#S|head' && key !== '#S|tail') showSection(sh, row, e.range.getValue() === true);
  updateProgress(ss, sh);
  if (col >= C0 && col < NCOL) writeEval(sh);
}

function showSection(sh, row, on) {
  var keys = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  var span = sectionSpan(keys, row);
  if (span[1] < span[0]) return;
  if (on) sh.showRows(span[0], span[1] - span[0] + 1); else sh.hideRows(span[0], span[1] - span[0] + 1);
}

// Ghi cột Đánh giá nhanh của một phiếu (mẫu có quy tắc); không đụng ô số liệu
function writeEval(sh) {
  var t = templateById(String(sh.getRange(1, 1).getValue()).split('|')[1]);
  if (!t || !templateHasRules(t)) return;
  var n = sh.getLastRow();
  var values = sh.getRange(1, 1, n, C0 - 1 + NV).getValues();
  var res = sheetEval(t, values);
  var heads = sh.getRange(1, EV, n, 1).getValues();
  var out = [], bg = [];
  res.forEach(function (r, i) {
    var a = String(values[i][0] || '');
    var keep = i === 0 || a.indexOf('#H|') === 0; // ô tiêu đề cột
    out.push([keep ? heads[i][0] : (r ? r.text : '')]);
    bg.push([keep ? (i > 0 && heads[i][0] ? COLOR.head : null) : (r && COLOR[r.status] ? COLOR[r.status] : null)]);
  });
  sh.getRange(1, EV, n, 1).setValues(out).setBackgrounds(bg);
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
  var home = ss.getSheetByName(HOME);
  if (!home || !ss.getSheetByName(DM)) { SpreadsheetApp.getActive().toast('Chưa cài đặt: chạy menu Phiếu hiện trường → Cài đặt.'); return null; }
  var v = home.getRange(H.tram, 2, H.nguoi - H.tram + 1, 1).getValues().map(function (r) { return r[0]; });
  try {
    var sh = createPhieu(ss, { tram: v[0], thietbi: v[1], mau: v[2], chuky: v[3], ngay: v[4], nguoi: v[5] });
    say(home, 'Đã tạo phiếu ' + sh.getName() + ' — bấm link ở danh sách bên dưới để mở.', false);
    return sh;
  } catch (e) {
    say(home, e.message, true);
    return null;
  }
}

// Tạo phiếu từ tab mẫu (HOME trên máy tính và form điện thoại cùng dùng). Lỗi nhập → Error có lời nhắn cho người dùng.
// o: { tram, thietbi, mau (nhãn mẫu), chuky (nhãn hoặc mã), ngay (Date), nguoi }
function createPhieu(ss, o) {
  var home = ss.getSheetByName(HOME), dm = ss.getSheetByName(DM);
  if (!home || !dm) throw new Error('Chưa cài đặt: chủ file chạy menu Phiếu hiện trường → Cài đặt.');
  var tram = String(o.tram || '').trim(), tb = String(o.thietbi || '').trim(), mau = String(o.mau || '').trim();
  var chuky = String(o.chuky || '').trim(), ngay = o.ngay, nguoi = String(o.nguoi || '').trim();
  var miss = [];
  if (!tram) miss.push('Trạm'); if (!tb) miss.push('Thiết bị'); if (!mau) miss.push('Mẫu phiếu'); if (!chuky) miss.push('Chu kỳ');
  if (!(ngay instanceof Date) || isNaN(ngay.getTime())) miss.push('Ngày thí nghiệm');
  if (miss.length) throw new Error('Thiếu: ' + miss.join(', ') + '.');
  var code = cycleCode(chuky);
  if (!code) throw new Error('Chu kỳ “' + chuky + '” không có trong danh sách.');
  var t = templateByLabel(mau);
  var src = t && ss.getSheetByName(MAU + t.id);
  if (!src) throw new Error('Không có mẫu “' + mau + '”. Chạy menu Phiếu hiện trường → Cài đặt.');
  var tz = ss.getSpreadsheetTimeZone();
  var name = sheetName(tram, tb, Utilities.formatDate(ngay, tz, 'yyyy-MM-dd'), function (x) { return !!ss.getSheetByName(x); });
  var sh = src.copyTo(ss).setName(name);
  sh.showSheet();
  var values = sh.getRange(1, 1, sh.getLastRow(), C0 - 1 + NV).getValues();
  var put = function (r, x) { if (r) sh.getRange(r, C0).setValue(x); };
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
  // Mã phiếu là chữ gắn link tới tab (không dùng công thức HYPERLINK: ghi bằng setValues, bảng tính ngôn ngữ Việt Nam
  // đọc dấu phẩy ngăn đối số thành lỗi cú pháp)
  var at = Math.max(home.getLastRow(), H.listHead) + 1;
  home.getRange(at, 2, 1, 6).setValues([[tram, tb, mau, cycleLabel(code), Utilities.formatDate(ngay, tz, 'dd/MM/yyyy'), nguoi]]);
  home.getRange(at, 1).setRichTextValue(SpreadsheetApp.newRichTextValue().setText(name).setLinkUrl('#gid=' + sh.getSheetId()).build());
  updateProgress(ss, sh);
  return sh;
}

// ---------- Xóa / khôi phục phiếu ----------
// Xóa mềm: đổi tên tab thành XOA_<tên>, ẩn tab, HOME ghi "Đã xóa" và gạch ngang dòng. Số liệu trên tab giữ nguyên.
function freeName(ss, base) {
  base = String(base).slice(0, 95);
  var name = base, i = 2;
  while (ss.getSheetByName(name)) name = base + '-' + (i++);
  return name;
}
function homeRowOf(home, id) {
  var last = home ? home.getLastRow() : 0;
  if (!id || last <= H.listHead) return 0;
  var ids = home.getRange(H.listHead + 1, 1, last - H.listHead, 1).getDisplayValues();
  for (var i = 0; i < ids.length; i++) if (ids[i][0] === id) return H.listHead + 1 + i;
  return 0;
}
function phieuId(sh) {
  var values = sh.getRange(1, 1, sh.getLastRow(), C0 - 1 + NV).getValues();
  var r = infoRow(values, 'id');
  return r ? String(values[r - 1][C0 - 1]).trim() : '';
}
function deletePhieu(ss, sh) {
  var id = phieuId(sh) || sh.getName();
  var name = freeName(ss, XOA + sh.getName());
  sh.setName(name);
  sh.hideSheet();
  var home = ss.getSheetByName(HOME), r = homeRowOf(home, id);
  if (r) { home.getRange(r, 9).setValue(DELETED); home.getRange(r, 1, 1, LIST_COLS.length).setFontLine('line-through'); }
  return name;
}
function restorePhieu(ss, sh) {
  var id = phieuId(sh);
  var name = freeName(ss, id || sh.getName().slice(XOA.length));
  sh.setName(name);
  sh.showSheet();
  var home = ss.getSheetByName(HOME), r = homeRowOf(home, id);
  if (r) home.getRange(r, 1, 1, LIST_COLS.length).setFontLine('none');
  updateProgress(ss, sh); // ghi lại tiến độ, trạng thái của phiếu vào HOME
  return name;
}

// Menu (máy tính): xóa hẳn các tab XOA_… sau khi hỏi lại; không hoàn tác được (trừ lịch sử phiên bản của file)
function xoaHanPhieu() {
  var ss = SpreadsheetApp.getActive(), ui = SpreadsheetApp.getUi();
  var del = ss.getSheets().filter(function (sh) { return sh.getName().indexOf(XOA) === 0; });
  if (!del.length) { ui.alert('Không có phiếu đã xóa (tab XOA_…).'); return; }
  var list = del.slice(0, 15).map(function (sh) { return '• ' + sh.getName().slice(XOA.length); }).join('\n') + (del.length > 15 ? '\n…' : '');
  var ok = ui.alert('Xóa hẳn ' + del.length + ' phiếu?', list + '\n\nTab và số liệu bị xóa khỏi file, không khôi phục được từ form nữa '
    + '(chỉ còn lịch sử phiên bản của Google Sheet).', ui.ButtonSet.YES_NO);
  if (ok !== ui.Button.YES) return;
  del.forEach(function (sh) { ss.deleteSheet(sh); });
  ss.toast('Đã xóa hẳn ' + del.length + ' phiếu.');
}

// Trang tính biểu đồ (OBJECT) không có ô: getRange báo lỗi, nên bỏ qua
function isGridSheet(sh) {
  if (!sh.getType || typeof SpreadsheetApp === 'undefined' || !SpreadsheetApp.SheetType) return true;
  return sh.getType() === SpreadsheetApp.SheetType.GRID;
}

function capNhatTienDo() {
  var ss = SpreadsheetApp.getActive();
  ss.getSheets().forEach(function (sh) {
    if (sh.getName().indexOf(MAU) === 0 || sh.getName().indexOf(XOA) === 0 || !isGridSheet(sh)) return;
    if (String(sh.getRange(1, 1).getValue()).indexOf('#T|') === 0) { updateProgress(ss, sh); writeEval(sh); }
  });
}

// Node (test): xuất hàm thuần; trên Apps Script không có `module`
if (typeof module !== 'undefined') {
  module.exports = { layoutRows: layoutRows, progressOf: progressOf, sheetName: sheetName, sectionSpan: sectionSpan, sectionInCycle: sectionInCycle,
    cycleCode: cycleCode, templateById: templateById, parseNum: parseNum, evalRule: evalRule, sheetEval: sheetEval, NV: NV, C0: C0, EV: EV };
}
