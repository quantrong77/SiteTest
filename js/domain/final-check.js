// Soát trước khi chốt biên bản (văn phòng) và trước khi báo xong hiện trường: hạng mục Không đạt, thiếu dữ liệu, chưa nhập,
// ô không phải số, đánh giá ghi tay khác đánh giá tự động. Chỉ liệt kê để người làm quyết định; không đổi kết quả đánh giá.
// Chủ dự án chốt 30/12/2026: vẫn cho chốt khi còn các điểm này, nhưng phải cảnh báo; ghi tay "Đạt" cho hạng mục tự động
// "Không đạt" thì bắt buộc có lý do (state.sum.why[mã hạng mục]).
// Hàm thuần: không biết giao diện / CSDL.
(function () {
  'use strict';
  const str = x => String(x === undefined || x === null ? '' : x).trim();
  const name = s => `${s.no}. ${s.title}`;

  /** Ghi tay "Đạt" trong khi đánh giá tự động là Không đạt: phải ghi lý do */
  const needsReason = (status, ev) => status === 'fail' && ev === 'Đạt';

  // Ô nằm ngoài biểu mẫu hiện tại: có số, đúng bảng và cột nhưng hàng không còn (đổi cuộn đặt OLTC, giảm số cuộn…).
  // Không hiện, không đánh giá, không xuất BBTN → [khóa]
  function hiddenCells(schema, secId, v) {
    const grids = [];
    Common.eachGrid(schema, (g, s) => { if (!g.readonly && (!secId || s.id === secId)) grids.push(g); });
    const out = [];
    grids.forEach(g => {
      const rows = new Set(g.rows.map(r => r.k)), cols = new Set(g.cols.filter(c => !c.calc).map(c => c.k)), pre = g.id + '.';
      Object.keys(v || {}).forEach(k => {
        if (!k.startsWith(pre) || !str(v[k])) return;
        const rest = k.slice(pre.length), i = rest.lastIndexOf('.');
        if (i > 0 && cols.has(rest.slice(i + 1)) && !rows.has(rest.slice(0, i))) out.push(k);
      });
    });
    return out;
  }

  /** → { fail, warn, missing, empty: [hạng mục], partial: [{ sec, n, total }], notNumber: [{ sec, label, key }], manual: [{ sec, auto, ev, why }], needReason: [hạng mục] } */
  function review(state, res, schema) {
    const v = state.v || {}, sum = state.sum || {}, ev = sum.ev || {}, why = sum.why || {};
    const out = { fail: [], warn: [], missing: [], empty: [], partial: [], notNumber: [], manual: [], needReason: [] };
    const judgedKeys = new Set();
    ((res && res.findings) || []).forEach(f => (f.keys || []).forEach(k => judgedKeys.add(k)));
    schema.sections.forEach(s => {
      const R = (res && res.sec && res.sec[s.id]) || {};
      if (R.skipped) return;
      if (!R.status) out.empty.push(s);
      else if (out[R.status]) out[R.status].push(s);
      const list = FieldEntry.cells(schema, s.id);
      const judged = k => judgedKeys.has(k);
      list.filter(c => Common.notNumber(v[c.key], () => judged(c.key))).forEach(c => out.notNumber.push({ sec: s, label: c.label, key: c.key }));
      const n = FieldEntry.filled(list, v, judged);
      if (R.status && n < list.length) out.partial.push({ sec: s, n, total: list.length });
      const e = str(ev[s.id]);
      if (e && R.status && e !== str(R.text)) {
        out.manual.push({ sec: s, auto: str(R.text), ev: e, why: str(why[s.id]) });
        if (needsReason(R.status, e) && !str(why[s.id])) out.needReason.push(s);
      }
    });
    return out;
  }

  const cap = (list, n = 6) => (list.length > n ? `${list.slice(0, n).join('; ')}; và ${list.length - n} mục khác` : list.join('; '));
  // Dòng cảnh báo (rỗng = không có gì phải xem lại)
  function finalLines(r) {
    const L = [];
    if (r.fail.length) L.push(`Không đạt: ${cap(r.fail.map(name))}`);
    if (r.warn.length) L.push(`Cần xem xét: ${cap(r.warn.map(name))}`);
    if (r.missing.length) L.push(`Thiếu dữ liệu: ${cap(r.missing.map(name))}`);
    if (r.empty.length) L.push(`Chưa nhập: ${cap(r.empty.map(name))}`);
    if (r.notNumber.length) L.push(`Ô không phải số (không đánh giá): ${cap(r.notNumber.map(x => `${x.sec.no}. ${x.label}`))}`);
    if (r.manual.length) L.push(`Ghi tay khác đánh giá tự động: ${cap(r.manual.map(x => `${name(x.sec)} ghi ${x.ev === '—' ? 'để trống' : x.ev}, tự động ${x.auto}${x.why ? ` (${x.why})` : ''}`))}`);
    return L;
  }
  function fieldLines(r) {
    const L = [];
    if (r.empty.length) L.push(`Chưa nhập: ${cap(r.empty.map(name))}`);
    if (r.partial.length) L.push(`Còn ô trống: ${cap(r.partial.map(x => `${name(x.sec)} (${x.n}/${x.total} ô)`))}`);
    if (r.notNumber.length) L.push(`Ô không phải số: ${cap(r.notNumber.map(x => `${x.sec.no}. ${x.label}`))}`);
    if (r.fail.length) L.push(`Không đạt, nên đo lại trước khi rời trạm: ${cap(r.fail.map(name))}`);
    return L;
  }

  window.FinalCheck = { needsReason, hiddenCells, review, finalLines, fieldLines };
})();
