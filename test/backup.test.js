// Sao lưu tự động (X43): tình trạng (quá hạn 36 giờ), tiến trình, danh sách bảng khớp Edge Function và mọi bảng trong migration.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { load, ROOT } = require('./harness');

const J = x => JSON.parse(JSON.stringify(x));
const B = () => load(['js/domain/backup.js']).Backup;
function fnCtx() {
  const ctx = { console, URLSearchParams, setTimeout, Response: class { constructor(b, o) { this.body = b; this.status = (o || {}).status || 200; } } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'supabase/functions/backup/index.ts'), 'utf8'), ctx);
  return ctx.__backup;
}

test('danh sách bảng của app và Edge Function giống nhau (tên, khóa, thứ tự)', () => {
  const a = B().TABLES.map(x => [x.t, x.key || x.order, !!x.heavy]);
  const b = fnCtx().TABLES.map(x => [x.t, x.key || x.order, !!x.heavy]);
  assert.deepStrictEqual(J(a), J(b));
});

test('mọi bảng tạo trong migration đều được sao lưu (trừ bảng của chính việc sao lưu) — thêm bảng mới phải thêm vào danh sách', () => {
  const dir = path.join(ROOT, 'supabase/migrations');
  const made = new Set();
  fs.readdirSync(dir).filter(f => f.endsWith('.sql')).forEach(f => {
    const sql = fs.readFileSync(path.join(dir, f), 'utf8');
    for (const m of sql.matchAll(/create table (?:if not exists )?public\.(\w+)/gi)) made.add(m[1]);
  });
  const listed = new Set(B().TABLES.map(x => x.t));
  const skip = new Set(['backup_runs', 'backup_settings']);
  const missing = [...made].filter(t => !listed.has(t) && !skip.has(t));
  assert.deepStrictEqual(missing, [], 'bảng chưa có trong danh sách sao lưu');
  const extra = [...listed].filter(t => !made.has(t));
  assert.deepStrictEqual(extra, [], 'bảng trong danh sách sao lưu không có trong migration');
});

test('tình trạng: chưa có bản nào / đang chạy / đã sao lưu / quá 36 giờ / lần gần nhất lỗi', () => {
  const b = B(), now = new Date('2026-12-23T08:00:00Z');
  assert.strictEqual(b.statusOf([], now).tone, 'fail');
  const ok = { status: 'done', kind: 'auto', started_at: '2026-12-22T19:00:00Z', finished_at: '2026-12-22T19:04:00Z' };
  assert.deepStrictEqual([b.statusOf([ok], now).tone, b.statusOf([ok], now).text], ['pass', 'Đã sao lưu']);
  assert.strictEqual(b.statusOf([{ status: 'running', started_at: '2026-12-23T07:59:00Z' }, ok], now).tone, 'run');
  const old = Object.assign({}, ok, { finished_at: '2026-12-20T19:04:00Z' });
  assert.match(b.statusOf([old], now).text, /Quá hạn: .*2 ngày/);
  assert.strictEqual(b.statusOf([{ status: 'error', started_at: '2026-12-23T07:00:00Z' }, ok], now).tone, 'warn');
});

test('tiến trình: phần trăm theo số bảng xong, bảng đang chạy, tên tiếng Việt', () => {
  const b = B();
  const tasks = b.TABLES.map((x, i) => ({ t: x.t, rows: i < 8 ? 10 : i === 8 ? 3000 : 0, done: i < 8 }));
  const p = b.progressOf({ status: 'running', progress: { i: 8, tasks } });
  assert.strictEqual(p.pct, Math.round((100 * 8) / b.TABLES.length));
  assert.strictEqual(p.current, 'Số đo');
  assert.strictEqual(p.currentRows, 3000);
  assert.strictEqual(p.tasks[8].now, true);
  assert.strictEqual(b.progressOf({ status: 'done', progress: { i: 19, tasks } }).pct, 100);
  assert.strictEqual(b.fmtBytes(15 * 1048576), '15,0 MB');
});

