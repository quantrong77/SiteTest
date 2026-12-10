// Máy cắt SF6 (MC) — đánh giá theo QĐ 1901 Điều 12 (Bảng 19 mục II, tiêu chí sau Bảng 19, Bảng 20).
// Kết quả MC đánh giá theo NSX; QĐ 1901 chỉ nêu ngưỡng khi NSX không quy định: R cách điện sơ cấp ≥1000 MΩ, mạch điều khiển
// ≥2 MΩ, độ không đồng thời (Bảng 20), R tiếp xúc giữa các pha ≤50 %, tiếp điểm phụ ≤50 Ω / ≤1 Ω, khí SF6, thao tác ở
// điện áp thấp. Thời gian đóng/cắt, R tiếp xúc tối đa, R cuộn đóng/cắt, thời gian tích năng: theo NSX — giới hạn nhập riêng
// cho thiết bị (cfg.mk) → tiêu chuẩn theo hãng (maker_criteria) → không có thì chỉ ghi nhận (không tự đặt ngưỡng).
(function () {
  'use strict';

  const { worst, toNum, ok, fmt, sgn, devPct, findGrid } = Common;
  const REF = {
    mc: 'QĐ 1901 Điều 12 Bảng 19 mục II',
    ir: 'QĐ 1901 Điều 12 (sơ cấp – đất ≥1000 MΩ; mạch điều khiển ≥2 MΩ)',
    op: 'QĐ 1901 Điều 12 (đóng 85 % Uđm; cắt 70 % Uđm nguồn DC, 85 % nguồn AC — khi NSX không quy định)',
    sync: 'QĐ 1901 Điều 12 Bảng 20',
    rc: 'QĐ 1901 Điều 12 (R tiếp xúc tiếp điểm chính theo NSX; không có: giữa các pha lệch ≤50 %)',
    aux: 'QĐ 1901 Điều 12 (tiếp điểm phụ ≤50 Ω loại 2–10 A; ≤1 Ω loại 200 mA)',
    sf6: 'QĐ 1901 Điều 12 (khí SF6 theo NSX; không có: độ ẩm, độ tinh khiết, SO2)',
    nsx: 'QĐ 1901 Điều 12 (theo quy định của nhà sản xuất)',
    hv: 'QĐ 1901 Điều 12 Bảng 21 (MC ≤35 kV; chỉ khi thay mới buồng dập hồ quang, thanh cách điện)',
  };
  // Giới hạn NSX: khóa cfg.mk ↔ khóa maker_criteria
  const MK = {
    toMin: 'T_OPEN_MIN', toMax: 'T_OPEN_MAX', tcMin: 'T_CLOSE_MIN', tcMax: 'T_CLOSE_MAX', rcMax: 'RC_MAX',
    coilMin: 'COIL_R_MIN', coilMax: 'COIL_R_MAX', motorTMax: 'MOTOR_T_MAX', pAlarm: 'SF6_P_ALARM',
  };
  const kvOf = s => { const m = /(\d+(?:[.,]\d+)?)/.exec(String(s || '')); return m ? +m[1].replace(',', '.') : NaN; };
  // Các số trong một ô ("0,3/0,3/0,5", "A1:28,2 A2:27") → [0.3, 0.3, 0.5]
  const numsIn = s => (String(s || '').replace(/[A-C]\d\s*:/gi, ' ').match(/-?\d+(?:[.,]\d+)?/g) || []).map(x => +x.replace(',', '.'));
  const spread = xs => (xs.length > 1 ? Math.max(...xs) - Math.min(...xs) : NaN);

  // Giới hạn NSX của thiết bị: { min, max, src } theo cặp khóa; không có → null
  function makerLimit(cfg, v, keyMin, keyMax) {
    const own = cfg.mk || {};
    const eq = { maker: String(v['meta.manuf'] || ''), model: String(v['meta.type'] || ''), kv: kvOf(v['meta.voltage']) };
    const pick = k => {
      if (!k) return null;
      const x = toNum(own[k]);
      if (ok(x)) return { value: x, src: 'NSX, nhập cho thiết bị' };
      const m = typeof MakerCriteria !== 'undefined' ? MakerCriteria.find('MC', MK[k], eq) : null;
      return m ? { value: m.value, src: `tiêu chuẩn theo hãng: ${m.label}` } : null;
    };
    const lo = pick(keyMin), hi = pick(keyMax);
    if (!lo && !hi) return null;
    return { min: lo ? lo.value : NaN, max: hi ? hi.value : NaN, src: (hi || lo).src };
  }
  const rangeText = (lim, unit, d) => `${ok(lim.min) ? `≥ ${fmt(lim.min, d)}` : ''}${ok(lim.min) && ok(lim.max) ? '; ' : ''}${ok(lim.max) ? `≤ ${fmt(lim.max, d)}` : ''} ${unit} (${lim.src})`;
  const inRange = (x, lim) => (!ok(lim.min) || x >= lim.min - 1e-9) && (!ok(lim.max) || x <= lim.max + 1e-9);

  // Độ không đồng thời tự tính từ bảng thời gian (cắt cuộn 1, cắt cuộn 2, đóng, tiếp điểm điện trở đóng trước — cột pir là
  // thời điểm tiếp điểm PIR chạm tính từ lệnh đóng, như TM1800): trong pha = max − min các chỗ cắt của pha; giữa các pha =
  // max − min của mọi chỗ cắt (MC 1 chỗ cắt: chênh lệch giữa 3 pha). Chỉ tính khi đủ số liệu (đủ chỗ cắt / đủ 3 pha).
  // Trả { in: {o1: {A: x}}, ph: {o1: x}, at: {'in.o1.A' | 'ph.o1': { max, min, hi, lo }} } — hi / lo: tiếp điểm chậm / nhanh nhất
  function syncAuto(v, schema) {
    const out = { in: {}, ph: {}, at: {} };
    const g = findGrid(schema, 'mc.t');
    const lbl = r => (schema.breaks > 1 ? `${r.ph}${r.b}` : `pha ${r.ph}`);
    const ext = pts => {
      const hi = pts.reduce((a, b) => (b.x > a.x ? b : a)), lo = pts.reduce((a, b) => (b.x < a.x ? b : a));
      return { max: hi.x, min: lo.x, hi: hi.at, lo: lo.at };
    };
    ['o1', 'o2', 'c', 'pir'].forEach(k => {
      if (!g.cols.some(c => c.k === k)) return;
      const all = [];
      out.in[k] = {};
      schema.phases.forEach(ph => {
        const pts = g.rows.filter(r => r.ph === ph).map(r => ({ x: toNum(v[`mc.t.${r.k}.${k}`]), at: lbl(r) })).filter(p => ok(p.x));
        all.push(...pts);
        if (schema.breaks > 1 && pts.length === schema.breaks) { out.in[k][ph] = spread(pts.map(p => p.x)); out.at[`in.${k}.${ph}`] = ext(pts); }
      });
      const nAll = g.rows.length;
      if (all.length === nAll && nAll > 1) { out.ph[k] = spread(all.map(p => p.x)); out.at[`ph.${k}`] = ext(all); }
    });
    return out;
  }

  function evaluate(state, FX, schema, opts) {
    opts = opts || {};
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg, L = Criteria.limits(), R = REF;
    const PH = schema.phases;
    const calc = {}, findings = [], notes = {}, xx = {};
    const val = k => toNum(v[k]);
    const txt = k => (v[k] === undefined || v[k] === null ? '' : String(v[k]).trim());
    const add = f => findings.push(Object.assign({ status: 'info' }, f));
    const reason = txt('meta.reason') || 'Sau lắp đặt';
    const isNew = /^\s*sau\s+lắp\s+đặt|sửa\s+chữa|đại\s+tu/i.test(reason);
    const serialOf = ph => txt(ph === 'A' ? 'meta.serial' : `meta.serial${ph}`) || txt('meta.serial') || '—';
    const gtVal = k => { const gt = /^\s*>/.test(txt(k)); return { gt, m: gt ? toNum(txt(k).replace(/^\s*>\s*/, '')) : val(k) }; };
    const selEval = (sec, item, kText, kEval, limit, basis) => {
      if (!txt(kText) && !txt(kEval)) return;
      const e = txt(kEval);
      add({ sec, item, meas: txt(kText) || '—', status: e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing', limit, basis, note: e ? '' : 'Chưa chọn kết luận', keys: [kEval] });
    };

    // 1. Kiểm tra sơ bộ và thao tác
    selEval('visual', 'Kiểm tra bên ngoài', 'visual.text', 'visual.eval', 'Không nứt vỡ sứ, không rò khí, chỉ thị đúng', R.mc);
    const ac = txt('op.src') === 'AC';
    findGrid(schema, 'mc.op').rows.forEach(r => {
      const kE = `mc.op.${r.k}.eval`, kU = `mc.op.${r.k}.u`, e = txt(kE), u = numsIn(txt(kU))[0];
      if (!e && !txt(kU)) return;
      const lim = r.k === 'close' ? L.MC_OP_CLOSE : r.k === 'open' ? (ac ? L.MC_OP_CLOSE : L.MC_OP_OPEN) : NaN;
      const high = ok(u) && ok(lim) && u > lim + 1e-9;
      add({ sec: 'visual', item: r.label.replace(/ ở điện áp thấp$/, ''), meas: `${e || '—'}${ok(u) ? ` ở ${fmt(u, 0)} % UĐK` : ''}`,
        limit: ok(lim) ? `Thao tác 3 lần ở ≤ ${fmt(lim, 0)} % UĐK${r.k === 'open' ? (ac ? ' (nguồn AC)' : ' (nguồn DC)') : ''}, theo NSX nếu có` : 'Thao tác đóng mở bằng tay 3 lần',
        status: e === 'Không đạt' ? 'fail' : !e ? 'missing' : high ? 'warn' : 'pass', basis: r.k === 'man' ? R.mc : R.op,
        note: !e ? 'Chưa chọn kết luận' : high ? `Thử ở mức cao hơn ${fmt(lim, 0)} % UĐK: kiểm tra mức điện áp NSX quy định.` : '', keys: [kE] });
    });

    // 2. Điện trở cách điện
    const tIR = val('ir.t');
    findGrid(schema, 'mc.ir').rows.forEach(r => PH.forEach(ph => {
      const k = `mc.ir.${r.k}.${ph}`, { gt, m } = gtVal(k);
      if (!ok(m)) return;
      const u = txt(`mc.ir.${r.k}.u`) || r.u;
      const meas = `${gt ? '> ' : ''}${fmt(m, 0)} MΩ (${u} V)${ok(tIR) ? ` @${fmt(tIR, 0)} °C` : ''}`;
      if (r.k === 'main' || r.ctrl) {
        const min = r.k === 'main' ? L.MC_IR_MAIN_MIN : L.MC_IR_CTRL_MIN;
        add({ sec: 'ir', item: r.k === 'main' ? 'R cách điện sơ cấp – đất' : `R cách điện ${r.label.toLowerCase()}`, loc: `Pha ${ph} – ${serialOf(ph)}`, meas,
          limit: `≥ ${fmt(min, 0)} MΩ`, status: m >= min ? 'pass' : 'fail', basis: R.ir, keys: [k] });
      } else {
        add({ sec: 'ir', item: 'R cách điện giữa các tiếp điểm khi MC cắt', loc: `Pha ${ph}${schema.breaks > 1 ? ` – chỗ cắt ${r.b}` : ''} – ${serialOf(ph)}`, meas,
          limit: 'Ghi nhận (QĐ 1901 chỉ nêu ngưỡng sơ cấp – đất; theo NSX)', status: 'info', basis: R.ir, keys: [k] });
      }
    }));

    // 3. R một chiều cuộn đóng/cắt: theo NSX; chênh lệch giữa các pha chỉ ghi nhận
    const coilG = findGrid(schema, 'mc.coil');
    const coilLim = makerLimit(cfg, v, 'coilMin', 'coilMax');
    const tC = val('coil.t');
    coilG.rows.forEach(r => coilG.cols.forEach(c => {
      const k = `mc.coil.${r.k}.${c.k}`, m = val(k);
      if (!ok(m)) return;
      add({ sec: 'coil', item: `R một chiều ${r.label.toLowerCase()}`, loc: c.k === 'ABC' ? 'Bộ truyền động chung' : `Pha ${c.k} – ${serialOf(c.k)}`,
        meas: `${fmt(m, 2)} Ω${ok(tC) ? ` @${fmt(tC, 0)} °C` : ''}`, limit: coilLim ? rangeText(coilLim, 'Ω', 1) : 'Theo NSX (chưa nhập giới hạn)',
        status: coilLim ? (inRange(m, coilLim) ? 'pass' : 'fail') : 'info', basis: R.nsx, keys: [k] });
    }));
    if (coilG.cols.length > 1) coilG.rows.forEach(r => {
      const sp = QD.phaseSpread(coilG.cols.map(c => val(`mc.coil.${r.k}.${c.k}`)));
      if (sp !== null) add({ sec: 'coil', item: 'Chênh lệch R cuộn giữa các pha', loc: r.label, meas: `${fmt(sp, 2)} %`, limit: 'Ghi nhận (QĐ 1901 không nêu ngưỡng)', status: 'info', basis: R.nsx });
    });

    // 4. Động cơ tích năng: theo NSX (thời gian tích năng so với giới hạn NSX nếu có)
    const motG = findGrid(schema, 'mc.motor');
    const tLim = makerLimit(cfg, v, null, 'motorTMax');
    motG.rows.forEach(r => motG.cols.forEach(c => {
      const k = `mc.motor.${r.k}.${c.k}`, m = val(k);
      if (!ok(m)) return;
      const useLim = r.k === 't' && tLim;
      add({ sec: 'motor', item: r.label.replace(/ \(.*\)$/, ''), loc: c.k === 'ABC' ? 'Bộ truyền động chung' : `Pha ${c.k}`, meas: `${fmt(m, 2)} ${r.unit}`,
        limit: useLim ? rangeText(tLim, 's', 1) : 'Theo NSX', status: useLim ? (inRange(m, tLim) ? 'pass' : 'fail') : 'info', basis: R.nsx, keys: [k] });
    }));

    // 5. Thời gian và R tiếp xúc
    const tg = findGrid(schema, 'mc.t');
    const where = r => `Pha ${r.ph}${schema.breaks > 1 ? ` – chỗ cắt ${r.b}` : ''}`;
    const LIMS = { o1: makerLimit(cfg, v, 'toMin', 'toMax'), o2: makerLimit(cfg, v, 'toMin', 'toMax'), c: makerLimit(cfg, v, 'tcMin', 'tcMax'), rc: makerLimit(cfg, v, null, 'rcMax') };
    const NAMES = { rc: ['R tiếp xúc tiếp điểm chính', 'µΩ', 1], o1: [schema.trips === 2 ? 'Thời gian cắt cuộn 1' : 'Thời gian cắt', 'ms', 1], o2: ['Thời gian cắt cuộn 2', 'ms', 1],
      c: ['Thời gian đóng', 'ms', 1], pir: ['Thời gian tham gia điện trở đóng trước', 'ms', 1], co: ['Thời gian tiếp xúc chu trình CO', 'ms', 1], dead: ['Thời gian ngừng tiếp xúc O–0,3 s–CO', 'ms', 1] };
    tg.rows.forEach(r => tg.cols.forEach(c => {
      const k = `mc.t.${r.k}.${c.k}`, m = val(k);
      if (!ok(m)) return;
      const [name, unit, d] = NAMES[c.k], lim = LIMS[c.k];
      add({ sec: 'timing', item: name, loc: `${where(r)} – ${serialOf(r.ph)}`, meas: `${fmt(m, d)} ${unit}`,
        limit: lim ? rangeText(lim, unit, d) : 'Theo NSX (chưa nhập giới hạn)', status: lim ? (inRange(m, lim) ? 'pass' : 'fail') : 'info', basis: R.nsx, keys: [k] });
    }));
    // R tiếp xúc: cùng chỗ cắt, lệch giữa các pha = (Rmax − Rmin) / Rmin × 100 ≤ 50 %
    for (let b = 1; b <= schema.breaks; b++) {
      const xs = PH.map(ph => val(`mc.t.${ph}${b}.rc`));
      if (xs.filter(ok).length < 2) continue;
      const g = xs.filter(ok), mn = Math.min(...g), d = mn > 0 ? (Math.max(...g) - mn) / mn * 100 : NaN;
      if (!ok(d)) continue;
      calc[`mc.t.rcdev${b}`] = fmt(d, 1);
      add({ sec: 'timing', item: 'R tiếp xúc — lệch giữa các pha', loc: schema.breaks > 1 ? `Chỗ cắt ${b}` : '', meas: `${fmt(d, 1)} %`,
        ref: `Rmin ${fmt(mn, 1)} µΩ, Rmax ${fmt(Math.max(...g), 1)} µΩ`, limit: `(Rmax − Rmin) / Rmin ≤ ${fmt(L.MC_RC_PHASE, 0)} %`,
        status: d <= L.MC_RC_PHASE + 1e-9 ? 'pass' : 'fail', basis: R.rc, keys: PH.map(ph => `mc.t.${ph}${b}.rc`) });
    }
    // Độ không đồng thời (Bảng 20): ô nhập tay ưu tiên, trống → tự tính từ bảng thời gian
    const au = syncAuto(v, schema);
    const SYNC = {
      o: { inL: L.MC_SYNC_O_IN, phL: L.MC_SYNC_O_PH, name: 'cắt' },
      c: { inL: L.MC_SYNC_C_IN, phL: L.MC_SYNC_C_PH, name: 'đóng' },
      pir: { inL: L.MC_SYNC_PIR_IN, phL: L.MC_SYNC_PIR_PH, name: 'tiếp điểm điện trở đóng trước' },
    };
    // ref: tiếp điểm chậm nhất − nhanh nhất (khi tự tính) để đối chiếu
    const extText = e => (e ? `chậm nhất ${e.hi} ${fmt(e.max, 1)} ms − nhanh nhất ${e.lo} ${fmt(e.min, 1)} ms` : '');
    const syncFind = (key, x, lim, item, loc, fromAuto, e) => add({ sec: 'timing', item, loc, meas: `${fmt(x, 2)} ms${fromAuto ? ' (tự tính)' : ''}`,
      ref: fromAuto ? extText(e) : '', limit: `≤ ${fmt(lim, 1)} ms`, status: x <= lim + 1e-9 ? 'pass' : 'fail', basis: R.sync, keys: [key] });
    const sIn = findGrid(schema, 'mc.syncp');
    if (sIn) sIn.rows.forEach(r => PH.forEach(ph => {
      const k = `mc.syncp.${r.k}.${ph}`, a = (au.in[r.k] || {})[ph];
      if (ok(a)) calc[k] = fmt(a, 2);
      const m = ok(val(k)) ? val(k) : a;
      if (!ok(m)) return;
      const S = SYNC[r.kind];
      syncFind(k, m, S.inL, `Không đồng thời trong pha — ${S.name}${r.kind === 'o' && schema.trips === 2 ? ` (${r.label.toLowerCase()})` : ''}`, `Pha ${ph}`, !ok(val(k)), au.at[`in.${r.k}.${ph}`]);
    }));
    findGrid(schema, 'mc.synca').rows.forEach(r => {
      const k = `mc.synca.${r.k}.v`, a = au.ph[r.k];
      if (ok(a)) calc[k] = fmt(a, 2);
      const m = ok(val(k)) ? val(k) : a;
      if (!ok(m)) return;
      const S = SYNC[r.kind];
      syncFind(k, m, S.phL, `Không đồng thời giữa các pha — ${S.name}${r.kind === 'o' && schema.trips === 2 ? ` (${r.label.toLowerCase()})` : ''}`, '', !ok(val(k)), au.at[`ph.${r.k}`]);
    });

    // 6. Tiếp điểm phụ: giá trị lớn nhất trong ô so với giới hạn theo loại
    const auxB = cfg.auxType === 'B';
    const auxMax = auxB ? L.MC_AUX_R_B : L.MC_AUX_R_A;
    findGrid(schema, 'mc.aux').rows.forEach(r => {
      const k = `mc.aux.${r.k}.r`, xs = numsIn(txt(k));
      if (!xs.length) return;
      const m = Math.max(...xs);
      add({ sec: 'aux', item: 'R tiếp xúc tiếp điểm phụ', loc: `${txt(`mc.aux.${r.k}.clamp`) || `Dòng ${r.label}`}${txt(`mc.aux.${r.k}.ab`) ? ` (${txt(`mc.aux.${r.k}.ab`)})` : ''}`,
        meas: `${xs.map(x => fmt(x, 2)).join(' / ')} Ω`, limit: `≤ ${fmt(auxMax, 0)} Ω (${auxB ? 'loại 200 mA' : 'loại 2–10 A'})`, status: m <= auxMax + 1e-9 ? 'pass' : 'fail', basis: R.aux, keys: [k] });
    });

    // 7. Khí SF6
    const pLim = makerLimit(cfg, v, 'pAlarm', null);
    const purMin = isNew ? L.MC_SF6_PUR_NEW : L.MC_SF6_PUR_OPER, so2Max = isNew ? L.MC_SO2_NEW : L.MC_SO2_OPER;
    const tag = isNew ? 'MC mới' : 'MC đã qua vận hành';
    PH.forEach(ph => {
      const k = row => `mc.sf6.${row}.${ph}`, m = row => val(k(row)), loc = `Pha ${ph} – ${serialOf(ph)}`;
      if (ok(m('p'))) add({ sec: 'sf6', item: 'Áp lực khí SF6', loc, meas: `${fmt(m('p'), 2)} bar`,
        limit: pLim ? `> ${fmt(pLim.min, 2)} bar — áp lực cảnh báo (${pLim.src})` : 'Trong vùng làm việc theo NSX', status: pLim ? (m('p') > pLim.min ? 'pass' : 'fail') : 'info', basis: R.sf6, keys: [k('p')] });
      if (ok(m('ppm'))) add({ sec: 'sf6', item: 'Độ ẩm khí SF6', loc, meas: `${fmt(m('ppm'), 0)} ppmv`, limit: `< ${fmt(L.MC_SF6_PPM, 0)} ppmv`,
        status: m('ppm') < L.MC_SF6_PPM ? 'pass' : 'fail', basis: R.sf6, keys: [k('ppm')] });
      if (ok(m('dew'))) add({ sec: 'sf6', item: 'Nhiệt độ điểm sương khí SF6', loc, meas: `${fmt(m('dew'), 1)} °C`, limit: `≤ ${fmt(L.MC_SF6_DEW, 0)} °C (ở 20 °C, áp suất định mức)`,
        status: m('dew') <= L.MC_SF6_DEW + 1e-9 ? 'pass' : 'fail', basis: R.sf6, keys: [k('dew')] });
      if (ok(m('pur'))) add({ sec: 'sf6', item: 'Độ tinh khiết khí SF6', loc, meas: `${fmt(m('pur'), 2)} %`, limit: `> ${fmt(purMin, 1)} % (${tag})`,
        status: m('pur') > purMin ? 'pass' : 'fail', basis: R.sf6, keys: [k('pur')] });
      if (ok(m('so2'))) add({ sec: 'sf6', item: 'Khí phân rã SO2 (+ SOF2)', loc, meas: `${fmt(m('so2'), 2)} ppmv`, limit: `< ${fmt(so2Max, 0)} ppmv SO2 (${tag})`,
        status: m('so2') < so2Max ? 'pass' : 'fail', basis: R.sf6, note: 'Máy đo ghi tổng SO2 + SOF2: so với ngưỡng SO2 là đánh giá thiên về an toàn.', keys: [k('so2')] });
      if (ok(m('hf'))) add({ sec: 'sf6', item: 'Khí HF', loc, meas: `${fmt(m('hf'), 2)} ppmv`, limit: 'Ghi nhận (theo NSX)', status: 'info', basis: R.sf6, keys: [k('hf')] });
      ['lv1', 'lv2'].forEach((row, i) => {
        if (ok(m(row))) add({ sec: 'sf6', item: `Tiếp điểm áp lực khí cấp ${i + 1}`, loc, meas: `${fmt(m(row), 2)} bar`, limit: 'Theo giá trị chỉnh định của NSX', status: 'info', basis: R.sf6, keys: [k(row)] });
      });
    });

    // 8. Tụ phân áp: theo NSX — so với điện dung định mức khi có sai lệch cho phép
    const capG = findGrid(schema, 'mc.cap');
    if (capG) {
      const cn = val('cap.cn'), tol = val('cap.tol');
      capG.rows.forEach(r => PH.forEach(ph => {
        const k = `mc.cap.${r.k}.${ph}`, m = val(k);
        if (!ok(m)) return;
        const d = ok(cn) && cn > 0 ? devPct(m, cn) : NaN;
        add({ sec: 'cap', item: 'Điện dung tụ phân áp', loc: `Pha ${ph} – tụ ${r.b}`, meas: `${fmt(m, 2)} pF`, ref: ok(cn) ? `Định mức ${fmt(cn, 1)} pF` : '', dev: ok(d) ? `${sgn(d, 2)} %` : '',
          limit: ok(tol) ? `|lệch| ≤ ${fmt(tol, 1)} % định mức (NSX)` : 'Theo NSX (chưa nhập sai lệch cho phép)', status: ok(d) && ok(tol) ? (Math.abs(d) <= tol + 1e-9 ? 'pass' : 'fail') : 'info',
          basis: R.nsx, keys: [k] });
      }));
    }

    // 9. Cao áp xoay chiều (MC ≤35 kV, khi thay buồng dập hồ quang)
    if (txt('hv.text') || txt('hv.eval') || ok(val('hv.u'))) {
      const e = txt('hv.eval');
      add({ sec: 'hv', item: 'Thử điện áp xoay chiều tăng cao', meas: `${ok(val('hv.u')) ? `${fmt(val('hv.u'), 1)} kV / ${fmt(ok(val('hv.time')) ? val('hv.time') : 60, 0)} s` : ''}${txt('hv.text') ? ` — ${txt('hv.text')}` : ''}` || '—',
        limit: `Bảng 21${isNew ? '' : ' × 80 % (MC đã vận hành)'}; không phóng điện`, status: e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing', basis: R.hv,
        note: e ? '' : 'Chưa chọn kết luận', keys: ['hv.eval'] });
    }
    if (txt('hv.oeval') || ok(val('hv.ou'))) {
      const e = txt('hv.oeval');
      add({ sec: 'hv', item: 'Thử điện áp xoay chiều tăng cao', loc: 'Giữa 2 tiếp điểm ở trạng thái mở',
        meas: ok(val('hv.ou')) ? `${fmt(val('hv.ou'), 1)} kV / ${fmt(ok(val('hv.otime')) ? val('hv.otime') : 60, 0)} s` : '—',
        limit: `Bảng 21${isNew ? '' : ' × 80 % (MC đã vận hành)'}; không phóng điện`, status: e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing', basis: R.hv,
        note: e ? '' : 'Chưa chọn kết luận', keys: ['hv.oeval'] });
    }

    // 10. Bộ truyền động thủy lực / khí nén: theo NSX
    const hyd = findGrid(schema, 'mc.hyd');
    if (hyd) hyd.rows.forEach(r => hyd.cols.forEach(c => {
      const k = `mc.hyd.${r.k}.${c.k}`;
      if (!txt(k)) return;
      add({ sec: 'hyd', item: r.label, loc: c.k === 'ABC' ? 'Bộ truyền động chung' : `Pha ${c.k}`, meas: txt(k), limit: 'Theo NSX', status: 'info', basis: R.nsx, keys: [k] });
    }));

    // Tổng hợp theo hạng mục
    const sec = {};
    for (let i = findings.length - 1; i >= 0; i--) if (Report.isSkipped(state, findings[i].sec)) findings.splice(i, 1);
    schema.sections.forEach(s => { sec[s.id] = { status: null, counts: { pass: 0, warn: 0, fail: 0, missing: 0, info: 0 } }; });
    findings.forEach(f => { const S = sec[f.sec]; if (!S) return; S.counts[f.status]++; S.status = worst(S.status, f.status); });
    Object.values(sec).forEach(S => {
      S.text = !S.status ? '' : S.status === 'fail' ? 'Không đạt' : S.status === 'warn' ? 'Cần xem xét' : S.status === 'missing' ? 'Thiếu dữ liệu' : 'Đạt';
    });
    schema.sections.forEach(s => { if (Report.isSkipped(state, s.id)) Object.assign(sec[s.id], { skipped: true, text: 'Không thực hiện' }); });
    return { calc, findings, sec, notes, xx };
  }

  function autoConclusion(res, schema) {
    const by = st => schema.sections.filter(s => res.sec[s.id] && res.sec[s.id].status === st).map(s => `${s.no}. ${s.title}`);
    const failed = by('fail'), warned = by('warn'), missing = by('missing');
    if (!schema.sections.some(s => res.sec[s.id] && res.sec[s.id].status)) return '';
    const parts = [];
    if (failed.length) parts.push(`Hạng mục chưa đạt: ${failed.join('; ')}. Đề nghị kiểm tra, thí nghiệm bổ sung và báo cáo người có thẩm quyền xem xét trước khi đóng điện.`);
    if (warned.length) parts.push(`Hạng mục cần theo dõi/xem xét: ${warned.join('; ')}.`);
    if (missing.length) parts.push(`Hạng mục còn thiếu dữ liệu đánh giá: ${missing.join('; ')}.`);
    if (!failed.length && !warned.length && !missing.length) parts.push('Các hạng mục đã kiểm định, thí nghiệm đạt tiêu chuẩn theo QĐ 1901/QĐ-EVNNPT.');
    const nsx = res.findings.some(f => f.status === 'info' && /Theo NSX \(chưa nhập/.test(f.limit || ''));
    if (nsx) parts.push('Thời gian đóng/cắt, R tiếp xúc, R cuộn đóng/cắt: chưa có giới hạn của NSX, chỉ ghi nhận.');
    const own = Criteria.changedText('MC');
    if (own) parts.push(own);
    return parts.join(' ');
  }

  window.McEvaluate = { evaluate, autoConclusion, syncAuto, numsIn, makerLimit, kvOf, MK, REF };
})();
