// Tải BBTN từ QLTN (X45): nhận trạm từ cột thiết bị của lưới QLTN (NFC / NFD, hai trạm cùng tên khác cấp điện áp, phần trạm trước
// phần ngăn lộ), loại biên bản, cấu hình; mã dấu trang chỉ gọi nút Xem; bbtn.py nhận trạm giống hệt (chạy Python nếu máy có).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { load, ROOT } = require('./harness');

const J = x => JSON.parse(JSON.stringify(x));
const FILES = ['js/domain/qltn-bbtn.js', 'js/ui/qltn-bbtn-page.js'];
const Q = () => load(FILES).QltnBbtn;
const PG = () => load(FILES).QltnBbtnPage;
// Tên trạm giả
const SUBS = [
  { name: 'Trạm 220kV Gia Lâm', voltage_kv: 220, owner_unit: 'TTĐ Thử Một' },
  { name: 'Trạm 500kV Gia Lâm', voltage_kv: 500, owner_unit: 'TTĐ Thử Một' },
  { name: 'Trạm 220kV Hòa Bình', voltage_kv: 220, owner_unit: 'TTĐ Thử Hai' },
  { name: 'Trạm 220kV Hòa Bình Mới', voltage_kv: 220, owner_unit: 'TTĐ Thử Hai' },
  { name: 'TBA 110kV Đồng Xoài', voltage_kv: 110, owner_unit: '' },
  { name: 'Trạm Bến Lức', voltage_kv: 220 },
  { name: 'NMTĐ Suối Gia 4' },
];
const CASES = [
  ['MBA AT1#Trạm 220kV Gia Lâm#AT1', 'Trạm 220kV Gia Lâm'],
  ['MC 571#Trạm 500kV Gia Lâm#571', 'Trạm 500kV Gia Lâm'],
  ['MC 171#TBA Gia Lâm#171', null], // trùng tên, không có cấp điện áp → không đoán
  ['TU C21#Trạm 220kV Hòa Bình Mới#C21', 'Trạm 220kV Hòa Bình Mới'],
  ['TI 271#Trạm 220kV Hòa Bình#271 (Hòa Bình - Gia Lâm)', 'Trạm 220kV Hòa Bình'],
  ['DCL 272-1#Trạm 220kV Hòa Bình#272 (Hòa Bình Mới 2 - X)', 'Trạm 220kV Hòa Bình'], // phần trạm trước phần ngăn lộ
  ['CSV 131#TBA 110kV Đ\u0302ồng Xoài#131'.normalize('NFD'), 'TBA 110kV Đồng Xoài'], // gõ tổ hợp (NFD)
  ['KH 501#Trạm 220kV ĐỒNG XOÀI#501', 'TBA 110kV Đồng Xoài'],
  ['MC 132#Ben Luc#132', 'Trạm Bến Lức'],
  ['MBA T1#Không tìm thấy', null],
  ['MBA T1', null],
  ['MC 173#Trạm 220kV Gia#173', null],
  ['MBA T1#Suối Gia 4#T1', 'NMTĐ Suối Gia 4'],
];

test('stationKeys: tên ngắn, từ khóa không dấu, cấp điện áp; trùng từ khóa → cần cấp điện áp', () => {
  const k = J(Q().stationKeys(SUBS));
  assert.deepStrictEqual(k.map(x => [x.short, x.kw, x.kv, x.needKv]), [
    ['Gia Lâm', 'gia lam', '220', true], ['Gia Lâm', 'gia lam', '500', true], ['Hòa Bình', 'hoa binh', '220', false],
    ['Hòa Bình Mới', 'hoa binh moi', '220', false], ['Đồng Xoài', 'dong xoai', '110', false], ['Bến Lức', 'ben luc', '220', false], ['Suối Gia 4', 'suoi gia 4', '', false]]);
  assert.strictEqual(k[0].org, 'TTĐ Thử Một');
});

test('stationOf: phần trạm trước, NFC / NFD, hai trạm cùng tên phân biệt bằng cấp điện áp', () => {
  const q = Q(), keys = q.stationKeys(SUBS);
  CASES.forEach(([tb, want]) => { const k = q.stationOf(tb, keys); assert.strictEqual(k ? k.name : null, want, tb); });
});

