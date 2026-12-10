// Số chế tạo khi nhập BBTN cũ: chỉ cần đúng trình tự ký tự, không phân biệt khoảng trắng (Common.serialKey).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');

test('Số chế tạo: so đúng trình tự ký tự, không phân biệt khoảng trắng, hoa thường', () => {
  const { Common } = load(CORE);
  assert.equal(Common.serialKey(' 12 34\u00a0567 '), '1234567');
  assert.ok(Common.sameSerial('SN 12-345', 'sn12-345'));
  assert.ok(!Common.sameSerial('12345', '12354'), 'khác trình tự');
  assert.ok(!Common.sameSerial('', ' '), 'trống không coi là trùng');
});
