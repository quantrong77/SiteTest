// Biến dòng điện (TI) kín dầu ≥110 kV — đánh giá theo QĐ 1901 Điều 10 (Bảng 9–13) và số liệu tham chiếu.
// Thiếu số liệu xuất xưởng: lần sau lắp đặt (CSDL) là giá trị khởi đầu (chủ dự án chốt 08/12/2026).
// Tỷ số, R một chiều, R cách điện thứ cấp: khối dùng chung Lõi TI (CtCore.evaluate).
(function () {
  'use strict';

  const { worst, toNum, ok, fmt, sgn, findGrid } = Common;
  const PH = ['A', 'B', 'C'];
  // Căn cứ QĐ 1901 theo hạng mục TI (riêng gói TI; QD.REF là căn cứ hạng mục MBA)
  const REF = {
    ti: 'QĐ 1901 Điều 10 Bảng 9',
    tiIr: 'QĐ 1901 Điều 10, Bảng 10',
    tiTgd: 'QĐ 1901 Điều 10, Bảng 11',
    tiEx: 'QĐ 1901 Điều 10 (từ hóa V~A)',
    tiDcr: 'QĐ 1901 Điều 10 (R một chiều ≤5 %)',
    tiHv: 'QĐ 1901 Điều 10 (thử AC cuộn thứ cấp 3 kV / 1 phút; 80 % khi đã vận hành)',
  };
  // Hướng xử lý khi R cách điện thứ cấp thấp hơn giới hạn (theo hướng dẫn của đơn vị, docs/KE_HOACH_THIET_BI.md)
  const IR_ACTIONS = 'Hướng xử lý: vệ sinh và sấy hộp đấu dây → đo lại → ghi giá trị đo thực tế (không ghi giá trị ngưỡng) → liên hệ NSX → nếu cần, đăng ký thí nghiệm kiểm chứng. Đã vệ sinh, sấy và chờ đo lại: chọn "Kiểm tra lại" ở mục 2.';
  const isoToVn = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(d || '?'); };
  // Tỷ số định mức "600/1", "1200 / 5", "600:1" → { ratio: 600, text }; một số "600" coi là tỷ số
  function nominal(text) {
    const t = String(text || '').trim().replace(/,/g, '.');
    if (!t) return null;
    const m = /^(\d+(?:\.\d+)?)\s*[/:]\s*(\d+(?:\.\d+)?)$/.exec(t);
    const r = m ? +m[1] / +m[2] : toNum(t);
    return ok(r) && r > 0 ? { ratio: r, ratioText: `Định mức ${t}` } : null;
  }
  // Điện áp danh định (kV) đọc từ ô "Điện áp định mức" ("245", "245 kV", "123/230/550"): số đầu tiên
  const kvOf = s => { const m = /(\d+(?:[.,]\d+)?)/.exec(String(s || '')); return m ? +m[1].replace(',', '.') : NaN; };

  // Tiêu chí so với giá trị khởi đầu theo lịch sử CSDL (khóa "ITEM:PARAM" của dòng CSDL; cùng cơ chế với MBA)
  const TREND_RULES = {
    'TI_DCR:R': {
      name: 'R một chiều @75 °C', unit: 'Ω', digits: 4, basis: 'QĐ 1901 Điều 10', norm: true,
      judge: c => ({ status: Math.abs(c.fromBase) > c.L.TI_DCR_DEV ? 'fail' : 'pass', limit: `|lệch| ≤ ${c.L.TI_DCR_DEV} % so với giá trị khởi đầu (cùng nhiệt độ)`,
        actions: 'Hướng xử lý: kiểm tra tiếp xúc đầu cực, cầu đấu, sơ đồ đo và nhiệt độ quy đổi rồi đo lại; nếu vẫn lệch, báo cáo người có thẩm quyền xem xét.' }),
    },
  };

  // opts.history: dòng v_trend_delta (lịch sử đo của 3 máy); opts.sessionId: lần thí nghiệm đang mở
  function evaluate(state, FX, schema, opts) {
    opts = opts || {};
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg, L = Criteria.limits(), R = REF;
    const calc = {}, findings = [], notes = {}, xx = {};
    const val = k => toNum(v[k]);
    const txt = k => (v[k] === undefined || v[k] === null ? '' : String(v[k]).trim());
    const add = f => findings.push(Object.assign({ status: 'info' }, f));
    const reason = txt('meta.reason') || 'Sau lắp đặt';
    // TI mới (ngưỡng "TI mới" của Bảng 11, mức thử 100 %): sau lắp đặt, sau sửa chữa / đại tu
    const isNew = /^\s*sau\s+lắp\s+đặt|sửa\s+chữa|đại\s+tu/i.test(reason);
    const serialOf = ph => txt(ph === 'A' ? 'meta.serial' : `meta.serial${ph}`) || '—';
    const where = ph => `Pha ${ph}`;
    const testDate = Common.isoDate(txt('meta.date')) || '';

    // 1. Kiểm tra bên ngoài
    if (txt('visual.text') || txt('visual.eval')) {
      const e = txt('visual.eval');
      add({ sec: 'visual', item: 'Kiểm tra bên ngoài', meas: txt('visual.text') || '—', status: e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing',
        limit: 'Không nứt vỡ sứ, rò dầu; mức dầu, đầu cực bình thường', basis: R.ti, note: e ? '' : 'Chưa chọn kết luận', keys: ['visual.eval'] });
    }

    // 2. Điện trở cách điện: sơ cấp theo Bảng 10 (điện áp, nhiệt độ); thứ cấp theo NSX, không có thì ≥200 MΩ
    const irG = findGrid(schema, 'ti.ir');
    const tIR = val('ir.t'), kv = kvOf(v['meta.voltage']);
    const priOwn = toNum(cfg.irPriMin);
    PH.forEach(ph => {
      const k = `ti.ir.p.${ph}`, gt = /^\s*>/.test(txt(k)), m = gt ? toNum(txt(k).replace(/^\s*>\s*/, '')) : val(k);
      if (!ok(m)) return;
      const tab = QD.tiIrPriMin(kv, tIR);
      const lim = ok(priOwn) ? { min: priOwn, text: `≥ ${fmt(priOwn, 0)} MΩ (NSX)` }
        : tab ? { min: tab.min, text: `≥ ${fmt(tab.min, 0)} MΩ (Bảng 10, ${tab.cls}, ${fmt(tIR, 0)} °C)` } : null;
      add({ sec: 'ir', item: 'R cách điện cuộn sơ cấp', loc: `${where(ph)} – Sơ cấp – (TC + Vỏ) – ${serialOf(ph)}`, meas: `${gt ? '> ' : ''}${fmt(m, 0)} MΩ`,
        limit: lim ? lim.text : 'Bảng 10 (cần điện áp định mức và nhiệt độ đo)', status: lim ? (m >= lim.min ? 'pass' : 'fail') : 'missing', basis: R.tiIr,
        note: lim ? '' : !ok(tIR) ? 'Thiếu nhiệt độ đo' : 'Chưa nhập điện áp định mức (thông tin chung)', keys: [k] });
    });
    // Giới hạn thứ cấp: nhập riêng cho thiết bị → tiêu chuẩn theo hãng (hãng, kiểu, Um) → QĐ 1901
    const secOwn = toNum(cfg.irSecMin);
    const mk = ok(secOwn) ? null : MakerCriteria.find('TI', 'SEC_IR_MIN', { maker: txt('meta.manuf'), model: txt('meta.type'), kv });
    const secLim = ok(secOwn) ? { min: secOwn, text: `≥ ${fmt(secOwn, 0)} MΩ (NSX, nhập cho thiết bị)` }
      : mk ? { min: mk.value, text: `≥ ${fmt(mk.value, 0)} MΩ (tiêu chuẩn theo hãng: ${mk.label})` }
        : { min: L.TI_SEC_IR_MIN, text: `≥ ${L.TI_SEC_IR_MIN} MΩ (NSX không quy định)` };
    const nIr = findings.length;
    const termOf = row => `${row.w}S1-${row.w}S${row.s}`;
    // Tỷ số định mức theo hàng (nhập ở cột "Tỷ số định mức"): giống nhau cho 3 pha
    const nomOf = new Map();
    const ratioG = findGrid(schema, 'ti.ratio');
    ratioG.rows.forEach(r => nomOf.set(termOf(r), nominal(txt(`ti.ratio.${r.k}.n`))));
    const clsOf = w => String(((cfg.cls || {})[`w${w}`]) || '').trim();
    CtCore.evaluate({ val, txt, add, calc }, {
      prefix: 'ti', sec: 'ir', basis: R.tiIr, phases: PH,
      grids: { ir: Object.assign({}, irG, { rows: irG.rows.filter(r => !r.primary) }) },
      items: { ir: 'R cách điện cuộn thứ cấp' }, where, termOf, serialOf, refOf: () => null,
      irMin: () => secLim, ratioLimit: () => NaN, tDcr: NaN,
    });
    // Thứ cấp không đạt: hướng xử lý; đã vệ sinh, sấy và chờ đo lại → "Kiểm tra lại" (chưa kết luận không đạt)
    const recheck = /đo lại|kiểm tra lại/i.test(txt('ir.recheck'));
    findings.slice(nIr).forEach(f => {
      if (f.status !== 'fail') return;
      if (recheck) Object.assign(f, { status: 'warn', recheck: true, note: `${f.note ? f.note + ' ' : ''}Kiểm tra lại: đã vệ sinh, sấy hộp đấu dây, chờ đo lại.` });
      else f.note = `${f.note ? f.note + ' ' : ''}${IR_ACTIONS}`;
      f.keys = (f.keys || []).concat('ir.recheck');
    });
    // 6. Tỷ số biến: sai số so với tỷ số định mức; giới hạn theo cấp chính xác của cuộn (IEC 61869-2)
    CtCore.evaluate({ val, txt, add, calc }, {
      prefix: 'ti', sec: 'ratio', basis: 'QĐ 1901 Điều 10 Bảng 9; cấp chính xác IEC 61869-2', phases: PH,
      grids: { ratio: ratioG }, items: { ratio: 'Tỷ số biến' }, where, termOf, serialOf, nameplateRatio: true, iecErr: true,
      refOf: (ph, term) => nomOf.get(term) || null,
      irMin: () => secLim, ratioLimit: row => CtCore.classLimit(clsOf(row.w)), tDcr: NaN,
      noRefNote: term => `Chưa nhập tỷ số định mức cho ${term}`,
    });
    // 7. R một chiều quy về 75 °C: so với xuất xưởng / giá trị khởi đầu ≤5 % (dòng Xu hướng khi CSDL có lịch sử)
    CtCore.evaluate({ val, txt, add, calc }, {
      prefix: 'ti', sec: 'dcr', basis: R.tiDcr, phases: PH,
      grids: { dcr: findGrid(schema, 'ti.dcr') }, items: { dcr: 'R một chiều cuộn thứ cấp' }, where, termOf, serialOf,
      refOf: () => null, dcrMaxDev: L.TI_DCR_DEV, irMin: () => secLim, ratioLimit: () => NaN, tDcr: val('dcr.t'),
    });
    CtCore.r75Calc(findGrid(schema, 'ti.dcr75'), val('dcr.t'), val, calc, 4);

    // 3. tgδ và điện dung: Bảng 11 (TI mới ≤0,5 %, vận hành ≤1 %); ≥0,7 % → đo 1 năm/lần
    const tgdMax = isNew ? L.TI_TGD_NEW : L.TI_TGD_OPER;
    ['tgd.s1', 'tgd.s2'].forEach(gid => {
      const g = findGrid(schema, gid);
      g.rows.forEach(r => {
        const k = `${gid}.${r.k}.tgd`, m = val(k);
        if (!ok(m)) return;
        const diag = txt(`${gid}.${r.k}.d`) || g.cols.find(c => c.k === 'd').placeholder;
        const st = m > tgdMax ? 'fail' : m >= L.TI_TGD_YEARLY ? 'warn' : 'pass';
        const c = val(`${gid}.${r.k}.c`);
        add({ sec: 'tgd', item: 'tgδ cuộn sơ cấp', loc: `${where(r.k)} – ${g.title} (${diag}) – ${serialOf(r.k)}`,
          meas: `${fmt(m, 3)} %${ok(val('tgd.t')) ? ` @${fmt(val('tgd.t'), 1)} °C` : ''}${ok(c) ? `; C = ${fmt(c, 1)} pF` : ''}`,
          limit: `≤ ${fmt(tgdMax, 1)} % (${isNew ? 'TI mới' : 'TI trong vận hành'})`, status: st, basis: R.tiTgd,
          note: (st === 'warn' ? `tgδ ≥ ${fmt(L.TI_TGD_YEARLY, 1)} %: đo tgδ 1 năm/lần để đánh giá xu hướng. ` : '')
            + 'Đánh giá theo giá trị đo khi NSX không hướng dẫn quy đổi về 20 °C (Bảng 11 ghi chú).',
          keys: [k] });
      });
    });

    // 4. Đặc tính từ hóa: ghi nhận, so XX / lần trước; điện áp nâng không quá 3000 V (mới) / 2400 V (đã vận hành)
    const uMax = isNew ? L.TI_EXC_U_NEW : L.TI_EXC_U_OPER;
    PH.forEach(ph => {
      const g = findGrid(schema, `ti.ex.${ph}`);
      if (!g) return;
      const us = [], keys = [];
      g.rows.forEach(r => g.cols.forEach(c => {
        const k = `${g.id}.${r.k}.${c.k}`;
        if (!txt(k)) return;
        keys.push(k);
        if (r.k.endsWith('u') && ok(val(k))) us.push(val(k));
      }));
      if (!keys.length) return;
      const top = us.length ? Math.max(...us) : NaN;
      add({ sec: 'ex', item: 'Đặc tính từ hóa V~A', loc: `${where(ph)} – ${serialOf(ph)}`, meas: `${keys.length} giá trị${ok(top) ? `; U lớn nhất ${fmt(top, 1)} V` : ''}`,
        limit: `Điện áp nâng ≤ ${uMax} V; so với XX / lần trước`, status: ok(top) && top > uMax ? 'warn' : 'info', basis: R.tiEx,
        note: ok(top) && top > uMax ? `Điện áp nâng vượt ${uMax} V (${isNew ? 'TI mới' : 'TI đã vận hành'})` : 'QĐ 1901 không nêu ngưỡng — xem xu hướng và so sánh 3 pha',
        keys });
    });

    // 5. Cực tính
    if (txt('pol.text') || txt('pol.eval')) {
      const e = txt('pol.eval');
      add({ sec: 'pol', item: 'Ký hiệu đầu cực tính', meas: txt('pol.text') || '—', status: e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing',
        limit: 'Đúng ký hiệu P1, P2; S1', basis: R.ti, note: e ? '' : 'Chưa chọn kết luận', keys: ['pol.eval'] });
    }

    // 8. Thử điện áp xoay chiều cuộn thứ cấp: 3 kV / 1 phút (TI mới), 80 % khi đã vận hành
    const hvReq = isNew ? L.TI_SEC_HV_KV : L.TI_SEC_HV_KV * L.TI_HV_OPER_PCT / 100;
    PH.forEach(ph => {
      const ku = `hv.meas.${ph}.u`, kt = `hv.meas.${ph}.t`, kr = `hv.meas.${ph}.res`;
      const u = val(ku), t = val(kt), res = txt(kr);
      if (!ok(u) && !res) return;
      const bad = /không|hỏng|phóng|fail/i.test(res);
      const short = (ok(u) && u < hvReq - 1e-9) || (ok(t) && t < 60);
      add({ sec: 'hv', item: 'Thử điện áp AC cuộn thứ cấp', loc: `${where(ph)} – ${serialOf(ph)}`,
        meas: `${ok(u) ? `${fmt(u, 2)} kV` : '?'}${ok(t) ? ` / ${fmt(t, 0)} s` : ''}${res ? ` — ${res}` : ''}`,
        limit: `${fmt(hvReq, 1)} kV / 60 s, không phóng điện`, status: bad ? 'fail' : !res ? 'missing' : short ? 'warn' : 'pass', basis: R.tiHv,
        note: bad ? '' : !res ? 'Chưa ghi kết quả thử' : short ? 'Điện áp / thời gian thử thấp hơn mức quy định' : '', keys: [ku, kr] });
    });

    // Tiêu chí so với giá trị khởi đầu theo lịch sử CSDL
    const history = Array.isArray(opts.history) ? opts.history : [];
    if (history.length && typeof TrendInline !== 'undefined') {
      let pack = null;
      const blank = Object.fromEntries(schema.sections.map(s => [s.id, { status: null, text: '', counts: {} }]));
      try { pack = TiRows.fieldRows(state, { calc, findings: [], sec: blank }, schema, { withKey: true }); } catch (_) { pack = null; }
      if (pack) {
        const serialOfRef = new Map(pack.refs.map(r => [r.key, r.serial_no]));
        const hostOf = new Map();
        findings.forEach(fd => (fd.keys || []).forEach(k => { if (!hostOf.has(k)) hostOf.set(k, fd); }));
        const byKey = new Map();
        history.forEach(h => { if (!TREND_RULES[`${h.item}:${h.param}`]) return; const k = TrendInline.keyOf(h); (byKey.get(k) || byKey.set(k, []).get(k)).push(h); });
        pack.rows.forEach(row => {
          const rule = TREND_RULES[`${row.item}:${row.param}`];
          if (!rule || !row.key) return;
          const norm = Number.isFinite(row.value_norm) ? row.value_norm : null;
          if (rule.norm && norm === null) return;
          const cur = norm !== null ? norm : row.value;
          const group = byKey.get(TrendInline.keyOf(row));
          if (!ok(cur) || !group) return;
          const s = TrendInline.series(group, Object.assign({}, row, { serial_no: serialOfRef.get(row.eq), value_cmp: cur, cmp_basis: norm !== null ? 'norm' : 'raw' }),
            { sessionId: opts.sessionId, testDate });
          if (!s || !Number.isFinite(s.fromBase)) return;
          const j = rule.judge({ fromBase: s.fromBase, fromPrevious: s.fromPrevious, base: s.base, cur, L, isNew });
          const host = hostOf.get(row.key);
          const bad = j.status === 'fail';
          add({ sec: host ? host.sec : 'dcr', item: `Xu hướng ${rule.name}`, loc: host ? host.loc : '', meas: `${fmt(cur, rule.digits)} ${rule.unit}`,
            ref: `${TrendInline.baseInfo(s.base, row.item).name} ${isoToVn(s.base.test_date)}: ${fmt(+s.base.value_cmp, rule.digits)} ${rule.unit}`,
            dev: `${sgn(s.fromBase, 2)} %`, limit: j.limit, status: j.status, basis: rule.basis, trend: true, trendFail: bad || undefined,
            note: bad ? j.actions : `So với ${s.history.length} lần đo trước trong CSDL.`, keys: [row.key] });
          // dòng R một chiều "lưu làm giá trị khởi đầu" khi CSDL đã có giá trị khởi đầu → trỏ sang dòng xu hướng
          if (host && /lưu làm giá trị khởi đầu/.test(host.note || '')) host.note = 'Đã có giá trị khởi đầu trong CSDL: xem dòng Xu hướng.';
        });
      }
    }

    // Tổng hợp theo hạng mục
    const sec = {};
    for (let i = findings.length - 1; i >= 0; i--) if (Report.isSkipped(state, findings[i].sec)) findings.splice(i, 1);
    schema.sections.forEach(s => { sec[s.id] = { status: null, counts: { pass: 0, warn: 0, fail: 0, missing: 0, info: 0 } }; });
    findings.forEach(f => { const S = sec[f.sec]; if (!S) return; S.counts[f.status]++; S.status = worst(S.status, f.status); });
    Object.values(sec).forEach(S => {
      S.text = !S.status ? '' : S.status === 'fail' ? 'Không đạt' : S.status === 'warn' ? 'Cần xem xét' : S.status === 'missing' ? 'Thiếu dữ liệu' : 'Đạt';
    });
    // R cách điện thứ cấp chờ đo lại (không còn dòng không đạt nào khác của hạng mục): ghi "Kiểm tra lại"
    if (sec.ir && sec.ir.status === 'warn' && findings.some(f => f.sec === 'ir' && f.recheck)) sec.ir.text = 'Kiểm tra lại';
    schema.sections.forEach(s => { if (Report.isSkipped(state, s.id)) Object.assign(sec[s.id], { skipped: true, text: 'Không thực hiện' }); });
    return { calc, findings, sec, notes, xx };
  }

  function autoConclusion(res, schema) {
    const by = st => schema.sections.filter(s => res.sec[s.id] && res.sec[s.id].status === st).map(s => `${s.no}. ${s.title}`);
    const failed = by('fail'), warned = by('warn'), missing = by('missing');
    if (!schema.sections.some(s => res.sec[s.id] && res.sec[s.id].status)) return '';
    const parts = [];
    if (failed.length) parts.push(`Hạng mục chưa đạt: ${failed.join('; ')}. Đề nghị kiểm tra, thí nghiệm bổ sung và báo cáo người có thẩm quyền xem xét trước khi đóng điện.`);
    const trendBad = [...new Set(res.findings.filter(f => f.trendFail).map(f => f.item.replace(/^Xu hướng /, '')))];
    if (trendBad.length) parts.push(`Xu hướng vượt tiêu chí QĐ 1901 so với giá trị khởi đầu: ${trendBad.join('; ')}.`);
    if (warned.length) parts.push(`Hạng mục cần theo dõi/xem xét: ${warned.join('; ')}.`);
    if (missing.length) parts.push(`Hạng mục còn thiếu dữ liệu đánh giá: ${missing.join('; ')}.`);
    if (!failed.length && !warned.length && !missing.length) parts.push('Các hạng mục đã thí nghiệm đạt tiêu chuẩn theo QĐ 1901/QĐ-EVNNPT.');
    const own = Criteria.changedText('TI');
    if (own) parts.push(own);
    return parts.join(' ');
  }

  window.TiEvaluate = { evaluate, autoConclusion, nominal, kvOf, TREND_RULES, REF };
})();
