// Mã QR thiết bị (X41): đường dẫn ?tb=<id>, chữ trên tem, tình trạng kỹ thuật gần nhất, tờ A4 54 tem, trang Hồ sơ thiết bị.
// Số liệu giả (id, tên trạm, số chế tạo không có thật).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { load, ROOT } = require('./harness');

const ID = '0f1e2d3c-4b5a-4697-8877-665544332211';
const lib = () => load(['js/vendor/qrcode.js', 'js/domain/common.js', 'js/domain/equipment-label.js']);

test('urlFor / parseId: bỏ tham số cũ, id hợp lệ mới nhận, chữ hoa → thường', () => {
  const { EquipLabel: L } = lib();
  assert.strictEqual(L.urlFor('https://vd.example/app/?x=1#h', ID), `https://vd.example/app/?tb=${ID}`);
  assert.strictEqual(L.parseId(`?a=1&tb=${ID.toUpperCase()}`), ID);
  assert.strictEqual(L.parseId('?tb=khong-phai-uuid'), '');
  assert.strictEqual(L.parseId("?tb=<script>"), '');
  assert.strictEqual(L.parseId(''), '');
  assert.strictEqual(L.shortCode(ID), '0F1E2D3C');
});

test('labelLines: ẩn số chế tạo tạm, thêm pha khi tên chưa ghi', () => {
  const { EquipLabel: L } = lib();
  const l = L.labelLines({ id: ID, name: 'MC 901', phase: 'A', serial_no: 'TAM-FAKE01', substation_name: 'Trạm Giả', bay_code: '901' });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(l)), { name: 'MC 901 · pha A', where: 'Trạm Giả · ngăn 901', sub: 'Trạm Giả', bay: 'ngăn 901', serial: '', code: '0F1E2D3C' });
  assert.strictEqual(L.labelLines({ id: ID, name: 'TU pha A', phase: 'A', serial_no: 'SN-FAKE' }).name, 'TU pha A');
  assert.strictEqual(L.labelLines({ id: ID, class_code: 'CSV', bay_code: '271', serial_no: 'SN-FAKE' }).name, 'CSV 271');
});

test('labelTargets: bỏ thiết bị con (sứ / BCT) và đã tháo, sắp theo ngăn số tự nhiên', () => {
  const { EquipLabel: L } = lib();
  const out = L.labelTargets([
    { id: 'a', bay_code: '271', name: 'MC 271' }, { id: 'b', bay_code: '1001', name: 'MC 1001' }, { id: 'c', bay_code: '271', name: 'Sứ', parent_id: 'a' },
    { id: 'd', bay_code: '272', name: 'MC 272', removed_on: '2026-01-01' }, { id: 'e', bay_code: '31', name: 'MC 31' }]);
  assert.deepStrictEqual(out.map(e => e.id), ['e', 'a', 'b']);
});

test('statusOf: lần gần nhất (bỏ FAT, bản thay thế) → Đạt / Cần xem xét / Không đạt', () => {
  const { EquipLabel: L } = lib();
  const ss = [{ id: 's1', test_date: '2025-05-01', kind: 'PERIODIC', status: 'final' }, { id: 's2', test_date: '2026-11-02', kind: 'PERIODIC', status: 'final' },
    { id: 's3', test_date: '2026-12-01', kind: 'FAT', status: 'final' }, { id: 's4', test_date: '2026-12-10', kind: 'PERIODIC', status: 'superseded' }];
  assert.strictEqual(L.statusOf(ss, null).session.id, 's2');
  assert.strictEqual(L.statusOf(ss, [{ status: 'pass' }]).tone, 'pass');
  const w = L.statusOf(ss, [{ status: 'pass' }, { status: 'warn' }, { status: 'warn' }]);
  assert.deepStrictEqual([w.tone, w.text], ['warn', 'Cần xem xét — 2 hạng mục']);
  const f = L.statusOf(ss, [{ status: 'warn' }, { status: 'fail' }]);
  assert.deepStrictEqual([f.tone, f.text], ['fail', 'Không đạt — 1 hạng mục']);
  assert.strictEqual(L.statusOf([], []).tone, 'none');
  assert.strictEqual(L.statusOf(ss, []).text, 'Chưa có kết quả đánh giá');
});

