// Biến điện áp (TU kiểu tụ, kiểu cảm ứng) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng hạng mục, các đề mục
// kết quả, thiết bị thí nghiệm). App dựng bảng số liệu theo số cuộn / sơ đồ đo tgδ đã cấu hình và chèn ngay sau đề mục.
// Mẫu trống nằm ngoài repo (Template/TU: BBTN_TU.docx kiểu tụ, BBTN_TU_CU.docx kiểu cảm ứng), nạp qua js/embedded.js hoặc
// "Chọn file template…". Vị trí ô trang 1 theo tiêu đề mẫu ("KIỂU CẢM ỨNG" → T0_IND).
(function () {
  'use strict';

  const SIZE = 11;
  // Trang 1 (bảng 0): hàng, cột lưới
  const T0 = {
    project: [2, 0], site: [3, 0], manuf: [4, 0], serial: [4, 2], year: [5, 0], type: [5, 2], class: [6, 0], burden: [6, 2],
    voltage: [7, 0], cap: [7, 2], ratio: [8, 0], date: [8, 2], reason: [9, 0], ambient: [10, 0], remark: [18, 0], conclusion: [19, 0], sign: [20, 0],
  };
  // Mẫu TU kiểu cảm ứng (Template/TU/BBTN_TU_CU.docx): không có ô điện dung → tỷ số lên hàng 7 cột phải, các hàng sau lùi 1
  const T0_IND = {
    project: [2, 0], site: [3, 0], manuf: [4, 0], serial: [4, 2], year: [5, 0], type: [5, 2], class: [6, 0], burden: [6, 2],
    voltage: [7, 0], ratio: [7, 2], reason: [8, 0], date: [8, 2], ambient: [9, 0], remark: [17, 0], conclusion: [18, 0], sign: [19, 0],
  };
  const SUM_ROW0 = 11; // hàng hạng mục thứ n = 11 + n (mẫu cảm ứng: 10 + n)
  const SUM_TICK = 3, SUM_EV = 4;
  const LABEL = /\):(?<v>.*)$/; // "Nhãn (English): giá trị"
  const HEADINGS = {
    visual: /^\s*Kiểm tra bên ngoài/i,
    ir: /^\s*Đo điện trở cách điện/i,
    dcr: /^\s*Điện trở một chiều/i,
    pol: /^\s*Kiểm tra ký hiệu đầu cực/i,
    ratio: /^\s*Tỷ số biến/i,
    tgd: /^\s*Hệ số tổn hao/i,
  };
  // TU kiểu cảm ứng: mục 6 thử cách điện vòng dây thay cho tgδ
  const HEADINGS_IND = Object.assign({}, HEADINGS, { tgd: undefined, ind: /^\s*Thử nghiệm cách điện vòng dây/i });
  delete HEADINGS_IND.tgd;
  const headsOf = ind => (ind ? HEADINGS_IND : HEADINGS);
  const HEAD_NAMES = { visual: 'Kiểm tra bên ngoài', ir: 'Đo điện trở cách điện', dcr: 'Điện trở một chiều cuộn dây nhị thứ',
    pol: 'Kiểm tra ký hiệu đầu cực tính các pha', ratio: 'Tỷ số biến', tgd: 'Hệ số tổn hao tgδ và giá trị điện dung của tụ',
    ind: 'Thử nghiệm cách điện vòng dây bằng điện áp cảm ứng' };
  const INSTRUMENTS = /THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing\s+instruments/i;
  const ORD = ['1st', '2nd', '3rd', '4th'];

  const str = x => (x === undefined || x === null ? '' : String(x).trim());
  const withUnit = (s, unit, re) => (s && !re.test(s) ? `${s} ${unit}` : s);
  const dmy = s => { const iso = Common.isoDate(s); if (!iso) return null; const [y, m, d] = iso.split('-'); return { d, m, y }; };

  // Mẫu có đủ trang 1 và các đề mục không: danh sách thiếu (rỗng = dùng được)
  const isIndTpl = tpl => !!tpl.tables[0] && /KIỂU\s+CẢM\s+ỨNG|Inductive/i.test(tpl.tables[0].textContent);
  function check(tpl) {
    const miss = [];
    const t0 = tpl.tables[0];
    if (!t0 || !/BIẾN\s+ĐIỆN\s+ÁP/i.test(t0.textContent)) miss.push('bảng thông tin chung "BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP"');
    Object.entries(headsOf(isIndTpl(tpl))).forEach(([id, re]) => { if (!tpl.bodyPara(re)) miss.push(`đề mục "${HEAD_NAMES[id]}"`); });
    return miss;
  }

  function fill(tpl, { state, res, schema }) {
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg;
    const PH = schema.phases || TuSchema.phasesOf(cfg);
    const out = Report.decimal(cfg.decSep);
    const miss = [];
    let cells = 0;
    const txt = k => str(v[k]);
    const has = k => txt(k) !== '';
    const skipped = id => Report.isSkipped(state, id);
    const ind = schema.variant === 'ind', tplInd = isIndTpl(tpl);
    const T = tplInd ? T0_IND : T0, row0 = tplInd ? SUM_ROW0 - 1 : SUM_ROW0;
    if (ind !== tplInd) miss.push(`mẫu BBTN là ${tplInd ? 'TU kiểu cảm ứng' : 'TU kiểu tụ'} nhưng biên bản là ${ind ? 'TU kiểu cảm ứng' : 'TU kiểu tụ'} — chọn đúng mẫu`);

    // ---- trang 1
    const put = (pos, re, value, label) => {
      value = str(value);
      if (!value) return;
      if (tpl.writeField({ t: 0, r: pos[0], c: pos[1], re }, value)) cells++; else miss.push(label);
    };
    const serials = ['A', 'B', 'C'].map(ph => txt(ph === 'A' ? 'meta.serial' : `meta.serial${ph}`)).filter(Boolean);
    put(T.project, LABEL, txt('meta.project'), 'Tên dự án');
    put(T.site, LABEL, txt('meta.site'), 'Vị trí lắp đặt');
    put(T.manuf, LABEL, txt('meta.manuf'), 'Hãng sản xuất');
    put(T.serial, LABEL, serials.join(', '), 'Số chế tạo');
    put(T.year, LABEL, txt('meta.year'), 'Năm sản xuất');
    put(T.type, LABEL, txt('meta.type'), 'Kiểu loại');
    put(T.class, LABEL, txt('meta.class'), 'Cấp chính xác');
    put(T.burden, LABEL, withUnit(txt('meta.burden'), 'VA', /VA/i), 'Công suất');
    put(T.voltage, LABEL, withUnit(txt('meta.voltage'), '(kV)', /kV/i), 'Điện áp định mức');
    if (T.cap) put(T.cap, LABEL, withUnit(txt('meta.cap'), '(pF)', /pF/i), 'Điện dung');
    put(T.ratio, LABEL, withUnit(txt('meta.ratio'), '(V/V)', /V\s*\/\s*V/i), 'Tỷ số biến');
    put(T.reason, LABEL, txt('meta.reason'), 'Lý do thí nghiệm');
    const date = dmy(txt('meta.date'));
    put(T.date, LABEL, date ? `${date.d}/${date.m}/${date.y}` : txt('meta.date'), 'Ngày thí nghiệm');
    put(T.ambient, /\(Temp\.?\)\s*=(?<v>\s*)ºC/, out(txt('meta.ambT')), 'Nhiệt độ môi trường');
    put(T.ambient, /\(Humidity\)\s*=(?<v>\s*)%/, out(txt('meta.hum')), 'Độ ẩm');
    put(T.remark, LABEL, txt('meta.remark'), 'Ghi chú');
    put(T.conclusion, LABEL, txt('meta.conclusion') || TuEvaluate.autoConclusion(res, schema, state), 'Kết luận');
    if (date) {
      put(T.sign, /ngày(?<v>\s*)tháng/, date.d, 'Ngày ký');
      put(T.sign, /tháng(?<v>\s*)năm/, date.m, 'Tháng ký');
      put(T.sign, /năm(?<v>\s*)$/, date.y, 'Năm ký');
    }
    const sum = state.sum || {};
    schema.sections.forEach(s => {
      const S = res.sec[s.id] || {};
      const off = skipped(s.id);
      const tick = !off && ((sum.tick || {})[s.id] ?? !!S.status);
      const ev = (sum.ev || {})[s.id];
      const row = row0 + s.no;
      if (tpl.setCellText(tpl.cell([0], row, SUM_TICK), tick ? '✓' : '')) cells += tick ? 1 : 0;
      tpl.setCellText(tpl.cell([0], row, SUM_EV), off || ev === '—' ? '' : (ev || (tick ? S.text || '' : '')));
    });

    // ---- phần kết quả
    const grid = id => Common.findGrid(schema, id);
    const cell = k => { const x = txt(k); if (x) cells++; return out(x); };
    // ô nhập tay hoặc giá trị app tính (tỷ số từ bảng đo ở điện áp thấp)
    const cellOrCalc = k => { const x = txt(k) || str(res.calc[k]); if (x) cells++; return out(x); };
    const anyIn = (g, cols) => g.rows.some(r => (cols || g.cols).some(c => has(`${g.id}.${r.k}.${c.k}`)));
    const p = (text, o) => Object.assign({ type: 'p', text, size: SIZE }, o);
    const table = (head, rows, widths, o) => Object.assign({ type: 'table', head, rows, widths, size: SIZE - 1 }, o);
    // bảng 3 pha giữ đủ cột A, B, C như mẫu (TU 1 pha: cột B, C để trống)
    const COLS = ['A', 'B', 'C'];
    const phaseHead = COLS.map(ph => `Pha ${ph}\n(Phase ${ph})`);
    // đề mục cột / nhãn hàng người dùng sửa trên bảng nhập (Report.lbl); chưa sửa → chữ mặc định của mẫu
    const phHead = g => COLS.map((ph, i) => Report.lbl(g && g.cols.find(c => c.k === ph), phaseHead[i]));
    const byPhase = f => COLS.map(ph => (PH.includes(ph) ? f(ph) : ''));
    const tempLine = (k, label) => (has(k) ? [p(`Đo ở nhiệt độ: t = ${out(txt(k))} oC.`, { keepNext: true })] : (miss.push(`${label}: chưa nhập nhiệt độ đo`), []));
    const nW = schema.windings;
    const windingsLine = p(`Biến điện áp có ${nW} cuộn nhị thứ.`, { keepNext: true });
    const blocks = {};
    const NOT_DONE = [p('Không thực hiện.', { italic: true })];

    // 1. Kiểm tra bên ngoài
    if (skipped('visual')) blocks.visual = NOT_DONE;
    else if (has('visual.text')) blocks.visual = [p(txt('visual.text'))];

    // 2. Điện trở cách điện
    const ir = grid('tu.ir');
    if (skipped('ir')) blocks.ir = NOT_DONE;
    else if (anyIn(ir)) {
      blocks.ir = [windingsLine].concat(tempLine('ir.t', 'Cách điện'), table(['Cuộn dây\n(Windings)'].concat(phHead(ir)),
        ir.rows.map(r => [r.label].concat(byPhase(ph => cell(`tu.ir.${r.k}.${ph}`)))), [4042, 2000, 2000, 2000], { left: [0] }));
    }

    // 3. R một chiều cuộn thứ cấp (mΩ; TU cảm ứng thêm cuộn sơ cấp, Ω): giá trị đo, ghi nhiệt độ đo như BBTN của đơn vị
    const dcr = grid('tu.dcr');
    if (skipped('dcr')) blocks.dcr = NOT_DONE;
    else if (anyIn(dcr)) {
      blocks.dcr = [windingsLine].concat(tempLine('dcr.t', 'R một chiều'), table(['Cuộn dây\n(Windings)'].concat(phHead(dcr)),
        dcr.rows.map(r => [Report.edited(r) ? r.label : r.primary ? `Sơ cấp (Primary): ${r.label.replace(/^Sơ cấp:\s*/, '')}` : `Thứ cấp ${r.w} (${ORD[r.w - 1]} Secondary): ${TuSchema.termOf(cfg, r.w)}`].concat(byPhase(ph => cell(`tu.dcr.${r.k}.${ph}`)))),
        [4042, 2000, 2000, 2000], { left: [0] }));
    }

    // 4. Cực tính
    if (skipped('pol')) blocks.pol = NOT_DONE;
    else if (has('pol.text')) blocks.pol = [p(txt('pol.text'))];

    // 5. Tỷ số biến: hàng = pha; mỗi cuộn hai cột tỷ số đo / sai số (%)
    const ratio = grid('tu.ratio');
    if (skipped('ratio')) blocks.ratio = NOT_DONE;
    else if (anyIn(ratio, ratio.cols.filter(c => !c.auto)) || ratio.rows.some(r => ratio.cols.some(c => !c.auto && res.calc[`tu.ratio.${r.k}.${c.k}`]))) {
      const wi = Math.floor(8800 / (2 * nW));
      blocks.ratio = [windingsLine, table(
        ['Pha\n(Phase)'].concat(Array.from({ length: nW }, (_, i) => [`Usơ cấp / Uthứ cấp ${i + 1}\n(Prim / ${ORD[i]} Sec)`, 'Sai số (%)\n(Ratio error)']).flat()),
        COLS.map(ph => [ph].concat(Array.from({ length: nW }, (_, i) => {
          if (!PH.includes(ph)) return ['', ''];
          const k = `tu.ratio.${ph}.w${i + 1}`;
          return [cellOrCalc(k), out(txt(`${k}e`) || str(res.calc[`${k}e`]))];
        }).flat())),
        [1200].concat(Array.from({ length: 2 * nW }, () => wi)))];
    }

    // 6. tgδ và điện dung theo sơ đồ đã chọn
    // 6. TU cảm ứng: thử cách điện vòng dây bằng điện áp cảm ứng — điều kiện thử và kết quả
    if (ind) {
      if (skipped('ind')) blocks.ind = NOT_DONE;
      else {
        const cond = [has('ind.u') && `U thử = ${out(txt('ind.u'))} V${has('ind.term') ? ` (đặt vào ${txt('ind.term')})` : ''}`, has('ind.f') && `f = ${out(txt('ind.f'))} Hz`, has('ind.time') && `t = ${out(txt('ind.time'))} s`, has('ind.i') && `I = ${out(txt('ind.i'))} A`].filter(Boolean).join(', ');
        const list = [cond && p(`${cond}.`), has('ind.text') && p(txt('ind.text'))].filter(Boolean);
        if (list.length) blocks.ind = list;
      }
    } else if (skipped('tgd')) blocks.tgd = NOT_DONE;
    else {
      const g = grid(`tgd.s${schema.diagram}`);
      if (anyIn(g, g.cols.filter(c => c.k !== 'o'))) {
        const dflt = g.cols.find(c => c.k === 'd').placeholder;
        const list = tempLine('tgd.t', 'tgδ');
        if (schema.diagram === 1) {
          list.push(p('Sơ đồ 1', { keepNext: true }), table(
            ['Pha\n(Phase)', 'Tgδ%\n(%DF)', 'Điện dung C (pF)\n(Capacitance)', '', 'Sơ đồ đo\n(Diagram)'],
            COLS.map(ph => (PH.includes(ph) ? [ph, cell(`tgd.s1.${ph}.tgd`), cell(`tgd.s1.${ph}.cn`), cell(`tgd.s1.${ph}.c`), txt(`tgd.s1.${ph}.d`) || dflt] : [ph, '', '', '', ''])),
            [1400, 1800, 2200, 2200, 1800],
            { head2: ['', '', 'Nhà chế tạo\n(Manufacturer value)', 'Số liệu đo\n(Meas. value)', ''], mergeHead: [[2, 2]] }));
        } else {
          const rows = [];
          // sơ đồ 3, 4: đối tượng đo ghi tên tầng như trên máy (vd C1-4) khi có, trống thì C11, C12…
          COLS.forEach(ph => TuSchema.capsOf(schema.diagram).forEach(([c, name], j) => {
            const base = `${g.id}.${ph}${c}`;
            const on = PH.includes(ph) && g.cols.some(x => x.k !== 'o' && has(`${base}.${x.k}`));
            rows.push([j ? '' : ph, on ? cell(`${base}.tgd`) : '', on ? (txt(`${base}.o`) || name) : '', on ? cell(`${base}.cn`) : '', on ? cell(`${base}.c`) : '', on ? (txt(`${base}.d`) || dflt) : '']);
          }));
          list.push(p(`Sơ đồ ${schema.diagram}.`, { keepNext: true }), table(
            ['Pha\n(Phase)', 'Tgδ%\n(%DF)', 'Đối tượng đo', 'Điện dung C (pF)\n(Capacitance)', '', 'Sơ đồ đo\n(Diagram)'],
            rows, [1100, 1500, 1500, 2000, 2000, 1500],
            { head2: ['', '', '', 'Nhà chế tạo\n(Manufacturer value)', 'Số liệu đo\n(Meas. value)', ''], mergeHead: [[3, 2]] }));
        }
        blocks.tgd = list;
      }
    }

    // chèn bảng: theo thứ tự ngược để đề mục sau không bị dời khi tìm
    const fallback = tpl.bodyPara(INSTRUMENTS);
    const HD = headsOf(ind);
    Object.keys(HD).reverse().forEach(id => {
      const list = blocks[id];
      if (!list || !list.length) return;
      const el = tpl.bodyPara(HD[id]);
      if (el) { tpl.insertBlocksAfter(el, list); return; }
      const s = schema.sections.find(x => x.id === id);
      const title = p(`${s ? s.title : id}:`, { bold: true, keepNext: true });
      if (fallback) tpl.insertBlocksBefore(fallback, [title].concat(list)); else tpl.appendBlocks([title].concat(list));
      miss.push(`đề mục "${s ? s.title : id}" (đã chèn trước phần thiết bị thí nghiệm)`);
    });
    return { cells, miss };
  }

  window.TuReport = { fill, check, HEADINGS, HEADINGS_IND, T0, T0_IND };
})();