test('Edge Function, hàm thuần: đường dẫn trang, ghép trang không phân tích, tên thư mục theo giờ VN, dọn bản cũ', () => {
  const f = fnCtx();
  const spec = t => f.TABLES.find(x => x.t === t);
  assert.strictEqual(f.pagePath(spec('measurements'), { last: 1000 }), 'measurements?select=*&order=id.asc&limit=1000&id=gt.1000');
  assert.strictEqual(f.pagePath(spec('test_sessions'), { last: null }, 'id'), 'test_sessions?select=id&order=id.asc&limit=20');
  assert.strictEqual(f.pagePath(spec('field_assignments'), { off: 2000 }), 'field_assignments?select=*&order=session_id.asc,user_id.asc&limit=1000&offset=2000');
  assert.strictEqual(f.joinPages(['[{"a":1},{"a":2}]', '[]', ' [ {"a":3} ] ']), '[{"a":1},{"a":2},{"a":3}]');
  assert.strictEqual(f.stampOf(new Date('2026-12-22T19:00:00Z')), '2026-12-23_0200');
  const now = new Date('2026-12-22T20:00:00Z'); // 3:00 sáng 23/12 giờ VN
  const names = ['2026-12-21_0200', '2026-11-25_0200', '2026-11-20_0200', '2026-11-01_0200', '2026-11-02_0200', '2026-10-05_0200', '2026-10-06_1015',
    '2025-12-01_0200', '2025-11-30_0200', 'khac'];
  assert.deepStrictEqual(J(f.pruneList(names, now)).sort(), ['2025-11-30_0200', '2026-10-06_1015', '2026-11-02_0200', '2026-11-20_0200'].sort());
  // bản đầu tháng bị lỗi dở dang không được giữ thay bản chạy xong
  const kept = names.filter(n => !J(f.pruneList(names, now, ['2026-11-01_0200'])).includes(n));
  assert.ok(!kept.includes('2026-11-01_0200') && kept.includes('2026-11-02_0200'), 'giữ bản tốt đầu tiên của tháng 11');
});

test('lịch sao lưu: đọc giờ Việt Nam từ lịch pg_cron (UTC), bật / tắt, lịch đặt tay', () => {
  const b = B();
  assert.strictEqual(b.scheduleOf([]), null);
  assert.deepStrictEqual(J(b.scheduleOf([{ name: 'sao-luu-kiem-tra', schedule: '*/5 * * * *' }, { name: 'sao-luu-hang-ngay', schedule: '0 19 * * *', active: true }])),
    { enabled: true, hour: 2, days: null, raw: '0 19 * * *' });
  assert.strictEqual(b.scheduleOf([{ name: 'sao-luu-hang-ngay', schedule: '0 15 * * *', active: false }]).enabled, false);
  assert.strictEqual(b.scheduleOf([{ name: 'sao-luu-hang-ngay', schedule: '0 15 * * *' }]).hour, 22);
  assert.strictEqual(b.scheduleOf([{ name: 'sao-luu-hang-ngay', schedule: '0 17 * * *' }]).hour, 0);
  assert.strictEqual(b.scheduleOf([{ name: 'sao-luu-hang-ngay', schedule: '0 5,17 * * *' }]).hour, null);
});

test('lần sao lưu tự động kế tiếp theo giờ Việt Nam', () => {
  const b = B();
  // 23/12 10:00 giờ VN (03:00 UTC): 2:00 → 24/12 2:00 VN (23/12 19:00 UTC); 22:00 → 23/12 22:00 VN (15:00 UTC)
  const now = new Date('2026-12-23T03:00:00Z');
  assert.strictEqual(b.nextRun(2, now).toISOString(), '2026-12-23T19:00:00.000Z');
  assert.strictEqual(b.nextRun(22, now).toISOString(), '2026-12-23T15:00:00.000Z');
  assert.strictEqual(b.nextRun(10, now).toISOString(), '2026-12-24T03:00:00.000Z');
  assert.strictEqual(b.nextRun(0, now).toISOString(), '2026-12-23T17:00:00.000Z');
});

