// C107 GĐ 0.4: trang chính "Thí nghiệm hiện trường" (js/ui/home-ui.js): ô loại thiết bị, biên bản đang mở, biên bản gần đây.
// App và CSDL là bản giả trong vm; số chế tạo, tên trạm là dữ liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');

function setup({ user = null, sessions = [], register } = {}) {
  const ctx = load(CORE);
  if (register) register(ctx.EquipmentTypes);
  const state = { type: 'MBA', v: { 'meta.serial': 'SN-TEST', 'meta.project': 'Trạm giả', 'meta.date': '05/12/2026', 'meta.reason': 'Định kỳ' }, cfg: {}, db: null };
  let renders = 0;
  ctx.App = {
    esc: s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    state, get type() { return ctx.EquipmentTypes.get(state.type); }, currentSection: () => 'home', render: () => { renders++; },
  };
  ctx.DB = { user, role: user ? 'editor' : null, listSessions: async () => sessions };
  ['icons.js', 'tip.js', 'states.js', '../domain/field-trip.js', 'home-ui.js'].forEach(f => require('node:vm').runInContext(require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'js', 'ui', f), 'utf8'), ctx));
  return { ctx, html: () => ctx.HomeUI.render(ctx.App), renders: () => renders };
}

test('Ô loại thiết bị: MBA lập mới được; loại chưa có gói hiện "Sắp có" và không bấm được', () => {
  const { html } = setup();
  const h = html();
  assert.match(h, /data-newtype="MBA"/);
  assert.doesNotMatch(h, /data-newtype="TI"/);
  assert.match(h, /aria-disabled="true"[^>]*><svg class="home-ico"[\s\S]*?<\/svg><span class="home-txt"><b>Biến dòng điện<\/b><span>Sắp có/);
  // mỗi ô có biểu tượng thiết bị (ẩn với trình đọc màn hình)
  assert.equal((h.match(/<svg class="home-ico"[^>]*aria-hidden="true"/g) || []).length, (h.match(/home-tile/g) || []).length);
  assert.match(h, /Biên bản đang mở/);
  assert.match(h, /SN-TEST/);
  assert.match(h, /Đăng nhập CSDL để xem/); // chưa đăng nhập
});

test('Loại mới đăng ký gói → ô chuyển sang lập mới được', () => {
  const { html } = setup({ register: E => E.register({
    code: 'TI', label: 'Biến dòng điện', classCode: 'TI', defaultCfg: () => ({}), normalizeCfg: c => c, buildSchema: () => ({ sections: [] }),
    evaluate: () => ({}), autoConclusion: () => '', toRows: { fieldRows: () => [] }, report: { fill: () => ({}) } }) });
  assert.match(html(), /data-newtype="TI"/);
});

test('Biên bản gần đây: mọi loại, bỏ lần nhập xuất xưởng, lọc theo loại; loại chưa có gói không có nút Mở', async () => {
  const sessions = [
    { id: 's1', class_code: 'MBA', kind: 'PERIODIC', test_date: '2026-11-01', serial_no: 'SN-1', status: 'final', has_form: true },
    { id: 's2', class_code: 'TI', kind: 'SAT', test_date: '2026-10-01', serial_no: 'SN-2', status: 'draft', has_form: true },
    { id: 's3', class_code: 'MBA', kind: 'FAT', test_date: '2020-01-01', serial_no: 'SN-1', status: 'final', has_form: false },
  ];
  const { ctx, html, renders } = setup({ user: { id: 'u' }, sessions });
  assert.match(html(), /Đang tải/);
  await new Promise(r => setTimeout(r, 0));
  assert.ok(renders() >= 1);
  const h = html();
  assert.match(h, /data-act="dbOpen" data-id="s1"/);
  assert.doesNotMatch(h, /data-id="s2"/); // TI chưa có gói
  assert.match(h, /Loại sắp có/);
  assert.doesNotMatch(h, /SN-1<\/td>[\s\S]*2020-01-01/); // lần FAT không hiện
  assert.match(h, /data-home-filter="TI"/); // có hơn một loại → nút lọc
  // đăng nhập lại / vào lại trang chính: tải lại danh sách
  ctx.HomeUI.reset();
  assert.match(html(), /Đang tải/);
});
