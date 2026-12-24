// Phiếu nhập liệu hiện trường trên Google Sheet (tools/gsheet): Spec.gs khớp biểu mẫu app, khóa ô đúng của app,
// và luồng Cài đặt → Tạo phiếu → nhập → tiến độ chạy trên một bảng tính giả (không gọi Google). Tên trạm / thiết bị giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const h = require('./harness.js');
const { buildSpecText, OUT } = require('../tools/gsheet/build-spec.cjs');

const DIR = path.join(h.ROOT, 'tools', 'gsheet', 'apps-script');
const read = f => fs.readFileSync(path.join(DIR, f), 'utf8');

// Nạp Spec.gs + Code.gs vào một ngữ cảnh như Apps Script (biến toàn cục dùng chung)
function loadGs(globals = {}) {
  const ctx = Object.assign({ console, Date }, globals);
  vm.createContext(ctx);
  vm.runInContext(read('Spec.gs') + '\n' + read('Code.gs').replace(/if \(typeof module[\s\S]*$/, ''), ctx);
  return ctx;
}

test('Spec.gs khớp biểu mẫu hiện tại của app (đổi biểu mẫu thì chạy node tools/gsheet/build-spec.cjs)', () => {
  assert.strictEqual(fs.readFileSync(OUT, 'utf8'), buildSpecText());
});

test('khóa ô trong mẫu phiếu là khóa số liệu của app, không trùng, không chứa ký tự ngăn cách', () => {
  const g = loadGs();
  const ctx = h.load(h.CORE.concat(h.TI, h.TU, h.KH, h.MC, h.DCL, h.CSV, h.KK));
  g.SPEC.templates.filter(t => !t.manual).forEach(t => {
    const T = ctx.EquipmentTypes.get(t.type);
    const schema = T.buildSchema(T.normalizeCfg(Object.assign(T.defaultCfg(), t.cfg)));
    const appKeys = new Set();
    const walk = sec => {
      (sec.fields || []).forEach(f => appKeys.add(f.k));
      (sec.grids || []).forEach(gr => gr.rows.forEach(r => gr.cols.forEach(c => appKeys.add(`${gr.id}.${r.k}.${c.k}`))));
      (sec.groups || []).forEach(walk);
    };
    schema.head.concat(schema.tail).forEach(f => appKeys.add(f.k));
    schema.sections.forEach(walk);
    const seen = new Set();
    let gridCols = null;
    g.layoutRows(t).forEach(r => {
      const a = r.v[0];
      if (a.startsWith('#G|')) gridCols = a.split('|')[2].split(',');
      const keys = a.startsWith('#F|') ? [a.slice(3)]
        : a.startsWith('#R|') ? [...a.split('|')[3]].map((m, i) => (m === '1' ? `${a.split('|')[1]}.${a.split('|')[2]}.${gridCols[i]}` : null)).filter(Boolean) : [];
      keys.forEach(k => {
        assert.ok(appKeys.has(k), `${t.id}: ${k} không có trong biểu mẫu app`);
        assert.ok(!seen.has(k), `${t.id}: trùng ${k}`);
        seen.add(k);
      });
      assert.ok(r.v.length === g.C0 + g.NV, `${t.id}: hàng sai số cột`);
    });
    // kháng khô: 4 hạng mục, vài cột đo → phiếu nhỏ hơn hẳn các loại khác
    const min = t.type === 'KK' ? 25 : 50;
    assert.ok(seen.size > min, `${t.id}: quá ít ô (${seen.size})`);
  });
});

test('mẫu MBA có đủ các mục chính; máy cắt có 2 cuộn cắt', () => {
  const g = loadGs();
  const mba = g.templateById('MBA_110');
  ['ir', 'bushing', 'wtgd', 'dcr', 'ratio', 'oltc', 'bct', 'noload'].forEach(id => assert.ok(mba.sections.some(s => s.id === id), id));
  const coil = g.templateById('MC_SF6').sections.find(s => s.id === 'coil');
  const labels = coil.rows.filter(r => r[0] === 'R').map(r => r[3]).join(' | ');
  assert.match(labels, /cắt 1/i); assert.match(labels, /cắt 2/i);
});

test('chu kỳ: mẫu có ma trận ẩn mục ngoài chu kỳ; MBA, Sau sửa chữa, Bất thường giữ mọi mục', () => {
  const g = loadGs();
  const mc = g.templateById('MC_SF6');
  assert.strictEqual(g.sectionInCycle(mc, 'aux', 'P3'), false);
  assert.strictEqual(g.sectionInCycle(mc, 'aux', 'P6'), true);
  assert.strictEqual(g.sectionInCycle(mc, 'aux', 'ABN'), true);
  assert.strictEqual(g.sectionInCycle(g.templateById('MBA_1P'), 'bct', 'P1'), true);
  assert.strictEqual(g.cycleCode('Định kỳ 3 năm'), 'P3');
});

test('tiến độ: đếm ô nhập của mục đang bật, bỏ ô không áp dụng', () => {
  const g = loadGs();
  const rows = g.layoutRows(g.templateById('TU_CVT'));
  const values = rows.map(r => (r.check ? r.v.map((x, i) => (i === g.C0 - 1 ? true : x)) : r.v.slice()));
  const total = g.progressOf(values).n;
  const iField = values.findIndex(v => v[0] === '#F|meta.serial');
  values[iField][g.C0 - 1] = 'SN-GIA-1';
  assert.strictEqual(g.progressOf(values).f, 1);
  const iSec = values.findIndex(v => v[0] === '#S|ratio');
  values[iSec][g.C0 - 1] = false;
  assert.ok(g.progressOf(values).n < total);
});

test('tên tab phiếu bỏ ký tự cấm và không trùng', () => {
  const g = loadGs();
  const have = new Set(['TBA Giả_AT1_2026-12-21']);
  assert.strictEqual(g.sheetName('TBA Giả', 'AT1', '2026-12-21', x => have.has(x)), 'TBA Giả_AT1_2026-12-21-2');
  assert.strictEqual(g.sheetName('A/B', 'T:1', '2026-12-21', () => false), 'A-B_T-1_2026-12-21');
});

// ---------- Bảng tính giả: đủ các hàm Code.gs dùng; định dạng / kiểm tra dữ liệu bỏ qua ----------
function fakeSheets() {
  let nextId = 1;
  const sheets = [];
  const chain = target => new Proxy(target, { get: (o, k) => (k in o ? o[k] : () => chain(o)) });
  function makeSheet(name) {
    const s = { name, id: nextId++, cells: new Map(), links: new Map(), hidden: new Set(), sheetHidden: false, maxRows: 1000, maxCols: 26 };
    const get = (r, c) => (s.cells.has(`${r},${c}`) ? s.cells.get(`${r},${c}`) : '');
    const set = (r, c, v) => { s.cells.set(`${r},${c}`, v); };
    const display = v => { const m = /^=HYPERLINK\(".*","(.*)"\)$/.exec(String(v)); return m ? m[1] : (v instanceof Date ? v.toISOString() : String(v)); };
    const range = (r, c, nr = 1, nc = 1) => {
      if (c + nc - 1 > s.maxCols) throw new Error('Phạm vi vượt quá số cột của trang tính');
      const grid = f => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => f(r + i, c + j)));
      return chain({
        getRow: () => r, getColumn: () => c, getSheet: () => sheet,
        getValues: () => grid(get), getDisplayValues: () => grid((a, b) => display(get(a, b))),
        getValue: () => get(r, c),
        setValues: v => { v.forEach((row, i) => row.forEach((x, j) => set(r + i, c + j, x))); return range(r, c, nr, nc); },
        setValue: v => { set(r, c, v); return range(r, c, nr, nc); },
        clearContent: () => { grid((a, b) => set(a, b, '')); return range(r, c, nr, nc); },
        insertCheckboxes: () => { grid((a, b) => set(a, b, false)); return range(r, c, nr, nc); },
        setRichTextValue: v => { set(r, c, v.text); s.links.set(`${r},${c}`, v.url); return range(r, c, nr, nc); },
      });
    };
    const lastRow = () => { let m = 0; s.cells.forEach((v, k) => { if (v !== '' && v != null) m = Math.max(m, +k.split(',')[0]); }); return m; };
    const sheet = chain({
      getName: () => s.name, setName: n => { s.name = n; return sheet; }, getSheetId: () => s.id, getParent: () => ss,
      getRange: (r, c, nr, nc) => range(r, c, nr, nc), getLastRow: lastRow,
      getMaxRows: () => s.maxRows, getMaxColumns: () => s.maxCols,
      insertRowsAfter: (a, n) => { s.maxRows += n; }, insertColumnsAfter: (a, n) => { s.maxCols += n; },
      deleteColumns: (a, n) => { s.maxCols -= n; },
      hideRows: (r, n) => { for (let i = 0; i < n; i++) s.hidden.add(r + i); },
      showRows: (r, n) => { for (let i = 0; i < n; i++) s.hidden.delete(r + i); },
      hideSheet: () => { s.sheetHidden = true; return sheet; }, showSheet: () => { s.sheetHidden = false; return sheet; },
      copyTo: () => { const n = makeSheet('Bản sao của ' + s.name); s.cells.forEach((v, k) => n._s.cells.set(k, v)); n._s.sheetHidden = s.sheetHidden; sheets.push(n); return n; },
      _s: s,
    });
    return sheet;
  }
  const ss = chain({
    getSheetByName: n => sheets.find(x => x.getName() === n) || null,
    insertSheet: (n, i) => { const x = makeSheet(n); sheets.splice(i == null ? sheets.length : i, 0, x); return x; },
    deleteSheet: x => sheets.splice(sheets.indexOf(x), 1),
    getNumSheets: () => sheets.length, getSheets: () => sheets.slice(), getSpreadsheetTimeZone: () => 'Asia/Ho_Chi_Minh',
  });
  const dv = chain({});
  const richText = () => { const v = { text: '', url: '' }; const b = { setText: t => { v.text = t; return b; }, setLinkUrl: u => { v.url = u; return b; }, build: () => v }; return b; };
  const SpreadsheetApp = { getActive: () => ss, newDataValidation: () => dv, newRichTextValue: richText };
  const Utilities = {
    formatDate: (d, tz, f) => {
      const p = n => String(n).padStart(2, '0');
      return f.replace('yyyy', d.getFullYear()).replace('MM', p(d.getMonth() + 1)).replace('dd', p(d.getDate()));
    },
  };
  return { ss, sheets, SpreadsheetApp, Utilities };
}

