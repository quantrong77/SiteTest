'use strict';
// Hàng chờ gửi từng ô của nhập hiện trường trên điện thoại (js/domain/field-sync.js)
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./harness.js');

const ctx = h.load(['js/domain/field-sync.js']);
const F = ctx.FieldSync;
const J = x => JSON.parse(JSON.stringify(x));
let n = 0;
const cid = () => 'c' + (++n);

const st = (v, skip) => ({ v, cfg: { skip: skip || {} } });
// sửa biên bản trên máy rồi đưa phần khác vào hàng chờ (giống lớp giao diện làm sau mỗi lần lưu tạm)
const edit = (S, cur) => F.enqueue(S, F.diff(S.base, F.snapshot(cur)).edits, cid);

test('ảnh dữ liệu: bỏ ô trống, hạng mục bỏ tích ghi skip', () => {
  assert.deepEqual(J(F.snapshot(st({ 'ir.A': '1200', b: '  ', c: null, d: 0 }, { oltc: true, x: false }))),
    { 'v:ir.A': '1200', 'v:d': '0', 'skip:oltc': '1' });
});

test('so ảnh: ô mới, ô sửa, ô xóa; khóa lạ không gửi', () => {
  const r = F.diff({ 'v:a': '1', 'v:b': '2' }, { 'v:a': '1', 'v:b': '3', 'v:c': '4', 'v:bad key': 'x' });
  assert.deepEqual(J(r.edits), [{ k: 'v:b', old: '2', val: '3' }, { k: 'v:c', old: '', val: '4' }]);
  assert.deepEqual(J(r.bad), ['v:bad key']);
  assert.deepEqual(J(F.diff({ 'v:a': '1' }, {}).edits), [{ k: 'v:a', old: '1', val: '' }]);
});

test('hàng chờ: gộp lượt chưa gửi, sửa về như cũ thì bỏ, lượt đã gửi thì thêm lượt mới', () => {
  const S = F.create('s1', 3, st({ a: '1' }));
  edit(S, st({ a: '2' }));
  edit(S, st({ a: '5' }));
  assert.deepEqual(J(S.queue.map(q => [q.k, q.old, q.val])), [['v:a', '1', '5']]);
  edit(S, st({ a: '1' }));
  assert.equal(S.queue.length, 0, 'sửa về số cũ: không gửi gì');

  edit(S, st({ a: '7' }));
  const sent = F.batch(S);
  assert.deepEqual(J(sent), [{ cid: S.queue[0].cid, k: 'v:a', old: '1', val: '7' }]);
  edit(S, st({ a: '8' }));
  assert.deepEqual(J(S.queue.map(q => [q.old, q.val])), [['1', '7'], ['7', '8']], 'lượt đã gửi giữ nguyên mã, lượt sau nối tiếp');
});

test('kết quả gửi: bỏ ô đã ghi, ô xung đột ra danh sách xung đột, ô lỗi ra danh sách lỗi', () => {
  const S = F.create('s1', 0, st({ a: '1', b: '1' }));
  edit(S, st({ a: '2', b: '2', c: '9' }));
  const sent = F.batch(S);
  const byK = k => sent.find(x => x.k === k).cid;
  F.afterPush(S, { ok: true, rev: 5, applied: [byK('v:a')], conflicts: [{ cid: byK('v:b'), k: 'v:b', cur: '3', val: '2', by: 'Người B', at: 't' }], errors: [{ cid: byK('v:c'), k: 'v:c', message: 'Ô không hợp lệ' }] });
  assert.equal(S.queue.length, 0);
  assert.deepEqual(J(S.conflicts), [{ k: 'v:b', cur: '3', val: '2', by: 'Người B', at: 't' }]);
  assert.equal(S.errors.length, 1);
  assert.equal(F.state(S), 'conflict');
  assert.equal(S.rev, 0, 'không nhảy phiên bản khi gửi: phải lấy số người khác về trước');
});

test('mất sóng: gửi lại cùng mã; CSDL từ chối cả biên bản thì giữ hàng chờ, ngừng gửi', () => {
  const S = F.create('s1', 0, st({}));
  edit(S, st({ a: '1' }));
  const a = F.batch(S), b = F.batch(S);
  assert.equal(a[0].cid, b[0].cid);
  F.afterPush(S, { ok: false, code: 'CLOSED', message: 'đã báo xong' });
  assert.equal(S.queue.length, 1);
  assert.equal(F.state(S), 'stop');
  assert.deepEqual(J(F.batch(S)), []);
});

