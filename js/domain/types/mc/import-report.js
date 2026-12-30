// Máy cắt SF6 (MC) — đọc ngược BBTN máy cắt cũ dạng PDF thành biên bản của app để soát và lưu CSDL làm lịch sử / giá trị
// tham chiếu. Nhận hai kiểu trình bày cùng nhãn hàng:
//   · mẫu cũ của đơn vị: mỗi hạng mục liệt kê đủ đề mục con (2.1 … 2.4, 3.1 … 3.3), bảng số liệu nằm sau đề mục con đúng cấu hình;
//   · BBTN do app xuất (mc/report.js): câu cấu hình ("Máy cắt có n tiếp điểm/1 pha.") rồi bảng.
// MC nhiều chỗ cắt / hai trụ truyền động ghi trong ô pha dạng "A1:… A2:…": nhãn chỗ cắt (trụ) lấy theo chữ, không theo cột.
// Không dựng bảng chung: đọc toạ độ chữ — cột theo dòng tiêu đề (Pha A/B/C, A B C, Bộ truyền động chung, Điện áp đo),
// hàng theo nhãn bên trái gần nhất theo chiều dọc; nhóm "A1 … An" liên tiếp gán cho nhãn gần tâm nhóm nhất.
//   parseLines(lines, fileName) → { state, layout: 'MC', count, warnings, reportNo } — hàm thuần;
//   dòng = { page, y, chunks: [{ t, x0, x1, cx }], text }
(function () {
  'use strict';

  const PH = ['A', 'B', 'C'];
  const str = x => String(x ?? '').replace(/\s+/g, ' ').trim();
  const textOf = l => l.text || str(l.chunks.map(c => c.t).join(' '));
  // vị trí dọc toàn văn bản (tăng dần xuống dưới, qua trang)
  const pos = l => (l.page || 0) * 2000 + (1000 - l.y);
  const VAL = /^[<>≥≤]?\s*-?\d[\d.,/]*$/;
  const TAG = /([ABC])([1-4])\s*:\s*([<>≥≤]?\s*-?\d[\d.,]*)?/g;
  const TITLE = /BIÊN\s+BẢN\s+(?:KIỂM\s+ĐỊNH\s+VÀ\s+)?THÍ\s+NGHIỆM\s+MÁY\s+CẮT/i;

  // ---------------------------------------------------------------- trang 1
  const HEAD = [
    ['meta.project', /\(Project\)\s*:\s*(.*)$/i], ['meta.site', /\(Site\)\s*:\s*(.*)$/i],
    ['meta.manuf', /\(Manufacturer\)\s*:\s*(.*)$/i], ['meta.serial', /\(Serial[^)]*\)\s*:\s*(.*)$/i],
    ['meta.year', /\(Year of manufacture\)\s*:\s*(.*)$/i], ['meta.type', /\(Type\)\s*:\s*(.*)$/i],
    ['meta.voltage', /\(Rated voltage\)\s*:\s*(.*)$/i], ['meta.current', /\(Rated current\)\s*:\s*(.*)$/i],
    ['meta.isc', /\(Short circuit breaking current\)\s*:\s*(.*)$/i], ['meta.mech', /\(Ma?e?ch?anism type\)\s*:\s*(.*)$/i],
    ['meta.reason', /Lý do kiểm định,?\s*thí nghiệm\s*(?:\([^)]*\))?\s*:\s*(.*)$/i], ['meta.date', /\(Date\)\s*:\s*(.*)$/i],
    ['meta.remark', /\(Remark\)\s*:\s*(.*)$/i], ['meta.conclusion', /\(Conclusion\)\s*:\s*(.*)$/i],
  ];
  // ô có thể xuống dòng (chữ dòng sau cùng lề trái với ô)
  const WRAP = new Set(['meta.project', 'meta.site', 'meta.manuf', 'meta.serial', 'meta.type', 'meta.mech', 'meta.remark', 'meta.conclusion']);
  function normDate(s) {
    const t = String(s || '');
    let m = t.match(/(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})/);
    if (!m) m = t.match(/ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})/i);
    return m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : t;
  }
  function readHead(lines, v) {
    let prev = [];
    lines.forEach(l => {
      const here = [];
      l.chunks.forEach(c => {
        const t = str(c.t);
        const hit = HEAD.find(([k, re]) => !v[k] && re.test(t));
        if (hit) { v[hit[0]] = str(t.match(hit[1])[1]); here.push({ k: hit[0], x0: c.x0 }); }
        else {
          const up = prev.find(p => WRAP.has(p.k) && Math.abs(p.x0 - c.x0) < 5);
          if (up && t && !/:\s*/.test(t) && !/^\d+\.\s/.test(t) && !/^\(\(/.test(t)) { v[up.k] = str(`${v[up.k]} ${t}`); here.push(up); }
        }
        const tm = t.match(/\(Temp\.?\)\s*=\s*(-?[\d.,]+)/i); if (tm) v['meta.ambT'] = tm[1];
        const hm = t.match(/\(Humidity\)\s*=\s*([\d.,]+)/i); if (hm) v['meta.hum'] = hm[1];
      });
      prev = here;
      // bảng hạng mục trang 1: "1. Kiểm tra sơ bộ … ✓ Đạt"
      if (/^1\.\s*Kiểm tra sơ bộ|^1\.\s*Kiểm tra bên ngoài/i.test(textOf(l))) {
        const e = l.chunks.map(c => str(c.t)).find(t => /^(Đạt|Không đạt)$/i.test(t));
        if (e) v['visual.eval'] = /^Không/i.test(e) ? 'Không đạt' : 'Đạt';
      }
    });
    const cut = (k, re) => { if (v[k]) v[k] = str(v[k].replace(re, '')); };
    cut('meta.voltage', /\s*\(?\s*kV\s*\)?\s*$/i); cut('meta.current', /\s*\(?\s*A\s*\)?\s*$/); cut('meta.isc', /\s*\(?\s*kA\s*\)?\s*$/i);
    // số chế tạo riêng từng pha: "X (A), Y (B), Z (C)"
    const sm = [...String(v['meta.serial'] || '').matchAll(/([^,()]+?)\s*\(\s*([ABC])\s*\)/g)];
    if (sm.length) {
      const by = Object.fromEntries(sm.map(m => [m[2], str(m[1])]));
      v['meta.serial'] = by.A || sm[0][1].trim();
      ['B', 'C'].forEach(p => { if (by[p] && by[p] !== v['meta.serial']) v[`meta.serial${p}`] = by[p]; });
    }
    if (v['meta.date']) v['meta.date'] = normDate(v['meta.date']);
    if (v['meta.reason']) v['meta.reason'] = Common.optionOf(v['meta.reason'], McSchema.REASONS);
    Object.keys(v).forEach(k => { if (/^meta\./.test(k) && !v[k]) delete v[k]; });
  }

  // ---------------------------------------------------------------- đề mục kết quả (số thứ tự có thể không có: BBTN app xuất)
  const SECS = [
    ['visual', /^(?:\d+\.\s*)?Kiểm tra bên ngoài\s*\(Visual/i], ['ir', /^(?:\d+\.\s*)?Đo điện trở cách điện\s*\(Measurement/i],
    ['coil', /^(?:\d+\.\s*)?Đo điện trở (?:1|một) chiều cuộn đóng/i], ['motor', /^(?:\d+\.\s*)?Kiểm tra động cơ tích năng\s*\(Motor/i],
    ['timing', /^(?:\d+\.\s*)?Đo thời gian vận hành/i], ['aux', /^(?:\d+\.\s*)?Đo điện trở tiếp xúc tiếp điểm phụ/i],
    ['sf6', /^(?:\d+\.\s*)?Kiểm tra khí SF6\s*\(Gas/i], ['cap', /^(?:\d+\.\s*)?Đo điện dung tụ phân áp/i],
    ['hv', /^(?:\d+\.\s*)?Thí nghiệm điện áp xoay chiều tăng cao/i], ['hyd', /^(?:\d+\.\s*)?Kiểm tra đặc tính áp lực/i],
    ['end', /THIẾT\s+BỊ\s+THÍ\s+NGHIỆM|Testing instruments|^\(\(END\)\)$/i],
  ];
  const T_LINE = /nhiệt độ\s*:?\s*(?:t\s*=\s*)?(-?\d+(?:[.,]\d+)?)/i;
  const BREAKS = /có\s+(\d)\s+tiếp\s+điểm/i;
  const driveOfLine = t => (/hai\s+trụ/i.test(t) ? '3x2' : /3\s+pha\s+1\s+bộ/i.test(t) ? '1' : /3\s+pha\s+3\s+bộ/i.test(t) ? '3' : '');

  // ---------------------------------------------------------------- bảng theo toạ độ
  // cột pha: "Pha A" hoặc chữ "A" đứng riêng (bảng SF6, thủy lực)
  const phaseCols = l => l.chunks.map(c => ({ m: str(c.t).match(/^(?:Pha\s*)?([ABC])$|^Pha\s*([ABC])\b/), cx: c.cx }))
    .filter(x => x.m).map(x => ({ k: x.m[1] || x.m[2], cx: x.cx }));
  /**
   * Đọc một bảng: rowDefs [[khoá, regex nhãn]]. Trả { cols, plain: [{ row, col, val }], tagged: [{ row, ph, b, val }] }
   * row = bản ghi nhãn { k, pos, line } gần nhất; extra(l) thêm cột ngoài pha (vd 'u' điện áp đo).
   */
  function readTable(ls, rowDefs, extraCols) {
    const hi = ls.findIndex(l => phaseCols(l).length >= 2 || l.chunks.some(c => /^Bộ truyền động chung/i.test(str(c.t))));
    if (hi < 0) return null;
    const hdr = ls[hi];
    let cols = phaseCols(hdr);
    const common = hdr.chunks.find(c => /^Bộ truyền động chung/i.test(str(c.t)));
    if (common) cols = [{ k: 'ABC', cx: common.cx }];
    (extraCols || []).forEach(([k, re]) => { const c = hdr.chunks.find(x => re.test(str(x.t))); if (c) cols.push({ k, cx: c.cx }); });
    const left = Math.min(...cols.map(c => c.cx)) - 40;
    const body = ls.slice(hi + 1);
    const labels = [];
    body.forEach(l => l.chunks.filter(c => c.cx < left).forEach(c => {
      const t = str(c.t);
      const d = rowDefs.find(([, re]) => re.test(t));
      if (d) labels.push({ k: d[0], pos: pos(l), t });
    }));
    // nhãn nhóm (g_…: "Độ không đồng thời trong 1 pha / giữa các pha") chỉ để phân loại, không nhận giá trị
    const near = p => labels.filter(x => !/^g_/.test(x.k)).reduce((b, x) => (!b || Math.abs(x.pos - p) < Math.abs(b.pos - p) ? x : b), null);
    const nearCol = cx => cols.reduce((b, c) => (Math.abs(c.cx - cx) < Math.abs(b.cx - cx) ? c : b), cols[0]);
    const plain = [], tagged = [];
    const groups = {}; // pha → nhóm đang mở { items, last }
    const close = ph => { const g = groups[ph]; if (g && g.items.length) { const mid = g.items.reduce((s, x) => s + x.p, 0) / g.items.length; const row = near(mid); if (row) g.items.forEach(x => tagged.push({ row, ph, b: x.b, val: x.val })); } groups[ph] = null; };
    body.forEach(l => {
      const p = pos(l);
      l.chunks.filter(c => c.cx >= left).forEach(c => {
        const t = str(c.t);
        const tags = [...t.matchAll(TAG)];
        if (tags.length) {
          tags.forEach(m => {
            const ph = m[1], b = +m[2];
            if (groups[ph] && b <= groups[ph].last) close(ph);
            groups[ph] = groups[ph] || { items: [], last: 0 };
            groups[ph].last = b;
            if (m[3]) groups[ph].items.push({ b, val: str(m[3]).replace(/\s+/g, ''), p });
          });
          return;
        }
        if (!VAL.test(t)) return;
        const row = near(p);
        if (row && Math.abs(row.pos - p) <= 40) plain.push({ row, col: nearCol(c.cx).k, val: t.replace(/\s+/g, ''), cx: c.cx });
      });
    });
    PH.forEach(close);
    return { cols, plain, tagged, labels, hdr: hi };
  }
  // đề mục con cuối cùng trước bảng (mẫu cũ liệt kê đủ đề mục con; bảng nằm sau đề mục đúng cấu hình)
  function lastBefore(ls, idx, fn) {
    let got = '';
    ls.slice(0, idx < 0 ? ls.length : idx).forEach(l => { const x = fn(textOf(l)); if (x) got = x; });
    return got;
  }

  // ---------------------------------------------------------------- đọc
  function parseLines(lines, fileName) {
    const T = EquipmentTypes.get('MC');
    const v = {}, cfg = T.defaultCfg(), warnings = [];
    const start = lines.findIndex(l => /KẾT\s+QUẢ\s+(?:KIỂM\s+ĐỊNH,?\s*)?THÍ\s+NGHIỆM|TESTING\s+RESULTS/i.test(textOf(l)));
    const headLines = start < 0 ? lines.filter(l => l.page === 0) : lines.slice(0, start);
    const headOk = headLines.some(l => TITLE.test(textOf(l)));
    readHead(headLines, v);
    const rn = lines.map(textOf).join('\n').match(/Số\s+biên\s+bản\s*:\s*([\w./-]+)/i);
    const reportNo = rn ? rn[1] : '';

    const sec = {};
    let cur = null;
    (start < 0 ? [] : lines.slice(start + 1)).forEach(l => {
      const t = textOf(l);
      const hit = SECS.find(([, re]) => re.test(t));
      if (hit) { cur = hit[0]; if (cur !== 'end') sec[cur] = sec[cur] || []; return; }
      if (cur && cur !== 'end') sec[cur].push(l);
    });
    const tempOf = (ls, key) => { const l = (ls || []).find(x => T_LINE.test(textOf(x))); if (l) v[key] = textOf(l).match(T_LINE)[1]; };

    // ---- 1. kiểm tra bên ngoài + bảng thao tác
    if (sec.visual) {
      const ls = sec.visual;
      const hi = ls.findIndex(l => /^STT\b|Hạng mục \(Test items\)/i.test(textOf(l)));
      const txt = (hi < 0 ? ls : ls.slice(0, hi)).map(textOf).filter(t => t && !/^Đánh giá$|^\(Estimate\)$/i.test(t)).join(' ');
      if (txt) v['visual.text'] = txt;
      if (hi >= 0) {
        const OPS = [['man', /bằng tay/i], ['close', /Thao tác đóng bằng điện/i], ['open', /Thao tác cắt bằng điện/i]];
        const labels = [];
        ls.slice(hi + 1).forEach(l => l.chunks.forEach(c => {
          const d = OPS.find(([, re]) => re.test(str(c.t)));
          if (d) {
            labels.push({ k: d[0], pos: pos(l) });
            const u = textOf(l).match(/(\d+)\s*%/);
            if (u && d[0] !== 'man') v[`mc.op.${d[0]}.u`] = u[1];
          }
        }));
        ls.slice(hi + 1).forEach(l => l.chunks.forEach(c => {
          const t = str(c.t);
          if (!/^(Đạt|Không đạt)$/i.test(t) || !labels.length) return;
          const row = labels.reduce((b, x) => (Math.abs(x.pos - pos(l)) < Math.abs(b.pos - pos(l)) ? x : b));
          if (!v[`mc.op.${row.k}.eval`]) v[`mc.op.${row.k}.eval`] = /^Không/i.test(t) ? 'Không đạt' : 'Đạt';
        }));
      }
    }

    // ---- đọc các bảng (chưa gán khoá: khoá phụ thuộc cấu hình)
    // Mẫu đánh số cuộn theo ký hiệu hãng (Y1 cuộn đóng, Y2 / Y3 cuộn cắt): "Cuộn cắt 2" là cuộn cắt 1 của app,
    // "Cuộn cắt 3" là cuộn cắt 2. Xét riêng từng bảng (một BBTN có thể ghi bảng cách điện "cắt 1, 2" nhưng bảng
    // điện trở / thời gian "cắt 2, 3"): bảng có "cuộn cắt 3" mà không có "cuộn cắt 1" → dịch số.
    const shifted = [];
    const tripNo = (ls, name) => {
      const t = (ls || []).map(textOf).join('\n');
      const n23 = /Cuộn\s+cắt\s*3|cắt\s+cuộn\s*3/i.test(t) && !/Cuộn\s+cắt\s*1|cắt\s+cuộn\s*1/i.test(t);
      if (n23) shifted.push(name);
      return n23 ? ['2', '3'] : ['1', '2'];
    };
    const coilDefs = ([T1, T2]) => [['close', /^Cuộn đóng/i], ['trip1', new RegExp(`^Cuộn cắt ${T1}`, 'i')], ['trip2', new RegExp(`^Cuộn cắt ${T2}`, 'i')]];
    const [T1, T2] = tripNo(sec.timing, 'thời gian cắt, không đồng thời');
    const COILS = coilDefs(tripNo(sec.coil, 'điện trở một chiều cuộn'));
    const IR_COILS = coilDefs(tripNo(sec.ir, 'cách điện cuộn'));
    if (shifted.length) warnings.push(`BBTN đánh số cuộn cắt 2, 3 (Y2, Y3) ở bảng ${shifted.join('; ')} — app ghi vào cuộn cắt 1, 2; soát lại.`);
    const irT = sec.ir && readTable(sec.ir, [['main', /^Phần dẫn điện sơ cấp/i], ['open', /^Giữa các tiếp điểm/i], ['ctrl', /^Mạch điều khiển/i]]
      .concat(IR_COILS, [['motor', /^Động cơ tích năng/i]]), [['u', /^Điện áp đo/i]]);
    const coilT = sec.coil && readTable(sec.coil, COILS);
    const motT = sec.motor && readTable(sec.motor, [['r', /^Điện trở 1 chiều|^Điện trở một chiều/i], ['i', /^Dòng tích năng/i], ['t', /^Thời gian tích năng/i]]);
    const tT = sec.timing && readTable(sec.timing, [
      ['rc', /^Điện trở tiếp xúc/i], ['o1', new RegExp(`^Thời gian cắt cuộn ${T1}|^Thời gian cắt \\(Opening`, 'i')], ['o2', new RegExp(`^Thời gian cắt cuộn ${T2}`, 'i')],
      ['c', /^Thời gian đóng/i], ['pir', /^Thời gian tham gia của điện trở đóng trước/i], ['co', /^Thời gian tiếp xúc trong chu trình CO/i],
      ['dead', /^Thời gian ngừng tiếp xúc/i],
      ['g_in', /trong 1 pha|\(Diff\. time in phase\)/i], ['g_ph', /giữa các pha|\(Diff\. time between phases\)/i],
      ['s_o1', new RegExp(`^Cuộn cắt ${T1} \\(Open|^Cắt \\(Open`, 'i')], ['s_o2', new RegExp(`^Cuộn cắt ${T2} \\(Open`, 'i')], ['s_c', /^(?:Cuộn )?Đóng(?:\s*\d)?\s*\(Close/i], ['s_pir', /^Điện trở đóng trước \(PIR\)/i],
    ]);
    const sfT = sec.sf6 && readTable(sec.sf6, [
      ['p', /^Áp lực khí SF6/i], ['ppm', /^Độ ẩm khí.*ppm/i], ['dew', /^Độ ẩm khí.*(?:0F|°C|ºC|oC)|^Nhiệt độ điểm sương/i], ['pur', /^Độ tinh khiết/i],
      ['so2', /^Thành phần SO2/i], ['hf', /^Thành phần HF/i], ['lv1', /^Tiếp điểm áp lực khí cấp 1/i], ['lv2', /^Tiếp điểm áp lực khí cấp 2/i],
    ]);
    const capT = sec.cap && readTable(sec.cap, [1, 2, 3, 4].map(i => [`c${i}`, new RegExp(`^(?:Tụ\\s*)?${i}\\s*\\(pF\\)`, 'i')]));
    const hydT = sec.hyd && readTable(sec.hyd, [['loss', /tổn hao áp lực|∆P\/t|ΔP\/t/i], ['fill', /^Thời gian nạp áp lực/i]]);

    // ---- cấu hình theo số liệu và đề mục con
    const maxTag = (tb, rows) => (tb ? tb.tagged.filter(x => !rows || rows.includes(x.row.k)).reduce((m, x) => Math.max(m, x.b), 0) : 0);
    const nSub = Math.max(+lastBefore(sec.timing || [], tT ? tT.hdr : -1, t => (t.match(BREAKS) || [])[1] || '') || 0,
      +lastBefore(sec.ir || [], irT ? irT.hdr : -1, t => (t.match(BREAKS) || [])[1] || '') || 0);
    const nTag = Math.max(maxTag(tT, ['rc', 'o1', 'o2', 'c', 'pir', 'co', 'dead']), maxTag(irT, ['open']));
    cfg.breaks = McSchema.clampBreaks(nTag || nSub || 1);
    if (nTag && nSub && nTag !== nSub) warnings.push(`Đề mục ghi máy cắt ${nSub} tiếp điểm/1 pha nhưng số liệu có ${nTag} chỗ cắt — app lấy ${nTag}.`);
    let drives = '';
    if (maxTag(coilT) >= 2 || maxTag(irT, ['close', 'trip1', 'trip2']) >= 2) drives = '3x2';
    else if (coilT && coilT.cols.some(c => c.k === 'ABC')) drives = '1';
    else {
      [[sec.coil, coilT], [sec.motor, motT], [sec.sf6, sfT]].some(([ls, tb]) => { if (ls && tb) drives = lastBefore(ls, tb.hdr, driveOfLine); return !!drives; });
      if (!drives && sec.ir && irT) drives = lastBefore(sec.ir, irT.hdr, t => (/^b\.\s/.test(t) ? '3' : /^a\.\s/.test(t) ? '1' : ''));
    }
    cfg.drives = drives || '3';
    const hasRow = (tb, k) => tb && (tb.plain.some(x => x.row.k === k) || tb.tagged.some(x => x.row.k === k));
    cfg.trips = 2; // máy cắt luôn 2 cuộn cắt; BBTN chỉ ghi một cột cắt thì cột cuộn 2 để trống
    cfg.pir = hasRow(tT, 'pir') || hasRow(tT, 's_pir') ? '1' : '';
    cfg.gradCap = capT && capT.plain.length ? '1' : '';
    const mt = String(v['meta.mech'] || '');
    cfg.mech = /thủy\s*lực|thuỷ\s*lực|hydraulic/i.test(mt) ? 'hydraulic' : /khí\s*nén|pneumatic/i.test(mt) ? 'pneumatic'
      : hydT && hydT.plain.length ? 'hydraulic' : 'spring';
    const n = cfg.breaks, x2 = cfg.drives === '3x2', one = cfg.drives === '1';
    const set = (k, val) => { if (val !== '' && val !== undefined && v[k] === undefined) v[k] = val; };

    // ---- 2. cách điện
    if (irT) {
      tempOf(sec.ir, 'ir.t');
      const ctrlOnly = [];
      irT.plain.forEach(({ row, col, val, cx }) => {
        const k = row.k;
        const rk = k === 'open' ? 'open1' : COILS.some(c => c[0] === k) && x2 ? `${k}_p1` : k;
        if (col === 'u') { set(`mc.ir.${rk}.u`, val); return; }
        if (col === 'ABC') return;
        // mạch điều khiển ghi một ô chung (ô gộp giữa bảng) → pha A
        if (k === 'ctrl') { ctrlOnly.push({ col, val, cx }); return; }
        set(`mc.ir.${rk}.${col}`, val);
      });
      if (ctrlOnly.length === 1) {
        set('mc.ir.ctrl.A', ctrlOnly[0].val);
        warnings.push('Cách điện mạch điều khiển ghi một giá trị chung cho 3 pha — app đưa vào pha A; soát lại.');
      } else ctrlOnly.forEach(x => set(`mc.ir.ctrl.${x.col}`, x.val));
      irT.tagged.forEach(({ row, ph, b, val }) => {
        if (row.k === 'open') set(`mc.ir.open${b}.${ph}`, val);
        else if (COILS.some(c => c[0] === row.k)) set(`mc.ir.${row.k}_p${b}.${ph}`, val);
        else if (b === 1) set(`mc.ir.${row.k}.${ph}`, val);
      });
    }
    // ---- 3, 4. cuộn đóng / cắt, động cơ (1 bộ truyền động: cột chung)
    const byDrive = (tb, id, rowKey) => {
      if (!tb) return;
      tb.plain.forEach(({ row, col, val }) => {
        const rk = rowKey(row.k, 1);
        if (one) { set(`${id}.${rk}.ABC`, val); return; }
        if (col !== 'ABC') set(`${id}.${rk}.${col}`, val);
      });
      tb.tagged.forEach(({ row, ph, b, val }) => set(`${id}.${rowKey(row.k, b)}.${one ? 'ABC' : ph}`, val));
    };
    if (coilT) { tempOf(sec.coil, 'coil.t'); byDrive(coilT, 'mc.coil', (k, b) => (x2 ? `${k}_p${b}` : k)); }
    if (motT) byDrive(motT, 'mc.motor', k => k);
    // ---- 5. thời gian, R tiếp xúc, độ không đồng thời
    if (tT) {
      const gl = tT.labels.filter(x => /^g_/.test(x.k));
      const kindOf = lab => { const g = gl.reduce((b, x) => (!b || Math.abs(x.pos - lab.pos) < Math.abs(b.pos - lab.pos) ? x : b), null); return g ? g.k : 'g_ph'; };
      tT.plain.forEach(({ row, col, val }) => {
        if (/^g_/.test(row.k) || col === 'ABC') return;
        if (/^s_/.test(row.k)) {
          const q = row.k.slice(2);
          const kind = kindOf(row);
          // giữa các pha: ô gộp 3 pha (một giá trị); MC 1 chỗ cắt chỉ có bảng giữa các pha
          if (kind === 'g_ph' || n === 1) set(`mc.synca.${q}.v`, val); else set(`mc.syncp.${q}.${col}`, val);
          return;
        }
        set(`mc.t.${col}1.${row.k}`, val);
      });
      tT.tagged.forEach(({ row, ph, b, val }) => { if (!/^[gs]_/.test(row.k)) set(`mc.t.${ph}${b}.${row.k}`, val); });
    }
    // ---- 6. tiếp điểm phụ: cột Hàng kẹp | Tiếp điểm | Điện trở
    if (sec.aux) {
      const ls = sec.aux;
      const hi = ls.findIndex(l => l.chunks.some(c => /^Hàng kẹp/i.test(str(c.t))));
      if (hi >= 0) {
        const h = ls[hi];
        const cx = re => { const c = h.chunks.find(x => re.test(str(x.t))); return c ? c.cx : null; };
        const cols = [['clamp', cx(/^Hàng kẹp/i)], ['ab', cx(/^Tiếp điểm/i)], ['r', cx(/^Điện trở/i)]].filter(c => c[1] !== null);
        let i = 0;
        ls.slice(hi + 1).forEach(l => {
          if (/^\(Clamps\)/i.test(textOf(l))) return;
          const row = {};
          l.chunks.forEach(c => { const k = cols.reduce((b, x) => (Math.abs(x[1] - c.cx) < Math.abs(b[1] - c.cx) ? x : b))[0]; row[k] = str(`${row[k] || ''} ${c.t}`); });
          if (!row.clamp && !row.r) return;
          if (row.ab && !/^[ab]$/i.test(row.ab)) return;
          i++;
          if (i > 40) return;
          set(`mc.aux.r${i}.clamp`, row.clamp || '');
          set(`mc.aux.r${i}.ab`, row.ab ? row.ab.toLowerCase() : '');
          set(`mc.aux.r${i}.r`, row.r || '');
        });
        if (i > 40) warnings.push(`Bảng tiếp điểm phụ có ${i} dòng — app nhận tối đa 40 dòng.`);
        if (i) cfg.auxRows = Math.max(8, Math.min(40, i));
      }
    }
    // ---- 7. SF6, 8. tụ phân áp, 10. thủy lực
    const byPhase = (tb, id) => tb && tb.plain.forEach(({ row, col, val }) => { if (PH.includes(col)) set(`${id}.${row.k}.${col}`, val); });
    byPhase(sfT, 'mc.sf6');
    byPhase(capT, 'mc.cap');
    if (hydT) hydT.plain.forEach(({ row, col, val }) => set(`mc.hyd.${row.k}.${one ? 'ABC' : col}`, val));
    // ---- 9. cao áp: chỉ ghi lại chữ
    if (sec.hv) { const t = sec.hv.map(textOf).filter(Boolean).join(' '); if (t) v['hv.text'] = t; }

    // số liệu ngoài cấu hình (vd chỗ cắt 5) không có ô trong biểu mẫu
    const schema = T.buildSchema(T.normalizeCfg(cfg));
    const known = new Set();
    Common.eachGrid(schema, g => g.rows.forEach(r => g.cols.forEach(c => known.add(`${g.id}.${r.k}.${c.k}`))));
    const lost = Object.keys(v).filter(k => /^mc\./.test(k) && !known.has(k));
    if (lost.length) { warnings.push(`${lost.length} ô số liệu không khớp cấu hình biểu mẫu (vd ${lost[0]}) — đã bỏ; soát lại cấu hình.`); lost.forEach(k => delete v[k]); }

    const count = Object.keys(v).filter(k => /^mc\./.test(k) && !/\.u$/.test(k) && !/^mc\.op\./.test(k) && !/^mc\.aux\.r\d+\.(clamp|ab)$/.test(k)).length;
    if (!String(v['meta.serial'] || '').trim()) warnings.push('Không đọc được số chế tạo — nhập tay trước khi lưu CSDL');
    if (!Common.isoDate(v['meta.date'])) warnings.push(`Không đọc được ngày thí nghiệm${v['meta.date'] ? ` (“${v['meta.date']}”)` : ''} — cần dạng dd/mm/yyyy`);
    if (!headOk) warnings.push('Không thấy tiêu đề "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT SF6" — kiểm tra file có đúng BBTN máy cắt không');
    if (count < 5) warnings.push(`Chỉ đọc được ${count} ô số liệu — kiểm tra file có đúng mẫu BBTN máy cắt không`);
    if (cfg.mech !== 'spring' && !mt) warnings.push('Kiểu truyền động suy ra từ bảng đặc tính áp lực (thủy lực) — soát lại.');
    const state = {
      type: 'MC', v, cfg: T.normalizeCfg(cfg), sum: { tick: {}, ev: {} }, att: {}, created: new Date().toISOString(),
      imported: { file: fileName, format: 'pdf', layout: 'MC', reportNo, at: new Date().toISOString() },
    };
    return { state, layout: 'MC', count, warnings, reportNo };
  }

  // PDF (trang = mảng { str, x, y, w } từ PdfText): dòng theo toạ độ, bỏ đầu / chân trang lặp lại
  function linesOf(pages) {
    if (window.MineruBlocks && MineruBlocks.is(pages)) return MineruBlocks.lines(pages, 'BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT');
    const byPage = (pages || []).map(p => ReportBlocks.pdfLines(p));
    const edge = ls => ls.filter((l, k) => k < 3 || k >= ls.length - 2);
    const seen = {};
    byPage.forEach(ls => new Set(edge(ls).map(l => l.text)).forEach(t => { seen[t] = (seen[t] || 0) + 1; }));
    const junk = (l, k, ls) => /^(Trang|Page)\s*\d+\s*\/\s*\d+$/i.test(l.text) || (byPage.length > 1 && seen[l.text] > 1 && (k < 3 || k >= ls.length - 2));
    return byPage.flatMap((ls, pg) => ls.filter((l, k) => !junk(l, k, ls)).map(l => Object.assign(l, { page: pg })));
  }
  function readPdf(pages, fileName, opts) {
    const lines = linesOf(pages);
    if (!lines.some(l => TITLE.test(l.text))) throw new Error(`${fileName}: không phải BBTN máy cắt (không thấy "BIÊN BẢN … THÍ NGHIỆM MÁY CẮT")`);
    const out = parseLines(lines, fileName);
    // số biên bản nằm ở đầu trang (dòng lặp lại đã bị lọc): đọc từ trang 1 gốc
    if (!out.reportNo) {
      const m = ReportBlocks.pdfLines((pages || [])[0] || []).map(l => l.text).join('\n').match(/Số\s+biên\s+bản\s*:\s*([\w./-]+)/i);
      if (m) { out.reportNo = m[1]; out.state.imported.reportNo = m[1]; }
    }
    if (!out.reportNo) out.warnings.push('Chưa đọc được số biên bản.');
    if (opts && opts.ocr) out.warnings.push('PDF scan: số liệu đọc qua OCR có thể sai chữ số hoặc lệch cột — soát kỹ từng bảng.');
    return out;
  }
  // .docx: chưa hỗ trợ (BBTN máy cắt cũ của đơn vị lưu PDF)
  function read(tpl, fileName) {
    throw new Error(`${fileName}: máy cắt hiện chỉ đọc BBTN dạng PDF — lưu file sang PDF rồi chọn lại`);
  }

  window.McImportReport = { read, readPdf, parseLines, linesOf, normDate };
})();
