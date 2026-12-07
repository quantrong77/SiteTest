// @ts-check
// Phân loại dòng đánh giá (C105): bước 6 "Đánh giá theo tiêu chuẩn" (ngưỡng cứng QĐ 1901 / nhà chế tạo / so với XX)
// và bước 7 "Đánh giá xu hướng" (so với giá trị khởi đầu / lần trước, vd R60@20 giảm > 30 %). Chỉ phân loại để hiển thị:
// không đổi trạng thái, không đổi res.sec (trạng thái hạng mục vẫn gộp cả hai loại như BBTN).
(function () {
  'use strict';
  /** @typedef {{ trend?: boolean, status?: string, sec?: string }} Finding */

  /** @param {Finding} f @returns {'trend' | 'standard'} */
  const kindOf = f => (f && f.trend ? 'trend' : 'standard');

  /** @param {Finding[]} findings @returns {{ standard: Finding[], trend: Finding[] }} */
  function split(findings) {
    /** @type {{ standard: Finding[], trend: Finding[] }} */
    const out = { standard: [], trend: [] };
    (findings || []).forEach(f => out[kindOf(f)].push(f));
    return out;
  }

  /** Đếm theo trạng thái
   * @param {Finding[]} list @returns {Record<string, number>} */
  function counts(list) {
    /** @type {Record<string, number>} */
    const c = { pass: 0, warn: 0, fail: 0, missing: 0, info: 0 };
    (list || []).forEach(f => { if (f.status && f.status in c) c[f.status]++; });
    return c;
  }

  window.FindingKind = { kindOf, split, counts };
})();
