// Danh mục thiết bị: quyền thêm / sửa / xóa theo vai trò tài khoản (giao diện; CSDL vẫn kiểm bằng RLS)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

test('danh mục: xem mọi tài khoản đã đăng nhập; Nhập liệu thêm + sửa; Quản trị thêm, sửa, xóa', () => {
  const ctx = load(['js/ui/catalog-ui.js']);
  const p = (role, user = true) => JSON.parse(JSON.stringify(ctx.Catalog.perm(role, user)));
  assert.deepEqual(p('admin'), { r: true, c: true, u: true, d: true });
  assert.deepEqual(p('editor'), { r: true, c: true, u: true, d: false });
  assert.deepEqual(p('viewer'), { r: true, c: false, u: false, d: false });
  assert.deepEqual(p('none'), { r: true, c: false, u: false, d: false });
  assert.deepEqual(p('admin', false), { r: false, c: false, u: false, d: false }, 'chưa đăng nhập: không quyền gì');
});