test('khôi phục: lập kế hoạch từ tên tệp (zip của Drive / app, tệp .json lẻ), thứ tự bảng cha trước', () => {
  const b = B();
  const p = b.restorePlan(['2026-12-23_0200/', '2026-12-23_0200/measurements.0002.json', '2026-12-23_0200/measurements.0001.json',
    '2026-12-23_0200/equipment.0001.json', '2026-12-23_0200/manifest.json', '2026-12-23_0200/ghi-chu.txt', '__MACOSX/._x.json']);
  assert.strictEqual(p.manifest, '2026-12-23_0200/manifest.json');
  assert.deepStrictEqual(J(p.tables.map(x => [x.t, x.files])), [['equipment', ['2026-12-23_0200/equipment.0001.json']],
    ['measurements', ['2026-12-23_0200/measurements.0001.json', '2026-12-23_0200/measurements.0002.json']]]);
  assert.deepStrictEqual(J(p.unknown), ['2026-12-23_0200/ghi-chu.txt']);
  const lẻ = b.restorePlan(['test_sessions.0001.json', 'substations.0001.json', 'bang_la.0001.json']);
  assert.strictEqual(lẻ.manifest, null);
  assert.deepStrictEqual(J(lẻ.tables.map(x => x.t)), ['substations', 'test_sessions']);
  assert.deepStrictEqual(J(lẻ.unknown), ['bang_la.0001.json']);
  assert.match(b.restorePlan(['a/manifest.json', 'b/manifest.json']).error, /nhiều bản sao lưu/);
});

test('khôi phục: chia đợt theo số dòng và dung lượng; dòng lớn đi một mình; cộng kết quả', () => {
  const b = B();
  const rows = Array.from({ length: 1200 }, (_, i) => ({ id: i }));
  assert.deepStrictEqual(J(b.chunkRows(rows).map(c => c.length)), [500, 500, 200]);
  const big = [{ x: 'a'.repeat(900) }, { x: 'b' }, { x: 'c'.repeat(900) }];
  assert.deepStrictEqual(J(b.chunkRows(big, 1000, 500).map(c => c.length)), [2, 1]);
  assert.deepStrictEqual(J(b.chunkRows([])), []);
  let a = b.addResult(null, { total: 3, inserted: 2, existing: 1, errors: { 'lỗi x': 1 } });
  a = b.addResult(a, { total: 2, inserted: 1, nouser: 1, errors: { 'lỗi x': 2 } });
  assert.deepStrictEqual(J(a), { total: 5, inserted: 3, existing: 1, nouser: 1, nulled: 0, failed: 0, errors: { 'lỗi x': 3 } });
});

test('khôi phục: hàm SQL cho phép đúng các bảng được sao lưu', () => {
  const sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261224000100_backup_restore.sql'), 'utf8');
  const m = /allowed constant text\[\] := array\[([^\]]+)\]/.exec(sql);
  const allowed = m[1].match(/'([a-z_]+)'/g).map(x => x.slice(1, -1));
  assert.deepStrictEqual(allowed, J(B().TABLES.map(x => x.t)));
});

test('scheduleOf: các ngày trong tháng — đảo ngược cách backup_set_schedule đổi sang UTC', () => {
  const b = B();
  const of = sch => J(b.scheduleOf([{ name: 'sao-luu-hang-ngay', schedule: sch }]));
  assert.deepStrictEqual(of('0 2 1,10,20 * *'), { enabled: true, hour: 9, days: [1, 10, 20], raw: '0 2 1,10,20 * *' });
  assert.deepStrictEqual(of('0 19 14,28,29,30,31 * *').days, [1, 15]);
  assert.deepStrictEqual(of('0 19 14,28,29,30,31 * *').hour, 2);
  assert.deepStrictEqual(of('0 23 4,27 * *').days, [5, 28]);
  assert.strictEqual(of('0 19 * * *').days, null);
  assert.strictEqual(of('0 19 1-5 * *').hour, null);
});