test('catOf: loại biên bản theo cột Danh mục; rơ le, mạch so lệch ngoài phạm vi', () => {
  const q = Q();
  assert.strictEqual(q.catOf('Thí nghiệm máy biến áp lực'), 'MBA');
  assert.strictEqual(q.catOf('Thí nghiệm máy biến áp tự dùng'), 'MBA tự dùng');
  assert.strictEqual(q.catOf('Thí nghiệm máy cắt SF6'), 'MC');
  assert.strictEqual(q.catOf('Thí nghiệm kháng dầu'), 'KH');
  assert.strictEqual(q.catOf('Thí nghiệm kháng dầu / khác'), null);
  assert.strictEqual(q.catOf('Thí nghiệm mạch so lệch'), null);
  assert.strictEqual(q.catOf('Thí nghiệm rơ le'), null);
  assert.strictEqual(q.catOf('Phân tích dầu cách điện'), 'DAU');
});

test('config: trạm chọn, trạm còn lại (để nhận "ngoài danh sách"), loại biên bản theo thứ tự chuẩn', () => {
  const c = J(Q().config({ subs: SUBS, picked: ['Trạm 220kV Hòa Bình', 'Trạm 500kV Gia Lâm'], cats: ['TI', 'MBA'], out: 'D:\\BB' }));
  assert.strictEqual(c.mark, 'SITETEST-BBTN');
  assert.deepStrictEqual(c.stations.map(s => s.name), ['Trạm 500kV Gia Lâm', 'Trạm 220kV Hòa Bình']);
  assert.strictEqual(c.stations[0].needKv, true); // vẫn cần cấp điện áp dù trạm 220kV Gia Lâm không được chọn
  assert.deepStrictEqual(c.others, ['Gia Lâm', 'Hòa Bình Mới', 'Đồng Xoài', 'Bến Lức', 'Suối Gia 4']);
  assert.deepStrictEqual(c.cats, ['MBA', 'TI']);
  assert.strictEqual(c.deleted, true);
  assert.strictEqual(c.out, 'D:\\BB');
});

