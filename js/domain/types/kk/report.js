// Kháng điện khô (KK) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng 4 hạng mục, các đề mục kết
// quả, thiết bị thí nghiệm). App dựng bảng số liệu theo kết cấu (tầng T1, T1+T2… hoặc pha A, B, C) và chèn ngay sau đề mục.
// Đề mục cột, nhãn hàng dùng nhãn người dùng đã sửa khi nhập liệu (giữ nhãn gốc song ngữ khi chưa sửa).
// Mẫu trống nằm ngoài repo (Template/KK, tạo từ BBTN kháng khô của đơn vị đã xóa số liệu; bảng trong khung text box đã bỏ).
(function () {
  'use strict';

  const SIZE = 11;
  // Trang 1 (bảng 0): hàng, cột lưới
  const T0 = {
    project: [2, 0], site: [3, 0], manuf: [4, 0], serial: [4, 2], year: [5, 0], type: [5, 2], current: [6, 0], voltage: [6, 2],
    lr: [7, 0], zr: [7, 2], reason: [8, 0], date: [8, 2], ambient: [9, 0], remark: [15, 0], conclusion: [16, 0], sign: [17, 0],
  };
  const SUM_ROW0 = 10; // hàng hạng mục thứ n = 10 + n
  const SUM_TICK = 3, SUM_EV = 4;
  const LABEL = /\):(?<v>.*)$/;
  const HEADINGS = {
    visual: /^\s*Kiểm tra bên ngoài/i,
    ir: /^\s*Đo điện trở cách điện/i,
    dcr: /^\s*(Đo\s+)?Điện trở một chiều/i,
    imp: /^\s*Đo trở kháng/i,
  };
  const HEAD_NAMES = { visual: 'Kiểm tra bên ngoài', ir: 'Đo điện trở cách điện', dcr: 'Điện trở một chiều cuộn dây', imp: 'Đo trở kháng' };
  const INSTRUMENTS = /THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing\s+instruments/i;
  // Nhãn gốc song ngữ (in khi người dùng chưa sửa nhãn)
  const ROW_EN = {
    'kk.dcr.r': 'Điện trở 1 chiều (mΩ)\n(DC resistance)',
    'kk.imp.z': 'Trở kháng (Ω)\n(Impedance)',
    'kk.imp.l': 'Điện cảm (mH)\n(Inductance)',
  };

  const str = x => (x === undefined || x === null ? '' : String(x).trim());
  const withUnit = (s, unit, re) => (s && !re.test(s) ? `${s} ${unit}` : s);
  const dmy = s => { const iso = Common.isoDate(s); if (!iso) return null; const [y, m, d] = iso.split('-'); return { d, m, y }; };

  function check(tpl) {
    const miss = [];
    const t0 = tpl.tables[0];
    if (!t0 || !/KHÁNG\s+KHÔ|Air\s+core\s+reactor/i.test(t0.textContent)) miss.push('bảng thông tin chung "BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ"');
    Object.keys(HEADINGS).forEach(id => { if (!tpl.bodyPara(HEADINGS[id])) miss.push(`đề mục "${HEAD_NAMES[id]}"`); });
    return miss;
  }

  // Đề mục cột: nhãn đã sửa giữ nguyên; nhãn gốc "Pha X" thêm dòng tiếng Anh
  const colHead = c => (c.defLabel !== undefined && c.label !== c.defLabel ? c.label : /^Pha ([ABC])$/.test(c.label) ? `${c.label}\n(Phase ${c.label.slice(-1)})` : c.label);
  const rowHead = (gid, r) => (r.defLabel !== undefined && r.label !== r.defLabel ? r.label : ROW_EN[`${gid}.${r.k}`] || r.label);

  function fill(tpl, { state, res, schema }) {
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg, calc = res.calc || {};
    const out = Report.decimal(cfg.decSep);
    const miss = [];
    let cells = 0;
    const txt = k => str(v[k]);
    const has = k => txt(k) !== '';
    const skipped = id => Report.isSkipped(state, id);
    const ki = schema.kind === 'ki';

    // ---- trang 1
    const put = (pos, re, value, label) => {
      value = str(value);
      if (!value) return;
      if (tpl.writeField({ t: 0, r: pos[0], c: pos[1], re }, value)) cells++; else miss.push(label);
    };
    const serials = (ki ? ['meta.serial', 'meta.serialB', 'meta.serialC'] : ['meta.serial']).map(txt).filter(Boolean);
    put(T0.project, LABEL, txt('meta.project'), 'Tên dự án');
    put(T0.site, LABEL, txt('meta.site'), 'Vị trí lắp đặt');
    put(T0.manuf, LABEL, txt('meta.manuf'), 'Hãng sản xuất');
    put(T0.serial, LABEL, [...new Set(serials)].join(', '), 'Số chế tạo');
    put(T0.year, LABEL, txt('meta.year'), 'Năm sản xuất');
    put(T0.type, LABEL, txt('meta.type'), 'Kiểu loại');
    put(T0.current, LABEL, withUnit(txt('meta.current'), 'A', /A\)?\s*$/), 'Dòng định mức');
    put(T0.voltage, LABEL, withUnit(txt('meta.voltage'), 'kV', /kV/i), 'Điện áp định mức');
    put(T0.lr, LABEL, withUnit(out(txt('meta.lr')), 'mH', /mH/i), 'Điện cảm định mức');
    put(T0.zr, LABEL, withUnit(out(txt('meta.zr')), 'Ω', /Ω|ohm/i), 'Trở kháng định mức');
    put(T0.reason, LABEL, txt('meta.reason'), 'Lý do thí nghiệm');
    const date = dmy(txt('meta.date'));
    put(T0.date, LABEL, date ? `${date.d}/${date.m}/${date.y}` : txt('meta.date'), 'Ngày thí nghiệm');
    put(T0.ambient, /\(Temp\.?\)\s*=(?<v>\s*)ºC/, out(txt('meta.ambT')), 'Nhiệt độ môi trường');
    put(T0.ambient, /\(Humidity\)\s*=(?<v>\s*)%/, out(txt('meta.hum')), 'Độ ẩm');
    put(T0.remark, LABEL, txt('meta.remark'), 'Ghi chú');
    put(T0.conclusion, LABEL, txt('meta.conclusion') || KkEvaluate.autoConclusion(res, schema, state), 'Kết luận');
    if (date) {
      put(T0.sign, /ngày(?<v>\s*)tháng/, date.d, 'Ngày ký');
      put(T0.sign, /tháng(?<v>\s*)năm/, date.m, 'Tháng ký');
      put(T0.sign, /năm(?<v>\s*)(?:\/|$)/, date.y, 'Năm ký');
    }
    // bảng hạng mục: 4 hàng cố định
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
    const blocks = {};
    const NOT_DONE = [p('Không thực hiện.', { italic: true })];
    const tempLine = k => (has(k) ? [p(`Đo ở nhiệt độ: t = ${out(txt(k))} oC.`, { keepNext: true })] : []);
    const widthsFor = n => { const first = 3000, rest = Math.floor(6200 / Math.max(1, n)); return [first].concat(Array(n).fill(rest)); };

    // 1. Bên ngoài
    if (skipped('visual')) blocks.visual = NOT_DONE;
    else if (has('visual.text')) blocks.visual = [p(txt('visual.text'))];

    // 2. Cách điện: Điện áp đo (V) | các cột (kháng hạn dòng: pha; kháng trung tính: một giá trị)
    const ir = grid('kk.ir');
    if (skipped('ir')) blocks.ir = NOT_DONE;
    else {
      const vc = ir.cols.filter(c => c.k !== 'u');
      const rs = ir.rows.filter(r => vc.some(c => has(`kk.ir.${r.k}.${c.k}`)));
      if (rs.length) {
        const head = ['Điện áp đo (V)\n(Test voltage)'].concat(vc.map(c => (c.k === 'r' && c.label === c.defLabel ? 'Điện trở cách điện (MΩ)\n(Insulation resistance)' : colHead(c))));
        blocks.ir = tempLine('ir.t').concat(table(head, rs.map(r => [out(txt(`kk.ir.${r.k}.u`) || r.u)].concat(vc.map(c => cell(`kk.ir.${r.k}.${c.k}`)))),
          vc.length === 1 ? [3000, 4000] : [2400].concat(vc.map(() => Math.floor(6800 / vc.length)))));
      }
    }

    // 3. R một chiều: Đối tượng đo | cột đo; hàng đo + hàng quy đổi (app tính) + hàng NSX (nếu có)
    const dcr = grid('kk.dcr');
    if (skipped('dcr')) blocks.dcr = NOT_DONE;
    else if (dcr.cols.some(c => has(`kk.dcr.r.${c.k}`))) {
      const head = ['Đối tượng đo\n(Tested terminals)'].concat(dcr.cols.map(colHead));
      const rR = dcr.rows.find(r => r.k === 'r'), rF = dcr.rows.find(r => r.k === 'fx');
      const rows = [[rowHead('kk.dcr', rR)].concat(dcr.cols.map(c => cell(`kk.dcr.r.${c.k}`)))];
      const t0 = has('dcr.t0') ? out(txt('dcr.t0')) : '20';
      if (dcr.cols.some(c => str(calc[`kk.dcr0.r0.${c.k}`]))) rows.push([`Quy đổi về ${t0} oC (mΩ)\n(Corrected to ${t0} oC)`].concat(dcr.cols.map(c => out(str(calc[`kk.dcr0.r0.${c.k}`])))));
      if (dcr.cols.some(c => has(`kk.dcr.fx.${c.k}`))) rows.push([rF.label !== rF.defLabel ? rF.label : 'Giá trị nhà sản xuất (mΩ)\n(Factory value)'].concat(dcr.cols.map(c => cell(`kk.dcr.fx.${c.k}`))));
      blocks.dcr = tempLine('dcr.t').concat(table(head, rows, widthsFor(dcr.cols.length), { left: [0] }));
    }

    // 4. Trở kháng, điện cảm
    const imp = grid('kk.imp');
    if (skipped('imp')) blocks.imp = NOT_DONE;
    else {
      const rs = imp.rows.filter(r => r.k !== 'zn' && imp.cols.some(c => has(`kk.imp.${r.k}.${c.k}`)));
      if (rs.length) {
        const head = ['Đối tượng đo\n(Tested terminals)'].concat(imp.cols.map(colHead));
        blocks.imp = [table(head, rs.map(r => [rowHead('kk.imp', r)].concat(imp.cols.map(c => cell(`kk.imp.${r.k}.${c.k}`)))), widthsFor(imp.cols.length), { left: [0] })];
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

  window.KkReport = { fill, check, HEADINGS, T0 };
})();
