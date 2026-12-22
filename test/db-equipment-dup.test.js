// Lưu biên bản: thiết bị (loại, số chế tạo) đã có trong CSDL nhưng lượt tìm gần đúng không trả về bản đó
// (nhiều số chế tạo "giống" vượt giới hạn) → không được chèn trùng gây lỗi equipment_class_code_serial_no_key.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./harness');

// Supabase giả: bảng equipment trong bộ nhớ, ràng buộc duy nhất (class_code, serial_no)
function fakeSupabase(tables, opts = {}) {
  const log = [];
  const from = name => {
    const q = { name, op: 'select', filters: [], lim: null, body: null };
    const rows = () => tables[name] || (tables[name] = []);
    const match = r => q.filters.every(f => f(r));
    const run = () => {
      if (q.op === 'insert') {
        const b = q.body;
        opts.tried = true;
        if (name === 'equipment' && rows().some(r => r.class_code === b.class_code && r.serial_no === b.serial_no)) {
          return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "equipment_class_code_serial_no_key"' } };
        }
        const row = Object.assign({ id: `eq-${rows().length + 1}` }, b);
        rows().push(row); log.push(['insert', name, b]);
        return { data: q.single ? row : [row], error: null };
      }
      if (q.op === 'update') {
        const hit = rows().filter(match); hit.forEach(r => Object.assign(r, q.body)); log.push(['update', name, q.body]);
        return { data: hit, error: null };
      }
      let out = rows().filter(match);
      if (q.fuzzy && opts.fuzzyMiss) out = []; // mô phỏng: bản đúng nằm ngoài giới hạn trả về
      if (opts.blind && !opts.tried) out = []; // mô phỏng: mọi lượt tìm trước khi chèn đều trượt
      if (q.lim != null) out = out.slice(0, q.lim);
      return { data: q.single ? out[0] : out, error: null };
    };
    const api = {
      select() { return api; },
      insert(b) { q.op = 'insert'; q.body = b; return api; },
      update(b) { q.op = 'update'; q.body = b; return api; },
      eq(k, v) { q.filters.push(r => r[k] === v); return api; },
      is(k, v) { q.filters.push(r => (v === null ? r[k] == null : r[k] === v)); return api; },
      ilike(k, pat) { q.fuzzy = true; const re = new RegExp('^' + pat.split('%').map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i'); q.filters.push(r => re.test(String(r[k] || ''))); return api; },
      limit(n) { q.lim = n; return api; },
      single() { q.single = true; return api; },
      then(res, rej) { return Promise.resolve(run()).then(res, rej); },
    };
    return api;
  };
  // hàm save_session (migration 20261220000100): ghi lại tham số, trả kết quả lưu thành công
  const rpc = async (fn, args) => { log.push(['rpc', fn, args]); if (opts.rpcError) return { data: null, error: opts.rpcError }; return { data: { ok: true, id: 'ts-1', action: 'inserted', status: args.p_status, n: 3, day_seq: 1 }, error: null }; };
  return { log, client: { from, rpc, auth: {} } };
}

function setup(tables, opts) {
  const fake = fakeSupabase(tables, opts);
  const ctx = load(['js/domain/common.js', 'js/domain/session-save.js', 'js/data/db.js'], { localStorage: { 'bbtn-mba.supabase': JSON.stringify({ url: 'https://demo.supabase.co', key: 'k' }) } });
  ctx.document.dispatchEvent = () => {};
  ctx.CustomEvent = function () {};
  ctx.supabase = { createClient: () => fake.client };
  assert.ok(ctx.DB.connect());
  return { ctx, fake };
}

const pack = serial => ({
  mainRef: `TI|${serial}`,
  refs: [{ key: `TI|${serial}`, class_code: 'TI', serial_no: serial, phase: 'A', rated: { ratio: '600/1' } }],
  rows: [], session: { test_date: '2026-01-02', source: 'field_app' }, findings: [],
});

test('TI đã có trong CSDL, tìm gần đúng bỏ sót → dùng lại bản có sẵn, không báo trùng khóa', async () => {
  const tables = { equipment: [{ id: 'eq-old', class_code: 'TI', serial_no: 'FAKE-001', bay_id: 'bay-1', rated: { voltage: '22' } }] };
  const { ctx } = setup(tables, { fuzzyMiss: true });
  const r = await ctx.DB.saveField(pack('FAKE-001'), { v: {}, cfg: {} }, 'draft');
  assert.strictEqual(r.equipmentId, 'eq-old');
  assert.strictEqual(tables.equipment.length, 1);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(tables.equipment[0].rated)), { voltage: '22', ratio: '600/1' });
});