test('dấu trang: mã chạy được, tự chứa; chỉ gọi nút "Xem biên bản thí nghiệm", không có nút / hành động ghi nào', () => {
  const href = PG().bookmarklet();
  assert.match(href, /^javascript:/);
  const src = decodeURIComponent(href.slice('javascript:'.length));
  assert.doesNotThrow(() => new Function(src));
  // Tên nút ghi / xóa của QLTN không xuất hiện; không click phần tử nào của trang ngoài liên kết tải tệp tự tạo
  ['Sửa', 'Xóa', 'Xoá', 'Ghi phiếu', 'Ký', 'Chuyển hoàn thành', 'localStorage', 'sessionStorage', 'document.cookie'].forEach(w => assert.ok(!src.includes(w), w));
  assert.strictEqual((src.match(/\.click\(\)/g) || []).length, 1); // chỉ a.click() của liên kết tải về
  // Mã gốc: '… button[title="' + VIEWT + '"]'; mã nén (npm run test:min) đổi kiểu nháy và tên biến — nhận cả hai
  const sel = src.match(/button\[title="['"`]\s*\+\s*([\w$]+)\s*\+\s*['"`]"\]/g) || [];
  assert.strictEqual(sel.length, 1);
  const ten = sel[0].match(/\+\s*([\w$]+)/)[1].replace(/\$/g, '\\$&');
  assert.match(src, new RegExp(`(?<![\\w$])${ten}\\s*=\\s*(['"\`])Xem biên bản thí nghiệm\\1`)); // biến đó đúng là nút Xem
  assert.strictEqual((src.match(/method:\s*(['"`])POST\1/g) || []).length, 1);
});

test('dấu trang: đọc lưới giả, phạm vi theo cấu hình, khóa lấy từ nút Xem; nút khác không bao giờ được gọi', async () => {
  const q = Q();
  const cfg = q.config({ subs: SUBS, picked: ['Trạm 220kV Gia Lâm'], cats: ['MBA', 'MC'] });
  const btn = (title, w, t, id) => ({ title, id, getAttribute: () => `PrimeFaces.ab({s:'x',p:[{name:'WorderID',value:'${w}'},{name:'TYPE',value:'${t}'}]})` });
  const cell = s => ({ innerText: s, innerHTML: s });
  const row = (so, tb, dm, view, w) => ({ cells: [cell(''), cell(view ? 'green' : ''), cell(so), cell(tb), cell(dm), cell('Định kỳ'), cell('01/02/2025'), cell(''), cell(''), cell('')],
    querySelectorAll: () => [btn('Sửa biên bản thí nghiệm', 'SUA' + w, 'X', 's1'), btn('Xóa biên bản thí nghiệm', 'XOA' + w, 'X', 's2')].concat(view ? [btn('Xem biên bản thí nghiệm', w, 'T1', 'v1')] : []) });
  const rows = [row('BB-1', 'MBA AT1#Trạm 220kV Gia Lâm#AT1', 'Thí nghiệm máy biến áp lực', true, 'W1'),
    row('BB-2', 'MC 571#Trạm 500kV Gia Lâm#571', 'Thí nghiệm máy cắt SF6', true, 'W2'),
    row('BB-3', 'TI 271#Trạm 220kV Gia Lâm#271', 'Thí nghiệm biến dòng điện', true, 'W3'),
    row('BB-4', 'MC 271#Trạm 220kV Gia Lâm#271', 'Thí nghiệm máy cắt SF6', false, 'W4'),
    row('BB-5', 'MBA T9#Không tìm thấy', 'Thí nghiệm máy biến áp lực', true, 'W5')];
  const pag = { cfg: { rows: 500, page: 0, pageCount: 1, rowCount: rows.length }, setRowsPerPage() {}, setPage() {} };
  const ctx = load(FILES);
  ctx.document = { querySelectorAll: s => (/grdEX_data/.test(s) ? rows : []), querySelector: () => null };
  ctx.PF = () => ({ paginator: pag });
  ctx.PrimeFaces = { ajax: { Queue: { isEmpty: () => true } } };
  ctx.setTimeout = (f) => { f(); return 0; };
  const B = ctx.QltnBbtnPage.engine(cfg, { catOf: ctx.QltnBbtn.catOf, stationOf: ctx.QltnBbtn.stationOf });
  assert.match(await B.collect(), /Đã đọc Đơn vị 1: 5\/5 dòng/);
  assert.deepStrictEqual(J(B.rows.map(r => [r.so, r.w || null, r.cat, r.sk, r.inn])), [
    ['BB-1', 'W1', 'MBA', 'Trạm 220kV Gia Lâm', true], ['BB-2', 'W2', 'MC', '', false], ['BB-3', 'W3', 'TI', 'Trạm 220kV Gia Lâm', false],
    ['BB-4', null, 'MC', 'Trạm 220kV Gia Lâm', true], ['BB-5', 'W5', 'MBA', '', true]]);
  assert.deepStrictEqual(J(B.counts()), { 'Trạm 220kV Gia Lâm': { file: 1, nofile: 1 }, '(chưa rõ trạm)': { file: 1, nofile: 0 } });
  assert.deepStrictEqual(J(B.todo('').map(r => r.so)), ['BB-1', 'BB-5']);
  assert.deepStrictEqual(J(B.todo('W3_T1 W2_T1 W4_ ZZ_1').map(r => r.so)), ['BB-2', 'BB-3']);
  // Không có nút Xem trên lưới → dừng ngay, không gửi gì
  let posts = 0;
  ctx.fetch = async () => { posts++; return { text: async () => '' }; };
  const st = await B.run(B.todo(''), 'T');
  assert.strictEqual(posts, 0);
  assert.match(st, /không có nút Xem/);
});

test('bbtn.py nhận trạm giống dấu trang (bỏ qua nếu máy không có Python)', t => {
  const py = ['python', 'python3'].find(c => spawnSync(c, ['-c', 'print(1)']).status === 0);
  if (!py) { t.skip('không có Python'); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bbtn-'));
  const cfg = Q().config({ subs: SUBS, picked: SUBS.map(s => s.name), cats: ['MBA'], out: dir });
  fs.writeFileSync(path.join(dir, 'bbtn_config.json'), JSON.stringify(cfg));
  fs.writeFileSync(path.join(dir, 'cases.json'), JSON.stringify(CASES.map(c => c[0])));
  const code = 'import json,runpy,sys;sys.stdout.reconfigure(encoding="utf-8");g=runpy.run_path(sys.argv[1]);'
    + 'print(json.dumps([g["station"](g["src"]({"tb":g["N"](x)})) for x in json.load(open(sys.argv[2],encoding="utf-8"))],ensure_ascii=False))';
  const r = spawnSync(py, ['-I', '-c', code, path.join(ROOT, 'public/bbtn/bbtn.py'), path.join(dir, 'cases.json')],
    { env: Object.assign({}, process.env, { BBTN_CFG: path.join(dir, 'bbtn_config.json'), BBTN_DL: dir }), encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(JSON.parse(r.stdout), CASES.map(c => c[1]));
  fs.rmSync(dir, { recursive: true, force: true });
});
