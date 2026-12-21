// Máy cắt SF6 (MC) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng 10 hạng mục, các đề mục kết quả,
// thiết bị thí nghiệm). App dựng bảng số liệu theo số chỗ cắt, số bộ truyền động, số cuộn cắt, PIR, tụ phân áp và chèn ngay sau
// đề mục; MC nhiều chỗ cắt ghi trong ô pha dạng "A1:… A2:…" như template. Mẫu trống nằm ngoài repo (Template/MC).
(function () {
  'use strict';

  const SIZE = 11;
  // Trang 1 (bảng 0): hàng, cột lưới
  const T0 = {
    project: [2, 0], site: [3, 0], manuf: [4, 0], serial: [4, 2], year: [5, 0], type: [5, 2], voltage: [6, 0], current: [6, 2],
    isc: [7, 0], mech: [8, 0], reason: [9, 0], date: [9, 2], ambient: [10, 0], remark: [22, 0], conclusion: [23, 0], sign: [24, 0],
  };
  const SUM_ROW0 = 11; // hàng hạng mục thứ n = 11 + n
  const SUM_TICK = 3, SUM_EV = 4;
  const LABEL = /\):(?<v>.*)$/;
  const HEADINGS = {
    visual: /^\s*Kiểm tra bên ngoài/i,
    ir: /^\s*Đo điện trở cách điện/i,
    coil: /^\s*Đo điện trở 1 chiều cuộn đóng|^\s*Đo điện trở một chiều cuộn đóng/i,
    motor: /^\s*Kiểm tra động cơ tích năng/i,
    timing: /^\s*Đo thời gian vận hành/i,
    aux: /^\s*Đo điện trở tiếp xúc tiếp điểm phụ/i,
    sf6: /^\s*Kiểm tra khí SF6/i,
    cap: /^\s*Đo điện dung tụ phân áp/i,
    hv: /^\s*Thí nghiệm điện áp xoay chiều/i,
    hyd: /^\s*Kiểm tra đặc tính áp lực/i,
  };
  const HEAD_NAMES = { visual: 'Kiểm tra bên ngoài', ir: 'Đo điện trở cách điện', coil: 'Đo điện trở 1 chiều cuộn đóng, cuộn cắt', motor: 'Kiểm tra động cơ tích năng',
    timing: 'Đo thời gian vận hành và điện trở tiếp xúc mạch chính', aux: 'Đo điện trở tiếp xúc tiếp điểm phụ', sf6: 'Kiểm tra khí SF6', cap: 'Đo điện dung tụ phân áp',
    hv: 'Thí nghiệm điện áp xoay chiều tăng cao tần số công nghiệp', hyd: 'Kiểm tra đặc tính áp lực làm việc' };
  const INSTRUMENTS = /THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing\s+instruments/i;
  const MECH_EN = { spring: 'Lò xo', hydraulic: 'Thủy lực', pneumatic: 'Khí nén' };

  const str = x => (x === undefined || x === null ? '' : String(x).trim());
  const withUnit = (s, unit, re) => (s && !re.test(s) ? `${s} ${unit}` : s);
  const dmy = s => { const iso = Common.isoDate(s); if (!iso) return null; const [y, m, d] = iso.split('-'); return { d, m, y }; };

  function check(tpl) {
    const miss = [];
    const t0 = tpl.tables[0];
    if (!t0 || !/MÁY\s+CẮT/i.test(t0.textContent)) miss.push('bảng thông tin chung "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT"');
    ['visual', 'ir', 'coil', 'motor', 'timing', 'aux', 'sf6'].forEach(id => { if (!tpl.bodyPara(HEADINGS[id])) miss.push(`đề mục "${HEAD_NAMES[id]}"`); });
    return miss;
  }

  // Câu cấu hình ghi trước bảng (như các tiêu đề con của template)
  const breaksLine = schema => `Máy cắt có ${schema.breaks} tiếp điểm/1 pha.`;
  const drivesLine = schema => (schema.drives === '1' ? 'Máy cắt 3 pha 1 bộ truyền động.'
    : schema.drives === '3x2' ? 'Máy cắt 3 pha 3 bộ truyền động (hai trụ truyền động/1 pha).' : 'Máy cắt 3 pha 3 bộ truyền động.');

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
    const serials = [txt('meta.serial')].concat(['B', 'C'].map(ph => txt(`meta.serial${ph}`)).filter(s => s && s !== txt('meta.serial')));
    const serialText = serials.length > 1 ? ['A', 'B', 'C'].map(ph => txt(ph === 'A' ? 'meta.serial' : `meta.serial${ph}`)).map((s, i) => (s ? `${s} (${'ABC'[i]})` : '')).filter(Boolean).join(', ') : serials[0];
    put(T0.project, LABEL, txt('meta.project'), 'Tên dự án');
    put(T0.site, LABEL, txt('meta.site'), 'Vị trí lắp đặt');
    put(T0.manuf, LABEL, txt('meta.manuf'), 'Hãng sản xuất');
    put(T0.serial, LABEL, serialText, 'Số chế tạo');
    put(T0.year, LABEL, txt('meta.year'), 'Năm sản xuất');
    put(T0.type, LABEL, txt('meta.type'), 'Kiểu loại');
    put(T0.voltage, LABEL, withUnit(txt('meta.voltage'), 'kV', /kV/i), 'Điện áp định mức');
    put(T0.current, LABEL, withUnit(txt('meta.current'), 'A', /A\s*$/), 'Dòng định mức');
    put(T0.isc, LABEL, withUnit(txt('meta.isc'), 'kA', /kA/i), 'Dòng cắt ngắn mạch');
    const mechText = txt('meta.mech') || `${MECH_EN[schema.mech]}, ${drivesLine(schema).replace(/^Máy cắt /, '').replace(/\.$/, '')}`;
    put(T0.mech, LABEL, mechText, 'Kiểu truyền động');
    put(T0.reason, /thí nghiệm:(?<v>.*)$/, txt('meta.reason'), 'Lý do kiểm định');
    const date = dmy(txt('meta.date'));
    put(T0.date, LABEL, date ? `${date.d}/${date.m}/${date.y}` : txt('meta.date'), 'Ngày thí nghiệm');
    put(T0.ambient, /\(Temp\.?\)\s*=(?<v>\s*)ºC/, out(txt('meta.ambT')), 'Nhiệt độ môi trường');
    put(T0.ambient, /\(Humidity\)\s*=(?<v>\s*)%/, out(txt('meta.hum')), 'Độ ẩm');
    put(T0.remark, LABEL, txt('meta.remark'), 'Ghi chú');
    put(T0.conclusion, LABEL, txt('meta.conclusion') || McEvaluate.autoConclusion(res, schema, state), 'Kết luận');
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
    const cellOrCalc = k => { const x = txt(k) || str(res.calc[k]); if (x) cells++; return out(x); };
    const p = (text, o) => Object.assign({ type: 'p', text, size: SIZE }, o);
    const table = (head, rows, widths, o) => Object.assign({ type: 'table', head, rows, widths, size: SIZE - 1 }, o);
    const phaseHead = ['A', 'B', 'C'].map(ph => `Pha ${ph}\n(Phase ${ph})`);
    // Nhãn người dùng sửa trên bảng nhập (Report.lbl) thay chữ mặc định của mẫu; chưa sửa → giữ nguyên chữ mẫu
    const colOf = (g, k) => g && g.cols.find(c => c.k === k);
    const phHead = g => ['A', 'B', 'C'].map((ph, i) => Report.lbl(colOf(g, ph), phaseHead[i]));
    const rowOf = (g, k) => g && g.rows.find(r => r.k === k);
    // Ô gộp nhiều giá trị trong một ô pha: "A1:28,2 A2:27" (bỏ phần trống); một giá trị → giữ nguyên
    const multi = (pairs, sep = ' ') => {
      const got = pairs.filter(([, x]) => x !== '');
      if (!got.length) return '';
      return pairs.length === 1 ? got[0][1] : got.map(([tag, x]) => `${tag}:${x}`).join(sep);
    };
    const anyKey = keys => keys.some(k => has(k) || str(res.calc[k]));
    const blocks = {};
    const NOT_DONE = [p('Không thực hiện.', { italic: true })];

    // 1. Kiểm tra sơ bộ + bảng thao tác
    if (skipped('visual')) blocks.visual = NOT_DONE;
    else {
      const list = [];
      if (has('visual.text')) list.push(p(txt('visual.text')));
      const op = grid('mc.op');
      if (op.rows.some(r => has(`mc.op.${r.k}.eval`))) {
        const label = r => {
          const u = txt(`mc.op.${r.k}.u`);
          if (r.k === 'man') return 'Thao tác đóng mở bằng tay 3 lần (03 manual operating cycles)';
          const w = r.k === 'close' ? ['đóng', 'closing'] : ['cắt', 'opening'];
          return `Thao tác ${w[0]} bằng điện ở điện áp ${u ? `${out(u)}%` : '…'}UĐK (03 electrical ${w[1]} cycles at ${u ? `${out(u)}%` : '…'} of control voltage)`;
        };
        list.push(table(['STT', 'Hạng mục (Test items)', 'Đánh giá\n(Estimate)'], op.rows.map((r, i) => [String(i + 1), Report.lbl(r, label(r)), cell(`mc.op.${r.k}.eval`)]), [700, 6800, 1800], { left: [1] }));
      }
      if (list.length) blocks.visual = list;
    }

    // 2. Điện trở cách điện: chỗ cắt và trụ truyền động ghi chung trong ô pha
    const ir = grid('mc.ir');
    if (skipped('ir')) blocks.ir = NOT_DONE;
    else if (ir.rows.some(r => PH.some(ph => has(`mc.ir.${r.k}.${ph}`)))) {
      const rows = [];
      const uOf = r => out(txt(`mc.ir.${r.k}.u`) || r.u);
      const opens = ir.rows.filter(r => /^open/.test(r.k));
      rows.push([Report.lbl(rowOf(ir, 'main'), 'Phần dẫn điện sơ cấp – Đất\n(Main circuit – Earth)'), uOf(ir.rows[0])].concat(PH.map(ph => cell(`mc.ir.main.${ph}`))));
      rows.push(['Giữa các tiếp điểm khi MC cắt\n(Between open contacts)', uOf(opens[0])].concat(PH.map(ph => multi(opens.map(r => [`${ph}${r.b}`, cell(`mc.ir.${r.k}.${ph}`)])))));
      rows.push([Report.lbl(rowOf(ir, 'ctrl'), 'Mạch điều khiển\n(Control circuit)'), uOf(ir.rows.find(r => r.k === 'ctrl'))].concat(PH.map(ph => cell(`mc.ir.ctrl.${ph}`))));
      const COIL_EN = { close: 'Cuộn đóng (Close coil)', trip1: 'Cuộn cắt 1 (Trip coil 1)', trip2: 'Cuộn cắt 2 (Trip coil 2)' };
      [...new Set(ir.rows.filter(r => r.coil).map(r => r.coil))].forEach(coil => {
        const rs = ir.rows.filter(r => r.coil === coil);
        rows.push([COIL_EN[coil], uOf(rs[0])].concat(PH.map(ph => multi(rs.map(r => [`${ph}${r.pole}`, cell(`mc.ir.${r.k}.${ph}`)])))));
      });
      rows.push([Report.lbl(rowOf(ir, 'motor'), 'Động cơ tích năng (Motor)'), uOf(ir.rows.find(r => r.k === 'motor'))].concat(PH.map(ph => cell(`mc.ir.motor.${ph}`))));
      blocks.ir = [p(breaksLine(schema), { keepNext: true }), p(drivesLine(schema), { keepNext: true })]
        .concat(has('ir.t') ? [p(`Đo ở nhiệt độ: t = ${out(txt('ir.t'))} oC.`, { keepNext: true })] : [],
          table(['Sơ đồ đo\n(Test diagram)', 'Điện áp đo (VDC)\n(Test voltage)'].concat(phHead(ir)), rows, [3000, 1400, 1650, 1650, 1650], { left: [0] }));
    }

    // 3–4. Cuộn đóng/cắt, động cơ: theo bộ truyền động (1 bộ: một cột chung)
    const byDrive = (g, labelOf) => {
      const one = g.cols.length === 1;
      const head = ['Đối tượng đo\n(Test object)'].concat(one ? [Report.lbl(g.cols[0], 'Bộ truyền động chung\n(Common drive)')] : phHead(g));
      const groups = [...new Set(g.rows.map(r => r.coil || r.k))];
      const rows = groups.map(gk => {
        const rs = g.rows.filter(r => (r.coil || r.k) === gk);
        return [labelOf(rs[0])].concat(g.cols.map(c => multi(rs.map(r => [`${c.k}${r.pole || ''}`, cell(`${g.id}.${r.k}.${c.k}`)]))));
      });
      return table(head, rows, one ? [4600, 4600] : [3400, 1950, 1950, 1950], { left: [0] });
    };
    const coil = grid('mc.coil');
    const COIL_LBL = { close: 'Cuộn đóng (Close coil)', trip1: 'Cuộn cắt 1 (Trip coil 1)', trip2: 'Cuộn cắt 2 (Trip coil 2)' };
    if (skipped('coil')) blocks.coil = NOT_DONE;
    else if (anyKey(coil.rows.flatMap(r => coil.cols.map(c => `mc.coil.${r.k}.${c.k}`)))) {
      blocks.coil = [p(drivesLine(schema), { keepNext: true })].concat(has('coil.t') ? [p(`Đo ở nhiệt độ: t = ${out(txt('coil.t'))} oC.`, { keepNext: true })] : [],
        byDrive(coil, r => Report.lbl(r, COIL_LBL[r.coil])));
    }
    const mot = grid('mc.motor');
    const MOT_LBL = { r: 'Điện trở 1 chiều (DC resistance) (Ω)', i: 'Dòng tích năng (Charging current) (A)', t: 'Thời gian tích năng (Charging time) (s)' };
    if (skipped('motor')) blocks.motor = NOT_DONE;
    else if (anyKey(mot.rows.flatMap(r => mot.cols.map(c => `mc.motor.${r.k}.${c.k}`)))) {
      const t = byDrive(mot, r => Report.lbl(r, MOT_LBL[r.k]));
      t.head[0] = 'Hạng mục\n(Test items)';
      blocks.motor = [p(drivesLine(schema), { keepNext: true }), t];
    }

    // 5. Thời gian và R tiếp xúc: hàng hạng mục, ô pha "A1:… A2:…"; độ không đồng thời: nhãn | cuộn | 3 pha (giữa các pha: gộp 3 ô)
    const tg = grid('mc.t');
    if (skipped('timing')) blocks.timing = NOT_DONE;
    else if (anyKey(tg.rows.flatMap(r => tg.cols.map(c => `mc.t.${r.k}.${c.k}`)))) {
      const T_LBL = {
        rc: 'Điện trở tiếp xúc (Contact resistance) (µΩ)', o1: schema.trips === 2 ? 'Thời gian cắt cuộn 1 (Opening time coil 1) (ms)' : 'Thời gian cắt (Opening time) (ms)',
        o2: 'Thời gian cắt cuộn 2 (Opening time coil 2) (ms)', c: 'Thời gian đóng (Closing time) (ms)',
        pir: 'Thời gian tham gia của điện trở đóng trước (Duration of mechanical effect of closing resistor) (ms)',
        co: 'Thời gian tiếp xúc trong chu trình CO (CO time) (ms)', dead: 'Thời gian ngừng tiếp xúc trong chu trình O-0,3s-CO (Dead time) (ms)',
      };
      const sep = schema.breaks > 2 ? '\n' : ' ';
      const rows = tg.cols.map(c => [{ t: Report.lbl(c, T_LBL[c.k]), span: 2, left: true }, { skip: true }]
        .concat(PH.map(ph => multi(tg.rows.filter(r => r.ph === ph).map(r => [r.k, cell(`mc.t.${r.k}.${c.k}`)]), sep))));
      const S_LBL = { o1: schema.trips === 2 ? 'Cuộn cắt 1 (Open coil 1)' : 'Cắt (Open)', o2: 'Cuộn cắt 2 (Open coil 2)', c: 'Đóng (Close coil)', pir: 'Điện trở đóng trước (PIR)' };
      const sIn = grid('mc.syncp');
      if (sIn) sIn.rows.forEach(r => {
        const xs = PH.map(ph => cellOrCalc(`mc.syncp.${r.k}.${ph}`));
        if (xs.some(Boolean)) rows.push(['Độ không đồng thời trong 1 pha (Diff. time in phase) (ms)', Report.lbl(r, S_LBL[r.k])].concat(xs));
      });
      grid('mc.synca').rows.forEach(r => {
        const x = cellOrCalc(`mc.synca.${r.k}.v`);
        if (x) rows.push(['Độ không đồng thời giữa các pha (Diff. time between phases) (ms)', Report.lbl(r, S_LBL[r.k]), { t: x, span: 3 }, { skip: true }, { skip: true }]);
      });
      blocks.timing = [p(breaksLine(schema), { keepNext: true }), table(['Hạng mục\n(Test items)', ''].concat(phHead(sIn)), rows, [2700, 1700, 1600, 1600, 1600],
        { left: [0], mergeHead: [[0, 2]] })];
    }

    // 6. Tiếp điểm phụ
    const aux = grid('mc.aux');
    if (skipped('aux')) blocks.aux = NOT_DONE;
    else {
      const rs = aux.rows.filter(r => has(`mc.aux.${r.k}.r`) || has(`mc.aux.${r.k}.clamp`));
      if (rs.length) blocks.aux = [table(['Hàng kẹp\n(Clamps)', 'Tiếp điểm\n(Contact)', 'Điện trở (Ω)\n(Resistance)'],
        rs.map(r => [txt(`mc.aux.${r.k}.clamp`), txt(`mc.aux.${r.k}.ab`), cell(`mc.aux.${r.k}.r`)]), [3600, 2000, 3600])];
    }

    // 7. Khí SF6
    const sf6 = grid('mc.sf6');
    const SF_LBL = { p: 'Áp lực khí SF6 (SF6 pressure) (bar)', ppm: 'Độ ẩm khí (Moisture content) (ppmv)', dew: 'Nhiệt độ điểm sương (Dew point) (°C)',
      pur: 'Độ tinh khiết (Pure content) (%)', so2: 'Thành phần SO2 + SOF2 (SO2 + SOF2 content) (ppmv)', hf: 'Thành phần HF (HF content) (ppmv)',
      lv1: 'Tiếp điểm áp lực khí cấp 1 (Contact gas pressure level 1) (bar)', lv2: 'Tiếp điểm áp lực khí cấp 2 (Contact gas pressure level 2) (bar)' };
    if (skipped('sf6')) blocks.sf6 = NOT_DONE;
    else if (sf6.rows.some(r => PH.some(ph => has(`mc.sf6.${r.k}.${ph}`)))) {
      blocks.sf6 = [table(['Pha\n(Phase)'].concat(PH.map(ph => Report.lbl(colOf(sf6, ph), ph))), sf6.rows.map(r => [Report.lbl(r, SF_LBL[r.k])].concat(PH.map(ph => cell(`mc.sf6.${r.k}.${ph}`)))), [4300, 1650, 1650, 1650], { left: [0] })];
    }

    // 8. Tụ phân áp
    const capG = grid('mc.cap');
    if (capG) {
      if (skipped('cap')) blocks.cap = NOT_DONE;
      else if (capG.rows.some(r => PH.some(ph => has(`mc.cap.${r.k}.${ph}`)))) {
        blocks.cap = [table(['Tụ\n(Capacitance)'].concat(phHead(capG)), capG.rows.map(r => [Report.lbl(r, `${r.b} (pF)`)].concat(PH.map(ph => cell(`mc.cap.${r.k}.${ph}`)))), [2600, 2200, 2200, 2200])];
      }
    }

    // 9. Cao áp
    if (schema.sections.some(s => s.id === 'hv')) {
      if (skipped('hv')) blocks.hv = NOT_DONE;
      else if (has('hv.u') || has('hv.text') || has('hv.ou')) {
        const line = [has('hv.u') ? `Điện áp thử: ${out(txt('hv.u'))} kV, thời gian ${out(txt('hv.time') || '60')} s.` : '', txt('hv.text'), has('hv.eval') ? `Đánh giá: ${txt('hv.eval')}.` : ''].filter(Boolean).join(' ');
        const open = has('hv.ou') ? `Giữa 2 tiếp điểm ở trạng thái mở: ${out(txt('hv.ou'))} kV, thời gian ${out(txt('hv.otime') || '60')} s.${has('hv.oeval') ? ` Đánh giá: ${txt('hv.oeval')}.` : ''}` : '';
        blocks.hv = [line, open].filter(Boolean).map(x => p(x));
      }
    }

    // 10. Thủy lực / khí nén
    const hyd = grid('mc.hyd');
    if (hyd) {
      if (skipped('hyd')) blocks.hyd = NOT_DONE;
      else if (hyd.rows.some(r => hyd.cols.some(c => has(`mc.hyd.${r.k}.${c.k}`)))) {
        const one = hyd.cols.length === 1;
        blocks.hyd = [table(['Pha\n(Phase)'].concat(one ? [Report.lbl(hyd.cols[0], 'Bộ truyền động chung')] : PH.map(ph => Report.lbl(colOf(hyd, ph), ph))),
          hyd.rows.map(r => [r.label].concat(hyd.cols.map(c => cell(`mc.hyd.${r.k}.${c.k}`)))), one ? [5600, 3600] : [4300, 1650, 1650, 1650], { left: [0] })];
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

  window.McReport = { fill, check, HEADINGS, T0 };
})();
