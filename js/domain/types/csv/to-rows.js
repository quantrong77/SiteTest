// Chống sét van (CSV): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng.
// Bộ 3 pha: mỗi pha một thiết bị khi có số chế tạo riêng (meta.serialB/C); không có thì gắn vào số chế tạo chung (pha A).
// Mã hạng mục CSV_VISUAL, CSV_TEMP, CSV_IR, CSV_LEAK, CSV_REF, CSV_CNT, CSV_LOSS; config: phần tử "E1".."E4", "ALL", "BASE".
// Hàm thuần: không gọi Supabase (việc ghi do js/data/db.js làm).
(function () {
  'use strict';
  const { RANK, toNum, ok, str, findGrid, kindOf, isoDate } = Common;

  function fieldRows(state, res, schema, opts = {}) {
    state = Report.performed(state, schema, {});
    const v = state.v;
    const PH = schema.phases;
    const statusOf = {};
    res.findings.forEach(f => (f.keys || []).forEach(k => {
      if (!statusOf[k] || RANK[f.status] > RANK[statusOf[k]]) statusOf[k] = f.status;
    }));
    const own = ph => str(v[ph === 'A' ? 'meta.serial' : `meta.serial${ph}`]);
    if (!own('A')) throw new Error('Chưa nhập số chế tạo chống sét van (thông tin chung)');
    const refs = new Map(), rows = [];
    const rated = { voltage_kv: str(v['meta.voltage']), uc_kv: str(v['meta.uc']), discharge_ka: str(v['meta.idn']), elements: schema.elems, counter: str(v['meta.counter']) };
    const split = ['B', 'C'].some(ph => own(ph) && own(ph) !== own('A'));
    const refOf = ph => {
      const s = (ph && own(ph)) || own('A');
      const k = `CSV|${s}`;
      if (!refs.has(k)) {
        refs.set(k, { key: k, class_code: 'CSV', serial_no: s, phase: s === own('A') ? (split ? 'A' : '') : ph,
          name: str(v['meta.site']) || undefined, manufacturer: str(v['meta.manuf']) || undefined, model: str(v['meta.type']) || undefined,
          year_made: toNum(v['meta.year']) || undefined, rated });
      }
      return k;
    };
    const mainRef = refOf('A');
    const put = (eq, item, param, o) => {
      const value = toNum(o.value);
      const text = str(o.value);
      if (!text) return;
      const isNum = ok(value) && !/[/:]/.test(text);
      rows.push({
        eq, item, param, config: o.config || '', phase: String(o.phase || '').toUpperCase(), tap: '',
        value: isNum ? value : null, value_text: isNum ? null : text, unit: o.unit || null,
        temp_c: ok(o.temp) ? o.temp : null, value_norm: null, norm_temp_c: null,
        status: (o.key && statusOf[o.key]) || null, note: o.note || null,
      });
      if (opts.withKey && o.key) rows[rows.length - 1].key = o.key;
    };

    put(mainRef, 'VISUAL', 'RESULT', { value: v['visual.text'] });
    put(mainRef, 'VISUAL', 'EVAL', { value: v['visual.eval'], key: 'visual.eval' });
    PH.forEach(ph => put(refOf(ph), 'CSV_TEMP', 'T', { phase: ph, value: v[`csv.therm.t.${ph}`], unit: '°C', key: `csv.therm.t.${ph}` }));

    const tIR = toNum(v['ir.t']);
    findGrid(schema, 'csv.ir').rows.forEach(r => PH.forEach(ph => {
      const k = `csv.ir.${r.k}.${ph}`;
      const config = r.base ? 'BASE' : r.k === 'all' ? 'ALL' : `E${r.e}`;
      put(refOf(ph), 'CSV_IR', 'R', { config, phase: ph, value: v[k], unit: 'MΩ', temp: tIR, key: k, note: str(v[`csv.ir.${r.k}.u`]) || r.u });
    }));
    const LEAK = { it: ['I_TOTAL', 'mA'], im: ['I_METER', 'mA'], i0: ['I_TOTAL_INIT', 'mA'], ir: ['I_RES', 'µA'], ir0: ['I_RES_INIT', 'µA'], i3: ['I_H3', 'µA'] };
    const leakNote = [str(v['leak.u']) ? `${str(v['leak.u'])} kV` : '', str(v['leak.online'])].filter(Boolean).join('; ') || null;
    findGrid(schema, 'csv.leak').rows.forEach(r => PH.forEach(ph => {
      const k = `csv.leak.${r.k}.${ph}`;
      put(refOf(ph), 'CSV_LEAK', LEAK[r.k][0], { phase: ph, value: v[k], unit: LEAK[r.k][1], key: k, note: leakNote });
    }));
    const REFP = { iref: ['IREF', 'mA'], uref: ['UREF', 'kV'] };
    findGrid(schema, 'csv.ref').rows.forEach(r => PH.forEach(ph => {
      const k = `csv.ref.${r.k}.${ph}`;
      put(refOf(ph), 'CSV_REF', REFP[r.k][0], { phase: ph, value: v[k], unit: REFP[r.k][1], key: k, note: str(v['ref.kind']) || null });
    }));
    PH.forEach(ph => {
      put(refOf(ph), 'CSV_CNT', 'BEFORE', { phase: ph, value: v[`csv.cnt.before.${ph}`] });
      put(refOf(ph), 'CSV_CNT', 'AFTER', { phase: ph, value: v[`csv.cnt.after.${ph}`] });
      put(refOf(ph), 'CSV_CNT', 'EVAL', { config: 'COUNTER', phase: ph, value: v[`csv.cntok.cnt.${ph}`], key: `csv.cntok.cnt.${ph}` });
      put(refOf(ph), 'CSV_CNT', 'EVAL', { config: 'METER', phase: ph, value: v[`csv.cntok.meter.${ph}`], key: `csv.cntok.meter.${ph}` });
    });
    const LOSS = { i: ['I', 'µA'], p: ['P', 'mW'], c: ['C', 'pF'], u: ['U', 'kV'] };
    findGrid(schema, 'csv.loss').rows.forEach(r => Object.keys(LOSS).forEach(c => {
      const k = `csv.loss.${r.k}.${c}`;
      put(refOf(r.ph), 'CSV_LOSS', LOSS[c][0], { config: `E${r.e}`, phase: r.ph, value: v[k], unit: LOSS[c][1], key: k, note: str(v[`csv.loss.${r.k}.mode`]) || null });
    }));

    const amb = toNum(v['meta.ambT']);
    const session = {
      kind: kindOf(v['meta.reason']), test_date: isoDate(v['meta.date']), report_no: (state.imported && state.imported.reportNo) || null, reason: str(v['meta.reason']) || null,
      ambient_temp_c: ok(amb) ? amb : null, humidity_pct: ok(toNum(v['meta.hum'])) ? toNum(v['meta.hum']) : null,
      source: state.imported ? 'manual' : 'field_app', ...(state.imported ? { source_file: state.imported.file || null } : {}), template_code: 'CSV',
      conclusion: str(v['meta.conclusion']) || CsvEvaluate.autoConclusion(res, schema, state) || null, remark: str(v['meta.remark']) || null,
      summary: Object.fromEntries(Object.entries(res.sec).map(([k, s]) => [k, { status: s.status, text: s.text, counts: s.counts }])),
    };
    const findings = res.findings.map(f => ({
      section: f.sec, item: f.item, location: f.loc || null, measured: f.meas || null, converted: f.conv || null, reference: f.ref || null,
      deviation: f.dev || null, limit_text: f.limit || null, status: f.status, basis: f.basis || null, note: f.note || null,
    }));
    return { mainRef, refs: [...refs.values()], rows, session, findings };
  }

  window.CsvRows = { fieldRows };
})();