test('luồng trên bảng tính giả: cài đặt, chọn trạm / thiết bị, tạo phiếu theo chu kỳ, nhập số, tiến độ về HOME', () => {
  const f = fakeSheets();
  const g = loadGs({ SpreadsheetApp: f.SpreadsheetApp, Utilities: f.Utilities });
  g.caiDat();
  const names = f.sheets.map(s => s.getName());
  assert.ok(names.includes('HOME') && names.includes('DM_THIETBI'));
  assert.strictEqual(names.filter(n => n.startsWith('MAU_')).length, g.SPEC.templates.length);

  const dm = f.ss.getSheetByName('DM_THIETBI');
  const mc = g.templateById('MC_SF6');
  dm.getRange(3, 1, 1, 9).setValues([['TBA Giả', 'MC 171', mc.label, 'Hãng Giả', 'KIEU-1', 'SN-GIA-171', '2020', '', 'eq-gia-171']]);
  const home = f.ss.getSheetByName('HOME');
  const edit = (r, c, v) => { home.getRange(r, c).setValue(v); g.onEdit({ range: home.getRange(r, c) }); };
  edit(3, 2, 'TBA Giả');
  edit(4, 2, 'MC 171');
  assert.strictEqual(home.getRange(5, 2).getValue(), mc.label, 'mẫu tự điền theo danh mục');
  home.getRange(6, 2).setValue('Định kỳ 3 năm');
  home.getRange(7, 2).setValue(new Date(2026, 11, 21));
  home.getRange(8, 2).setValue('Người Giả');
  edit(9, 2, true);
  assert.strictEqual(home.getRange(9, 2).getValue(), false, 'ô Tạo phiếu bỏ tích lại');

  const ph = f.ss.getSheetByName('TBA Giả_MC 171_2026-12-21');
  assert.ok(ph, 'đã tạo tab phiếu');
  assert.strictEqual(ph._s.sheetHidden, false);
  const vals = ph.getRange(1, 1, ph.getLastRow(), 10).getValues();
  const rowOf = k => vals.findIndex(v => v[0] === k) + 1;
  assert.strictEqual(vals[rowOf('#F|meta.serial') - 1][2], 'SN-GIA-171');
  assert.strictEqual(vals[rowOf('#I|eqid') - 1][2], 'eq-gia-171', 'phiếu mang mã thiết bị để app khớp');
  assert.strictEqual(vals[rowOf('#F|meta.project') - 1][2], 'TBA Giả');
  assert.strictEqual(vals[rowOf('#I|chuky') - 1][2], 'Định kỳ 3 năm');
  assert.strictEqual(vals[rowOf('#F|meta.reason') - 1][2], 'Định kỳ 3 năm');
  assert.strictEqual(vals[rowOf('#F|meta.date') - 1][2], '21/12/2026');
  // tiếp điểm phụ (aux) không thuộc định kỳ 3 năm: bỏ tích, ẩn các hàng của mục
  const aux = rowOf('#S|aux');
  assert.strictEqual(vals[aux - 1][2], false);
  assert.ok(ph._s.hidden.has(aux + 1));
  assert.strictEqual(vals[rowOf('#S|coil') - 1][2], true);

  // HOME: danh sách phiếu có link và tiến độ
  assert.strictEqual(home.getRange(13, 1).getDisplayValues()[0][0], 'TBA Giả_MC 171_2026-12-21');
  assert.ok(!String(home.getRange(13, 1).getValue()).startsWith('='), 'mã phiếu là chữ có link, không phải công thức');
  assert.strictEqual(home._s.links.get('13,1'), '#gid=' + ph.getSheetId());
  const before = String(home.getRange(13, 8).getValue());
  const rCoil = vals.findIndex(v => String(v[0]).startsWith('#R|mc.coil')) + 1;
  ph.getRange(rCoil, 3).setValue('1,23');
  g.onEdit({ range: ph.getRange(rCoil, 3) });
  const after = String(home.getRange(13, 8).getValue());
  assert.notStrictEqual(after, before);
  assert.match(after, /^\d+\/\d+ \(\d+%\)$/);

  // bật lại mục aux: hiện lại hàng
  ph.getRange(aux, 3).setValue(true);
  g.onEdit({ range: ph.getRange(aux, 3) });
  assert.ok(!ph._s.hidden.has(aux + 1));

  // cài đặt lại không đụng tới tab phiếu đã nhập
  g.caiDat();
  assert.strictEqual(f.ss.getSheetByName('TBA Giả_MC 171_2026-12-21').getRange(rCoil, 3).getValue(), '1,23');

  // thiếu thông tin: báo, không tạo
  edit(3, 2, 'TBA Giả');
  edit(9, 2, true);
  assert.match(String(home.getRange(10, 2).getValue()), /Thiếu: Thiết bị/);
});

