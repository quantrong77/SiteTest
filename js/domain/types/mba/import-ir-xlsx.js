// MBA mẫu chung 3 pha: đọc bảng điện trở cách điện của đơn vị (Excel, vd "Điện trở cách điện MBA … .xlsx") → mục 3.
// Mỗi máy một khối: "+ PHA A: (N0: <số chế tạo>)", "Đo ở nhiệt độ … / 28 oC", hàng tiêu đề R15'' … R600'', Kht, KpI,
// Điện áp đo, rồi các hàng đối tượng đo; bảng "quy đổi về 20 oC" phía sau bỏ qua (app tự quy đổi).
// Đầu vào: mảng các sheet, mỗi sheet là mảng hàng (mảng ô) như XLSX.utils.sheet_to_json(..., { header: 1 }).
(function () {
  'use strict';
  const ok = Number.isFinite;

  // Đối tượng đo → khóa hàng biểu mẫu (IR_ROWS / IR3_ROWS). Khớp theo phần tiếng Anh trong ngoặc, không có thì tiếng Việt.
  const ROW_KEYS = [
    ['r0', ['HV,MV/LV&E'], ['CAO,TRUNG/HẠ,VỎ']],
    ['r1', ['LV/HV,MV&E'], ['HẠ/CAO,TRUNG,VỎ']],
    ['r2', ['HV,MV,LV/E'], ['CAO,TRUNG,HẠ/VỎ']],
    ['r3', ['HV,MV/LV'], ['CAO,TRUNG/HẠ']],
    ['r4', ['HV,MV/E'], ['CAO,TRUNG/VỎ']],
    ['r5', ['LV/E'], ['HẠ/VỎ']],
    ['r6', ['CORE-CLAMP+E'], ['LÕITỪ-GÔNGTỪ+VỎ']],
    ['r7', ['CLAMP-CORE+E'], ['GÔNGTỪ-LÕITỪ+VỎ']],
    ['r8', ['CORE-CLAMP', 'CORE+CLAMP/E', 'CORE+CLAMP'], ['LÕITỪ-GÔNGTỪ', 'LÕITỪ+GÔNGTỪ/VỎ']],
  ];
  const norm = s => String(s || '').toUpperCase().replace(/[–—~]/g, m => (m === '~' ? '/' : '-')).replace(/\s+/g, '')
    .replace(/EARTH/g, 'E').replace(/,E\)?$/, '&E').replace(/\)$/, '');
  function rowKey(label) {
    const text = String(label || '');
    const en = text.match(/\(([^()]*)\)\s*$/);
    const vi = text.replace(/\([^()]*\)\s*$/, '');
    const e = en ? norm(en[1]) : '', v = norm(vi);
    const hit = ROW_KEYS.find(([, ens, vis]) => (e && ens.includes(e)) || vis.includes(v));
    return hit ? hit[0] : null;
  }

  // Tiêu đề cột của máy → khóa cột biểu mẫu
  function colKey(head) {
    const h = String(head || '').replace(/\s+/g, ' ').trim();
    const m = h.match(/^R\s*(600|360|180|60|15)(?!\d)/i);
    if (m) return `r${m[1]}`;
    if (/^Kht/i.test(h)) return 'kht';
    if (/^K\s*p\s*I|^PI\b/i.test(h)) return 'pi';
    if (/Điện áp|DC\s*Voltage/i.test(h)) return 'u';
    return null;
  }

  const num = x => {
    if (typeof x === 'number') return x;
    const s = String(x ?? '').trim().replace(/\s/g, '');
    if (!s || s === '/' || s === '-') return NaN;
    return Number(s.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  };
  // "Đo ở nhiệt độ (…)/ 280C" → 28 (chữ "o" của oC gõ nhầm thành số 0), "/ 26oC" → 26, "/ 26,5 °C" → 26,5
  function tempOf(text) {
    const m = String(text || '').match(/\/\s*(\d+?(?:[.,]\d+)?)\s*[oº°0]\s*C\b/i);
    return m ? Number(m[1].replace(',', '.')) : NaN;
  }
  function phaseHead(text) {
    const m = String(text || '').match(/^\W*PHA\s*([ABC])\b/i);
    if (!m) return null;
    const sn = String(text).match(/N\s*[0oº°]\s*[:.]?\s*([^)\s]+)/i);
    return { phase: m[1].toUpperCase(), serial: sn ? sn[1].trim() : '' };
  }

  // → { units: [{ phase, serial, t, rows: { rk: { col: number } }, extra: [nhãn hàng không nhận ra] }] }
  function parse(sheets) {
    const units = [];
    (sheets || []).forEach(rows => {
      let cur = null, cols = null, conv = false;
      (rows || []).forEach(r => {
        const cells = (r || []).map(c => (c === null || c === undefined ? '' : c));
        const first = String(cells[0] ?? '').trim();
        const line = cells.map(String).join(' ');
        const ph = phaseHead(first);
        if (ph) { cur = Object.assign(ph, { t: NaN, rows: {}, extra: [] }); units.push(cur); cols = null; conv = false; return; }
        if (!cur) return;
        if (/quy\s*đổi\s*về\s*20|corrected\s*to\s*20/i.test(line)) { conv = true; cols = null; return; }
        if (conv) return;
        if (/nhiệt độ|temperature/i.test(first) && !ok(cur.t)) { const t = tempOf(line); if (ok(t)) cur.t = t; return; }
        if (cells.slice(1).some(c => colKey(c) === 'r60')) { cols = cells.map(colKey); return; }
        if (!cols || !first) return;
        const rk = rowKey(first);
        if (!rk) { cur.extra.push(first.replace(/\s+/g, ' ')); return; }
        const vals = {};
        cols.forEach((ck, i) => { if (ck && ok(num(cells[i]))) vals[ck] = num(cells[i]); });
        if (Object.keys(vals).length) cur.rows[rk] = vals;
      });
    });
    return { units };
  }

  // Ô biểu mẫu mẫu chung 3 pha cần ghi: chỉ hàng / cột có trong lưới ir.<pha>.meas; Kht, PI để app tự tính.
  // → { writes: { khóa: chuỗi }, skipped: [{ phase, row }] (hàng không có trong mẫu), phases: [...] }
  const LABELS = { r4: 'Cao, trung ~ Vỏ (HV,MV~E)', r5: 'Hạ ~ Vỏ (LV~E)' };
  function writes(parsed, schema) {
    const out = {}, skipped = [], phases = [];
    const str = x => String(x).replace('.', ',');
    (parsed.units || []).forEach(u => {
      const grid = Common.findGrid(schema, `ir.${u.phase}.meas`);
      if (!grid) return;
      phases.push(u.phase);
      if (ok(u.t)) out[`ir.${u.phase}.t`] = str(u.t);
      Object.entries(u.rows).forEach(([rk, vals]) => {
        const row = grid.rows.find(r => r.k === rk);
        if (!row) { skipped.push({ phase: u.phase, row: LABELS[rk] || rk }); return; }
        grid.cols.forEach(c => {
          if (c.k === 'kht' || c.k === 'pi' || !ok(vals[c.k])) return;
          if (grid.skip && grid.skip(rk, c.k)) return;
          out[`ir.${u.phase}.meas.${rk}.${c.k}`] = str(vals[c.k]);
        });
      });
    });
    return { writes: out, skipped, phases };
  }

  // Số chế tạo trong file khác số chế tạo từng máy ở mục 0: [{ phase, file, form }]
  function serialMismatch(parsed, ps) {
    const n = s => String(s || '').toLowerCase().replace(/\s+/g, '');
    return (parsed.units || []).filter(u => u.serial && ps && ps[u.phase] && n(u.serial) !== n(ps[u.phase]))
      .map(u => ({ phase: u.phase, file: u.serial, form: ps[u.phase] }));
  }

  window.MbaIrXlsx = { parse, writes, serialMismatch, rowKey, colKey, tempOf };
})();
