// TI: ánh xạ số liệu biên bản sang phiếu nhập "Thí nghiệm biến dòng điện" trên trang Quản lý thí nghiệm (QLTN) của đơn vị
// (mã ô LAB_BIEN_DONG_DIEN_…). Hàm thuần: trả danh sách { name, label, value, group } — giá trị như ghi vào BBTN
// (R một chiều quy về 75 °C khi có nhiệt độ đo, sai số tỷ số app tính). Điền vào trang QLTN do dấu trang "Điền từ SiteTest"
// (js/ui/qltn-ui.js) làm trong trình duyệt của người dùng; app không gửi gì tới QLTN.
// Phiếu có bảng riêng cho từng số cuộn thứ cấp (≤3, 4, 5, 6, 7, 8) ở mục 2, 4, 6, 7; tên ô mỗi bảng đặt một kiểu
// (bảng 4 và 7 cuộn đặt theo vị trí ô) — các hàm *Name dưới đây đã đối chiếu đủ 2625 ô trên phiếu thật (08/12/2026).
// Ô "Không thực hiện" của từng bảng do máy chủ QLTN sinh tên → người dùng tự tích các bảng không dùng.
(function () {
  'use strict';
  const FORM = 'LAB_BIEN_DONG_DIEN';
  const P = s => `${FORM}_${s}`;
  const PH = ['A', 'B', 'C'];
  const SEC = ['visual', 'ir', 'tgd', 'ex', 'pol', 'ratio', 'dcr', 'hv']; // thứ tự mục 1–8 trên phiếu (trùng app)

  // ---------------------------------------------------------------- tên ô theo số cuộn n (1–3 dùng bảng ≤3 cuộn)
  const blockOf = cores => Math.max(3, Math.min(8, cores));
  const IR = { 3: '04_dodientro_3cuonnhithu_', 5: '06_dodientro_5cuonnhithu_', 6: '07_dodientro_6cuonnhithu_', 8: '08_dodientro_8cuonnhithu_' };
  // row 0: sơ cấp – (các thứ cấp + vỏ); row i: thứ cấp i
  function irName(n, row, ph) {
    if (n === 4) return `05_Bddc4_Cell${row + 1}_${PH.indexOf(ph) + 1}`;
    if (n === 7) return `32_Bddc7_Cell${row + 1}_${PH.indexOf(ph) + 1}`;
    return `${IR[n]}Pha${ph}_${row ? `cuonthucap${row}` : 'cuonsocap'}`;
  }
  const EX = { 3: '13_dactinhhoa_a_', 4: '14_dactinhhoa_cuon4_', 5: '15_dactinhhoa_5cuonnhithu_', 6: '16_dactinhhoa_6cuonnhithu_', 8: '17_dactinhhoa_8cuonnhithu_' };
  // từ hóa: mỗi cuộn k hai hàng — hàng U (V) và hàng ghi tên đầu đo (ô chữ) + I (mA); 3 điểm j = 1..3
  function exName(n, ph, k, kind, j) {
    if (n === 7) return kind === 'u' ? `33_Pha${ph}_Cell${2 * (k - 1)}_${j}` : `33_Pha${ph}_Cell${2 * k - 1}_${kind === 'tap' ? 0 : j}`;
    const b = `${EX[n]}Pha${ph}_`;
    return kind === 'u' ? `${b}UI${k}_giatri${j}` : kind === 'tap' ? `${b}${k}S1_${k}S4` : `${b}${k}S1_${k}S4_giatri${j}`;
  }
  const RT = { 3: '20_tysobien_3cuon_', 4: '21_tysobien_4cuon_', 5: '22_tysobien_5cuon_', 6: '23_tysobien_6cuon_', 7: '34_tysobien_7cuon_', 8: '24_tysobien_8cuon_' };
  // tỷ số: cuộn k, đầu S1-Ss (s = 2..6); col 'tap' (ô chữ đầu phân dòng) | 'A' 'B' 'C' (tỷ số đo) | 'Ae' 'Be' 'Ce' (sai số %)
  function rtName(n, k, s, col) {
    const ks = `cuon${k}_S1S${s}`;
    if (col === 'tap') return `${RT[n]}Dauphandong_${n >= 6 ? 'saiso_' : ''}${ks}`;
    return `${RT[n]}Pha${col[0]}_${col[1] === 'e' ? 'saiso' : 'tyso'}_${ks}`;
  }
  const DC = { 3: '26_dientro1chieu_3cuon_', 4: '27_dientro1chieu_4cuon_', 5: '28_dientro1chieu_5cuon_', 6: '29_dientro1chieu_6cuon_', 8: '30_dientro1chieu_8cuon_' };
  // R một chiều: như bảng tỷ số; bảng 7 cuộn đặt tên theo hàng (Cell<hàng>_<ô>), hàng đầu mỗi cuộn lệch 1 ô (ô số cuộn gộp hàng)
  function dcName(n, k, s, col) {
    if (n === 7) { const r = (k - 1) * 5 + (s - 1); return `35_Bddc7_Cell${r}_${(s === 2 ? 1 : 0) + ['tap', 'A', 'B', 'C'].indexOf(col)}`; }
    return `${DC[n]}${col === 'tap' ? 'Dauphandong' : `Pha${col}`}_cuon${k}_S1S${s}`;
  }
  const S_MAX = 6; // phiếu có hàng S1-S2 … S1-S6

  // Ô đầu phiếu (PrimeFaces, theo id) — như phiếu MBA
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
    const v = state.v || {}, cfg = state.cfg || {}, out = [], skipped = [];
    const off = id => !!(window.Report && Report.isSkipped ? Report.isSkipped(state, id) : ((cfg.skip || {})[id]));
    const add = (group, name, label, value) => { if (value !== '' && value !== undefined && value !== null) out.push({ name, label, value, group }); };
    const txt = k => str(v[k]);
    HEADER.forEach(([name, key, label]) => add('head', name, label, key === 'meta.ambT' || key === 'meta.hum' ? numText(v[key]) : txt(key)));
    add('head', '#formDlg:txtResult', 'Kết luận', txt('meta.conclusion') || str(TiEvaluate.autoConclusion(res, schema, state)));

    // trang 1: đã thực hiện + đánh giá (chọn ở Tổng hợp, không thì theo đánh giá của app; ô QLTN chỉ có Đạt / Không đạt)
    const sum = state.sum || {};
    SEC.forEach((id, i) => {
      if (!schema.sections.some(s => s.id === id)) return;
      const S = (res.sec || {})[id] || {};
      const tick = !off(id) && ((sum.tick || {})[id] ?? !!S.status);
      const ev = (sum.ev || {})[id], t = ev === '—' ? '' : str(ev || (tick ? S.text : ''));
      add(id, P(`01_${i + 1}_1`), `Hạng mục ${i + 1}: đã thực hiện`, tick ? true : '');
      add(id, P(`01_${i + 1}_2`), `Hạng mục ${i + 1}: đánh giá`, tick && /^(Đạt|Không đạt)$/.test(t) ? t : '');
    });

    const cores = TiSchema.clampCores(cfg.cores), n = blockOf(cores);
    const tapsOf = w => TiSchema.tapsOf(cfg, w);
    // 1. Kiểm tra bên ngoài
    if (!off('visual')) add('visual', P('02_kiemtrabenngoai'), '1. Kiểm tra bên ngoài', txt('visual.text'));
    // 2. Cách điện: sơ cấp + từng thứ cấp, bảng theo số cuộn
    if (!off('ir')) {
      add('ir', P('03_1_nhietdo'), '2. Nhiệt độ đo', numText(v['ir.t'], 0));
      for (let row = 0; row <= cores; row++) PH.forEach(ph => add('ir', P(irName(n, row, ph)), `2. ${row ? `Thứ cấp ${row}` : 'Sơ cấp'} pha ${ph}`, numText(v[`ti.ir.${row ? `w${row}` : 'p'}.${ph}`], 3)));
    }
    // 3. tgδ và điện dung: sơ đồ 1, 2
    if (!off('tgd')) {
      add('tgd', P('09_Nhietdo'), '3. Nhiệt độ đo', numText(v['tgd.t'], 0));
      [['tgd.s1', '10_sodo1_'], ['tgd.s2', '11_sodo2_']].forEach(([g, pre], si) => PH.forEach(ph => {
        [['u', 'dienapdo'], ['tgd', 'tgd'], ['c', 'diendung']].forEach(([c, q]) => add('tgd', P(`${pre}${q}_Pha${ph}`), `3. Sơ đồ ${si + 1} pha ${ph} ${q}`, numText(v[`${g}.${ph}.${c}`], 3)));
        add('tgd', P(`${pre}sododo_Pha${ph}`), `3. Sơ đồ ${si + 1} pha ${ph} sơ đồ đo`, txt(`${g}.${ph}.d`));
      }));
    }
    // 4. Từ hóa: 3 điểm (mốc 25/50/75 %) — điểm khuỷu không có ô trên phiếu
    if (!off('ex')) PH.forEach(ph => {
      for (let k = 1; k <= cores; k++) {
        const g = `ti.ex.${ph}.w${k}`;
        const has = [1, 2, 3].some(j => txt(`${g}u.p${j}`) || txt(`${g}i.p${j}`));
        if (!has) continue;
        const t = tapsOf(k);
        add('ex', P(exName(n, ph, k, 'tap')), `4. Pha ${ph} cuộn ${k} đầu đo`, `${k}S1-${k}S${t[t.length - 1]}`);
        [1, 2, 3].forEach(j => {
          add('ex', P(exName(n, ph, k, 'u', j)), `4. Pha ${ph} cuộn ${k} điểm ${j} U (V)`, numText(v[`${g}u.p${j}`], 3));
          add('ex', P(exName(n, ph, k, 'i', j)), `4. Pha ${ph} cuộn ${k} điểm ${j} I (mA)`, numText(v[`${g}i.p${j}`], 3));
        });
      }
    });
    // 5. Cực tính (ô của phiếu mang tiền tố khác)
    if (!off('pol')) add('pol', 'LAB_CAP_LUC_18_kyhieucuctinh', '5. Ký hiệu cực tính', txt('pol.text'));
    // 6. Tỷ số đo và sai số; 7. R một chiều (quy về 75 °C như BBTN khi có nhiệt độ đo)
    const tD = toNum(v['dcr.t']);
    for (let k = 1; k <= cores; k++) tapsOf(k).forEach(s => {
      const row = `w${k}s${s}`, term = `${k}S1-${k}S${s}`;
      const ratioHas = !off('ratio') && PH.some(ph => txt(`ti.ratio.${row}.${ph}`));
      const dcrHas = !off('dcr') && PH.some(ph => txt(`ti.dcr.${row}.${ph}`));
      if ((ratioHas || dcrHas) && s > S_MAX) { skipped.push(`${term}: phiếu QLTN chỉ có S1-S2 … S1-S${S_MAX}`); return; }
      if (ratioHas) {
        add('ratio', P(rtName(n, k, s, 'tap')), `6. ${term} đầu phân dòng`, term);
        PH.forEach(ph => {
          const key = `ti.ratio.${row}.${ph}`;
          add('ratio', P(rtName(n, k, s, ph)), `6. ${term} pha ${ph} tỷ số đo`, numText(v[key], 3));
          add('ratio', P(rtName(n, k, s, `${ph}e`)), `6. ${term} pha ${ph} sai số (%)`, numText(txt(`${key}e`) || ((res.calc || {})[`${key}e`])));
        });
      }
      if (dcrHas) {
        add('dcr', P(dcName(n, k, s, 'tap')), `7. ${term} đầu phân dòng`, term);
        PH.forEach(ph => {
          const m = toNum(v[`ti.dcr.${row}.${ph}`]);
          add('dcr', P(dcName(n, k, s, ph)), `7. ${term} pha ${ph}${ok(tD) ? ' (75 °C)' : ''}`, numText(ok(m) && ok(tD) ? m * (235 + 75) / (235 + tD) : m, 3));
        });
      }
    });
    if (!off('dcr')) add('dcr', P('25_Nhietdo'), '7. Nhiệt độ đo', numText(v['dcr.t'], 0));
    // 8. Cao áp cuộn thứ cấp: thời gian trên phiếu tính bằng phút (app ghi giây)
    if (!off('hv')) PH.forEach(ph => {
      const g = `hv.meas.${ph}`;
      add('hv', P(`31_thinghiemdienthe_dienapthu_Pha${ph}`), `8. Pha ${ph} điện áp thử (kV)`, numText(v[`${g}.u`], 3));
      const sec = toNum(v[`${g}.t`]);
      add('hv', P(`31_thinghiemdienthe_tgthu_Pha${ph}`), `8. Pha ${ph} thời gian (phút)`, ok(sec) ? numText(sec / 60, 0) : '');
      const r = txt(`${g}.res`);
      add('hv', P(`31_thinghiemdienthe_ketqua_Pha${ph}`), `8. Pha ${ph} kết quả`, /^(Đạt|Không đạt)$/i.test(r) ? r[0].toUpperCase() + r.slice(1).toLowerCase() : '');
    });
    out.skipped = skipped;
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
  const supports = schema => !!schema && schema.layout === 'TI';

  window.TiQltn = {
    FORM, title: 'Thí nghiệm biến dòng điện', values, groups, payload, supports, blockOf, irName, exName, rtName, dcName,
    // trạng thái đã chép / chọn mặc định: như MBA
    statusOf: (x, sent) => MbaQltn.statusOf(x, sent), defaultPick: (l, s) => MbaQltn.defaultPick(l, s), markSent: (s, l, n, at) => MbaQltn.markSent(s, l, n, at),
    note: 'Phiếu có bảng riêng cho từng số cuộn: tích “Không thực hiện” ở các bảng không dùng trên QLTN. Điểm khuỷu từ hóa và cột “Cuộn dây” mục 8 không điền.',
  };
  window.QltnForms = Object.assign(window.QltnForms || {}, { TI: window.TiQltn });
})();
