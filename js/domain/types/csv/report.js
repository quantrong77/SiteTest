// Chống sét van (CSV) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng 6 hạng mục, các đề mục kết
// quả, thiết bị thí nghiệm). App dựng bảng số liệu theo số phần tử mỗi pha và chèn ngay sau đề mục. Mẫu trống nằm ngoài repo
// (Template/CSV, tạo từ BBTN chống sét van của đơn vị đã xóa số liệu).
(function () {
  'use strict';

  const SIZE = 11;
  // Trang 1 (bảng 0): hàng, cột lưới
  const T0 = {
    project: [2, 0], site: [3, 0], manuf: [4, 0], type: [4, 2], year: [5, 0], voltage: [5, 2], idn: [6, 0], uc: [6, 2], serial: [7, 0],
    reason: [8, 0], date: [8, 2], ambient: [9, 0], remark: [17, 0], conclusion: [18, 0], sign: [19, 0],
  };
  const SUM_ROW0 = 10; // hàng hạng mục thứ n = 10 + n
  const SUM_TICK = 3, SUM_EV = 4;
  const LABEL = /\):(?<v>.*)$/;
  const HEADINGS = {
    visual: /^\s*Kiểm tra bên ngoài/i,
    ir: /^\s*Đo điện trở cách điện/i,
    leak: /^\s*Đo dòng rò tổng/i,
    ref: /^\s*Đo điện áp AC\s*\/\s*DC/i,
    counter: /^\s*Kiểm tra thiết bị đếm sét/i,
    loss: /^\s*Đo tổn hao công suất/i,
  };
  const HEAD_NAMES = { visual: 'Kiểm tra bên ngoài', ir: 'Đo điện trở cách điện', leak: 'Đo dòng rò tổng ở điện áp vận hành',
    ref: 'Đo điện áp AC/DC tại dòng điện tham chiếu', counter: 'Kiểm tra thiết bị đếm sét và đồng hồ đo dòng rò', loss: 'Đo tổn hao công suất' };
  const INSTRUMENTS = /THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing\s+instruments/i;

  const str = x => (x === undefined || x === null ? '' : String(x).trim());
  const withUnit = (s, unit, re) => (s && !re.test(s) ? `${s} ${unit}` : s);
  const dmy = s => { const iso = Common.isoDate(s); if (!iso) return null; const [y, m, d] = iso.split('-'); return { d, m, y }; };

  function check(tpl) {
    const miss = [];
    const t0 = tpl.tables[0];
    if (!t0 || !/CHỐNG\s+SÉT/i.test(t0.textContent)) miss.push('bảng thông tin chung "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN"');
    ['visual', 'ir', 'leak', 'ref', 'counter', 'loss'].forEach(id => { if (!tpl.bodyPara(HEADINGS[id])) miss.push(`đề mục "${HEAD_NAMES[id]}"`); });
    return miss;
  }

  function fill(tpl, { state, res, schema }) {
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg;
    const out = Report.decimal(cfg.decSep);
    const miss = [];
    let cells = 0;
    const txt = k => str(v[k]);
    const has = k => txt(k) !== '';
    const skipped = id => Report.isSkipped(state, id);
    const PH = schema.phases;

    // ---- trang 1
    const put = (pos, re, value, label) => {
      value = str(value);
      if (!value) return;
      if (tpl.writeField({ t: 0, r: pos[0], c: pos[1], re }, value)) cells++; else miss.push(label);
    };
    const serA = txt('meta.serial');
    const own = PH.map(ph => txt(ph === 'A' ? 'meta.serial' : `meta.serial${ph}`));
    const serialText = own.slice(1).some(s => s && s !== serA) ? PH.map((ph, i) => (own[i] ? `Pha ${ph}: ${own[i]}` : '')).filter(Boolean).join(', ') : serA;
    put(T0.project, LABEL, txt('meta.project'), 'Tên dự án');
    put(T0.site, LABEL, txt('meta.site'), 'Vị trí lắp đặt');
    put(T0.manuf, LABEL, txt('meta.manuf'), 'Hãng sản xuất');
    put(T0.type, LABEL, txt('meta.type'), 'Kiểu loại');
    put(T0.year, LABEL, txt('meta.year'), 'Năm sản xuất');
    put(T0.voltage, LABEL, withUnit(txt('meta.voltage'), 'kV', /kV/i), 'Điện áp định mức');
    put(T0.idn, LABEL, withUnit(txt('meta.idn'), 'kA', /kA/i), 'Dòng phóng danh định');
    put(T0.uc, LABEL, withUnit(txt('meta.uc'), 'kV', /kV/i), 'Điện áp vận hành liên tục');
    put(T0.serial, LABEL, serialText, 'Số chế tạo');
    put(T0.reason, /thí nghiệm:(?<v>.*)$/, txt('meta.reason'), 'Lý do kiểm định');
    const date = dmy(txt('meta.date'));
    put(T0.date, LABEL, date ? `${date.d}/${date.m}/${date.y}` : txt('meta.date'), 'Ngày thí nghiệm');
    put(T0.ambient, /\(Temp\.?\)\s*=(?<v>\s*)ºC/, out(txt('meta.ambT')), 'Nhiệt độ môi trường');
    put(T0.ambient, /\(Humidity\)\s*=(?<v>\s*)%/, out(txt('meta.hum')), 'Độ ẩm');
    put(T0.remark, LABEL, txt('meta.remark'), 'Ghi chú');
    put(T0.conclusion, LABEL, txt('meta.conclusion') || CsvEvaluate.autoConclusion(res, schema, state), 'Kết luận');
    if (date) {
      put(T0.sign, /ngày(?<v>\s*)tháng/, date.d, 'Ngày ký');
      put(T0.sign, /tháng(?<v>\s*)năm/, date.m, 'Tháng ký');
      put(T0.sign, /năm(?<v>\s*)(?:\/|$)/, date.y, 'Năm ký');
    }
    const sum = state.sum || {};
    schema.sections.forEach(s => {
      const S = res.sec[s.id] || {};
      const off = skipped(s.id);
      const tick = !off && ((sum.tick || {})[s.id] ?? !!S.status);
      const ev = (sum.ev || {})[s.id];
      const row = SUM_ROW0 + s.no;
      if (tpl.setCellText(tpl.cell([0], row, SUM_TICK), tick ? '✓' : '')) cells += tick ? 1 : 0;
      tpl.setCellText(tpl.cell([0], row, SUM_EV), off || ev === '—' ? '' : (ev || (tick ? S.text || '' : '')));
    });

    // ---- phần kết quả
    const grid = id => Common.findGrid(schema, id);
    const cell = k => { const x = txt(k); if (x) cells++; return out(x); };
    const p = (text, o) => Object.assign({ type: 'p', text, size: SIZE }, o);
    const table = (head, rows, widths, o) => Object.assign({ type: 'table', head, rows, widths, size: SIZE - 1 }, o);
    const phaseHead = PH.map(ph => `Pha ${ph}\n(Phase ${ph})`);
    // đề mục cột / nhãn hàng: chữ người dùng sửa trên bảng nhập (Report.lbl), chưa sửa → mặc định song ngữ của mẫu
    const phHead = g => PH.map((ph, i) => Report.lbl(g.cols.find(c => c.k === ph), phaseHead[i]));
    const rowHas = (g, r) => g.cols.some(c => has(`${g.id}.${r.k}.${c.k}`));
    const phaseTable = (g, labelOf, first = 'Hạng mục\n(Test items)') => {
      const rs = g.rows.filter(r => PH.some(ph => has(`${g.id}.${r.k}.${ph}`)));
      return rs.length ? table([first].concat(phHead(g)), rs.map(r => [Report.lbl(r, labelOf(r))].concat(PH.map(ph => cell(`${g.id}.${r.k}.${ph}`)))), [3900, 1800, 1800, 1800], { left: [0] }) : null;
    };
    const blocks = {};
    const NOT_DONE = [p('Không thực hiện.', { italic: true })];

    // 1. Bên ngoài + nhiệt độ 3 pha
    if (skipped('visual')) blocks.visual = NOT_DONE;
    else {
      const list = [];
      if (has('visual.text')) list.push(p(txt('visual.text')));
      const th = phaseTable(grid('csv.therm'), () => 'Nhiệt độ điểm nóng nhất (°C)\n(Hot spot temperature)');
      if (th) list.push(p('Kiểm tra nhiệt độ bằng camera nhiệt:', { keepNext: true }), th);
      if (list.length) blocks.visual = list;
    }

    // 2. Cách điện: bảng Phần tử | A | B | C | Ghi chú (điện áp đo)
    const ir = grid('csv.ir');
    if (skipped('ir')) blocks.ir = NOT_DONE;
    else {
      const rs = ir.rows.filter(r => PH.some(ph => has(`csv.ir.${r.k}.${ph}`)));
      if (rs.length) {
        const rowOf = r => [r.label].concat(PH.map(ph => cell(`csv.ir.${r.k}.${ph}`)), [`Đo ở ${out(txt(`csv.ir.${r.k}.u`) || r.u)} VDC`]);
        const head = ['Phần tử\n(Elements)'].concat(phHead(ir), ['Ghi chú\n(Remarks)']);
        const W = [2900, 1500, 1500, 1500, 1900];
        const all = rs.filter(r => r.k === 'all'), each = rs.filter(r => r.k !== 'all');
        const list = has('ir.t') ? [p(`Đo ở nhiệt độ: t = ${out(txt('ir.t'))} oC.`, { keepNext: true })] : [];
        if (all.length) list.push(p('Đo trên toàn bộ chống sét van:', { keepNext: true }), table(head, all.map(rowOf), W, { left: [0] }));
        if (each.length) list.push(p('Đo trên từng phần tử của chống sét van:', { keepNext: true }), table(head, each.map(rowOf), W, { left: [0] }));
        blocks.ir = list;
      }
    }

    // 3. Dòng rò
    const LEAK_LBL = { it: 'Dòng rò tổng Irò (Total leakage current) (mA)', im: 'Irò trên đồng hồ dòng rò (Leakage meter reading) (mA)',
      i0: 'Irò* sau đóng điện lần đầu (Initial total leakage current) (mA)', ir: 'Thành phần điện trở (Resistive current) (µA)',
      ir0: 'Thành phần điện trở khởi đầu (Initial resistive current) (µA)', i3: 'Sóng hài bậc 3 (3rd harmonic current) (µA)' };
    if (skipped('leak')) blocks.leak = NOT_DONE;
    else {
      const t = phaseTable(grid('csv.leak'), r => LEAK_LBL[r.k]);
      if (t) {
        const line = [has('leak.u') ? `Điện áp đặt khi đo: ${out(txt('leak.u'))} kV.` : '', txt('leak.online') ? `Cách đo: ${txt('leak.online')}.` : ''].filter(Boolean).join(' ');
        blocks.leak = (line ? [p(line, { keepNext: true })] : []).concat(p('Đo trên toàn bộ chống sét van:', { keepNext: true }), t);
      }
    }

    // 4. Điện áp tham chiếu
    const REF_LBL = { iref: 'Dòng điện tham chiếu Iref (Reference current) (mA)', uref: 'Điện áp tham chiếu Uref (Reference voltage) (kV)' };
    if (skipped('ref')) blocks.ref = NOT_DONE;
    else {
      const t = phaseTable(grid('csv.ref'), r => REF_LBL[r.k]);
      if (t) blocks.ref = (txt('ref.kind') ? [p(`Điện áp ${txt('ref.kind')}.`, { keepNext: true })] : []).concat(p('Đo trên toàn bộ chống sét van:', { keepNext: true }), t);
    }

    // 5. Bộ đếm sét, đồng hồ dòng rò
    if (skipped('counter')) blocks.counter = NOT_DONE;
    else {
      const CNT = { before: 'Số đếm trước khi thử (Counter reading before test)', after: 'Số đếm sau khi thử (Counter reading after test)' };
      const OKL = { meter: 'Kiểm tra đồng hồ đo dòng rò (Earth leakage device check)', cnt: 'Kiểm tra bộ đếm sét (Counter device check)' };
      const a = phaseTable(grid('csv.cnt'), r => CNT[r.k]), b = phaseTable(grid('csv.cntok'), r => OKL[r.k]);
      if (a || b) {
        if (a && b) b.rows.forEach(r => a.rows.push(r));
        blocks.counter = [(a || b)];
      }
    }

    // 6. Tổn hao công suất: Pha | Phần tử | I | P | C | Điện áp đo | Sơ đồ đo
    const loss = grid('csv.loss');
    if (skipped('loss')) blocks.loss = NOT_DONE;
    else {
      const rs = loss.rows.filter(r => rowHas(loss, r));
      if (rs.length) {
        const LH = { i: 'I (µA)', p: 'P (mW)', c: 'C (pF)', u: 'Điện áp đo\n(kVAC)\n(Test voltage)', mode: 'Sơ đồ đo' };
        blocks.loss = [table(['Pha\n(Phase)', 'Phần tử\n(Elements)'].concat(['i', 'p', 'c', 'u', 'mode'].map(k => Report.lbl(loss.cols.find(c => c.k === k), LH[k]))),
          rs.map(r => [r.ph, String(r.e)].concat(['i', 'p', 'c', 'u', 'mode'].map(c => cell(`csv.loss.${r.k}.${c}`)))), [1100, 1300, 1400, 1400, 1400, 1500, 1200])];
      }
    }

    const fallback = tpl.bodyPara(INSTRUMENTS);
    Object.keys(HEADINGS).reverse().forEach(id => {
      const list = blocks[id];
      if (!list || !list.length) return;
      const el = tpl.bodyPara(HEADINGS[id]);
      if (el) { tpl.insertBlocksAfter(el, list); return; }
      const s = schema.sections.find(x => x.id === id);
      const title = p(`${s ? s.title : id}:`, { bold: true, keepNext: true });
      if (fallback) tpl.insertBlocksBefore(fallback, [title].concat(list)); else tpl.appendBlocks([title].concat(list));
      miss.push(`đề mục "${s ? s.title : id}" (đã chèn trước phần thiết bị thí nghiệm)`);
    });
    return { cells, miss };
  }

  window.CsvReport = { fill, check, HEADINGS, T0 };
})();
