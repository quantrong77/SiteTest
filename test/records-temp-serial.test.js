// Máy tạo trước trong danh mục (số chế tạo tạm "TAM-…"): bản NHÁP lưu được khi ô số chế tạo còn trống
// (văn phòng giao phiếu, hiện trường nhập số thật sau); bản chốt vẫn cần số thật. Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./harness');

function setup() {
  const ctx = load(['js/domain/common.js', 'js/domain/records.js']);
  const seen = [];
  // loại thiết bị giả: như to-rows thật — thiếu số chế tạo pha A thì báo lỗi
  ctx.EquipmentTypes = {
    codeOf: () => 'MC',
    get: () => ({ toRows: { fieldRows: st => {
      const s = String(st.v['meta.serial'] || '').trim();
      if (!s) throw new Error('Chưa nhập số chế tạo máy cắt (thông tin chung)');
      return { refs: [{ key: `MC|${s}`, class_code: 'MC', serial_no: s }], mainRef: `MC|${s}`, rows: [], session: { test_date: '2026-12-22' }, sn: [s, st.v['meta.serialB'], st.cfg.ps && st.cfg.ps.B] };
    } } }),
  };
  ctx.Records.setRepo({ saveField: async (pack, state, status) => { seen.push({ pack, state, status }); return { ok: true }; } });
  return { ctx, seen };
}

const draftState = () => ({ type: 'MC', v: { 'meta.serial': '', 'meta.site': 'MC 900' }, cfg: { bayId: 'bay-x', eqClaim: { '': 'eq-t1' }, eqTempSn: { 'meta.serial': 'TAM-FAKE01' } } });

test('lưu nháp: ô số chế tạo trống → dựng dòng theo số tạm, app_state vẫn để trống cho hiện trường nhập', async () => {
  const { ctx, seen } = setup();
  const st = draftState();
  await ctx.Records.saveField(st, { findings: [] }, {}, 'draft');
  assert.strictEqual(seen.length, 1);
  assert.strictEqual(seen[0].pack.refs[0].serial_no, 'TAM-FAKE01');
  assert.strictEqual(seen[0].state.v['meta.serial'], '', 'biên bản lưu kèm không bị điền số tạm');
  assert.strictEqual(st.v['meta.serial'], '', 'không sửa biên bản đang mở');
});

test('đã nhập số thật → dùng số thật (CSDL nhận máy tạm qua eqClaim)', async () => {
  const { ctx, seen } = setup();
  const st = draftState();
  st.v['meta.serial'] = 'FAKE-REAL-1';
  await ctx.Records.saveField(st, { findings: [] }, {}, 'draft');
  assert.strictEqual(seen[0].pack.refs[0].serial_no, 'FAKE-REAL-1');
});

test('chốt khi chưa có số thật: báo rõ, không lưu', async () => {
  const { ctx, seen } = setup();
  await assert.rejects(ctx.Records.saveField(draftState(), { findings: [] }, {}, 'final'), /lưu nháp được, nhập số thật trước khi chốt/);
  assert.strictEqual(seen.length, 0);
});

test('không có máy tạm: vẫn báo thiếu số chế tạo như cũ', async () => {
  const { ctx } = setup();
  const st = { type: 'MC', v: { 'meta.serial': '' }, cfg: {} };
  await assert.rejects(ctx.Records.saveField(st, { findings: [] }, {}, 'draft'), /^Error: Chưa nhập số chế tạo máy cắt \(thông tin chung\)$/);
});

test('withTempSerials: điền ô từng pha và số chế tạo tổ máy một pha (ps), giữ ô đã nhập', () => {
  const { ctx } = setup();
  const st = { v: { 'meta.serial': 'FAKE-A', 'meta.serialB': '' }, cfg: { ps: { A: 'FAKE-A', B: '' }, eqTempSn: { 'meta.serial': 'TAM-A', 'meta.serialB': 'TAM-B', 'ps.B': 'TAM-B', 'ps.C': 'TAM-C', 'meta.serialC': 'FAKE-NOT-TEMP' } } };
  const out = ctx.Records.withTempSerials(st);
  assert.strictEqual(out.v['meta.serial'], 'FAKE-A');
  assert.strictEqual(out.v['meta.serialB'], 'TAM-B');
  assert.strictEqual(out.v['meta.serialC'], undefined, 'chỉ dùng số dạng TAM-');
  assert.strictEqual(out.cfg.ps.B, 'TAM-B');
  assert.strictEqual(out.cfg.ps.C, 'TAM-C');
  assert.strictEqual(st.v['meta.serialB'], '', 'không sửa bản gốc');
  assert.strictEqual(ctx.Records.withTempSerials({ v: {}, cfg: {} }).v !== undefined, true);
});