test('qrSvg: mã vuông có 3 ô định vị, viền 2 ô; đường dẫn dài vẫn dựng được', () => {
  const ctx = lib();
  const url = ctx.EquipLabel.urlFor('https://sitetest.example.workers.dev/', ID);
  const svg = ctx.EquipLabel.qrSvg(url, { label: 'Mã "x" <y>' });
  const q = ctx.qrcode(0, 'M'); q.addData(url, 'Byte'); q.make();
  const n = q.getModuleCount();
  assert.ok(n >= 29 && n <= 41, `phiên bản QR vừa phải cho tem 3 cm (${n} ô)`);
  assert.match(svg, new RegExp(`viewBox="0 0 ${n + 4} ${n + 4}"`));
  // ô định vị góc trên trái: hàng 0, cột 0–6 đều tối
  for (let c = 0; c < 7; c++) assert.ok(q.isDark(0, c));
  assert.ok(svg.includes(`M2 2h1v1h-1z`), 'ô (0,0) dời theo viền 2 ô');
  assert.match(svg, /aria-label="Mã &quot;x&quot; &lt;y&gt;"/);
});

test('pages: 54 tem một tờ A4 (6 × 9), lề vừa khổ 210 × 297 mm', () => {
  const { EquipLabel: L } = lib();
  const G = L.SHEET;
  assert.strictEqual(G.marginXmm * 2 + G.cols * G.cellMm, 210);
  assert.strictEqual(G.marginYmm * 2 + G.rows * G.cellMm, 297);
  const p = L.pages(Array.from({ length: 110 }, (_, i) => i));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(p.map(x => x.length))), [54, 54, 2]);
});

