// Đánh giá xu hướng theo thiết bị (X46, hàm thuần): tên hạng mục / đại lượng của mọi loại thiết bị, nhóm dòng v_trend_delta
// thành hạng mục → chuỗi (đại lượng · sơ đồ · nấc) → đường (máy · pha), khung thời gian đánh giá, xếp mức đánh giá từng đường
// (dùng TrendForecast: Mann–Kendall, độ dốc Sen, OLS; ngưỡng QĐ 1901 theo giá trị khởi đầu nếu có).
// CHỈ THAM KHẢO: không thay đánh giá tổng hợp theo Điều 3 QĐ 1901. Không truy cập giao diện hay CSDL.
(function () {
  'use strict';
  /** Tên hạng mục theo mã measurements.item (mọi loại thiết bị). Mã chưa có tên → hiện mã. */
  const ITEM_LABELS = {
    // Máy biến áp
    IR: 'Điện trở cách điện', WTGD: 'tgδ & điện dung cuộn dây', DCR: 'Điện trở một chiều', RATIO: 'Tỷ số biến', BUSHING: 'Sứ đầu vào',
    BUSHING_AC: 'Thử AC sứ', NOLOAD: 'Không tải', MOISTURE: 'Độ ẩm cách điện cứng', OLTC: 'OLTC', BCT_IR: 'TI chân sứ – cách điện',
    BCT_RATIO: 'TI chân sứ – tỷ số', BCT_DCR: 'TI chân sứ – R một chiều', BCT_EXC: 'TI chân sứ – đặc tính V-A', VECTOR: 'Tổ đấu dây', VISUAL: 'Kiểm tra bên ngoài', BCT: 'TI chân sứ',
    SC: 'Ngắn mạch', FRA: 'Đáp ứng tần số quét', DFR: 'Đáp ứng điện môi',
    // Máy cắt
    MC_IR: 'Điện trở cách điện', MC_COIL: 'Cuộn đóng / cắt', MC_MOTOR: 'Động cơ tích năng', MC_RC: 'Điện trở tiếp xúc', MC_T: 'Thời gian đóng / cắt',
    MC_SYNC: 'Độ đồng thời', MC_AUX: 'Tiếp điểm phụ', MC_SF6: 'Khí SF6', MC_CAP: 'Tụ phân áp', MC_HYD: 'Bộ truyền động thủy lực', MC_HV: 'Thử điện áp cao',
    // Máy biến dòng điện
    TI_IR: 'Điện trở cách điện', TI_TGD: 'tgδ & điện dung', TI_EXC: 'Đặc tính từ hóa', TI_RATIO: 'Tỷ số biến', TI_DCR: 'Điện trở một chiều', TI_HV: 'Thử điện áp cao', TI_POL: 'Cực tính',
    // Máy biến điện áp
    TU_IR: 'Điện trở cách điện', TU_TGD: 'tgδ & điện dung', TU_DCR: 'Điện trở một chiều', TU_RATIO: 'Tỷ số biến', TU_IND: 'Thử điện áp cảm ứng', TU_POL: 'Cực tính',
    // Kháng điện dầu
    KH_IR: 'Điện trở cách điện', KH_WTGD: 'tgδ & điện dung cuộn dây', KH_DCR: 'Điện trở một chiều', KH_IMP: 'Trở kháng', KH_CORE: 'Cách điện lõi từ',
    KH_MOIST: 'Độ ẩm cách điện cứng', KH_BUSHING: 'Sứ đầu vào', KH_BCT_IR: 'TI chân sứ – cách điện', KH_BCT_RATIO: 'TI chân sứ – tỷ số', KH_BCT_DCR: 'TI chân sứ – R một chiều',
    // Dao cách ly
    DCL_OP: 'Thao tác', DCL_TIME: 'Thời gian thao tác', DCL_IR: 'Điện trở cách điện', DCL_RC: 'Điện trở tiếp xúc', DCL_MOTOR: 'Động cơ truyền động', DCL_HV: 'Thử điện áp cao', DCL_AUX: 'Tiếp điểm phụ',
    // Chống sét van
    CSV_VISUAL: 'Kiểm tra bên ngoài', CSV_TEMP: 'Nhiệt độ', CSV_IR: 'Điện trở cách điện', CSV_LEAK: 'Dòng điện rò', CSV_REF: 'Điện áp tham chiếu', CSV_CNT: 'Bộ đếm sét', CSV_LOSS: 'Tổn hao',
    // Kháng điện khô
    KK_IR: 'Điện trở cách điện', KK_DCR: 'Điện trở một chiều', KK_IMP: 'Trở kháng',
  };
  /** Tên đại lượng hay gặp (measurements.param); còn lại hiện mã */
  const PARAM_LABELS = {
    R: 'R', R15: 'R15″', R60: 'R60″', R600: 'R600″', PI: 'PI', DAR: 'DAR', TGD: 'tgδ', TGD1: 'tgδ C1', TGD2: 'tgδ C2', C: 'Điện dung', C1: 'C1', C2: 'C2', CN: 'Cn',
    RATIO: 'Tỷ số', ERR: 'Sai số tỷ số', P0: 'P0', I0: 'I0', U: 'Điện áp', I: 'Dòng điện', T: 'Thời gian', Z: 'Trở kháng', L: 'Điện cảm',
  };
  const itemLabel = code => ITEM_LABELS[code] || String(code || '');
  const paramLabel = p => PARAM_LABELS[p] || String(p || '');
  const num = x => (x === null || x === undefined || x === '' ? NaN : Number(x));
  const day = s => String(s || '').slice(0, 10);

  /** Khóa chuỗi (cùng đại lượng, sơ đồ, nấc) — giống trang Xu hướng cũ; khóa đường (máy · pha) */
  // sơ đồ đo ghi theo pha ("AN", "BN" hoặc "A"): bỏ pha để các pha vào cùng một chuỗi (so sánh giữa các pha)
  const cfgOf = r => {
    const c = r.config === null || r.config === undefined ? '' : String(r.config), p = String(r.phase || '').trim().toUpperCase();
    if (!p) return c;
    if (c.toUpperCase() === p + 'N') return 'N';
    return c.toUpperCase() === p ? '' : c;
  };
  const seriesKey = r => [r.item, r.param, cfgOf(r), r.tap].map(x => (x === null || x === undefined ? '' : x)).join('|');
  const lineKey = r => `${r.serial_no || ''}${r.phase ? ' · pha ' + r.phase : ''}`;
  /** Nhãn chuỗi: "R60″ · HV-LV+E · nấc 9a" */
  const seriesLabel = r => [paramLabel(r.param), cfgOf(r), r.tap ? 'nấc ' + r.tap : ''].filter(Boolean).join(' · ');

  /** Ngưỡng xu hướng ngoài MBA (chủ dự án duyệt 24/12/2026, X46 GĐ2): so với giá trị khởi đầu, giá trị lấy từ Criteria.limits() (qd1901.js).
   * kind: abs (lệch hai chiều) | drop | rise | times (≤ n lần giá trị khởi đầu); soft: vượt thì "Cần xem xét" (không phải "vượt ngưỡng") */
  const RULES = {
    'TI_DCR:R': { src: 'Điều 10', lim: [['TI_DCR_DEV', 'abs']] },
    'TU_DCR:R': { src: 'Điều 11', lim: [['TU_DCR_DEV', 'abs']] },
    'TU_TGD:C': { src: 'Điều 11', lim: [['TU_C_DEV', 'abs']] },
    'KH_WTGD:C': { src: 'Điều 9 mục 5', lim: [['WINDING_C_DEV', 'abs']] },
    'KH_BUSHING:C1': { src: 'Điều 62 → Điều 38 mục 3c', lim: [['BUSHING_C1_DEV', 'abs']] },
    'KH_BUSHING:TGD1': { src: 'Điều 62 → Điều 38 mục 3a', lim: [['BUSHING_TGD_RISE_FAIL', 'rise'], ['BUSHING_TGD_RISE_WARN', 'rise', true]] },
    'KH_IR:R60': { src: 'Điều 9 Bảng 3 ghi chú d', lim: [['IR_DROP', 'drop', true]] },
    'CSV_LEAK:I_RES': { src: 'Điều 15', lim: [['CSV_IR_RES_X', 'times']] },
  };
  // căn cứ các ngưỡng MBA có sẵn trong TrendForecast.LIMIT_RULES
  const MBA_SOURCES = { 'IR:R60': 'Điều 9 mục 4', 'WTGD:TGD': 'Điều 30', 'WTGD:C': 'Điều 9 mục 5', 'BUSHING:C1': 'Điều 38 mục 3c', 'BUSHING:TGD1': 'Điều 38 mục 3a', 'DCR:R': 'Điều 9 mục 7', 'NOLOAD:P0': 'Điều 34' };
  const mbaRule = k => !!(window.TrendForecast && TrendForecast.LIMIT_RULES[k]);
  const hasRule = (item, param) => !!RULES[`${item}:${param}`] || mbaRule(`${item}:${param}`);
  const sourceOf = (item, param) => { const k = `${item}:${param}`; return (RULES[k] && RULES[k].src) || (mbaRule(k) && MBA_SOURCES[k]) || ''; };
  /** Ngưỡng tuyệt đối theo giá trị khởi đầu → [{ value, dir, pct, key, soft? }] */
  function limitsFor(item, param, base, L, config) {
    const k = `${item}:${param}`;
    if (mbaRule(k)) {
      const out = TrendForecast.limitsFor(item, param, base, L, config), b = num(base), w = L ? num(L.BUSHING_TGD_RISE_WARN) : NaN;
      // sứ MBA: tgδ C1 tăng 70–100 % so với khởi đầu → cần xem xét (Điều 38 mục 3a; chủ dự án duyệt 24/12/2026)
      if (k === 'BUSHING:TGD1' && out.length && Number.isFinite(w)) out.push({ value: b * (1 + w / 100), dir: 'up', pct: w, key: 'BUSHING_TGD_RISE_WARN', soft: true });
      return out;
    }
    const R = RULES[k], b = num(base);
    if (!R || !Number.isFinite(b) || b === 0 || !L) return [];
    const out = [];
    R.lim.forEach(([key, kind0, soft]) => {
      let pct = num(L[key]), kind = kind0;
      if (!Number.isFinite(pct)) return;
      if (kind === 'times') { pct = (pct - 1) * 100; kind = 'rise'; }
      const extra = soft ? { soft: true } : {};
      if (kind === 'drop' || kind === 'abs') out.push(Object.assign({ value: b * (1 - pct / 100), dir: 'down', pct: -pct, key }, extra));
      if (kind === 'rise' || kind === 'abs') out.push(Object.assign({ value: b * (1 + pct / 100), dir: 'up', pct, key }, extra));
    });
    return out;
  }

  /** So sánh giữa các pha (cùng chuỗi, cùng ngày đo). how: avg = (max − min) / trung bình; min = (max − min) / min; mean = lệch lớn nhất so với trung bình.
   * Hạng mục không có tiêu chí giữa các pha: tính (max − min) / trung bình để tham khảo. */
  const PHASE_RULES = {
    'DCR:R': { key: 'DCR_DEV', how: 'avg', src: 'Điều 9 mục 7' },
    'KH_DCR:R': { key: 'DCR_DEV', how: 'avg', src: 'Điều 9 mục 7' },
    'RATIO:K': { key: 'RATIO_DEV', how: 'avg', src: 'Điều 9 mục 6; Điều 33' },
    'KH_IMP:Z': { key: 'KH_IMP_PHASE', how: 'mean', src: 'Điều 9 Bảng 3 ghi chú c' },
    'MC_RC:R': { key: 'MC_RC_PHASE', how: 'min', src: 'Điều 12' },
    'DCL_RC:R': { key: 'DCL_RC_PHASE', how: 'min', src: 'Điều 13' },
  };
  const PHASE_TEXT = { avg: '(max − min) / trung bình', min: '(max − min) / min', mean: 'lệch lớn nhất so với trung bình' };
  /** @param {any[]} rows dòng của một chuỗi (đã lọc khung) @param {any} L @returns {any[]} nhóm: { date, serial, vals: [{ phase, serial, v }], mean, spread, how, limit, status, src } */
  function phaseGroups(rows, L) {
    const by = {};
    (rows || []).forEach(r => {
      const ph = String(r.phase || '').trim().toUpperCase(), v = num(r.value_cmp);
      if (!['A', 'B', 'C'].includes(ph) || !Number.isFinite(v)) return;
      (by[day(r.test_date)] = by[day(r.test_date)] || []).push({ phase: ph, serial: r.serial_no || '', v, r });
    });
    const out = [];
    Object.keys(by).forEach(d => {
      const list = by[d], phs = list.map(x => x.phase);
      // trùng pha trong cùng ngày (nhiều máy): so trong từng máy
      const parts = new Set(phs).size === phs.length ? [list] : Object.values(list.reduce((m, x) => { (m[x.serial] = m[x.serial] || []).push(x); return m; }, {}));
      parts.forEach(g => {
        if (new Set(g.map(x => x.phase)).size < 2 || new Set(g.map(x => x.phase)).size !== g.length) return;
        const r0 = g[0].r, rule = PHASE_RULES[`${r0.item}:${r0.param}`] || null, how = rule ? rule.how : 'avg';
        const vs = g.map(x => x.v), mx = Math.max(...vs), mn = Math.min(...vs), mean = vs.reduce((a, b) => a + b, 0) / vs.length;
        const spread = how === 'min' ? (mn > 0 ? (mx - mn) / mn * 100 : NaN) : how === 'mean' ? Math.max(...vs.map(v => Math.abs(v - mean))) / Math.abs(mean) * 100 : (mx - mn) / Math.abs(mean) * 100;
        const limit = rule && L ? num(L[rule.key]) : NaN;
        let status = 'info';
        if (Number.isFinite(limit) && Number.isFinite(spread)) status = spread <= limit + 1e-9 ? 'pass' : 'fail';
        out.push({ date: d, serial: new Set(g.map(x => x.serial)).size === 1 ? g[0].serial : '', vals: g.map(x => ({ phase: x.phase, serial: x.serial, v: x.v })).sort((a, b) => a.phase.localeCompare(b.phase)),
          mean, spread, how, howText: PHASE_TEXT[how], limit: Number.isFinite(limit) ? limit : null, status, src: rule ? rule.src : '' });
      });
    });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }

  /** Đang so với gì: giá trị khởi đầu (xuất xưởng / sau lắp đặt / sau sửa chữa / lần đo xa nhất) hoặc chưa có gì để so */
  function baseInfo(last, nAll, reset) {
    const KL = (window.Common && Common.KIND_LABEL) || {}, b = num(last.base_value), d = last.base_date ? day(last.base_date) : '';
    const dd = d ? d.split('-').reverse().join('/') : '';
    if (!Number.isFinite(b)) return { kind: 'none', text: 'Chưa có giá trị khởi đầu — chưa so được' };
    if (nAll < 2) return { kind: 'single', text: 'Mới có 1 lần đo — chưa có số liệu để so' };
    if (reset || last.base_kind === 'AFTER_REPAIR') return { kind: 'repair', text: `Sau sửa chữa ${dd}` };
    if (last.base_kind === 'FAT') return { kind: 'fat', text: `Xuất xưởng ${dd}` };
    if (last.base_kind === 'SAT') return { kind: 'sat', text: `Sau lắp đặt ${dd}` };
    return { kind: 'earliest', text: `Lần đo xa nhất ${dd}${last.base_kind ? ` (${KL[last.base_kind] || last.base_kind})` : ''} — chưa có số liệu xuất xưởng / sau lắp đặt` };
  }

  /** Hạng mục → chuỗi có số liệu (chỉ dòng có value_cmp), mỗi chuỗi: số lần đo khác ngày, đơn vị, khoảng ngày.
   * Hạng mục xếp theo số lần đo nhiều nhất; chuỗi theo nhãn (nấc theo số).
   * @param {any[]} rows dòng v_trend_delta @returns {{ item: string, label: string, n: number, series: { key: string, label: string, param: string, config: string, tap: string, unit: string, n: number, lines: number, from: string, to: string, limited: boolean }[] }[]} */
  function catalog(rows) {
    const items = {};
    (rows || []).forEach(r => {
      if (!Number.isFinite(num(r.value_cmp))) return;
      const it = items[r.item] = items[r.item] || { item: r.item, label: itemLabel(r.item), series: {}, dates: new Set() };
      const k = seriesKey(r);
      const s = it.series[k] = it.series[k] || { key: k, label: seriesLabel(r), param: r.param || '', config: cfgOf(r), tap: r.tap || '', unit: r.unit || '', dates: new Set(), lines: new Set(), from: day(r.test_date), to: day(r.test_date) };
      s.dates.add(day(r.test_date)); s.lines.add(lineKey(r)); it.dates.add(day(r.test_date));
      if (day(r.test_date) < s.from) s.from = day(r.test_date);
      if (day(r.test_date) > s.to) s.to = day(r.test_date);
    });
    const tapNum = t => { const m = /^(\d+)([a-z]?)$/i.exec(String(t || '')); return m ? Number(m[1]) * 10 + (m[2] ? m[2].toLowerCase().charCodeAt(0) - 96 : 0) : NaN; };
    return Object.values(items).map(it => ({
      item: it.item, label: it.label, n: it.dates.size,
      series: Object.values(it.series).map(s => ({ key: s.key, label: s.label, param: s.param, config: s.config, tap: s.tap, unit: s.unit, n: s.dates.size, lines: s.lines.size, from: s.from, to: s.to,
        limited: hasRule(it.item, s.param), source: sourceOf(it.item, s.param) }))
        .sort((a, b) => a.param.localeCompare(b.param) || a.config.localeCompare(b.config) || ((tapNum(a.tap) - tapNum(b.tap)) || 0) || a.tap.localeCompare(b.tap)),
    })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  }

  /** Khung thời gian. kind: 'all' | 'base' (từ mốc khởi đầu của từng đường) | 'years' (n năm gần nhất tính tới lần đo mới nhất) | 'custom' (from–to)
   * @param {{ kind: string, years?: number, from?: string, to?: string }} spec @param {string} lastDate lần đo mới nhất (yyyy-mm-dd)
   * @returns {{ kind: string, from: string|null, to: string|null, base: boolean, label: string }} */
  function range(spec, lastDate) {
    const s = spec || { kind: 'all' };
    if (s.kind === 'base') return { kind: 'base', from: null, to: null, base: true, label: 'Từ mốc khởi đầu' };
    if (s.kind === 'years' && Number(s.years) > 0 && lastDate) {
      const d = new Date(day(lastDate) + 'T00:00:00Z');
      d.setUTCFullYear(d.getUTCFullYear() - Number(s.years));
      return { kind: 'years', from: d.toISOString().slice(0, 10), to: null, base: false, label: `${s.years} năm gần nhất` };
    }
    if (s.kind === 'custom' && (s.from || s.to)) {
      const f = s.from ? day(s.from) : null, t = s.to ? day(s.to) : null;
      return { kind: 'custom', from: f, to: t, base: false, label: `${f ? f.split('-').reverse().join('/') : '…'} – ${t ? t.split('-').reverse().join('/') : '…'}` };
    }
    return { kind: 'all', from: null, to: null, base: false, label: 'Tất cả' };
  }
  /** Dòng nằm trong khung (base: từ base_date của chính dòng) */
  function inRange(r, rg) {
    const d = day(r.test_date);
    if (!rg) return true;
    if (rg.base) return !r.base_date || d >= day(r.base_date);
    return (!rg.from || d >= rg.from) && (!rg.to || d <= rg.to);
  }

  /** Lọc dòng theo khung. Khung 'base': mốc khởi đầu của cả đường (máy · pha) lấy theo lần đo mới nhất của đường đó
   * (sau sửa chữa thì các lần trước sửa bị bỏ), giống mốc dự báo của v_trend_delta. @param {any[]} rows @param {any} rg */
  function windowRows(rows, rg) {
    if (!rg || !rg.base) return (rows || []).filter(r => inRange(r, rg));
    const since = {};
    (rows || []).forEach(r => { const k = lineKey(r) + '|' + seriesKey(r); if (!since[k] || day(r.test_date) >= since[k].d) since[k] = { d: day(r.test_date), b: r.base_date ? day(r.base_date) : '' }; });
    return (rows || []).filter(r => day(r.test_date) >= since[lineKey(r) + '|' + seriesKey(r)].b);
  }

  /** Mức đánh giá (thứ tự cần chú ý giảm dần) */
  // ref: hạng mục chưa có ngưỡng xu hướng trong QĐ 1901 — chỉ tham khảo (vẫn hiện hướng tăng / giảm), chờ có quy định
  const LEVELS = {
    exceeded: { rank: 6, text: 'Đã vượt ngưỡng', tone: 'fail' },
    review: { rank: 5, text: 'Cần xem xét', tone: 'warn' },
    predicted: { rank: 4, text: 'Dự báo chạm ngưỡng', tone: 'warn' },
    trend: { rank: 3, text: 'Có xu hướng', tone: 'info' },
    stable: { rank: 2, text: 'Ổn định', tone: 'pass' },
    ref: { rank: 1, text: 'Tham khảo', tone: 'none' },
    insufficient: { rank: 0, text: 'Chưa đủ số liệu', tone: 'missing' },
  };
  const ATTN_RANK = 3;

  /** Đánh giá các đường (máy · pha) của một chuỗi trong khung thời gian.
   * @param {any[]} rows dòng v_trend_delta của chuỗi (một seriesKey) @param {{ range?: any, fcYears?: number, limits?: any }} opts
   *   fcYears: 0 = tắt dự báo (vẫn kiểm định xu hướng, vẫn báo đã vượt ngưỡng); limits: Criteria.limits()
   * @returns {any[]} mỗi đường: { line, phase, serial, unit, n, nOut, first, last, base, baseDate, baseKind, changeBase, changePrev, fc, warn, level, dir, p, ratePerYear } */
  function evaluate(rows, opts = {}) {
    const rg = opts.range || null, years = Number(opts.fcYears) || 0, F = window.TrendForecast;
    const by = {}, numRows = (rows || []).filter(r => Number.isFinite(num(r.value_cmp)));
    numRows.forEach(r => { (by[lineKey(r)] = by[lineKey(r)] || []).push(r); });
    const groups = phaseGroups(windowRows(numRows, rg), opts.limits || null);
    return Object.keys(by).sort().map(name => {
      const all = by[name].slice().sort((a, b) => day(a.test_date).localeCompare(day(b.test_date)));
      const last = all[all.length - 1];
      // cùng cơ sở so sánh (quy đổi / thô) với lần đo mới nhất
      const same = all.filter(r => (r.cmp_basis || 'raw') === (last.cmp_basis || 'raw'));
      const inn = windowRows(same, rg);
      const lastIn = inn[inn.length - 1] || null, prev = inn.length > 1 ? inn[inn.length - 2] : null;
      const base = num(last.base_value);
      const out = { line: name, phase: last.phase || '', serial: last.serial_no || '', unit: last.unit || '', n: new Set(inn.map(r => day(r.test_date))).size, nOut: all.length - inn.length,
        first: inn[0] || null, last: lastIn, base: Number.isFinite(base) ? base : null, baseDate: last.base_date ? day(last.base_date) : null, baseKind: last.base_kind || null,
        changeBase: lastIn && Number.isFinite(num(lastIn.change_pct)) ? num(lastIn.change_pct) : null,
        changePrev: lastIn && prev && num(prev.value_cmp) !== 0 ? (num(lastIn.value_cmp) - num(prev.value_cmp)) / Math.abs(num(prev.value_cmp)) * 100 : null,
        fc: null, warn: null, level: 'insufficient', dir: 'insufficient', p: null, ratePerYear: null, reset: null,
        limited: hasRule(last.item, last.param), source: sourceOf(last.item, last.param), baseInfo: null, phaseCmp: null };
      out.reset = inn.find(r => r.baseline_reset && day(r.test_date) === out.baseDate) ? out.baseDate : null;
      out.baseInfo = baseInfo(last, new Set(same.map(r => day(r.test_date))).size, out.reset);
      if (lastIn) {
        const g = groups.filter(x => x.date === day(lastIn.test_date) && x.vals.some(v => v.phase === out.phase && (!x.serial || v.serial === out.serial)));
        if (g.length) out.phaseCmp = Object.assign({}, g[0], { dev: g[0].mean ? (num(lastIn.value_cmp) - g[0].mean) / Math.abs(g[0].mean) * 100 : null });
      }
      if (!F || !lastIn) return out;
      const limits = limitsFor(last.item, last.param, last.base_value, opts.limits || null, last.config);
      out.fc = F.forecast(inn.map(r => ({ date: day(r.test_date), value: num(r.value_cmp) })), years, limits);
      if (!out.fc.ok) return out;
      const mk = out.fc.trend, sen = out.fc.methods.sen || out.fc.methods.ols;
      out.dir = mk.direction; out.p = mk.direction === 'insufficient' ? null : mk.p; out.ratePerYear = sen ? sen.ratePerYear : null;
      out.warn = F.warning(out.fc);
      const w = out.warn;
      if (w && w.status === 'exceeded') out.level = w.limit && w.limit.soft ? 'review' : 'exceeded';
      else if (w && w.status === 'predicted' && years > 0) out.level = 'predicted';
      else if (!limits.length) out.level = 'ref';
      else if (mk.direction === 'increasing' || mk.direction === 'decreasing') out.level = 'trend';
      else out.level = mk.direction === 'insufficient' ? 'insufficient' : 'stable';
      return out;
    });
  }
  /** Mức của cả chuỗi = mức cần chú ý nhất trong các đường */
  const worstLevel = evals => (evals || []).reduce((w, e) => (LEVELS[e.level].rank > LEVELS[w].rank ? e.level : w), 'insufficient');
  const dirText = d => (d === 'increasing' ? 'Tăng' : d === 'decreasing' ? 'Giảm' : d === 'insufficient' ? 'Chưa đủ số liệu' : 'Không rõ xu hướng');

  /** Dòng bảng đánh giá (cho màn hình và .xlsx): mỗi đường của mỗi chuỗi đã chọn, xếp theo mức cần chú ý
   * @param {{ item: string, label: string, series: any }[]} picked @param {Record<string, any[]>} evalsByKey */
  function table(picked, evalsByKey) {
    const out = [];
    (picked || []).forEach(p => (evalsByKey[p.series.key] || []).forEach(e => out.push({ item: p.item, itemLabel: p.label, key: p.series.key, series: p.series.label, unit: p.series.unit, e })));
    return out.sort((a, b) => LEVELS[b.e.level].rank - LEVELS[a.e.level].rank || a.itemLabel.localeCompare(b.itemLabel) || a.series.localeCompare(b.series) || a.e.line.localeCompare(b.e.line));
  }

  // Mã hạng mục (measurements.item) → mục trong cycleMatrix của loại thiết bị (EquipmentTypes) để lấy chu kỳ định kỳ
  const ITEM_SEC = {
    MC_IR: 'ir', MC_COIL: 'coil', MC_MOTOR: 'motor', MC_RC: 'timing', MC_T: 'timing', MC_SYNC: 'timing', MC_AUX: 'aux', MC_SF6: 'sf6', MC_CAP: 'cap', MC_HYD: 'hyd', MC_HV: 'hv',
    TI_IR: 'ir', TI_TGD: 'tgd', TI_EXC: 'ex', TI_RATIO: 'ratio', TI_DCR: 'dcr', TI_HV: 'hv', TI_POL: 'pol',
    TU_IR: 'ir', TU_DCR: 'dcr', TU_RATIO: 'ratio', TU_TGD: 'tgd', TU_POL: 'pol',
    KH_IR: 'ir', KH_WTGD: 'wtgd', KH_DCR: 'dcr', KH_IMP: 'imp', KH_CORE: 'core', KH_MOIST: 'moisture', KH_BUSHING: 'bushing',
    KH_BCT_IR: 'bct', KH_BCT_RATIO: 'bct', KH_BCT_DCR: 'bct',
    DCL_OP: 'op', DCL_TIME: 'op', DCL_IR: 'ir', DCL_RC: 'rc', DCL_MOTOR: 'motor', DCL_HV: 'hv', DCL_AUX: 'aux',
    CSV_VISUAL: 'visual', CSV_TEMP: 'visual', CSV_IR: 'ir', CSV_LEAK: 'leak', CSV_REF: 'ref', CSV_CNT: 'counter', CSV_LOSS: 'loss',
    KK_IR: 'ir', KK_DCR: 'dcr', KK_IMP: 'imp',
  };
  const CYCLE_YEARS = { P1: 1, P3: 3, P6: 6 };
  const DEFAULT_FC_YEARS = 3;
  /** Số năm dự báo theo chu kỳ thí nghiệm định kỳ ngắn nhất của hạng mục (QĐ 1901; ma trận chu kỳ trong gói loại thiết bị).
   *  MBA (Điều 9 Bảng 1: định kỳ 1 năm / 3 năm theo hạng mục) và hạng mục không có chu kỳ định kỳ → 3 năm.
   *  `matrixOf(typeCode)` trả cycleMatrix; không truyền → đọc window.EquipmentTypes nếu có. */
  function cycleYears(item, matrixOf) {
    const m = /^([A-Z]+)_/.exec(item || '');
    const type = m && ITEM_SEC[item] ? m[1] : 'MBA';
    if (type === 'MBA') return { years: DEFAULT_FC_YEARS, type, cycle: null, src: 'MBA: định kỳ 3 năm (Điều 9 Bảng 1)' };
    const get = matrixOf || (code => { const T = window.EquipmentTypes; try { return T && T.has(code) ? T.get(code).cycleMatrix : null; } catch (e) { return null; } });
    const cyc = ((get(type) || {})[ITEM_SEC[item]] || []).filter(c => CYCLE_YEARS[c]).sort((a, b) => CYCLE_YEARS[a] - CYCLE_YEARS[b])[0];
    if (!cyc) return { years: DEFAULT_FC_YEARS, type, cycle: null, src: 'Không thí nghiệm định kỳ — mặc định 3 năm' };
    return { years: CYCLE_YEARS[cyc], type, cycle: cyc, src: `Chu kỳ định kỳ ${CYCLE_YEARS[cyc]} năm` };
  }

  window.TrendEval = { ITEM_LABELS, ITEM_SEC, cycleYears, PARAM_LABELS, LEVELS, ATTN_RANK, RULES, PHASE_RULES, limitsFor, hasRule, sourceOf, phaseGroups, baseInfo, cfgOf, itemLabel, paramLabel, seriesKey, lineKey, seriesLabel, catalog, range, inRange, windowRows, evaluate, worstLevel, dirText, table };
})();
