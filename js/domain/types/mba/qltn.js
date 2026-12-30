// MBA: ánh xạ số liệu biên bản sang phiếu nhập trên trang Quản lý thí nghiệm (QLTN) của đơn vị — mẫu
// "Kiểm định và thí nghiệm máy biến áp lực (220kV/500kV)" (mã ô LAB_MBA220_500_…), bố cục như mẫu BBTN 110–220 kV của app.
// Hàm thuần: trả danh sách { name, value, key, label } — giá trị đúng như ghi vào BBTN (R một chiều quy về nhiệt độ quy đổi,
// cột tính ΔR/ΔK lấy từ kết quả đánh giá). Phần điền vào trang QLTN do nút dấu trang (js/ui/qltn-fill.js) làm trong trình
// duyệt của người dùng; app không gửi gì tới QLTN.
// Giai đoạn 1: thông tin đầu phiếu, bảng hạng mục trang 1, mục 1–10. Mục 11 (biến dòng chân sứ) chưa ánh xạ.
// Phiếu MBA 500 kV (tổ 3 máy một pha) cùng mẫu, cùng tên ô (đối chiếu trên QLTN 17/12/2026).
(function () {
  'use strict';
  const FORM = 'LAB_MBA220_500';
  const P = s => `${FORM}_${s}`;
  const range = n => Array.from({ length: n }, (_, i) => i + 1);

  // Ô của phiếu → khóa số liệu của app. Mỗi phần tử: [tên ô QLTN (không tiền tố), khóa app, nhãn hiển thị]
  // schema: mẫu 110–220 kV có OLTC ở cuộn trung áp (schema.oltcWinding = 'MV') đổi chỗ bảng ở mục 7, 8
  function rules(schema) {
    const R = [], onMV = !!schema && schema.oltcWinding === 'MV';
    const add = (name, key, label) => R.push({ name: P(name), key, label });
    // Bảng hạng mục trang 1: ô đánh dấu đã thực hiện và đánh giá (mục 3, 8 trên QLTN đổi chỗ hai ô)
    [['1', 'visual'], ['2', 'noload'], ['4', 'vector'], ['5', 'bushing'], ['6', 'wtgd'], ['7', 'dcr'], ['9', 'oltc'], ['10', 'moisture'], ['11', 'bct']]
      .forEach(([n, id]) => { add(`${n}_1`, `@tick.${id}`, `Hạng mục ${n}: đã thực hiện`); add(`${n}_2`, `@ev.${id}`, `Hạng mục ${n}: đánh giá`); });
    [['12', 'ir', 3], ['13', 'ratio', 8]].forEach(([n, id, no]) => { add(`${n}_2`, `@tick.${id}`, `Hạng mục ${no}: đã thực hiện`); add(`${n}_1`, `@ev.${id}`, `Hạng mục ${no}: đánh giá`); });
    // 1. Kiểm tra bên ngoài
    add('01_kiemtrabenngoai', 'visual.text', '1. Kiểm tra bên ngoài');
    // 2. Không tải
    const NL = [['Uo', 'u'], ['Io', 'i'], ['Po', 'p'], ['Noitat', 's']];
    ['ab', 'bc', 'ca'].forEach((r, i) => NL.forEach(([q, c]) => add(`02_1_Dienapthap_${q}_${i + 1}`, `nl.lv.${r}.${c}`, `2.1 ${r} ${q}`)));
    ['AB', 'BC', 'CA'].forEach((r, i) => NL.forEach(([q, c]) => add(`02_2_Dienapthap_110kv_${q}_${i + 1}`, `nl.hv.${r}.${c}`, `2.2 ${r} ${q}`)));
    const RATED = [['Umean', 'um'], ['Urms', 'ur'], ['I1', 'ia'], ['I2', 'ib'], ['I3', 'ic'], ['Io', 'i0'], ['Pm', 'pm'], ['Po', 'p0']];
    ['r0', 'r1'].forEach((r, i) => RATED.forEach(([q, c]) => add(`02_3_Dodienapdm_${q}_${i + 1}`, `nl.rated.${r}.${c}`, `2.3 lần ${i + 1} ${q}`)));
    // 3. Cách điện
    add('03_1_dienapdo_Nhietdo', 'ir.t', '3. Nhiệt độ đo');
    const IR = [['R15', 'r15'], ['R60', 'r60'], ['R600', 'r600'], ['Kht', 'kht'], ['PI', 'pi'], ['dienapdo', 'u']];
    range(6).forEach(i => IR.forEach(([q, c]) => {
      add(`03_1_cacsodochinh_${q}_${i}`, `ir.meas.r${i - 1}.${c}`, `3. Sơ đồ ${i} ${q}`);
      add(`03_2_cacsodochinh_sdphantich_${q}_${i}`, `ir.c20.r${i - 1}.${c}`, `3. Quy đổi 20 °C sơ đồ ${i} ${q}`);
    }));
    [['loitu_vo', 'r6'], ['gongtu_vo', 'r7'], ['loitu_gongtu', 'r8']].forEach(([q, r]) => add(`03_1_cacsodochinh_R60_${q}`, `ir.meas.${r}.r60`, `3. ${q} R60`));
    [['loitu_vo', 'r6'], ['gongtu_vo', 'r7'], ['gongtu', 'r8']].forEach(([q, r]) => add(`03_1_cacsodochinh_dienapdo_${q}`, `ir.meas.${r}.u`, `3. ${q} điện áp đo`));
    add('03_2_QuydoiK', '@num.notes.ir.k1', '3. Hệ số quy đổi K1');
    // 4. Tổ đấu dây
    add('04_Todauday', 'vector.result', '4. Tổ đấu dây');
    // 5. Sứ: [mục QLTN, tiền tố ô, phía app, cột pha app theo thứ tự Pha1..n, ô nhiệt độ, ô loại sứ]
    const BUSH = [
      ['5.1', '05_1_Suphia110kv_trungtinh_', 'hv', ['A', 'B', 'C'], '05_1_Nhietdo', '05_1_luachon', '05_1_QuydoiK'],
      ['5.2', '05_2_Suphia22kv_', 'mv', ['A', 'B', 'C', 'N'], '05_2_Nhietdo', '05_2_luachon', '05_2_QuydoiK'],
      ['5.3', '05_4_Suphia110kv_trungtinh_', 'lv', ['a', 'b', 'c'], '05_4_Nhietdo', '05_4_loaisu', '05_4_QuydoiK'],
    ];
    const B_INFO = [['kieuloai', 'type'], ['mahieu', 'manuf'], ['sochetao', 'serial']];
    const B_MEAS = [['loi_tgd', 'tgd1'], ['loi_C1', 'c1'], ['loi_Rcd', 'r1'], ['su_tgd', 'tgd2'], ['su_C2', 'c2'], ['su_Rcd', 'r2']];
    const B_C20 = [['loi_tgd', 'tgd1'], ['loi_C1', 'c1'], ['su_tgd', 'tgd2'], ['su_C2', 'c2']];
    BUSH.forEach(([no, pre, side, phs, tName, typeName, kName]) => {
      add(tName, `b.${side}.t`, `${no} Nhiệt độ`);
      add(typeName, `b.${side}.btype`, `${no} Loại sứ`);
      add(kName, `@num.notes.b.${side}.k`, `${no} Hệ số K`);
      phs.forEach((ph, i) => {
        const n = i + 1;
        B_INFO.concat(B_MEAS).forEach(([q, r]) => add(`${pre}Pha${n}_${q}`, `b.${side}.meas.${r}.${ph}`, `${no} Pha ${ph} ${q}`));
        B_INFO.concat(B_C20).forEach(([q, r]) => add(`${pre}K_Pha${n}_${q}`, `b.${side}.c20.${r}.${ph}`, `${no} quy đổi 20 °C Pha ${ph} ${q}`));
      });
      [['loi_tgd', 'tgd1'], ['loi_Rcd', 'r1'], ['su_tgd', 'tgd2'], ['su_Rcd', 'r2']].forEach(([q, r]) => add(`${pre}dienapdo_${q}`, `b.${side}.meas.${r}.u`, `${no} Điện áp đo ${q}`));
      [['loi_tgd', 'tgd1'], ['su_tgd', 'tgd2']].forEach(([q, r]) => add(`${pre}sododo_${q}`, `b.${side}.meas.${r}.d`, `${no} Sơ đồ đo ${q}`));
      [['loi_tgd', 'tgd1'], ['su_tgd', 'tgd2']].forEach(([q, r]) => {
        add(`${pre}K_dienapdo_${q}`, `b.${side}.c20.${r}.u`, `${no} quy đổi 20 °C điện áp đo ${q}`);
        add(`${pre}K_sododo_${q}`, `b.${side}.c20.${r}.d`, `${no} quy đổi 20 °C sơ đồ đo ${q}`);
      });
    });
    // 5.4 Thử điện áp xoay chiều tăng cao (QLTN mã 05_3)
    ['a', 'b', 'c', 'N'].forEach((ph, i) => [['kieuloai', 'type'], ['mahieu', 'manuf'], ['sochetao', 'serial'], ['dienapthu', 'u'], ['tgthu', 'dur'], ['danhgia', 'eval']]
      .forEach(([q, r]) => add(`05_3_Suphia22kv_Pha${i + 1}_${q}`, `b.ac.${r}.${ph}`, `5.4 Pha ${ph} ${q}`)));
    // 6. Tgδ cuộn dây
    add('06_1_Nhietdo', 'wtgd.t', '6. Nhiệt độ');
    add('06_1_QuydoiK', '@num.notes.wtgd.k2', '6. Hệ số quy đổi K2');
    const WT = [['tgd', 'tgd'], ['C', 'c'], ['dienapdo', 'u'], ['sododo', 'd']];
    range(6).forEach(i => WT.forEach(([q, c]) => {
      add(`06_1_cacsododochinh_tgd_${q}_dt${i}`, `wtgd.meas.r${i - 1}.${c}`, `6. Sơ đồ ${i} ${q}`);
      add(`06_1_cacsododochinh_tgd_K2_${q}_dt${i}`, `wtgd.c20.r${i - 1}.${c}`, `6. Quy đổi 20 °C sơ đồ ${i} ${q}`);
    }));
    // 7. Điện trở một chiều (giá trị đã quy đổi nhiệt độ như BBTN)
    const DCR = (names, g, r, no) => names.forEach(([q, c]) => add(q, `${g}.${r}.${c}`, `${no} ${c}`));
    // Phiếu có một bảng 19 nấc (7.1) và một bảng một hàng (7.2). OLTC ở cuộn trung áp: 7.1 ghi cuộn trung áp theo nấc,
    // 7.2 ghi cuộn cao áp, đổi các ô tiêu đề của bảng (như BBTN: schema.docSwaps, docLabel)
    const [byTap, single] = onMV ? ['mv', 'hv'] : ['hv', 'mv'];
    const D1 = [['AN', 'A'], ['DeltaRAN', 'dA'], ['BN', 'B'], ['DeltaRBN', 'dB'], ['CN', 'C'], ['DeltaRCN', 'dC'], ['DeltaRabc', 'dP']];
    const D2 = [['AmN', 'A'], ['DeltaRAmN', 'dA'], ['BmN', 'B'], ['DeltaRBmN', 'dB'], ['CmN', 'C'], ['DeltaRCmN', 'dC'], ['DeltaRabc', 'dP']];
    const heads = (list, pre, g, no) => list.forEach(([q, c]) => add(`${pre}_${q}_txt`, `@head.${g}.${c}`, `${no} tiêu đề cột ${c}`));
    const SIDE = { hv: ['cao thế', 'HV'], mv: ['trung thế', 'MV'] };
    if (onMV) {
      [['07_1', 'HV', byTap], ['07_2', 'MV', single]].forEach(([pre, q, side]) => {
        add(`${pre}_caothe`, `@text.dcr.${side}.${SIDE[side][0]}`, `${pre.slice(1).replace('_', '.')} tên cuộn dây`);
        add(`${pre}_${q}`, `@text.dcr.${side}.${SIDE[side][1]}`, `${pre.slice(1).replace('_', '.')} ký hiệu cuộn dây`);
      });
      heads(D1, '07_1_cuoncaothe110kv', `dcr.${byTap}`, '7.1');
      heads(D2, '07_2_cuoncaothe22kv', `dcr.${single}`, '7.2');
    }
    add('07_1_Nhietdo', `@raw.dcr.${byTap}.t`, '7.1 Nhiệt độ');
    range(19).forEach(t => DCR(D1.map(([q, c]) => [`07_1_cuoncaothe110kv_${q}_nac${t}`, c]), `dcr.${byTap}`, `t${t}`, `7.1 nấc ${t}`));
    add('07_2_Nhietdo', `@raw.dcr.${single}.t`, '7.2 Nhiệt độ');
    DCR(D2.map(([q, c]) => [`07_2_cuoncaothe22kv_${q}_nac1`, c]), `dcr.${single}`, 'r', '7.2');
    add('07_3_Nhietdo', '@raw.dcr.lv.t', '7.3 Nhiệt độ');
    DCR([['Phaab', 'A'], ['DeltaRab', 'dA'], ['Phabc', 'B'], ['DeltaRbc', 'dB'], ['Phaca', 'C'], ['DeltaRca', 'dC'], ['DeltaRabbcca', 'dP']]
      .map(([q, c]) => [`07_3_cuonday10kv_${q}_giatri`, c]), 'dcr.lv', 'r', '7.3');
    // 8. Tỷ số biến (8.2 trên QLTN dùng cùng tên cột "cuonHV_MV")
    const RT = [['Uab_Uambm', 'A'], ['DeltaKab', 'dA'], ['Ubc_Ubmcm', 'B'], ['DeltaKbc', 'dB'], ['Uca_Ucmam', 'C'], ['DeltaKca', 'dC'], ['DeltaKabc', 'dP']];
    [['08_1', 'ratio.hm', '8.1'], ['08_2', onMV ? 'ratio.ml' : 'ratio.hl', '8.2']].forEach(([pre, g, no]) => range(19).forEach(t =>
      RT.forEach(([q, c]) => add(`${pre}_cuonHV_MV_${q}_nac${t}`, `${g}.t${t}.${c}`, `${no} nấc ${t} ${c}`))));
    const R3 = [['Uambm_Uab', 'A'], ['DeltaKambm', 'dA'], ['Ubmcm_Ubc', 'B'], ['DeltaKbmcm', 'dB'], ['Ucmam_Uca', 'C'], ['DeltaKcmam', 'dC'], ['DeltaKabc', 'dP']];
    const g3 = onMV ? 'ratio.hl' : 'ratio.ml';
    if (onMV) { heads(RT, '08_2_cuonHV_MV', 'ratio.ml', '8.2'); heads(R3, '08_3_cuonMV_LV', 'ratio.hl', '8.3'); }
    R3.forEach(([q, c]) => add(`08_3_cuonMV_LV_${q}_giatri`, `${g3}.r.${c}`, `8.3 ${c}`));
    // 9. OLTC
    [['Kieuloai', 'oltc.type'], ['Sochetao', 'oltc.serial'], ['hangsanxuat', 'oltc.manuf'], ['Namsanxuat', 'oltc.year'], ['Ketqua', 'oltc.osc'],
      ['nac1_batdau', 'oltc.d1from'], ['nac1_ketthuc', 'oltc.d1to'], ['nac2_batdau', 'oltc.d2from'], ['nac2_ketthuc', 'oltc.d2to'],
      ['nac1_sovongKtacdong', 'oltc.rounds.d1.k'], ['nac1_sovongketthuc', 'oltc.rounds.d1.cyc'], ['nac2_sovongKtacdong', 'oltc.rounds.d2.k'], ['nac2_sovongketthuc', 'oltc.rounds.d2.cyc']]
      .forEach(([q, k]) => add(`09_${q}`, k, `9. ${q}`));
    // 10. Độ ẩm cách điện cứng
    add('10_Dohamluongam', 'moist.val', '10. Hàm lượng ẩm');
    return R;
  }

  // Ô đầu phiếu (PrimeFaces, theo id): nhiệt độ, độ ẩm môi trường, ghi chú, kết luận
  const HEADER = [['#formDlg:txtWt_input', 'meta.ambT', 'Nhiệt độ môi trường'], ['#formDlg:txtWh_input', 'meta.hum', 'Độ ẩm'],
    ['#formDlg:txtNote', 'meta.remark', 'Ghi chú'], ['#formDlg:txtResult', '@conclusion', 'Kết luận']];

  const firstNum = s => { const m = String(s ?? '').match(/[-+]?\d+(?:[.,]\d+)?/); return m ? m[0] : ''; };
  const str = x => (x === undefined || x === null ? '' : String(x).trim());

  // Giá trị của một khóa app như ghi vào BBTN
  function valueOf(key, ctx) {
    const { state, res, schema, cells } = ctx;
    const v = state.v || {};
    if (key === '@conclusion') return str(v['meta.conclusion']) || str(window.Evaluate && Evaluate.autoConclusion ? Evaluate.autoConclusion(res, schema, state) : '');
    let m = key.match(/^@tick\.(\w+)$/);
    if (m) { const S = res.sec[m[1]] || {}; const t = (state.sum && state.sum.tick && state.sum.tick[m[1]]) ?? !!S.status; return t ? true : ''; }
    m = key.match(/^@ev\.(\w+)$/);
    if (m) {
      const S = res.sec[m[1]] || {}, tick = (state.sum && state.sum.tick && state.sum.tick[m[1]]) ?? !!S.status, ev = state.sum && state.sum.ev && state.sum.ev[m[1]];
      // ô chọn của QLTN chỉ có Đạt / Không đạt: chữ khác (Thiếu dữ liệu, Cần xem xét) để người dùng tự chọn
      const t = ev === '—' ? '' : str(ev || (tick ? S.text : ''));
      return /^(Đạt|Không đạt)$/.test(t) ? t : '';
    }
    m = key.match(/^@num\.notes\.(.+)$/);
    if (m) return firstNum(res.notes && res.notes[m[1]]);
    m = key.match(/^@raw\.(.+)$/);
    if (m) return str(v[m[1]]);
    // Ô tiêu đề (chỉ có khi đổi chỗ bảng): ghi khi lưới của bảng có số liệu. "(%)" đã in sẵn trên phiếu
    m = key.match(/^@(head|text)\.((?:dcr|ratio)\.\w+)\.(.+)$/);
    if (m) {
      const gc = Object.values(cells).filter(x => x.g.id === m[2]);
      if (!gc.some(x => x.c.phase && str(v[`${m[2]}.${x.r.k}.${x.c.k}`]))) return '';
      if (m[1] === 'text') return m[3];
      const c = (gc.find(x => x.c.k === m[3]) || {}).c;
      return c ? str(c.docLabel || c.label).replace(/\s*\(%\)\s*$/, '') : '';
    }
    const cell = cells[key];
    if (cell) {
      const { g, c } = cell;
      let val = (g.readonly || c.calc) ? res.calc[key] : (str(v[key]) || res.calc[key]);
      // R một chiều: giá trị quy về nhiệt độ quy đổi theo nhiệt độ đo của pha (như BBTN)
      if (/^dcr\.(hv|mv|lv)$/.test(g.id) && c.phase) val = res.calc[key.replace(/\.([ABC])$/, '.r75$1')];
      return str(val);
    }
    // số liệu cũ của lưới không còn trên biểu mẫu (đổi cuộn đặt OLTC, đổi mẫu) không gửi
    if (/^(dcr|ratio)\.\w+\.\w+\.\w+$/.test(key)) return '';
    if (/\.btype$/.test(key)) return str(v[key]) || 'RIP';
    return str(v[key]);
  }

  // Tổ 3 MBA một pha (mẫu chung 3P): phiếu QLTN có chỗ cho một máy ở mục 2, 3, 6, 10 → chiếu biên bản sang mẫu theo pha của
  // pha được chọn (như xuất BBTN riêng từng pha: R một chiều, tỷ số biến giữ cả 3 pha; sứ, OLTC theo máy đó) rồi đánh giá lại.
  // Mẫu theo pha (1P) cùng khóa số liệu với mẫu 110–220 kV nên dùng chung bảng ánh xạ.
  const phases = schema => (schema && schema.layout === Schema.LAYOUT_3P ? ['A', 'B', 'C'] : null);
  function project(state, res, schema, opts = {}) {
    if (!phases(schema)) return { state, res, schema };
    const ph = ['A', 'B', 'C'].includes(opts.phase) ? opts.phase : 'A';
    const cfg = JSON.parse(JSON.stringify(state.cfg || {}));
    cfg.template = ph; cfg.topology = 'bank1p'; cfg.reportScope = 'combined';
    const tgt = Schema.build(cfg);
    const st = MbaReport.phaseState(state, schema, tgt, ph);
    return { state: st, res: Evaluate.evaluate(st, opts.FX || null, tgt, { history: opts.history, sessionId: opts.sessionId }), schema: tgt, phase: ph };
  }

  // Danh sách giá trị cần điền (bỏ ô trống). Hạng mục không thực hiện (cfg.skip) không có số liệu.
  // opts (mẫu 3P): { phase: 'A' | 'B' | 'C', FX: số liệu xuất xưởng đang dùng, history, sessionId: lịch sử đo như biên bản đang mở }
  function values(state0, res0, schema0, opts) {
    const { state, res, schema } = project(state0, res0, schema0, opts);
    const st = window.Report && Report.performed ? Report.performed(state, schema, Schema.ATT_SECTIONS) : state;
    const cells = {};
    Common.eachGrid(schema, g => g.rows.forEach(r => g.cols.forEach(c => { cells[`${g.id}.${r.k}.${c.k}`] = { g, r, c }; })));
    const ctx = { state: st, res, schema, cells };
    const out = [];
    HEADER.forEach(([name, key, label]) => { const value = valueOf(key, ctx); if (value !== '') out.push({ name, key, label, value }); });
    rules(schema).forEach(x => { const value = valueOf(x.key, ctx); if (value !== '' && value !== undefined) out.push(Object.assign({ value }, x)); });
    out.forEach(x => { x.group = groupOf(x.name, x.key); });
    return out;
  }

  // Nhóm theo hạng mục để người dùng tích chọn phần cần điền (nạp QLTN nhiều lần). Ô đánh dấu / đánh giá ở bảng hạng mục
  // trang 1 đi cùng hạng mục của nó; đầu phiếu (nhiệt độ, độ ẩm, ghi chú, kết luận) là nhóm riêng.
  const SEC_OF = { '01': 'visual', '02': 'noload', '03': 'ir', '04': 'vector', '05': 'bushing', '06': 'wtgd', '07': 'dcr', '08': 'ratio', '09': 'oltc', '10': 'moisture' };
  const GROUP_ORDER = ['head', 'visual', 'noload', 'ir', 'vector', 'bushing', 'wtgd', 'dcr', 'ratio', 'oltc', 'moisture', 'bct'];
  function groupOf(name, key) {
    const m = String(key || '').match(/^@(?:tick|ev)\.(\w+)$/);
    if (m) return m[1];
    const n = String(name || '').slice(FORM.length).match(/^_(\d\d)_/);
    return n && SEC_OF[n[1]] ? SEC_OF[n[1]] : 'head';
  }
  // → [{ id, label, n }] theo thứ tự phiếu, chỉ nhóm có ô
  function groups(list, schema) {
    const secs = (schema && schema.sections) || [];
    return GROUP_ORDER.map(id => {
      const n = list.filter(x => x.group === id).length;
      const s = secs.find(x => x.id === id);
      const label = id === 'head' ? 'Đầu phiếu (nhiệt độ, độ ẩm, ghi chú, kết luận)' : s ? `${s.no}. ${s.title}` : id;
      return { id, label, n };
    }).filter(g => g.n);
  }
  // So với lần chép trước (sent: { tên ô: { v, at } }): 'new' chưa chép, 'changed' giá trị đã đổi, 'sent' đã chép đúng giá trị này
  const sentText = v => (v === true ? 'true' : String(v));
  function statusOf(x, sent) {
    const s = sent && sent[x.name];
    return !s ? 'new' : s.v === sentText(x.value) ? 'sent' : 'changed';
  }
  // Mặc định chọn ô chưa chép hoặc đã đổi; lần đầu (chưa chép gì) chọn tất cả
  const defaultPick = (list, sent) => list.filter(x => statusOf(x, sent) !== 'sent').map(x => x.name);
  // Ghi nhận các ô vừa chép
  function markSent(sent, list, names, at) {
    const out = Object.assign({}, sent || {}), pick = new Set(names);
    list.forEach(x => { if (pick.has(x.name)) out[x.name] = { v: sentText(x.value), at }; });
    return out;
  }

  // Gói dữ liệu dán sang QLTN (bộ nhớ tạm): đầu "SITETEST-QLTN" để nút điền nhận ra
  const MARK = 'SITETEST-QLTN';
  // pick: danh sách tên ô cần điền (bỏ trống = tất cả)
  function payload(state, res, schema, pick, opts) {
    const only = pick ? new Set(pick) : null;
    const list = values(state, res, schema, opts).filter(x => !only || only.has(x.name));
    const ph = phases(schema) ? project(state, res, schema, opts).phase : '';
    const v = state.v || {};
    const serial = ph ? str((state.cfg.ps || {})[ph]) || str(v['meta.serial']) : str(v['meta.serial']);
    return { mark: MARK, ver: 1, form: FORM, serial, ...(ph ? { phase: ph } : {}), site: [str(v['meta.project']), str(v['meta.site'])].filter(Boolean).join(' – '),
      date: str(v['meta.date']), created: new Date().toISOString(), values: Object.fromEntries(list.map(x => [x.name, x.value])) };
  }
  // Mẫu biên bản dùng được: MBA 3 pha 110–220 kV (bố cục trùng phiếu QLTN 220kV/500kV), mẫu theo pha (cùng khóa số liệu)
  // và mẫu chung 3 pha của tổ 3 MBA một pha (chọn pha khi chép)
  const supports = schema => !!schema && [Schema.LAYOUT_110, '1P', Schema.LAYOUT_3P].includes(schema.layout);

  window.MbaQltn = { FORM, MARK, rules, values, payload, supports, phases, HEADER, groupOf, groups, statusOf, defaultPick, markSent,
    title: 'Kiểm định và thí nghiệm máy biến áp lực', note: 'Mục 11 (biến dòng chân sứ) nhập tay.',
    // ghi chú theo biểu mẫu đang mở (hộp thoại Gửi sang QLTN)
    noteFor: schema => (schema && schema.oltcWinding === 'MV'
      ? 'OLTC ở cuộn trung áp: bảng 7.1 ghi cuộn trung áp theo nấc, 7.2 ghi cuộn cao áp; bảng 8.2 ghi MV:LV theo nấc, 8.3 ghi HV:LV. Tiêu đề cột đã đổi theo; dòng đề mục 8.2, 8.3 in sẵn trên phiếu không sửa được. Kiểm tra lại đề mục 7.1, 7.2 trước khi ghi phiếu.' : '') };
  // phiếu QLTN theo loại thiết bị (giao diện js/ui/qltn-ui.js chọn theo state.type)
  window.QltnForms = Object.assign(window.QltnForms || {}, { MBA: window.MbaQltn });
})();
