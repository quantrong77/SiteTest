// Cột "Đánh giá nhanh" của phiếu hiện trường cho MBA, KH, MC, TU, TI, KK (tools/gsheet/rules.cjs → Spec.gs, Code.gs).
// Ngưỡng QĐ 1901 như app; số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const h = require('./harness.js');

const DIR = path.join(h.ROOT, 'tools', 'gsheet', 'apps-script');
const read = f => fs.readFileSync(path.join(DIR, f), 'utf8');
function loadGs() {
  const ctx = { console, Date };
  vm.createContext(ctx);
  vm.runInContext(read('Spec.gs') + '\n' + read('Code.gs').replace(/if \(typeof module[\s\S]*$/, ''), ctx);
  return ctx;
}
const g = loadGs();
const L = ['Pha A', 'Pha B', 'Pha C'];
const ev = (rule, vals, o = {}) => g.evalRule(rule, vals, o.labels || L, o.ref || null, o.fields || {}, {}, o.keys || []);
const NEW = { 'meta.reason': 'Sau lắp đặt' }, OPER = { 'meta.reason': 'Định kỳ 3 năm' };

// Một hàng của mẫu → quy tắc trong Spec.gs
const ruleOf = (id, grid, row) => {
  const r = g.templateById(id).sections.flatMap(s => s.rows).find(x => x[0] === 'R' && x[1] === grid && x[2] === row);
  return r ? r[5] || null : undefined;
};

test('mọi mẫu MBA, KH, MC, TU, TI, KK có cột Đánh giá nhanh; hàng chỉ có ở mẫu tương ứng', () => {
  ['MBA_1P', 'MBA_3P', 'MBA_110', 'KH_3P', 'MC_SF6', 'MC_SF6_2', 'MC_SF6_4', 'MC_SF6_4H', 'TU_CVT', 'TU_IND', 'TI_OIL', 'KK_KI', 'KK_KT']
    .forEach(id => assert.ok(g.templateHasRules(g.templateById(id)), id));
  assert.ok(ruleOf('MBA_110', 'ir.meas', 'r0').ratio, 'Kht');
  assert.strictEqual(JSON.stringify(ruleOf('MBA_110', 'ir.meas', 'r6').min), '[500,100]');
  assert.ok(ruleOf('MBA_3P', 'ir.B.meas', 'r1').ratio, 'tổ 3 máy: từng máy');
  assert.strictEqual(ruleOf('MBA_110', 'dcr.hv', 't1').spreadAvg, 2);
  assert.strictEqual(ruleOf('MBA_110', 'ratio.hl', 't1').spreadAvg, 0.5);
  assert.strictEqual(ruleOf('MBA_110', 'b.hv.meas', 'tgd1').maxByField.field, 'b.hv.btype');
  assert.strictEqual(ruleOf('KH_3P', 'kh.b', 'tgd1').ref, 'tgd1n');
  assert.strictEqual(ruleOf('MC_SF6', 'mc.ir', 'main').min, 1000);
  assert.strictEqual(ruleOf('MC_SF6', 'mc.ir', 'ctrl').min, 2);
  assert.strictEqual(ruleOf('MC_SF6', 'mc.ir', 'open1'), null, 'giữa các tiếp điểm: chỉ ghi nhận');
  assert.ok(ruleOf('MC_SF6_4', 'mc.t', 'C4').across, 'so giữa các hàng đặt ở hàng cuối');
  assert.strictEqual(ruleOf('MC_SF6_4', 'mc.t', 'A1'), null);
  assert.strictEqual(ruleOf('TU_CVT', 'tu.ir', 'p').min, 50);
  assert.strictEqual(ruleOf('TU_IND', 'tu.ir', 'p'), null, 'TU cuộn dây sơ cấp theo Bảng 15: không đưa lên phiếu');
  assert.strictEqual(ruleOf('TI_OIL', 'ti.ir', 'p'), null, 'TI sơ cấp theo Bảng 10: không đưa lên phiếu');
  assert.strictEqual(JSON.stringify(ruleOf('TI_OIL', 'tgd.s1', 'A').max), '[0.5,1]');
  assert.strictEqual(ruleOf('KK_KI', 'kk.imp', 'z').ref, 'zn');
});

test('tgδ cuộn dây vượt 1 %, Kht < 1,3: Cần xem xét (không báo Không đạt)', () => {
  const w = ev({ cols: ['tgd'], max: 1, soft: true, unit: '%' }, ['1,2'], { labels: ['tgδ (%)'] });
  assert.strictEqual(w.status, 'warn'); assert.match(w.text, /^Cần xem xét: tgδ \(%\) 1,2 > 1 %/);
  assert.strictEqual(ev({ cols: ['tgd'], max: 1, soft: true }, ['0,4']).status, 'pass');
  const kht = { ratio: { num: 'r60', den: 'r15', min: 1.3, label: 'Kht = R60/R15' } };
  const k = ev(kht, ['5000', '5500'], { labels: ['R15', 'R60'], keys: ['r15', 'r60'] });
  assert.strictEqual(k.status, 'warn'); assert.match(k.text, /^Cần xem xét: Kht = R60\/R15 = 1,1 < 1,3/);
  assert.strictEqual(ev(kht, ['5000', '8000'], { labels: ['R15', 'R60'], keys: ['r15', 'r60'] }).status, 'pass');
});

test('ngưỡng theo Lý do thí nghiệm (mới / vận hành), so hẳn, cảnh báo 0,7 %', () => {
  const core = { min: [500, 100], strict: true, unit: 'MΩ' };
  assert.strictEqual(ev(core, ['300'], { fields: NEW }).status, 'fail');
  assert.strictEqual(ev(core, ['300'], { fields: OPER }).status, 'pass');
  assert.strictEqual(ev(core, ['100'], { fields: OPER }).status, 'fail', 'phải lớn hơn hẳn');
  const nr = ev(core, ['300']);
  assert.strictEqual(nr.status, 'pass'); assert.match(nr.text, /chưa chọn Lý do thí nghiệm/);
  const ti = { cols: ['tgd'], max: [0.5, 1], warnAt: 0.7, unit: '%' };
  assert.strictEqual(ev(ti, ['0,6', '0,4', '0,3'], { fields: NEW }).status, 'fail');
  const tw = ev(ti, ['0,8', '0,4', '0,3'], { fields: OPER });
  assert.strictEqual(tw.status, 'warn'); assert.match(tw.text, /Pha A 0,8 ≥ 0,7 %: đo 1 năm\/lần/);
  assert.strictEqual(ev(ti, ['1,1', '0,4', '0,3'], { fields: OPER }).status, 'fail');
  const so2 = { max: [2, 12], strict: true, unit: 'ppmv' };
  assert.strictEqual(ev(so2, ['2', '1', '1'], { fields: NEW }).status, 'fail');
  assert.strictEqual(ev(so2, ['2', '1', '1'], { fields: OPER }).status, 'pass');
});

test('R một chiều / tỷ số biến: lệch giữa các pha theo trung bình', () => {
  assert.strictEqual(ev({ spreadAvg: 2 }, ['100', '101', '102']).status, 'pass');
  const d = ev({ spreadAvg: 2 }, ['100', '101', '103']);
  assert.strictEqual(d.status, 'fail'); assert.match(d.text, /lệch giữa các pha 2,96 % > 2 %/);
  assert.strictEqual(ev({ spreadAvg: 0.5 }, ['10,01', '10,02', '']).status, 'pass', 'đủ 2 pha là so');
  assert.strictEqual(ev({ spreadAvg: 2 }, ['100', '', '']), null, 'một pha: không kết luận');
});

test('sứ: tgδ C1 theo Bảng 52 (loại cách điện), tăng so với nhãn; C1 ±5 %', () => {
  const tg = { maxByField: { field: 'bt', map: { OIP: 0.7, RBP: 1.5 }, label: 'Bảng 52, ' }, unit: '%' };
  assert.strictEqual(ev(tg, ['0,4', '0,5', '0,69'], { fields: { bt: 'OIP' } }).status, 'pass');
  assert.strictEqual(ev(tg, ['0,4', '0,5', '0,7'], { fields: { bt: 'OIP' } }).status, 'fail', 'đạt khi nhỏ hơn hẳn');
  assert.strictEqual(ev(tg, ['0,4', '0,5', '0,7'], { fields: { bt: 'RBP' } }).status, 'pass');
  assert.strictEqual(ev(tg, ['0,4', '', '']).status, 'info', 'chưa chọn loại sứ');
  const rise = Object.assign({ rise: { warn: 70, fail: 100 } }, tg);
  const ref = ['0,3', '0,3', '0,3'];
  assert.strictEqual(ev(rise, ['0,4', '0,3', '0,3'], { ref, fields: Object.assign({ bt: 'OIP' }, OPER) }).status, 'pass');
  const rw = ev(rise, ['0,55', '0,3', '0,3'], { ref, fields: Object.assign({ bt: 'OIP' }, OPER) });
  assert.strictEqual(rw.status, 'warn'); assert.match(rw.text, /^Cần xem xét: Pha A \+83,33 %/);
  assert.strictEqual(ev(rise, ['0,65', '0,3', '0,3'], { ref, fields: Object.assign({ bt: 'OIP' }, OPER) }).status, 'fail');
  assert.strictEqual(ev(rise, ['0,65', '0,3', '0,3'], { ref, fields: Object.assign({ bt: 'OIP' }, NEW) }).status, 'pass', 'mới: không xét tăng');
  const c1 = { devRef: { tol: 5, name: 'nhãn / xuất xưởng' } };
  assert.strictEqual(ev(c1, ['420', '440', ''], { ref: ['400', '430', ''] }).status, 'pass');
  assert.strictEqual(ev(c1, ['421', '440', ''], { ref: ['400', '430', ''] }).status, 'fail');
  assert.strictEqual(ev(c1, ['421', '', '']).status, 'info');
});

test('kháng khô: trở kháng −0/+10 % hoặc ±5 % theo ô dung sai; định mức chung; cách điện theo NSX', () => {
  const z = { devRef: { symField: 'tol', sym: 5, lo: 0, up: 10, refField: 'zr', refFieldAll: true } };
  assert.strictEqual(ev(z, ['10,8', '10,2', '10'], { ref: ['10', '10', '10'], fields: { tol: '−0/+10 %' } }).status, 'pass');
  assert.strictEqual(ev(z, ['9,9', '10,2', '10'], { ref: ['10', '10', '10'], fields: { tol: '−0/+10 %' } }).status, 'fail');
  assert.strictEqual(ev(z, ['9,6', '10,4', '10'], { ref: ['10', '10', '10'], fields: { tol: '±5 %' } }).status, 'pass');
  assert.strictEqual(ev(z, ['10,8', '', ''], { fields: { tol: '±5 %', zr: '10' } }).status, 'fail', 'không có hàng định mức: lấy ô định mức chung');
  const kt = { devRef: { symField: 'tol', sym: 5, lo: 0, up: 10, refField: 'zr', refFieldAll: false } };
  assert.strictEqual(ev(kt, ['30', '20', '10,5'], { labels: ['T1', 'T2', 'T3'], fields: { zr: '10' } }).status, 'pass', 'KT: định mức chung chỉ cho tầng cuối');
  assert.strictEqual(ev({ minField: 'm', unit: 'MΩ' }, ['800'], { fields: { m: '1000' } }).status, 'fail');
  assert.strictEqual(ev({ minField: 'm', unit: 'MΩ' }, ['800']).status, 'info');
});

test('máy cắt: tiếp điểm phụ nhiều số trong ô; R tiếp xúc, độ không đồng thời trong pha / giữa các pha (Bảng 20)', () => {
  const aux = { auxR: [1, 50] };
  assert.strictEqual(ev(aux, ['0,5 / 0,62'], { labels: ['R'] }).status, 'pass');
  assert.match(ev(aux, ['12'], { labels: ['R'] }).text, /loại 200 mA phải ≤ 1 Ω/);
  assert.strictEqual(ev(aux, ['0,5 / 60'], { labels: ['R'] }).status, 'fail');
  const rows = [['A1', 'A', 1], ['A2', 'A', 2], ['B1', 'B', 1], ['B2', 'B', 2], ['C1', 'C', 1], ['C2', 'C', 2]];
  const A = { rows, breaks: 2, rc: 50, sync: [['o1', 'cắt', 2.5, 3.3], ['c', 'đóng', 3.3, 5]] };
  const T = {
    A1: { rc: '40', o1: '20,0', c: '50' }, A2: { rc: '42', o1: '21,0', c: '51' }, B1: { rc: '45', o1: '20,5', c: '52' },
    B2: { rc: '44', o1: '21,5', c: '50' }, C1: { rc: '50', o1: '22,0', c: '53' }, C2: { rc: '48', o1: '21,0', c: '52' },
  };
  const cell = t => (rk, ck) => (t[rk] || {})[ck] || '';
  assert.strictEqual(g.evalAcross(A, cell(T)).status, 'pass');
  const T2 = JSON.parse(JSON.stringify(T)); T2.C1.o1 = '24,0'; T2.B1.rc = '70';
  const r2 = g.evalAcross(A, cell(T2));
  assert.strictEqual(r2.status, 'fail');
  assert.match(r2.text, /R tiếp xúc lệch giữa các pha \(chỗ cắt 1\) 75 % > 50 %/);
  assert.match(r2.text, /không đồng thời cắt trong pha C 3 ms > 2,5 ms/);
  assert.match(r2.text, /không đồng thời cắt giữa các pha 4 ms > 3,3 ms/);
  assert.strictEqual(g.evalAcross(A, cell({})), null, 'chưa nhập: để trống');
  const one = { A1: { rc: '40' }, B1: { rc: '41' } };
  assert.strictEqual(g.evalAcross(A, cell(one)).status, 'pass', 'thiếu chỗ cắt: chỉ so phần đã nhập');
});

test('sheetEval trên phiếu MC: hàng cuối bảng thời gian đánh giá cả bảng; mục SF6 theo lý do thí nghiệm', () => {
  const t = g.templateById('MC_SF6');
  const vals = [['#F|meta.reason', '', 'Định kỳ 3 năm'], ['#S|timing', '', true],
    ['#R|mc.t|A1|' + '1'.repeat(6), '', '40', '20', '', '50'], ['#R|mc.t|B1|' + '1'.repeat(6), '', '41', '21', '', '51'],
    ['#R|mc.t|C1|' + '1'.repeat(6), '', '90', '25', '', '52'], ['#S|sf6', '', true], ['#R|mc.sf6|pur|111', '', '97,5', '98', '99']];
  const gk = t.sections.flatMap(s => s.rows).find(r => r[0] === 'G' && r[1] === 'mc.t')[3];
  // đặt số theo đúng thứ tự cột của mẫu
  const at = (rc, o1, c) => gk.map(k => ({ rc, o1, c })[k] || '');
  vals[2] = ['#R|mc.t|A1|' + '1'.repeat(gk.length), ''].concat(at('40', '20', '50'));
  vals[3] = ['#R|mc.t|B1|' + '1'.repeat(gk.length), ''].concat(at('41', '21', '51'));
  vals[4] = ['#R|mc.t|C1|' + '1'.repeat(gk.length), ''].concat(at('90', '25', '52'));
  const res = g.sheetEval(t, vals);
  assert.strictEqual(res[2], null); assert.strictEqual(res[3], null);
  assert.strictEqual(res[4].status, 'fail');
  assert.match(res[4].text, /R tiếp xúc lệch giữa các pha 125 % > 50 %/);
  assert.match(res[4].text, /cắt \(cuộn 1\) giữa các pha 5 ms > 3,3 ms/);
  assert.strictEqual(res[6].status, 'pass', 'vận hành: tinh khiết > 97 %');
  vals[0][2] = 'Sau lắp đặt';
  assert.strictEqual(g.sheetEval(t, vals)[6].status, 'fail', 'mới: tinh khiết > 98,5 %');
});
