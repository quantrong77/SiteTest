// Kháng điện khô (KK) — đánh giá theo QĐ 1901 Điều 16 (Bảng 27 và tiêu chí sau bảng). Kết quả đánh giá theo NSX:
//  · R cách điện phần chính: so giới hạn NSX khi có (ir.min), không có thì chỉ ghi nhận;
//  · R một chiều: quy về 20 °C (hoặc nhiệt độ NSX đo xuất xưởng) R0 = Rm × (T0 + Tk) / (Tm + Tk), Tk = 234,5 (đồng) / 225 (nhôm);
//    so với giá trị NSX khi có — có lệch cho phép của NSX (dcr.tol) thì đạt / không đạt, không có thì ghi nhận;
//  · trở kháng: lệch so với định mức trong −0/+10 % hoặc ±5 % (theo NSX). Kháng trung tính nhiều tầng: trở kháng định mức chung
//    (thông tin chung) áp cho cột cuối (toàn bộ cuộn dây); tầng khác cần nhập định mức riêng ở hàng "Trở kháng định mức".
// Điện cảm: chỉ ghi nhận (QĐ không đặt ngưỡng riêng).
(function () {
  'use strict';

  const { worst, toNum, ok, fmt, findGrid } = Common;
  const REF = {
    kk: 'QĐ 1901 Điều 16 Bảng 27',
    nsx: 'QĐ 1901 Điều 16 (đánh giá theo quy định của nhà sản xuất)',
    dcr: 'QĐ 1901 Điều 16 (quy đổi R0 = Rm × (T0 + Tk) / (Tm + Tk); Tk 234,5 °C đồng, 225 °C nhôm)',
    imp: 'QĐ 1901 Điều 16 (trở kháng lệch so với định mức trong −0/+10 % hoặc ±5 %, theo NSX)',
  };
  const dp = x => { const a = Math.abs(x); return a >= 1000 ? 0 : a >= 100 ? 1 : a >= 10 ? 2 : 3; };
  const sym = tol => /±\s*5/.test(String(tol || ''));

  function evaluate(state, FX, schema) {
    state = Report.performed(state, schema, {});
    const v = state.v, L = Criteria.limits(), R = REF;
    const calc = {}, findings = [], notes = {}, xx = {};
    const val = k => toNum(v[k]);
    const txt = k => (v[k] === undefined || v[k] === null ? '' : String(v[k]).trim());
    const add = f => findings.push(Object.assign({ status: 'info' }, f));
    const selStatus = e => (e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing');
    const gtVal = k => { const gt = /^\s*>/.test(txt(k)); return { gt, m: gt ? toNum(txt(k).replace(/^\s*>\s*/, '')) : val(k) }; };
    const ki = schema.kind === 'ki';
    const serialOf = c => (ki ? txt(c === 'A' ? 'meta.serial' : `meta.serial${c}`) || txt('meta.serial') : txt('meta.serial')) || '—';
    const dcrG = findGrid(schema, 'kk.dcr'), impG = findGrid(schema, 'kk.imp');
    const lblOf = (g, k) => { const c = g.cols.find(x => x.k === k); return c ? c.label : k; };
    const locOf = k => (ki ? `${lblOf(dcrG, k)} – ${serialOf(k)}` : lblOf(dcrG, k));
    const COLS = schema.cols;

    // 1. Bên ngoài
    if (txt('visual.text') || txt('visual.eval')) {
      const e = txt('visual.eval');
      add({ sec: 'visual', item: 'Kiểm tra bên ngoài', meas: txt('visual.text') || '—', status: selStatus(e),
        limit: 'Cuộn dây không nứt, không biến màu do phát nóng; kết cấu đỡ, sứ, đầu nối và nối đất chắc chắn', basis: R.kk, note: e ? '' : 'Chưa chọn kết luận', keys: ['visual.eval'] });
    }

    // 2. Cách điện phần chính
    const irG = findGrid(schema, 'kk.ir'), irMin = val('ir.min'), tIR = val('ir.t');
    irG.rows.forEach(r => irG.cols.filter(c => c.k !== 'u').forEach(c => {
      const k = `kk.ir.${r.k}.${c.k}`, { gt, m } = gtVal(k);
      if (!ok(m)) return;
      const u = txt(`kk.ir.${r.k}.u`) || r.u;
      add({ sec: 'ir', item: 'R cách điện phần chính (cuộn dây – đất)', loc: ki ? `${c.label} – ${serialOf(c.k)}` : '',
        meas: `${gt ? '> ' : ''}${fmt(m, m < 100 ? 1 : 0)} MΩ (${u} V)${ok(tIR) ? ` @${fmt(tIR, 0)} °C` : ''}`,
        limit: ok(irMin) ? `≥ ${fmt(irMin, 0)} MΩ (NSX)` : 'Theo NSX (chưa nhập giới hạn) — so với lần trước, giữa các pha',
        status: ok(irMin) ? (m >= irMin - 1e-9 ? 'pass' : 'fail') : 'info', basis: R.nsx, keys: [k] });
    }));

    // 3. R một chiều: quy đổi nhiệt độ, so NSX
    const tm = val('dcr.t'), t0 = ok(val('dcr.t0')) ? val('dcr.t0') : L.KK_DCR_T0;
    const al = /nhôm|Al\)/i.test(txt('dcr.mat')), tk = al ? L.KK_TK_AL : L.KK_TK_CU, tol = val('dcr.tol');
    const r0s = [];
    COLS.forEach(c => {
      const k = `kk.dcr.r.${c}`, m = val(k);
      if (!ok(m)) return;
      const r0 = ok(tm) ? m * (t0 + tk) / (tm + tk) : NaN;
      if (ok(r0)) { calc[`kk.dcr0.r0.${c}`] = fmt(r0, dp(r0)); r0s.push(r0); }
      const fx = val(`kk.dcr.fx.${c}`), cmp = ok(r0) ? r0 : m;
      const dev = ok(fx) && fx > 0 ? (cmp - fx) / fx * 100 : NaN;
      if (ok(dev)) calc[`kk.dcr0.dev.${c}`] = fmt(dev, 2);
      const noT = !ok(tm);
      add({ sec: 'dcr', item: 'Điện trở một chiều cuộn dây', loc: locOf(c),
        meas: `${txt(k)} mΩ${ok(tm) ? ` @${fmt(tm, 1)} °C` : ''}`,
        conv: ok(r0) ? `${fmt(r0, dp(r0))} mΩ @${fmt(t0, 0)} °C (${al ? 'nhôm' : 'đồng'}, Tk ${fmt(tk, 1)})` : '',
        ref: ok(fx) ? `NSX ${fmt(fx, dp(fx))} mΩ` : '', dev: ok(dev) ? `${dev >= 0 ? '+' : ''}${fmt(dev, 2)} %` : '',
        limit: ok(tol) ? `Lệch so với NSX ≤ ±${fmt(tol, 1)} %` : 'Theo NSX — so với giá trị xuất xưởng, lần trước',
        status: ok(dev) && ok(tol) ? (Math.abs(dev) <= tol + 1e-9 ? 'pass' : 'fail') : noT ? 'missing' : 'info',
        note: noT ? 'Chưa nhập nhiệt độ đo — chưa quy đổi được về nhiệt độ so sánh.' : '', basis: R.dcr, keys: [k] });
    });
    // kháng hạn dòng 3 pha: chênh lệch giữa các pha (tham khảo)
    if (ki && r0s.length >= 2) {
      const mn = Math.min(...r0s), mx = Math.max(...r0s), avg = r0s.reduce((a, b) => a + b, 0) / r0s.length;
      const d = avg > 0 ? (mx - mn) / avg * 100 : NaN;
      if (ok(d)) {
        calc['kk.dcr.spread'] = fmt(d, 2);
        add({ sec: 'dcr', item: 'R một chiều — chênh lệch giữa các pha', meas: `${fmt(d, 2)} %`, ref: `Rmin ${fmt(mn, dp(mn))} mΩ, Rmax ${fmt(mx, dp(mx))} mΩ`,
          limit: 'Tham khảo (QĐ 1901 Điều 16 đánh giá theo NSX)', status: 'info', basis: R.nsx, keys: COLS.map(c => `kk.dcr.r.${c}`) });
      }
    }

    // 4. Trở kháng, điện cảm
    const symTol = sym(txt('imp.tol'));
    const zrAll = val('meta.zr'), lrAll = val('meta.lr');
    const last = COLS[COLS.length - 1];
    const ratedZ = c => (ok(val(`kk.imp.zn.${c}`)) ? val(`kk.imp.zn.${c}`) : ki || c === last ? zrAll : NaN);
    COLS.forEach(c => {
      const kz = `kk.imp.z.${c}`, z = val(kz);
      if (ok(z)) {
        const zr = ratedZ(c);
        const d = ok(zr) && zr > 0 ? (z - zr) / zr * 100 : NaN;
        if (ok(d)) calc[`kk.imp0.dz.${c}`] = fmt(d, 2);
        const pass = ok(d) && (symTol ? Math.abs(d) <= L.KK_Z_TOL_SYM + 1e-9 : d >= -1e-9 && d <= L.KK_Z_TOL_UP + 1e-9);
        add({ sec: 'imp', item: 'Trở kháng 50 Hz', loc: ki ? `${lblOf(impG, c)} – ${serialOf(c)}` : lblOf(impG, c), meas: `${txt(kz)} Ω`,
          ref: ok(zr) ? `Định mức ${fmt(zr, dp(zr))} Ω` : '', dev: ok(d) ? `${d >= 0 ? '+' : ''}${fmt(d, 2)} %` : '',
          limit: symTol ? `±${fmt(L.KK_Z_TOL_SYM, 0)} % so với định mức` : `−0/+${fmt(L.KK_Z_TOL_UP, 0)} % so với định mức`,
          // kháng trung tính: tầng trung gian thường không có định mức riêng → chỉ ghi nhận
          status: ok(d) ? (pass ? 'pass' : 'fail') : ki || c === last ? 'missing' : 'info',
          note: ok(d) ? '' : ki || c === last ? 'Chưa có trở kháng định mức — nhập ở thông tin chung.' : 'Tầng trung gian: nhập trở kháng định mức của tầng (nếu NSX có) để đánh giá.', basis: R.imp, keys: [kz] });
      }
      const kl = `kk.imp.l.${c}`, l = val(kl);
      if (ok(l)) {
        const lr = ki || c === last ? lrAll : NaN;
        const d = ok(lr) && lr > 0 ? (l - lr) / lr * 100 : NaN;
        if (ok(d)) calc[`kk.imp0.dl.${c}`] = fmt(d, 2);
        add({ sec: 'imp', item: 'Điện cảm 50 Hz', loc: ki ? `${lblOf(impG, c)} – ${serialOf(c)}` : lblOf(impG, c), meas: `${txt(kl)} mH`,
          ref: ok(lr) ? `Định mức ${fmt(lr, dp(lr))} mH` : '', dev: ok(d) ? `${d >= 0 ? '+' : ''}${fmt(d, 2)} %` : '',
          limit: 'Ghi nhận (theo NSX; tương ứng với trở kháng)', status: 'info', basis: R.nsx, keys: [kl] });
      }
    });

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
    if (!failed.length && !warned.length && !missing.length) parts.push('Các hạng mục đã thí nghiệm đạt yêu cầu kỹ thuật theo QĐ 1901/QĐ-EVNNPT và quy định của nhà sản xuất.');
    const own = Criteria.changedText('KK');
    if (own) parts.push(own);
    return parts.join(' ');
  }

  window.KkEvaluate = { evaluate, autoConclusion, REF };
})();
