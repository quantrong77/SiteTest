// Dao cách ly, dao tiếp địa (DCL) — đánh giá theo QĐ 1901 Điều 13 (Bảng 22, tiêu chí sau bảng, Bảng 23).
// Ngưỡng QĐ 1901: R cách điện sơ cấp – đất ≥1000 MΩ (Mêgômmet ≥2500 V), mạch điều khiển ≥2 MΩ (500 V); R tiếp xúc mạch
// chính theo NSX, không có thì lệch giữa các pha ≤50 % (đo bằng dòng DC ≥100 A); tiếp điểm phụ ≤50 Ω (loại 2–10 A) hoặc
// ≤1 Ω (loại 200 mA); cao áp xoay chiều 1 phút theo Bảng 23 (DCL ≤35 kV; đã vận hành 80 %). Thời gian thao tác, động cơ:
// theo NSX — chỉ ghi nhận (không tự đặt ngưỡng).
(function () {
  'use strict';

  const { worst, toNum, ok, fmt, findGrid } = Common;
  const REF = {
    dcl: 'QĐ 1901 Điều 13 Bảng 22',
    ir: 'QĐ 1901 Điều 13 (sơ cấp – đất, giữa các cực ≥1000 MΩ, Mêgômmet ≥2500 V; mạch điều khiển ≥2 MΩ, 500 V)',
    rc: 'QĐ 1901 Điều 13 (R tiếp xúc mạch chính theo NSX; không có: giữa các pha lệch ≤50 %; dòng DC 100 A đến dòng định mức)',
    aux: 'QĐ 1901 Điều 13 (tiếp điểm phụ ≤50 Ω loại 2–10 A; ≤1 Ω loại 200 mA)',
    hv: 'QĐ 1901 Điều 13 Bảng 23 (DCL ≤35 kV; DCL đã vận hành: 80 % giá trị thử)',
    nsx: 'QĐ 1901 Điều 13 (theo quy định của nhà sản xuất)',
  };
  // Bảng 23: điện áp cao nhất của DCL (kV) → điện áp thử 1 phút (kV)
  const HV_TABLE = [[3.6, 10], [7.2, 20], [12, 28], [17.5, 38], [24, 50], [36, 70], [38.5, 80], [40.5, 80]];
  const kvOf = s => { const m = /(\d+(?:[.,]\d+)?)/.exec(String(s || '')); return m ? +m[1].replace(',', '.') : NaN; };
  const hvTest = kv => { const r = HV_TABLE.find(([u]) => Math.abs(u - kv) < 1e-9); return r ? r[1] : NaN; };
  const numsIn = s => (String(s || '').match(/-?\d+(?:[.,]\d+)?/g) || []).map(x => +x.replace(',', '.'));

  function evaluate(state, FX, schema) {
    state = Report.performed(state, schema, {});
    const v = state.v, L = Criteria.limits(), R = REF;
    const PH = schema.phases;
    const calc = {}, findings = [], notes = {}, xx = {};
    const val = k => toNum(v[k]);
    const txt = k => (v[k] === undefined || v[k] === null ? '' : String(v[k]).trim());
    const add = f => findings.push(Object.assign({ status: 'info' }, f));
    const reason = txt('meta.reason') || 'Sau lắp đặt';
    const isNew = /^\s*sau\s+lắp\s+đặt|sửa\s+chữa|đại\s+tu/i.test(reason);
    const serialOf = ph => txt(ph === 'A' ? 'meta.serial' : `meta.serial${ph}`) || txt('meta.serial') || '—';
    const gtVal = k => { const gt = /^\s*>/.test(txt(k)); return { gt, m: gt ? toNum(txt(k).replace(/^\s*>\s*/, '')) : val(k) }; };
    const selStatus = e => (e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing');

    // 1. Bên ngoài
    if (txt('visual.text') || txt('visual.eval')) {
      const e = txt('visual.eval');
      add({ sec: 'visual', item: 'Kiểm tra bên ngoài', meas: txt('visual.text') || '—', status: selStatus(e),
        limit: 'Sứ không nứt vỡ, lưỡi dao và tiếp điểm không biến dạng, nối đất chắc chắn', basis: R.dcl, note: e ? '' : 'Chưa chọn kết luận', keys: ['visual.eval'] });
    }

    // 2. Hoạt động cơ khí: theo từng pha; thời gian thao tác: theo NSX
    findGrid(schema, 'dcl.op').rows.forEach(r => PH.forEach(ph => {
      const k = `dcl.op.${r.k}.${ph}`, e = txt(k);
      if (!e) return;
      add({ sec: 'op', item: r.label, loc: `Pha ${ph}`, meas: e, limit: r.k === 'lock' ? 'Liên động đúng, không thao tác được khi sai trình tự' : 'Thao tác nhẹ nhàng, đóng mở hết hành trình',
        status: selStatus(e), basis: R.dcl, keys: [k] });
    }));
    findGrid(schema, 'dcl.time').rows.forEach(r => PH.forEach(ph => {
      const k = `dcl.time.${r.k}.${ph}`, m = val(k);
      if (!ok(m)) return;
      add({ sec: 'op', item: `Thời gian thao tác ${r.k === 'close' ? 'đóng' : 'mở'}`, loc: `Pha ${ph}`, meas: `${fmt(m, 2)} s`, limit: 'Theo NSX', status: 'info', basis: R.nsx, keys: [k] });
    }));

    // 3. Cách điện
    const tIR = val('ir.t');
    findGrid(schema, 'dcl.ir').rows.forEach(r => PH.forEach(ph => {
      const k = `dcl.ir.${r.k}.${ph}`, { gt, m } = gtVal(k);
      if (!ok(m)) return;
      const min = r.main ? L.DCL_IR_MAIN_MIN : L.DCL_IR_CTRL_MIN;
      const u = txt(`dcl.ir.${r.k}.u`) || r.u;
      add({ sec: 'ir', item: r.main ? 'R cách điện phần dẫn điện sơ cấp – đất' : 'R cách điện mạch điều khiển',
        loc: schema.drives === '1' && r.ctrl ? 'Bộ truyền động chung' : `Pha ${ph} – ${serialOf(ph)}`,
        meas: `${gt ? '> ' : ''}${fmt(m, m < 100 ? 1 : 0)} MΩ (${u} V)${ok(tIR) ? ` @${fmt(tIR, 0)} °C` : ''}`, limit: `≥ ${fmt(min, 0)} MΩ`,
        status: m >= min ? 'pass' : 'fail', basis: R.ir, keys: [k] });
    }));

    // 4. Điện trở tiếp xúc: so giới hạn NSX khi có; mạch chính: lệch giữa các pha ≤50 % (khi NSX không quy định)
    const rcG = findGrid(schema, 'dcl.rc');
    const iMin = L.DCL_RC_I_MIN, rated = val('meta.current');
    PH.forEach(ph => {
      const k = `dcl.rc.i.${ph}`, m = val(k);
      if (!ok(m)) return;
      const low = m < iMin - 1e-9;
      add({ sec: 'rc', item: 'Dòng đo điện trở tiếp xúc', loc: `Pha ${ph}`, meas: `${fmt(m, 0)} A DC`, limit: `${fmt(iMin, 0)} A đến dòng định mức${ok(rated) ? ` (${fmt(rated, 0)} A)` : ''}`,
        status: low ? 'warn' : 'pass', basis: R.rc, note: low ? 'Dòng đo nhỏ hơn 100 A: kết quả chỉ để tham khảo.' : '', keys: [k] });
    });
    const rcMax = val('rc.max'), esMax = val('rc.esMax');
    rcG.rows.filter(r => r.k !== 'i').forEach(r => {
      const lim = r.k === 'main' ? rcMax : esMax;
      PH.forEach(ph => {
        const k = `dcl.rc.${r.k}.${ph}`, m = val(k);
        if (!ok(m)) return;
        add({ sec: 'rc', item: r.k === 'main' ? 'R tiếp xúc tiếp điểm chính' : `R tiếp xúc dao tiếp địa ${r.es}`, loc: `Pha ${ph} – ${serialOf(ph)}`, meas: `${fmt(m, 1)} µΩ`,
          limit: ok(lim) ? `≤ ${fmt(lim, 1)} µΩ (NSX)` : r.k === 'main' ? 'Theo NSX; không có: so lệch giữa các pha' : 'Theo NSX (chưa nhập giới hạn)',
          status: ok(lim) ? (m <= lim + 1e-9 ? 'pass' : 'fail') : 'info', basis: R.rc, keys: [k] });
      });
    });
    const xs = PH.map(ph => val(`dcl.rc.main.${ph}`)).filter(ok);
    if (xs.length >= 2) {
      const mn = Math.min(...xs), mx = Math.max(...xs), d = mn > 0 ? (mx - mn) / mn * 100 : NaN;
      if (ok(d)) {
        calc['dcl.rc.dev'] = fmt(d, 1);
        add({ sec: 'rc', item: 'R tiếp xúc tiếp điểm chính — lệch giữa các pha', meas: `${fmt(d, 1)} %`, ref: `Rmin ${fmt(mn, 1)} µΩ, Rmax ${fmt(mx, 1)} µΩ`,
          limit: `(Rmax − Rmin) / Rmin ≤ ${fmt(L.DCL_RC_PHASE, 0)} %${ok(rcMax) ? ' (tham khảo; đã có giới hạn NSX)' : ''}`,
          status: ok(rcMax) ? 'info' : d <= L.DCL_RC_PHASE + 1e-9 ? 'pass' : 'fail', basis: R.rc, keys: PH.map(ph => `dcl.rc.main.${ph}`) });
      }
    }

    // 5. Động cơ: theo NSX — ghi nhận
    const mot = findGrid(schema, 'dcl.motor');
    if (mot) mot.rows.forEach(r => mot.cols.filter(c => c.k !== 'note').forEach(c => {
      const k = `dcl.motor.${r.k}.${c.k}`, { gt, m } = gtVal(k);
      if (!ok(m)) return;
      add({ sec: 'motor', item: r.k === 'ir' ? 'R cách điện cuộn dây động cơ (1000 V DC)' : 'R một chiều cuộn dây động cơ', loc: c.k === 'ABC' ? 'Bộ truyền động chung' : `Pha ${c.k}`,
        meas: `${gt ? '> ' : ''}${fmt(m, 1)} ${r.unit}`, limit: 'Ghi nhận (theo NSX; so sánh giữa các pha và lần trước)', status: 'info', basis: R.nsx, keys: [k] });
    }));

    // 6. Cao áp xoay chiều (DCL ≤35 kV)
    if (txt('hv.text') || txt('hv.eval') || ok(val('hv.u'))) {
      const e = txt('hv.eval');
      const kv = kvOf(v['meta.voltage']), ut = hvTest(kv), need = ok(ut) ? (isNew ? ut : ut * 0.8) : NaN;
      add({ sec: 'hv', item: 'Thử điện áp xoay chiều tăng cao 1 phút',
        meas: `${ok(val('hv.u')) ? `${fmt(val('hv.u'), 1)} kV / ${fmt(ok(val('hv.time')) ? val('hv.time') : 60, 0)} s` : ''}${txt('hv.text') ? ` — ${txt('hv.text')}` : ''}` || '—',
        ref: ok(need) ? `Bảng 23: ${fmt(need, 1)} kV${isNew ? '' : ' (80 %, DCL đã vận hành)'}` : '',
        limit: `Bảng 23${isNew ? '' : ' × 80 % (DCL đã vận hành)'}; không phóng điện`, status: selStatus(e), basis: R.hv,
        note: [e ? '' : 'Chưa chọn kết luận', ok(need) && ok(val('hv.u')) && val('hv.u') < need - 1e-9 ? `Điện áp thử thấp hơn ${fmt(need, 1)} kV theo Bảng 23.` : ''].filter(Boolean).join(' '),
        keys: ['hv.eval'] });
    }

    // 7. Tiếp điểm phụ: giá trị lớn nhất trong ô so với giới hạn theo loại
    const typeB = /200\s*mA/i.test(txt('aux.type'));
    const auxMax = typeB ? L.DCL_AUX_R_B : L.DCL_AUX_R_A;
    findGrid(schema, 'dcl.aux').rows.forEach(r => {
      const k = `dcl.aux.${r.k}.r`, ns = numsIn(txt(k));
      if (!ns.length) return;
      const m = Math.max(...ns);
      add({ sec: 'aux', item: 'R tiếp xúc tiếp điểm phụ', loc: `${r.ph ? `Pha ${r.ph} – ` : ''}${txt(`dcl.aux.${r.k}.clamp`) || `dòng ${r.label}`}${txt(`dcl.aux.${r.k}.ab`) ? ` (${txt(`dcl.aux.${r.k}.ab`)})` : ''}`,
        meas: `${ns.map(x => fmt(x, 2)).join(' / ')} Ω`, limit: `≤ ${fmt(auxMax, 0)} Ω (${typeB ? 'loại 200 mA' : 'loại 2–10 A'})`, status: m <= auxMax + 1e-9 ? 'pass' : 'fail', basis: R.aux, keys: [k] });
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
    if (!failed.length && !warned.length && !missing.length) parts.push('Các hạng mục đã kiểm định, thí nghiệm đạt tiêu chuẩn theo QĐ 1901/QĐ-EVNNPT.');
    const own = Criteria.changedText('DCL');
    if (own) parts.push(own);
    return parts.join(' ');
  }

  window.DclEvaluate = { evaluate, autoConclusion, hvTest, HV_TABLE, REF };
})();