test('Số chế tạo mới → chèn thiết bị mới', async () => {
  const tables = { equipment: [{ id: 'eq-old', class_code: 'TI', serial_no: 'FAKE-001' }] };
  const { ctx } = setup(tables);
  const r = await ctx.DB.saveField(pack('FAKE-002'), { v: {}, cfg: { bayId: 'bay-9' } }, 'draft');
  assert.notStrictEqual(r.equipmentId, 'eq-old');
  assert.strictEqual(tables.equipment.length, 2);
  assert.strictEqual(tables.equipment[1].bay_id, 'bay-9');
});

test('Tìm không thấy nhưng chèn bị trùng khóa → lấy bản có sẵn, giữ ngăn đã gắn', async () => {
  const tables = { equipment: [{ id: 'eq-old', class_code: 'TI', serial_no: 'FAKE-003', bay_id: 'bay-1' }] };
  const { ctx } = setup(tables, { blind: true });
  const r = await ctx.DB.saveField(pack('FAKE-003'), { v: {}, cfg: { bayId: 'bay-9' } }, 'draft');
  assert.strictEqual(r.equipmentId, 'eq-old');
  assert.strictEqual(tables.equipment.length, 1);
  assert.strictEqual(tables.equipment[0].bay_id, 'bay-1');
});

// Thiết bị tạo trước từ danh mục TNĐK: số chế tạo tạm TAM-… → lưu biên bản có số thật thì ghi vào máy tạm, không tạo máy mới
test('máy tạm duy nhất cùng loại trong ngăn → nhận máy tạm, ghi số chế tạo thật', async () => {
  const tables = { equipment: [{ id: 'eq-tam', class_code: 'TI', serial_no: 'TAM-ABC123', bay_id: 'bay-9', name: 'TI 131', phase: null, rated: {} },
    { id: 'eq-mc', class_code: 'MC', serial_no: 'TAM-MC0001', bay_id: 'bay-9' }] };
  const { ctx } = setup(tables);
  const r = await ctx.DB.saveField(pack('FAKE-010'), { v: {}, cfg: { bayId: 'bay-9' } }, 'draft');
  assert.strictEqual(r.equipmentId, 'eq-tam');
  assert.strictEqual(tables.equipment.length, 2);
  assert.strictEqual(tables.equipment[0].serial_no, 'FAKE-010');
  assert.strictEqual(tables.equipment[0].phase, 'A');
  assert.strictEqual(tables.equipment[0].bay_id, 'bay-9');
});

test('nhiều máy tạm cùng loại trong ngăn: nhận máy đã chọn (eqClaim); không chọn thì tạo máy mới', async () => {
  const two = () => ({ equipment: [{ id: 'eq-t1', class_code: 'TI', serial_no: 'TAM-000001', bay_id: 'bay-9' },
    { id: 'eq-t2', class_code: 'TI', serial_no: 'TAM-000002', bay_id: 'bay-9' }] });
  let tables = two();
  let { ctx } = setup(tables);
  let r = await ctx.DB.saveField(pack('FAKE-011'), { v: {}, cfg: { bayId: 'bay-9', eqClaim: { A: 'eq-t2' } } }, 'draft');
  assert.strictEqual(r.equipmentId, 'eq-t2');
  assert.strictEqual(tables.equipment[1].serial_no, 'FAKE-011');
  assert.strictEqual(tables.equipment.length, 2);
  tables = two();
  ({ ctx } = setup(tables));
  r = await ctx.DB.saveField(pack('FAKE-012'), { v: {}, cfg: { bayId: 'bay-9' } }, 'draft');
  assert.ok(!['eq-t1', 'eq-t2'].includes(r.equipmentId));
  assert.strictEqual(tables.equipment.length, 3);
});

