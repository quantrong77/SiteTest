// Kháng điện dầu (KH): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng.
// Một BBTN một máy (equipment class_code KH): 3 pha chung — máy 3 pha; 3 pha rời — máy 1 pha của tổ (phase = pha của máy).
// Số liệu máy khác trong tổ nhập để so sánh (R một chiều, trở kháng) không lưu vào máy này. Hàm thuần: không gọi Supabase.
(function () {
  'use strict';
  const { RANK, toNum, ok, str, findGrid, kindOf, isoDate } = Common;

  function fieldRows(state, res, schema, opts = {}) {
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg;
    const unit = schema.unit || '';
    const statusOf = {};
    res.findings.forEach(f => (f.keys || []).forEach(k => {
      if (!statusOf[k] || RANK[f.status] > RANK[statusOf[k]]) statusOf[k] = f.status;
    }));
    const serial = str(v['meta.serial']);
    if (!serial) throw new Error('Chưa nhập số chế tạo (thông tin chung)');
    const rated = {
      power_mvar: str(v['meta.power']), voltage: str(v['meta.voltage']), current_a: str(v['meta.current']), vector: str(v['meta.vector']),
      impedance_ohm: str(v['meta.imp']), construction: unit ? 'BANK_1P' : 'THREE_PHASE', bct_cores: schema.cores, core_ground: !!schema.coreGround,
    };
    const key = `KH|${serial}`;
    const refs = [{ key, class_code: 'KH', serial_no: serial, phase: unit || '', name: str(v['meta.site']) || undefined, manufacturer: str(v['meta.manuf']) || undefined,
      model: str(v['meta.type']) || undefined, year_made: toNum(v['meta.year']) || undefined, rated }];
    const rows = [];
    const put = (item, param, o) => {
      const value = toNum(o.value);
      const text = str(o.value);
      if (!text && !ok(o.norm)) return;
      rows.push({
        eq: key, item, param, config: o.config || '', phase: String(o.phase || '').toUpperCase(), tap: str(o.tap).toUpperCase(),
        value: ok(value) ? value : null, value_text: ok(value) ? null : text || null, unit: o.unit || null,
        temp_c: ok(o.temp) ? o.temp : null, value_norm: ok(o.norm) ? o.norm : null, norm_temp_c: ok(o.norm) ? o.normT ?? null : null,
        status: (o.key && statusOf[o.key]) || null, note: o.note || null,
      });
      if (opts.withKey && o.key) rows[rows.length - 1].key = o.key;
    };
    const val = k => str(v[k]) || str(res.calc[k]);

    put('VISUAL', 'RESULT', { value: v['visual.text'] });
    put('VISUAL', 'EVAL', { value: v['visual.eval'], key: 'visual.eval' });

    // Cách điện cuộn dây (cấu hình "W-E": các cuộn – vỏ); R60 quy về 20 °C để so xu hướng
    const tIR = toNum(v['ir.t']);
    ['r15', 'r60', 'r600'].forEach(c => {
      const k = `kh.ir.w.${c}`, m = toNum(v[k]);
      put('KH_IR', c.toUpperCase(), { config: 'W-E', value: v[k], unit: 'MΩ', temp: tIR, norm: ok(m) && ok(tIR) ? QD.convIR(m, tIR, 20).val : NaN, normT: 20, key: k });
    });
    put('KH_IR', 'KHT', { config: 'W-E', value: val('kh.ir.w.kht'), key: 'kh.ir.w.kht' });
    put('KH_IR', 'PI', { config: 'W-E', value: val('kh.ir.w.pi'), key: 'kh.ir.w.pi' });
    const coreG = findGrid(schema, 'kh.core');
    if (coreG) coreG.rows.forEach(r => put('KH_CORE', 'R60', { config: r.k.toUpperCase(), value: v[`kh.core.${r.k}.r60`], unit: 'MΩ', temp: tIR, key: `kh.core.${r.k}.r60` }));

    // Sứ: theo cột (pha của máy, N)
    const tB = toNum(v['b.t']);
    (schema.cols || KhSchema.colsOf(cfg)).forEach(c => {
      const note = str(v[`kh.b.serial.${c}`]) || null;
      put('KH_BUSHING', 'TGD1', { config: 'C1', phase: c, value: v[`kh.b.tgd1.${c}`], unit: '%', temp: tB, norm: toNum(res.calc[`kh.b20.tgd1.${c}`]), normT: 20, note, key: `kh.b.tgd1.${c}` });
      put('KH_BUSHING', 'C1', { config: 'C1', phase: c, value: v[`kh.b.c1.${c}`], unit: 'pF', temp: tB, note, key: `kh.b.c1.${c}` });
      put('KH_BUSHING', 'TGD2', { config: 'C2', phase: c, value: v[`kh.b.tgd2.${c}`], unit: '%', temp: tB, norm: toNum(res.calc[`kh.b20.tgd2.${c}`]), normT: 20, note, key: `kh.b.tgd2.${c}` });
      put('KH_BUSHING', 'C2', { config: 'C2', phase: c, value: v[`kh.b.c2.${c}`], unit: 'pF', temp: tB, note, key: `kh.b.c2.${c}` });
    });

    // tgδ, điện dung cuộn dây
    const tW = toNum(v['wtgd.t']);
    put('KH_WTGD', 'TGD', { config: 'W-E', value: v['kh.wtgd.w.tgd'], unit: '%', temp: tW, norm: toNum(res.calc['kh.wtgd20.w.tgd']), normT: 20, key: 'kh.wtgd.w.tgd' });
    put('KH_WTGD', 'C', { config: 'W-E', value: v['kh.wtgd.w.c'], unit: 'pF', temp: tW, key: 'kh.wtgd.w.c' });

    // R một chiều (mΩ) quy về 75 °C; trở kháng (Ω). 3 pha rời: chỉ pha của máy
    const own = ph => !unit || ph === unit;
    const tD = toNum(v['dcr.t']), kMat = KhSchema.matK(v['dcr.mat']);
    KhSchema.PH3.filter(own).forEach(ph => {
      const k = `kh.dcr.m.${ph}`, m = toNum(v[k]);
      put('KH_DCR', 'R', { config: `${ph}N`, phase: ph, value: v[k], unit: 'mΩ', temp: tD, norm: ok(m) && ok(tD) ? m * (kMat + 75) / (kMat + tD) : NaN, normT: 75, note: kMat !== 235 ? 'Cuộn nhôm (245)' : null, key: k });
      put('KH_IMP', 'Z', { config: `${ph}N`, phase: ph, value: str(v[`kh.imp.z.${ph}`]) || res.calc[`kh.imp.z.${ph}`], unit: 'Ω', note: str(v[`kh.imp.z.${ph}`]) ? null : (str(v[`kh.imp.l.${ph}`]) ? `từ L = ${v[`kh.imp.l.${ph}`]} H` : null), key: `kh.imp.z.${ph}` });
    });
    put('KH_MOIST', 'PCT', { value: v['moist.val'], unit: '%', note: str(v['moist.method']) || null, key: 'moist.val' });

    // Biến dòng chân sứ: cách điện, tỷ số, R một chiều theo cột và đầu phân dòng
    ['ir', 'ratio', 'dcr'].forEach(kind => {
      const g = findGrid(schema, `bct.${kind}`);
      if (!g) return;
      g.rows.forEach(r => (schema.cols || []).forEach(c => {
        const k = `bct.${kind}.${r.k}.${c}`;
        const tap = r.s ? `S1-S${r.s}` : '';
        if (kind === 'ir') put('KH_BCT_IR', 'R', { config: `W${r.k.slice(1)}`, phase: c, value: v[k], unit: 'MΩ', temp: toNum(v['bct.t_ir']), key: k });
        if (kind === 'ratio') { put('KH_BCT_RATIO', 'RATIO', { config: `W${r.w}`, tap, phase: c, value: v[k], key: k }); put('KH_BCT_RATIO', 'ERR', { config: `W${r.w}`, tap, phase: c, value: val(`${k}e`), unit: '%', key: k }); }
        if (kind === 'dcr') { const m = toNum(v[k]), t = toNum(v['bct.t_dcr']); put('KH_BCT_DCR', 'R', { config: `W${r.w}`, tap, phase: c, value: v[k], unit: 'Ω', temp: t, norm: ok(m) && ok(t) ? QD.convDCR(m, t, 75) : NaN, normT: 75, key: k }); }
      }));
    });

    const amb = toNum(v['meta.ambT']);
    const session = {
      kind: kindOf(v['meta.reason']), test_date: isoDate(v['meta.date']), report_no: (state.imported && state.imported.reportNo) || null, reason: str(v['meta.reason']) || null,
      ambient_temp_c: ok(amb) ? amb : null, humidity_pct: ok(toNum(v['meta.hum'])) ? toNum(v['meta.hum']) : null,
      source: state.imported ? 'manual' : 'field_app', ...(state.imported ? { source_file: state.imported.file || null } : {}), template_code: 'KH',
      conclusion: str(v['meta.conclusion']) || KhEvaluate.autoConclusion(res, schema, state) || null, remark: str(v['meta.remark']) || null,
      summary: Object.fromEntries(Object.entries(res.sec).map(([k, s]) => [k, { status: s.status, text: s.text, counts: s.counts }])),
    };
    const findings = res.findings.map(f => ({
      section: f.sec, item: f.item, location: f.loc || null, measured: f.meas || null, converted: f.conv || null, reference: f.ref || null,
      deviation: f.dev || null, limit_text: f.limit || null, status: f.status, basis: f.basis || null, note: f.note || null,
    }));
    return { mainRef: key, refs, rows, session, findings };
  }

  window.KhRows = { fieldRows };
})();
