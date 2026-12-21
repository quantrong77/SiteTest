// Chống sét van không khe hở (CSV) — đánh giá theo QĐ 1901 Điều 15 (Bảng 26 mục II và tiêu chí sau bảng).
// Ngưỡng QĐ 1901 (khi NSX không quy định): R cách điện phần chính ≥1000 MΩ, phần đế ≥2 MΩ; dòng rò tổng ≤2 mA hoặc
// ≤1,3 × Irò* (bình thường), 2–2,8 mA cảnh báo, >2,8 mA tách khỏi vận hành; thành phần điện trở ≤4 lần giá trị khởi đầu;
// nhiệt độ 3 pha lệch ≤10 °C. Điện áp tham chiếu, tổn hao công suất: theo NSX (chỉ so khi nhập giới hạn, không tự đặt ngưỡng).
(function () {
  'use strict';

  const { worst, toNum, ok, fmt, findGrid } = Common;
  const REF = {
    csv: 'QĐ 1901 Điều 15 Bảng 26 mục II',
    ir: 'QĐ 1901 Điều 15 (phần chính ≥1000 MΩ, Mêgômmet ≥2500 V; phần đế ≥2 MΩ, 1000 V)',
    leak: 'QĐ 1901 Điều 15 (dòng rò tổng: ≤2 mA hoặc ≤1,3 × Irò*; 2–2,8 mA cảnh báo; >2,8 mA tách khỏi vận hành)',
    res: 'QĐ 1901 Điều 15 (thành phần điện trở ≤4 lần giá trị khởi đầu, khi NSX không quy định)',
    temp: 'QĐ 1901 Điều 15 (nhiệt độ 3 pha cùng ngăn lộ lệch ≤10 °C)',
    counter: 'QĐ 1901 Điều 15 (bộ đếm sét, đồng hồ dòng rò theo NSX; Siemens 3EX5: 200 A 8/20 µs, ắc quy 9 V ≈1 mA)',
    nsx: 'QĐ 1901 Điều 15 (theo quy định của nhà sản xuất)',
  };

  function evaluate(state, FX, schema) {
    state = Report.performed(state, schema, {});
    const v = state.v, L = Criteria.limits(), R = REF;
    const PH = schema.phases;
    const calc = {}, findings = [], notes = {}, xx = {};
    const val = k => toNum(v[k]);
    const txt = k => (v[k] === undefined || v[k] === null ? '' : String(v[k]).trim());
    const add = f => findings.push(Object.assign({ status: 'info' }, f));
    const serialOf = ph => txt(ph === 'A' ? 'meta.serial' : `meta.serial${ph}`) || txt('meta.serial') || '—';
    const gtVal = k => { const gt = /^\s*>/.test(txt(k)); return { gt, m: gt ? toNum(txt(k).replace(/^\s*>\s*/, '')) : val(k) }; };

    // 1. Bên ngoài; nhiệt độ 3 pha
    if (txt('visual.text') || txt('visual.eval')) {
      const e = txt('visual.eval');
      add({ sec: 'visual', item: 'Kiểm tra bên ngoài', meas: txt('visual.text') || '—', status: e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing',
        limit: 'Không nứt vỡ, không phóng điện bề mặt, đầu cực và tiếp địa chắc chắn', basis: R.csv, note: e ? '' : 'Chưa chọn kết luận', keys: ['visual.eval'] });
    }
    const ts = PH.map(ph => ({ ph, x: val(`csv.therm.t.${ph}`) })).filter(p => ok(p.x));
    ts.forEach(p => add({ sec: 'visual', item: 'Nhiệt độ thân CSV (soi phát nhiệt)', loc: `Pha ${p.ph}`, meas: `${fmt(p.x, 1)} °C`, limit: 'Ghi nhận; so chênh lệch giữa các pha', status: 'info', basis: R.temp, keys: [`csv.therm.t.${p.ph}`] }));
    if (ts.length >= 2) {
      const hi = ts.reduce((a, b) => (b.x > a.x ? b : a)), lo = ts.reduce((a, b) => (b.x < a.x ? b : a)), d = hi.x - lo.x;
      calc['csv.therm.spread'] = fmt(d, 1);
      add({ sec: 'visual', item: 'Chênh lệch nhiệt độ 3 pha', meas: `${fmt(d, 1)} °C`, ref: `pha ${hi.ph} ${fmt(hi.x, 1)} °C − pha ${lo.ph} ${fmt(lo.x, 1)} °C`,
        limit: `≤ ${fmt(L.CSV_TEMP_SPREAD, 0)} °C`, status: d <= L.CSV_TEMP_SPREAD + 1e-9 ? 'pass' : 'fail', basis: R.temp,
        note: d <= L.CSV_TEMP_SPREAD + 1e-9 ? '' : `Tách khỏi vận hành pha có nhiệt độ cao nhất (pha ${hi.ph}).`, keys: ts.map(p => `csv.therm.t.${p.ph}`) });
    }

    // 2. Điện trở cách điện: phần chính (cả bộ, từng phần tử) ≥1000 MΩ; phần đế ≥2 MΩ
    const tIR = val('ir.t');
    findGrid(schema, 'csv.ir').rows.forEach(r => PH.forEach(ph => {
      const k = `csv.ir.${r.k}.${ph}`, { gt, m } = gtVal(k);
      if (!ok(m)) return;
      const u = txt(`csv.ir.${r.k}.u`) || r.u;
      const min = r.base ? L.CSV_IR_BASE_MIN : L.CSV_IR_MAIN_MIN;
      add({ sec: 'ir', item: r.base ? 'R cách điện phần đế' : 'R cách điện phần chính', loc: `Pha ${ph} – ${r.base ? 'phần đế' : r.label.toLowerCase()} – ${serialOf(ph)}`,
        meas: `${gt ? '> ' : ''}${fmt(m, m < 100 ? 1 : 0)} MΩ (${u} V)${ok(tIR) ? ` @${fmt(tIR, 0)} °C` : ''}`, limit: `≥ ${fmt(min, 0)} MΩ`,
        status: m >= min ? 'pass' : 'fail', basis: R.ir, keys: [k] });
    }));

    // 3. Dòng rò tổng (đo và đồng hồ), thành phần điện trở, sóng hài bậc 3
    PH.forEach(ph => {
      const i0 = val(`csv.leak.i0.${ph}`);
      ['it', 'im'].forEach(row => {
        const k = `csv.leak.${row}.${ph}`, m = val(k);
        if (!ok(m)) return;
        const byRef = ok(i0) && i0 > 0 && m <= L.CSV_LEAK_REF_X * i0 + 1e-9;
        const st = m <= L.CSV_LEAK_OK + 1e-9 || byRef ? 'pass' : m <= L.CSV_LEAK_WARN + 1e-9 ? 'warn' : 'fail';
        add({ sec: 'leak', item: row === 'it' ? 'Dòng rò tổng Irò' : 'Dòng rò tổng trên đồng hồ dòng rò', loc: `Pha ${ph} – ${serialOf(ph)}`, meas: `${fmt(m, 3)} mA`,
          ref: ok(i0) ? `Irò* ${fmt(i0, 3)} mA` : '', limit: `≤ ${fmt(L.CSV_LEAK_OK, 1)} mA hoặc ≤ ${fmt(L.CSV_LEAK_REF_X, 1)} × Irò*; ≤ ${fmt(L.CSV_LEAK_WARN, 1)} mA cảnh báo`,
          status: st, basis: R.leak, keys: [k],
          note: st === 'warn' ? 'Soi phát nhiệt, đo thành phần điện trở (hoặc sóng hài bậc 3), đưa CSV vào danh mục cảnh báo.'
            : st === 'fail' ? 'Soi phát nhiệt, đo thành phần điện trở; tách CSV khỏi vận hành đo điện trở cách điện, so với giá trị sau lắp đặt.' : '' });
      });
      const k = `csv.leak.ir.${ph}`, m = val(k), m0 = val(`csv.leak.ir0.${ph}`);
      if (ok(m)) {
        const x = ok(m0) && m0 > 0 ? m / m0 : NaN;
        if (ok(x)) calc[`csv.leak.irx.${ph}`] = fmt(x, 2);
        add({ sec: 'leak', item: 'Dòng rò thành phần điện trở Ir', loc: `Pha ${ph} – ${serialOf(ph)}`, meas: `${fmt(m, 1)} µA`, ref: ok(m0) ? `khởi đầu ${fmt(m0, 1)} µA` : '',
          dev: ok(x) ? `${fmt(x, 2)} lần` : '', limit: `≤ ${fmt(L.CSV_IR_RES_X, 0)} × giá trị khởi đầu`, status: ok(x) ? (x <= L.CSV_IR_RES_X + 1e-9 ? 'pass' : 'fail') : 'info',
          basis: R.res, note: ok(x) ? '' : 'Chưa có giá trị khởi đầu: chỉ ghi nhận.', keys: [k] });
      }
      const k3 = `csv.leak.i3.${ph}`;
      if (ok(val(k3))) add({ sec: 'leak', item: 'Thành phần sóng hài bậc 3', loc: `Pha ${ph}`, meas: `${fmt(val(k3), 1)} µA`, limit: 'Ghi nhận (theo NSX)', status: 'info', basis: R.nsx, keys: [k3] });
    });

    // 4. Điện áp tại dòng tham chiếu: so với Uref tối thiểu của NSX khi có
    const uMin = val('ref.min');
    PH.forEach(ph => {
      const k = `csv.ref.uref.${ph}`, m = val(k);
      if (!ok(m)) return;
      const iref = val(`csv.ref.iref.${ph}`);
      add({ sec: 'ref', item: 'Điện áp tham chiếu Uref', loc: `Pha ${ph} – ${serialOf(ph)}`, meas: `${fmt(m, 2)} kV${ok(iref) ? ` tại ${fmt(iref, 2)} mA` : ''}`,
        limit: ok(uMin) ? `≥ ${fmt(uMin, 2)} kV (NSX)` : 'Theo NSX (chưa nhập giới hạn)', status: ok(uMin) ? (m >= uMin - 1e-9 ? 'pass' : 'fail') : 'info', basis: R.nsx, keys: [k] });
    });

    // 5. Bộ đếm sét, đồng hồ dòng rò
    PH.forEach(ph => {
      ['meter', 'cnt'].forEach(row => {
        const k = `csv.cntok.${row}.${ph}`, e = txt(k);
        if (!e) return;
        const b = txt(`csv.cnt.before.${ph}`), a = txt(`csv.cnt.after.${ph}`);
        add({ sec: 'counter', item: row === 'cnt' ? 'Bộ đếm sét' : 'Đồng hồ đo dòng rò', loc: `Pha ${ph}`, meas: `${e}${row === 'cnt' && (b || a) ? ` (số đếm ${b || '—'} → ${a || '—'})` : ''}`,
          limit: row === 'cnt' ? 'Bộ đếm nhảy số khi thử' : 'Đồng hồ chỉ thị đúng', status: e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'info', basis: R.counter, keys: [k] });
      });
    });

    // 6. Tổn hao công suất: theo NSX — ghi nhận
    findGrid(schema, 'csv.loss').rows.forEach(r => {
      const p = val(`csv.loss.${r.k}.p`), i = val(`csv.loss.${r.k}.i`), c = val(`csv.loss.${r.k}.c`);
      if (!ok(p) && !ok(i) && !ok(c)) return;
      const u = txt(`csv.loss.${r.k}.u`), mode = txt(`csv.loss.${r.k}.mode`);
      add({ sec: 'loss', item: 'Tổn hao công suất', loc: `Pha ${r.ph} – phần tử ${r.e}`,
        meas: [ok(i) ? `I ${fmt(i, 0)} µA` : '', ok(p) ? `P ${fmt(p, 0)} mW` : '', ok(c) ? `C ${fmt(c, 2)} pF` : ''].filter(Boolean).join('; ') + (u ? ` @${u} kV` : '') + (mode ? ` ${mode}` : ''),
        limit: 'Ghi nhận; so sánh giữa các pha cùng phần tử và với lần trước (theo NSX)', status: 'info', basis: R.nsx, keys: [`csv.loss.${r.k}.p`] });
    });
    // so sánh tổn hao giữa 3 pha cùng phần tử (chỉ ghi nhận)
    for (let e = 1; e <= schema.elems; e++) {
      const xs = PH.map(ph => val(`csv.loss.${ph}${e}.p`)).filter(ok);
      if (xs.length < 2) continue;
      const mn = Math.min(...xs), mx = Math.max(...xs);
      if (mn > 0) add({ sec: 'loss', item: 'Tổn hao — chênh lệch giữa các pha', loc: `Phần tử ${e}`, meas: `max/min = ${fmt(mx / mn, 2)} lần`, limit: 'Ghi nhận (QĐ 1901 không nêu ngưỡng)', status: 'info', basis: R.nsx });
    }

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
    const own = Criteria.changedText('CSV');
    if (own) parts.push(own);
    return parts.join(' ');
  }

  window.CsvEvaluate = { evaluate, autoConclusion, REF };
})();
