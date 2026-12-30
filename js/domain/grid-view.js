// @ts-check
// Bảng số liệu ở kiểu hiển thị gọn: nhận biết cột tính kèm theo cột đo (quy đổi 75 °C, độ lệch, độ lệch chung của hàng) và đọc
// lại độ lệch / giới hạn đã ghi trong dòng đánh giá để vẽ thanh. Không tự đặt ngưỡng, không đổi trạng thái đánh giá.
(function () {
  'use strict';
  /** @typedef {{ k: string, label?: string, calc?: boolean, auto?: boolean, r75?: boolean }} Col */
  /** @typedef {{ status: string, keys?: string[], meas?: string, dev?: string, limit?: string }} Finding */

  /** Cột kèm theo từng cột đo.
   * @param {{ cols: Col[] }} g
   * @returns {{ kind: Record<string, 'conv' | 'dev' | 'row'>, conv: Record<string, string>, dev: Record<string, string>, convLabel: string }} */
  function extras(g) {
    /** @type {{ kind: Record<string, 'conv' | 'dev' | 'row'>, conv: Record<string, string>, dev: Record<string, string>, convLabel: string }} */
    const out = { kind: {}, conv: {}, dev: {}, convLabel: '' };
    const by = new Map(g.cols.map(c => [c.k, c]));
    g.cols.forEach(c => {
      if (c.calc || c.auto) return;
      const conv = by.get(`r75${c.k}`), dev = by.get(`d${c.k}`) || by.get(`${c.k}e`);
      if (conv && conv.r75) {
        out.kind[conv.k] = 'conv'; out.conv[c.k] = conv.k;
        const m = /@\s*([\d.,]+ °C)/.exec(String(conv.label || '')); if (m) out.convLabel = m[1];
      }
      if (dev && (dev.calc || dev.auto || dev.k === `${c.k}e`)) { out.kind[dev.k] = 'dev'; out.dev[c.k] = dev.k; }
    });
    const row = by.get('dP');
    if (row && row.calc) out.kind.dP = 'row';
    return out;
  }

  /** @param {unknown} s */
  const pct = s => { const m = /^\s*([+-]?\d+(?:[.,]\d+)?)\s*(%?)\s*(?:$|\()/.exec(String(s === undefined || s === null ? '' : s)); return m ? { v: parseFloat(m[1].replace(',', '.')), unit: m[2] } : null; };
  /** Độ lệch và giới hạn hai phía đã ghi trong dòng đánh giá (vd "+2,33" / "±2% so với…", "1,19 %" / "≤ 2% (…)").
   * Giới hạn một phía ("≤ +30%", "giảm ≤ 30%", "≥ …") hoặc không phải phần trăm → null (không vẽ thanh).
   * @param {Finding} f @returns {{ val: number, lim: number } | null} */
  function ratio(f) {
    const L = /^\s*[±≤]\s*(\d+(?:[.,]\d+)?)\s*%/.exec(String(f.limit || ''));
    if (!L) return null;
    const d = f.dev ? pct(f.dev) : pct(f.meas);
    if (!d || !Number.isFinite(d.v) || (!f.dev && d.unit !== '%')) return null;
    const lim = parseFloat(L[1].replace(',', '.'));
    return lim > 0 ? { val: Math.abs(d.v), lim } : null;
  }
  /** Độ lệch kèm đơn vị: "+1,72" trong dòng đánh giá hiểu là phần trăm; đã có đơn vị thì giữ nguyên
   * @param {unknown} d @returns {string} */
  const devText = d => { const t = String(d === undefined || d === null ? '' : d).trim(); return /^[+-]?[\d.,]+$/.test(t) ? `${t} %` : t; };

  /** Dòng nặng nhất trong các dòng đánh giá @param {Finding[]} list @returns {Finding | null} */
  const worst = list => list.reduce((/** @type {Finding | null} */ a, f) => (!a || Common.RANK[f.status] > Common.RANK[a.status] ? f : a), null);

  /** Dòng dùng để vẽ thanh độ lệch của hàng: sát (hoặc vượt) giới hạn của chính nó nhất
   * @param {Finding[]} list @returns {{ f: Finding, val: number, lim: number } | null} */
  function tightest(list) {
    /** @type {{ f: Finding, val: number, lim: number } | null} */
    let best = null;
    list.forEach(f => { const r = ratio(f); if (r && (!best || r.val / r.lim > best.val / best.lim)) best = { f, val: r.val, lim: r.lim }; });
    return best;
  }
  window.GridView = { extras, ratio, devText, worst, tightest };
})();
