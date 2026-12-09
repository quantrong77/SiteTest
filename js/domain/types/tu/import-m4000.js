// TU kiểu tụ: điền mục 6 (tgδ, điện dung) từ file .txt máy Doble M4000 (đọc bằng js/data/instruments/doble-m4000.js).
// Đề mục "PHA A / B / C" trong file cho biết pha; các dòng đo sau đề mục là các tầng tụ của pha đó.
// Tầng theo số trong tên: "C11", "C1-1" → C11 (tầng dưới cùng, thường đo chung khối C2: "C11+C2", "C1-1+C2"); "C13", "C1-3" → C13…
// Tên không có số (vd "C1" gõ thiếu) điền vào tầng còn trống theo thứ tự file. "C2" riêng → hàng C2; "tổng / total / Ct" → Ctổng.
// Sơ đồ theo số phần của C1 mỗi pha: 1 → sơ đồ 1 (cả TU) hoặc 2 (khi có đo C2 / Ctổng riêng); 2 → sơ đồ 3; 3 → sơ đồ 4; 4 → sơ đồ 5.
// Tên tầng trên máy ghi vào cột "Đối tượng đo" (sơ đồ 3–5). tgδ = %PF đo (không lấy %PF hiệu chỉnh của máy).
(function () {
  'use strict';
  const PH = ['A', 'B', 'C'];
  const ok = Number.isFinite;
  const fmt = (x, d) => String(+x.toFixed(d));
  const isTotal = s => /t[oổ]ng|total|^\s*ct\s*$/i.test(s);
  const isC2only = s => /^\s*c\s*2\s*$/i.test(s);
  // số tầng của C1 trong tên: C11 / C1-1 / C1.1 → 1; không có → 0
  const partNo = s => { const m = String(s).match(/^\s*c\s*1\s*[-._]?\s*([1-9])(?!\d)/i); return m ? +m[1] : 0; };

  // Phép đo điện dung theo pha (theo thứ tự file). Không có đề mục pha: TU 1 pha → A; nhiều dòng không pha → báo lỗi.
  function byPhase(parsed, onePhase) {
    const items = parsed.items.filter(it => ok(it.cap) && it.cap > 0);
    const out = {}, notes = [];
    items.forEach(it => {
      let ph = it.phase;
      if (!ph && (onePhase || !items.some(x => x.phase))) ph = 'A';
      if (!ph) { notes.push(`TT ${it.no} (${it.label}) không thuộc đề mục pha nào — bỏ qua.`); return; }
      (out[ph] = out[ph] || []).push(it);
    });
    const skipped = parsed.items.length - items.length;
    if (skipped) notes.push(`${skipped} dòng không có điện dung (pF) — bỏ qua.`);
    return { phases: out, notes };
  }

  const parts = list => list.filter(it => !isTotal(it.label) && !isC2only(it.label));
  // Sơ đồ đề xuất: số phần của C1 nhiều nhất trong các pha (theo số trong tên hoặc số dòng)
  function guessDiagram(phases) {
    const lists = Object.values(phases);
    const n = Math.max(0, ...lists.map(l => Math.max(parts(l).length, ...parts(l).map(it => partNo(it.label)))));
    const sep = lists.some(l => l.some(it => isTotal(it.label) || isC2only(it.label)));
    if (n <= 1) return sep ? 2 : 1;
    return Math.min(TuSchema.MAX_DIAGRAM, n + 1);
  }

  // Ghép từng phép đo vào hàng của sơ đồ: [{ ph, cap, capName, it }] và danh sách phép đo không có chỗ
  function assign(phases, diag) {
    const rows = [], extra = [];
    Object.keys(phases).sort().forEach(ph => {
      const list = phases[ph];
      if (diag === 1) {
        list.forEach((it, i) => (i === list.length - 1 ? rows.push({ ph, cap: '', capName: '', it }) : extra.push(it)));
        return;
      }
      const caps = TuSchema.capsOf(diag), slot = {};
      const named = (c, it) => { if (slot[c]) extra.push(slot[c]); slot[c] = it; };
      const c1 = caps.filter(([c]) => c !== 'c2' && c !== 'ct').map(([c]) => c);
      const loose = [];
      list.forEach(it => {
        if (isTotal(it.label)) return named('ct', it);
        if (isC2only(it.label)) return named('c2', it);
        const n = partNo(it.label);
        if (diag === 2) return named('c1', it);
        if (n && c1[n - 1] && !slot[c1[n - 1]]) return named(c1[n - 1], it);
        loose.push(it);
      });
      loose.forEach(it => { const free = c1.find(c => !slot[c]); if (free) slot[free] = it; else extra.push(it); });
      caps.forEach(([c, name]) => { if (slot[c]) rows.push({ ph, cap: c, capName: name, it: slot[c] }); });
    });
    return { rows, extra };
  }

  const dmyFull = s => { const m = String(s || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/); if (!m) return ''; const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${y}`; };

  /**
   * Ô cần ghi. opts: { diag (1–4, mặc định đoán), phaseMap { phaFile: phaBiênBản } (TU 1 pha) }.
   * @returns {{ diag, rows, writes, cfg, notes }} cfg: thay đổi cấu hình (tgdDiag) khi khác hiện tại
   */
  function plan(parsed, cfg, v, opts = {}) {
    const onePhase = cfg && (cfg.onePhase === '1' || cfg.onePhase === true);
    const { phases, notes } = byPhase(parsed, onePhase);
    // TU 1 pha: chỉ ghi pha người dùng chọn vào pha A
    let use = phases;
    if (onePhase) {
      const pick = (opts.phaseMap && opts.phaseMap.A) || Object.keys(phases).sort()[0];
      use = phases[pick] ? { A: phases[pick] } : {};
      const other = Object.keys(phases).filter(p => p !== pick);
      if (other.length) notes.push(`Biên bản một máy: chỉ ghi pha ${pick} của file vào biên bản; bỏ pha ${other.join(', ')}.`);
    }
    const diag = opts.diag ? Math.min(TuSchema.MAX_DIAGRAM, Math.max(1, +opts.diag)) : guessDiagram(use);
    const { rows, extra } = assign(use, diag);
    extra.forEach(it => notes.push(`TT ${it.no} (${it.label}, pha ${it.phase || 'A'}) thừa so với sơ đồ ${diag} — không ghi.`));
    const writes = {};
    const put = (k, x) => { if (x !== '' && x !== undefined) writes[k] = x; };
    rows.forEach(({ ph, cap, capName, it }) => {
      const base = diag === 1 ? `tgd.s1.${ph}` : `tgd.s${diag}.${ph}${cap}`;
      put(`${base}.tgd`, fmt(it.pf, 3));
      put(`${base}.c`, fmt(it.cap, 2));
      put(`${base}.d`, it.mode + (it.lead ? `-${it.lead}` : ''));
      // tên không có số tầng (vd "C1" gõ thiếu): ghi tên tầng chuẩn, kèm nhắc ở dưới
      if (diag >= 3) put(`${base}.o`, partNo(it.label) || cap === 'c2' || cap === 'ct' ? it.label : capName);
    });
    const m = parsed.meta || {}, empty = k => !String((v || {})[k] ?? '').trim();
    const t = ok(+m.oilT) && m.oilT !== undefined ? m.oilT : m.airT;
    if (rows.length && t !== undefined && empty('tgd.t')) put('tgd.t', String(+t));
    if (m.airT !== undefined && empty('meta.ambT')) put('meta.ambT', String(+m.airT));
    if (m.humidity !== undefined && empty('meta.hum')) put('meta.hum', String(+m.humidity));
    if (dmyFull(m.date) && empty('meta.date')) put('meta.date', dmyFull(m.date));
    if (diag === 5) notes.push('Sơ đồ 5 (C1 chia 4 phần) chỉ có trong app — phiếu QLTN không có bảng này, nhập tay phần tgδ trên QLTN.');
    // tên tầng không có số (vd pha B ghi "C1" thay vì "C1-4"): đã xếp vào tầng còn trống — nhắc soát
    if (diag >= 3) rows.filter(r => r.cap !== 'c2' && r.cap !== 'ct' && !partNo(r.it.label))
      .forEach(r => notes.push(`Pha ${r.ph}: TT ${r.it.no} tên "${r.it.label}" không có số tầng — xếp vào ${r.capName} (tầng còn trống). Soát lại.`));
    const patch = String(diag) !== String((cfg && cfg.tgdDiag) || '1') ? { tgdDiag: String(diag) } : {};
    return { diag, rows, writes, cfg: patch, notes, phases: Object.keys(phases).sort() };
  }

  window.TuImportM4000 = { plan, byPhase, guessDiagram, assign, partNo };
})();
