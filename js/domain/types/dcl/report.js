// Dao cách ly (DCL) — xuất BBTN .docx từ mẫu trống của đơn vị (trang 1 thông tin chung + bảng 7 hạng mục, các đề mục kết
// quả, thiết bị thí nghiệm). App dựng bảng số liệu theo số bộ truyền động, số dao tiếp địa và chèn ngay sau đề mục. Mẫu trống
// nằm ngoài repo (Template/DCL, tạo từ BBTN dao cách ly của đơn vị đã xóa số liệu).
(function () {
  'use strict';

  const SIZE = 11;
  // Trang 1 (bảng 0): hàng, cột lưới
  const T0 = {
    project: [2, 0], site: [3, 0], manuf: [4, 0], serial: [4, 2], year: [5, 0], type: [5, 2], voltage: [6, 0], current: [6, 2],
    reason: [7, 0], date: [7, 2], ambient: [8, 0], remark: [17, 0], conclusion: [18, 0], sign: [19, 0],
  };
  const SUM_ROW0 = 9; // hàng hạng mục thứ n = 9 + n
  const SUM_TICK = 3, SUM_EV = 4;
  const LABEL = /\):(?<v>.*)$/;
  const HEADINGS = {
    visual: /^\s*Kiểm tra bên ngoài/i,
    op: /^\s*Kiểm tra sự hoạt động cơ khí/i,
    ir: /^\s*Đo điện trở cách điện/i,
    rc: /^\s*Đo điện trở tiếp xúc(?!\s+tiếp điểm phụ)/i,
    motor: /^\s*Thí nghiệm động cơ/i,
    hv: /^\s*Thí nghiệm điện áp xoay chiều/i,
    aux: /^\s*Đo điện trở tiếp xúc tiếp điểm phụ/i,
  };
  const HEAD_NAMES = { visual: 'Kiểm tra bên ngoài', op: 'Kiểm tra sự hoạt động cơ khí', ir: 'Đo điện trở cách điện', rc: 'Đo điện trở tiếp xúc',
    motor: 'Thí nghiệm động cơ', hv: 'Thí nghiệm điện áp xoay chiều tăng cao tần số công nghiệp', aux: 'Đo điện trở tiếp xúc tiếp điểm phụ' };
  const INSTRUMENTS = /THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing\s+instruments/i;

  const str = x => (x === undefined || x === null ? '' : String(x).trim());
  const withUnit = (s, unit, re) => (s && !re.test(s) ? `${s} ${unit}` : s);
  const dmy = s => { const iso = Common.isoDate(s); if (!iso) return null; const [y, m, d] = iso.split('-'); return { d, m, y }; };

  function check(tpl) {
    const miss = [];
    const t0 = tpl.tables[0];
    if (!t0 || !/DAO\s+CÁCH\s+LY/i.test(t0.textContent)) miss.push('bảng thông tin chung "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY"');
    ['visual', 'op', 'ir', 'rc', 'aux'].forEach(id => { if (!tpl.bodyPara(HEADINGS[id])) miss.push(`đề mục "${HEAD_NAMES[id]}"`); });
    return miss;
  }

  const drivesLine = schema => `${DclSchema.DRIVES[schema.drives]}:`;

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
    const serials = PH.map(ph => txt(ph === 'A' ? 'meta.serial' : `meta.serial${ph}`)).filter(Boolean);
    put(T0.project, LABEL, txt('meta.project'), 'Tên dự án');
    put(T0.site, LABEL, txt('meta.site'), 'Vị trí lắp đặt');
    put(T0.manuf, LABEL, txt('meta.manuf'), 'Hãng sản xuất');
    put(T0.serial, LABEL, [...new Set(serials)].join(', '), 'Số chế tạo');
    put(T0.year, LABEL, txt('meta.year'), 'Năm sản xuất');
    put(T0.type, LABEL, txt('meta.type'), 'Kiểu loại');
    put(T0.voltage, LABEL, withUnit(txt('meta.voltage'), 'kV', /kV/i), 'Điện áp định mức');
    put(T0.current, LABEL, withUnit(txt('meta.current'), 'A', /A\s*$/), 'Dòng định mức');
    put(T0.reason, /thí nghiệm:(?<v>.*)$/, txt('meta.reason'), 'Lý do kiểm định');
    const date = dmy(txt('meta.date'));
    put(T0.date, LABEL, date ? `${date.d}/${date.m}/${date.y}` : txt('meta.date'), 'Ngày thí nghiệm');
    put(T0.ambient, /\(Temp\.?\)\s*=(?<v>\s*)ºC/, out(txt('meta.ambT')), 'Nhiệt độ môi trường');
    put(T0.ambient, /\(Humidity\)\s*=(?<v>\s*)%/, out(txt('meta.hum')), 'Độ ẩm');
    put(T0.remark, LABEL, txt('meta.remark'), 'Ghi chú');
    put(T0.conclusion, LABEL, txt('meta.conclusion') || DclEvaluate.autoConclusion(res, schema, state), 'Kết luận');
    if (date) {
      put(T0.sign, /ngày(?<v>\s*)tháng/, date.d, 'Ngày ký');
      put(T0.sign, /tháng(?<v>\s*)năm/, date.m, 'Tháng ký');
      put(T0.sign, /năm(?<v>\s*)(?:\/|$)/, date.y, 'Năm ký');
    }
    // bảng hạng mục: 7 hàng cố định; mục không có trong biểu mẫu (không có động cơ) để trống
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
    // đề mục cột theo lưới: nhãn người dùng sửa trên bảng nhập (Report.lbl), chưa sửa → mặc định song ngữ của mẫu
    const headOf = (g, ph) => Report.lbl(g.cols.find(c => c.k === ph), `Pha ${ph}\n(Phase ${ph})`);
    const phHead = g => PH.map(ph => headOf(g, ph));
    const anyRow = (g, r, cols) => (cols || g.cols).some(c => has(`${g.id}.${r.k}.${c.k || c}`));
    const blocks = {};
    const NOT_DONE = [p('Không thực hiện.', { italic: true })];

    // 1. Bên ngoài
    if (skipped('visual')) blocks.visual = NOT_DONE;
    else if (has('visual.text')) blocks.visual = [p(txt('visual.text'))];

    // 2. Hoạt động cơ khí: STT | Hạng mục (gộp 2 cột) | A | B | C; thời gian: hạng mục | Đóng/Mở | A | B | C
    if (skipped('op')) blocks.op = NOT_DONE;
    else {
      const op = grid('dcl.op'), tm = grid('dcl.time');
      const OP_EN = { man: 'Thao tác đóng mở bằng tay 3 lần\n(03 manual operating cycles)', rem: 'Thao tác đóng mở từ xa 3 lần\n(03 remote operating cycles)',
        lock: 'Kiểm tra liên động giữa lưỡi chính của DCL với lưỡi của dao tiếp địa\n(Interlocking test)', auxw: 'Kiểm tra sự hoạt động của các tiếp điểm phụ\n(Inspection of auxiliary contacts)' };
      const rows = [];
      op.rows.filter(r => anyRow(op, r)).forEach((r, i) => rows.push([String(i + 1), { t: Report.lbl(r, OP_EN[r.k] || r.label), span: 2, left: true }, { skip: true }]
        .concat(PH.map(ph => cell(`dcl.op.${r.k}.${ph}`)))));
      tm.rows.filter(r => anyRow(tm, r)).forEach(r => rows.push([String(rows.filter(x => !/^Kiểm tra thời gian/.test(x[1])).length + 1), 'Kiểm tra thời gian thao tác (s)\n(Operating time)',
        Report.lbl(r, r.k === 'close' ? 'Đóng (Close)' : 'Mở (Open)')].concat(PH.map(ph => cell(`dcl.time.${r.k}.${ph}`)))));
      if (rows.length) blocks.op = [table(['STT', 'Hạng mục\n(Test items)', ''].concat(phHead(op)), rows, [700, 3500, 1300, 1300, 1300, 1300], { left: [1], mergeHead: [[1, 2]] })];
    }

    // 3. Cách điện
    const ir = grid('dcl.ir');
    if (skipped('ir')) blocks.ir = NOT_DONE;
    else if (ir.rows.some(r => PH.some(ph => has(`dcl.ir.${r.k}.${ph}`)))) {
      const LBL = { main: 'Phần dẫn điện sơ cấp – Đất\n(Main circuit - earth)', ctrl: 'Mạch điều khiển\n(Control circuit)' };
      const rows = ir.rows.filter(r => PH.some(ph => has(`dcl.ir.${r.k}.${ph}`))).map(r => {
        const u = out(txt(`dcl.ir.${r.k}.u`) || r.u);
        if (schema.drives === '1' && r.ctrl) return [Report.lbl(r, LBL[r.k]), u, { t: cell(`dcl.ir.${r.k}.A`), span: 3 }, { skip: true }, { skip: true }];
        return [Report.lbl(r, LBL[r.k]), u].concat(PH.map(ph => cell(`dcl.ir.${r.k}.${ph}`)));
      });
      blocks.ir = [p(drivesLine(schema), { keepNext: true })].concat(has('ir.t') ? [p(`Đo ở nhiệt độ: t = ${out(txt('ir.t'))} oC.`, { keepNext: true })] : [],
        table(['Đối tượng đo\n(Test object)', Report.lbl(ir.cols.find(c => c.k === 'u'), 'Điện áp đo (VDC)\n(Test voltage)')].concat(phHead(ir)), rows, [3000, 1500, 1600, 1600, 1600], { left: [0] }));
    }

    // 4. Điện trở tiếp xúc
    const rc = grid('dcl.rc');
    if (skipped('rc')) blocks.rc = NOT_DONE;
    else {
      const RC_LBL = { i: 'Dòng đo (A DC)\n(Injected current)', main: 'Tiếp điểm chính (µΩ)\n(Main contact)', es1: 'Dao tiếp địa 1 (µΩ)\n(Earthing switch 1)', es2: 'Dao tiếp địa 2 (µΩ)\n(Earthing switch 2)' };
      const rs = rc.rows.filter(r => PH.some(ph => has(`dcl.rc.${r.k}.${ph}`)));
      if (rs.some(r => r.k !== 'i')) blocks.rc = [table(['Đối tượng đo\n(Test object)'].concat(phHead(rc)), rs.map(r => [Report.lbl(r, RC_LBL[r.k] || r.label)].concat(PH.map(ph => cell(`dcl.rc.${r.k}.${ph}`)))),
        [3600, 1900, 1900, 1900], { left: [0] })];
    }

    // 5. Động cơ
    const mot = grid('dcl.motor');
    if (mot) {
      if (skipped('motor')) blocks.motor = NOT_DONE;
      else if (mot.rows.some(r => anyRow(mot, r))) {
        const MOT_LBL = { ir: 'Điện trở cách điện cuộn dây ở 1000V DC (MΩ)\n(Insulation resistance)', r: 'Điện trở một chiều cuộn dây (Ω)\n(Winding resistance)' };
        const dc = mot.cols.filter(c => c.k !== 'note');
        const one = dc.length === 1;
        blocks.motor = [p(drivesLine(schema), { keepNext: true }), table(['Đối tượng đo\n(Test object)'].concat(one ? [Report.lbl(dc[0], 'Bộ truyền động chung\n(Common drive)')] : phHead(mot),
          [Report.lbl(mot.cols.find(c => c.k === 'note'), 'Ghi chú\n(Remark)')]),
          mot.rows.filter(r => anyRow(mot, r)).map(r => [Report.lbl(r, MOT_LBL[r.k])].concat(dc.map(c => cell(`dcl.motor.${r.k}.${c.k}`)), [txt(`dcl.motor.${r.k}.note`)])),
          one ? [4200, 2800, 2200] : [3400, 1500, 1500, 1500, 1300], { left: [0] })];
      }
    }

    // 6. Cao áp
    if (skipped('hv')) blocks.hv = NOT_DONE;
    else if (has('hv.u') || has('hv.text') || has('hv.eval')) {
      const line = [has('hv.u') ? `Điện áp thử: ${out(txt('hv.u'))} kV, thời gian ${out(txt('hv.time') || '60')} s.` : '', txt('hv.text'), has('hv.eval') ? `Đánh giá: ${txt('hv.eval')}.` : ''].filter(Boolean).join(' ');
      blocks.hv = [p(line)];
    }

    // 7. Tiếp điểm phụ: 1 bộ truyền động → một bảng; 3 bộ → bảng theo pha "- Pha A"
    const aux = grid('dcl.aux');
    if (skipped('aux')) blocks.aux = NOT_DONE;
    else {
      const filled = aux.rows.filter(r => has(`dcl.aux.${r.k}.r`) || has(`dcl.aux.${r.k}.clamp`));
      if (filled.length) {
        const AUX_H = { clamp: 'Hàng kẹp\n(Clamps)', ab: 'Tiếp điểm\n(Contact)', r: 'Điện trở (Ω)\n(Resistance)' };
        const head = ['clamp', 'ab', 'r'].map(k => Report.lbl(aux.cols.find(c => c.k === k), AUX_H[k]));
        const tbl = rs => table(head, rs.map(r => [txt(`dcl.aux.${r.k}.clamp`), txt(`dcl.aux.${r.k}.ab`), cell(`dcl.aux.${r.k}.r`)]), [3600, 2000, 3600]);
        const list = [p(drivesLine(schema).replace(/:$/, '.'), { keepNext: true })];
        if (txt('aux.type')) list.push(p(`Loại tiếp điểm phụ: ${txt('aux.type')}.`, { keepNext: true }));
        if (schema.drives === '1') list.push(tbl(filled));
        else PH.forEach(ph => { const rs = filled.filter(r => r.ph === ph); if (rs.length) list.push(p(`- Pha ${ph}`, { keepNext: true }), tbl(rs)); });
        blocks.aux = list;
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

  window.DclReport = { fill, check, HEADINGS, T0 };
})();