// ---------------------------------------------------------------- trang Hồ sơ thiết bị (DB, App giả)
function ui({ search = '', user = true, db = {} } = {}) {
  const ctx = load(['js/vendor/qrcode.js', 'js/domain/common.js', 'js/domain/equipment-label.js', 'js/ui/states.js']);
  const replaced = [];
  const go = [];
  const listeners = {};
  ctx.location = { search, origin: 'https://vd.example', pathname: '/', hash: '', hostname: 'vd.example' };
  ctx.history = { state: null, replaceState: (s, t, u) => replaced.push(u) };
  ctx.URLSearchParams = URLSearchParams;
  ctx.document = { addEventListener: (k, f) => { listeners[k] = f; }, getElementById: () => null };
  ctx.App = { esc: s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    go: id => { go.push(id); ctx.App.cur = id; }, currentSection: () => ctx.App.cur, renderMain: () => {}, toast: () => {}, state: { v: {}, cfg: {} } };
  ctx.DB = Object.assign({ user: user ? { id: 'u1' } : null, canEdit: () => true,
    equipmentById: async () => ({ id: ID, class_code: 'MC', class_name: 'Máy cắt', name: 'MC 901', serial_no: 'SN-FAKE-9', substation_name: 'Trạm Giả', bay_code: '901',
      manufacturer: 'Hãng Giả', rated: { voltage: '220 kV', current_a: 3150, rows: [1, 2] } }),
    equipmentSessions: async () => [{ id: 's1', test_date: '2026-11-02T00:00:00', kind: 'PERIODIC', status: 'final', n_fail: 0, has_form: true }],
    equipmentDocs: async () => [],
    sessionFindings: async () => [{ status: 'pass' }, { status: 'warn', section: 'Điện trở tiếp xúc', item: 'Pha A', measured: '45 µΩ', limit_text: '≤ 40 µΩ' }],
    listEquipment: async () => [] }, db);
  ctx.EquipmentTypes = { list: () => [{ code: 'MC', classCode: 'MC', ready: true, label: 'Máy cắt' }] };
  const file = path.join(ROOT, 'js/ui/equipment-profile-ui.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  return { ctx, replaced, go, listeners };
}

test('mở bằng ?tb=: nhớ id, bỏ tham số khỏi địa chỉ, boot() vào trang Hồ sơ thiết bị', () => {
  const { ctx, replaced, go } = ui({ search: `?tb=${ID}&x=1` });
  assert.deepStrictEqual(replaced, ['/?x=1']);
  assert.strictEqual(ctx.LocalStore.get('bbtn-mba.qrPending'), ID);
  assert.strictEqual(ctx.EquipProfileUI.boot(), true);
  assert.deepStrictEqual(go, ['equipment']);
  assert.strictEqual(ctx.LocalStore.get('bbtn-mba.qrPending'), null, 'mở một lần');
  assert.strictEqual(ctx.EquipProfileUI.boot(), false);
});

test('hồ sơ: tình trạng Cần xem xét, hạng mục cảnh báo, thông số (bỏ ô dạng bảng), lịch sử có nút Mở; lưu trên máy', async () => {
  const { ctx } = ui({ search: `?tb=${ID}` });
  ctx.EquipProfileUI.boot();
  await ctx.EquipProfileUI.afterRender('equipment');
  await new Promise(r => setTimeout(r, 0));
  const h = ctx.EquipProfileUI.render();
  assert.match(h, /eqp-status st-warn/);
  assert.match(h, /Cần xem xét — 1 hạng mục/);
  assert.match(h, /Lần gần nhất: 02\/11\/2026/);
  assert.match(h, /Điện trở tiếp xúc · Pha A — đo 45 µΩ \(giới hạn ≤ 40 µΩ\)/);
  assert.match(h, /<dt>Dòng điện định mức \(A\)<\/dt><dd>3150<\/dd>/);
  assert.doesNotMatch(h, /<dt>rows<\/dt>/);
  assert.match(h, /data-act="sessOpen" data-id="s1"/);
  assert.match(h, /data-act="dbTrendOf"/);
  const cache = ctx.LocalStore.getJSON('bbtn-mba.eqProfiles', {});
  assert.ok(cache[ID] && cache[ID].eq.serial_no === 'SN-FAKE-9');
});

test('mất mạng: hiện bản lưu trên máy, không có nút Mở biên bản', async () => {
  const first = ui({ search: `?tb=${ID}` });
  first.ctx.EquipProfileUI.boot();
  await first.ctx.EquipProfileUI.afterRender('equipment');
  await new Promise(r => setTimeout(r, 0));
  const saved = first.ctx.LocalStore.get('bbtn-mba.eqProfiles');
  const { ctx } = ui({ search: `?tb=${ID}`, db: { equipmentById: async () => { throw new Error('Failed to fetch'); } } });
  ctx.LocalStore.set('bbtn-mba.eqProfiles', saved);
  ctx.EquipProfileUI.boot();
  await ctx.EquipProfileUI.afterRender('equipment');
  await new Promise(r => setTimeout(r, 0));
  const h = ctx.EquipProfileUI.render();
  assert.match(h, /bản lưu trên máy/);
  assert.match(h, /không kết nối được CSDL/);
  assert.match(h, /Cần xem xét/);
  assert.doesNotMatch(h, /data-act="sessOpen"/);
});

test('mã không còn trong danh mục (đã xóa / gộp) → báo rõ, kèm ô tìm thiết bị', async () => {
  const { ctx } = ui({ search: `?tb=${ID}`, db: { equipmentById: async () => null } });
  ctx.EquipProfileUI.boot();
  await ctx.EquipProfileUI.afterRender('equipment');
  await new Promise(r => setTimeout(r, 0));
  const h = ctx.EquipProfileUI.render();
  assert.match(h, /Không tìm thấy thiết bị của mã này/);
  assert.match(h, /0F1E2D3C/);
  assert.match(h, /id="eqpQ"/);
});

test('chưa đăng nhập → mời đăng nhập, không gọi CSDL', async () => {
  let called = 0;
  const { ctx } = ui({ search: `?tb=${ID}`, user: false, db: { equipmentById: async () => { called++; return null; } } });
  ctx.EquipProfileUI.boot();
  await ctx.EquipProfileUI.afterRender('equipment');
  assert.strictEqual(called, 0);
  assert.match(ctx.EquipProfileUI.render(), /Đăng nhập để xem hồ sơ thiết bị/);
});

test('tài liệu in: mỗi tờ một khối A4, mã QR trỏ về trang đang mở + ?tb=, không có style nội dòng', () => {
  const { ctx } = ui();
  const items = Array.from({ length: 60 }, (_, i) => ({ id: ID.slice(0, -2) + String(i).padStart(2, '0'), name: `MC ${900 + i}`, serial_no: 'TAM-X', substation_name: 'Trạm Giả', bay_code: String(900 + i) }));
  const doc = ctx.EquipProfileUI.printDoc(items);
  assert.strictEqual((doc.match(/class="sheet"/g) || []).length, 2);
  assert.strictEqual((doc.match(/class="qr-tile"/g) || []).length, 60);
  assert.match(doc, /@page\{size:A4;margin:0\}/);
  assert.doesNotMatch(doc, / style="/);
  assert.doesNotMatch(doc, /TAM-X/, 'số tạm không in trên tem');
  const tile = ctx.EquipProfileUI.tileHTML(items[0]);
  assert.match(tile, /Mã QR hồ sơ MC 900/);
});
