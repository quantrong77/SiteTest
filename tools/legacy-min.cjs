// Nén một mô-đun cổ điển (một IIFE gán window.*) cho bản build. Dùng chung cho tools/legacy-bundle.mjs và cho
// test/harness.js khi chạy `npm run test:min` (TEST_MINIFIED=1): toàn bộ test chạy trên đúng mã đã nén.
// mangle chỉ đổi tên biến cục bộ (toplevel: false), không đụng tên toàn cục; module: false = mã script, không phải ESM.
'use strict';
const { minifySync } = require('vite');

function minifyClassic(file, code) {
  const r = minifySync(file, code, { compress: true, mangle: { toplevel: false }, module: false, sourcemap: true });
  if (r.errors && r.errors.length) throw new Error(`Nén ${file} lỗi: ${r.errors.map(e => e.message).join('; ')}`);
  return r; // { code, map }
}

module.exports = { minifyClassic };
