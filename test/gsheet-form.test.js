// Form nhập phiếu hiện trường trên điện thoại (tools/gsheet/apps-script/NhapLieu.gs): mô hình form đọc từ tab phiếu,
// ghi theo khóa ô, chặn ghi đè khi ô đã bị người khác sửa, chuẩn hóa số thập phân. Tên trạm / thiết bị giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const h = require('./harness.js');

const DIR = path.join(h.ROOT, 'tools', 'gsheet', 'apps-script');
const read = f => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/if \(typeof module[\s\S]*$/, '');
function loadGs(globals = {}) {
  const ctx = Object.assign({ console, Date }, globals);
  vm.createContext(ctx);
  vm.runInContext(read('Spec.gs') + '\n' + read('Code.gs') + '\n' + read('NhapLieu.gs'), ctx);
  return ctx;
}
// Bảng giá trị A..J của một phiếu mới tạo từ mẫu (mục đều đang tích "Thực hiện")
const valuesOf = (g, t) => g.layoutRows(t).map(r => (r.check ? r.v.map((x, i) => (i === g.C0 - 1 ? true : x)) : r.v.slice()).slice(0, g.C0 - 1 + g.NV));
const J = x => JSON.parse(JSON.stringify(x));

test('mô hình form: đủ ô nhập như tiến độ phiếu, kiểu ô theo biểu mẫu app, lựa chọn, nhãn cột', () => {
  const g = loadGs();
  g.SPEC.templates.forEach(t => {
    const vals = valuesOf(g, t);
    const m = g.formModel(t, vals);
    assert.strictEqual(m.cells.length, g.progressOf(vals).n, `${t.id}: số ô form = số ô tính tiến độ`);
    assert.strictEqual(new Set(m.cells.map(c => c.id)).size, m.cells.length, `${t.id}: mã ô không trùng`);
    m.cells.forEach(c => assert.ok(c.sec >= 0 && m.sections[c.sec].cells.includes(m.cells.indexOf(c))));
  });
  const csv = g.templateById('CSV_ZNO');
  const m = J(g.formModel(csv, valuesOf(g, csv)));
  const cell = k => m.cells.find(c => c.k === k);
  assert.strictEqual(cell('csv.ir.e1.A').kind, 'num');
  assert.strictEqual(cell('csv.ir.e1.A').col, 'Pha A');
  assert.strictEqual(cell('csv.ir.e1.A').row, 'Tầng dưới (phần tử 1)');
  assert.strictEqual(cell('visual.eval').kind, 'opt');
  assert.ok(cell('visual.eval').opts.includes('Đạt'));
  assert.strictEqual(cell('meta.remark').kind, 'long');
  assert.strictEqual(cell('ir.t').kind, 'num');
  assert.strictEqual(cell('meta.manuf').kind, 'text');
  // hàng chữ trong bảng (kiểu loại sứ của kháng dầu) → bàn phím chữ
  const kh = g.templateById('KH_3P');
  const mk = J(g.formModel(kh, valuesOf(g, kh)));
  const sType = mk.cells.find(c => /^kh\.b\.type\./.test(c.k));
  assert.ok(sType && sType.kind === 'text', 'kiểu loại sứ là ô chữ');
  assert.strictEqual(mk.cells.find(c => /^kh\.b\.tgd1\./.test(c.k)).kind, 'num');
});

test('ghi theo khóa ô: chuẩn hóa dấu thập phân, chặn ghi đè ô người khác đã sửa, chặn ô không nhập được', () => {
  const g = loadGs();
  const t = g.templateById('CSV_ZNO');
  const vals = valuesOf(g, t);
  const m = g.formModel(t, vals);
  const c = m.cells.find(x => x.k === 'csv.ir.e1.A');
  const r = J(g.formApply(vals, [{ key: c.key, i: c.i, old: '', val: ' 25000.5 ', kind: 'num' }]));
  assert.strictEqual(r.writes.length, 1);
  assert.strictEqual(r.writes[0].val, '25000,5');
  const row = vals.findIndex(v => v[0] === c.key);
  assert.strictEqual(r.writes[0].row, row + 1);
  assert.strictEqual(r.writes[0].col, g.C0 + c.i);
  assert.strictEqual(vals[row][g.C0 - 1 + c.i], '25000,5');
  // người khác đã ghi 25000,5; máy này vẫn thấy ô trống → không ghi đè, báo xung đột
  const r2 = J(g.formApply(vals, [{ key: c.key, i: c.i, old: '', val: '26000', kind: 'num' }]));
  assert.deepStrictEqual([r2.writes.length, r2.conflicts.length, r2.conflicts[0].cur], [0, 1, '25000,5']);
  // chọn "Ghi số của tôi" (force) → ghi
  assert.strictEqual(g.formApply(vals, [{ key: c.key, i: c.i, old: '', val: '26000', force: true }]).writes.length, 1);
  // không đổi → không ghi
  assert.strictEqual(g.formApply(vals, [{ key: c.key, i: c.i, old: '26000', val: '26000' }]).writes.length, 0);
  // ô không áp dụng / thông tin phiếu / khóa lạ → lỗi, không ghi
  const bad = J(g.formApply(vals, [
    { key: '#I|tram', i: 0, old: '', val: 'Trạm khác' },
    { key: '#I|trangthai', i: 0, old: 'Đang nhập', val: 'Gì đó' },
    { key: c.key, i: 7, old: '', val: '1' },
    { key: '#R|khong|co|1', i: 0, old: '', val: '1' },
    { key: '#S|head', i: 0, old: true, val: false },
  ]));
  assert.deepStrictEqual([bad.writes.length, bad.errors.length], [0, 5]);
  // trạng thái hợp lệ
  const st = J(g.formApply(vals, [{ key: '#I|trangthai', i: 0, old: 'Đang nhập', val: 'Xong hiện trường' }]));
  assert.strictEqual(st.writes.length, 1);
  // bỏ tích một mục → ghi ô tích + ẩn mục
  const sec = J(g.formApply(vals, [{ key: '#S|leak', i: 0, old: true, val: false }]));
  assert.deepStrictEqual([sec.writes.length, sec.toggles.length, sec.toggles[0].on], [1, 1, false]);
  assert.strictEqual(g.progressOf(vals).n < m.cells.length, true, 'mục bỏ tích không tính vào tiến độ');
});

