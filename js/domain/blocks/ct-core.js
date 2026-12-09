// Khối hạng mục dùng chung "Lõi TI": điện trở cách điện thứ cấp, tỷ số biến và sai số, điện trở một chiều (quy về 75 °C),
// đặc tính từ hóa V-A. Dùng cho biến dòng chân sứ của MBA (BCT), TI độc lập và BCT của kháng điện.
// Chỉ hàm thuần: dựng lưới nhập và đánh giá; không truy cập trình duyệt, CSDL hay template.
// Chỗ khác nhau giữa các loại truyền qua tham số (danh sách cột pha, số cuộn, khóa, giới hạn, tra số liệu tham chiếu).
// Kế hoạch: docs/KE_HOACH_THIET_BI.md, mục 2.2 và GĐ 0.3.
(function () {
  'use strict';

  const { toNum, ok, fmt, sgn, devPct, ratioErr } = Common;
  const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const col = (k, label, doc, o = {}) => Object.assign({ k, label, doc }, o);

  // Cột trung tính riêng của từng máy trong tổ 3 máy 1 pha rời: "NA" = trung tính máy A
  const unitOf = p => (/^N[ABC]$/.test(p) ? p[1] : p);
  const phaseText = p => (/^N[ABC]$/.test(p) ? `N máy ${p[1]}` : p);

  // Bố trí cột theo loại thiết bị (kế hoạch mục 2.2): TI chỉ A, B, C; BCT kháng 3 pha rời: pha + N từng máy; 3 pha chung: A, B, C, N
  const LAYOUTS = {
    ti: ['A', 'B', 'C'],
    bank1p: ['A', 'B', 'C', 'NA', 'NB', 'NC'],
    threePhase: ['A', 'B', 'C', 'N'],
  };

  // Giới hạn sai số tỷ số (%) tại dòng định mức theo cấp chính xác của cuộn (IEC 61869-2): cuộn đo lường 0,1…5;
  // cuộn bảo vệ 5P → 1 %, 10P → 3 %. Cấp không có giới hạn sai số tỷ số (PX, TPX, TPY, TPZ…) hoặc không đọc được → NaN.
  function classLimit(cls) {
    const c = String(cls == null ? '' : cls).trim().toUpperCase().replace(',', '.').replace(/\s+/g, '');
    let m = /^(\d+(?:\.\d+)?)P(?:R)?\d*$/.exec(c);
    if (m) return { 5: 1, 10: 3 }[+m[1]] ?? NaN;
    m = /^(0\.1|0\.2|0\.5|1|3|5)S?$/.exec(c);
    return m ? +m[1] : NaN;
  }

  // Hàng tỷ số / điện trở theo đầu phân dòng. Mặc định như template BCT của MBA: cuộn 1..n-1 có S1-S2..S1-S5, cuộn n chỉ S1-S2.
  // tapsOf(w) → danh sách số đầu S của cuộn w (vd TI theo nameplate: [2, 3, 4]).
  const mbaTaps = n => w => (w < n ? [2, 3, 4, 5] : [2]);
  function tapRows(n, firstDoc, tapsOf = mbaTaps(n)) {
    const rows = [];
    for (let w = 1; w <= n; w++) {
      tapsOf(w).forEach(k => rows.push({ k: `w${w}s${k}`, w, s: k, label: `${w} · S1-S${k}`, doc: firstDoc + rows.length }));
    }
    return rows;
  }

  // Đặc tính từ hóa một cột pha: mỗi cuộn hai hàng U (V) / I (mA); 3 mốc và điểm khuỷu.
  // lastS: đầu S cuối của cuộn (số, hoặc hàm theo cuộn w → số khi mỗi cuộn khác nhau, vd TI theo nameplate)
  function exGrid(id, title, tables, cores, lastS) {
    const rows = [];
    for (let w = 1; w <= cores; w++) {
      const ls = typeof lastS === 'function' ? lastS(w) : lastS;
      rows.push({ k: `w${w}u`, label: `${w}S1-${w}S${ls}: U (V)`, doc: 2 * (w - 1) });
      rows.push({ k: `w${w}i`, label: `${w}S1-${w}S${ls}: I (mA)`, doc: 2 * (w - 1) + 1 });
    }
    // 25 / 50 / 75 % và điểm khuỷu; cột khuỷu (lưới 4) không có trong template — được chèn thêm khi xuất BBTN
    return { id, title, tables, rows, ex: true, cols: [col('p1', 'Mốc 25 %', 1), col('p2', 'Mốc 50 %', 2), col('p3', 'Mốc 75 %', 3), col('p4', 'Khuỷu (Uk / Ik)', 4)] };
  }

  /**
   * Lưới nhập của một nhóm TI (một phía BCT của MBA, một bộ TI…): cách điện, tỷ số & sai số, R một chiều, từ hóa theo pha.
   * Khóa ô: `<prefix>.ir.w<i>.<pha>`, `<prefix>.ratio.w<i>s<k>.<pha>` (+ `e` sai số), `<prefix>.dcr.…`, `<prefix>.ex.<pha>.…`.
   * @param {object} o
   * @param {string} o.prefix      tiền tố khóa, vd 'bct.hv' (MBA giữ khóa cũ)
   * @param {string[]} o.phases    cột pha (xem LAYOUTS)
   * @param {number} o.cores       số cuộn thứ cấp
   * @param {object} [o.tables]    số thứ tự bảng trong template { ir, ratio, dcr, ex: [[…] theo pha] }
   * @param {object} [o.cfg]       cấu hình biên bản (nhãn cột cfg.hdr, nhãn hàng cfg[labelKey(kind)])
   * @param {(kind: string) => string} o.labelKey  khóa cấu hình nhãn hàng của bảng
   * @param {string[]} [o.exPhases] cột có bảng từ hóa (mặc định = phases)
   * @param {number|function} [o.exLastS] đầu S cuối của bảng từ hóa (mặc định 4; hàm theo cuộn w)
   * @param {(w: number) => number[]} [o.tapsOf] đầu phân dòng của từng cuộn
   */
  function grids(o) {
    const T = o.tables || {}, cfg = o.cfg, prefix = o.prefix, ph = o.phases, cores = o.cores;
    const hdrOf = p => ((cfg && cfg.hdr) || {})[`${prefix}.${p}`] || `Pha ${phaseText(p)}`;
    const pcol = (p, doc, x) => col(p, hdrOf(p), doc, Object.assign({ phase: true, defLabel: `Pha ${phaseText(p)}`, hk: `${prefix}.${p}` }, x));
    const rowsL = (kind, rows) => {
      const map = (cfg && cfg[o.labelKey(kind)]) || {};
      return rows.map(r => Object.assign({}, r, { label: map[r.k] || r.label, defLabel: r.label }));
    };
    const taps = o.tapsOf || mbaTaps(cores);
    const out = [];
    out.push({
      id: `${prefix}.ir`, title: `Điện trở cách điện (MΩ) — TI có ${cores} cuộn thứ cấp`, tables: T.ir, editHdr: true, editLabels: true, labelCfg: o.labelKey('ir'),
      rows: rowsL('ir', range(cores, i => ({ k: `w${i + 1}`, label: `Thứ cấp ${i + 1} – (TC khác + Vỏ)`, doc: i + 1 }))),
      cols: ph.map((p, i) => pcol(p, i + 1)),
    });
    out.push({
      id: `${prefix}.ratio`, title: 'Tỷ số biến (đo) & sai số (%)', tables: T.ratio, editHdr: true, editLabels: true, labelCfg: o.labelKey('ratio'), lblCol: 1,
      rows: rowsL('ratio', tapRows(cores, 2, taps)),
      cols: ph.flatMap((p, i) => [pcol(p, 2 + 2 * i), col(`${p}e`, `${hdrOf(p)}: sai số %`, 3 + 2 * i, { auto: true, noEdit: true })]),
    });
    out.push({
      id: `${prefix}.dcr`, title: 'Điện trở một chiều (Ω)', tables: T.dcr, editHdr: true, editLabels: true, labelCfg: o.labelKey('dcr'), lblCol: 1,
      rows: rowsL('dcr', tapRows(cores, 1, taps)),
      cols: ph.map((p, i) => pcol(p, 2 + i)),
    });
    (o.exPhases || ph).forEach((p, i) => out.push(exGrid(`${prefix}.ex.${p}`, `Đặc tính từ hóa — Pha ${phaseText(p)}`, (T.ex || [])[i], cores, o.exLastS || 4)));
    return out;
  }

  /**
   * Đánh giá một nhóm TI: thêm dòng kết quả qua ctx.add theo thứ tự cách điện → tỷ số → R một chiều.
   * @param {object} ctx  { val(k), txt(k), add(finding), calc: ô tự tính }
   * @param {object} o
   * @param {string} o.prefix, o.sec, o.basis
   * @param {object} o.grids        { ir, ratio, dcr } lưới đã dựng (grids())
   * @param {string[]} o.phases
   * @param {object} o.items        tên hạng mục { ir, ratio, dcr }
   * @param {(ph: string) => string} o.where           vị trí "…– pha A"
   * @param {(row, ph) => string} o.termOf             đầu đo, vd "1S1-1S2"
   * @param {(ph: string) => string} o.serialOf        số chế tạo của cột pha
   * @param {(ph, term) => ?{ ratio, ratioText, err, r75 }} o.refOf  số liệu tham chiếu (XX; thiếu XX: lần sau lắp đặt)
   * @param {(ph, term) => ?{ r75 }} [o.dcrRefOf]     tham chiếu riêng cho R một chiều (mặc định = refOf)
   * @param {boolean} [o.nameplateRatio]  refOf là tỷ số định mức (TI): không có "sai số XX", chỉ ghi tỷ số định mức
   * @param {(row, ph) => { min: number, text: string }} o.irMin  giới hạn R cách điện thứ cấp (theo hãng / QĐ 1901)
   * @param {(row, ph) => number} o.ratioLimit         |sai số| tối đa (%) theo cấp chính xác; NaN = không có
   * @param {number} o.tDcr          nhiệt độ đo R một chiều (°C)
   * @param {number} [o.dcrMaxDev]   % lệch tối đa so với tham chiếu sau quy về 75 °C; không truyền = chỉ ghi nhận (BCT, Điều 39)
   * @param {string} [o.dcrLimitText] chữ giới hạn khi chỉ ghi nhận
   * @param {(term: string) => string} [o.noRefNote]   ghi chú khi không có số liệu tham chiếu tỷ số
   */
  function evaluate(ctx, o) {
    const { val, txt, add, calc } = ctx;
    const phs = o.phases, sec = o.sec, basis = o.basis;
    if (o.grids.ir) o.grids.ir.rows.forEach(row => phs.forEach(ph => {
      // "> 2000": vượt thang đo của mêgômmet → giá trị ≥ 2000 MΩ
      const k = `${o.prefix}.ir.${row.k}.${ph}`, gt = /^\s*>/.test(txt(k)), m = gt ? toNum(txt(k).replace(/^\s*>\s*/, '')) : val(k);
      if (!ok(m)) return;
      const lim = o.irMin(row, ph);
      add({ sec, item: o.items.ir, loc: `${o.where(ph)} – ${row.label.split(' –')[0]}`, meas: `${gt ? '> ' : ''}${fmt(m, 0)} MΩ`,
        limit: lim.text, status: m >= lim.min ? 'pass' : 'fail', basis, keys: [k] });
    }));
    if (o.grids.ratio) o.grids.ratio.rows.forEach(row => phs.forEach(ph => {
      const k = `${o.prefix}.ratio.${row.k}.${ph}`, m = val(k);
      if (!ok(m)) return;
      const term = o.termOf(row, ph), s = o.serialOf(ph);
      const fb = o.refOf(ph, term);
      // o.iecErr (TI): IEC 61869-2 (Kđm / Kđo − 1) × 100; không có (TI chân sứ MBA): giữ cách tính cũ (Kđo − Kđm) / Kđm
      const eAuto = fb && fb.ratio ? (o.iecErr ? ratioErr(m, fb.ratio) : devPct(m, fb.ratio)) : NaN;
      if (ok(eAuto)) calc[`${k}e`] = fmt(eAuto, 3);
      const e = ok(val(`${k}e`)) ? val(`${k}e`) : eAuto;
      const lim = o.ratioLimit(row, ph);
      add({ sec, item: o.items.ratio, loc: `${o.where(ph)} – ${term} – ${s}`, meas: `${fmt(m, 2)}${ok(e) ? ` (sai số ${sgn(e, 3)} %)` : ''}`,
        ref: fb ? (o.nameplateRatio ? fb.ratioText : `${fb.ratioText}; sai số XX ${sgn(fb.err, 3)} %`) : '',
        dev: !o.nameplateRatio && fb && ok(e) && ok(fb.err) ? `${sgn(e - fb.err, 3)} điểm %` : '',
        limit: ok(lim) ? `|sai số| ≤ ${fmt(lim, 2)} % (cấp chính xác)` : 'Đúng tỷ số nhãn mác',
        status: ok(lim) && ok(e) ? (Math.abs(e) <= lim ? 'pass' : 'fail') : 'info', basis,
        note: fb ? '' : (o.noRefNote ? o.noRefNote(term) : `Không có số liệu XX cho ${term}`), keys: [k] });
    }));
    const judged = ok(o.dcrMaxDev);
    if (o.grids.dcr) o.grids.dcr.rows.forEach(row => phs.forEach(ph => {
      const k = `${o.prefix}.dcr.${row.k}.${ph}`, m = val(k);
      if (!ok(m)) return;
      const term = o.termOf(row, ph), s = o.serialOf(ph);
      const fb = (o.dcrRefOf || o.refOf)(ph, term);
      const rd = TestItems.dcr({ m, t: o.tDcr, ref: fb ? fb.r75 : NaN, refT: 75, lim: judged ? o.dcrMaxDev : Infinity });
      const m75 = rd.atRef, d = rd.dev;
      // có giới hạn (TI, Điều 10): đủ nhiệt độ và tham chiếu → đạt / không đạt; thiếu tham chiếu → lưu làm giá trị khởi đầu
      const status = !ok(o.tDcr) ? 'missing' : judged && fb && ok(d) ? rd.status : 'info';
      add({ sec, item: o.items.dcr, loc: `${o.where(ph)} – ${term} – ${s}`, meas: `${fmt(m)} Ω @${ok(o.tDcr) ? fmt(o.tDcr, 1) : '?'} °C`,
        conv: ok(m75) ? `${fmt(m75)} Ω @75 °C` : '', ref: fb ? `${fmt(fb.r75)} Ω @75 °C (XX)` : '', dev: sgn(d),
        limit: judged ? `|lệch| ≤ ${fmt(o.dcrMaxDev, 0)} % so với tham chiếu @75 °C` : (o.dcrLimitText || 'So sánh với NSX (QĐ 1901 không nêu ngưỡng)'), status, basis,
        note: !ok(o.tDcr) ? 'Thiếu nhiệt độ đo' : fb ? '' : judged ? `Không có số liệu tham chiếu cho ${term} → lưu làm giá trị khởi đầu` : `Không có số liệu XX cho ${term}`,
        keys: [k] });
    }));
  }

  // Bảng R một chiều quy về 75 °C (R75 = R·(235+75)/(235+t), đồng) đặt ngay dưới bảng số đo: cùng hàng / cột, tự tính khi
  // có nhiệt độ đo, chỉ xem — không in BBTN, không gửi QLTN. Khóa ô: <id bảng đo>75.<hàng>.<cột>.
  function r75Grid(g, unit) {
    return {
      id: `${g.id}75`, title: `Quy về 75 °C (${unit}, tự tính, không in)`, readonly: true, nodoc: true,
      rows: g.rows.map(r => ({ k: r.k, label: r.label })), cols: g.cols.map(c => col(c.k, c.label, undefined, { calc: true })),
    };
  }
  // Ghi giá trị @75 °C vào calc cho bảng r75Grid (bỏ qua khi thiếu nhiệt độ hoặc số đo)
  function r75Calc(g, t, val, calc, digits) {
    if (!g || !ok(t)) return;
    const src = g.id.replace(/75$/, '');
    g.rows.forEach(r => g.cols.forEach(c => {
      const m = val(`${src}.${r.k}.${c.k}`);
      if (ok(m)) calc[`${g.id}.${r.k}.${c.k}`] = fmt(QD.convDCR(m, t, 75), digits);
    }));
  }

  window.CtCore = { LAYOUTS, unitOf, phaseText, classLimit, tapRows, exGrid, grids, evaluate, r75Grid, r75Calc };
})();
