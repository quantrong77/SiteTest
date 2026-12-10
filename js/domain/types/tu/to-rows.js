// Biến điện áp kiểu tụ (TU): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng.
// Mỗi pha là một thiết bị (equipment, class_code TU, số chế tạo riêng); lần thí nghiệm gắn với máy pha A.
// Hàm thuần: không gọi Supabase (việc ghi do js/data/db.js làm).
(function () {
  'use strict';
  const { RANK, toNum, ok, str, findGrid, kindOf, isoDate } = Common;

  function fieldRows(state, res, schema, opts = {}) {
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg;
    const PH = schema.phases || TuSchema.phasesOf(cfg);
    const statusOf = {};
    res.findings.forEach(f => (f.keys || []).forEach(k => {
      if (!statusOf[k] || RANK[f.status] > RANK[statusOf[k]]) statusOf[k] = f.status;
    }));
    const serialOf = ph => str(v[ph === 'A' ? 'meta.serial' : `meta.serial${ph}`]);
    if (!serialOf('A')) throw new Error('Chưa nhập số chế tạo pha A (thông tin chung)');
    const refs = new Map(), rows = [];
    const rated = {
      voltage: str(v['meta.voltage']), ratio: str(v['meta.ratio']), accuracy_class: str(v['meta.class']), burden_va: str(v['meta.burden']),
      capacitance_pf: str(v['meta.cap']), windings: schema.windings, dielectric: str(cfg.diel) || 'N.1', variant: cfg.variant || 'cvt',
    };
    const refOf = ph => {
      const s = serialOf(ph) || serialOf('A');
      const k = `TU|${s}`;
      if (!refs.has(k)) {
        refs.set(k, { key: k, class_code: 'TU', serial_no: s, phase: s === serialOf('A') && ph !== 'A' ? 'A' : ph,
          name: str(v['meta.site']) || undefined, manufacturer: str(v['meta.manuf']) || undefined, model: str(v['meta.type']) || undefined,
          year_made: toNum(v['meta.year']) || undefined, rated });
      }
      return k;
    };
    const mainRef = refOf('A');
    const put = (eq, item, param, o) => {
      const value = toNum(o.value);
      const text = str(o.value);
      if (!text && !ok(o.norm)) return;
      rows.push({
        eq, item, param, config: o.config || '', phase: String(o.phase || '').toUpperCase(), tap: str(o.tap).toUpperCase(),
        value: ok(value) ? value : null, value_text: ok(value) ? null : text || null, unit: o.unit || null,
        temp_c: ok(o.temp) ? o.temp : null, value_norm: ok(o.norm) ? o.norm : null, norm_temp_c: ok(o.norm) ? o.normT ?? null : null,
        status: (o.key && statusOf[o.key]) || null, note: o.note || null,
      });
      if (opts.withKey && o.key) rows[rows.length - 1].key = o.key;
    };
    const val = k => str(v[k]) || str(res.calc[k]);

    put(mainRef, 'VISUAL', 'RESULT', { value: v['visual.text'] });
    put(mainRef, 'VISUAL', 'EVAL', { value: v['visual.eval'], key: 'visual.eval' });
    put(mainRef, 'TU_POL', 'RESULT', { value: v['pol.text'] });
    put(mainRef, 'TU_POL', 'EVAL', { value: v['pol.eval'], key: 'pol.eval' });

    // Cách điện: sơ cấp (P-S+E) và thứ cấp i (Wi-S+E)
    const tIR = toNum(v['ir.t']);
    findGrid(schema, 'tu.ir').rows.forEach(r => PH.forEach(ph => {
      const k = `tu.ir.${r.k}.${ph}`;
      put(refOf(ph), 'TU_IR', 'R', { config: r.primary ? 'P-S+E' : `W${r.k.slice(1)}-S+E`, phase: ph, value: v[k], unit: 'MΩ', temp: tIR, key: k });
    }));
    // R một chiều cuộn thứ cấp (mΩ; TU cảm ứng: Ω, thêm cuộn sơ cấp config "P"), quy về 75 °C để so xu hướng
    const tD = toNum(v['dcr.t']), uD = schema.dcrUnit || 'mΩ';
    findGrid(schema, 'tu.dcr').rows.forEach(r => PH.forEach(ph => {
      const k = `tu.dcr.${r.k}.${ph}`, m = toNum(v[k]);
      put(refOf(ph), 'TU_DCR', 'R', { note: r.primary ? (r.defLabel ?? r.label).replace(/^Sơ cấp:\s*/, '') : TuSchema.termOf(cfg, r.w), config: r.primary ? 'P' : `W${r.w}`, phase: ph, value: v[k], unit: uD, temp: tD,
        norm: ok(m) && ok(tD) ? QD.convDCR(m, tD, 75) : NaN, normT: 75, key: k });
    }));
    // Tỷ số và sai số theo cuộn
    for (let w = 1; w <= schema.windings; w++) PH.forEach(ph => {
      const k = `tu.ratio.${ph}.w${w}`;
      if (!val(k)) return;   // ô trống: tỷ số tính từ bảng đo ở điện áp thấp (calc)
      put(refOf(ph), 'TU_RATIO', 'RATIO', { config: `W${w}`, phase: ph, value: val(k), key: k, note: str(res.calc[`tu.rated.w${w}.kn`]) ? `Kđm ${res.calc[`tu.rated.w${w}.kn`]}` : null });
      put(refOf(ph), 'TU_RATIO', 'ERR', { config: `W${w}`, phase: ph, value: val(`${k}e`), unit: '%', key: k });
    });
    // tgδ và điện dung: sơ đồ 1 (cả TU) config "TU"; sơ đồ 2 config "C1" / "C2" / "CT"; sơ đồ 3, 4 "C11" / "C12" / "C13" / "C2" / "CT"
    // (ghi chú: sơ đồ đo; tên tầng trên máy kèm sau)
    // TU cảm ứng: thử cách điện vòng dây bằng điện áp cảm ứng
    put(mainRef, 'TU_IND', 'RESULT', { value: [str(v['ind.u']) && `${str(v['ind.u'])} V`, str(v['ind.f']) && `${str(v['ind.f'])} Hz`, str(v['ind.time']) && `${str(v['ind.time'])} s`, str(v['ind.i']) && `${str(v['ind.i'])} A`, str(v['ind.text'])].filter(Boolean).join('; ') });
    put(mainRef, 'TU_IND', 'EVAL', { value: v['ind.eval'], key: 'ind.eval' });
    const tT = toNum(v['tgd.t']);
    const g = schema.variant === 'ind' ? null : findGrid(schema, `tgd.s${schema.diagram}`);
    if (g) g.rows.forEach(r => {
      const base = `${g.id}.${r.k}`;
      const config = r.cap ? r.cap.toUpperCase() : 'TU';
      const diag = [str(v[`${base}.d`]) || g.cols.find(c => c.k === 'd').placeholder, str(v[`${base}.o`])].filter(Boolean).join(' · ');
      put(refOf(r.ph), 'TU_TGD', 'TGD', { config, note: diag, phase: r.ph, value: v[`${base}.tgd`], unit: '%', temp: tT, key: `${base}.tgd` });
      put(refOf(r.ph), 'TU_TGD', 'C', { config, note: diag, phase: r.ph, value: v[`${base}.c`], unit: 'pF', temp: tT, key: `${base}.c` });
      put(refOf(r.ph), 'TU_TGD', 'CN', { config, phase: r.ph, value: v[`${base}.cn`], unit: 'pF' });
    });

    const amb = toNum(v['meta.ambT']);
    const session = {
      kind: kindOf(v['meta.reason']), test_date: isoDate(v['meta.date']), report_no: (state.imported && state.imported.reportNo) || null, reason: str(v['meta.reason']) || null,
      ambient_temp_c: ok(amb) ? amb : null, humidity_pct: ok(toNum(v['meta.hum'])) ? toNum(v['meta.hum']) : null,
      source: state.imported ? 'manual' : 'field_app', ...(state.imported ? { source_file: state.imported.file || null } : {}), template_code: 'TU',
      conclusion: str(v['meta.conclusion']) || TuEvaluate.autoConclusion(res, schema, state) || null, remark: str(v['meta.remark']) || null,
      summary: Object.fromEntries(Object.entries(res.sec).map(([k, s]) => [k, { status: s.status, text: s.text, counts: s.counts }])),
    };
    const findings = res.findings.map(f => ({
      section: f.sec, item: f.item, location: f.loc || null, measured: f.meas || null, converted: f.conv || null, reference: f.ref || null,
      deviation: f.dev || null, limit_text: f.limit || null, status: f.status, basis: f.basis || null, note: f.note || null,
    }));
    return { mainRef, refs: [...refs.values()], rows, session, findings };
  }

  window.TuRows = { fieldRows };
})();