test('mẫu CSV, DCL sinh từ biểu mẫu app: mục theo BBTN của đơn vị, chu kỳ Bảng 26 / Bảng 22, có quy tắc đánh giá nhanh', () => {
  const g = loadGs();
  const csv = g.templateById('CSV_ZNO'), dcl = g.templateById('DCL');
  assert.ok(!csv.manual && !dcl.manual);
  assert.deepStrictEqual([...csv.sections.map(s => s.id)], ['visual', 'ir', 'leak', 'ref', 'counter', 'loss']);
  assert.deepStrictEqual([...dcl.sections.map(s => s.id)], ['visual', 'op', 'ir', 'rc', 'motor', 'hv', 'aux']);
  const rules = t => t.sections.flatMap(s => s.rows).filter(r => r[0] === 'R' && r[5]).map(r => `${r[1]}|${r[2]}`);
  ['csv.ir|e1', 'csv.ir|base', 'csv.leak|it', 'csv.leak|ir', 'csv.therm|t', 'csv.cntok|cnt'].forEach(k => assert.ok(rules(csv).includes(k), k));
  ['dcl.ir|main', 'dcl.ir|ctrl', 'dcl.rc|main', 'dcl.op|lock', 'dcl.aux|A1'].forEach(k => assert.ok(rules(dcl).includes(k), k));
  assert.strictEqual(g.sectionInCycle(csv, 'leak', 'P1'), true);
  assert.strictEqual(g.sectionInCycle(csv, 'ir', 'P1'), false);
  assert.strictEqual(g.sectionInCycle(dcl, 'hv', 'P3'), false);
  assert.strictEqual(g.sectionInCycle(dcl, 'rc', 'P3'), true);
  ['CSV_ZNO_1', 'CSV_ZNO_4', 'DCL_1'].forEach(id => assert.ok(g.templateById(id), id));
});

