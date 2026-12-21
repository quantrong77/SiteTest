// Kháng điện khô (KK): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng.
// Kháng hạn dòng 3 pha: pha có số chế tạo riêng (meta.serialB/C) là một thiết bị riêng, còn lại gắn vào số chế tạo chung.
// Kháng trung tính nhiều tầng: một thiết bị; cột đo ghi ở config theo nhãn gốc "T1", "T1+T2"… (không theo nhãn đã sửa, để
// chuỗi xu hướng không đứt khi đổi nhãn). Mã hạng mục KK_IR, KK_DCR (value = đo, value_norm = quy đổi), KK_IMP (Z, L).
// Hàm thuần: không gọi Supabase (việc ghi do js/data/db.js làm).
(function () {
  'use strict';
  const { RANK, toNum, ok, str, findGrid, kindOf, isoDate } = Common;

  function fieldRows(state, res, schema, opts = {}) {
    state = Report.performed(state, schema, {});
    const v = state.v, calc = res.calc || {};
    const ki = schema.kind === 'ki';
    const statusOf = {};
    res.findings.forEach(f => (f.keys || []).forEach(k => {
      if (!statusOf[k] || RANK[f.status] > RANK[statusOf[k]]) statusOf[k] = f.status;
    }));
    const own = ph => str(v[ph === 'A' ? 'meta.serial' : `meta.serial${ph}`]);
    if (!own('A')) throw new Error('Chưa nhập số chế tạo kháng (thông tin chung)');
    const refs = new Map(), rows = [];
    const rated = { voltage_kv: str(v['meta.voltage']), current_a: str(v['meta.current']), inductance_mh: str(v['meta.lr']), impedance_ohm: str(v['meta.zr']),
      kind: schema.kind, taps: schema.taps || undefined };
    const split = ki && ['B', 'C'].some(ph => own(ph) && own(ph) !== own('A'));
    const refOf = ph => {
      const s = (ki && ph && own(ph)) || own('A');
      const k = `KK|${s}`;
      if (!refs.has(k)) {
        refs.set(k, { key: k, class_code: 'KK', serial_no: s, phase: !ki ? '' : s === own('A') ? (split ? 'A' : '') : ph,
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
        temp_c: ok(o.temp) ? o.temp : null, value_norm: ok(o.norm) ? o.norm : null, norm_temp_c: ok(o.norm) && ok(o.normT) ? o.normT : null,
        status: (o.key && statusOf[o.key]) || null, note: o.note || null,
      });
      if (opts.withKey && o.key) rows[rows.length - 1].key = o.key;
    };
    // cột đo → (thiết bị, pha, config): kháng hạn dòng theo pha; kháng trung tính theo tầng (nhãn gốc)
    const dcrG = findGrid(schema, 'kk.dcr');
    const colRef = c => (ki ? { eq: refOf(c), phase: c, config: '' } : { eq: mainRef, phase: '', config: (dcrG.cols.find(x => x.k === c) || {}).defLabel || c.toUpperCase() });

    put(mainRef, 'VISUAL', 'RESULT', { value: v['visual.text'] });
    put(mainRef, 'VISUAL', 'EVAL', { value: v['visual.eval'], key: 'visual.eval' });
    const tIR = toNum(v['ir.t']);
    const irG = findGrid(schema, 'kk.ir');
    irG.rows.forEach(r => irG.cols.filter(c => c.k !== 'u').forEach(c => {
      const k = `kk.ir.${r.k}.${c.k}`;
      const at = ki ? colRef(c.k) : { eq: mainRef, phase: '' };
      put(at.eq, 'KK_IR', 'R', { config: 'MAIN', phase: at.phase, value: v[k], unit: 'MΩ', temp: tIR, key: k, note: str(v[`kk.ir.${r.k}.u`]) || r.u });
    }));
    const tm = toNum(v['dcr.t']), t0 = toNum(v['dcr.t0']);
    schema.cols.forEach(c => {
      const at = colRef(c), k = `kk.dcr.r.${c}`;
      put(at.eq, 'KK_DCR', 'R', { config: at.config, phase: at.phase, value: v[k], unit: 'mΩ', temp: tm, key: k,
        norm: toNum(calc[`kk.dcr0.r0.${c}`]), normT: ok(t0) ? t0 : 20, note: str(v['dcr.mat']) || null });
      put(at.eq, 'KK_DCR', 'R_NSX', { config: at.config, phase: at.phase, value: v[`kk.dcr.fx.${c}`], unit: 'mΩ' });
      put(at.eq, 'KK_IMP', 'Z', { config: at.config, phase: at.phase, value: v[`kk.imp.z.${c}`], unit: 'Ω', key: `kk.imp.z.${c}` });
      put(at.eq, 'KK_IMP', 'L', { config: at.config, phase: at.phase, value: v[`kk.imp.l.${c}`], unit: 'mH', key: `kk.imp.l.${c}` });
      put(at.eq, 'KK_IMP', 'Z_RATED', { config: at.config, phase: at.phase, value: v[`kk.imp.zn.${c}`], unit: 'Ω' });
    });

    const amb = toNum(v['meta.ambT']);
    const session = {
      kind: kindOf(v['meta.reason']), test_date: isoDate(v['meta.date']), report_no: (state.imported && state.imported.reportNo) || null, reason: str(v['meta.reason']) || null,
      ambient_temp_c: ok(amb) ? amb : null, humidity_pct: ok(toNum(v['meta.hum'])) ? toNum(v['meta.hum']) : null,
      source: state.imported ? 'manual' : 'field_app', ...(state.imported ? { source_file: state.imported.file || null } : {}), template_code: 'KK',
      conclusion: str(v['meta.conclusion']) || KkEvaluate.autoConclusion(res, schema, state) || null, remark: str(v['meta.remark']) || null,
      summary: Object.fromEntries(Object.entries(res.sec).map(([k, s]) => [k, { status: s.status, text: s.text, counts: s.counts }])),
    };
    const findings = res.findings.map(f => ({
      section: f.sec, item: f.item, location: f.loc || null, measured: f.meas || null, converted: f.conv || null, reference: f.ref || null,
      deviation: f.dev || null, limit_text: f.limit || null, status: f.status, basis: f.basis || null, note: f.note || null,
    }));
    return { mainRef, refs: [...refs.values()], rows, session, findings };
  }

  window.KkRows = { fieldRows };
})();