test('lấy số: ghi ô người khác nhập, bỏ qua ô máy này đang chờ gửi hoặc xung đột', () => {
  const S = F.create('s1', 4, st({ a: '1', b: '1', c: '1' }));
  edit(S, st({ a: '2', b: '1', c: '1' }));
  S.conflicts.push({ k: 'v:c', cur: '5', val: '6' });
  const r = F.afterPull(S, { ok: true, full: false, rev: 9, phase: 'open', status: 'draft', changes: [
    { k: 'v:a', val: '3', by: 'B' }, { k: 'v:b', val: '4', by: 'B' }, { k: 'v:c', val: '7' }, { k: 'skip:oltc', val: '1' }, { k: 'v:d', val: '' },
  ] });
  assert.equal(r.full, false);
  assert.deepEqual(J(r.apply.map(x => [x.k, x.val])), [['v:b', '4'], ['skip:oltc', '1']]);
  assert.equal(S.rev, 9);
  assert.equal(S.base['v:b'], '4');
  const again = F.afterPull(S, { ok: true, full: false, rev: 9, phase: 'open', changes: [{ k: 'v:b', val: '4' }] });
  assert.deepEqual(J(again.apply), [], 'đã có rồi thì không ghi lại');
});

test('lấy cả biên bản (văn phòng mở lại): giữ số máy này chưa gửi đè lên', () => {
  const S = F.create('s1', 4, st({ a: '1' }));
  edit(S, st({ a: '2' }));
  const r = F.afterPull(S, { ok: true, full: true, rev: 12, phase: 'open', status: 'draft', app_state: { type: 'MBA', v: { a: '1', b: '9' }, cfg: { skip: { x: true } } } });
  assert.equal(r.full, true);
  assert.deepEqual(J(r.state.v), { a: '2', b: '9' });
  assert.deepEqual(J(r.state.cfg.skip), { x: true });
  assert.equal(S.rev, 12);
  assert.deepEqual(J(F.diff(S.base, F.snapshot(r.state)).edits), [], 'base khớp biên bản vừa mở');
});

test('xung đột: giữ số của tôi (gửi ghi đè) hoặc nhận số trên CSDL', () => {
  const S = F.create('s1', 0, st({}));
  S.conflicts.push({ k: 'v:a', cur: '5', val: '6', by: 'B' }, { k: 'v:b', cur: '', val: '1' });
  assert.equal(F.resolve(S, 'v:a', 'mine', cid), null);
  assert.deepEqual(J(S.queue.map(q => [q.k, q.old, q.val, q.force])), [['v:a', '5', '6', true]]);
  assert.deepEqual(J(F.resolve(S, 'v:b', 'theirs', cid)), { k: 'v:b', val: '' });
  assert.equal(S.conflicts.length, 0);
  // sửa lại ô đang xung đột: vẫn phải chọn
  S.conflicts.push({ k: 'v:c', cur: '5', val: '6' });
  edit(S, st({ c: '8' }));
  assert.equal(S.conflicts[0].val, '8');
  assert.ok(!S.queue.some(q => q.k === 'v:c'));
});

test('ghi ô vào biên bản và điều kiện báo xong', () => {
  const s = st({ a: '1' });
  F.setIn(s, 'v:a', ''); F.setIn(s, 'v:b', '2'); F.setIn(s, 'skip:oltc', '1');
  assert.deepEqual(J(s), { v: { b: '2' }, cfg: { skip: { oltc: true } } });
  F.setIn(s, 'skip:oltc', '');
  assert.deepEqual(J(s.cfg.skip), {});

  const S = F.create('s1', 0, st({}));
  S.phase = 'open';
  assert.equal(F.finishBlock(S), '');
  edit(S, st({ a: '1' }));
  assert.match(F.finishBlock(S), /1 ô chưa gửi/);
  S.queue = []; S.conflicts.push({ k: 'v:a', cur: '1', val: '2' });
  assert.match(F.finishBlock(S), /xung đột/);
});

test('ảnh / file hiện trường: đường dẫn field/<mã biên bản>/…, tên không dấu, loại theo kiểu file; còn file chưa gửi thì chưa báo xong', () => {
  const sid = '00000000-0000-4000-8000-000000000001';
  assert.equal(F.filePath(sid, 'Ảnh sứ pha A (1).JPG', new Date(2026, 11, 23, 9, 5, 7), 'ab-12'), `field/${sid}/20261223-090507_ab-12_Anh_su_pha_A_1.JPG`);
  assert.equal(F.fileName('../../etc/passwd'), 'etc_passwd');
  assert.equal(F.fileName(''), 'file');
  assert.ok(F.fileName('x'.repeat(300) + '.arc').length <= 92);
  assert.equal(F.fileKind('image/jpeg'), 'PHOTO');
  assert.equal(F.fileKind('application/octet-stream'), 'OTHER');
  const S = F.create('s1', 0, st({}));
  S.phase = 'open';
  S.files.push({ id: 'f1' });
  assert.match(F.finishBlock(S), /1 ảnh \/ file/);
});