test('đánh giá nhanh: ngưỡng IR, dòng rò CSV, lệch R tiếp xúc, nhiệt độ, Đạt/Không đạt, giới hạn NSX', () => {
  const g = loadGs();
  const L = ['Pha A', 'Pha B', 'Pha C'];
  const ev = (rule, vals, ref, fields = {}, fopts = {}) => g.evalRule(rule, vals, L, ref, fields, fopts);
  assert.strictEqual(g.parseNum('1,25'), 1.25);
  assert.strictEqual(g.parseNum('1.500'), 1500);
  assert.strictEqual(g.parseNum('> 10000'), 10000);
  assert.strictEqual(ev({ min: 1000, unit: 'MΩ' }, ['', '', '']), null, 'chưa nhập: để trống');
  assert.strictEqual(ev({ min: 1000, unit: 'MΩ' }, ['5000', '>10000', '2500']).status, 'pass');
  const ir = ev({ min: 1000, unit: 'MΩ' }, ['5000', '800', '2500']);
  assert.strictEqual(ir.status, 'fail'); assert.match(ir.text, /Pha B 800 < 1000 MΩ/);
  // Irò: ≤2 mA bình thường; ≤1,3 × Irò* cũng bình thường; 2–2,8 cảnh báo; >2,8 tách khỏi vận hành
  assert.strictEqual(ev({ leak: [2, 2.8], ref: 'i0' }, ['1,2', '1,5', '1,9'], ['', '', '']).status, 'pass');
  assert.strictEqual(ev({ leak: [2, 2.8], ref: 'i0' }, ['2,4', '1', '1'], ['2', '', '']).status, 'pass');
  assert.strictEqual(ev({ leak: [2, 2.8], ref: 'i0' }, ['2,4', '1', '1'], ['', '', '']).status, 'warn');
  const lk = ev({ leak: [2, 2.8], ref: 'i0' }, ['3,1', '2,4', '1'], ['', '', '']);
  assert.strictEqual(lk.status, 'fail'); assert.match(lk.text, /Pha C|Pha A 3,1 mA > 2,8/);
  // R tiếp xúc: (Rmax − Rmin)/Rmin ≤ 50 %; giới hạn NSX nếu có
  assert.strictEqual(ev({ spreadMin: 50, maxField: 'x' }, ['100', '120', '140']).status, 'pass');
  assert.strictEqual(ev({ spreadMin: 50, maxField: 'x' }, ['100', '120', '160']).status, 'fail');
  assert.strictEqual(ev({ spreadMin: 50, maxField: 'x' }, ['100', '120', '140'], null, { x: '130' }).status, 'fail');
  assert.strictEqual(ev({ maxField: 'x' }, ['100', '', '']).status, 'info', 'không có giới hạn NSX: không kết luận');
  assert.strictEqual(ev({ range: 10, unit: '°C' }, ['30', '31', '42']).status, 'fail');
  assert.strictEqual(ev({ times: 4, ref: 'r0' }, ['500', '90', ''], ['100', '', '']).status, 'fail');
  assert.strictEqual(ev({ ok: 'Đạt' }, ['Đạt', 'Không đạt', 'Đạt']).status, 'fail');
  assert.strictEqual(ev({ ok: 'Đạt' }, ['Đạt', 'Đạt', '']).status, 'pass');
  const opts = { t: ['Dòng định mức 2–10 A', 'Dòng định mức 200 mA'] };
  assert.strictEqual(ev({ maxOpt: 't', limits: [50, 1], unit: 'Ω' }, ['3', '', ''], null, { t: 'Dòng định mức 2–10 A' }, opts).status, 'pass');
  assert.strictEqual(ev({ maxOpt: 't', limits: [50, 1], unit: 'Ω' }, ['3', '', ''], null, { t: 'Dòng định mức 200 mA' }, opts).status, 'fail');
  assert.strictEqual(ev({ maxOpt: 't', limits: [50, 1], unit: 'Ω' }, ['3', '', ''], null, {}, opts).status, 'info');
});

