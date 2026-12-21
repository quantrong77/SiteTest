// Kháng điện dầu (KH) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng hạng mục, 8 đề mục kết quả,
// thiết bị thí nghiệm). App dựng bảng số liệu (cột A, B, C, N như template; 3 pha rời chỉ điền pha của máy và N; BCT 4–7 cuộn)
// và chèn ngay sau đề mục. Mẫu trống nằm ngoài repo (Template/KH), nạp qua js/embedded.js hoặc "Chọn file template…".
(function () {
  'use strict';

  const SIZE = 11;
  // Trang 1 (bảng 0): hàng, cột lưới
  const T0 = {
    project: [2, 0], site: [3, 0], manuf: [4, 0], serial: [4, 2], year: [5, 0], type: [5, 2], power: [6, 0], voltage: [6, 2],
    current: [7, 0], vector: [7, 2], reason: [8, 0], date: [8, 2], ambient: [9, 0], remark: [20, 0], conclusion: [21, 0], sign: [22, 0],
  };
  // Hàng hạng mục trên trang 1 (cột 3 ✓, cột 4 Đánh giá); mục 2 có hai hàng: cuộn dây, lõi từ – gông từ
  const SUM_ROWS = { visual: 11, ir: 12, core: 13, bushing: 14, wtgd: 15, dcr: 16, imp: 17, moisture: 18, bct: 19 };
  const SUM_TICK = 3, SUM_EV = 4;
  const LABEL = /\):(?<v>.*)$/;
  const HEADINGS = {
    visual: /^\s*Kiểm tra bên ngoài\s*\(Visual/i,
    ir: /^\s*Đo điện trở cách điện\s*\(Measurement/i,
    bushing: /^\s*Trị số tgδ các sứ/i,
    wtgd: /^\s*Trị số tgδ các cuộn dây/i,
    dcr: /^\s*Điện trở một chiều các cuộn dây/i,
    imp: /^\s*Đo trở kháng/i,
    moisture: /^\s*Đo hàm lượng ẩm/i,
    bct: /^\s*Kiểm tra biến dòng chân sứ/i,
  };
  const HEAD_NAMES = { visual: 'Kiểm tra bên ngoài', ir: 'Đo điện trở cách điện', bushing: 'Trị số tgδ các sứ đầu vào', wtgd: 'Trị số tgδ các cuộn dây',
    dcr: 'Điện trở một chiều các cuộn dây', imp: 'Đo trở kháng', moisture: 'Đo hàm lượng ẩm trong cách điện cứng', bct: 'Kiểm tra biến dòng chân sứ' };
  const INSTRUMENTS = /THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing\s+instruments/i;
  const COLS4 = ['A', 'B', 'C', 'N'];

  const str = x => (x === undefined || x === null ? '' : String(x).trim());
  const dmy = s => { const iso = Common.isoDate(s); if (!iso) return null; const [y, m, d] = iso.split('-'); return { d, m, y }; };

  function check(tpl) {
    const miss = [];
    const t0 = tpl.tables[0];
    if (!t0 || !/KHÁNG\s+(ĐIỆN\s+)?DẦU/i.test(t0.textContent)) miss.push('bảng thông tin chung "BIÊN BẢN THÍ NGHIỆM KHÁNG DẦU"');
    Object.entries(HEADINGS).forEach(([id, re]) => { if (!tpl.bodyPara(re)) miss.push(`đề mục "${HEAD_NAMES[id]}"`); });
    return miss;
  }

  function fill(tpl, { state, res, schema }) {
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg;
    const mine = c => (schema.cols || COLS4).includes(c);
    const out = Report.decimal(cfg.decSep);
    const miss = [];
    let cells = 0;
    const txt = k => str(v[k]);
    const has = k => txt(k) !== '';
    const skipped = id => Report.isSkipped(state, id);
    const calcOf = k => str(res.calc[k]);

    // ---- trang 1
    const put = (pos, re, value, label) => {
      value = str(value);
      if (!value) return;
      if (tpl.writeField({ t: 0, r: pos[0], c: pos[1], re }, value)) cells++; else miss.push(label);
    };
    put(T0.project, LABEL, txt('meta.project'), 'Tên dự án');
    put(T0.site, LABEL, txt('meta.site'), 'Vị trí lắp đặt');
    put(T0.manuf, LABEL, txt('meta.manuf'), 'Hãng sản xuất');
    put(T0.serial, LABEL, txt('meta.serial'), 'Số chế tạo');
    put(T0.year, LABEL, txt('meta.year'), 'Năm sản xuất');
    put(T0.type, LABEL, txt('meta.type'), 'Kiểu loại');
    put(T0.power, /power\):(?<v>\s*)\(/, out(txt('meta.power')), 'Công suất');
    put(T0.voltage, /voltage\):(?<v>\s*)\(/, txt('meta.voltage'), 'Điện áp định mức');
    put(T0.current, /current\):(?<v>\s*)\(/, out(txt('meta.current')), 'Dòng định mức');
    put(T0.vector, LABEL, txt('meta.vector') || 'YN', 'Tổ đấu dây');
    put(T0.reason, LABEL, txt('meta.reason'), 'Lý do thí nghiệm');
    const date = dmy(txt('meta.date'));
    put(T0.date, LABEL, date ? `${date.d}/${date.m}/${date.y}` : txt('meta.date'), 'Ngày thí nghiệm');
    put(T0.ambient, /\(Temp\.?\)\s*=(?<v>\s*)ºC/, out(txt('meta.ambT')), 'Nhiệt độ môi trường');
    put(T0.ambient, /\(Humidity\)\s*=(?<v>\s*)%/, out(txt('meta.hum')), 'Độ ẩm');
    put(T0.remark, LABEL, txt('meta.remark'), 'Ghi chú');
    put(T0.conclusion, LABEL, txt('meta.conclusion') || KhEvaluate.autoConclusion(res, schema, state), 'Kết luận');
    if (date) {
      put(T0.sign, /ngày(?<v>\s*)tháng/, date.d, 'Ngày ký');
      put(T0.sign, /tháng(?<v>\s*)năm/, date.m, 'Tháng ký');
      put(T0.sign, /năm(?<v>\s*)$/, date.y, 'Năm ký');
    }
    const sum = state.sum || {};
    Object.entries(SUM_ROWS).forEach(([id, row]) => {
      const S = res.sec[id] || {};
      const inSchema = schema.sections.some(s => s.id === id);
      const off = !inSchema || skipped(id);
      const tick = !off && ((sum.tick || {})[id] ?? !!S.status);
      const ev = (sum.ev || {})[id];
      if (tpl.setCellText(tpl.cell([0], row, SUM_TICK), tick ? '✓' : '')) cells += tick ? 1 : 0;
      tpl.setCellText(tpl.cell([0], row, SUM_EV), off || ev === '—' ? '' : (ev || (tick ? S.text || '' : '')));
    });

    // ---- phần kết quả
    const cell = k => { const x = txt(k); if (x) cells++; return out(x); };
    const cellOrCalc = k => { const x = txt(k) || calcOf(k); if (x) cells++; return out(x); };
    const p = (text, o) => Object.assign({ type: 'p', text, size: SIZE }, o);
    const table = (head, rows, widths, o) => Object.assign({ type: 'table', head, rows, widths, size: SIZE - 1 }, o);
    const tempLine = (k, label, pre = 'Đo ở nhiệt độ: t = ') => (has(k) ? [p(`${pre}${out(txt(k))} oC.`, { keepNext: true })] : (miss.push(`${label}: chưa nhập nhiệt độ đo`), []));
    const NOT_DONE = [p('Không thực hiện.', { italic: true })];
    const blocks = {};
    const byCol = f => COLS4.map(c => (mine(c) ? f(c) : ''));
    // đề mục cột / nhãn hàng người dùng sửa trên bảng nhập (cfg.hdr, cfg.rowLbl); chưa sửa → chữ mặc định của mẫu
    const H = (hk, def) => ((cfg && cfg.hdr) || {})[hk] || def;
    const RL = (lk, def) => ((cfg && cfg.rowLbl) || {})[lk] || def;

    // 1. Kiểm tra bên ngoài
    if (skipped('visual')) blocks.visual = NOT_DONE;
    else if (has('visual.text')) blocks.visual = [p(txt('visual.text'))];

    // 2. Cách điện cuộn dây (+ lõi từ, gông từ) và bảng quy đổi về 20 °C
    const irCols = ['r15', 'r60', 'r600', 'kht', 'pi', 'u'];
    const irHead = ['Đối tượng đo\n(Tested terminals)'].concat([["R''15", 'r15'], ["R''60", 'r60'], ["R''600", 'r600'], ['Kht', 'kht'], ['PI', 'pi'], ['Điện áp đo (V)\n(DC Voltage)', 'u']].map(([d, k]) => H(`kh.ir.${k}`, d)));
    const irW = [2800, 1100, 1100, 1100, 1000, 1000, 1500];
    const obj = RL('kh.ir.w', KhSchema.objText(cfg));
    const coreG = Common.findGrid(schema, 'kh.core');
    const irIn = irCols.some(c => has(`kh.ir.w.${c}`)) || (coreG && coreG.rows.some(r => has(`kh.core.${r.k}.r60`)));
    if (skipped('ir')) blocks.ir = NOT_DONE;
    else if (irIn) {
      const rows = [[obj].concat(irCols.map(c => (c === 'kht' || c === 'pi' ? cellOrCalc(`kh.ir.w.${c}`) : cell(`kh.ir.w.${c}`))))];
      if (coreG && !skipped('core')) coreG.rows.forEach(r => rows.push([r.label, '/', cell(`kh.core.${r.k}.r60`), '/', '/', '/', cell(`kh.core.${r.k}.u`)]));
      const list = tempLine('ir.t', 'Cách điện', 'Đo ở nhiệt độ: ').concat(table(irHead, rows, irW, { left: [0] }));
      if (calcOf('ir.k')) {
        list.push(p(`Điện trở cách điện quy đổi về 20oC (Winding insulation resistance corrected to 20 oC); Hệ số quy đổi K = ${out(calcOf('ir.k'))}`, { keepNext: true }),
          table(irHead, [[obj].concat(irCols.map(c => out(calcOf(`kh.ir20.w.${c}`)))) ], irW, { left: [0] }));
      }
      blocks.ir = list;
    }

    // 3. Sứ đầu vào
    const bIn = COLS4.some(c => ['tgd1', 'c1', 'tgd2', 'c2', 'type', 'serial'].some(r => has(`kh.b.${r}.${c}`)));
    const bHead = ['Pha\n(Phase)', ''].concat(COLS4.map(c => H(`kh.b.${c}`, c)), ['Điện áp đo (kV)\n(Test voltage)', 'Sơ đồ đo\n(Diagram)']);
    const bW = [1900, 900, 1350, 1350, 1350, 1350, 1100, 1000];
    const UD = KhSchema.UD;
    const ud = (r, c) => txt(`kh.b.${r}.${c}`) || ((UD[r] || [])[c === 'u' ? 0 : 1] || '/');
    const CORE = 'Giữa lõi - ty sứ\n(Core-test tap)', TAP = 'Ty sứ - Vỏ\n(Test tap-earth)';
    if (skipped('bushing')) blocks.bushing = NOT_DONE;
    else if (bIn) {
      const idRows = [['type', 'Kiểu loại (Type)'], ['manuf', 'Hãng sản xuất\n(Manufacturer)'], ['serial', 'Số chế tạo (Serial N0)']]
        .map(([r, l]) => [l, ''].concat(byCol(c => cell(`kh.b.${r}.${c}`)), ['/', '/']));
      const meas = [[CORE, 'tgδ (%)', 'tgd1'], [CORE, 'C1 (pF)', 'c1'], [CORE, 'Rcđ (MΩ)', 'r1'], [TAP, 'tgδ (%)', 'tgd2'], [TAP, 'C2 (pF)', 'c2'], [TAP, 'Rcđ (MΩ)', 'r2']]
        .map(([g, l, r]) => [g, l].concat(byCol(c => cell(`kh.b.${r}.${c}`)), [ud(r === 'c1' ? 'tgd1' : r === 'c2' ? 'tgd2' : r, 'u'), ud(r === 'c1' ? 'tgd1' : r === 'c2' ? 'tgd2' : r, 'd')]));
      const list = tempLine('b.t', 'Sứ').concat(table(bHead, idRows.concat(meas), bW, { left: [0] }));
      const k = calcOf('b.k') || txt('b.k');
      const c20 = [['tgd1', CORE, 'tgδ (%)'], ['c1', CORE, 'C1 (pF)'], ['tgd2', TAP, 'tgδ (%)'], ['c2', TAP, 'C2 (pF)']]
        .map(([r, g, l]) => [g, l].concat(byCol(c => out(calcOf(`kh.b20.${r}.${c}`))), [out(calcOf(`kh.b20.${r}.u`)), calcOf(`kh.b20.${r}.d`)]));
      if (k) list.push(p(`Trị số tgδ sứ quy đổi về 20oC (tgδ of bushings corrected to 20oC); loại sứ: ${txt('b.btype') || 'OIP'}; Hệ số quy đổi K = ${out(k)}`, { keepNext: true }),
        table(bHead, idRows.concat(c20), bW, { left: [0] }));
      blocks.bushing = list;
    }

    // 4. tgδ cuộn dây
    const wHead = ['Đối tượng đo\n(Tested terminals)'].concat([['tgδ (%)\n(%DF)', 'tgd'], ['C (pF)\n(Capacitance)', 'c'], ['Điện áp đo (kV)\n(Test voltage)', 'u'], ['Sơ đồ đo\n(Diagram)', 'd']].map(([d, k]) => H(`kh.wtgd.${k}`, d)));
    const wW = [3000, 1600, 1800, 1700, 1500];
    const objW = txt('wtgd.obj') || RL('kh.wtgd.w', obj);
    if (skipped('wtgd')) blocks.wtgd = NOT_DONE;
    else if (has('kh.wtgd.w.tgd') || has('kh.wtgd.w.c')) {
      const list = tempLine('wtgd.t', 'tgδ cuộn dây').concat(table(wHead, [[objW, cell('kh.wtgd.w.tgd'), cell('kh.wtgd.w.c'), txt('kh.wtgd.w.u') || '10', txt('kh.wtgd.w.d') || 'GND']], wW, { left: [0] }));
      if (calcOf('wtgd.k2')) list.push(p(`Trị số tgδ cuộn dây quy đổi về 20oC (tgδ of windings corrected to 20oC); Hệ số quy đổi K2 = ${out(calcOf('wtgd.k2'))}`, { keepNext: true }),
        table(wHead, [[objW, out(calcOf('kh.wtgd20.w.tgd')), out(calcOf('kh.wtgd20.w.c')), calcOf('kh.wtgd20.w.u'), calcOf('kh.wtgd20.w.d')]], wW, { left: [0] }));
      blocks.wtgd = list;
    }

    // 5. R một chiều: AN, ∆RAN, BN, ∆RBN, CN, ∆RCN, ∆R(A,B,C)
    const PH3 = KhSchema.PH3;
    if (skipped('dcr')) blocks.dcr = NOT_DONE;
    else if (PH3.some(ph => has(`kh.dcr.m.${ph}`))) {
      blocks.dcr = tempLine('dcr.t', 'R một chiều').concat(table(['Đối tượng đo\n(Tested terminals)'].concat(PH3.flatMap(ph => [H(`kh.dcr.${ph}`, `${ph}N`), H(`kh.dcr.d${ph}`, `∆R${ph}N\n(%)`)]), [H('kh.dcr.dabc', '∆R(A,B,C)\n(%)')]),
        [[RL('kh.dcr.m', 'Điện trở 1 chiều\n(DC resistance)')].concat(PH3.flatMap(ph => [cell(`kh.dcr.m.${ph}`), cellOrCalc(`kh.dcr.m.d${ph}`)]), [cellOrCalc('kh.dcr.m.dabc')])],
        [2200, 1100, 900, 1100, 900, 1100, 900, 1300], { left: [0] }));
    }

    // 6. Trở kháng
    if (skipped('imp')) blocks.imp = NOT_DONE;
    else if (PH3.some(ph => has(`kh.imp.z.${ph}`) || calcOf(`kh.imp.z.${ph}`))) {
      // trở kháng đo trực tiếp, hoặc tính từ điện cảm L đo được
      blocks.imp = [table(['Đối tượng đo\n(Tested terminals)'].concat(PH3.map(ph => H(`kh.imp.${ph}`, `${ph}N`))), [[RL('kh.imp.z', 'Trở kháng (Ω)\n(Impedance)')].concat(PH3.map(ph => cellOrCalc(`kh.imp.z.${ph}`)))],
        [3000, 2200, 2200, 2200], { left: [0] })];
    }

    // 7. Độ ẩm cách điện cứng
    if (skipped('moisture')) blocks.moisture = NOT_DONE;
    else if (has('moist.val')) blocks.moisture = [p(`Độ ẩm cách điện cứng: ${cell('moist.val')} %${has('moist.method') ? ` (${txt('moist.method')})` : ''}.`)];

    // 8. Biến dòng chân sứ
    if (skipped('bct')) blocks.bct = NOT_DONE;
    else {
      const n = schema.cores;
      const list = [];
      const colHead = ['Pha A\n(Phase A)', 'Pha B\n(Phase B)', 'Pha C\n(Phase C)', 'Pha N\n(Neutral)'].map((d, i) => H(`bct.${COLS4[i]}`, d));
      const sub = t => p(t, { bold: true, keepNext: true });
      if (has('bct.visual')) list.push(sub('Kiểm tra bên ngoài (General inspection):'), p(txt('bct.visual')));
      const irG = Common.findGrid(schema, 'bct.ir');
      if (irG && irG.rows.some(r => COLS4.some(c => has(`bct.ir.${r.k}.${c}`)))) {
        list.push(sub(`Đo điện trở cách điện ở nhiệt độ (Insulation resistance at the temperature) t = ${out(txt('bct.t_ir')) || '…'} oC, (MΩ).`),
          p(`Biến dòng có ${n} cuộn nhị thứ:`, { keepNext: true }),
          table(['Cuộn dây\n(Winding)'].concat(colHead), irG.rows.map(r => [r.label].concat(byCol(c => cell(`bct.ir.${r.k}.${c}`)))), [3600, 1500, 1500, 1500, 1500], { left: [0] }));
      }
      const exRows = [];
      COLS4.filter(mine).forEach(c => {
        const g = Common.findGrid(schema, `bct.ex.${c}`);
        if (!g) return;
        g.rows.forEach(r => { if (g.cols.some(x => has(`bct.ex.${c}.${r.k}.${x.k}`))) exRows.push([c, r.label].concat(g.cols.map(x => cell(`bct.ex.${c}.${r.k}.${x.k}`)))); });
      });
      if (exRows.length) list.push(sub('Đặc tính từ hoá (Excitation curve):'), table(['Pha\n(Phase)', 'Cuộn dây\n(Winding)', 'Mốc 25 %', 'Mốc 50 %', 'Mốc 75 %', 'Khuỷu\n(Knee)'], exRows, [900, 2700, 1500, 1500, 1500, 1500]));
      if (has('bct.polarity')) list.push(sub('Kiểm tra ký hiệu đầu cực tính các pha (Verification of terminal markings):'), p(txt('bct.polarity')));
      const rtG = Common.findGrid(schema, 'bct.ratio');
      if (rtG && rtG.rows.some(r => COLS4.some(c => has(`bct.ratio.${r.k}.${c}`)))) {
        list.push(sub('Tỷ số biến (Ratio):'), p(`Biến dòng có ${n} cuộn nhị thứ:`, { keepNext: true }),
          table(['Cuộn dây\n(Winding)', 'Đầu phân dòng\n(Terminal)'].concat(colHead.flatMap(h => [h, ''])),
            rtG.rows.map(r => [String(r.w), `S1-S${r.s}`].concat(COLS4.flatMap(c => (mine(c) ? [cell(`bct.ratio.${r.k}.${c}`), cellOrCalc(`bct.ratio.${r.k}.${c}e`)] : ['', ''])))),
            [900, 1200, 950, 900, 950, 900, 950, 900, 950, 900],
            { head2: ['', ''].concat(COLS4.flatMap(() => ['Tỷ số đo\n(Meas. value)', 'Sai số (%)\n(Ratio error)'])), mergeHead: [[2, 2], [4, 2], [6, 2], [8, 2]] }));
      }
      const dG = Common.findGrid(schema, 'bct.dcr');
      if (dG && dG.rows.some(r => COLS4.some(c => has(`bct.dcr.${r.k}.${c}`)))) {
        list.push(sub('Điện trở một chiều cuộn nhị thứ (Measurement of secondary winding resistance), (Ω):'));
        tempLine('bct.t_dcr', 'R một chiều BCT').forEach(x => list.push(x));
        list.push(p(`Biến dòng điện có ${n} cuộn nhị thứ:`, { keepNext: true }),
          table(['Cuộn dây\n(Winding)', 'Đầu phân dòng\n(Terminal)'].concat(colHead), dG.rows.map(r => [String(r.w), `${r.w}S1-${r.w}S${r.s}`].concat(byCol(c => cell(`bct.dcr.${r.k}.${c}`)))),
            [1100, 1700, 1650, 1650, 1650, 1650]));
      }
      if (list.length) blocks.bct = list;
    }

    // chèn bảng: theo thứ tự ngược để đề mục sau không bị dời khi tìm
    const fallback = tpl.bodyPara(INSTRUMENTS);
    Object.keys(HEADINGS).reverse().forEach(id => {
      const list = blocks[id];
      if (!list || !list.length) return;
      const el = tpl.bodyPara(HEADINGS[id]);
      if (el) { tpl.insertBlocksAfter(el, list); return; }
      const title = p(`${HEAD_NAMES[id]}:`, { bold: true, keepNext: true });
      if (fallback) tpl.insertBlocksBefore(fallback, [title].concat(list)); else tpl.appendBlocks([title].concat(list));
      miss.push(`đề mục "${HEAD_NAMES[id]}" (đã chèn trước phần thiết bị thí nghiệm)`);
    });
    return { cells, miss };
  }

  window.KhReport = { fill, check, HEADINGS, T0, SUM_ROWS };
})();
