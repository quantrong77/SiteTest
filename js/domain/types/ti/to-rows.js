// Biến dòng điện (TI): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng.
// Mỗi pha A, B, C là một thiết bị (equipment, class_code TI, số chế tạo riêng); lần thí nghiệm gắn với máy pha A.
// Hàm thuần: không gọi Supabase (việc ghi do js/data/db.js làm).
(function () {
  'use strict';
  const { RANK, toNum, ok, str, findGrid, kindOf, isoDate } = Common;
  const PH = ['A', 'B', 'C'];

  function fieldRows(state, res, schema, opts = {}) {
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg;
    const statusOf = {};
    res.findings.forEach(f => (f.keys || []).forEach(k => {
      if (!statusOf[k] || RANK[f.status] > RANK[statusOf[k]]) statusOf[k] = f.status;
    }));
    const serialOf = ph => str(v[ph === 'A' ? 'meta.serial' : `meta.serial${ph}`]);
    if (!serialOf('A')) throw new Error('Chưa nhập số chế tạo pha A (thông tin chung)');
    const refs = new Map(), rows = [];
    const rated = {
      voltage: str(v['meta.voltage']), current_a: str(v['meta.current']), ratio: str(v['meta.ratio']), accuracy_class: str(v['meta.class']),
      burden_va: str(v['meta.burden']), cores: schema.cores, variant: cfg.variant || 'oil110',
    };
    const refOf = ph => {
      const s = serialOf(ph) || serialOf('A');
      const k = `TI|${s}`;
      if (!refs.has(k)) {
        refs.set(k, { key: k, class_code: 'TI', serial_no: s, phase: s === serialOf('A') && ph !== 'A' ? 'A' : ph,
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
    put(mainRef, 'TI_POL', 'RESULT', { value: v['pol.text'] });
    put(mainRef, 'TI_POL', 'EVAL', { value: v['pol.eval'], key: 'pol.eval' });

    // Cách điện: sơ cấp (P-S+E) và thứ cấp i (Wi-…)
    const tIR = toNum(v['ir.t']);
    findGrid(schema, 'ti.ir').rows.forEach(r => PH.forEach(ph => {
      const k = `ti.ir.${r.k}.${ph}`;
      put(refOf(ph), 'TI_IR', 'R', { config: r.primary ? 'P-S+E' : `W${r.k.slice(1)}-S+E`, phase: ph, value: v[k], unit: 'MΩ', temp: tIR, key: k });
    }));
    // tgδ, điện dung theo sơ đồ đo (GST / UST)
    const tT = toNum(v['tgd.t']);
    ['tgd.s1', 'tgd.s2'].forEach(gid => {
      const g = findGrid(schema, gid);
      g.rows.forEach(r => {
        const diag = str(v[`${gid}.${r.k}.d`]) || g.cols.find(c => c.k === 'd').placeholder;
        put(refOf(r.k), 'TI_TGD', 'TGD', { config: diag, phase: r.k, value: v[`${gid}.${r.k}.tgd`], unit: '%', temp: tT, key: `${gid}.${r.k}.tgd` });
        put(refOf(r.k), 'TI_TGD', 'C', { config: diag, phase: r.k, value: v[`${gid}.${r.k}.c`], unit: 'pF', temp: tT, key: `${gid}.${r.k}.c` });
        put(refOf(r.k), 'TI_TGD', 'U', { config: diag, phase: r.k, value: v[`${gid}.${r.k}.u`], unit: 'kV' });
      });
    });
    // Từ hóa: U1..U4 / I1..I4 theo cuộn
    PH.forEach(ph => {
      const g = findGrid(schema, `ti.ex.${ph}`);
      g.rows.forEach(r => g.cols.forEach(c => {
        const k = `${g.id}.${r.k}.${c.k}`;
        const isU = r.k.endsWith('u');
        put(refOf(ph), 'TI_EXC', (isU ? 'U' : 'I') + c.k.slice(1), { config: (r.defLabel ?? r.label).split(':')[0], phase: ph, value: v[k], unit: isU ? 'V' : 'mA', key: k });
      }));
    });
    // Tỷ số và sai số; R một chiều quy về 75 °C
    const term = r => `${r.w}S1-${r.w}S${r.s}`;
    findGrid(schema, 'ti.ratio').rows.forEach(r => PH.forEach(ph => {
      const k = `ti.ratio.${r.k}.${ph}`;
      if (!str(v[k])) return;
      put(refOf(ph), 'TI_RATIO', 'RATIO', { config: term(r), phase: ph, value: v[k], key: k, note: str(v[`ti.ratio.${r.k}.n`]) || null });
      put(refOf(ph), 'TI_RATIO', 'ERR', { config: term(r), phase: ph, value: val(`${k}e`), unit: '%', key: k });
    }));
    const tD = toNum(v['dcr.t']);
    findGrid(schema, 'ti.dcr').rows.forEach(r => PH.forEach(ph => {
      const k = `ti.dcr.${r.k}.${ph}`, m = toNum(v[k]);
      put(refOf(ph), 'TI_DCR', 'R', { config: term(r), phase: ph, value: v[k], unit: 'Ω', temp: tD, norm: ok(m) && ok(tD) ? QD.convDCR(m, tD, 75) : NaN, normT: 75, key: k });
    }));
    // Thử điện áp AC cuộn thứ cấp
    PH.forEach(ph => {
      put(refOf(ph), 'TI_HV', 'U', { phase: ph, value: v[`hv.meas.${ph}.u`], unit: 'kV', key: `hv.meas.${ph}.u` });
      put(refOf(ph), 'TI_HV', 'T', { phase: ph, value: v[`hv.meas.${ph}.t`], unit: 's' });
      put(refOf(ph), 'TI_HV', 'RESULT', { phase: ph, value: v[`hv.meas.${ph}.res`], key: `hv.meas.${ph}.res` });
    });

    const amb = toNum(v['meta.ambT']);
    const session = {
      kind: kindOf(v['meta.reason']), test_date: isoDate(v['meta.date']), report_no: (state.imported && state.imported.reportNo) || null, reason: str(v['meta.reason']) || null,
      ambient_temp_c: ok(amb) ? amb : null, humidity_pct: ok(toNum(v['meta.hum'])) ? toNum(v['meta.hum']) : null,
      source: state.imported ? 'manual' : 'field_app', ...(state.imported ? { source_file: state.imported.file || null } : {}), template_code: 'TI',
      conclusion: str(v['meta.conclusion']) || TiEvaluate.autoConclusion(res, schema, state) || null, remark: str(v['meta.remark']) || null,
      summary: Object.fromEntries(Object.entries(res.sec).map(([k, s]) => [k, { status: s.status, text: s.text, counts: s.counts }])),
    };
    const findings = res.findings.map(f => ({
      section: f.sec, item: f.item, location: f.loc || null, measured: f.meas || null, converted: f.conv || null, reference: f.ref || null,
      deviation: f.dev || null, limit_text: f.limit || null, status: f.status, basis: f.basis || null, note: f.note || null,
    }));
    return { mainRef, refs: [...refs.values()], rows, session, findings };
  }

  window.TiRows = { fieldRows };
})();
