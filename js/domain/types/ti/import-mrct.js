// Biến dòng điện (TI): điền số liệu Megger MRCT (.pdbxml PowerDB, PDF "CT TEST REPORT") vào biên bản (hàm thuần).
// Dùng lại bộ đọc và bộ gộp file của BCT chân sứ MBA (js/data/instruments/mrct.js: parsePdbxml / parsePdfItems / mergeFiles /
// excitation). Khác BCT: TI chỉ có pha A/B/C (không có phía), lõi → cuộn thứ cấp 1..8, đầu S1-Sk → hàng w<cuộn>s<k>.
//  - Tỷ số đo → ti.ratio.w<w>s<k>.<pha> (+ sai số máy tính vào ô <pha>e); tỷ số định mức của máy → ô .n khi ô còn trống.
//  - Điện trở một chiều → ti.dcr.w<w>s<k>.<pha>.
//  - Đặc tính từ hóa (Mrct.excitation: mốc 25/50/75 % và điểm khuỷu) → ti.ex.<pha>.w<w>u|i.p1..p4.
//  - Cực tính: ghi pol.text / pol.eval khi ô còn trống.
// Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 1.8.
(function () {
  'use strict';
  const ok = Number.isFinite;
  const PH = ['A', 'B', 'C'];
  const numText = (x, d) => String(+x.toFixed(d));

  // Pha của nhóm CT: theo tên file (BCT gộp), không có thì theo tên CT (U/V/W, chữ pha cuối tên); N / không đoán được → ''
  function phaseOf(ct) {
    const p = String((ct && ct.phase) || '').toUpperCase();
    if (PH.includes(p)) return p;
    const n = String((ct && ct.name) || '').trim().toUpperCase();
    const uvw = { U: 'A', V: 'B', W: 'C' };
    if (uvw[n]) return uvw[n];
    const m = n.match(/(?:^|[^A-Z])(?:PHA\s*)?([ABC])\d*$/);
    return m ? m[1] : '';
  }

  // Lõi → cuộn mặc định: mã lõi 1..8 giữ nguyên; lõi mã lớn (vd 14: lõi đo nhiệt độ) → cuộn kế tiếp sau các lõi thường.
  // Hàng S1-Sk mặc định theo tên đầu (chỉ cặp bắt đầu từ S1). exOf(core): chọn đường từ hóa (giao diện truyền Mrct.excitation).
  // Trả về chính ct đã gán { phase, cores[].w/use/ex, taps[].to }.
  function prepare(ct, exOf) {
    ct.phase = phaseOf(ct);
    const main = ct.cores.filter(c => c.code >= 1 && c.code <= TiSchema.MAX_CORES);
    let next = Math.max(0, ...main.map(c => c.code));
    ct.cores.forEach(c => {
      c.w = main.includes(c) ? c.code : ++next;
      c.use = c.w <= TiSchema.MAX_CORES;
      c.ex = exOf ? exOf(c) : null;
      c.taps.forEach(t => { t.to = t.a === 1 ? t.b : 0; });
    });
    return ct;
  }

  const shown = t => !!t.ratio || ok(t.r);

  /**
   * Danh sách ô cần ghi.
   * @param {object[]} cts  nhóm CT đã gán (prepare): [{ name, phase, cores: [{ code, w, use, taps: [{ name, to, ratio, nominal, err, r, polarity }], ex }] }]
   * @param {object} schema schema TI đang dùng (tapsOf: đầu phân dòng từng cuộn, để kiểm tra hàng có trong bảng)
   * @param {object} v      giá trị hiện có (ô định mức / cực tính chỉ ghi khi trống)
   * @returns {{ writes: object, cores: number, filled: string[], skipped: string[], clash: string[] }}
   */
  function writes(cts, schema, v) {
    v = v || {};
    const out = {}, filled = [], skipped = [], clash = [];
    let cores = 0;
    // hàng S1-Sk của cuộn theo đầu phân dòng đã khai (cả cuộn sẽ mở thêm)
    const hasRow = (w, k) => (schema.tapsOf ? schema.tapsOf(w) : TiSchema.tapsOf(null, w)).includes(k);
    const seen = new Map(), pol = [];
    cts.forEach(ct => {
      const ph = ct.phase;
      if (!PH.includes(ph)) { if (ct.cores.some(c => c.use)) skipped.push(`CT ${ct.name}: chưa chọn pha`); return; }
      ct.cores.forEach(c => {
        if (!c.use) return;
        const w = c.w, who = `CT ${ct.name} lõi ${c.code}`;
        if (!(w >= 1 && w <= TiSchema.MAX_CORES)) { skipped.push(`${who}: cuộn ${w} ngoài phạm vi 1–${TiSchema.MAX_CORES}`); return; }
        const slot = `${ph}.${w}`;
        if (seen.has(slot)) { clash.push(`${seen.get(slot)} và ${who} cùng vào pha ${ph} cuộn ${w} — chỉ điền ${seen.get(slot)}`); return; }
        seen.set(slot, who);
        cores = Math.max(cores, w);
        const rows = new Set();
        c.taps.forEach(t => {
          if (!t.to || !shown(t) || rows.has(t.to)) return;
          rows.add(t.to);
          const row = `w${w}s${t.to}`, lbl = `${w}S1-${w}S${t.to}`;
          if (!hasRow(w, t.to)) skipped.push(`${who} ${t.name}: hàng ${lbl} chưa có trong bảng — thêm đầu S${t.to} cho cuộn ${w} ở bước cấu hình`);
          if (t.ratio) {
            out[`ti.ratio.${row}.${ph}`] = numText(t.ratio.k, 3);
            out[`ti.ratio.${row}.${ph}e`] = ok(t.err) ? numText(t.err, 3) : '';
            if (t.nominal && !String(v[`ti.ratio.${row}.n`] ?? '').trim() && !out[`ti.ratio.${row}.n`]) out[`ti.ratio.${row}.n`] = `${t.nominal.p}/${t.nominal.s}`;
            filled.push(`Tỷ số pha ${ph} · ${lbl}`);
          }
          if (ok(t.r)) { out[`ti.dcr.${row}.${ph}`] = numText(t.r, 4); filled.push(`R một chiều pha ${ph} · ${lbl}`); }
        });
        c.taps.forEach(t => { if (t.polarity) pol.push({ ok: /^correct$/i.test(t.polarity), name: `pha ${ph} ${t.name}` }); });
        const ex = c.ex;
        if (ex && ex.picks && ex.picks.length) {
          [0, 1, 2, 3].forEach(k => { // ghi cả ô trống: máy không báo khuỷu thì xóa giá trị cũ
            const p = ex.picks[k];
            out[`ti.ex.${ph}.w${w}u.p${k + 1}`] = p ? p.v.toFixed(1) : '';
            out[`ti.ex.${ph}.w${w}i.p${k + 1}`] = p ? (p.i * 1000).toFixed(3) : '';
          });
          filled.push(`Từ hóa pha ${ph} · cuộn ${w} (${ex.name})`);
        }
      });
    });
    if (pol.length && !String(v['pol.text'] ?? '').trim()) {
      const bad = pol.filter(p => !p.ok).map(p => p.name);
      out['pol.text'] = bad.length ? `Sai cực tính (MRCT): ${bad.join(', ')}` : 'Đúng cực tính (MRCT: Correct tất cả các cặp đầu ra)';
      if (!String(v['pol.eval'] ?? '').trim()) out['pol.eval'] = bad.length ? 'Không đạt' : 'Đạt';
      filled.push('Cực tính');
    }
    return { writes: out, cores, filled, skipped, clash };
  }

  window.TiImportMrct = { phaseOf, prepare, writes };
})();