test('luồng CSV trên bảng tính giả: nhập dòng rò → cột Đánh giá nhanh; mục bỏ tích không đánh giá', () => {
  const f = fakeSheets();
  const g = loadGs({ SpreadsheetApp: f.SpreadsheetApp, Utilities: f.Utilities });
  g.caiDat();
  const csv = g.templateById('CSV_ZNO');
  f.ss.getSheetByName('DM_THIETBI').getRange(3, 1, 1, 9).setValues([['TBA Giả', 'CS 171', csv.label, 'Hãng Giả', 'K-1', 'SN-CS-1', '2021', '', 'eq-gia-cs']]);
  const home = f.ss.getSheetByName('HOME');
  const edit = (r, c, v) => { home.getRange(r, c).setValue(v); g.onEdit({ range: home.getRange(r, c) }); };
  edit(3, 2, 'TBA Giả'); edit(4, 2, 'CS 171');
  assert.strictEqual(home.getRange(5, 2).getValue(), csv.label);
  home.getRange(6, 2).setValue('Định kỳ 3 năm'); home.getRange(7, 2).setValue(new Date(2026, 11, 21));
  edit(9, 2, true);
  const ph = f.ss.getSheetByName('TBA Giả_CS 171_2026-12-21');
  const vals = ph.getRange(1, 1, ph.getLastRow(), 10).getValues();
  const rowOf = k => vals.findIndex(v => String(v[0]).startsWith(k)) + 1;
  assert.strictEqual(vals[rowOf('#F|meta.reason') - 1][2], 'Định kỳ 3 năm');
  const ri = rowOf('#R|csv.leak|it|');
  ph.getRange(ri, 3, 1, 3).setValues([['1,1', '2,5', '1,0']]);
  g.onEdit({ range: ph.getRange(ri, 4) });
  assert.match(String(ph.getRange(ri, g.EV).getValue()), /^Cảnh báo: Pha B 2,5 mA/);
  const rm = rowOf('#R|csv.ir|e1|');
  ph.getRange(rm, 3, 1, 3).setValues([['20000', '15000', '900']]);
  g.onEdit({ range: ph.getRange(rm, 5) });
  assert.match(String(ph.getRange(rm, g.EV).getValue()), /^Không đạt: Pha C 900 < 1000 MΩ/);
  // bỏ tích mục dòng rò: xóa đánh giá của mục đó
  const sec = rowOf('#S|leak');
  ph.getRange(sec, 3).setValue(false);
  g.onEdit({ range: ph.getRange(sec, 3) });
  assert.strictEqual(ph.getRange(ri, g.EV).getValue(), '');
  assert.match(String(ph.getRange(rm, g.EV).getValue()), /^Không đạt/);

});