test('apiOpen / apiSave trên bảng tính giả: ghi đúng tab phiếu, tiến độ, đánh giá nhanh; không nhầm phiếu cùng mẫu', () => {
  const chain = o => new Proxy(o, { get: (x, k) => (k in x ? x[k] : () => chain(x)) });
  const sheets = [];
  function makeSheet(name, values) {
    const cells = values.map(r => r.slice());
    const sh = chain({
      getName: () => name, getLastRow: () => cells.length, getParent: () => ss,
      getRange: (r, c, nr = 1, nc = 1) => { const rg = chain({
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => ((cells[r - 1 + i] || [])[c - 1 + j] ?? ''))),
        getValue: () => ((cells[r - 1] || [])[c - 1] ?? ''),
        setValue: v => { (cells[r - 1] = cells[r - 1] || [])[c - 1] = v; },
        setValues: v => { v.forEach((row, i) => row.forEach((x, j) => { (cells[r - 1 + i] = cells[r - 1 + i] || [])[c - 1 + j] = x; })); return rg; },
      }); return rg; },
      _cells: cells,
    });
    sheets.push(sh);
    return sh;
  }
  const ss = chain({ getSheetByName: n => sheets.find(s => s.getName() === n) || null, getSheets: () => sheets.slice(), getName: () => 'Phiếu giả' });
  const g = loadGs({
    SpreadsheetApp: { getActive: () => ss, flush: () => {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  });
  const t = g.templateById('DCL');
  const info = (vals, k, x) => { vals.find(v => v[0] === '#I|' + k)[g.C0 - 1] = x; return vals; };
  const v1 = info(info(info(valuesOf(g, t), 'tram', 'TBA Giả'), 'thietbi', 'DCL 171-1'), 'trangthai', 'Đang nhập');
  const v2 = info(info(valuesOf(g, t), 'tram', 'TBA Giả'), 'thietbi', 'DCL 172-1');
  const s1 = makeSheet('TBA Giả_DCL 171-1_2026-12-21', v1);
  const s2 = makeSheet('TBA Giả_DCL 172-1_2026-12-21', v2);
  makeSheet('MAU_DCL', valuesOf(g, t));

  const list = J(g.apiList()).list;
  assert.deepStrictEqual(list.map(x => x.thietbi), ['DCL 171-1', 'DCL 172-1'], 'không liệt kê tab mẫu');
  const m = J(g.apiOpen(s1.getName()));
  assert.strictEqual(m.info.thietbi, 'DCL 171-1');
  const c = m.cells.find(x => /^dcl\.ir\.main\.A$/.test(x.k)) || m.cells.find(x => x.kind === 'num');
  const r = J(g.apiSave(s1.getName(), [{ key: c.key, i: c.i, old: '', val: '5000', kind: 'num' }]));
  assert.deepStrictEqual([r.saved, r.conflicts.length, r.errors.length], [1, 0, 0]);
  const row = s1._cells.findIndex(v => v[0] === c.key);
  assert.strictEqual(s1._cells[row][g.C0 - 1 + c.i], '5000');
  assert.strictEqual(s2._cells[row][g.C0 - 1 + c.i], '', 'phiếu cùng mẫu của thiết bị khác không bị ghi');
  assert.match(r.progress, /^1\//);
  assert.throws(() => g.apiOpen('MAU_DCL'), /Không thấy phiếu/);
  assert.throws(() => g.apiSave('Không có', []), /Không thấy phiếu/);
});
