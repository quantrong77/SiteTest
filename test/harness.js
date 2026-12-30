// Nạp các mô-đun trình duyệt (IIFE gán vào window) vào một ngữ cảnh vm của Node để test,
// không cần trình duyệt và không thêm thư viện. Mỗi lần gọi load() cho một ngữ cảnh mới, sạch.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
// npm run test:min: chạy test trên mã đã nén giống bản build (tools/legacy-min.cjs)
const MIN = process.env.TEST_MINIFIED === '1' ? require('../tools/legacy-min.cjs').minifyClassic : null;
const source = (file, f) => { const code = fs.readFileSync(file, 'utf8'); return MIN ? MIN(f, code).code : code; };

function load(files, opts = {}) {
  const store = new Map(Object.entries(opts.localStorage || {}));
  const ctx = {
    console,
    TextDecoder,
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: k => store.delete(k),
    },
    URL, crypto: globalThis.crypto,
    document: { baseURI: 'http://localhost/', addEventListener() {} },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  // kho lưu cục bộ (lớp dữ liệu) nạp sẵn: mọi mô-đun đọc / ghi localStorage qua LocalStore
  const LS_MOD = 'js/data/local-store.js';
  // trạng thái chung (đang tải / rỗng / lỗi) nạp sẵn cho mô-đun giao diện, như thứ tự trong src/legacy-scripts.mjs
  const ST_MOD = 'js/ui/states.js';
  const IC_MOD = 'js/ui/icons.js'; // icon SVG (Icons.svg) — mô-đun giao diện dùng trong chuỗi HTML
  const TIP_MOD = 'js/ui/tip.js'; // Tip.icon / Tip.hint
  (files.some(f => !f.startsWith('js/domain/')) && !files.includes(LS_MOD) ? [LS_MOD, 'js/data/libs.js'] : [])
    .concat(files.some(f => f.startsWith('js/ui/')) && !files.includes(IC_MOD) ? [IC_MOD] : [])
    .concat(files.some(f => f.startsWith('js/ui/')) && !files.includes(TIP_MOD) ? [TIP_MOD] : [])
    .concat(files.some(f => f.startsWith('js/ui/')) && !files.includes(ST_MOD) ? [ST_MOD] : []).concat(files).forEach(f => {
    const file = path.join(ROOT, f);
    vm.runInContext(source(file, f), ctx, { filename: file });
  });
  return ctx;
}

// Lớp nghiệp vụ (giống thứ tự nạp trong index.html) + bộ đọc máy đo CPC 100, Haefely 2293, Megger MRCT; không nạp giao diện và Supabase
const DOMAIN = ['js/domain/common.js', 'js/domain/qd1901.js', 'js/domain/criteria.js', 'js/domain/maker-criteria.js', 'js/domain/test-items.js', 'js/domain/trend-inline.js', 'js/domain/trend-forecast.js', 'js/domain/readiness.js', 'js/domain/finding-kind.js', 'js/domain/compare.js', 'js/domain/site-report.js', 'js/domain/bushing-hitachi.js', 'js/domain/bushing-k.js',
  'js/domain/equipment-types.js', 'js/domain/report.js', 'js/domain/records.js', 'js/domain/session-save.js', 'js/domain/abnormal-stats.js', 'js/domain/dga-bridge.js', 'js/domain/oltc-wave.js', 'js/domain/edit-history.js', 'js/domain/appendix.js',
  'js/domain/vn-number.js', 'js/domain/field-entry.js', 'js/domain/grid-view.js', 'js/domain/final-check.js', 'js/domain/field-sheet.js', 'js/domain/dfr.js', 'js/domain/dfr-winding.js', 'js/domain/library.js', 'js/domain/blocks/ct-core.js', 'js/domain/blocks/report-blocks.js', 'js/domain/blocks/import-common.js', 'js/domain/blocks/type-common.js', 'js/domain/blocks/mineru-pages.js', 'js/domain/blocks/mineru-blocks.js', 'js/domain/types/mba/factory.js', 'js/domain/types/mba/schema.js', 'js/domain/types/mba/model3d-map.js', 'js/domain/types/mba/tap-range.js', 'js/domain/types/mba/evaluate.js',
  'js/domain/types/mba/to-rows.js', 'js/domain/types/mba/phase-fill.js', 'js/domain/types/mba/bct-appendix.js', 'js/domain/types/mba/report.js', 'js/domain/types/mba/qltn.js', 'js/domain/types/mba/import-2293.js', 'js/domain/types/mba/import-ir-xlsx.js', 'js/domain/types/mba/import-sc-xlsx.js', 'js/domain/types/mba/nameplate.js',
  'js/domain/types/mba/import-report.js', 'js/domain/types/mba/guide.js', 'js/domain/types/mba/index.js', 'js/domain/types/mba/import-report-pdf.js', 'js/domain/types/mba/import-report-scan.js'];
