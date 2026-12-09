// Kháng điện dầu (KH) — đánh giá theo QĐ 1901 Điều 9 Bảng 3 và Chương VII: Điều 57–63 áp dụng tương tự Điều 28 (độ ẩm),
// 29 (cách điện, Kht, PI), 30 (tgδ cuộn dây), 31 (R một chiều), 38 (sứ), 39 (TI chân sứ) của MBA. Ngưỡng riêng của kháng:
// lõi từ / gông từ (Bảng 3 ghi chú a) và trở kháng (ghi chú c). Phép quy đổi, so sánh dùng hàm chung (QD, TestItems, BushingK,
// CtCore); không gọi mô-đun đánh giá MBA (gắn với mẫu MBA).
(function () {
  'use strict';

  const { worst, toNum, ok, fmt, sgn, devPct, findGrid } = Common;
  const REF = {
    kh: 'QĐ 1901 Điều 9 Bảng 3',
    ir: 'QĐ 1901 Điều 58 (như Điều 29; Bảng 4, Bảng 5)',
    pi: 'QĐ 1901 Điều 58 (như Điều 29); Bảng 3 ghi chú d — IEEE C57.152',
    core: 'QĐ 1901 Điều 9 Bảng 3 ghi chú a',
    bushing: 'QĐ 1901 Điều 62 (như Điều 38; Bảng 52)',
    wtgd: 'QĐ 1901 Điều 59 (như Điều 30; Bảng 7)',
    dcr: 'QĐ 1901 Điều 60 (như Điều 31)',
    imp: 'QĐ 1901 Điều 9 Bảng 3 ghi chú c',
    moisture: 'QĐ 1901 Điều 57 (như Điều 28)',
    bct: 'QĐ 1901 Điều 63 (như Điều 39)',
  };
  const isoToVn = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(d || '?'); };
  // Tỷ số định mức BCT ghi "2000/1", "2000:1", "2000" → số; không đọc được → NaN
  function ratioOf(text) {
    const s = String(text || '').replace(/\s/g, '').replace(/,/g, '.');
    const m = /^(\d+(?:\.\d+)?)(?:[/:](\d+(?:\.\d+)?))?A?$/i.exec(s);
    if (!m) return NaN;
    const b = m[2] ? +m[2] : 1;
    return b > 0 ? +m[1] / b : NaN;
  }
  // Cách quy đổi tgδ sứ: bảng QĐ 1901 (mặc định), bảng theo hãng, hoặc nhập K. Kháng không dùng HD Hitachi.
  function bushingMode(text) {
    if (typeof BushingK === 'undefined') return { kind: 'manual' };
    const m = BushingK.resolve(text || BushingK.MODE_1901);
    return m.kind === 'hitachi' ? BushingK.resolve(BushingK.MODE_1901) : m;
  }

  function evaluate(state, FX, schema, opts) {
    opts = opts || {};
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg, L = Criteria.limits(), R = REF;
    const PH = schema.phases || KhSchema.phasesOf(cfg), COLS = schema.cols || KhSchema.colsOf(cfg), unit = schema.unit || '';
    const calc = {}, findings = [], notes = {}, xx = {};
    const val = k => toNum(v[k]);
    const txt = k => (v[k] === undefined || v[k] === null ? '' : String(v[k]).trim());
    const add = f => findings.push(Object.assign({ status: 'info' }, f));
    const reason = txt('meta.reason') || 'Sau lắp đặt';
    const isNew = /^\s*sau\s+lắp\s+đặt|sửa\s+chữa|đại\s+tu/i.test(reason);
    const serial = txt('meta.serial') || '—';
    const where = unit ? `Máy pha ${unit} – ${serial}` : `Máy 3 pha – ${serial}`;
    const gtVal = k => { const gt = /^\s*>/.test(txt(k)); return { gt, m: gt ? toNum(txt(k).replace(/^\s*>\s*/, '')) : val(k) }; };

    // 1. Kiểm tra bên ngoài
    if (txt('visual.text') || txt('visual.eval')) {
      const e = txt('visual.eval');
      add({ sec: 'visual', item: 'Kiểm tra bên ngoài', loc: where, meas: txt('visual.text') || '—', status: e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing',
        limit: 'Không rò rỉ dầu, sứ không nứt vỡ, tiếp địa chắc chắn', basis: R.kh, note: e ? '' : 'Chưa chọn kết luận', keys: ['visual.eval'] });
    }

    // 2. Cách điện cuộn dây: R60 quy về 20 °C (Bảng 4) so Bảng 5; so với xuất xưởng giảm ≤30 %; Kht, PI
    const tIR = val('ir.t');
    const p = 'kh.ir.w', q = 'kh.ir20.w';
    const r15 = val(`${p}.r15`), r60 = gtVal(`${p}.r60`).m, r600 = val(`${p}.r600`);
    if (ok(r15) && ok(r60) && r15) calc[`${p}.kht`] = fmt(r60 / r15, 3);
    if (ok(r600) && ok(r60) && r60) calc[`${p}.pi`] = fmt(r600 / r60, 3);
    let k1 = null;
    if (ok(tIR)) ['r15', 'r60', 'r600'].forEach(x => { const m = gtVal(`${p}.${x}`).m; if (ok(m)) { const cv = QD.convIR(m, tIR, 20); calc[`${q}.${x}`] = fmt(cv.val, 1); k1 = cv; } });
    calc[`${q}.kht`] = txt(`${p}.kht`) || calc[`${p}.kht`] || '';
    calc[`${q}.pi`] = txt(`${p}.pi`) || calc[`${p}.pi`] || '';
    calc[`${q}.u`] = txt(`${p}.u`);
    // hệ số ghi vào BBTN: R20 = R × K (đo trên 20 °C) — mẫu của đơn vị ghi K = R20 / R
    if (k1) calc['ir.k'] = fmt(tIR >= 20 ? k1.k : 1 / k1.k, 3);
    const obj = KhSchema.objText(cfg);
    if (ok(r60)) {
      if (ok(tIR)) {
        const min = QD.irMin(20), cv = QD.convIR(r60, tIR, 20);
        add({ sec: 'ir', item: `R60 ${obj}`, loc: where, meas: `${fmt(r60, 0)} MΩ @${fmt(tIR, 1)} °C`, conv: `${fmt(cv.val, 0)} MΩ @20 °C (${tIR >= 20 ? '×' : '÷'} K1 = ${fmt(cv.k, 3)})`,
          ref: `${fmt(min, 0)} MΩ (Bảng 5 @20 °C)`, limit: `R60@20 ≥ ${fmt(min, 0)} MΩ`, status: cv.val >= min ? 'pass' : 'fail', basis: R.ir,
          note: `K1 theo Bảng 4 với ∆t = ${cv.dt} °C (${cv.expr}).` + (tIR < 10 || tIR > 40 ? ' Khuyến cáo đo khi nhiệt độ dầu 10–40 °C.' : ''), keys: [`${p}.r60`] });
      } else add({ sec: 'ir', item: `R60 ${obj}`, loc: where, meas: `${fmt(r60, 0)} MΩ`, status: 'missing', basis: R.ir, note: 'Thiếu nhiệt độ đo → chưa quy đổi về 20 °C', keys: ['ir.t'] });
      const fR = val('ir.r60xx'), fT = val('ir.txx');
      if (ok(fR) && fR > 0) {
        const cur = ok(tIR) ? QD.convIR(r60, tIR, 20).val : r60, ref = ok(fT) && ok(tIR) ? QD.convIR(fR, fT, 20).val : fR, d = devPct(cur, ref);
        add({ sec: 'ir', item: 'R60 so với xuất xưởng / khởi đầu', loc: where, meas: `${fmt(cur, 0)} MΩ${ok(tIR) ? ' @20 °C' : ''}`, ref: `${fmt(ref, 0)} MΩ${ok(fT) && ok(tIR) ? ' @20 °C' : ''}`,
          dev: `${sgn(d, 1)} %`, limit: `Giảm ≤ ${L.IR_DROP} %`, status: ok(d) && d < -L.IR_DROP ? 'warn' : 'pass', basis: R.ir,
          note: ok(d) && d < -L.IR_DROP ? 'Giảm quá 30 %: đo hệ số phân cực PI (Bảng 3 ghi chú d); việc đóng điện do người có thẩm quyền quyết định.' : '', keys: [`${p}.r60`] });
      }
    }
    const kht = ok(val(`${p}.kht`)) ? val(`${p}.kht`) : toNum(calc[`${p}.kht`]);
    if (ok(kht)) add({ sec: 'ir', item: 'Kht = R60/R15', loc: where, meas: fmt(kht, 2), limit: `≥ ${L.KHT_HEALTHY} (cách điện không ẩm: 1,3–2 ở 10–30 °C)`,
      status: kht >= L.KHT_HEALTHY ? 'pass' : 'warn', basis: R.ir, keys: [`${p}.kht`] });
    const pi = ok(val(`${p}.pi`)) ? val(`${p}.pi`) : toNum(calc[`${p}.pi`]);
    if (ok(pi)) { const c = QD.classifyPI(pi); add({ sec: 'ir', item: 'PI = R600/R60', loc: where, meas: fmt(pi, 2), limit: 'PI ≥ 1,25 (IEEE C57.152)', status: c.status, basis: R.pi, note: c.text, keys: [`${p}.pi`] }); }

    // 2b. Lõi từ, gông từ (khi có điểm nối đất đưa ra ngoài vỏ): >500 MΩ KH mới, >100 MΩ đã vận hành
    const coreG = findGrid(schema, 'kh.core');
    if (coreG) coreG.rows.forEach(r => {
      const k = `kh.core.${r.k}.r60`, { gt, m } = gtVal(k);
      if (!ok(m)) return;
      const lim = isNew ? L.CORE_NEW : L.CORE_OLD;
      add({ sec: 'core', item: `R cách điện ${r.label}`, loc: where, meas: `${gt ? '> ' : ''}${fmt(m, 0)} MΩ`, limit: `> ${lim} MΩ (${isNew ? 'KH mới' : 'KH đã vận hành'})`,
        status: m > lim ? 'pass' : 'fail', basis: R.core, note: 'Tiêu chí NSX ưu tiên nếu có.', keys: [k] });
    });

    // 3. Sứ đầu vào: tgδ quy về 20 °C (bảng K theo loại sứ / nhập K); Bảng 52; C1 ±5 % so với nhãn / xuất xưởng
    const btype = txt('b.btype') || 'OIP', mode = bushingMode(txt('b.kmode')), tB = val('b.t');
    const tbl = mode.kind === 'table' ? mode.table : null;
    let K = NaN, kWhy = '';
    if (tbl) { const lk = BushingK.lookup(tbl, btype, tB); K = lk.k; kWhy = lk.why || ''; if (ok(K)) calc['b.k'] = fmt(K, 3); } else K = val('b.k');
    const to20 = x => (!ok(K) || !ok(x) ? NaN : tbl ? BushingK.convert(tbl, x, K) : x * K);
    COLS.forEach(c => {
      const b = r => `kh.b.${r}.${c}`, b20 = r => `kh.b20.${r}.${c}`;
      ['type', 'manuf', 'serial'].forEach(r => { calc[b20(r)] = txt(b(r)); });
      ['c1', 'c2'].forEach(r => { if (ok(val(b(r)))) calc[b20(r)] = fmt(val(b(r)), 2); });
      ['tgd1', 'tgd2'].forEach(r => { const x = to20(val(b(r))); if (ok(x)) calc[b20(r)] = fmt(x, 3); });
      const tgd1 = val(b('tgd1')), c1 = val(b('c1')), bs = txt(b('serial'));
      const loc = `Sứ ${c}${bs ? ` [${bs}]` : ''} – ${serial}`;
      if (ok(tgd1)) {
        const td20 = to20(tgd1), lim52 = QD.BUSHING_TGD_NEW[btype], ref = val(b('tgd1n'));
        const st52 = ok(lim52) ? (tgd1 < lim52 ? 'pass' : 'fail') : null;
        const rise = devPct(ok(td20) ? td20 : tgd1, ref);
        const stRise = !isNew && ok(rise) ? (rise > L.BUSHING_TGD_RISE_FAIL ? 'fail' : rise >= L.BUSHING_TGD_RISE_WARN ? 'warn' : 'pass') : null;
        add({ sec: 'bushing', item: 'tgδ C1 sứ', loc, meas: `${fmt(tgd1, 3)} %${ok(tB) ? ` @${fmt(tB, 1)} °C` : ''}`, conv: ok(td20) ? `${fmt(td20, 3)} % @20 °C` : 'chưa quy đổi',
          ref: ok(ref) ? `${fmt(ref, 3)} % (nhãn / XX)` : '', dev: ok(rise) ? `${sgn(rise, 1)} %` : '',
          limit: `${ok(lim52) ? `Bảng 52 (${btype}) < ${fmt(lim52, 1)} %` : 'Theo NSX'}${isNew ? '' : '; vận hành: tăng ≤ 100 % (70–100 % đo thêm 15/400 Hz)'}`,
          status: worst(st52, stRise) || 'info', basis: R.bushing,
          note: [kWhy ? `Chưa quy đổi: ${kWhy}.` : '', tbl && ok(K) ? `K = ${fmt(K, 3)} theo ${tbl.name}.` : '', ok(tB) && (tB < 10 || tB > 40) ? 'Nhiệt độ ngoài 10–40 °C.' : ''].filter(Boolean).join(' '),
          keys: [b('tgd1')] });
      }
      if (ok(c1)) {
        const ref = val(b('c1n')), d = devPct(c1, ref);
        add({ sec: 'bushing', item: 'Điện dung C1 sứ', loc, meas: `${fmt(c1, 1)} pF`, ref: ok(ref) ? `${fmt(ref, 1)} pF (nhãn / XX)` : '', dev: ok(d) ? `${sgn(d, 2)} %` : '',
          limit: `±${fmt(L.BUSHING_C1_DEV, 0)} % so với nhãn / xuất xưởng`, status: ok(d) ? (Math.abs(d) <= L.BUSHING_C1_DEV ? 'pass' : 'fail') : 'info', basis: R.bushing,
          note: ok(d) ? '' : 'Chưa nhập C1 nhãn sứ / xuất xưởng → lưu làm giá trị khởi đầu', keys: [b('c1')] });
      }
      if (ok(val(b('tgd2'))) || ok(val(b('c2')))) add({ sec: 'bushing', item: 'tgδ/C2 sứ (ty sứ – vỏ)', loc,
        meas: `${ok(val(b('tgd2'))) ? fmt(val(b('tgd2')), 3) + ' %' : '—'}; ${ok(val(b('c2'))) ? fmt(val(b('c2')), 1) + ' pF' : '—'}`, status: 'info', basis: R.bushing,
        note: 'Theo NSX; số liệu C2, tgδ C2 để tham khảo, lưu làm giá trị tham chiếu vận hành', keys: [b('tgd2'), b('c2')] });
    });
    // điện áp / sơ đồ đo: bảng quy đổi chép theo hàng
    ['tgd1', 'tgd2'].forEach(r => ['u', 'd'].forEach(c => { calc[`kh.b20.${r}.${c}`] = txt(`kh.b.${r}.${c}`) || ((KhSchema.UD[r] || [])[c === 'u' ? 0 : 1] || ''); }));
    ['c1', 'c2'].forEach((r, i) => ['u', 'd'].forEach(c => { calc[`kh.b20.${r}.${c}`] = calc[`kh.b20.${['tgd1', 'tgd2'][i]}.${c}`]; }));

    // 4. tgδ cuộn dây: quy về 20 °C (K2, Bảng 7) ≤1 % coi là đạt; điện dung ±5 % so với giá trị khởi đầu
    const tW = val('wtgd.t'), tg = val('kh.wtgd.w.tgd'), C = val('kh.wtgd.w.c');
    if (ok(tg) && ok(tW)) { const cv = QD.convTgd(tg, tW, 20); calc['kh.wtgd20.w.tgd'] = fmt(cv.val, 3); calc['wtgd.k2'] = fmt(tW >= 20 ? cv.k : 1 / cv.k, 3); }
    if (ok(C)) calc['kh.wtgd20.w.c'] = fmt(C, 1);
    calc['kh.wtgd20.w.u'] = txt('kh.wtgd.w.u') || '10';
    calc['kh.wtgd20.w.d'] = txt('kh.wtgd.w.d') || 'GND';
    const objW = txt('wtgd.obj') || obj;
    if (ok(tg)) {
      if (ok(tW)) {
        const cv = QD.convTgd(tg, tW, 20);
        add({ sec: 'wtgd', item: `tgδ cuộn dây ${objW}`, loc: where, meas: `${fmt(tg, 3)} % @${fmt(tW, 1)} °C`, conv: `${fmt(cv.val, 3)} % @20 °C (K2 = ${fmt(cv.k, 3)}, ${cv.expr})`,
          limit: `tgδ@20 ≤ ${fmt(L.WINDING_TGD_OK, 1)} %`, status: cv.val <= L.WINDING_TGD_OK ? 'pass' : 'warn', basis: R.wtgd,
          note: cv.val <= L.WINDING_TGD_OK ? '' : 'Vượt 1 %: so sánh với xuất xưởng cùng nhiệt độ (tăng ≤30 %) và Bảng 46.', keys: ['kh.wtgd.w.tgd'] });
      } else add({ sec: 'wtgd', item: `tgδ cuộn dây ${objW}`, loc: where, meas: `${fmt(tg, 3)} %`, status: 'missing', basis: R.wtgd, note: 'Thiếu nhiệt độ đo', keys: ['wtgd.t'] });
    }
    if (ok(C)) {
      const cc = TestItems.capacitance({ c: C, ref: val('wtgd.cref'), lim: L.WINDING_C_DEV });
      add({ sec: 'wtgd', item: 'Điện dung cuộn dây', loc: where, meas: `${fmt(C, 1)} pF`, ref: ok(val('wtgd.cref')) ? `${fmt(val('wtgd.cref'), 1)} pF (XX / khởi đầu)` : '',
        dev: ok(cc.dev) ? `${sgn(cc.dev, 2)} %` : '', limit: `±${fmt(L.WINDING_C_DEV, 0)} % so với giá trị khởi đầu`, status: cc.status, basis: R.wtgd,
        note: ok(cc.dev) ? '' : 'Chưa có giá trị khởi đầu → lưu làm giá trị khởi đầu', keys: ['kh.wtgd.w.c'] });
    }

    // 5. R một chiều (mΩ): ∆R pha = lệch so với xuất xưởng quy cùng nhiệt độ; ∆R(A,B,C) = (Rmax − Rmin)/RTB ≤2 %
    const tD = val('dcr.t'), tX = ok(val('dcr.txx')) ? val('dcr.txx') : 75;
    // cuộn nhôm: hằng số 245 thay 235 (R2 = R1 × (245 + t2) / (245 + t1)); cuộn đồng giữ phép quy đổi chung
    const kMat = KhSchema.matK(v['dcr.mat']), al = kMat !== 235;
    const dcrAt = (m, xr) => {
      if (!al) return TestItems.dcr({ m, t: tD, ref: xr, refT: tX, lim: L.DCR_DEV });
      const atRef = ok(tD) ? m * (kMat + tX) / (kMat + tD) : NaN, dev = devPct(atRef, xr);
      return { atRef, dev, status: !ok(tD) ? 'missing' : TestItems.judgeDev(dev, L.DCR_DEV) || 'info' };
    };
    const meas = {};
    KhSchema.PH3.forEach(ph => {
      const k = `kh.dcr.m.${ph}`, m = val(k);
      if (!ok(m)) return;
      meas[ph] = m;
      const xr = val(`kh.dcrxx.xx.${ph}`);
      const rd = dcrAt(m, xr);
      if (ok(rd.dev)) calc[`kh.dcr.m.d${ph}`] = fmt(rd.dev, 3);
      if (ok(rd.atRef)) calc[`kh.dcrc.c.${ph}`] = fmt(rd.atRef, 3);
      const other = unit && ph !== unit;
      add({ sec: 'dcr', item: 'R một chiều', loc: other ? `${ph}N – máy pha ${ph} của tổ (so sánh)` : `${ph}N – ${serial}`, meas: `${fmt(m, 1)} mΩ @${ok(tD) ? fmt(tD, 1) : '?'} °C`,
        conv: ok(rd.atRef) ? `${fmt(rd.atRef, 1)} mΩ @${fmt(tX, 0)} °C` : '', ref: ok(xr) ? `${fmt(xr, 1)} mΩ @${fmt(tX, 0)} °C (XX)` : '', dev: ok(rd.dev) ? `${sgn(rd.dev, 2)} %` : '',
        limit: `|lệch| ≤ ${fmt(L.DCR_DEV, 0)} % so với NSX cùng nhiệt độ`, status: other ? 'info' : rd.status, basis: R.dcr,
        note: [!ok(tD) ? 'Thiếu nhiệt độ đo' : ok(xr) ? '' : 'Chưa có số liệu xuất xưởng → lưu làm giá trị khởi đầu', al ? 'Cuộn nhôm: hằng số 245.' : ''].filter(Boolean).join(' '), keys: [k] });
    });
    const sp = TestItems.spread(Object.values(meas), L.DCR_DEV);
    if (sp) {
      calc['kh.dcr.m.dabc'] = fmt(sp.sp, 3);
      add({ sec: 'dcr', item: unit ? 'Chênh lệch R một chiều giữa 3 máy của tổ' : 'Chênh lệch R một chiều giữa các pha', loc: Object.keys(meas).map(p => `${p}N`).join(', '),
        meas: `${fmt(sp.sp, 2)} %`, limit: `∆R = (Rmax − Rmin)/RTB ≤ ${fmt(L.DCR_DEV, 0)} %`, status: sp.status, basis: R.dcr,
        note: 'Các giá trị đo cùng nhiệt độ; kết cấu đặc biệt làm điện trở các pha khác nhau thì so với số liệu NSX.', keys: Object.keys(meas).map(ph => `kh.dcr.m.${ph}`) });
    }

    // 6. Trở kháng (Ω): ±5 % so với định mức nameplate; ±2 % so với trung bình 3 pha (3 pha rời: 3 máy của tổ)
    // Trung gian: XL = 2π·50·L; Z = XL·√(1 + tan²φ) khi chỉ có L; có Z đo và tanφ thì XL = Z / √(1 + tan²φ); R = XL·tanφ
    const W = 2 * Math.PI * 50;
    const zr = ok(val('meta.imp')) ? val('meta.imp') : ok(val('meta.L')) ? W * val('meta.L') : NaN;
    if (!ok(val('meta.imp')) && ok(zr)) calc['meta.imp'] = fmt(zr, 3);
    const zs = {}, zFromL = {};
    KhSchema.PH3.forEach(ph => {
      const zm = val(`kh.imp.z.${ph}`), l = val(`kh.imp.l.${ph}`), tp = val(`kh.imp.tan.${ph}`);
      const q = ok(tp) ? Math.sqrt(1 + (tp / 100) ** 2) : 1;
      const xl = ok(zm) ? zm / q : ok(l) ? W * l : NaN;
      const z = ok(zm) ? zm : ok(xl) ? xl * q : NaN;
      if (ok(xl)) calc[`kh.impc.xl.${ph}`] = fmt(xl, 3);
      if (ok(xl) && ok(tp)) calc[`kh.impc.r.${ph}`] = fmt(xl * tp / 100, 3);
      if (!ok(zm) && ok(z)) { calc[`kh.imp.z.${ph}`] = fmt(z, 3); zFromL[ph] = true; }
      if (ok(z)) zs[ph] = z;
    });
    const zv = Object.values(zs), zAvg = zv.length >= 2 ? zv.reduce((a, x) => a + x, 0) / zv.length : NaN;
    Object.entries(zs).forEach(([ph, z]) => {
      const other = unit && ph !== unit;
      const dN = devPct(z, zr), dA = devPct(z, zAvg);
      const stN = ok(dN) ? (Math.abs(dN) <= L.KH_IMP_NP ? 'pass' : 'fail') : null;
      const stA = ok(dA) ? (Math.abs(dA) <= L.KH_IMP_PHASE ? 'pass' : 'fail') : null;
      add({ sec: 'imp', item: 'Trở kháng', loc: other ? `${ph}N – máy pha ${ph} của tổ (so sánh)` : `${ph}N – ${serial}`, meas: `${fmt(z, 3)} Ω`,
        conv: zFromL[ph] ? `từ L = ${fmt(val(`kh.imp.l.${ph}`), 4)} H` : '',
        ref: [ok(zr) ? `định mức ${fmt(zr, 3)} Ω${ok(val('meta.imp')) ? '' : ' (2π·50·L)'}` : '', ok(zAvg) ? `TB ${zv.length} ${unit ? 'máy' : 'pha'} ${fmt(zAvg, 3)} Ω` : ''].filter(Boolean).join('; '),
        dev: [ok(dN) ? `${sgn(dN, 2)} % / định mức` : '', ok(dA) ? `${sgn(dA, 2)} % / TB` : ''].filter(Boolean).join('; '),
        limit: `±${fmt(L.KH_IMP_NP, 0)} % định mức; ±${fmt(L.KH_IMP_PHASE, 0)} % trung bình 3 pha`,
        status: other ? 'info' : (worst(stN, stA) || 'missing'), basis: R.imp,
        note: [!ok(zr) ? 'Chưa nhập trở kháng định mức hoặc điện cảm định mức (thông tin chung).' : '', !ok(zAvg) ? `Chưa đủ ${unit ? '3 máy' : '3 pha'} để so với trung bình.` : ''].filter(Boolean).join(' '), keys: [zFromL[ph] ? `kh.imp.l.${ph}` : `kh.imp.z.${ph}`] });
    });

    // 7. Độ ẩm cách điện cứng
    const mo = val('moist.val');
    if (ok(mo)) { const c = QD.classifyMoisture(mo); add({ sec: 'moisture', item: 'Độ ẩm cách điện cứng', loc: where, meas: `${fmt(mo, 2)} %`, limit: '< 2,2 %: khô; 2,2–3,7 %: trung bình', status: c.status, basis: R.moisture, note: c.text, keys: ['moist.val'] }); }

    // 8. Biến dòng chân sứ: cách điện ≥ 200 MΩ (Điều 39), tỷ số / sai số theo cấp chính xác (IEC 61869-2), R một chiều ghi nhận
    if (txt('bct.visual')) add({ sec: 'bct', item: 'BCT – kiểm tra bên ngoài', loc: where, meas: txt('bct.visual'), status: /bình thường|đạt/i.test(txt('bct.visual')) ? 'pass' : 'info', basis: R.bct });
    if (txt('bct.polarity')) add({ sec: 'bct', item: 'BCT – cực tính', loc: where, meas: txt('bct.polarity'), status: /sai|ngược/i.test(txt('bct.polarity')) ? 'fail' : 'pass', basis: R.bct, keys: ['bct.polarity'] });
    const rated = findGrid(schema, 'bct.rated');
    const termOf = row => `${row.w}S1-${row.w}S${row.s}`;
    const rowByTerm = new Map((rated ? rated.rows : []).map(r => [termOf(r), r]));
    CtCore.evaluate({ val, txt, add, calc }, {
      prefix: 'bct', sec: 'bct', basis: R.bct, phases: COLS,
      grids: { ir: findGrid(schema, 'bct.ir'), ratio: findGrid(schema, 'bct.ratio'), dcr: findGrid(schema, 'bct.dcr') },
      items: { ir: 'BCT – R cách điện cuộn thứ cấp', ratio: 'BCT – tỷ số biến', dcr: 'BCT – R một chiều' },
      where: ph => `BCT sứ ${ph}`, termOf, serialOf: () => serial,
      refOf: (ph, term) => {
        const r = rowByTerm.get(term);
        const kn = r ? ratioOf(txt(`bct.rated.${r.k}.kn`)) : NaN;
        return ok(kn) ? { ratio: kn, ratioText: `Định mức ${txt(`bct.rated.${r.k}.kn`)}` } : null;
      },
      dcrRefOf: () => null, nameplateRatio: true, iecErr: true,
      irMin: () => ({ min: L.BCT_IR_MIN, text: `≥ ${fmt(L.BCT_IR_MIN, 0)} MΩ (NSX không quy định)` }),
      ratioLimit: row => { const r = rowByTerm.get(termOf(row)); return CtCore.classLimit(r ? txt(`bct.rated.${r.k}.cls`) : ''); },
      tDcr: val('bct.t_dcr'), dcrLimitText: 'So sánh với NSX / giữa các pha (QĐ 1901 Điều 39)',
      noRefNote: term => `Chưa nhập tỷ số định mức ${term} (bảng tỷ số định mức BCT)`,
    });
    CtCore.r75Calc(findGrid(schema, 'bct.dcr75'), val('bct.t_dcr'), val, calc, 4);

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
    if (!failed.length && !warned.length && !missing.length) parts.push('Các hạng mục đã thí nghiệm đạt tiêu chuẩn theo QĐ 1901/QĐ-EVNNPT.');
    const own = Criteria.changedText('KH');
    if (own) parts.push(own);
    return parts.join(' ');
  }

  window.KhEvaluate = { evaluate, autoConclusion, ratioOf, bushingMode, isoToVn, REF };
})();
