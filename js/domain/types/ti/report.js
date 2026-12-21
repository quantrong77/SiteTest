// Biến dòng điện (TI) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng hạng mục, các đề mục
// kết quả, thiết bị thí nghiệm). Mẫu không có bảng số liệu: app dựng bảng theo số cuộn / đầu phân dòng đã cấu hình và
// chèn ngay sau đề mục tương ứng. Mẫu trống nằm ngoài repo (Template/TI), nạp qua js/embedded.js hoặc "Chọn file template…".
(function () {
  'use strict';

  const PH = ['A', 'B', 'C'];
  const SIZE = 11;
  // Trang 1 (bảng 0): hàng, cột lưới
  const T0 = {
    project: [2, 0], site: [3, 0], manuf: [4, 0], serial: [4, 2], year: [5, 0], type: [5, 2], burden: [6, 0], voltage: [6, 2],
    current: [7, 0], class: [7, 2], ratio: [8, 0], reason: [9, 0], date: [9, 2], ambient: [10, 0], remark: [20, 0], conclusion: [21, 0], sign: [22, 0],
  };
  const SUM_ROW0 = 11; // hàng hạng mục thứ n = 11 + n
  const SUM_TICK = 3, SUM_EV = 4;
  const LABEL = /\):(?<v>.*)$/; // "Nhãn (English): giá trị"
  // Đề mục kết quả trong thân văn bản (thứ tự theo mục của schema)
  const HEADINGS = {
    visual: /^\s*Kiểm tra bên ngoài/i,
    ir: /^\s*Đo điện trở cách điện/i,
    tgd: /^\s*Hệ số tổn hao điện môi/i,
    ex: /^\s*Đặc tính từ ho[áa]/i,
    pol: /^\s*Kiểm tra ký hiệu đầu cực/i,
    ratio: /^\s*Tỷ số biến/i,
    dcr: /^\s*Điện trở một chiều/i,
    hv: /^\s*Thí nghiệm điện thế xoay chiều/i,
  };
  const HEAD_NAMES = { visual: 'Kiểm tra bên ngoài', ir: 'Đo điện trở cách điện', tgd: 'Hệ số tổn hao điện môi tgδ', ex: 'Đặc tính từ hoá',
    pol: 'Kiểm tra ký hiệu đầu cực tính', ratio: 'Tỷ số biến', dcr: 'Điện trở một chiều', hv: 'Thí nghiệm điện thế xoay chiều' };
  const INSTRUMENTS = /THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing\s+instruments/i;
  const T_SLOT = /t\s*=(?<v>\s*)o\s*C/; // "Đo ở nhiệt độ t =  oC"

  const str = x => (x === undefined || x === null ? '' : String(x).trim());
  const withUnit = (s, unit, re) => (s && !re.test(s) ? `${s} ${unit}` : s);
  const dmy = s => { const iso = Common.isoDate(s); if (!iso) return null; const [y, m, d] = iso.split('-'); return { d, m, y }; };

  // Mẫu có đủ trang 1 và các đề mục không: danh sách thiếu (rỗng = dùng được)
  function check(tpl) {
    const miss = [];
    const t0 = tpl.tables[0];
    if (!t0 || !/BIẾN\s+DÒNG/i.test(t0.textContent)) miss.push('bảng thông tin chung "BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN"');
    Object.entries(HEADINGS).forEach(([id, re]) => { if (!tpl.bodyPara(re)) miss.push(`đề mục "${HEAD_NAMES[id]}"`); });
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

    // ---- trang 1
    const put = (pos, re, value, label) => {
      value = str(value);
      if (!value) return;
      if (tpl.writeField({ t: 0, r: pos[0], c: pos[1], re }, value)) cells++; else miss.push(label);
    };
    const serials = PH.map(ph => txt(ph === 'A' ? 'meta.serial' : `meta.serial${ph}`)).filter(Boolean);
    put(T0.project, LABEL, txt('meta.project'), 'Tên dự án');
    put(T0.site, LABEL, txt('meta.site'), 'Vị trí lắp đặt');
    put(T0.manuf, LABEL, txt('meta.manuf'), 'Hãng sản xuất');
    put(T0.serial, LABEL, serials.join(', '), 'Số chế tạo');
    put(T0.year, LABEL, txt('meta.year'), 'Năm sản xuất');
    put(T0.type, LABEL, txt('meta.type'), 'Kiểu loại');
    put(T0.burden, LABEL, withUnit(txt('meta.burden'), 'VA', /VA/i), 'Công suất');
    put(T0.voltage, LABEL, withUnit(txt('meta.voltage'), 'kV', /kV/i), 'Điện áp định mức');
    put(T0.current, LABEL, withUnit(txt('meta.current'), 'A', /[A-Za-z]/), 'Dòng định mức');
    put(T0.class, LABEL, txt('meta.class'), 'Cấp chính xác');
    put(T0.ratio, LABEL, withUnit(txt('meta.ratio'), '(A/A)', /A\s*\/\s*A/i), 'Tỷ số biến');
    put(T0.reason, LABEL, txt('meta.reason'), 'Lý do thí nghiệm');
    const date = dmy(txt('meta.date'));
    put(T0.date, LABEL, date ? `${date.d}/${date.m}/${date.y}` : txt('meta.date'), 'Ngày thí nghiệm');
    put(T0.ambient, /\(Temp\.?\)\s*=(?<v>\s*)ºC/, out(txt('meta.ambT')), 'Nhiệt độ môi trường');
    put(T0.ambient, /\(Humidity\)\s*=(?<v>\s*)%/, out(txt('meta.hum')), 'Độ ẩm');
    put(T0.remark, LABEL, txt('meta.remark'), 'Ghi chú');
    put(T0.conclusion, LABEL, txt('meta.conclusion') || TiEvaluate.autoConclusion(res, schema, state), 'Kết luận');
    if (date) {
      put(T0.sign, /ngày(?<v>\s*)tháng/, date.d, 'Ngày ký');
      put(T0.sign, /tháng(?<v>\s*)năm/, date.m, 'Tháng ký');
      put(T0.sign, /năm(?<v>\s*)$/, date.y, 'Năm ký');
    }
    // bảng hạng mục: ✓ và đánh giá (người dùng chọn ở Tổng hợp, không thì theo đánh giá của app)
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

    // ---- phần kết quả: bảng dựng theo cấu hình, chèn sau đề mục
    const grid = id => Common.findGrid(schema, id);
    const cell = k => { const x = txt(k); if (x) cells++; return out(x); };
    const anyIn = (g, cols) => g.rows.some(r => (cols || g.cols).some(c => has(`${g.id}.${r.k}.${c.k}`)));
    const p = (text, o) => Object.assign({ type: 'p', text, size: SIZE }, o);
    const table = (head, rows, widths, o) => Object.assign({ type: 'table', head, rows, widths, size: SIZE - 1 }, o);
    const phaseHead = PH.map(ph => `Pha ${ph}\n(Phase ${ph})`);
    // đề mục cột / nhãn hàng người dùng sửa trên bảng nhập (Report.lbl); chưa sửa → chữ mặc định của mẫu
    const colOf = (g, k) => g && g.cols.find(c => c.k === k);
    const phHead = g => PH.map((ph, i) => Report.lbl(colOf(g, ph), phaseHead[i]));
    const blocks = {};
    const NOT_DONE = [p('Không thực hiện.', { italic: true })];
    const term = r => `${r.w}S1-${r.w}S${r.s}`;

    // 1. Kiểm tra bên ngoài
    if (skipped('visual')) blocks.visual = NOT_DONE;
    else if (has('visual.text')) blocks.visual = [p(txt('visual.text'))];

    // 2. Điện trở cách điện
    const ir = grid('ti.ir');
    if (skipped('ir')) blocks.ir = NOT_DONE;
    else if (anyIn(ir)) {
      blocks.ir = (has('ir.u') ? [p(`Điện áp đo cuộn thứ cấp: ${out(txt('ir.u'))} V DC`)] : [])
        .concat(table(['Cuộn dây\n(Winding)'].concat(phHead(ir)), ir.rows.map(r => [r.label].concat(PH.map(ph => cell(`ti.ir.${r.k}.${ph}`)))),
          [4042, 2000, 2000, 2000], { left: [0] }));
    }

    // 3. tgδ và điện dung
    if (skipped('tgd')) blocks.tgd = NOT_DONE;
    else {
      const list = [];
      ['tgd.s1', 'tgd.s2'].forEach((gid, i) => {
        const g = grid(gid);
        if (!anyIn(g)) return;
        const dflt = g.cols.find(c => c.k === 'd').placeholder;
        list.push(p(`Sơ đồ ${i + 1}:`, { keepNext: true }), table(
          ['Pha\n(Phase)', 'Điện áp đo (kV)\n(Test voltage)', 'Tgδ (%)\n(%DF)', 'Điện dung (pF)\n(Capacitance)', 'Sơ đồ đo\n(Test diagram)'],
          g.rows.filter(r => g.cols.some(c => has(`${gid}.${r.k}.${c.k}`))).map(r => [Report.lbl(r, r.k)].concat(['u', 'tgd', 'c'].map(c => cell(`${gid}.${r.k}.${c}`)), txt(`${gid}.${r.k}.d`) || dflt)),
          [1205, 2209, 2209, 2209, 2209]));
      });
      if (list.length) blocks.tgd = list;
    }

    // 4. Đặc tính từ hóa: mỗi pha một bảng, mỗi cuộn hai hàng U (V) / I (mA)
    if (skipped('ex')) blocks.ex = NOT_DONE;
    else {
      const list = [];
      PH.forEach(ph => {
        const g = grid(`ti.ex.${ph}`);
        if (!g || !anyIn(g)) return;
        const knee = anyIn(g, g.cols.filter(c => c.k === 'p4'));
        const cols = g.cols.filter(c => knee || c.k !== 'p4');
        const head = ['Cuộn dây – đại lượng'].concat(cols.map(c => Report.lbl(c, c.k === 'p4' ? 'Điểm khuỷu' : `Điểm ${c.k.slice(1)}`)));
        const w0 = 2842, wi = Math.floor(7200 / cols.length);
        list.push(p(`+ Pha ${ph}`, { keepNext: true }), table(head, g.rows.map(r => [r.label].concat(cols.map(c => cell(`${g.id}.${r.k}.${c.k}`)))),
          [w0].concat(cols.map(() => wi)), { left: [0] }));
      });
      if (list.length) blocks.ex = list;
    }

    // 6. Tỷ số biến: tỷ số đo và sai số (%) so với tỷ số định mức
    const ratio = grid('ti.ratio');
    if (skipped('ratio')) blocks.ratio = NOT_DONE;
    else if (anyIn(ratio, ratio.cols.filter(c => c.phase))) {
      let lastW = null;
      const rows = ratio.rows.map(r => {
        const first = r.w !== lastW; lastW = r.w;
        return [first ? String(r.w) : '', term(r)].concat(PH.flatMap(ph => {
          const k = `ti.ratio.${r.k}.${ph}`;
          return [cell(k), out(txt(`${k}e`) || str(res.calc[`${k}e`]))];
        }));
      });
      blocks.ratio = [table(
        ['Cuộn dây\n(Winding)', 'Đầu phân dòng\n(Terminal)'].concat(PH.flatMap(ph => [Report.lbl(colOf(ratio, ph), `Pha ${ph} (Phase ${ph})`), ''])),
        rows, [982, 1441, 1304, 1236, 1304, 1236, 1304, 1236],
        { head2: ['', ''].concat(PH.flatMap(() => ['Tỷ số đo\n(Meas. value)', 'Sai số (%)\n(Ratio error)'])), mergeHead: [[2, 2], [4, 2], [6, 2]] })];
    }

    // 7. R một chiều: ghi giá trị quy về 75 °C khi có nhiệt độ đo (như BBTN của đơn vị)
    const dcr = grid('ti.dcr');
    const tD = Common.toNum(v['dcr.t']);
    const dcrOk = Common.ok(tD);
    if (skipped('dcr')) blocks.dcr = NOT_DONE;
    else if (anyIn(dcr)) {
      if (!dcrOk) miss.push('R một chiều: chưa nhập nhiệt độ đo — ghi giá trị đo, chưa quy về 75 °C');
      let lastW = null;
      const at75 = k => {
        const m = Common.toNum(v[k]);
        if (!dcrOk || !Common.ok(m)) return cell(k);
        cells++;
        const digits = Math.max(3, (txt(k).split(/[.,]/)[1] || '').length);
        return out((m * (235 + 75) / (235 + tD)).toFixed(digits));
      };
      blocks.dcr = [table(['Cuộn dây\n(Winding)', 'Đầu phân dòng\n(Terminal)'].concat(phHead(dcr)),
        dcr.rows.map(r => { const first = r.w !== lastW; lastW = r.w; return [first ? String(r.w) : '', term(r)].concat(PH.map(ph => at75(`ti.dcr.${r.k}.${ph}`))); }),
        [2009, 2009, 2009, 2009, 2009])];
    }

    // 8. Thử điện áp xoay chiều cuộn thứ cấp
    const hv = grid('hv.meas');
    if (skipped('hv')) blocks.hv = NOT_DONE;
    else if (anyIn(hv)) {
      blocks.hv = [table(['Pha\n(Phase)', 'Điện áp thử (kV)\n(Test voltage)', 'Thời gian (s)\n(Duration)', 'Kết quả\n(Result)'],
        hv.rows.filter(r => hv.cols.some(c => has(`hv.meas.${r.k}.${c.k}`))).map(r => [Report.lbl(r, r.k), cell(`hv.meas.${r.k}.u`), cell(`hv.meas.${r.k}.t`), txt(`hv.meas.${r.k}.res`)]),
        [1600, 2814, 2814, 2814])];
    }

    // nhiệt độ đo ở đề mục (ghi trước khi chèn bảng)
    const slot = (id, value, label) => {
      const el = tpl.bodyPara(HEADINGS[id]);
      if (!el || !value) return;
      if (tpl.setSlot(el, T_SLOT, value)) cells++; else miss.push(label);
    };
    if (!skipped('ir')) slot('ir', out(txt('ir.t')), 'Nhiệt độ đo cách điện');
    if (!skipped('tgd')) slot('tgd', out(txt('tgd.t')), 'Nhiệt độ đo tgδ');
    if (!skipped('dcr') && dcrOk) slot('dcr', `${out(txt('dcr.t'))} oC, quy đổi về 75`, 'Nhiệt độ đo R một chiều');
    // cực tính: kết quả ghi tiếp sau đề mục
    if (!skipped('pol') && has('pol.text')) {
      const el = tpl.bodyPara(HEADINGS.pol);
      if (el && tpl.setSlot(el, /markings\)\s*:(?<v>.*)$/i, txt('pol.text'))) cells++;
      else blocks.pol = [p(txt('pol.text'))];
    } else if (skipped('pol')) blocks.pol = NOT_DONE;

    // chèn bảng: theo thứ tự ngược để đề mục sau không bị dời khi tìm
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

  window.TiReport = { fill, check, HEADINGS, T0 };
})();