const CORE = ['js/vendor/xlsx.full.min.js'].concat(DOMAIN, ['js/data/instruments/cpc100.js', 'js/data/instruments/wa2293.js', 'js/data/instruments/mrct.js', 'js/data/instruments/dirana.js', 'js/data/instruments/dirana-xlsx.js', 'js/data/instruments/ir-xlsx.js']);

// Gói Biến dòng điện (GĐ 1): nạp riêng (load(CORE.concat(TI))) — các test lõi khác dùng loại 'TI' giả
const TI = ['js/domain/types/ti/schema.js', 'js/domain/types/ti/evaluate.js', 'js/domain/types/ti/to-rows.js', 'js/domain/types/ti/report.js', 'js/domain/types/ti/import-report.js', 'js/domain/types/ti/import-cpc.js', 'js/domain/types/ti/import-mrct.js', 'js/domain/types/ti/qltn.js', 'js/domain/types/ti/index.js'];
// Gói Biến điện áp kiểu tụ (GĐ 2): nạp riêng (load(CORE.concat(TU)))
const TU = ['js/domain/types/tu/schema.js', 'js/domain/types/tu/evaluate.js', 'js/domain/types/tu/to-rows.js', 'js/domain/types/tu/report.js', 'js/domain/types/tu/import-report.js', 'js/data/instruments/doble-m4000.js', 'js/domain/types/tu/import-m4000.js', 'js/domain/types/tu/qltn.js', 'js/domain/types/tu/index.js'];
// Gói Kháng điện dầu (GĐ 3): nạp riêng (load(CORE.concat(KH)))
const KH = ['js/domain/types/kh/schema.js', 'js/domain/types/kh/evaluate.js', 'js/domain/types/kh/to-rows.js', 'js/domain/types/kh/report.js', 'js/domain/types/kh/import-report.js', 'js/domain/types/kh/qltn.js', 'js/domain/types/kh/index.js'];
// Gói Máy cắt SF6 (GĐ 4): nạp riêng (load(CORE.concat(MC)))
const MC = ['js/domain/types/mc/schema.js', 'js/domain/types/mc/evaluate.js', 'js/domain/types/mc/to-rows.js', 'js/domain/types/mc/report.js', 'js/domain/types/mc/import-report.js', 'js/data/instruments/tm1800.js', 'js/domain/types/mc/import-tm1800.js', 'js/domain/types/mc/qltn.js', 'js/domain/types/mc/index.js'];
// Gói Dao cách ly (GĐ 5), Chống sét van (GĐ 6): nạp riêng (load(CORE.concat(DCL)), load(CORE.concat(CSV)))
const DCL = ['js/domain/types/dcl/schema.js', 'js/domain/types/dcl/evaluate.js', 'js/domain/types/dcl/to-rows.js', 'js/domain/types/dcl/report.js', 'js/domain/types/dcl/import-report.js', 'js/domain/types/dcl/index.js'];
const CSV = ['js/domain/types/csv/schema.js', 'js/domain/types/csv/evaluate.js', 'js/domain/types/csv/to-rows.js', 'js/domain/types/csv/report.js', 'js/domain/types/csv/import-report.js', 'js/domain/types/csv/index.js'];
// Gói Kháng điện khô (kháng trung tính, kháng hạn dòng — QĐ 1901 Điều 16): nạp riêng (load(CORE.concat(KK)))
const KK = ['js/domain/types/kk/schema.js', 'js/domain/types/kk/evaluate.js', 'js/domain/types/kk/to-rows.js', 'js/domain/types/kk/report.js', 'js/domain/types/kk/import-report.js', 'js/domain/types/kk/index.js'];
module.exports = { load, CORE, DOMAIN, ROOT, TI, TU, KH, MC, DCL, CSV, KK };