test('ô đang xung đột mà người khác sửa tiếp: hiện số mới nhất trên CSDL; trùng số của tôi thì hết xung đột', () => {
  const S = F.create('s', 1, { v: { a: '1' } });
  S.conflicts = [{ k: 'v:a', cur: '2', val: '3', by: 'X', at: '' }];
  F.afterPull(S, { ok: true, rev: 2, phase: 'open', changes: [{ k: 'v:a', val: '4', by: 'Y' }] });
  assert.deepEqual([S.conflicts[0].cur, S.conflicts[0].val, S.conflicts[0].by], ['4', '3', 'Y']);
  F.afterPull(S, { ok: true, full: true, rev: 3, phase: 'open', app_state: { v: { a: '5' } } });
  assert.equal(S.conflicts[0].cur, '5');
  F.afterPull(S, { ok: true, rev: 4, phase: 'open', changes: [{ k: 'v:a', val: '3' }] });
  assert.equal(S.conflicts.length, 0);
});

test('cấu hình thiết bị: gửi theo khóa cfg khi CSDL nhận được; CSDL cũ thì giữ lại, không mất', () => {
  const doc = { v: {}, cfg: { oltcWinding: 'HV', bctCores: { mv: 4, hv: 4 }, pir: '', skip: { oltc: true }, bayId: 'b', pickSub: 's', template: 'custom' } };
  assert.deepEqual(J(F.snapshot(doc)), { 'skip:oltc': '1', 'cfg:oltcWinding': '"HV"', 'cfg:bctCores': '{"hv":4,"mv":4}', 'cfg:pir': '""' });
  const S = F.create('s', 1, doc), take = () => { const d = F.capture(S, F.snapshot(doc)); F.enqueue(S, d.edits, cid); return d; };
  doc.cfg.oltcWinding = 'MV'; doc.v.a = '1';
  take();
  assert.deepEqual(J(S.queue.map(q => q.k)), ['v:a'], 'CSDL cũ: chỉ gửi ô số liệu');
  assert.deepEqual(J(S.hold), { 'cfg:oltcWinding': { old: '"HV"', val: '"MV"' } });
  // mở lại phiếu (lấy cả biên bản): cấu hình chưa gửi vẫn giữ và vẫn tính là đã đổi
  const r = F.afterPull(S, { ok: true, full: true, rev: 1, phase: 'open', status: 'draft', cfg: true, app_state: { v: {}, cfg: { oltcWinding: 'HV', bctCores: { hv: 4, mv: 4 } } } });
  assert.equal(r.state.cfg.oltcWinding, 'MV');
  F.rebase(S, F.snapshot(r.state));
  // CSDL đã cập nhật: tự gửi
  F.enqueue(S, F.capture(S, F.snapshot(r.state)).edits, cid);
  assert.ok(S.queue.some(q => q.k === 'cfg:oltcWinding' && q.old === '"HV"' && q.val === '"MV"'));
  assert.deepEqual(J(S.hold), {});
});

test('cấu hình từ máy khác: ghi vào biên bản; jsonb đổi thứ tự khóa không tính là khác; phiên cũ không gửi cả loạt', () => {
  const S = F.create('s', 1, { v: {}, cfg: { bctCores: { hv: 4, mv: 4 }, taps: ['1', '2'] } });
  const r = F.afterPull(S, { ok: true, cfg: true, rev: 2, phase: 'open', changes: [{ k: 'cfg:bctCores', val: '{"mv": 4, "hv": 4}' }, { k: 'cfg:taps', val: '["1", "2", "3"]' }] });
  assert.deepEqual(J(r.apply.map(x => x.k)), ['cfg:taps']);
  const doc = { v: {}, cfg: { bctCores: { hv: 4, mv: 4 }, taps: ['1', '2'] } };
  F.setIn(doc, 'cfg:taps', r.apply[0].val);
  assert.deepEqual(J(doc.cfg.taps), ['1', '2', '3']);
  assert.equal(F.capture(S, F.snapshot(doc)).edits.length, 0);
  const old = F.create('s', 1, { v: { a: '1' }, cfg: {} });
  delete old.cb; delete old.hold; old.cfg = true;
  assert.equal(F.capture(old, F.snapshot({ v: { a: '1' }, cfg: { hvMeas: 'SER' } })).edits.length, 0);
});
