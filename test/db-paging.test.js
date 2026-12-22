// Supabase trả tối đa 1000 dòng mỗi lần (limit lớn hơn vẫn bị cắt, không báo lỗi). Danh mục có hơn 1000 thiết bị:
// trang Danh mục thiết bị chỉ còn các loại đầu bảng chữ cái (CSV, DCL), ngăn thiếu MC, TI, TU… → đọc theo trang.
// Số chế tạo / tên giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./harness');

const MAX = 1000;
// Supabase giả: sắp xếp theo order(), cắt theo range() / limit() nhưng không quá MAX dòng mỗi lần
function fakeSupabase(tables) {
  const calls = [];
  const from = name => {
    const q = { orders: [], filters: [], from: 0, to: null, lim: null };
    const run = () => {
      let rows = (tables[name] || []).filter(r => q.filters.every(f => f(r)));
      rows = rows.slice().sort((a, b) => {
        for (const [k, asc] of q.orders) { if (a[k] < b[k]) return asc ? -1 : 1; if (a[k] > b[k]) return asc ? 1 : -1; }
        return 0;
      });
      const end = Math.min(q.to === null ? rows.length - 1 : q.to, q.from + (q.lim || MAX) - 1, q.from + MAX - 1);
      calls.push([name, q.from, q.to]);
      return { data: rows.slice(q.from, end + 1), error: null };
    };
    const api = {
      select() { return api; },
      order(k, o) { q.orders.push([k, !(o && o.ascending === false)]); return api; },
      eq(k, v) { q.filters.push(r => r[k] === v); return api; },
      in(k, vs) { q.filters.push(r => vs.includes(r[k])); return api; },
      range(a, b) { q.from = a; q.to = b; return api; },
      limit(n) { q.lim = n; return api; },
      then(res, rej) { return Promise.resolve(run()).then(res, rej); },
    };
    return api;
  };
  return { calls, client: { from, rpc: async () => ({ data: null, error: null }), auth: {} } };
}

function setup(tables) {
  const fake = fakeSupabase(tables);
  const ctx = load(['js/domain/common.js', 'js/domain/session-save.js', 'js/data/db.js'], { localStorage: { 'bbtn-mba.supabase': JSON.stringify({ url: 'https://demo.supabase.co', key: 'k' }) } });
  ctx.document.dispatchEvent = () => {};
  ctx.CustomEvent = function () {};
  ctx.supabase = { createClient: () => fake.client };
  assert.ok(ctx.DB.connect());
  return { ctx, fake };
}

const pad = n => String(n).padStart(5, '0');

test('danh mục hơn 1000 thiết bị: tải đủ, ngăn thấy cả MC / TI / TU (không chỉ CSV, DCL đầu bảng chữ cái)', async () => {
  const classes = ['CSV', 'DCL', 'MC', 'TI', 'TU'];
  const eqs = [];
  for (let i = 0; i < 2345; i++) eqs.push({ id: 'e' + pad(i), class_code: classes[Math.floor(i / 469)], serial_no: 'FAKE-' + pad(i), bay_id: 'bay-' + (i % 300) });
  // ngăn thử: đủ 8 thiết bị các loại
  ['CSV', 'DCL', 'MC', 'TI', 'TI', 'TI', 'TU', 'TU'].forEach((c, i) => eqs.push({ id: 'x' + i, class_code: c, serial_no: 'BAY277-' + i, bay_id: 'bay-277x' }));
  const { ctx, fake } = setup({ v_equipment: eqs });
  const got = await ctx.DB.listEquipment();
  assert.strictEqual(got.length, eqs.length);
  assert.strictEqual(new Set(got.map(e => e.id)).size, eqs.length, 'không trùng dòng giữa các trang');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(got.filter(e => e.bay_id === 'bay-277x').map(e => e.class_code).sort())), ['CSV', 'DCL', 'MC', 'TI', 'TI', 'TI', 'TU', 'TU']);
  assert.ok(fake.calls.filter(c => c[0] === 'v_equipment').length >= 3, 'đọc nhiều trang');
});

test('ngăn, trạm hơn 1000 dòng: tải đủ', async () => {
  const bays = Array.from({ length: 1500 }, (_, i) => ({ id: 'b' + pad(i), code: String(100 + (i % 400)), substation_id: 's' + (i % 90) }));
  const subs = Array.from({ length: 1200 }, (_, i) => ({ id: 's' + pad(i), name: 'Trạm thử ' + (i % 50) }));
  const { ctx } = setup({ v_bays: bays, v_substations: subs });
  assert.strictEqual((await ctx.DB.listBays()).length, 1500);
  assert.strictEqual((await ctx.DB.listSubstations()).length, 1200);
});

test('xu hướng MBA nhiều lần thí nghiệm (hơn 1000 dòng): giữ cả lần mới nhất', async () => {
  const rows = [];
  ['2018-05-10', '2021-06-01', '2024-06-01', '2026-10-15'].forEach(d => {
    for (let i = 0; i < 420; i++) rows.push({ id: `${d}-${pad(i)}`, equipment_id: 'eA', serial_no: 'FAKE-MBA', test_date: d, item: 'IR', value: i });
  });
  const { ctx } = setup({ v_trend_delta: rows });
  const t = await ctx.DB.trend(['eA']);
  assert.strictEqual(t.length, rows.length);
  assert.ok(t.some(r => r.test_date === '2026-10-15'), 'lần mới nhất không bị cắt');
  assert.strictEqual((await ctx.DB.trendForSerials(['FAKE-MBA'])).length, rows.length);
});
