'use strict';
// R một chiều cuộn cao áp: lần đo chỉ có cuộn nối tiếp (SER) hoặc chỉ nối tiếp + chung (HV) → tính kiểu còn lại để so xu hướng
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, DOMAIN } = require('./harness');
const plain = x => JSON.parse(JSON.stringify(x));
const row = (o) => Object.assign({ item: 'DCR', param: 'R', phase: 'A', tap: '', cmp_basis: 'norm', norm_temp_c: 75, serial_no: 'SN-GIA' }, o);

test('xuất xưởng chỉ có cuộn nối tiếp + cuộn chung → tính SER + COM; lần sau đo A-N so được với xuất xưởng', () => {
  const { TrendInline } = load(DOMAIN);
  const fat = { session_id: 'f1', kind: 'FAT', test_date: '2019-01-10' };
  const hist = [row(Object.assign({ config: 'SER', tap: '1', value_cmp: 200 }, fat)), row(Object.assign({ config: 'SER', tap: '9A', value_cmp: 180 }, fat)),
    row(Object.assign({ config: 'COM', value_cmp: 100 }, fat))];
  const all = TrendInline.expand(hist);
  const hv = all.filter(r => r.config === 'HV').map(r => [r.tap, r.value_cmp, r.derived]);
  assert.deepEqual(plain(hv), [['1', 300, 'SER + COM'], ['9A', 280, 'SER + COM']]);
  // lần đo hiện trường A-N (HV) nấc 1 = 303 → lệch +1 % so với xuất xưởng
  const s = TrendInline.series(all, { item: 'DCR', param: 'R', config: 'HV', phase: 'A', tap: '1', serial_no: 'SN-GIA', value_cmp: 303, cmp_basis: 'norm' });
  assert.equal(s.base.kind, 'FAT'); assert.equal(s.fromBase, 1);
  // gọi lại: không nhân đôi
  assert.equal(TrendInline.expand(all).filter(r => r.config === 'HV').length, 2);
});

test('lần trước đo A-N (HV) và cuộn chung Am-N (MV) → tính SER; lần sau đo A-Am so được', () => {
  const { TrendInline } = load(DOMAIN);
  const sat = { session_id: 's1', kind: 'SAT', test_date: '2020-05-01' };
  const hist = [row(Object.assign({ config: 'HV', tap: '1', value_cmp: 300 }, sat)), row(Object.assign({ config: 'MV', value_cmp: 100 }, sat))];
  const ser = TrendInline.expand(hist).filter(r => r.config === 'SER');
  assert.equal(ser.length, 1); assert.equal(ser[0].value_cmp, 200); assert.equal(ser[0].value_norm, 200);
  const s = TrendInline.series(TrendInline.expand(hist), { item: 'DCR', param: 'R', config: 'SER', phase: 'A', tap: '1', serial_no: 'SN-GIA', value_cmp: 202, cmp_basis: 'norm' });
  assert.equal(s.fromBase, 1);
});

test('không tính khi khác lần đo, khác pha hoặc khác nhiệt độ quy đổi; đã có cả hai kiểu thì giữ nguyên', () => {
  const { TrendInline } = load(DOMAIN);
  const a = { session_id: 'x', test_date: '2021-01-01', kind: 'PER' };
  const none = [row(Object.assign({ config: 'SER', tap: '1', value_cmp: 200 }, a)), row({ session_id: 'y', config: 'COM', value_cmp: 100 }),
    row(Object.assign({ config: 'COM', phase: 'B', value_cmp: 100 }, a))];
  assert.equal(TrendInline.expand(none).length, none.length);
  const diffT = [row(Object.assign({ config: 'SER', tap: '1', value_cmp: 200 }, a)), row(Object.assign({ config: 'COM', value_cmp: 100, norm_temp_c: 20 }, a))];
  assert.equal(TrendInline.expand(diffT).length, 2);
  const both = [row(Object.assign({ config: 'SER', tap: '1', value_cmp: 200 }, a)), row(Object.assign({ config: 'HV', tap: '1', value_cmp: 301 }, a)), row(Object.assign({ config: 'COM', value_cmp: 100 }, a))];
  assert.equal(TrendInline.expand(both).length, 3);
});
