// @ts-check
// Bảng đối chiếu số liệu (C105, bước 5): mỗi đại lượng đo lần này cạnh giá trị xuất xưởng (XX), mốc khởi đầu và lần trước,
// kèm % lệch. Dùng cùng cách ghép chuỗi với xu hướng (TrendInline.series: cùng thiết bị, hạng mục, đại lượng, sơ đồ, pha, nấc;
// cùng cơ sở quy đổi) để số trên bảng khớp ô xu hướng. Chỉ hiển thị: trạng thái Đạt / Không đạt lấy từ dòng đánh giá (row.status).
// Số liệu xuất xưởng trong file trên máy (chưa lưu CSDL) chỉ điền cột Xuất xưởng khi CSDL chưa có lần FAT của máy đó — không đưa vào
// chuỗi tính mốc khởi đầu / lần trước / cờ xu hướng, để khớp dòng xu hướng của bước 6–7 (Evaluate chỉ dùng lịch sử CSDL).
(function () {
  'use strict';

  /**
   * @typedef {{ item: string, param: string, config?: string, phase?: string, tap?: string, value?: number | null, value_norm?: number | null,
   *   norm_temp_c?: number | null, unit?: string | null, status?: string | null, key?: string, eq?: string }} CurRow
   * @typedef {{ serial_no?: string, item: string, param: string, config?: string, phase?: string, tap?: string, value_cmp?: number | null,
   *   cmp_basis?: string, kind?: string, test_date?: string, session_id?: string, baseline_reset?: string | null, src?: string }} HistRow
   * @typedef {{ serial: string, rows: CurRow[], session: { test_date?: string | null } }} FactorySession
   * @typedef {{ value: number, kind: string, date: string, src: string }} Point
   * @typedef {{ key: string, serial: string, item: string, param: string, config: string, phase: string, tap: string, unit: string,
   *   basis: string, normT: number | null, cur: number, status: string, xx: Point | null, base: Point | null, previous: Point | null,
   *   fromXX: number | null, fromBase: number | null, fromPrevious: number | null, trendWarn: boolean, n: number }} CompareRow
   */

  const num = (/** @type {unknown} */ x) => (x === null || x === undefined || x === '' ? NaN : Number(x));
  const fin = (/** @type {unknown} */ x) => Number.isFinite(num(x));
  /** @param {HistRow | null | undefined} r @returns {Point | null} */
  const point = r => (r ? { value: num(r.value_cmp), kind: String(r.kind || ''), date: String(r.test_date || ''), src: r.src === 'file' ? 'file' : 'db' } : null);

  /** Số liệu xuất xưởng của file trên máy → dạng dòng lịch sử (lần FAT)
   * @param {FactorySession[]} factory @returns {HistRow[]} */
  function factoryHistory(factory) {
    /** @type {HistRow[]} */
    const out = [];
    (factory || []).forEach(f => (f.rows || []).forEach(r => {
      const norm = fin(r.value_norm), v = norm ? r.value_norm : r.value;
      if (!fin(v)) return;
      out.push({ serial_no: f.serial, item: r.item, param: r.param, config: r.config || '', phase: r.phase || '', tap: r.tap || '',
        value_cmp: Number(v), cmp_basis: norm ? 'norm' : 'raw', kind: 'FAT', test_date: String((f.session && f.session.test_date) || ''),
        session_id: `fx:${f.serial}`, src: 'file' });
    }));
    return out;
  }

  /**
   * @param {{ rows: CurRow[], serialOf: (eq: string | undefined) => string, history: HistRow[], factory?: FactorySession[],
   *   testDate?: string, sessionId?: string, limits?: Record<string, number> }} x
   * @returns {CompareRow[]}
   */
  function table(x) {
    // @ts-ignore — mô-đun cổ điển gắn window
    const TI = window.TrendInline;
    const hist = (x.history || []).slice();
    const fatIn = new Set(hist.filter(r => r.kind === 'FAT').map(r => String(r.serial_no || '').trim()));
    const fileFat = factoryHistory((x.factory || []).filter(f => !fatIn.has(String(f.serial || '').trim())));
    /** @type {CompareRow[]} */
    const out = [];
    (x.rows || []).forEach(r => {
      const norm = fin(r.value_norm), cur = norm ? num(r.value_norm) : num(r.value);
      if (!Number.isFinite(cur)) return;
      const serial = String(x.serialOf(r.eq) || '');
      const target = { item: r.item, param: r.param, config: r.config || '', phase: r.phase || '', tap: r.tap || '', serial_no: serial,
        value_cmp: cur, cmp_basis: norm ? 'norm' : 'raw' };
      const s = TI.series(hist, target, { sessionId: x.sessionId, testDate: x.testDate });
      const fs = fileFat.length ? TI.series(fileFat, target, { testDate: x.testDate }) : null;
      const fat = (s ? s.history.filter((/** @type {HistRow} */ h) => h.kind === 'FAT').pop() : null) || (fs ? fs.history.filter((/** @type {HistRow} */ h) => h.kind === 'FAT').pop() : null);
      const fromXX = fat ? TI.pct(cur, num(fat.value_cmp)) : null;
      out.push({
        key: r.key || '', serial, item: r.item, param: r.param, config: target.config, phase: target.phase, tap: target.tap, unit: String(r.unit || ''),
        basis: target.cmp_basis, normT: norm && fin(r.norm_temp_c) ? Number(r.norm_temp_c) : null, cur, status: String(r.status || ''),
        xx: point(fat), base: s ? point(s.base) : null, previous: s ? point(s.previous) : null,
        fromXX: Number.isFinite(fromXX) ? fromXX : null,
        fromBase: s && Number.isFinite(s.fromBase) ? s.fromBase : null,
        fromPrevious: s && Number.isFinite(s.fromPrevious) ? s.fromPrevious : null,
        trendWarn: !!(s && TI.warn(target, s.fromBase, x.limits, s.fromPrevious)),
        n: s ? s.history.length : 0,
      });
    });
    return out;
  }

  window.Compare = { table, factoryHistory };
})();
