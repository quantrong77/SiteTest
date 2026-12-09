// Biến điện áp kiểu tụ (TU, CVT) — biểu mẫu nhập liệu theo template BBTN TU của đơn vị (một BBTN cho bộ 3 máy 1 pha A, B, C;
// TU 500 kV có BBTN chỉ một pha). Hạng mục theo QĐ 1901 Điều 11 Bảng 14 mục II. Số cuộn thứ cấp 1–4; tgδ / điện dung theo
// sơ đồ 1 (cả TU) hoặc sơ đồ 2 (C1, C2, Ctổng). Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 2.
(function () {
  'use strict';

  const col = (k, label, doc, o = {}) => Object.assign({ k, label, doc }, o);
  const PH3 = ['A', 'B', 'C'];
  const MAX_WINDINGS = 4, MIN_WINDINGS = 1;
  // Sơ đồ đo tgδ (như phiếu QLTN): 1 = cả TU (GND); 2 = từng tầng tụ C1, C2 và Ctổng; 3 = C1 chia 2 phần (C11, C12);
  // 4 = C1 chia 3 phần (C11, C12, C13); 5 = C1 chia 4 phần (C11…C14, chỉ trong app — phiếu QLTN không có). C11 là tầng dưới cùng,
  // thường đo chung khối C2 (tên trên máy "C11+C2", "C1-1+C2"). Sơ đồ 3–5 có cột "Đối tượng đo" ghi tên tầng như trên máy.
  const DIAGRAMS = { 1: 'Sơ đồ 1 — cả TU', 2: 'Sơ đồ 2 — C1, C2, Ctổng', 3: 'Sơ đồ 3 — C11, C12, C2, Ctổng', 4: 'Sơ đồ 4 — C11, C12, C13, C2, Ctổng',
    5: 'Sơ đồ 5 — C11, C12, C13, C14, C2, Ctổng (C1 chia 4 phần, phiếu QLTN không có)' };
  const CAPS = [['c1', 'C1'], ['c2', 'C2'], ['ct', 'Ctổng']];
  const STACKS = {
    2: CAPS,
    3: [['c11', 'C11'], ['c12', 'C12'], ['c2', 'C2'], ['ct', 'Ctổng']],
    4: [['c11', 'C11'], ['c12', 'C12'], ['c13', 'C13'], ['c2', 'C2'], ['ct', 'Ctổng']],
    5: [['c11', 'C11'], ['c12', 'C12'], ['c13', 'C13'], ['c14', 'C14'], ['c2', 'C2'], ['ct', 'Ctổng']],
  };
  const MAX_DIAGRAM = 5;
  const capsOf = diag => STACKS[diag] || [];
  const DIELECTRICS = ['N.1', 'N.2', 'N.3', 'N.4'];
  // Uđm LV pha: chia √3 (mặc định, ô trống) hoặc chia 3 (cuộn tam giác hở da-dn)
  const LV_DIV = ['÷ √3', '÷ 3'];
  const lvDivisor = x => (/3\s*$/.test(String(x || '')) && !/√/.test(String(x || '')) ? 3 : Math.sqrt(3));

  const REASONS = ['Sau lắp đặt', '1 năm sau lắp đặt', 'Định kỳ 3 năm', 'Định kỳ 6 năm', 'Tăng cường', 'Đột xuất', 'Sau sửa chữa/đại tu'];

  // Thông tin chung (trang 1 của template). Số chế tạo pha A là máy chính của biên bản (meta.serial).
  const META = [
    { k: 'meta.project', label: 'Tên dự án / tên trạm' },
    { k: 'meta.site', label: 'Vị trí lắp đặt' },
    { k: 'meta.manuf', label: 'Hãng sản xuất' },
    { k: 'meta.serial', label: 'Số chế tạo pha A', serial: true },
    { k: 'meta.serialB', label: 'Số chế tạo pha B', serial: true },
    { k: 'meta.serialC', label: 'Số chế tạo pha C', serial: true },
    { k: 'meta.year', label: 'Năm sản xuất' },
    { k: 'meta.type', label: 'Kiểu loại' },
    { k: 'meta.class', label: 'Cấp chính xác', placeholder: 'vd: 0,2-0,5-3P' },
    { k: 'meta.burden', label: 'Công suất (VA)', placeholder: 'vd: 200-200-200' },
    { k: 'meta.voltage', label: 'Điện áp định mức (kV)', placeholder: 'vd: 220/√3' },
    { k: 'meta.cap', label: 'Điện dung (pF)', placeholder: 'vd: 4400 (+10%;-5%)' },
    { k: 'meta.ratio', label: 'Tỷ số biến', placeholder: 'vd: 220000:√3/110:√3/110:√3/110:√3' },
    { k: 'meta.reason', label: 'Lý do thí nghiệm', type: 'select', options: REASONS },
    { k: 'meta.date', label: 'Ngày thí nghiệm' },
    { k: 'meta.ambT', label: 'Nhiệt độ môi trường (°C)', num: true },
    { k: 'meta.hum', label: 'Độ ẩm (%)', num: true },
  ];
  const CLOSING = [
    { k: 'meta.remark', label: 'Ghi chú (Remark)', type: 'textarea' },
    { k: 'meta.conclusion', label: 'Kết luận (Conclusion)', type: 'textarea' },
  ];

  // Biến thể: 'cvt' TU kiểu tụ (Bảng 14 mục II) · 'ind' TU kiểu cuộn dây / cảm ứng (Bảng 14 mục I): R một chiều có cuộn sơ cấp (Ω),
  // mục 6 là thử cách điện vòng dây bằng điện áp cảm ứng (thay tgδ), trang 1 không có ô điện dung
  const VARIANTS = { cvt: 'TU kiểu tụ (CVT)', ind: 'TU kiểu cảm ứng (cuộn dây)' };
  const variantOf = cfg => (cfg && cfg.variant === 'ind' ? 'ind' : 'cvt');
  const clampWindings = n => Math.min(MAX_WINDINGS, Math.max(MIN_WINDINGS, Math.round(+n) || 3));
  const phasesOf = cfg => (cfg && (cfg.onePhase === true || cfg.onePhase === '1') ? ['A'] : PH3.slice());
  const diagramOf = cfg => { const d = +String((cfg && cfg.tgdDiag) || '1'); return d >= 1 && d <= MAX_DIAGRAM ? d : 1; };
  // Ký hiệu đầu cuộn mặc định như template: cuộn cuối là cuộn tam giác hở "dadn"; 2 cuộn: "an", "dadn"; còn lại "1a1n", "2a2n"…
  function defaultTerm(n, w) {
    if (w === n && n > 1) return 'dadn';
    return n === 2 ? 'an' : `${w}a${w}n`;
  }
  const termOf = (cfg, w) => String(((cfg && cfg.term) || {})[`w${w}`] || '').trim() || defaultTerm(clampWindings(cfg && cfg.windings), w);
  const ORD = ['1st', '2nd', '3rd', '4th'];

  // Tỷ số định mức theo cuộn từ ô "Tỷ số biến" của nameplate: "220000:√3/110:√3/110:3", "500/√3 / 0,1/√3 / 0,1" →
  // [Up/Us1, Up/Us2…]. ":√3" hoặc "/√3" sau một số = chia √3; ":3" = chia 3. Không đọc được → [].
  // Phân tích tỷ số nameplate → [U sơ cấp (V), U thứ cấp cuộn 1 (V), …] (đã chia √3 / 3); [] khi không đọc được
  function plate(text) {
    const s = String(text || '').replace(/\(.*?\)/g, ' ').replace(/[Vv]|kV/g, ' ').replace(/,/g, '.').replace(/sqrt\s*\(?3\)?|√\s*3|V3/gi, 'R');
    const tok = s.split(/[/]/).map(x => x.trim()).filter(Boolean);
    const vals = [];
    tok.forEach(t => {
      if (/^R$/.test(t)) { if (vals.length) vals[vals.length - 1] /= Math.sqrt(3); return; }
      const m = /^(\d+(?:\.\d+)?)\s*(?::\s*(R|3))?$/.exec(t);
      if (!m) { vals.push(NaN); return; }
      vals.push(+m[1] / (m[2] === 'R' ? Math.sqrt(3) : m[2] === '3' ? 3 : 1));
    });
    if (vals.length < 2 || vals.some(x => !Number.isFinite(x) || x <= 0)) return [];
    let p = vals[0];
    // sơ cấp ghi kV, thứ cấp ghi V (vd "220/√3 / 110/√3"): tỷ số quá nhỏ → đổi sơ cấp sang V
    if (vals.slice(1).every(x => p / x < 50) && p < 1000) p *= 1000;
    return [p].concat(vals.slice(1));
  }
  // Tỷ số định mức từng cuộn từ nameplate "220000:√3/110:√3/110:3"
  const nominals = text => { const v = plate(text); return v.slice(1).map(x => v[0] / x); };
  // Điện áp sơ cấp định mức (V, điện áp pha) — để quy đổi số đo ở điện áp thấp về định mức
  const primaryV = text => plate(text)[0] || NaN;
  // Cấp chính xác theo cuộn từ nameplate "0,2-0,5-3P" (tách "-", "/", ";")
  const classes = text => String(text || '').split(/[-/;]+/).map(x => x.trim()).filter(Boolean);

  function build(cfg) {
    const n = clampWindings(cfg.windings);
    const PH = phasesOf(cfg);
    const ind = variantOf(cfg) === 'ind';
    const diag = diagramOf(cfg);
    const hdrOf = p => ((cfg.hdr || {})[`tu.${p}`]) || `Pha ${p}`;
    const pcol = (p, doc) => col(p, hdrOf(p), doc, { phase: true, defLabel: `Pha ${p}`, hk: `tu.${p}` });
    const ws = Array.from({ length: n }, (_, i) => i + 1);
    const lbl = (kind, k, def) => (((cfg[`lbl_${kind}`] || {})[k]) || def);

    // Cách điện: sơ cấp – (thứ cấp + vỏ); thứ cấp i – (các thứ cấp khác + vỏ)
    const irRow = w => {
      const others = ws.filter(j => j !== w).map(j => `Thứ cấp ${j}`);
      return `Thứ cấp ${w} – ${others.length ? others.join(' + ') + ' + ' : ''}vỏ`;
    };
    const ir = {
      id: 'tu.ir', title: `Điện trở cách điện (MΩ) — TU có ${n} cuộn thứ cấp`, editHdr: true, editLabels: true, labelCfg: 'lbl_ir',
      rows: [{ k: 'p', label: lbl('ir', 'p', 'Sơ cấp – Thứ cấp + vỏ'), defLabel: 'Sơ cấp – Thứ cấp + vỏ', primary: true, doc: 1 }]
        .concat(ws.map(w => ({ k: `w${w}`, label: lbl('ir', `w${w}`, irRow(w)), defLabel: irRow(w), w, doc: w + 1 }))),
      cols: PH.map((p, i) => pcol(p, i + 1)),
    };
    // TU cảm ứng: thêm hàng cuộn sơ cấp (A-N), đơn vị Ω như BBTN của đơn vị; TU kiểu tụ: chỉ cuộn thứ cấp, mΩ
    const dcrUnit = ind ? 'Ω' : 'mΩ';
    const dcr = {
      id: 'tu.dcr', title: ind ? 'Điện trở một chiều cuộn sơ cấp và thứ cấp (Ω)' : 'Điện trở một chiều cuộn thứ cấp (mΩ)', editHdr: true,
      rows: (ind ? [{ k: 'p', label: `Sơ cấp: ${String(cfg.termP || '').trim() || 'A-N'}`, primary: true, doc: 0 }] : [])
        .concat(ws.map(w => ({ k: `w${w}`, label: `Thứ cấp ${w}: ${termOf(cfg, w)}`, w, doc: w }))),
      cols: PH.map((p, i) => pcol(p, i + 1)),
    };
    // Tỷ số: hàng = pha; cột = tỷ số đo và sai số (%) từng cuộn. Sai số tự tính từ tỷ số định mức khi để trống.
    const ratio = {
      id: 'tu.ratio', title: 'Tỷ số biến (V/V) & sai số (%)',
      rows: PH.map((p, i) => ({ k: p, label: `Pha ${p}`, doc: i + 1 })),
      // fill: ô nhập tay; để trống thì hiện tỷ số tính từ bảng đo ở điện áp thấp (tu.rlv)
      cols: ws.flatMap(w => [col(`w${w}`, `Usc / Utc${w}`, 2 * w - 1, { fill: true }), col(`w${w}e`, `Sai số cuộn ${w} (%)`, 2 * w, { auto: true })]),
    };
    // Điện áp và tỷ số định mức: Uđm HV (kV, điện áp dây) → Uđm HV pha = Uđm HV / √3; Uđm LVk (V) ÷ √3 (mặc định) hoặc ÷ 3
    // → Uđm LVk pha; tỷ số định mức cuộn k = Uđm HV pha / Uđm LVk pha. Ô trống: theo ô "Tỷ số biến" của thông tin chung.
    const rated = {
      id: 'tu.rated', title: 'Điện áp định mức → tỷ số định mức (ô trống: theo tỷ số nameplate)', nodoc: true,
      rows: [{ k: 'hv', label: 'Uđm HV (kV)' }].concat(ws.map(w => ({ k: `w${w}`, label: `Uđm LV${w} (V)`, w }))),
      cols: [col('u', 'Uđm'), col('div', 'Điện áp pha', undefined, { options: LV_DIV, noBlank: true }),
        col('p', 'Uđm pha (V)', undefined, { calc: true }), col('kn', 'Tỷ số định mức = Uđm HV pha / Uđm LV pha', undefined, { calc: true })],
      skip: (r, c) => r === 'hv' && (c === 'div' || c === 'kn'),
    };
    // Đo ở điện áp thấp (máy thí nghiệm chỉ tạo tối đa ~10 kV): hàng = pha × cuộn; U thứ cấp đo 2 lần → trung bình,
    // tỷ số đo = U thí nghiệm / U trung bình, U thứ cấp quy đổi = U trung bình × U sơ cấp định mức / U thí nghiệm. Không in vào BBTN.
    const rlv = {
      id: 'tu.rlv', title: 'Đo ở điện áp thấp — quy đổi về điện áp định mức', nodoc: true,
      rows: PH.flatMap(p => ws.map(w => ({ k: `${p}w${w}`, label: `Pha ${p} – Thứ cấp ${w} (${termOf(cfg, w)})`, ph: p, w }))),
      cols: [col('ut', 'U thí nghiệm (kV)', undefined, { fill: true }), col('u1', 'Lần 1 (V)'), col('u2', 'Lần 2 (V)'),
        col('avg', 'Trung bình (V)', undefined, { calc: true }), col('q', 'Quy đổi về Uđm (V)', undefined, { calc: true }),
        col('m', 'Tỷ số đo', undefined, { calc: true })],
    };
    const tgdCols = d => [col('tgd', 'tgδ (%)', 1), col('cn', 'C nhà chế tạo (pF)', 2), col('c', 'C đo (pF)', 3),
      col('d', 'Sơ đồ đo', 4, { text: true, placeholder: d })];
    const tgd = diag === 1
      ? { id: 'tgd.s1', title: 'Sơ đồ 1 — cả TU', diagram: 1, rows: PH.map((p, i) => ({ k: p, label: `Pha ${p}`, ph: p, doc: i + 1 })), cols: tgdCols('GND') }
      : {
        id: `tgd.s${diag}`, title: DIAGRAMS[diag], diagram: diag,
        rows: PH.flatMap((p, i) => capsOf(diag).map(([c, name], j) => ({ k: `${p}${c}`, label: `Pha ${p} – ${name}`, ph: p, cap: c, capName: name, doc: capsOf(diag).length * i + j + 1 }))),
        // sơ đồ 3, 4: tên tầng tụ trên máy (trống = C11, C12…)
        cols: (diag >= 3 ? [col('o', 'Đối tượng đo', 0, { text: true, placeholder: 'vd C1-4' })] : []).concat(tgdCols('GST')),
      };
    const sections = [
      {
        id: 'visual', no: 1, title: 'Kiểm tra bên ngoài', en: 'Visual inspection',
        fields: [
          { k: 'visual.text', label: 'Kết quả kiểm tra', type: 'textarea' },
          { k: 'visual.eval', label: 'Đánh giá', type: 'select', options: ['', 'Đạt', 'Không đạt'] },
        ],
      },
      {
        id: 'ir', no: 2, title: 'Điện trở cách điện', en: 'Insulation resistance',
        fields: [
          { k: 'ir.t', label: 'Nhiệt độ đo (°C)', num: true },
          { k: 'ir.u', label: 'Điện áp đo cuộn thứ cấp (V DC)', placeholder: '1000' },
          { k: 'ir.recheck', label: 'Thứ cấp không đạt — xử lý', type: 'select', options: ['', 'Kiểm tra lại (đã vệ sinh, sấy, chờ đo lại)'] },
        ],
        grids: [ir],
      },
      {
        id: 'dcr', no: 3, title: ind ? 'Điện trở một chiều cuộn dây' : 'Điện trở một chiều cuộn dây nhị thứ', en: ind ? 'Winding resistance' : 'Secondary winding resistance',
        fields: [{ k: 'dcr.t', label: 'Nhiệt độ đo (°C)', num: true }],
        grids: [dcr, CtCore.r75Grid(dcr, dcrUnit)],
      },
      {
        id: 'pol', no: 4, title: 'Kiểm tra ký hiệu đầu cực tính các pha', en: 'Verification of terminal markings',
        fields: [
          { k: 'pol.text', label: 'Kết quả', placeholder: 'Ký hiệu cực tính cuộn sơ cấp: +A ; N- , thứ cấp: + (a, da) ; (n, dn) -' },
          { k: 'pol.eval', label: 'Đánh giá', type: 'select', options: ['', 'Đạt', 'Không đạt'] },
        ],
      },
      {
        id: 'ratio', no: 5, title: 'Tỷ số biến', en: 'Voltage ratio',
        fields: [{ k: 'tu.rlv.ut', label: 'U thí nghiệm chung (kV) — đo ở điện áp thấp', num: true, placeholder: 'vd: 10' }],
        grids: [rated, rlv, ratio],
      },
      ind ? {
        // Bảng 14 mục I.10 — thử sau lắp đặt; điện áp, tần số, thời gian theo NSX
        id: 'ind', no: 6, title: 'Thử nghiệm cách điện vòng dây bằng điện áp cảm ứng', en: 'Induced over-voltage withstand test',
        fields: [
          { k: 'ind.term', label: 'Cuộn đặt điện áp thử', placeholder: termOf(cfg, 1) },
          { k: 'ind.u', label: 'Điện áp thử đặt vào cuộn thứ cấp 1 (V)', num: true },
          { k: 'ind.f', label: 'Tần số (Hz, >50)', num: true },
          { k: 'ind.time', label: 'Thời gian (s)', num: true, placeholder: '60; f >100 Hz: 100/f × 60 (≥15)' },
          { k: 'ind.i', label: 'Dòng điện đo được (A)', num: true },
          { k: 'ind.text', label: 'Kết quả', type: 'textarea', placeholder: 'vd: Không phóng điện, không đánh thủng' },
          { k: 'ind.eval', label: 'Đánh giá', type: 'select', options: ['', 'Đạt', 'Không đạt'] },
        ],
      } : {
        id: 'tgd', no: 6, title: 'Hệ số tổn hao điện môi tgδ và điện dung của tụ', en: 'Capacitance and dissipation factor',
        fields: [{ k: 'tgd.t', label: 'Nhiệt độ đo (°C)', num: true }],
        grids: [tgd],
      },
    ];
    return { sections, head: ind ? META.filter(f => f.k !== 'meta.cap') : META, tail: CLOSING, layout: 'TU', variant: ind ? 'ind' : 'cvt', dcrUnit,
      windings: n, phases: PH, diagram: ind ? 0 : diag, termOf: w => termOf(cfg, w) };
  }

  window.TuSchema = {
    build, VARIANTS, variantOf, nominals, primaryV, plate, LV_DIV, lvDivisor, classes, clampWindings, phasesOf, diagramOf, termOf, defaultTerm,
    META, CLOSING, REASONS, PH3, CAPS, STACKS, capsOf, MAX_DIAGRAM, DIAGRAMS, DIELECTRICS, MAX_WINDINGS, MIN_WINDINGS, ORD,
  };
})();
