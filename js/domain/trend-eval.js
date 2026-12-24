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
  const seriesKey = r => [r.item, r.param, r.config, r.tap].map(x => (x === null || x === undefined ? '' : x)).join('|');
  const lineKey = r => `${r.serial_no || ''}${r.phase ? ' · pha ' + r.phase : ''}`;
  /** Nhãn chuỗi: "R60″ · HV-LV+E · nấc 9a" */
  const seriesLabel = r => [paramLabel(r.param), r.config || '', r.tap ? 'nấc ' + r.tap : ''].filter(Boolean).join(' · ');

  /** Hạng mục → chuỗi có số liệu (chỉ dòng có value_cmp), mỗi chuỗi: số lần đo khác ngày, đơn vị, khoảng ngày.
   * Hạng mục xếp theo số lần đo nhiều nhất; chuỗi theo nhãn (nấc theo số).
   * @param {any[]} rows dòng v_trend_delta @returns {{ item: string, label: string, n: number, series: { key: string, label: string, param: string, config: string, tap: string, unit: string, n: number, lines: number, from: string, to: string, limited: boolean }[] }[]} */
  function catalog(rows) {
    const items = {};
    (rows || []).forEach(r => {
      if (!Number.isFinite(num(r.value_cmp))) return;
      const it = items[r.item] = items[r.item] || { item: r.item, label: itemLabel(r.item), series: {}, dates: new Set() };
      const k = seriesKey(r);
      const s = it.series[k] = it.series[k] || { key: k, label: seriesLabel(r), param: r.param || '', config: r.config || '', tap: r.tap || '', unit: r.unit || '', dates: new Set(), lines: new Set(), from: day(r.test_date), to: day(r.test_date) };
      s.dates.add(day(r.test_date)); s.lines.add(lineKey(r)); it.dates.add(day(r.test_date));
      if (day(r.test_date) < s.from) s.from = day(r.test_date);
      if (day(r.test_date) > s.to) s.to = day(r.test_date);
    });
    const tapNum = t => { const m = /^(\d+)([a-z]?)$/i.exec(String(t || '')); return m ? Number(m[1]) * 10 + (m[2] ? m[2].toLowerCase().charCodeAt(0) - 96 : 0) : NaN; };
    return Object.values(items).map(it => ({
      item: it.item, label: it.label, n: it.dates.size,
      series: Object.values(it.series).map(s => ({ key: s.key, label: s.label, param: s.param, config: s.config, tap: s.tap, unit: s.unit, n: s.dates.size, lines: s.lines.size, from: s.from, to: s.to,
        limited: !!(window.TrendForecast && TrendForecast.LIMIT_RULES[`${it.item}:${s.param}`]) }))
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
  const LEVELS = {
    exceeded: { rank: 4, text: 'Đã vượt ngưỡng', tone: 'fail' },
    predicted: { rank: 3, text: 'Dự báo chạm ngưỡng', tone: 'warn' },
    trend: { rank: 2, text: 'Có xu hướng', tone: 'info' },
    stable: { rank: 1, text: 'Ổn định', tone: 'pass' },
    insufficient: { rank: 0, text: 'Chưa đủ số liệu', tone: 'missing' },
  };

  /** Đánh giá các đường (máy · pha) của một chuỗi trong khung thời gian.
   * @param {any[]} rows dòng v_trend_delta của chuỗi (một seriesKey) @param {{ range?: any, fcYears?: number, limits?: any }} opts
   *   fcYears: 0 = tắt dự báo (vẫn kiểm định xu hướng, vẫn báo đã vượt ngưỡng); limits: Criteria.limits()
   * @returns {any[]} mỗi đường: { line, phase, serial, unit, n, nOut, first, last, base, baseDate, baseKind, changeBase, changePrev, fc, warn, level, dir, p, ratePerYear } */
  function evaluate(rows, opts = {}) {
    const rg = opts.range || null, years = Number(opts.fcYears) || 0, F = window.TrendForecast;
    const by = {};
    (rows || []).filter(r => Number.isFinite(num(r.value_cmp))).forEach(r => { (by[lineKey(r)] = by[lineKey(r)] || []).push(r); });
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
        fc: null, warn: null, level: 'insufficient', dir: 'insufficient', p: null, ratePerYear: null, reset: null };
      if (!F || !lastIn) return out;
      const limits = F.limitsFor(last.item, last.param, last.base_value, opts.limits || null, last.config);
      out.fc = F.forecast(inn.map(r => ({ date: day(r.test_date), value: num(r.value_cmp) })), years, limits);
      out.reset = inn.find(r => r.baseline_reset && day(r.test_date) === out.baseDate) ? out.baseDate : null;
      if (!out.fc.ok) return out;
      const mk = out.fc.trend, sen = out.fc.methods.sen || out.fc.methods.ols;
      out.dir = mk.direction; out.p = mk.direction === 'insufficient' ? null : mk.p; out.ratePerYear = sen ? sen.ratePerYear : null;
      out.warn = F.warning(out.fc);
      out.level = out.warn && out.warn.status === 'exceeded' ? 'exceeded'
        : out.warn && out.warn.status === 'predicted' && years > 0 ? 'predicted'
          : mk.direction === 'increasing' || mk.direction === 'decreasing' ? 'trend'
            : mk.direction === 'insufficient' ? 'insufficient' : 'stable';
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

  window.TrendEval = { ITEM_LABELS, PARAM_LABELS, LEVELS, itemLabel, paramLabel, seriesKey, lineKey, seriesLabel, catalog, range, inRange, windowRows, evaluate, worstLevel, dirText, table };
})();
