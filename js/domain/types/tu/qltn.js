// TU: ánh xạ số liệu biên bản sang phiếu nhập "Thí nghiệm biến điện áp kiểu tụ" trên trang Quản lý thí nghiệm (QLTN) của đơn vị
// (mã ô LAB_BIEN_DIEN_AP_KIEU_TU_…). Hàm thuần: trả danh sách { name, label, value, group } — giá trị như ghi vào BBTN
// (R một chiều là số đo kèm nhiệt độ đo, sai số tỷ số app tính khi không nhập). Điền vào trang QLTN do dấu trang
// "Điền từ SiteTest" (js/ui/qltn-ui.js) làm trong trình duyệt của người dùng; app không gửi gì tới QLTN.
// Phiếu có bảng riêng cho 2, 3, 4 cuộn nhị thứ ở mục 2, 3, 5 (TU 1 cuộn dùng bảng 2 cuộn) và bảng tgδ cho sơ đồ 1, 2,
// 3, 4 (tụ C1 chia 2, 3 phần; tên ô theo quy luật như sơ đồ 2, thấy trên phiếu thật: 07_3_Sodo3_tgd_PhaAC11, …_PhaACTotal). Tên ô đã đối chiếu đủ 342 ô trên phiếu thật (09/12/2026); tên ô của
// một số bảng không theo quy luật (bảng tỷ số 2 cuộn, mã cuộn bảng R 4 cuộn) nên viết riêng dưới đây.
// Ô "Không thực hiện" của từng bảng do máy chủ QLTN sinh tên → người dùng tự tích các bảng không dùng.
(function () {
  'use strict';
  const FORM = 'LAB_BIEN_DIEN_AP_KIEU_TU';
  const P = s => `${FORM}_${s}`;
  const PH = ['A', 'B', 'C'];
  const SEC = ['visual', 'ir', 'dcr', 'pol', 'ratio', 'tgd']; // thứ tự mục 1–6 trên phiếu (trùng app)

  // ---------------------------------------------------------------- tên ô theo số cuộn n (1 cuộn dùng bảng 2 cuộn)
  const blockOf = n => Math.max(2, Math.min(4, n || 0));
  const sub = n => blockOf(n) - 1;   // bảng con _1 / _2 / _3
  // cách điện: row 0 sơ cấp – (các thứ cấp + vỏ); row k: thứ cấp k
  const irName = (n, row, ph) => `03_${sub(n)}_Biendienap_${blockOf(n)}cuon_Pha${ph}_${row ? `thucap${row}` : 'socap'}`;
  const irTemp = n => `03_${sub(n)}_nhietdo`;
  // R một chiều: ô mã cuộn (chữ) + 3 pha; bảng 4 cuộn: mã cuộn 1–3 mang chữ "3cuon"
  function dcName(n, k, ph) {
    const b = blockOf(n);
    if (ph) return `04_${sub(n)}_Biendienap_${b}cuon_Pha${ph}_thucap${k}`;
    return `04_${sub(n)}_Biendienap_${b === 4 && k < 4 ? 3 : b}cuon_thucap${k}_ma`;
  }
  const dcTemp = n => `04_${sub(n)}_nhietdo`;
  // tỷ số: cuộn k, pha ph; err = sai số (%). Bảng 2 cuộn: cột đặt tên lệch (Uc2 = tỷ số cuộn 1, Uc1 = sai số cuộn 1…)
  function rtName(n, k, ph, err) {
    const b = blockOf(n), pre = `06_${sub(n)}_Biendienap_${b}cuon_`;
    if (b === 2) return pre + (k === 1 ? (err ? 'Usc_Uc1' : 'Usc_Uc2') : (err ? 'Saiso1' : 'Saiso')) + `_Pha${ph}`;
    if (!err) return `${pre}Usc_Uc${k}_Pha${ph}`;
    if (b === 3) return `${pre}${['Saiso', 'Saiso1', 'Saiso2'][k - 1]}_Pha${ph}`;
    return `${pre}Saiso_Pha${ph}${k < 4 ? k : ''}`;
  }
  // tgδ: q = tgd | nhact (C nhà chế tạo) | solieudo (C đo) | sodo (sơ đồ đo, chữ); sơ đồ 2 thêm đối tượng C1 / C2 / CTotal
  // sơ đồ 3, 4 (tụ C1 chia 2, 3 phần) thêm cột doituongdo (tên tầng, chữ)
  const S2 = { c1: 'C1', c11: 'C11', c12: 'C12', c13: 'C13', c2: 'C2', ct: 'CTotal' };
  const tgdName = (diag, ph, q, cap) => diag === 1 ? `07_1_Sodo1_${q}_Pha${ph}` : `07_${diag}_Sodo${diag}_${q}_Pha${ph}${S2[cap]}`;

  // Ô đầu phiếu (PrimeFaces, theo id) — như phiếu MBA, TI
  const HEADER = [['#formDlg:txtWt_input', 'meta.ambT', 'Nhiệt độ môi trường'], ['#formDlg:txtWh_input', 'meta.hum', 'Độ ẩm'],
    ['#formDlg:txtNote', 'meta.remark', 'Ghi chú']];

  const str = x => (x === undefined || x === null ? '' : String(x).trim());
  const toNum = x => { const m = str(x).replace(/\s/g, '').replace(',', '.').match(/[-+]?\d+(?:\.\d+)?/); return m ? +m[0] : NaN; };
  const ok = Number.isFinite;
  // ô số của QLTN: dấu chấm thập phân, không có ký tự khác (vd "> 10000" → "10000")
  const numText = (x, d) => { const n = typeof x === 'number' ? x : toNum(x); return ok(n) ? (d === undefined ? String(n) : String(+n.toFixed(d))) : ''; };

  /**
   * Danh sách ô cần điền (bỏ ô trống). Hạng mục không thực hiện không có số liệu.
   * @returns {{ name, label, value, group }[]} group: id hạng mục ('head' = đầu phiếu)
   */
  function values(state, res, schema) {
    const v = state.v || {}, cfg = state.cfg || {}, out = [];
    const off = id => !!(window.Report && Report.isSkipped ? Report.isSkipped(state, id) : ((cfg.skip || {})[id]));
    const add = (group, name, label, value) => { if (value !== '' && value !== undefined && value !== null) out.push({ name, label, value, group }); };
    const txt = k => str(v[k]);
    HEADER.forEach(([name, key, label]) => add('head', name, label, key === 'meta.ambT' || key === 'meta.hum' ? numText(v[key]) : txt(key)));
    add('head', '#formDlg:txtResult', 'Kết luận', txt('meta.conclusion') || str(TuEvaluate.autoConclusion(res, schema, state)));

    // trang 1: đã thực hiện + đánh giá (chọn ở Tổng hợp, không thì theo đánh giá của app; ô QLTN chỉ có Đạt / Không đạt)
    const sum = state.sum || {};
    SEC.forEach((id, i) => {
      if (!schema.sections.some(s => s.id === id)) return;
      const S = (res.sec || {})[id] || {};
      const tick = !off(id) && ((sum.tick || {})[id] ?? !!S.status);
      const ev = (sum.ev || {})[id], t = ev === '—' ? '' : str(ev || (tick ? S.text : ''));
      const no = String(i + 2).padStart(2, '0');
      add(id, P(`01_${no}_01`), `Hạng mục ${i + 1}: đã thực hiện`, tick ? true : '');
      add(id, P(`01_${no}_02`), `Hạng mục ${i + 1}: đánh giá`, tick && /^(Đạt|Không đạt)$/.test(t) ? t : '');
    });

    const n = TuSchema.clampWindings(cfg.windings), phases = schema.phases || PH;
    // 1. Kiểm tra bên ngoài
    if (!off('visual')) add('visual', P('02_1'), '1. Kiểm tra bên ngoài', txt('visual.text'));
    // 2. Cách điện: sơ cấp + từng thứ cấp, bảng theo số cuộn
    if (!off('ir')) {
      add('ir', P(irTemp(n)), '2. Nhiệt độ đo', numText(v['ir.t'], 0));
      for (let row = 0; row <= n; row++) phases.forEach(ph => add('ir', P(irName(n, row, ph)), `2. ${row ? `Thứ cấp ${row}` : 'Sơ cấp'} pha ${ph}`, numText(v[`tu.ir.${row ? `w${row}` : 'p'}.${ph}`], 3)));
    }
    // 3. R một chiều: số đo và nhiệt độ đo như BBTN; ô mã cuộn = nhãn đầu cuộn (1a1n, dadn…)
    if (!off('dcr')) {
      add('dcr', P(dcTemp(n)), '3. Nhiệt độ đo', numText(v['dcr.t'], blockOf(n) === 2 ? 2 : 0));
      for (let k = 1; k <= n; k++) {
        if (!phases.some(ph => txt(`tu.dcr.w${k}.${ph}`))) continue;
        add('dcr', P(dcName(n, k)), `3. Thứ cấp ${k} đầu cuộn`, TuSchema.termOf(cfg, k));
        phases.forEach(ph => add('dcr', P(dcName(n, k, ph)), `3. Thứ cấp ${k} pha ${ph}`, numText(v[`tu.dcr.w${k}.${ph}`], 3)));
      }
    }
    // 4. Cực tính: phiếu có sẵn ký hiệu đầu cực ("+A ; N-", "+ (a, da) ; (n, dn) -") — không điền
    // 5. Tỷ số đo và sai số (sai số app tính khi không nhập)
    if (!off('ratio')) for (let k = 1; k <= n; k++) phases.forEach(ph => {
      const key = `tu.ratio.${ph}.w${k}`;
      add('ratio', P(rtName(n, k, ph)), `5. Thứ cấp ${k} pha ${ph} tỷ số đo`, numText(txt(key) || ((res.calc || {})[key]), 3));
      add('ratio', P(rtName(n, k, ph, true)), `5. Thứ cấp ${k} pha ${ph} sai số (%)`, numText(txt(`${key}e`) || ((res.calc || {})[`${key}e`]), 3));
    });
    // 6. tgδ và điện dung: sơ đồ 1 (cả TU), 2 (C1, C2, Ctổng), 3 (C11, C12, C2, Ctổng), 4 (C11, C12, C13, C2, Ctổng)
    if (!off('tgd')) {
      const cols = [['tgd', 'tgd', 'tgδ (%)'], ['cn', 'nhact', 'C nhà chế tạo (pF)'], ['c', 'solieudo', 'C đo (pF)']];
      const row = (diag, ph, cap, base, lbl) => {
        cols.forEach(([c, q, l]) => add('tgd', P(tgdName(diag, ph, q, cap)), `6. ${lbl} ${l}`, numText(v[`${base}.${c}`], 3)));
        if (cols.some(([c]) => txt(`${base}.${c}`))) add('tgd', P(tgdName(diag, ph, 'sodo', cap)), `6. ${lbl} sơ đồ đo`, txt(`${base}.d`));
      };
      phases.forEach(ph => {
        row(1, ph, null, `tgd.s1.${ph}`, `Sơ đồ 1 pha ${ph}`);
        [2, 3, 4].forEach(d => TuSchema.capsOf(d).forEach(([cap, name]) => {
          const base = `tgd.s${d}.${ph}${cap}`;
          row(d, ph, cap, base, `Sơ đồ ${d} pha ${ph} ${name}`);
          if (d >= 3 && cols.some(([c]) => txt(`${base}.${c}`))) add('tgd', P(tgdName(d, ph, 'doituongdo', cap)), `6. Sơ đồ ${d} pha ${ph} ${name} đối tượng đo`, txt(`${base}.o`) || name);
        }));
      });
    }
    out.skipped = [];
    return out;
  }

  // Nhóm theo hạng mục để người dùng tích chọn phần cần điền
  function groups(list, schema) {
    const secs = (schema && schema.sections) || [];
    return ['head'].concat(SEC).map(id => {
      const k = list.filter(x => x.group === id).length;
      const s = secs.find(x => x.id === id);
      return { id, label: id === 'head' ? 'Đầu phiếu (nhiệt độ, độ ẩm, ghi chú, kết luận)' : s ? `${s.no}. ${s.title}` : id, n: k };
    }).filter(g => g.n);
  }

  // Gói dán sang QLTN (cùng định dạng với MBA để dấu trang dùng chung)
  function payload(state, res, schema, pick) {
    const only = pick ? new Set(pick) : null;
    const list = values(state, res, schema).filter(x => !only || only.has(x.name));
    const v = state.v || {};
    return { mark: MbaQltn.MARK, ver: 1, form: FORM, serial: [v['meta.serial'], v['meta.serialB'], v['meta.serialC']].map(str).filter(Boolean).join(', '),
      site: [str(v['meta.project']), str(v['meta.site'])].filter(Boolean).join(' – '), date: str(v['meta.date']), created: new Date().toISOString(),
      values: Object.fromEntries(list.map(x => [x.name, x.value])) };
  }
  // phiếu QLTN này chỉ cho TU kiểu tụ; TU kiểu cảm ứng dùng phiếu riêng (TuIndQltn, chọn qua formFor)
  const supports = schema => !!schema && schema.layout === 'TU' && schema.variant !== 'ind';

  window.TuQltn = {
    FORM, title: 'Thí nghiệm biến điện áp kiểu tụ', values, groups, payload, supports, blockOf, irName, dcName, rtName, tgdName,
    formFor: schema => (schema && schema.variant === 'ind' ? window.TuIndQltn : window.TuQltn),
    // trạng thái đã chép / chọn mặc định: như MBA
    statusOf: (x, sent) => MbaQltn.statusOf(x, sent), defaultPick: (l, s) => MbaQltn.defaultPick(l, s), markSent: (s, l, n, at) => MbaQltn.markSent(s, l, n, at),
    note: 'Phiếu có bảng riêng cho 2, 3, 4 cuộn và cho từng sơ đồ tgδ: tích “Không thực hiện” ở các bảng không dùng trên QLTN. Mục 4 (ký hiệu cực tính) giữ ký hiệu có sẵn trên phiếu. Sơ đồ tgδ 5 (C1 chia 4 phần) phiếu không có: nhập tay.',
  };
  window.QltnForms = Object.assign(window.QltnForms || {}, { TU: window.TuQltn });

  // ================================================================ TU kiểu cảm ứng: phiếu "LAB_BIEN_DIEN_AP_KIEU_CAM_UNG_…"
  // Tên ô đối chiếu trên phiếu thật (09/12/2026). Bảng riêng cho TU 2 và 3 cuộn thứ cấp (_1 / _2; mục tỷ số: 06_ / 06_2_);
  // TU 1 cuộn dùng bảng 2 cuộn; TU 4 cuộn: phiếu không có bảng → liệt kê để nhập tay.
  const IFORM = 'LAB_BIEN_DIEN_AP_KIEU_CAM_UNG';
  const IP = s => `${IFORM}_${s}`;
  const ISEC = [['visual', 'KTBN_02'], ['ir', 'DDTCD_03'], ['dcr', 'DT1CCDTN_04'], ['pol', 'KTKHDCTCP_05'], ['ratio', 'DTSB_06'], ['ind', 'TNCDVDBDCU_07']];
  const iBlock = n => (n <= 2 ? 2 : n === 3 ? 3 : 0);
  // cách điện: row 0 sơ cấp – thứ cấp + vỏ; row k: thứ cấp k – các thứ cấp khác + vỏ
  function iIrName(n, row, ph) {
    const b = iBlock(n); if (!b) return null;
    const ws = Array.from({ length: b }, (_, i) => i + 1);
    const r = row ? [row].concat(ws.filter(j => j !== row)).map(j => `Thucap${j}`).join('_') : 'Socap_Thucap';
    return `03_${b - 1}_${r}_vo_Pha${ph}`;
  }
  const iDcName = (n, k, ph) => { const b = iBlock(n); return b ? `04_${b - 1}_Cuonday_${k ? `Thucap${k}` : 'Socap'}${ph ? `_Pha${ph}` : ''}` : null; };
  function iRtName(n, k, ph, err) {
    const b = iBlock(n); if (!b) return null;
    const pre = b === 2 ? `06_Pha_${ph}_` : `06_2_Pha_${ph}_`;
    return pre + (err ? ['Saiso', 'Saiso1', 'Saiso2'][k - 1] : `Usocap_Uthucap${k}`);
  }
  // "Ký hiệu cực tính cuộn sơ cấp: +A ; N- , thứ cấp: + (a, da) ; (n, dn) -" → [sơ cấp, thứ cấp]
  function polParts(t) {
    const m = str(t).match(/sơ cấp\s*:?\s*(.+?)\s*,?\s*thứ cấp\s*:?\s*(.+)$/i);
    return m ? [m[1].replace(/[\s,]+$/, ''), m[2].replace(/[.\s]+$/, '')] : null;
  }

  function iValues(state, res, schema) {
    const v = state.v || {}, cfg = state.cfg || {}, out = [], skipped = [];
    const off = id => !!(window.Report && Report.isSkipped ? Report.isSkipped(state, id) : ((cfg.skip || {})[id]));
    const add = (group, name, label, value) => { if (value !== '' && value !== undefined && value !== null) out.push({ name, label, value, group }); };
    const put = (group, name, label, value) => { if (value === '' || value === undefined || value === null) return; if (name) add(group, IP(name), label, value); else skipped.push(`${label}: ${value}`); };
    const txt = k => str(v[k]);
    HEADER.forEach(([name, key, label]) => add('head', name, label, key === 'meta.ambT' || key === 'meta.hum' ? numText(v[key]) : txt(key)));
    add('head', '#formDlg:txtResult', 'Kết luận', txt('meta.conclusion') || str(TuEvaluate.autoConclusion(res, schema, state)));

    const sum = state.sum || {};
    ISEC.forEach(([id, code], i) => {
      if (!schema.sections.some(s => s.id === id)) return;
      const S = (res.sec || {})[id] || {};
      const tick = !off(id) && ((sum.tick || {})[id] ?? !!S.status);
      const ev = (sum.ev || {})[id], t = ev === '—' ? '' : str(ev || (tick ? S.text : ''));
      add(id, IP(`DANH_GIA_${code}_02_1`), `Hạng mục ${i + 1}: đã thực hiện`, tick ? true : '');
      add(id, IP(`DANH_GIA_${code}_02`), `Hạng mục ${i + 1}: đánh giá`, tick && /^(Đạt|Không đạt)$/.test(t) ? t : '');
    });

    const n = TuSchema.clampWindings(cfg.windings), phases = schema.phases || PH, b = iBlock(n);
    if (!off('visual')) add('visual', IP('02'), '1. Kiểm tra bên ngoài', txt('visual.text'));
    // 2. Cách điện
    if (!off('ir')) {
      if (b) add('ir', IP(`03_${b - 1}_nhietdo`), '2. Nhiệt độ đo', numText(v['ir.t'], 0));
      for (let row = 0; row <= n; row++) phases.forEach(ph => put('ir', iIrName(n, row, ph), `2. ${row ? `Thứ cấp ${row}` : 'Sơ cấp'} pha ${ph}`, numText(v[`tu.ir.${row ? `w${row}` : 'p'}.${ph}`], 3)));
    }
    // 3. R một chiều (Ω): sơ cấp + thứ cấp; ô chữ = ký hiệu đầu cuộn
    if (!off('dcr')) {
      if (b) add('dcr', IP(`04_${b - 1}_nhietdo`), '3. Nhiệt độ đo', numText(v['dcr.t'], 0));
      for (let k = 0; k <= n; k++) {
        const key = k ? `w${k}` : 'p';
        if (!phases.some(ph => txt(`tu.dcr.${key}.${ph}`))) continue;
        const term = k ? TuSchema.termOf(cfg, k) : (str(cfg.termP) || 'A-N');
        put('dcr', iDcName(n, k), `3. ${k ? `Thứ cấp ${k}` : 'Sơ cấp'} đầu cuộn`, term);
        phases.forEach(ph => put('dcr', iDcName(n, k, ph), `3. ${k ? `Thứ cấp ${k}` : 'Sơ cấp'} pha ${ph}`, numText(v[`tu.dcr.${key}.${ph}`], 4)));
      }
    }
    // 4. Cực tính: ô chữ sơ cấp / thứ cấp, tách từ dòng kết quả
    if (!off('pol')) {
      const pp = polParts(txt('pol.text'));
      if (pp) { add('pol', IP('05_Cuonsocap'), '4. Ký hiệu cực tính cuộn sơ cấp', pp[0]); add('pol', IP('05_Cuonthucap'), '4. Ký hiệu cực tính cuộn thứ cấp', pp[1]); }
    }
    // 5. Tỷ số đo và sai số (%)
    if (!off('ratio')) for (let k = 1; k <= n; k++) phases.forEach(ph => {
      const key = `tu.ratio.${ph}.w${k}`;
      put('ratio', iRtName(n, k, ph), `5. Thứ cấp ${k} pha ${ph} tỷ số đo`, numText(txt(key) || ((res.calc || {})[key]), 3));
      put('ratio', iRtName(n, k, ph, true), `5. Thứ cấp ${k} pha ${ph} sai số (%)`, numText(txt(`${key}e`) || ((res.calc || {})[`${key}e`]), 3));
    });
    // 6. Cách điện vòng dây (điện áp cảm ứng): app ghi một kết quả cho cả TU → điền các pha có số liệu ở mục khác
    if (!off('ind') && (txt('ind.u') || txt('ind.i') || txt('ind.eval'))) {
      const has = ph => ['tu.ir.p', 'tu.dcr.p', 'tu.dcr.w1'].some(k => txt(`${k}.${ph}`)) || txt(`tu.ratio.${ph}.w1`);
      const used = phases.filter(has);
      add('ind', IP('07_an_txt'), '6. Cuộn đặt điện áp', txt('ind.u') ? (txt('ind.term') || TuSchema.termOf(cfg, 1)) : '');
      (used.length ? used : phases).forEach(ph => {
        add('ind', IP(`07_Pha_${ph}_Dienapduavao`), `6. Pha ${ph}: điện áp đưa vào (V)`, numText(v['ind.u']));
        add('ind', IP(`07_Pha_${ph}_Diendoduoc`), `6. Pha ${ph}: dòng điện đo được (A)`, numText(v['ind.i']));
        add('ind', IP(`07_Pha_${ph}_Ketqua`), `6. Pha ${ph}: kết quả`, /^(Đạt|Không đạt)$/.test(txt('ind.eval')) ? txt('ind.eval') : '');
      });
    }
    out.skipped = skipped;
    return out;
  }

  function iGroups(list, schema) {
    const secs = (schema && schema.sections) || [];
    return ['head'].concat(ISEC.map(x => x[0])).map(id => {
      const k = list.filter(x => x.group === id).length;
      const s = secs.find(x => x.id === id);
      return { id, label: id === 'head' ? 'Đầu phiếu (nhiệt độ, độ ẩm, ghi chú, kết luận)' : s ? `${s.no}. ${s.title}` : id, n: k };
    }).filter(g => g.n);
  }
  function iPayload(state, res, schema, pick) {
    const only = pick ? new Set(pick) : null;
    const list = iValues(state, res, schema).filter(x => !only || only.has(x.name));
    const v = state.v || {};
    return { mark: MbaQltn.MARK, ver: 1, form: IFORM, serial: [v['meta.serial'], v['meta.serialB'], v['meta.serialC']].map(str).filter(Boolean).join(', '),
      site: [str(v['meta.project']), str(v['meta.site'])].filter(Boolean).join(' – '), date: str(v['meta.date']), created: new Date().toISOString(),
      values: Object.fromEntries(list.map(x => [x.name, x.value])) };
  }

  window.TuIndQltn = {
    FORM: IFORM, title: 'Thí nghiệm biến điện áp kiểu cảm ứng', values: iValues, groups: iGroups, payload: iPayload,
    supports: schema => !!schema && schema.layout === 'TU' && schema.variant === 'ind', irName: iIrName, dcName: iDcName, rtName: iRtName, polParts,
    statusOf: (x, sent) => MbaQltn.statusOf(x, sent), defaultPick: (l, s) => MbaQltn.defaultPick(l, s), markSent: (s, l, n, at) => MbaQltn.markSent(s, l, n, at),
    note: 'Phiếu có bảng riêng cho TU 2 và 3 cuộn thứ cấp: tích “Không thực hiện” ở các bảng không dùng trên QLTN. Bộ 3 pha chỉ thử một pha: chỉ nhập cột pha đó, app điền đúng cột. '
      + 'TU 4 cuộn thứ cấp: phiếu không có bảng, nhập tay.',
  };
})();