test('máy tạm theo pha (tổ 3 máy một pha): nhận đúng máy pha của biên bản; máy đã có số thật thì không nhận', async () => {
  const tables = { equipment: ['A', 'B', 'C'].map(p => ({ id: `eq-${p}`, class_code: 'TI', serial_no: `TAM-00000${p}`, bay_id: 'bay-9', phase: p })) };
  const { ctx } = setup(tables);
  const r = await ctx.DB.saveField(pack('FAKE-013'), { v: {}, cfg: { bayId: 'bay-9', eqClaim: { '': 'eq-real' } } }, 'draft');
  assert.strictEqual(r.equipmentId, 'eq-A');
  assert.deepStrictEqual(tables.equipment.map(e => e.serial_no), ['FAKE-013', 'TAM-00000B', 'TAM-00000C']);
});

// Văn phòng lưu NHÁP khi máy tạm chưa có số thật (Records.withTempSerials dựng dòng theo số tạm) → gắn đúng máy tạm, không tạo máy mới;
// hiện trường nhập số thật, lưu lại → số thật ghi vào chính máy đó
test('nháp theo số tạm → cùng máy tạm; lưu lại có số thật → ghi số thật vào máy đó', async () => {
  const tables = { equipment: [{ id: 'eq-t1', class_code: 'TI', serial_no: 'TAM-000101', bay_id: 'bay-9' },
    { id: 'eq-t2', class_code: 'TI', serial_no: 'TAM-000102', bay_id: 'bay-9' }] };
  const { ctx } = setup(tables);
  const st = { v: { 'meta.serial': '' }, cfg: { bayId: 'bay-9', eqClaim: { A: 'eq-t2' }, eqTempSn: { 'meta.serial': 'TAM-000102' } } };
  let r = await ctx.DB.saveField(pack('TAM-000102'), st, 'draft');
  assert.strictEqual(r.equipmentId, 'eq-t2');
  assert.strictEqual(tables.equipment.length, 2);
  assert.strictEqual(tables.equipment[1].serial_no, 'TAM-000102');
  r = await ctx.DB.saveField(pack('FAKE-014'), st, 'draft');
  assert.strictEqual(r.equipmentId, 'eq-t2');
  assert.deepStrictEqual(tables.equipment.map(e => e.serial_no), ['TAM-000101', 'FAKE-014']);
});

// CSDL chặn lưu đè biên bản đang nhập hiện trường (guard_field_session, mã 55006) → báo rõ cách xử lý
test('bản cùng ngày đang ở hiện trường: báo mở biên bản đó; bản đang mở: báo chờ / kết thúc hiện trường', async () => {
  const err = { code: '55006', message: 'Biên bản đang nhập ở hiện trường' };
  let { ctx } = setup({ equipment: [] }, { rpcError: err });
  await assert.rejects(ctx.DB.saveField(pack('FAKE-020'), { v: {}, cfg: {} }, 'draft'), /đã có biên bản cùng ngày đang nhập ở hiện trường.*Mở xem ở văn phòng/);
  ({ ctx } = setup({ equipment: [] }, { rpcError: err }));
  await assert.rejects(ctx.DB.saveField(pack('FAKE-021'), { v: {}, cfg: {}, db: { sessionId: 'ts-9' } }, 'draft'), /Kết thúc hiện trường và lấy số về/);
});
