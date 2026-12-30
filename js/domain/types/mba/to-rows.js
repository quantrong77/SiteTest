// MBA: chuyển biểu mẫu BBTN và Test report xuất xưởng thành các dòng số liệu (một giá trị một dòng)
// để lưu CSDL & phân tích xu hướng. Hàm thuần: không gọi Supabase (việc ghi do js/data/db.js làm).
(function () {
  'use strict';
  const { RANK, toNum, ok, str, findGrid, eachGrid, kindOf, isoDate } = Common;
  const refKey = (cls, serial) => `${cls}|${String(serial).trim()}`;
  const tapNorm = t => str(t).toUpperCase();

  // Mã sơ đồ đo cách điện / tgδ cuộn dây — trùng khóa với file xuất xưởng để so xu hướng
  const IR_CFG = { r0: 'HV+MV+N-LV+TANK', r1: 'LV-HV+MV+N+TANK', r2: 'HV+MV+N+LV-TANK', r3: 'LV-HV+MV', r4: 'HV+MV-TANK', r5: 'LV-TANK', r6: 'CORE', r7: 'CLAMP', r8: 'CORE-CLAMP' };
  const DCR_CFG = { 'dcr.hv': 'HV', 'dcr.mv': 'MV', 'dcr.lv': 'LV' };
  const RATIO_CFG = { 'ratio.hm': 'HV/MV', 'ratio.hl': 'HV/LV', 'ratio.ml': 'MV/LV' };

  // ======================================================================= biểu mẫu → dòng
  // opts.withKey: kèm khóa ô (state.v) vào từng dòng — dùng cho xu hướng tại ô; dòng lưu CSDL không có khóa
  function fieldRows(state, res, schema, opts = {}) {
    state = Report.performed(state, schema, Schema.ATT_SECTIONS); // hạng mục không thực hiện: không ghi CSDL
    const v = state.v, cfg = state.cfg;
    const refs = new Map(), rows = [];
    const statusOf = {};
    res.findings.forEach(f => (f.keys || []).forEach(k => {
      if (!statusOf[k] || RANK[f.status] > RANK[statusOf[k]]) statusOf[k] = f.status;
    }));
    const main = str(v['meta.serial']);
    if (!main) throw new Error('Chưa nhập số chế tạo máy chính (mục 0)');
    const addRef = (cls, serial, o = {}) => {
      const k = refKey(cls, serial);
      const cur = refs.get(k) || { key: k, class_code: cls, serial_no: str(serial) };
      Object.entries(o).forEach(([a, b]) => { if (b !== undefined && b !== null && b !== '' && cur[a] === undefined) cur[a] = b; });
      refs.set(k, cur);
      return k;
    };
    const mainRef = addRef('MBA', main, {
      name: str(v['meta.site']) || undefined, phase: schema.unitPhase || undefined, manufacturer: str(v['meta.manuf']) || undefined, model: str(v['meta.type']) || undefined,
      year_made: toNum(v['meta.year']) || undefined,
      rated: { power_mva: str(v['meta.power']), voltage: str(v['meta.voltage']), current_a: str(v['meta.current']), vector_group: str(v['meta.vector']),
        // mẫu 110–220 kV: cuộn đặt OLTC (HV / MV) — thuộc tính của máy, lần thí nghiệm sau dùng lại
        oltc_winding: schema.layout === Schema.LAYOUT_110 ? (schema.oltcWinding === 'MV' ? 'MV' : 'HV') : undefined },
    });
    const unitRef = ph => {
      const p = String(ph || '').toUpperCase();
      // mẫu theo pha: sứ, TI chân sứ của máy đang lập (unitOwn) — gọi qua ownRef
      const s = p === 'N' || schema.layout === Schema.LAYOUT_110 ? main : (str(cfg.ps[p]) || main);
      return s === main ? mainRef : addRef('MBA', s, { phase: p });
    };
    const pf = (state.att && state.att.phaseFill) || {};
    const put = (eq, item, param, o) => {
      // ô bổ sung từ BBTN máy pha khác (MbaPhaseFill): chỉ để so sánh giữa các pha, không ghi trùng vào lần thí nghiệm này
      if (o.key && (pf[o.key] || pf[String(o.key).replace(/\.d([ABC])$/, '.$1')])) return;
      const value = toNum(o.value);
      const text = str(o.value);
      if (!text && !ok(o.norm)) return;
      rows.push({
        eq, item, param, config: o.config || '', phase: String(o.phase || '').toUpperCase(), tap: tapNorm(o.tap),
        value: ok(value) ? value : null, value_text: ok(value) ? null : text || null, unit: o.unit || null,
        temp_c: ok(o.temp) ? o.temp : null, value_norm: ok(o.norm) ? o.norm : null, norm_temp_c: ok(o.norm) ? o.normT ?? null : null,
        status: (o.key && statusOf[o.key]) || null, note: o.note || null,
      });
      if (opts.withKey && o.key) rows[rows.length - 1].key = o.key;
    };
    const val = k => str(v[k]) || str(res.calc[k]);
    const ownRef = ph => (schema.unitOwn ? mainRef : unitRef(ph));
    // Mẫu chung 3 pha: hạng mục theo máy lưu cho từng máy A, B, C (khóa nl.A.*, ir.A.*, wtgd.A.*, moist.r.A)
    const is3P = schema.layout === Schema.LAYOUT_3P;
    const PH3 = ['A', 'B', 'C'];

    // 1. Bên ngoài, 4. tổ đấu dây, 10. độ ẩm
    put(mainRef, 'VISUAL', 'RESULT', { value: v['visual.text'] });
    put(mainRef, 'VISUAL', 'EVAL', { value: v['visual.eval'], key: 'visual.eval' });
    if (is3P) findGrid(schema, 'visual.items').rows.forEach(r => put(mainRef, 'VISUAL', 'ITEM', { config: r.label, value: v[`visual.items.${r.k}.e`], key: `visual.items.${r.k}.e` }));
    put(mainRef, 'VECTOR', 'RESULT', { value: v['vector.result'], key: 'vector.result' });
    if (is3P) PH3.forEach(ph => put(unitRef(ph), 'MOISTURE', 'WC', { value: v[`moist.r.${ph}`], unit: '%', key: `moist.r.${ph}`, note: str(v['moist.method']) || null }));
    else put(mainRef, 'MOISTURE', 'WC', { value: v['moist.val'], unit: '%', key: 'moist.val', note: str(v['moist.method']) || null });

    if (is3P) rows3P();
    else rows1P();
    function rows3P() {
      PH3.forEach(ph => {
        const eq = unitRef(ph);
        // 2. Không tải: đo từng máy ở điện áp định mức
        ['r0', 'r1'].forEach((r, i) => [['um', 'U_MEAN', 'kV'], ['ur', 'U_RMS', 'kV'], ['ia', 'I0_A', 'A'], ['i0', 'I0', '%'], ['pm', 'PM', 'kW'], ['p0', 'P0', 'kW']].forEach(([c, p, u]) => {
          const k = `nl.${ph}.rated.${r}.${c}`;
          put(eq, 'NOLOAD', p, { config: 'RATED', tap: String(i + 1), value: val(k), unit: u, key: k });
        }));
        // 3. Cách điện (R quy đổi 20 °C)
        const tIR = toNum(v[`ir.${ph}.t`]);
        findGrid(schema, `ir.${ph}.meas`).rows.forEach(row => {
          const code = IR_CFG[row.k];
          ['r15', 'r60', 'r180', 'r360', 'r600'].forEach(c => {
            const k = `ir.${ph}.meas.${row.k}.${c}`, m = toNum(v[k]);
            const norm = ok(m) && ok(tIR) ? QD.convIR(m, tIR, 20).val : NaN;
            put(eq, 'IR', c.toUpperCase(), { config: code, value: v[k], unit: 'MΩ', temp: tIR, norm, normT: 20, key: k });
          });
          ['kht', 'pi'].forEach(c => { const k = `ir.${ph}.meas.${row.k}.${c}`; put(eq, 'IR', c.toUpperCase(), { config: code, value: val(k), key: k }); });
          put(eq, 'IR', 'U_TEST', { config: code, value: v[`ir.${ph}.meas.${row.k}.u`], unit: 'V' });
        });
        // 6. tgδ cuộn dây (quy đổi 20 °C)
        const tW = toNum(v[`wtgd.${ph}.t`]);
        findGrid(schema, `wtgd.${ph}.meas`).rows.forEach(row => {
          const code = IR_CFG[row.k];
          const kt = `wtgd.${ph}.meas.${row.k}.tgd`, tg = toNum(v[kt]);
          put(eq, 'WTGD', 'TGD', { config: code, value: v[kt], unit: '%', temp: tW, norm: ok(tg) && ok(tW) ? QD.convTgd(tg, tW, 20).val : NaN, normT: 20, key: kt });
          put(eq, 'WTGD', 'C', { config: code, value: v[`wtgd.${ph}.meas.${row.k}.c`], unit: 'pF', temp: tW, key: `wtgd.${ph}.meas.${row.k}.c` });
        });
      });
    }

    function rows1P() {
    // 2. Không tải
    ['nl.lv', 'nl.hv'].forEach(g => {
      const rowsK = g === 'nl.lv' ? ['ab', 'bc', 'ca'] : ['AB', 'BC', 'CA'];
      rowsK.forEach(r => [['u', 'U', 'kV'], ['i', 'I', 'A'], ['p', 'P', 'W']].forEach(([c, p, u]) =>
        put(mainRef, 'NOLOAD', p, { config: g === 'nl.lv' ? 'LOWV-LV' : 'LOWV-HV', phase: r, value: v[`${g}.${r}.${c}`], unit: u })));
    });
    ['r0', 'r1'].forEach((r, i) => [['um', 'U_MEAN', 'kV'], ['ur', 'U_RMS', 'kV'], ['ia', 'I_A', 'A'], ['ib', 'I_B', 'A'], ['ic', 'I_C', 'A'],
      ['i0', 'I0', '%'], ['pm', 'PM', 'kW'], ['p0', 'P0', 'kW']].forEach(([c, p, u]) => {
      const k = `nl.rated.${r}.${c}`;
      put(mainRef, 'NOLOAD', p, { config: 'RATED', tap: String(i + 1), value: val(k), unit: u, key: k });
    }));

    // 3. Cách điện (R quy đổi 20 °C)
    const tIR = toNum(v['ir.t']);
    Object.entries(IR_CFG).forEach(([rk, code]) => {
      ['r15', 'r60', 'r600'].forEach(c => {
        const k = `ir.meas.${rk}.${c}`, m = toNum(v[k]);
        const norm = ok(m) && ok(tIR) ? QD.convIR(m, tIR, 20).val : NaN;
        put(mainRef, 'IR', c.toUpperCase(), { config: code, value: v[k], unit: 'MΩ', temp: tIR, norm, normT: 20, key: k });
      });
      ['kht', 'pi'].forEach(c => { const k = `ir.meas.${rk}.${c}`; put(mainRef, 'IR', c.toUpperCase(), { config: code, value: val(k), key: k }); });
      put(mainRef, 'IR', 'U_TEST', { config: code, value: v[`ir.meas.${rk}.u`], unit: 'V' });
    });

    // 6. tgδ cuộn dây (quy đổi 20 °C)
    const tW = toNum(v['wtgd.t']);
    // đối tượng đo bổ sung (cfg.wtgdRows) lưu theo nhãn người dùng nhập
    ['r0', 'r1', 'r2', 'r3', 'r4', 'r5'].concat((cfg.wtgdRows || []).map(x => x.k)).forEach(rk => {
      const code = IR_CFG[rk] || `CUSTOM:${str((cfg.wtgdLabels || {})[rk]) || rk}`;
      const kt = `wtgd.meas.${rk}.tgd`, tg = toNum(v[kt]);
      put(mainRef, 'WTGD', 'TGD', { config: code, value: v[kt], unit: '%', temp: tW, norm: ok(tg) && ok(tW) ? QD.convTgd(tg, tW, 20).val : NaN, normT: 20, key: kt });
      put(mainRef, 'WTGD', 'C', { config: code, value: v[`wtgd.meas.${rk}.c`], unit: 'pF', temp: tW, key: `wtgd.meas.${rk}.c` });
    });
    }

    // 5. Sứ — khóa theo số chế tạo sứ; chưa có S/N thì gắn vào MBA của cột pha
    const amb = toNum(v['meta.ambT']);
    const BSIDES = is3P
      ? [['hv', '1.1', PH3], ['mv', '2.1', PH3], ['n', '2', PH3], ['lv', '3.1', ['a', 'b', 'c']], ['lv2', '3.2', ['a', 'b', 'c']]]
      : [['hv', '1.1', ['A', 'B', 'C']], ['mv', '2.1', ['A', 'B', 'C', 'N']], ['lv', '3.1', ['a', 'b', 'c']]];
    // cột sứ của schema (mẫu theo pha: vị trí đầu sứ theo cột, nhãn cột người dùng sửa)
    const bcol = (side, c) => { const g = !is3P && findGrid(schema, `b.${side}.meas`); return (g && g.cols.find(x => x.k === c)) || {}; };
    const bType = side => str(v[`b.${side}.btype`]) || undefined;
    BSIDES.forEach(([side, term, cols]) => {
      // mẫu 3 pha ghi một nhiệt độ chung: nhóm sứ để trống lấy nhiệt độ của sứ cao áp
      const t = is3P && !ok(toNum(v[`b.${side}.t`])) ? toNum(v['b.hv.t']) : toNum(v[`b.${side}.t`]);
      cols.forEach(c => {
        const p = `b.${side}.meas`, q = `b.${side}.c20`;
        const bs = str(v[`${p}.serial.${c}`]);
        const sc = bcol(side, c);
        const terminal = sc.term || (c === 'N' ? '2' : term);
        const parent = sc.own ? mainRef : unitRef(c);
        // sứ của máy 1 pha: pha của máy (trung tính: N); tên theo nhãn cột trên BBTN
        const sPhase = sc.own ? (c === 'N' ? 'N' : schema.unitPhase || c.toUpperCase()) : c.toUpperCase();
        const eq = bs ? addRef('SU', bs, { parent, position: terminal, phase: sPhase, model: str(v[`${p}.type.${c}`]) || undefined, manufacturer: str(v[`${p}.manuf.${c}`]) || undefined,
          name: sc.own ? `Sứ ${terminal}${sc.label && sc.label !== terminal ? ` (${sc.label})` : ''}` : undefined, rated: bType(side) ? { insulation: bType(side) } : undefined }) : parent;
        // mẫu 3 pha: nhiệt độ đo riêng của sứ (đã lắp: nhiệt độ dầu; chưa lắp: nhiệt độ môi trường) thay nhiệt độ chung
        const tC = is3P ? toNum(v[`${p}.t.${c}`]) : NaN;
        const mounted = window.HitachiBushing ? HitachiBushing.isMounted(v[`b.${side}.mount`] || 'Đã lắp') : true;
        const tAmbS = ok(tC) && !mounted ? tC : (ok(toNum(v[`b.${side}.tamb`])) ? toNum(v[`b.${side}.tamb`]) : amb);
        const tOil = ok(tC) && mounted ? tC : t;
        const tB = window.HitachiBushing ? HitachiBushing.bodyTemp(mounted, tAmbS, tOil)
          : (ok(amb) && ok(tOil) ? (2 * amb + tOil) / 3 : tOil);
        [['tgd1', 'TGD1', '%'], ['c1', 'C1', 'pF'], ['r1', 'R1', 'MΩ'], ['tgd2', 'TGD2', '%'], ['c2', 'C2', 'pF'], ['r2', 'R2', 'MΩ']].forEach(([r, prm, u]) => {
          const k = `${p}.${r}.${c}`;
          const n = toNum(res.calc[`${q}.${r}.${c}`]);
          // Sứ có S/N là thiết bị riêng → không ghi pha để chuỗi xu hướng khớp với Test report
          put(eq, 'BUSHING', prm, { config: terminal, phase: bs ? '' : c, value: v[k], unit: u, temp: tB, norm: n, normT: 20, key: k });
        });
      });
    });
    ['a', 'b', 'c', 'N'].forEach(c => {
      const bs = str(v[`b.ac.serial.${c}`]) || str(res.calc[`b.ac.serial.${c}`]);
      const ac = (findGrid(schema, 'b.ac') || { cols: [] }).cols.find(x => x.k === c) || {};
      const pos = ac.term || (c === 'N' ? '2' : '3.1');
      const par = ac.own ? mainRef : unitRef(c);
      const eq = bs ? addRef('SU', bs, { parent: par, position: pos }) : par;
      put(eq, 'BUSHING_AC', 'U', { config: pos, phase: c, value: v[`b.ac.u.${c}`], unit: 'kV', key: `b.ac.u.${c}` });
      put(eq, 'BUSHING_AC', 'DURATION', { config: pos, phase: c, value: v[`b.ac.dur.${c}`], unit: 'min' });
      put(eq, 'BUSHING_AC', 'EVAL', { config: pos, phase: c, value: v[`b.ac.eval.${c}`], key: `b.ac.eval.${c}` });
    });

    // 7. Điện trở một chiều (mΩ, quy đổi 75 °C) & 8. tỷ số biến
    Object.entries(DCR_CFG).forEach(([g, code0]) => {
      // cuộn cao áp đo A-Am (chỉ cuộn nối tiếp) → mã SER như số liệu xuất xưởng; A-N → HV (= SER + COM)
      const code = g === 'dcr.hv' && state.cfg && state.cfg.hvMeas === 'SER' ? 'SER' : code0;
      const grid = findGrid(schema, g);
      grid.rows.forEach(r => ['A', 'B', 'C'].forEach(ph => {
        // mẫu 3 pha: nhiệt độ đo theo từng máy; mẫu theo pha: theo cuộn dây
        const t = Schema.dcrTemp(k2 => toNum(v[k2]), g, ph, is3P);
        const k = `${g}.${r.k}.${ph}`, m = toNum(v[k]);
        put(unitRef(ph), 'DCR', 'R', { config: code, phase: ph, tap: r.tap || '', value: v[k], unit: 'mΩ', temp: t, norm: ok(m) && ok(t) ? QD.convDCR(m, t, 75) : NaN, normT: 75, key: k });
      }));
    });
    Object.entries(RATIO_CFG).forEach(([g, code]) => {
      findGrid(schema, g).rows.forEach(r => ['A', 'B', 'C'].forEach(ph => {
        const k = `${g}.${r.k}.${ph}`;
        if (!str(v[k])) return;
        put(unitRef(ph), 'RATIO', 'K', { config: code, phase: ph, tap: r.tap || '', value: v[k], key: k });
        put(unitRef(ph), 'RATIO', 'ERR', { config: code, phase: ph, tap: r.tap || '', value: val(`${g}.${r.k}.d${ph}`), unit: '%', key: `${g}.${r.k}.d${ph}` });
      }));
    });

    // 9. OLTC
    const os = str(v['oltc.serial']);
    const oeq = os ? addRef('OLTC', os, { parent: mainRef, model: str(v['oltc.type']) || undefined, manufacturer: str(v['oltc.manuf']) || undefined, year_made: toNum(v['oltc.year']) || undefined }) : mainRef;
    put(oeq, 'OLTC', 'TYPE', { value: v['oltc.type'], key: 'oltc.type' });
    if (is3P) findGrid(schema, 'oltc.r').rows.forEach(r => {
      const note = str(v[`oltc.r.${r.k}.tap`]) || null;
      PH3.forEach(ph => {
        put(oeq, 'OLTC', 'ROUNDS_K', { config: r.k.toUpperCase(), phase: ph, value: v[`oltc.r.${r.k}.k${ph}`], note });
        put(oeq, 'OLTC', 'ROUNDS_CYCLE', { config: r.k.toUpperCase(), phase: ph, value: v[`oltc.r.${r.k}.c${ph}`], note });
      });
    });
    else ['d1', 'd2'].forEach((d, i) => {
      const dir = `${str(v[`oltc.${d}from`])}→${str(v[`oltc.${d}to`])}`;
      put(oeq, 'OLTC', 'ROUNDS_K', { config: `DIR${i + 1}`, value: v[`oltc.rounds.${d}.k`], note: dir });
      put(oeq, 'OLTC', 'ROUNDS_CYCLE', { config: `DIR${i + 1}`, value: v[`oltc.rounds.${d}.cyc`], note: dir });
    });
    put(oeq, 'OLTC', 'EVAL', { value: v['oltc.eval'], key: 'oltc.eval' });
    put(oeq, 'OLTC', 'OSCILLOGRAPH', { value: v['oltc.osc'] });

    // 11. Biến dòng chân sứ (khóa: phía/đầu cuộn, ví dụ HV/2S1-2S3)
    const tCT = toNum(v['bct.t_dcr']), tCTir = toNum(v['bct.t_ir']);
    put(mainRef, 'BCT', 'POLARITY', { value: v['bct.polarity'], key: 'bct.polarity' });
    put(mainRef, 'BCT', 'VISUAL', { value: v['bct.visual'] });
    Schema.bctSides(cfg).forEach(side => {
      if (!findGrid(schema, `bct.${side}.ir`)) return;
      const SIDE = side.toUpperCase(), phs = Schema.bctPhases(side, cfg);
      // cột N của máy A/B/C (mẫu chung 3 pha): lưu vào máy đó, pha N
      const refOf = ph => ownRef(Schema.bctUnit(ph)), phOf = ph => (/^N/.test(ph) ? 'N' : ph);
      const ctList = String(cfg.ctNo[side] || '').split(/[,; ]+/).filter(Boolean);
      const ctN = String(cfg.ctNo.n || '').split(/[,; ]+/).filter(Boolean);
      const ctOf = (w, ph) => ((/^N/.test(ph) ? ctN : ctList)[w - 1] || String(w));
      findGrid(schema, `bct.${side}.ir`).rows.forEach(r => phs.forEach(ph => {
        const k = `bct.${side}.ir.${r.k}.${ph}`;
        put(refOf(ph), 'BCT_IR', 'R', { config: `${SIDE}/W${r.k.slice(1)}`, phase: phOf(ph), value: v[k], unit: 'MΩ', temp: tCTir, key: k });
      }));
      findGrid(schema, `bct.${side}.ratio`).rows.forEach(r => phs.forEach(ph => {
        const k = `bct.${side}.ratio.${r.k}.${ph}`;
        if (!str(v[k])) return;
        const ct = ctOf(r.w, ph), cfgK = `${SIDE}/${ct}S1-${ct}S${r.s}`;
        put(refOf(ph), 'BCT_RATIO', 'RATIO', { config: cfgK, phase: phOf(ph), value: v[k], key: k });
        put(refOf(ph), 'BCT_RATIO', 'ERR', { config: cfgK, phase: phOf(ph), value: val(`${k}e`), unit: '%', key: k });
      }));
      findGrid(schema, `bct.${side}.dcr`).rows.forEach(r => phs.forEach(ph => {
        const k = `bct.${side}.dcr.${r.k}.${ph}`, m = toNum(v[k]);
        const ct = ctOf(r.w, ph);
        put(refOf(ph), 'BCT_DCR', 'R', { config: `${SIDE}/${ct}S1-${ct}S${r.s}`, phase: phOf(ph), value: v[k], unit: 'Ω', temp: tCT, norm: ok(m) && ok(tCT) ? QD.convDCR(m, tCT, 75) : NaN, normT: 75, key: k });
      }));
    });
    eachGrid(schema, g => {
      const m = g.id.match(/^bct\.(\w+)\.ex\.(\w|N[ABC])$/);
      if (!m) return;
      g.rows.forEach(r => g.cols.forEach(c => {
        const k = `${g.id}.${r.k}.${c.k}`;
        put(ownRef(Schema.bctUnit(m[2])), 'BCT_EXC', (r.k.endsWith('u') ? 'U' : 'I') + c.k.slice(1), { config: `${m[1].toUpperCase()}/${r.label.split(':')[0]}`, phase: m[2].slice(0, 1) === 'N' ? 'N' : m[2], value: v[k], unit: r.k.endsWith('u') ? 'V' : 'mA' });
      }));
    });

    const session = {
      kind: kindOf(v['meta.reason']), test_date: isoDate(v['meta.date']), report_no: state.imported && state.imported.reportNo || null, reason: str(v['meta.reason']) || null,
      ambient_temp_c: ok(amb) ? amb : null, humidity_pct: ok(toNum(v['meta.hum'])) ? toNum(v['meta.hum']) : null,
      // BBTN cũ nhập từ file .docx/.pdf: nguồn 'manual', ghi tên file gốc
      source: state.imported ? 'manual' : 'field_app', ...(state.imported ? { source_file: state.imported.file || null } : {}), template_code: cfg.template, conclusion: str(v['meta.conclusion']) || Evaluate.autoConclusion(res, schema, state) || null,
      remark: str(v['meta.remark']) || null,
      // sau sửa chữa: lần này là giá trị khởi đầu mới (chỉ ghi khi có — CSDL cần migration 20261118000100)
      ...(kindOf(v['meta.reason']) === 'AFTER_REPAIR' && ['INSULATION', 'ALL'].includes(cfg.baselineReset) ? { baseline_reset: cfg.baselineReset } : {}),
      summary: Object.fromEntries(Object.entries(res.sec).map(([k, s]) => [k, { status: s.status, text: s.text, counts: s.counts }])),
    };
    const findings = res.findings.map(f => ({
      section: f.sec, item: f.item, location: f.loc || null, measured: f.meas || null, converted: f.conv || null, reference: f.ref || null,
      deviation: f.dev || null, limit_text: f.limit || null, status: f.status, basis: f.basis || null, note: f.note || null,
    }));
    return { mainRef, refs: [...refs.values()], rows: dedupe(rows), session, findings };
  }

  // ======================================================================= Test report xuất xưởng → dòng
  function factorySessions(FX) {
    const D = FX.data, out = [];
    D.order.forEach(s => {
      const u = D.units[s], c = D.conditions[s] || {};
      const refs = new Map(), rows = [];
      const mainRef = refKey('MBA', s);
      refs.set(mainRef, { key: mainRef, class_code: 'MBA', serial_no: s, phase: u.phase, model: D.specs.type || undefined,
        rated: { power_mva: D.specs.power && D.specs.power.HV, voltage: D.specs.voltage && D.specs.voltage.HV, vector_group: D.specs.vector, job_no: u.jobNo } });
      const put = (eq, item, param, o) => {
        if (!ok(o.value) && !str(o.text) && !ok(o.norm)) return;
        rows.push({ eq, item, param, config: o.config || '', phase: String(o.phase || '').toUpperCase(), tap: tapNorm(o.tap), value: ok(o.value) ? o.value : null,
          value_text: o.text || null, unit: o.unit || null, temp_c: ok(o.temp) ? o.temp : null, value_norm: ok(o.norm) ? o.norm : null,
          norm_temp_c: ok(o.norm) ? o.normT ?? null : null, status: null, note: o.note || null });
      };
      put(mainRef, 'NOLOAD', 'P0', { config: 'RATED', tap: '1', value: u.noLoadLoss, unit: 'kW', temp: c.noload });
      // không tải theo mức điện áp: 100 % Ur → RATED (P0 ở trên, I0 %); mức khác → LEVEL[-LV|-HV], nấc = "90%" | "10KV", pha = cặp pha AB/BC/CA
      (u.noLoad || []).forEach(l => {
        const rated = l.kv == null && l.pu === 100 && !l.pair && !l.side;
        const o = rated ? { config: 'RATED', tap: '1' } : { config: `LEVEL${l.side ? `-${l.side.toUpperCase()}` : ''}`, tap: l.kv != null ? `${l.kv}KV` : `${l.pu}%`, phase: l.pair || '' };
        if (!rated) put(mainRef, 'NOLOAD', 'P0', Object.assign({ value: l.p0, unit: 'kW', temp: c.noload }, o));
        put(mainRef, 'NOLOAD', 'I0', Object.assign({ value: l.i0, unit: '%', temp: c.noload }, o));
        put(mainRef, 'NOLOAD', 'I0_A', Object.assign({ value: l.i0A, unit: 'A', temp: c.noload }, o));
      });
      put(mainRef, 'MOISTURE', 'WC', { value: c.moisture, unit: '%', temp: c.dfr, note: 'DFR xuất xưởng' });
      // MBA 3 pha chung (một số chế tạo): số liệu riêng từng pha lưu theo khóa "số chế tạo#A" → dòng CSDL pha A, B, C của cùng máy
      const phs = u.threePhase ? (u.phases || ['A', 'B', 'C']).map(ph => ({ k: FX.phaseKey(s, ph), ph })) : [{ k: s, ph: u.phase }];
      const mine = mba => mba === s || String(mba || '').startsWith(`${s}#`);
      put(mainRef, 'VECTOR', 'RESULT', { text: D.specs.vector });
      // Tỷ số biến: K = Kđm·(1+sai số)
      phs.forEach(({ k, ph }) => {
        D.ratio.taps.forEach(t => {
          const e = toNum(t.err[k]);
          put(mainRef, 'RATIO', 'ERR', { config: 'HV/MV', phase: ph, tap: t.tap, value: e, unit: '%', temp: c.ratio });
          if (ok(e) && ok(t.nominal)) put(mainRef, 'RATIO', 'K', { config: 'HV/MV', phase: ph, tap: t.tap, value: +(t.nominal * (1 + e / 100)).toFixed(5), temp: c.ratio });
        });
        // HV:LV theo nấc (Test Report 3 pha): lưu sai số và tỷ số đo để lần nạp lại từ CSDL vẫn so được tỷ số HV:LV
        (D.ratio.hl || []).forEach(t => {
          const e = toNum(t.err[k]), km = toNum((t.meas || {})[k]);
          put(mainRef, 'RATIO', 'ERR', { config: 'HV/LV', phase: ph, tap: t.tap, value: e, unit: '%', temp: c.ratio });
          const kv = ok(km) ? km : ok(e) && ok(t.nominal) ? +(t.nominal * (1 + e / 100)).toFixed(5) : NaN;
          if (ok(kv)) put(mainRef, 'RATIO', 'K', { config: 'HV/LV', phase: ph, tap: t.tap, value: kv, temp: c.ratio });
        });
        if (D.ratio.mvlv) {
          const e = toNum(D.ratio.mvlv.err[k]);
          put(mainRef, 'RATIO', 'ERR', { config: 'MV/LV', phase: ph, value: e, unit: '%', temp: c.ratio });
          if (ok(e) && ok(D.ratio.mvlv.nominal)) put(mainRef, 'RATIO', 'K', { config: 'MV/LV', phase: ph, value: +(D.ratio.mvlv.nominal * (1 + e / 100)).toFixed(5), temp: c.ratio });
        }
      });
      // Điện trở một chiều (Ω → mΩ); thêm HV = SER+COM và MV = COM để so với phép đo hiện trường A-N, Am-N
      phs.forEach(({ k, ph }) => {
        const byW = {};
        D.dcr.rows.forEach(r => {
          const m = toNum(r.meas[k]) * 1000, n = toNum(r.r75[k]) * 1000;
          put(mainRef, 'DCR', 'R', { config: r.winding, phase: ph, tap: r.tap || '', value: m, unit: 'mΩ', temp: c.dcr, norm: n, normT: D.dcr.refT });
          (byW[r.winding] = byW[r.winding] || []).push({ tap: r.tap, m, n });
        });
        const com = (byW.COM || [])[0];
        if (com) {
          put(mainRef, 'DCR', 'R', { config: 'MV', phase: ph, value: com.m, unit: 'mΩ', temp: c.dcr, norm: com.n, normT: D.dcr.refT, note: '= COM' });
          (byW.SER || []).forEach(r => put(mainRef, 'DCR', 'R', { config: 'HV', phase: ph, tap: r.tap, value: r.m + com.m, unit: 'mΩ', temp: c.dcr,
            norm: r.n + com.n, normT: D.dcr.refT, note: '= SER + COM' }));
        }
      });
      // Cách điện & tgδ cuộn dây (tgδ, C: bảng có nhiệt độ đo riêng thì theo đó, như Factory.tgdT)
      const tTgd = c.tgd ?? c.ins;
      Object.entries(D.ins).forEach(([cfgK, params]) => {
        Object.entries(params).forEach(([p, vals]) => {
          const x = toNum(vals[s]);
          if (p === 'kht' || p === 'pi') put(mainRef, 'IR', p.toUpperCase(), { config: cfgK, value: x, temp: c.ins });
          // quy về 20 °C như số liệu hiện trường để so cùng nhiệt độ
          else if (p === 'r60') put(mainRef, 'IR', 'R60', { config: cfgK, value: x, unit: 'MΩ', temp: c.ins, norm: ok(x) && ok(c.ins) ? QD.convIR(x, c.ins, 20).val : NaN, normT: 20,
            note: cfgK === 'CORE' ? 'Core - Clamp + Tank' : 'Clamp - Core + Tank' });
          else if (p === 'c') put(mainRef, 'WTGD', 'C', { config: cfgK, value: x, unit: 'pF', temp: tTgd });
          else if (p === 'tgd') put(mainRef, 'WTGD', 'TGD', { config: cfgK, value: x, unit: '%', temp: tTgd, norm: ok(x) && ok(tTgd) ? QD.convTgd(x, tTgd, 20).val : NaN, normT: 20 });
        });
      });
      // Sứ — mỗi sứ là một thiết bị con theo số chế tạo
      D.bushings.filter(b => mine(b.mba)).forEach(b => {
        const k = refKey('SU', b.serial);
        const spec = FX.bushingSpec(b.terminal);
        refs.set(k, { key: k, class_code: 'SU', serial_no: b.serial, parent: mainRef, position: b.terminal, phase: b.phase || u.phase,
          rated: spec ? { ur: spec.ur, ac_kv: spec.ac, li_kv: spec.li, insulation: spec.type, c1_nameplate_pf: b.c1np, tgd1_nameplate_pct: b.tdnp } : { c1_nameplate_pf: b.c1np, tgd1_nameplate_pct: b.tdnp } });
        const fc = ok(b.t) ? QD.ripFc(b.t) : NaN;
        put(k, 'BUSHING', 'C1', { config: b.terminal, phase: u.threePhase ? b.phase : '', value: b.c1, unit: 'pF', temp: b.t, norm: ok(fc) ? b.c1 * (1 - (b.t - 20) * 0.0004) : NaN, normT: 20 });
        put(k, 'BUSHING', 'TGD1', { config: b.terminal, value: b.td, unit: '%', temp: b.t, norm: ok(fc) ? b.td / fc : NaN, normT: 20, note: 'Quy đổi 20 °C theo fc sứ RIP' });
        put(k, 'BUSHING', 'C1_NP', { config: b.terminal, value: b.c1np, unit: 'pF', note: 'Nhãn sứ' });
        put(k, 'BUSHING', 'TGD1_NP', { config: b.terminal, value: b.tdnp, unit: '%', note: 'Nhãn sứ' });
      });
      // Biến dòng chân sứ
      D.bct.filter(b => mine(b.mba)).forEach(b => {
        const pos = String(b.position || '');
        const side = b.side || (/HV|Cao/i.test(pos) ? 'HV' : /LV|Hạ/i.test(pos) ? 'LV' : 'MV');
        const phase = /\(N\)|Trung tính/i.test(pos) ? 'N' : b.phase || u.phase;
        const cfgK = `${side}/${b.terminalLabel}`;
        put(mainRef, 'BCT_RATIO', 'ERR', { config: cfgK, phase, value: b.err, unit: '%', note: `${b.ratioText} – ${pos}` });
        // tỷ số thực từ sai số XX theo IEC 61869-2: ε = (Kđm / K − 1) × 100 → K = Kđm / (1 + ε / 100)
        if (ok(b.err) && b.ratio) put(mainRef, 'BCT_RATIO', 'RATIO', { config: cfgK, phase, value: +(b.ratio / (1 + b.err / 100)).toFixed(4) });
        put(mainRef, 'BCT_DCR', 'R', { config: cfgK, phase, value: null, unit: 'Ω', norm: b.r75, normT: 75 });
      });
      out.push({
        serial: s, mainRef, refs: [...refs.values()], rows: dedupe(rows),
        session: { kind: 'FAT', test_date: D.reportDate || null, source: 'factory_import', source_file: D.fileName, reason: 'Thí nghiệm xuất xưởng (Test report)',
          conclusion: (D.overview.find(o => /Kết luận/i.test(o.label)) || { vals: {} }).vals[s] || null },
      });
    });
    return out;
  }

  function dedupe(rows) {
    const seen = new Map();
    rows.forEach(r => seen.set([r.eq, r.item, r.param, r.config, r.phase, r.tap].join('\u0001'), r));
    return [...seen.values()];
  }

  window.MbaRows = { fieldRows, factorySessions, IR_CFG, DCR_CFG, RATIO_CFG };
})();
