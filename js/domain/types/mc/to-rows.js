// Máy cắt SF6 (MC): biểu mẫu → dòng số liệu CSDL (một giá trị một dòng) để lưu và phân tích xu hướng.
// Máy cắt có một số chế tạo chung hoặc riêng từng pha (meta.serialB/C): pha có số chế tạo riêng là một thiết bị riêng,
// còn lại gắn vào máy chính (pha A). Mã hạng mục MC_IR, MC_COIL, MC_MOTOR, MC_RC, MC_T, MC_SYNC, MC_AUX, MC_SF6, MC_CAP, MC_HYD.
// config: chỗ cắt "B1".."B4" (bảng thời gian, R tiếp xúc, tụ phân áp), cuộn "CLOSE" / "TRIP1" / "TRIP2" (+ "-P1" / "-P2" trụ).
// Hàm thuần: không gọi Supabase (việc ghi do js/data/db.js làm).
(function () {
  'use strict';
  const { RANK, toNum, ok, str, findGrid, kindOf, isoDate } = Common;

  function fieldRows(state, res, schema, opts = {}) {
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg;
    const PH = schema.phases;
    const statusOf = {};
    res.findings.forEach(f => (f.keys || []).forEach(k => {
      if (!statusOf[k] || RANK[f.status] > RANK[statusOf[k]]) statusOf[k] = f.status;
    }));
    const own = ph => str(v[ph === 'A' ? 'meta.serial' : `meta.serial${ph}`]);
    if (!own('A')) throw new Error('Chưa nhập số chế tạo máy cắt (thông tin chung)');
    const refs = new Map(), rows = [];
    const rated = {
      voltage_kv: str(v['meta.voltage']), current_a: str(v['meta.current']), breaking_ka: str(v['meta.isc']), mechanism: str(v['meta.mech']) || cfg.mech || 'spring',
      breaks: schema.breaks, drives: schema.drives, trip_coils: schema.trips, pir: schema.pir, grading_cap: schema.cap,
    };
    // Pha không có số chế tạo riêng (hoặc trùng pha A) → máy chính; máy chính là pha A khi B / C có số chế tạo riêng,
    // còn lại là cả máy cắt 3 pha (phase trống)
    const split = ['B', 'C'].some(ph => own(ph) && own(ph) !== own('A'));
    const refOf = ph => {
      const s = (ph && own(ph)) || own('A');
      const k = `MC|${s}`;
      if (!refs.has(k)) {
        refs.set(k, { key: k, class_code: 'MC', serial_no: s, phase: s === own('A') ? (split ? 'A' : '') : ph,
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
      rows.push({
        eq, item, param, config: o.config || '', phase: String(o.phase || '').toUpperCase(), tap: '',
        value: ok(value) && !/[/:]/.test(text) ? value : null, value_text: ok(value) && !/[/:]/.test(text) ? null : text, unit: o.unit || null,
        temp_c: ok(o.temp) ? o.temp : null, value_norm: null, norm_temp_c: null,
        status: (o.key && statusOf[o.key]) || null, note: o.note || null,
      });
      if (opts.withKey && o.key) rows[rows.length - 1].key = o.key;
    };
    const valOrCalc = k => str(v[k]) || str(res.calc[k]);
    const cfgCoil = r => `${r.coil.toUpperCase()}${r.pole ? `-P${r.pole}` : ''}`;
    const drivePh = c => (c === 'ABC' ? '' : c);

    put(mainRef, 'VISUAL', 'RESULT', { value: v['visual.text'] });
    put(mainRef, 'VISUAL', 'EVAL', { value: v['visual.eval'], key: 'visual.eval' });
    findGrid(schema, 'mc.op').rows.forEach(r => {
      put(mainRef, 'MC_OP', 'EVAL', { config: r.k.toUpperCase(), value: v[`mc.op.${r.k}.eval`], key: `mc.op.${r.k}.eval`, note: str(v[`mc.op.${r.k}.u`]) ? `${str(v[`mc.op.${r.k}.u`])} % UĐK` : null });
    });

    // Cách điện: MAIN (sơ cấp – đất), OPEN-Bk (giữa tiếp điểm chỗ cắt k), CTRL, CLOSE/TRIP1/TRIP2, MOTOR
    const tIR = toNum(v['ir.t']);
    findGrid(schema, 'mc.ir').rows.forEach(r => PH.forEach(ph => {
      const k = `mc.ir.${r.k}.${ph}`;
      const config = r.k === 'main' ? 'MAIN' : /^open/.test(r.k) ? `OPEN-B${r.b}` : r.coil ? cfgCoil(r) : r.k.toUpperCase();
      put(refOf(ph), 'MC_IR', 'R', { config, phase: ph, value: v[k], unit: 'MΩ', temp: tIR, key: k, note: str(v[`mc.ir.${r.k}.u`]) || r.u });
    }));
    // R cuộn đóng/cắt (Ω), động cơ
    const tC = toNum(v['coil.t']);
    const coilG = findGrid(schema, 'mc.coil');
    coilG.rows.forEach(r => coilG.cols.forEach(c => {
      const k = `mc.coil.${r.k}.${c.k}`;
      put(refOf(drivePh(c.k)), 'MC_COIL', 'R', { config: cfgCoil(r), phase: drivePh(c.k), value: v[k], unit: 'Ω', temp: tC, key: k });
    }));
    const motG = findGrid(schema, 'mc.motor');
    const MOT = { r: ['R', 'Ω'], i: ['I', 'A'], t: ['T', 's'] };
    motG.rows.forEach(r => motG.cols.forEach(c => {
      const k = `mc.motor.${r.k}.${c.k}`;
      put(refOf(drivePh(c.k)), 'MC_MOTOR', MOT[r.k][0], { phase: drivePh(c.k), value: v[k], unit: MOT[r.k][1], key: k });
    }));
    // Thời gian và R tiếp xúc theo chỗ cắt
    const T = { o1: 'OPEN1', o2: 'OPEN2', c: 'CLOSE', pir: 'PIR', co: 'CO', dead: 'DEAD' };
    const tg = findGrid(schema, 'mc.t');
    tg.rows.forEach(r => tg.cols.forEach(c => {
      const k = `mc.t.${r.k}.${c.k}`;
      if (c.k === 'rc') put(refOf(r.ph), 'MC_RC', 'R', { config: `B${r.b}`, phase: r.ph, value: v[k], unit: 'µΩ', key: k });
      else put(refOf(r.ph), 'MC_T', T[c.k], { config: `B${r.b}`, phase: r.ph, value: v[k], unit: 'ms', key: k });
    }));
    // Độ không đồng thời: trong pha (phase A/B/C) và giữa các pha (phase trống); giá trị nhập tay hoặc tự tính
    const SY = { o1: 'OPEN1', o2: 'OPEN2', c: 'CLOSE', pir: 'PIR' };
    const sIn = findGrid(schema, 'mc.syncp');
    if (sIn) sIn.rows.forEach(r => PH.forEach(ph => {
      const k = `mc.syncp.${r.k}.${ph}`;
      put(refOf(ph), 'MC_SYNC', SY[r.k], { config: 'IN-PHASE', phase: ph, value: valOrCalc(k), unit: 'ms', key: k, note: str(v[k]) ? null : 'tự tính' });
    }));
    findGrid(schema, 'mc.synca').rows.forEach(r => {
      const k = `mc.synca.${r.k}.v`;
      put(mainRef, 'MC_SYNC', SY[r.k], { config: 'PHASES', value: valOrCalc(k), unit: 'ms', key: k, note: str(v[k]) ? null : 'tự tính' });
    });
    // Tiếp điểm phụ: config = hàng kẹp, note = a/b; ô nhiều giá trị lưu dạng chữ
    findGrid(schema, 'mc.aux').rows.forEach(r => {
      const k = `mc.aux.${r.k}.r`;
      put(mainRef, 'MC_AUX', 'R', { config: str(v[`mc.aux.${r.k}.clamp`]) || (r.defLabel ?? r.label), value: v[k], unit: 'Ω', key: k, note: str(v[`mc.aux.${r.k}.ab`]) || null });
    });
    // Khí SF6
    const SF = { p: ['P', 'bar'], ppm: ['H2O', 'ppmv'], dew: ['DEW', '°C'], pur: ['PURITY', '%'], so2: ['SO2', 'ppmv'], hf: ['HF', 'ppmv'], lv1: ['LV1', 'bar'], lv2: ['LV2', 'bar'] };
    findGrid(schema, 'mc.sf6').rows.forEach(r => PH.forEach(ph => {
      const k = `mc.sf6.${r.k}.${ph}`;
      put(refOf(ph), 'MC_SF6', SF[r.k][0], { phase: ph, value: v[k], unit: SF[r.k][1], key: k });
    }));
    const capG = findGrid(schema, 'mc.cap');
    if (capG) capG.rows.forEach(r => PH.forEach(ph => {
      const k = `mc.cap.${r.k}.${ph}`;
      put(refOf(ph), 'MC_CAP', 'C', { config: `B${r.b}`, phase: ph, value: v[k], unit: 'pF', key: k });
    }));
    put(mainRef, 'MC_HV', 'U', { value: v['hv.u'], unit: 'kV' });
    put(mainRef, 'MC_HV', 'EVAL', { value: v['hv.eval'], key: 'hv.eval', note: str(v['hv.text']) || null });
    put(mainRef, 'MC_HV', 'U', { config: 'OPEN', value: v['hv.ou'], unit: 'kV' });
    put(mainRef, 'MC_HV', 'EVAL', { config: 'OPEN', value: v['hv.oeval'], key: 'hv.oeval' });
    const hyd = findGrid(schema, 'mc.hyd');
    if (hyd) hyd.rows.forEach(r => hyd.cols.forEach(c => {
      const k = `mc.hyd.${r.k}.${c.k}`;
      put(refOf(drivePh(c.k)), 'MC_HYD', r.k.toUpperCase(), { phase: drivePh(c.k), value: v[k], key: k });
    }));

    const amb = toNum(v['meta.ambT']);
    const session = {
      kind: kindOf(v['meta.reason']), test_date: isoDate(v['meta.date']), report_no: (state.imported && state.imported.reportNo) || null, reason: str(v['meta.reason']) || null,
      ambient_temp_c: ok(amb) ? amb : null, humidity_pct: ok(toNum(v['meta.hum'])) ? toNum(v['meta.hum']) : null,
      source: state.imported ? 'manual' : 'field_app', ...(state.imported ? { source_file: state.imported.file || null } : {}), template_code: 'MC',
      conclusion: str(v['meta.conclusion']) || McEvaluate.autoConclusion(res, schema, state) || null, remark: str(v['meta.remark']) || null,
      summary: Object.fromEntries(Object.entries(res.sec).map(([k, s]) => [k, { status: s.status, text: s.text, counts: s.counts }])),
    };
    const findings = res.findings.map(f => ({
      section: f.sec, item: f.item, location: f.loc || null, measured: f.meas || null, converted: f.conv || null, reference: f.ref || null,
      deviation: f.dev || null, limit_text: f.limit || null, status: f.status, basis: f.basis || null, note: f.note || null,
    }));
    return { mainRef, refs: [...refs.values()], rows, session, findings };
  }

  window.McRows = { fieldRows };
})();
