// Biến điện áp kiểu tụ (TU, CVT) — đánh giá theo QĐ 1901 Điều 11 (Bảng 14 mục II, Bảng 16) và số liệu tham chiếu.
// Thiếu số liệu xuất xưởng: lần sau lắp đặt (CSDL) là giá trị khởi đầu (chủ dự án chốt 08/12/2026).
(function () {
  'use strict';

  const { worst, toNum, ok, fmt, sgn, devPct, ratioErr, findGrid } = Common;
  const REF = {
    tu: 'QĐ 1901 Điều 11 Bảng 14 mục II',
    tuIr: 'QĐ 1901 Điều 11 (sơ cấp loại tụ >50 MΩ; thứ cấp theo NSX, không có thì >200 MΩ)',
    tuDcr: 'QĐ 1901 Điều 11 (R một chiều ≤5 % so với xuất xưởng)',
    tuTgd: 'QĐ 1901 Điều 11, Bảng 16',
    tuCap: 'QĐ 1901 Điều 11 (điện dung ≤5 % so với xuất xưởng; −5 … +10 % định mức)',
  };
  const IR_ACTIONS = 'Hướng xử lý: vệ sinh và sấy hộp đấu dây → đo lại → ghi giá trị đo thực tế (không ghi giá trị ngưỡng) → liên hệ NSX → nếu cần, đăng ký thí nghiệm kiểm chứng. Đã vệ sinh, sấy và chờ đo lại: chọn "Kiểm tra lại" ở mục 2.';
  const isoToVn = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(d || '?'); };
  const kvOf = s => { const m = /(\d+(?:[.,]\d+)?)/.exec(String(s || '')); return m ? +m[1].replace(',', '.') : NaN; };

  // Giới hạn sai số tỷ số (%) theo cấp chính xác cuộn TU (IEC 61869-3): đo lường 0,1 … 3; bảo vệ 3P → 3 %, 6P → 6 %. Không đọc được → NaN.
  function classLimit(cls) {
    const c = String(cls == null ? '' : cls).trim().toUpperCase().replace(',', '.').replace(/\s+/g, '');
    let m = /^(3|6)P$/.exec(c);
    if (m) return +m[1];
    m = /^(0\.1|0\.2|0\.5|1|3)$/.exec(c);
    return m ? +m[1] : NaN;
  }
  // Giới hạn tgδ khối tụ theo loại điện môi (Bảng 16; TU đã vận hành theo đoạn tiếp sau Bảng 16)
  function capTgdMax(diel, isNew, L) {
    const d = String(diel || 'N.1').replace(/\s+/g, '').toUpperCase();
    const g = d === 'N.4' ? 'N4' : d === 'N.2' || d === 'N.3' ? 'N23' : 'N1';
    return { max: L[`TU_TGD_${g}_${isNew ? 'NEW' : 'OPER'}`], label: `điện môi ${d === 'N.2' || d === 'N.3' || d === 'N.4' ? d : 'N.1'}, ${isNew ? 'TU mới' : 'TU đã vận hành'}` };
  }
  // Điện áp và tỷ số định mức (mục 5): Uđm HV (kV) → pha = Uđm HV × 1000 / √3; Uđm LVk (V) ÷ √3 hoặc ÷ 3 → pha;
  // Kđm cuộn k = Uđm HV pha / Uđm LVk pha. Ô trống → theo nameplate ("Tỷ số biến" thông tin chung); không có nameplate →
  // ô tỷ số định mức cũ tu.ratio.n.wk (biên bản lưu trước đây). → { hv: V, lv: [V…], kn: […], src: ['nhập' | 'nameplate' | 'cũ'] }
  function rated(v, n) {
    const num = k => toNum(v[k]);
    const pl = TuSchema.plate(v['meta.ratio']);
    const hvIn = num('tu.rated.hv.u');
    const hv = ok(hvIn) && hvIn > 0 ? hvIn * 1000 / Math.sqrt(3) : pl[0];
    const out = { hv: ok(hv) ? hv : NaN, lv: [], kn: [], src: [] };
    for (let w = 1; w <= n; w++) {
      const lvIn = num(`tu.rated.w${w}.u`);
      const lv = ok(lvIn) && lvIn > 0 ? lvIn / TuSchema.lvDivisor(v[`tu.rated.w${w}.div`]) : pl[w];
      let kn = ok(out.hv) && ok(lv) && lv > 0 ? out.hv / lv : NaN, src = ok(hvIn) || ok(lvIn) ? 'nhập' : 'nameplate';
      if (!ok(kn)) {
        const old = toNum(String(v[`tu.ratio.n.w${w}`] || '').replace(/^(\d+(?:[.,]\d+)?)\s*[/:]\s*(\d+(?:[.,]\d+)?)$/, (_, a, b) => String(toNum(a) / toNum(b))));
        if (ok(old) && old > 0) { kn = old; src = 'cũ'; }
      }
      out.lv.push(ok(lv) ? lv : NaN); out.kn.push(kn); out.src.push(src);
    }
    return out;
  }
  // Đo tỷ số ở điện áp thấp (bảng tu.rlv): U thứ cấp đo lần 1, 2 → trung bình; tỷ số đo = U thí nghiệm / U trung bình;
  // U thứ cấp quy đổi = U trung bình × U sơ cấp định mức / U thí nghiệm. Ghi kết quả tính vào calc; trả { 'A.w1': tỷ số đo }.
  function lowVoltage(v, schema, calc, uPri) {
    const g = findGrid(schema, 'tu.rlv');
    if (!g) return {};
    const num = k => toNum(v[k]);
    const utAll = num('tu.rlv.ut'), out = {};
    g.rows.forEach(r => {
      const b = `tu.rlv.${r.k}`;
      if (ok(utAll)) calc[`${b}.ut`] = fmt(utAll, 3);
      const us = [num(`${b}.u1`), num(`${b}.u2`)].filter(x => ok(x) && x > 0);
      if (!us.length) return;
      const avg = us.reduce((a, x) => a + x, 0) / us.length;
      calc[`${b}.avg`] = fmt(avg, 3);
      const ut = ok(num(`${b}.ut`)) ? num(`${b}.ut`) : utAll;
      if (!ok(ut) || ut <= 0) return;
      const m = ut * 1000 / avg;
      calc[`${b}.m`] = fmt(m, 2);
      if (ok(uPri)) calc[`${b}.q`] = fmt(avg * uPri / (ut * 1000), 3);
      out[`${r.ph}.w${r.w}`] = m;
    });
    return out;
  }
  // Điện dung định mức: ô "C nhà chế tạo" của hàng; sơ đồ 1 / Ctổng để trống → số đầu tiên của ô "Điện dung" (nameplate)
  const capNameplate = text => { const m = /(\d+(?:[.,]\d+)?)/.exec(String(text || '')); return m ? +m[1].replace(',', '.') : NaN; };

  // Tiêu chí so với giá trị khởi đầu theo lịch sử CSDL (khóa "ITEM:PARAM" của dòng CSDL)
  const TREND_RULES = {
    'TU_DCR:R': {
      name: 'R một chiều @75 °C', unit: 'mΩ', digits: 2, basis: REF.tuDcr, norm: true,
      judge: c => ({ status: Math.abs(c.fromBase) > c.L.TU_DCR_DEV ? 'fail' : 'pass', limit: `|lệch| ≤ ${c.L.TU_DCR_DEV} % so với giá trị khởi đầu (cùng nhiệt độ)`,
        actions: 'Hướng xử lý: kiểm tra tiếp xúc đầu cực, cầu đấu, sơ đồ đo và nhiệt độ quy đổi rồi đo lại; nếu vẫn lệch, báo cáo người có thẩm quyền xem xét.' }),
    },
    'TU_TGD:C': {
      name: 'Điện dung', unit: 'pF', digits: 1, basis: REF.tuCap,
      judge: c => ({ status: Math.abs(c.fromBase) > c.L.TU_C_DEV ? 'fail' : 'pass', limit: `|lệch| ≤ ${c.L.TU_C_DEV} % so với xuất xưởng / giá trị khởi đầu`,
        actions: 'Hướng xử lý: kiểm tra sơ đồ đo, nhiệt độ (quy đổi theo đồ thị NSX nếu có) rồi đo lại; điện dung thay đổi có thể do đánh thủng phần tử tụ — báo cáo người có thẩm quyền, liên hệ NSX.' }),
    },
  };

  // opts.history: dòng v_trend_delta (lịch sử đo của các máy); opts.sessionId: lần thí nghiệm đang mở
  function evaluate(state, FX, schema, opts) {
    opts = opts || {};
    state = Report.performed(state, schema, {});
    const v = state.v, cfg = state.cfg, L = Criteria.limits(), R = REF;
    const PH = schema.phases || TuSchema.phasesOf(cfg);
    const calc = {}, findings = [], notes = {}, xx = {};
    const val = k => toNum(v[k]);
    const txt = k => (v[k] === undefined || v[k] === null ? '' : String(v[k]).trim());
    const add = f => findings.push(Object.assign({ status: 'info' }, f));
    const reason = txt('meta.reason') || 'Sau lắp đặt';
    const isNew = /^\s*sau\s+lắp\s+đặt|sửa\s+chữa|đại\s+tu/i.test(reason);
    const serialOf = ph => txt(ph === 'A' ? 'meta.serial' : `meta.serial${ph}`) || '—';
    const where = ph => `Pha ${ph}`;
    const testDate = Common.isoDate(txt('meta.date')) || '';
    const kv = kvOf(v['meta.voltage']);
    const gtVal = k => { const gt = /^\s*>/.test(txt(k)); return { gt, m: gt ? toNum(txt(k).replace(/^\s*>\s*/, '')) : val(k) }; };

    // 1. Kiểm tra bên ngoài
    if (txt('visual.text') || txt('visual.eval')) {
      const e = txt('visual.eval');
      add({ sec: 'visual', item: 'Kiểm tra bên ngoài', meas: txt('visual.text') || '—', status: e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing',
        limit: 'Không nứt vỡ sứ, không rỉ chất điện môi (rỉ → thay thế ngay)', basis: R.tu, note: e ? '' : 'Chưa chọn kết luận', keys: ['visual.eval'] });
    }

    // 2. Điện trở cách điện: sơ cấp loại tụ >50 MΩ (hoặc NSX); thứ cấp theo NSX → theo hãng → >200 MΩ
    const irG = findGrid(schema, 'tu.ir');
    const priOwn = toNum(cfg.irPriMin);
    const priLim = ok(priOwn) ? { min: priOwn, text: `≥ ${fmt(priOwn, 0)} MΩ (NSX)` } : { min: L.TU_PRI_IR_MIN, text: `> ${fmt(L.TU_PRI_IR_MIN, 0)} MΩ (TU kiểu tụ, NSX không quy định)` };
    const secOwn = toNum(cfg.irSecMin);
    const mk = ok(secOwn) ? null : MakerCriteria.find('TU', 'SEC_IR_MIN', { maker: txt('meta.manuf'), model: txt('meta.type'), kv });
    const secLim = ok(secOwn) ? { min: secOwn, text: `≥ ${fmt(secOwn, 0)} MΩ (NSX, nhập cho thiết bị)` }
      : mk ? { min: mk.value, text: `≥ ${fmt(mk.value, 0)} MΩ (tiêu chuẩn theo hãng: ${mk.label})` }
        : { min: L.TU_SEC_IR_MIN, text: `> ${L.TU_SEC_IR_MIN} MΩ (NSX không quy định)` };
    irG.rows.forEach(r => PH.forEach(ph => {
      const k = `tu.ir.${r.k}.${ph}`, { gt, m } = gtVal(k);
      if (!ok(m)) return;
      const lim = r.primary ? priLim : secLim;
      const pass = m >= lim.min;
      const f = { sec: 'ir', item: r.primary ? 'R cách điện sơ cấp' : 'R cách điện cuộn thứ cấp', loc: `${where(ph)} – ${r.label.split(' –')[0]} – ${serialOf(ph)}`,
        meas: `${gt ? '> ' : ''}${fmt(m, 0)} MΩ${ok(val('ir.t')) ? ` @${fmt(val('ir.t'), 0)} °C` : ''}`, limit: lim.text, status: pass ? 'pass' : 'fail', basis: R.tuIr, keys: [k] };
      if (!pass && !r.primary) f.secondary = true;
      add(f);
    }));
    const recheck = /đo lại|kiểm tra lại/i.test(txt('ir.recheck'));
    findings.filter(f => f.secondary).forEach(f => {
      delete f.secondary;
      if (recheck) Object.assign(f, { status: 'warn', recheck: true, note: 'Kiểm tra lại: đã vệ sinh, sấy hộp đấu dây, chờ đo lại.' });
      else f.note = IR_ACTIONS;
      f.keys = f.keys.concat('ir.recheck');
    });

    // 3. R một chiều cuộn thứ cấp (mΩ): quy về 75 °C; so với xuất xưởng / giá trị khởi đầu ≤5 % (dòng Xu hướng khi CSDL có lịch sử)
    const tD = val('dcr.t');
    CtCore.r75Calc(findGrid(schema, 'tu.dcr75'), tD, val, calc, 2);
    findGrid(schema, 'tu.dcr').rows.forEach(r => PH.forEach(ph => {
      const k = `tu.dcr.${r.k}.${ph}`, m = val(k);
      if (!ok(m)) return;
      const m75 = ok(tD) ? QD.convDCR(m, tD, 75) : NaN;
      add({ sec: 'dcr', item: 'R một chiều cuộn thứ cấp', loc: `${where(ph)} – ${r.label} – ${serialOf(ph)}`, meas: `${fmt(m)} mΩ @${ok(tD) ? fmt(tD, 1) : '?'} °C`,
        conv: ok(m75) ? `${fmt(m75)} mΩ @75 °C` : '', limit: `|lệch| ≤ ${fmt(L.TU_DCR_DEV, 0)} % so với xuất xưởng / giá trị khởi đầu (cùng nhiệt độ)`,
        status: ok(tD) ? 'info' : 'missing', basis: R.tuDcr,
        note: ok(tD) ? 'Không có số liệu xuất xưởng trên biên bản → lưu làm giá trị khởi đầu' : 'Thiếu nhiệt độ đo', keys: [k] });
    }));
    // so sánh giữa các pha cùng cuộn: chỉ ghi nhận (QĐ 1901 không nêu ngưỡng)
    if (PH.length > 1) findGrid(schema, 'tu.dcr').rows.forEach(r => {
      const sp = QD.phaseSpread(PH.map(ph => val(`tu.dcr.${r.k}.${ph}`)));
      if (sp !== null) add({ sec: 'dcr', item: 'Chênh lệch R một chiều giữa các pha', loc: r.label, meas: `${fmt(sp, 2)} %`, limit: 'Ghi nhận (QĐ 1901 không nêu ngưỡng)', status: 'info', basis: R.tuDcr });
    });

    // 4. Cực tính
    if (txt('pol.text') || txt('pol.eval')) {
      const e = txt('pol.eval');
      add({ sec: 'pol', item: 'Ký hiệu đầu cực tính', meas: txt('pol.text') || '—', status: e === 'Đạt' ? 'pass' : e === 'Không đạt' ? 'fail' : 'missing',
        limit: 'Đúng ký hiệu A, N; a, n; da, dn', basis: R.tu, note: e ? '' : 'Chưa chọn kết luận', keys: ['pol.eval'] });
    }

    // 5. Tỷ số biến: sai số so với tỷ số định mức của cuộn; vượt cấp chính xác → cần xem xét (đo ở điện áp thấp, không thay
    // cho kiểm tra đo lường — xác định sai số cơ bản, Bảng 14 mục 12)
    const rt = rated(v, schema.windings);
    if (ok(rt.hv)) calc['tu.rated.hv.p'] = fmt(rt.hv, 3);
    rt.lv.forEach((x, i) => { if (ok(x)) calc[`tu.rated.w${i + 1}.p`] = fmt(x, 3); });
    rt.kn.forEach((x, i) => { if (ok(x)) calc[`tu.rated.w${i + 1}.kn`] = fmt(x, 2); });
    const lowV = lowVoltage(v, schema, calc, rt.hv);
    const clsPlate = TuSchema.classes(v['meta.class']);
    for (let w = 1; w <= schema.windings; w++) {
      const nom = rt.kn[w - 1];
      const cls = String(((cfg.cls || {})[`w${w}`]) || clsPlate[w - 1] || '').trim();
      const lim = classLimit(cls);
      PH.forEach(ph => {
        const k = `tu.ratio.${ph}.w${w}`, typed = val(k), fromLow = !ok(typed) && ok(lowV[`${ph}.w${w}`]);
        const m = fromLow ? lowV[`${ph}.w${w}`] : typed;
        if (!ok(m)) return;
        if (fromLow) calc[k] = fmt(m, 2);
        const eAuto = ratioErr(m, nom);
        if (ok(eAuto)) calc[`${k}e`] = fmt(eAuto, 3);
        const e = ok(val(`${k}e`)) ? val(`${k}e`) : eAuto;
        const over = ok(lim) && ok(e) && Math.abs(e) > lim;
        add({ sec: 'ratio', item: 'Tỷ số biến', loc: `${where(ph)} – cuộn ${w} (${TuSchema.termOf(cfg, w)}) – ${serialOf(ph)}`,
          meas: `${fmt(m, 2)}${ok(e) ? ` (sai số ${sgn(e, 3)} %)` : ''}${fromLow ? ` — đo ở ${fmt(ok(val(`tu.rlv.${ph}w${w}.ut`)) ? val(`tu.rlv.${ph}w${w}.ut`) : val('tu.rlv.ut'), 2)} kV, quy đổi` : ''}`, ref: ok(nom) ? `Định mức ${fmt(nom, 2)}` : '',
          limit: ok(lim) ? `|sai số| ≤ ${fmt(lim, 1)} % (cấp ${cls})` : 'Đúng tỷ số nhãn mác',
          status: !ok(e) ? (ok(nom) ? 'info' : 'missing') : over ? 'warn' : ok(lim) ? 'pass' : 'info', basis: `${R.tu}; cấp chính xác IEC 61869-3`,
          note: !ok(nom) ? `Chưa có tỷ số định mức cuộn ${w}: nhập Uđm HV, Uđm LV${w} ở bảng điện áp định mức mục 5 hoặc ô "Tỷ số biến" của thông tin chung`
            : over ? 'Sai số vượt cấp chính xác khi đo ở điện áp thấp: kiểm tra sơ đồ đo; đánh giá sai số cơ bản thuộc kiểm tra đo lường (Bảng 14 mục 12).' : '',
          keys: [k] });
      });
    }

    // 6. tgδ và điện dung: sơ đồ 1 — cả TU ≤1 %; sơ đồ 2, 3, 4 — từng tầng / khối tụ theo loại điện môi (Bảng 16). ≥0,7 % → đo 1 năm/lần.
    // Điện dung so với định mức −5 … +10 %; so với xuất xưởng / giá trị khởi đầu ≤5 % (dòng Xu hướng).
    const g = findGrid(schema, `tgd.s${schema.diagram}`);
    const capLim = capTgdMax(cfg.diel, isNew, L);
    const tT = val('tgd.t');
    g.rows.forEach(r => {
      const base = `${g.id}.${r.k}`, m = val(`${base}.tgd`), c = val(`${base}.c`);
      const diag = txt(`${base}.d`) || g.cols.find(x => x.k === 'd').placeholder;
      const whole = schema.diagram === 1;
      const obj = txt(`${base}.o`), capLbl = r.capName ? (obj && obj !== r.capName ? `${r.capName} (${obj})` : r.capName) : '';
      const loc = `${where(r.ph)}${capLbl ? ` – ${capLbl}` : ''} (${diag}) – ${serialOf(r.ph)}`;
      if (ok(m)) {
        const max = whole ? L.TU_TGD_TOTAL : capLim.max;
        const st = m > max ? 'fail' : m >= L.TU_TGD_YEARLY ? 'warn' : 'pass';
        add({ sec: 'tgd', item: whole ? 'tgδ toàn bộ TU' : 'tgδ khối tụ', loc, meas: `${fmt(m, 3)} %${ok(tT) ? ` @${fmt(tT, 1)} °C` : ''}`,
          limit: `≤ ${fmt(max, 2)} % (${whole ? 'toàn bộ TU gồm khối điện từ' : capLim.label})`, status: st, basis: R.tuTgd,
          note: (st === 'warn' ? `tgδ ≥ ${fmt(L.TU_TGD_YEARLY, 1)} %: đo tgδ 1 năm/lần để đánh giá xu hướng. ` : '')
            + 'Đánh giá theo giá trị đo khi NSX không hướng dẫn quy đổi về 20 °C (Điều 11 ghi chú).', keys: [`${base}.tgd`] });
      }
      if (ok(c)) {
        const own = val(`${base}.cn`);
        const cn = ok(own) ? own : (whole || r.cap === 'ct') ? capNameplate(v['meta.cap']) : NaN;
        const d = ok(cn) && cn > 0 ? devPct(c, cn) : NaN;
        const bad = ok(d) && (d < L.TU_C_NP_LOW - 1e-9 || d > L.TU_C_NP_HIGH + 1e-9);
        add({ sec: 'tgd', item: 'Điện dung', loc, meas: `${fmt(c, 1)} pF`, ref: ok(cn) ? `Định mức ${fmt(cn, 1)} pF${ok(own) ? '' : ' (nameplate)'}` : '',
          dev: ok(d) ? `${sgn(d, 2)} %` : '', limit: `${fmt(L.TU_C_NP_LOW, 0)} … +${fmt(L.TU_C_NP_HIGH, 0)} % định mức; ≤ ${fmt(L.TU_C_DEV, 0)} % so với xuất xưởng`,
          status: ok(d) ? (bad ? 'fail' : 'pass') : 'missing', basis: R.tuCap,
          note: ok(d) ? '' : 'Chưa có điện dung định mức (cột C nhà chế tạo hoặc ô "Điện dung" của thông tin chung)', keys: [`${base}.c`] });
      }
    });

    // Tiêu chí so với giá trị khởi đầu theo lịch sử CSDL
    const history = Array.isArray(opts.history) ? opts.history : [];
    if (history.length && typeof TrendInline !== 'undefined') {
      let pack = null;
      const blank = Object.fromEntries(schema.sections.map(s => [s.id, { status: null, text: '', counts: {} }]));
      try { pack = TuRows.fieldRows(state, { calc, findings: [], sec: blank }, schema, { withKey: true }); } catch (_) { pack = null; }
      if (pack) {
        const serialOfRef = new Map(pack.refs.map(x => [x.key, x.serial_no]));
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
    const own = Criteria.changedText('TU');
    if (own) parts.push(own);
    return parts.join(' ');
  }

  window.TuEvaluate = { evaluate, rated, autoConclusion, classLimit, capTgdMax, kvOf, TREND_RULES, REF };
})();
