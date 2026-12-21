// Dao cách ly (DCL): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng.
// Bộ 3 pha: pha có số chế tạo riêng (meta.serialB/C) là một thiết bị riêng, còn lại gắn vào số chế tạo chung (pha A).
// Mã hạng mục DCL_OP, DCL_TIME, DCL_IR, DCL_RC, DCL_MOTOR, DCL_HV, DCL_AUX; config: "MAIN", "CTRL", "ES1", "ES2", "CLOSE", "OPEN".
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
    if (!own('A')) throw new Error('Chưa nhập số chế tạo dao cách ly (thông tin chung)');
    const refs = new Map(), rows = [];
    const rated = { voltage_kv: str(v['meta.voltage']), current_a: str(v['meta.current']), drives: schema.drives, earthing_switches: schema.es, motor: schema.motor };
    const split = ['B', 'C'].some(ph => own(ph) && own(ph) !== own('A'));
    const refOf = ph => {
      const s = (ph && own(ph)) || own('A');
      const k = `DCL|${s}`;
      if (!refs.has(k)) {
        refs.set(k, { key: k, class_code: 'DCL', serial_no: s, phase: s === own('A') ? (split ? 'A' : '') : ph,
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
    const drivePh = c => (c === 'ABC' ? '' : c);

    put(mainRef, 'VISUAL', 'RESULT', { value: v['visual.text'] });
    put(mainRef, 'VISUAL', 'EVAL', { value: v['visual.eval'], key: 'visual.eval' });
    findGrid(schema, 'dcl.op').rows.forEach(r => PH.forEach(ph => {
      const k = `dcl.op.${r.k}.${ph}`;
      put(refOf(ph), 'DCL_OP', 'EVAL', { config: r.k.toUpperCase(), phase: ph, value: v[k], key: k });
    }));
    findGrid(schema, 'dcl.time').rows.forEach(r => PH.forEach(ph => {
      const k = `dcl.time.${r.k}.${ph}`;
      put(refOf(ph), 'DCL_TIME', 'T', { config: r.k.toUpperCase(), phase: ph, value: v[k], unit: 's', key: k });
    }));
    const tIR = toNum(v['ir.t']);
    findGrid(schema, 'dcl.ir').rows.forEach(r => PH.forEach(ph => {
      const k = `dcl.ir.${r.k}.${ph}`;
      const common = schema.drives === '1' && r.ctrl;
      put(common ? mainRef : refOf(ph), 'DCL_IR', 'R', { config: r.k.toUpperCase(), phase: common ? '' : ph, value: v[k], unit: 'MΩ', temp: tIR, key: k,
        note: str(v[`dcl.ir.${r.k}.u`]) || r.u });
    }));
    findGrid(schema, 'dcl.rc').rows.forEach(r => PH.forEach(ph => {
      const k = `dcl.rc.${r.k}.${ph}`;
      if (r.k === 'i') put(refOf(ph), 'DCL_RC', 'I', { phase: ph, value: v[k], unit: 'A', key: k });
      else put(refOf(ph), 'DCL_RC', 'R', { config: r.k.toUpperCase(), phase: ph, value: v[k], unit: 'µΩ', key: k });
    }));
    const mot = findGrid(schema, 'dcl.motor');
    if (mot) mot.rows.forEach(r => mot.cols.filter(c => c.k !== 'note').forEach(c => {
      const k = `dcl.motor.${r.k}.${c.k}`;
      put(refOf(drivePh(c.k)), 'DCL_MOTOR', r.k === 'ir' ? 'IR' : 'R', { phase: drivePh(c.k), value: v[k], unit: r.unit, key: k, note: str(v[`dcl.motor.${r.k}.note`]) || null });
    }));
    put(mainRef, 'DCL_HV', 'U', { value: v['hv.u'], unit: 'kV' });
    put(mainRef, 'DCL_HV', 'EVAL', { value: v['hv.eval'], key: 'hv.eval', note: str(v['hv.text']) || null });
    findGrid(schema, 'dcl.aux').rows.forEach(r => {
      const k = `dcl.aux.${r.k}.r`;
      put(r.ph ? refOf(r.ph) : mainRef, 'DCL_AUX', 'R', { config: str(v[`dcl.aux.${r.k}.clamp`]) || (r.defLabel ?? r.label), phase: r.ph || '', value: v[k], unit: 'Ω', key: k,
        note: str(v[`dcl.aux.${r.k}.ab`]) || null });
    });

    const amb = toNum(v['meta.ambT']);
    const session = {
      kind: kindOf(v['meta.reason']), test_date: isoDate(v['meta.date']), report_no: (state.imported && state.imported.reportNo) || null, reason: str(v['meta.reason']) || null,
      ambient_temp_c: ok(amb) ? amb : null, humidity_pct: ok(toNum(v['meta.hum'])) ? toNum(v['meta.hum']) : null,
      source: state.imported ? 'manual' : 'field_app', ...(state.imported ? { source_file: state.imported.file || null } : {}), template_code: 'DCL',
      conclusion: str(v['meta.conclusion']) || DclEvaluate.autoConclusion(res, schema, state) || null, remark: str(v['meta.remark']) || null,
      summary: Object.fromEntries(Object.entries(res.sec).map(([k, s]) => [k, { status: s.status, text: s.text, counts: s.counts }])),
    };
    const findings = res.findings.map(f => ({
      section: f.sec, item: f.item, location: f.loc || null, measured: f.meas || null, converted: f.conv || null, reference: f.ref || null,
      deviation: f.dev || null, limit_text: f.limit || null, status: f.status, basis: f.basis || null, note: f.note || null,
    }));
    return { mainRef, refs: [...refs.values()], rows, session, findings };
  }

  window.DclRows = { fieldRows };
})();
