// Kiểu hiển thị tùy chọn: gom hàng, bàn phím số (FieldEntry), cột phụ và giới hạn của bảng gọn (GridView), nhớ lựa chọn (ViewPrefs).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const F = require('./mba-fixture');
const plain = x => JSON.parse(JSON.stringify(x));

test('FieldEntry.press: gõ số, phẩy, dấu, ghi đè khi vừa mở ô', () => {
  const P = load(CORE).FieldEntry.press;
  assert.equal(P('21', '0', false), '210');
  assert.equal(P('210,5', '3', true), '3', 'ô vừa mở: số đầu ghi đè');
  assert.equal(P('', ',', false), '0,');
  assert.equal(P('2,1', ',', false), '2,1', 'chỉ một dấu thập phân');
  assert.equal(P('2.1', ',', false), '2.1');
  assert.equal(P('210', 'del', true), '21', 'xóa lùi không xóa cả ô');
  assert.equal(P('5', '-', true), '-5');
  assert.equal(P('-5', '-', false), '5');
  assert.equal(P('-5', '>', false), '>5', 'điện trở cách điện vượt thang');
  assert.equal(P('>', ',', false), '>0,');
});

test('FieldEntry.rows: gom đủ ô, mỗi nấc ba pha, trường lẻ gom một hàng', () => {
  const ctx = load(CORE), { schema } = F.fullState(ctx.Schema, {});
  const list = ctx.FieldEntry.cells(schema, 'dcr', { defaultOrder: 'row' }), rows = ctx.FieldEntry.rows(list);
  assert.equal(rows.reduce((n, r) => n + r.cells.length, 0), list.length);
  const hv = rows.filter(r => r.grid === 'dcr.hv');
  assert.deepEqual(plain(hv[0].cells.map(c => c.key)), ['dcr.hv.t1.A', 'dcr.hv.t1.B', 'dcr.hv.t1.C']);
  assert.equal(hv[0].prefix, 'dcr.hv.t1.');
  assert.equal(rows[0].grid, '', 'nhiệt độ… đứng trước bảng');
  // đi theo cột vẫn gom đúng hàng
  const byCol = ctx.FieldEntry.rows(ctx.FieldEntry.cells(schema, 'dcr', { defaultOrder: 'col' })).filter(r => r.grid === 'dcr.hv');
  assert.deepEqual(plain(byCol[1].cells.map(c => c.key)), ['dcr.hv.t2.A', 'dcr.hv.t2.B', 'dcr.hv.t2.C']);
});

test('GridView.extras: nhận cột quy đổi, độ lệch, lệch của hàng; không ẩn cột số đo', () => {
  const ctx = load(CORE), { schema } = F.fullState(ctx.Schema, {}), g = {};
  ctx.Common.eachGrid(schema, x => { g[x.id] = x; });
  const d = plain(ctx.GridView.extras(g['dcr.hv']));
  assert.deepEqual(d.conv, { A: 'r75A', B: 'r75B', C: 'r75C' });
  assert.deepEqual(d.dev, { A: 'dA', B: 'dB', C: 'dC' });
  assert.equal(d.kind.dP, 'row');
  assert.equal(d.convLabel, '75 °C');
  assert.deepEqual(plain(ctx.GridView.extras(g['ratio.hm'])).dev, { A: 'dA', B: 'dB', C: 'dC' });
  assert.deepEqual(plain(ctx.GridView.extras(g['wtgd.meas'])).kind, {}, 'cột d là sơ đồ đo, không phải độ lệch');
  Object.values(g).filter(x => !x.readonly).forEach(x => {
    const kind = ctx.GridView.extras(x).kind;
    x.cols.filter(c => c.phase).forEach(c => assert.ok(!kind[c.k], `${x.id}.${c.k} là cột đo`));
  });
});

test('GridView.ratio: chỉ đọc giới hạn hai phía theo %, không suy ra ngưỡng', () => {
  const R = load(CORE).GridView.ratio, r = f => plain(R(f));
  assert.deepEqual(r({ dev: '+2,33', limit: '±2% so với NSX cùng nhiệt độ' }), { val: 2.33, lim: 2 });
  assert.deepEqual(r({ meas: '1,193 %', limit: '≤ 0.5%' }), { val: 1.193, lim: 0.5 });
  assert.equal(r({ dev: '-65,50', limit: '≤ +30% số liệu NSX (tham khảo)' }), null, 'giới hạn một phía');
  assert.equal(r({ dev: '+45,3', limit: 'R60@20 giảm ≤ 30% so với xuất xưởng' }), null);
  assert.equal(r({ dev: '', meas: '2,09', limit: 'PI ≥ 1,25 (IEEE C57.152)' }), null);
  assert.equal(r({ dev: '-0,616 điểm %', limit: '±0,5 %' }), null);
  assert.equal(r({ meas: '12 MΩ', limit: '≤ 2%' }), null);
});

test('ViewPrefs: mặc định là kiểu đang dùng, giá trị lạ trong máy bị bỏ qua, nhớ lựa chọn', () => {
  const files = ['js/ui/view-prefs.js'];
  const make = store => {
    const ctx = load(files, { localStorage: store });
    ctx.CustomEvent = class { constructor(t, o) { this.type = t; this.detail = o.detail; } };
    ctx.sent = []; ctx.document.dispatchEvent = e => ctx.sent.push(e.detail); ctx.document.querySelector = () => null;
    ctx.App = { renderMain() { ctx.drawn = true; } };
    return ctx;
  };
  const a = make({});
  assert.deepEqual(['field', 'grid', 'summary'].map(a.ViewPrefs.get), ['cell', 'full', 'table']);
  a.ViewPrefs.set('grid', 'compact');
  assert.equal(a.ViewPrefs.get('grid'), 'compact');
  assert.deepEqual(plain(a.sent), [{ screen: 'grid', from: 'full', to: 'compact' }]);
  assert.ok(a.drawn);
  a.ViewPrefs.set('grid', 'khác');
  assert.equal(a.ViewPrefs.get('grid'), 'compact');
  assert.equal(make({ 'bbtn-ui.view': '{"field":"xyz","summary":"list"}' }).ViewPrefs.get('field'), 'cell');
  assert.equal(make({ 'bbtn-ui.view': '{"summary":"list"}' }).ViewPrefs.get('summary'), 'list');
});