test('phiếu tạo trước bản có Đánh giá nhanh (chỉ đến cột K): sửa số không lỗi, tự thêm cột L', () => {
  const f = fakeSheets();
  const g = loadGs({ SpreadsheetApp: f.SpreadsheetApp, Utilities: f.Utilities });
  g.caiDat();
  const mc = g.templateById('MC_SF6');
  f.ss.getSheetByName('DM_THIETBI').getRange(3, 1, 1, 9).setValues([['TBA Giả', 'MC 172', mc.label, 'Hãng Giả', 'K-1', 'SN-GIA-172', '2020', '', 'eq-gia-172']]);
  const home = f.ss.getSheetByName('HOME');
  const edit = (r, c, v) => { home.getRange(r, c).setValue(v); g.onEdit({ range: home.getRange(r, c) }); };
  edit(3, 2, 'TBA Giả'); edit(4, 2, 'MC 172');
  home.getRange(6, 2).setValue('Định kỳ 6 năm'); home.getRange(7, 2).setValue(new Date(2026, 11, 21));
  edit(9, 2, true);
  const ph = f.ss.getSheetByName('TBA Giả_MC 172_2026-12-21');
  // giả lập phiếu cũ: bỏ cột L
  for (let r = 1; r <= ph.getLastRow(); r++) ph._s.cells.delete(r + ',' + g.EV);
  ph._s.maxCols = g.EV - 1;
  const vals = ph.getRange(1, 1, ph.getLastRow(), 10).getValues();
  const rs = vals.findIndex(v => /^#R\|[^|]*sf6[^|]*\|/i.test(String(v[0])) && /ppm|ẩm/i.test(String(v[1]))) + 1;
  assert.ok(rs > 0, 'có hàng độ ẩm SF6');
  ph.getRange(rs, 3).setValue('250');
  assert.doesNotThrow(() => g.onEdit({ range: ph.getRange(rs, 3) }));
  assert.ok(ph._s.maxCols >= g.EV, 'đã thêm cột L');
  assert.strictEqual(ph.getRange(1, g.EV).getValue(), 'Đánh giá nhanh');
  assert.match(String(ph.getRange(rs, g.EV).getValue()), /^Không đạt/);
  assert.strictEqual(ph.getRange(rs, 3).getValue(), '250', 'không đổi số đã nhập');
});

test('mẫu MC 2 / 4 chỗ cắt: bảng thời gian tách từng chỗ cắt, có cột PIR, mục tụ phân áp, áp lực; hai trụ tách cuộn theo trụ', () => {
  const g = loadGs();
  const rowsOf = (id, grid) => g.templateById(id).sections.flatMap(s => s.rows).filter(r => r[0] === 'R' && r[1] === grid).map(r => r[2]);
  assert.deepStrictEqual([...rowsOf('MC_SF6_2', 'mc.t')], ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
  assert.strictEqual(rowsOf('MC_SF6_4', 'mc.t').length, 12);
  ['cap', 'hyd'].forEach(id => assert.ok(g.templateById('MC_SF6_4').sections.some(s => s.id === id), id));
  const tcols = g.templateById('MC_SF6_2').sections.flatMap(s => s.rows).find(r => r[0] === 'G' && r[1] === 'mc.t')[3];
  assert.ok(tcols.includes('pir') && tcols.includes('o2'), 'cột PIR và cắt cuộn 2');
  assert.ok(rowsOf('MC_SF6_4H', 'mc.coil').includes('trip2_p2'));
  assert.strictEqual(g.sectionInCycle(g.templateById('MC_SF6_4'), 'cap', 'P3'), true);
  assert.strictEqual(g.sectionInCycle(g.templateById('MC_SF6_4'), 'hyd', 'P6'), false);
});