test('nextRun theo ngày trong tháng; overdueH theo khoảng cách dài nhất; daysText', () => {
  const b = B();
  const now = new Date('2026-12-24T03:00:00Z'); // 10:00 24/12 giờ VN
  assert.strictEqual(b.nextRun(2, now, [1, 15]).toISOString(), '2026-12-31T19:00:00.000Z'); // 02:00 1/1 VN
  assert.strictEqual(b.nextRun(9, now, [24]).toISOString(), '2027-01-24T02:00:00.000Z');
  assert.strictEqual(b.nextRun(11, now, [24]).toISOString(), '2026-12-24T04:00:00.000Z');
  assert.strictEqual(b.nextRun(2, now, null).toISOString(), '2026-12-24T19:00:00.000Z');
  assert.strictEqual(b.nextRun(2, now, []).toISOString(), '2026-12-24T19:00:00.000Z');
  assert.strictEqual(b.overdueH(null), b.OVERDUE_H);
  assert.strictEqual(b.overdueH({ enabled: true, days: null }), 36);
  assert.strictEqual(b.overdueH({ enabled: true, days: [1, 10, 20] }), 12 * 24 + 12); // 20 → 1 tháng sau: 12 ngày
  assert.strictEqual(b.overdueH({ enabled: true, days: [15] }), 31 * 24 + 12);
  assert.strictEqual(b.overdueH({ enabled: false, days: [15] }), 36);
  const runs = [{ status: 'done', kind: 'auto', started_at: '2026-12-20T19:00:00Z', finished_at: '2026-12-20T19:01:00Z' }];
  assert.strictEqual(b.statusOf(runs, now).tone, 'fail');
  assert.strictEqual(b.statusOf(runs, now, b.overdueH({ enabled: true, days: [1, 10, 20] })).tone, 'pass');
  assert.strictEqual(b.daysText([1, 10]), 'Ngày 1, 10 hằng tháng');
  assert.strictEqual(b.daysText(null), 'Mỗi ngày');
});

test('Edge Function: CORS chỉ trả cho trang của app; bí mật lịch chạy so đúng từng byte; OPTIONS / GET không cần quyền mà không lộ dữ liệu', async () => {
  const ctx = { console, URLSearchParams, setTimeout, TextEncoder,
    Response: class { constructor(b, o) { this.body = b; this.status = (o || {}).status || 200; this.headers = new Map(Object.entries((o || {}).headers || {})); } } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'supabase/functions/backup/index.ts'), 'utf8'), ctx);
  const f = ctx.__backup;
  const allow = o => f.corsFor(o)['Access-Control-Allow-Origin'];
  assert.strictEqual(allow('https://sitetest.ptc3.workers.dev'), 'https://sitetest.ptc3.workers.dev');
  assert.strictEqual(allow('https://quantrong77.github.io'), 'https://quantrong77.github.io');
  assert.strictEqual(allow('http://localhost:5199'), 'http://localhost:5199');
  for (const o of ['https://evil.test', 'https://sitetest.ptc3.workers.dev.evil.test', 'http://localhost.evil.test', null, ''])
    assert.strictEqual(allow(o), undefined, String(o));
  assert.strictEqual(f.sameSecret('abc123', 'abc123'), true);
  for (const [a, b] of [['abc123', 'abc124'], ['abc', 'abc123'], ['', 'x'], [null, 'x']]) assert.strictEqual(f.sameSecret(a, b), false, `${a} / ${b}`);
  const req = (method, origin) => ({ method, headers: { get: k => (k === 'origin' ? origin : null) } });
  const pre = await f.handler(req('OPTIONS', 'https://evil.test'));
  assert.strictEqual(pre.headers.get('Access-Control-Allow-Origin'), undefined);
  const get = await f.handler(req('GET', 'https://sitetest.ptc3.workers.dev'));
  assert.strictEqual(get.status, 405);
  assert.strictEqual(get.headers.get('Access-Control-Allow-Origin'), 'https://sitetest.ptc3.workers.dev');
});
