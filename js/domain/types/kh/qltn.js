// KH: ánh xạ số liệu biên bản sang phiếu nhập "Thí nghiệm kháng dầu" trên trang Quản lý thí nghiệm (QLTN) của đơn vị
// (mã ô LAB_KHANG_DAU_…). Hàm thuần: trả danh sách { name, label, value, group } — giá trị như ghi vào BBTN. Điền vào trang QLTN
// do dấu trang "Điền từ SiteTest" (js/ui/qltn-ui.js) làm trong trình duyệt của người dùng; app không gửi gì tới QLTN.
// Phiếu có cột A, B, C, N cho sứ và BCT (máy 3 pha rời: chỉ điền pha của máy và N), bảng BCT riêng cho 4, 5, 6, 7 cuộn nhị thứ.
// Tên ô đã đối chiếu đủ 1 844 ô trên phiếu thật (09/12/2026). Ô không theo quy luật viết riêng dưới đây: bảng tổng hợp mục 2
// hàng lõi từ (Cell3_0 / Cell3_1); từ hóa 6 cuộn, pha C cuộn 4 ("Phac_3S1_4S4"); R một chiều 6, 7 cuộn (mã đầu cuộn lệch,
// bảng 7 cuộn mang chữ "6cuon"); bảng tỷ số 7 cuộn, ô sai số pha B cuộn 1 S1-S4 trùng tên ô pha A (app không điền hai ô này).
(function () {
  'use strict';
  const FORM = 'LAB_KHANG_DAU';
  const P = s => `${FORM}_${s}`;
  const COLS4 = ['A', 'B', 'C', 'N'];
  // Hàng bảng tổng hợp trang 1 theo hạng mục: [ô đã thực hiện, ô đánh giá]
  const SUM = { visual: [1, 1, 2], ir: [2, 1, 2], core: [3, 0, 1], bushing: [4, 1, 2], wtgd: [5, 1, 2], dcr: [6, 1, 2], imp: [7, 1, 2], moisture: [8, 1, 2], bct: [9, 1, 2] };
  const SEC = Object.keys(SUM);

  // ---------------------------------------------------------------- tên ô BCT theo số cuộn n (4–7)
  const sub = n => n - 3; // bảng con _1 … _4
  const irName = (n, ph, w) => `08_b_${sub(n)}_dodientro_${n}cuonnhithu_Pha${ph}_cuonthucap${w}`;
  const EX_TAG = { 4: 'a', 5: 'c2', 6: 'c3', 7: 'c4' };
  // từ hóa: hàng U (V) "UI<w>", hàng I (mA) "<w>S1_<w>S4"; j = mốc 1..3
  function exName(n, ph, w, row, j) {
    const pre = `08_c_${sub(n)}_dactinhhoa_${EX_TAG[n]}_`;
    if (row === 'u') return `${pre}Pha${ph}_UI${w}_giatri${j}`;
    if (n === 6 && ph === 'C' && w === 4) return `${pre}Phac_3S1_4S4_giatri${j}`;
    return `${pre}Pha${ph}_${w}S1_${w}S4_giatri${j}`;
  }
  // Phiếu thật: bảng tỷ số 7 cuộn, ô sai số pha B cuộn 1 S1-S4 mang tên ô pha A (trùng tên)
  const DUP_ERR = (n, w, k) => n === 7 && w === 1 && k === 4;
  const rtName = (n, ph, w, k, err) => `08_e_${sub(n)}_tysobien_e_${n}cuon_${ph ? `Pha${ph}_${err ? 'saiso' : 'tyso'}_` : 'Dauphandong_'}cuon${w}_S1S${k}`;
  // R một chiều: mã đầu cuộn trong tên ô — 4, 5 cuộn: cuộn w; 6 cuộn: cuộn 5 → 4, cuộn 6 → 5; 7 cuộn: cuộn 5, 6 → 4, cuộn 7 → 5
  function dcTag(n, w) {
    if (n === 6) return w === 5 ? 4 : w === 6 ? 5 : w;
    if (n === 7) return w === 5 || w === 6 ? 4 : w === 7 ? 5 : w;
    return w;
  }
  function dcName(n, ph, w, k) {
    // ô đầu phân dòng: theo quy luật, trừ bảng 6 cuộn — cuộn 6 mang tên "5S1S1"
    if (!ph) return `08_f_${sub(n)}_dientro1chieu_f_${n}cuon_Dauphandong_cuon${w}_${n === 6 && w === 6 ? '5S1S1' : `${w}S1S${k}`}`;
    return `08_f_${sub(n)}_dientro1chieu_f_${n === 7 ? 6 : n}cuon_Pha${ph}_cuon${w}_${dcTag(n, w)}S1S${k}`;
  }
  // Sứ: hàng của app → hậu tố ô phiếu
  const BROW = { type: 'kieuloai', manuf: 'mahieu', serial: 'sochetao', tgd1: 'loi_tgd', c1: 'loi_C1', r1: 'loi_Rcd', tgd2: 'su_tgd', c2: 'su_C2', r2: 'su_Rcd' };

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
    const v = state.v || {}, cfg = state.cfg || {}, calc = res.calc || {}, out = [];
    const skipped = [];
    const off = id => !schema.sections.some(s => s.id === id) || !!(window.Report && Report.isSkipped ? Report.isSkipped(state, id) : ((cfg.skip || {})[id]));
    const add = (group, name, label, value) => { if (value !== '' && value !== undefined && value !== null) out.push({ name, label, value, group }); };
    const txt = k => str(v[k]);
    const both = k => txt(k) || str(calc[k]);
    const mine = c => (schema.cols || COLS4).includes(c);
    HEADER.forEach(([name, key, label]) => add('head', name, label, key === 'meta.ambT' || key === 'meta.hum' ? numText(v[key]) : txt(key)));
    add('head', '#formDlg:txtResult', 'Kết luận', txt('meta.conclusion') || str(KhEvaluate.autoConclusion(res, schema, state)));

    // trang 1: đã thực hiện + đánh giá (chọn ở Tổng hợp, không thì theo đánh giá của app; ô QLTN chỉ có Đạt / Không đạt)
    const sum = state.sum || {};
    SEC.forEach(id => {
      if (off(id)) return;
      const S = (res.sec || {})[id] || {};
      const tick = (sum.tick || {})[id] ?? !!S.status;
      const ev = (sum.ev || {})[id], t = ev === '—' ? '' : str(ev || (tick ? S.text : ''));
      const [row, cT, cE] = SUM[id];
      const s = schema.sections.find(x => x.id === id);
      add(id, P(`00_hmtn_Cell${row}_${cT}`), `${s.no}. ${s.title}: đã thực hiện`, tick ? true : '');
      add(id, P(`00_hmtn_Cell${row}_${cE}`), `${s.no}. ${s.title}: đánh giá`, tick && /^(Đạt|Không đạt)$/.test(t) ? t : '');
    });

    // 1. Kiểm tra bên ngoài
    if (!off('visual')) add('visual', P('01_kiemtrabenngoai'), '1. Kiểm tra bên ngoài', txt('visual.text'));

    // 2. Cách điện cuộn dây (đo + quy về 20 °C), lõi từ / gông từ
    const obj = KhSchema.objText(cfg);
    if (!off('ir')) {
      const g = 'ir', ir = s => P(`02_dodientrocachdien_${s}`);
      const irCols = [['R15', 'r15'], ['R60', 'r60'], ['R600', 'r600']];
      add(g, P('02_Nhietdo'), '2. Nhiệt độ đo', numText(v['ir.t'], 1));
      if (irCols.some(([, c]) => txt(`kh.ir.w.${c}`))) add(g, ir('Doituongdo1'), '2. Đối tượng đo', obj);
      irCols.forEach(([n, c]) => add(g, ir(`${n}_abcn_vo`), `2. ${n}`, numText(v[`kh.ir.w.${c}`], 3)));
      add(g, ir('Kht_abcn_vo'), '2. Kht', numText(both('kh.ir.w.kht'), 3));
      add(g, ir('PI_abcn_vo'), '2. PI', numText(both('kh.ir.w.pi'), 3));
      if (irCols.some(([, c]) => txt(`kh.ir.w.${c}`))) add(g, ir('dienapdo_abcn_vo'), '2. Điện áp đo (V)', numText(txt('kh.ir.w.u') || '5000'));
      // quy đổi về 20 °C
      add(g, P('02_QuydoiK'), '2. Hệ số quy đổi K', numText(calc['ir.k'], 3));
      if (str(calc['kh.ir20.w.r60'])) add(g, ir('K1_doituongdo1'), '2. Quy đổi: đối tượng đo', obj);
      irCols.forEach(([n, c]) => add(g, ir(`K1_${n}_abcn_vo`), `2. Quy đổi ${n}`, numText(calc[`kh.ir20.w.${c}`], 1)));
      add(g, ir('K1_Kht_abcn_vo'), '2. Quy đổi Kht', numText(calc['kh.ir20.w.kht'], 3));
      add(g, ir('K1_PI_abcn_vo'), '2. Quy đổi PI', numText(calc['kh.ir20.w.pi'], 3));
      if (str(calc['kh.ir20.w.r60'])) add(g, ir('K1_dienapdo_abcn_vo'), '2. Quy đổi: điện áp đo (V)', numText(txt('kh.ir.w.u') || '5000'));
    }
    if (!off('core')) {
      [['core', 'loitu_vo', 'Lõi từ – vỏ'], ['clamp', 'gongtu_vo', 'Gông từ – vỏ'], ['cc', 'loitu_gongtu', 'Lõi từ – gông từ']].forEach(([r, s, l]) => {
        if (!txt(`kh.core.${r}.r60`)) return;
        add('core', P(`02_dodientrocachdien_R60_${s}`), `2. ${l} R60`, numText(v[`kh.core.${r}.r60`], 3));
        add('core', P(`02_dodientrocachdien_dienapdo_${s}`), `2. ${l} điện áp đo (V)`, numText(txt(`kh.core.${r}.u`) || '2500'));
      });
    }

    // 3. Sứ đầu vào (đo + quy về 20 °C): cột A, B, C, N
    if (!off('bushing')) {
      const g = 'bushing', T = s => P(`03_trisotgd_${s}`);
      add(g, P('03_nhietdo'), '3. Nhiệt độ đo', numText(v['b.t'], 1));
      COLS4.filter(mine).forEach(c => Object.entries(BROW).forEach(([r, s]) => {
        const text = ['type', 'manuf', 'serial'].includes(r);
        add(g, T(`Pha${c}_${s}`), `3. Sứ ${c} ${s}`, text ? txt(`kh.b.${r}.${c}`) : numText(v[`kh.b.${r}.${c}`], 3));
      }));
      const anyRow = r => COLS4.some(c => mine(c) && txt(`kh.b.${r}.${c}`));
      const ud = (r, c) => txt(`kh.b.${r}.${c}`) || ((KhSchema.UD[r] || [])[c === 'u' ? 0 : 1] || '');
      [['tgd1', 'loi_tgd'], ['r1', 'loi_Rcd'], ['tgd2', 'su_tgd'], ['r2', 'su_Rcd']].forEach(([r, s]) => {
        if (!anyRow(r)) return;
        add(g, T(`dienapdo_${s}`), `3. ${s} điện áp đo (kV)`, numText(ud(r, 'u')));
        if (r === 'tgd1' || r === 'tgd2') add(g, T(`sododo_${s}`), `3. ${s} sơ đồ đo`, ud(r, 'd'));
      });
      const bt = txt('b.btype');
      if (COLS4.some(c => mine(c) && txt(`kh.b.tgd1.${c}`))) add(g, P('03_chonloaisu'), '3. Loại sứ', bt === 'OIP' || bt === 'RIP' ? bt : bt ? 'Khác' : 'OIP');
      add(g, P('03_QuydoiK'), '3. Hệ số quy đổi K', numText(str(calc['b.k']) || txt('b.k'), 3));
      COLS4.filter(mine).forEach(c => {
        ['type', 'manuf', 'serial'].forEach(r => add(g, T(`K_Pha${c}_${BROW[r]}`), `3. Quy đổi sứ ${c} ${BROW[r]}`, txt(`kh.b.${r}.${c}`)));
        ['tgd1', 'c1', 'tgd2', 'c2'].forEach(r => add(g, T(`K_Pha${c}_${BROW[r]}`), `3. Quy đổi sứ ${c} ${BROW[r]}`, numText(calc[`kh.b20.${r}.${c}`], 3)));
      });
      [['tgd1', 'loi_tgd'], ['tgd2', 'su_tgd']].forEach(([r, s]) => {
        if (!COLS4.some(c => mine(c) && str(calc[`kh.b20.${r}.${c}`]))) return;
        add(g, T(`K_dienapdo_${s}`), `3. Quy đổi ${s} điện áp đo (kV)`, numText(ud(r, 'u')));
        add(g, T(`K_sododo_${s}`), `3. Quy đổi ${s} sơ đồ đo`, ud(r, 'd'));
      });
    }

    // 4. tgδ cuộn dây (đo + quy về 20 °C, K2)
    if (!off('wtgd')) {
      const g = 'wtgd', W = s => P(`04_trisotgd_${s}_abcn_vo`);
      const objW = txt('wtgd.obj') || obj;
      const on = txt('kh.wtgd.w.tgd') || txt('kh.wtgd.w.c');
      add(g, P('04_Nhietdo'), '4. Nhiệt độ đo', numText(v['wtgd.t'], 1));
      if (on) add(g, P('04_doituongdo'), '4. Đối tượng đo', objW);
      add(g, W('tgd'), '4. tgδ (%)', numText(v['kh.wtgd.w.tgd'], 3));
      add(g, W('C'), '4. C (pF)', numText(v['kh.wtgd.w.c'], 1));
      if (on) { add(g, W('dienapdo'), '4. Điện áp đo (kV)', numText(txt('kh.wtgd.w.u') || '10')); add(g, W('sododo'), '4. Sơ đồ đo', txt('kh.wtgd.w.d') || 'GND'); }
      add(g, P('04_QuydoiK'), '4. Hệ số quy đổi K2', numText(calc['wtgd.k2'], 3));
      if (str(calc['kh.wtgd20.w.tgd'])) {
        add(g, P('04_doituongdo_k'), '4. Quy đổi: đối tượng đo', objW);
        add(g, W('K2_tgd'), '4. Quy đổi tgδ (%)', numText(calc['kh.wtgd20.w.tgd'], 3));
        add(g, W('K2_C'), '4. Quy đổi C (pF)', numText(calc['kh.wtgd20.w.c'], 1));
        add(g, W('K2_dienapdo'), '4. Quy đổi điện áp đo (kV)', numText(calc['kh.wtgd20.w.u']));
        add(g, W('K2_sododo'), '4. Quy đổi sơ đồ đo', str(calc['kh.wtgd20.w.d']));
      }
    }

    // 5. R một chiều; 6. Trở kháng (3 pha rời: chỉ pha của máy)
    const own = ph => !schema.unit || ph === schema.unit;
    if (!off('dcr')) {
      const D = s => P(`05_dientro1chieu_${s}`);
      add('dcr', P('05_Nhietdo'), '5. Nhiệt độ đo', numText(v['dcr.t'], 1));
      const NM = { A: ['AN_dt1chieu', 'DeltaRAN'], B: ['BN_dt1chieu', 'DeltaRBN_dt1chieu'], C: ['CN_dt1chieu', 'DeltaRCN_dt1chieu'] };
      KhSchema.PH3.filter(own).forEach(ph => {
        add('dcr', D(NM[ph][0]), `5. ${ph}N (mΩ)`, numText(v[`kh.dcr.m.${ph}`], 3));
        add('dcr', D(NM[ph][1]), `5. ∆R${ph}N (%)`, numText(both(`kh.dcr.m.d${ph}`), 3));
      });
      add('dcr', D('DeltaRabc_dt1chieu'), '5. ∆R(A,B,C) (%)', numText(both('kh.dcr.m.dabc'), 3));
    }
    if (!off('imp')) KhSchema.PH3.filter(own).forEach(ph => add('imp', P(`06_dotrokhang_${ph}N_trokhang`), `6. Trở kháng ${ph}N (Ω)`, numText(both(`kh.imp.z.${ph}`), 3)));

    // 7. Độ ẩm
    if (!off('moisture')) add('moisture', P('07_Dohamluongam'), '7. Độ ẩm cách điện cứng (%)', numText(v['moist.val'], 2));

    // 8. Biến dòng chân sứ: bảng theo số cuộn n
    if (!off('bct')) {
      const g = 'bct', n = schema.cores, cols = COLS4.filter(mine);
      add(g, P('08_a_kiemtrabenngoai'), '8a. Kiểm tra bên ngoài', txt('bct.visual'));
      add(g, P('08_b_Nhietdo'), '8b. Nhiệt độ đo cách điện', numText(v['bct.t_ir'], 1));
      for (let w = 1; w <= n; w++) cols.forEach(c => add(g, P(irName(n, c, w)), `8b. Cách điện thứ cấp ${w} pha ${c}`, numText(v[`bct.ir.w${w}.${c}`], 3)));
      // từ hóa: mốc 25 / 50 / 75 % (cột khuỷu của app không có trên phiếu); trung tính tối đa 3 cuộn
      cols.forEach(c => {
        const wn = c === 'N' ? Math.min(KhSchema.N_CORES, n) : n;
        for (let w = 1; w <= wn; w++) for (let j = 1; j <= 3; j++) {
          add(g, P(exName(n, c, w, 'u', j)), `8c. Từ hóa pha ${c} cuộn ${w} U mốc ${j}`, numText(v[`bct.ex.${c}.w${w}u.p${j}`], 3));
          add(g, P(exName(n, c, w, 'i', j)), `8c. Từ hóa pha ${c} cuộn ${w} I mốc ${j}`, numText(v[`bct.ex.${c}.w${w}i.p${j}`], 3));
        }
      });
      add(g, P('08_d_Kyhieucuctinhduong'), '8d. Cực tính', txt('bct.polarity'));
      const tap = KhSchema.tapsOf(n);
      for (let w = 1; w <= n; w++) tap(w).forEach(k => {
        const r = `w${w}s${k}`;
        if (cols.some(c => txt(`bct.ratio.${r}.${c}`))) add(g, P(rtName(n, '', w, k)), `8e. Đầu phân dòng cuộn ${w}`, `S1-S${k}`);
        cols.forEach(c => {
          add(g, P(rtName(n, c, w, k)), `8e. Tỷ số cuộn ${w} S1-S${k} pha ${c}`, numText(v[`bct.ratio.${r}.${c}`], 3));
          const e = numText(both(`bct.ratio.${r}.${c}e`), 3);
          // bảng 7 cuộn: ô sai số pha B cuộn 1 S1-S4 trùng tên ô pha A → dấu trang sẽ ghi một giá trị vào cả hai ô; bỏ qua, người dùng tự nhập
          if (DUP_ERR(n, w, k) && (c === 'A' || c === 'B')) { if (e) skipped.push(`sai số BCT 7 cuộn, cuộn 1 S1-S4 pha ${c} = ${e} % (ô pha A, B trùng tên — nhập tay)`); return; }
          add(g, P(rtName(n, c, w, k, true)), `8e. Sai số cuộn ${w} S1-S${k} pha ${c} (%)`, e);
        });
      });
      add(g, P('08_f_Nhietdo'), '8f. Nhiệt độ đo R một chiều', numText(v['bct.t_dcr'], 1));
      for (let w = 1; w <= n; w++) tap(w).forEach(k => {
        const r = `w${w}s${k}`;
        if (cols.some(c => txt(`bct.dcr.${r}.${c}`))) add(g, P(dcName(n, '', w, k)), `8f. Đầu phân dòng cuộn ${w}`, `${w}S1-${w}S${k}`);
        cols.forEach(c => add(g, P(dcName(n, c, w, k)), `8f. R một chiều cuộn ${w} S1-S${k} pha ${c} (Ω)`, numText(v[`bct.dcr.${r}.${c}`], 4)));
      });
    }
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
    return { mark: MbaQltn.MARK, ver: 1, form: FORM, serial: str(v['meta.serial']),
      site: [str(v['meta.project']), str(v['meta.site'])].filter(Boolean).join(' – '), date: str(v['meta.date']), created: new Date().toISOString(),
      values: Object.fromEntries(list.map(x => [x.name, x.value])) };
  }
  const supports = schema => !!schema && schema.layout === 'KH';

  window.KhQltn = {
    FORM, title: 'Thí nghiệm kháng dầu', values, groups, payload, supports, irName, exName, rtName, dcName, dcTag,
    statusOf: (x, sent) => MbaQltn.statusOf(x, sent), defaultPick: (l, s) => MbaQltn.defaultPick(l, s), markSent: (s, l, n, at) => MbaQltn.markSent(s, l, n, at),
    note: 'Phiếu có bảng BCT riêng cho 4, 5, 6, 7 cuộn: tích “Không thực hiện” ở các bảng không dùng trên QLTN. Máy 3 pha rời: chỉ điền cột pha của máy và N. '
      + 'Từ hóa: phiếu có 3 mốc, không có điểm khuỷu.',
  };
  window.QltnForms = Object.assign(window.QltnForms || {}, { KH: window.KhQltn });
})();
