// MC: ánh xạ số liệu biên bản sang phiếu nhập "Thí nghiệm máy cắt SF6" trên trang Quản lý thí nghiệm (QLTN) của đơn vị
// (mã ô LAB_MAY_CAT_SF6_…). Hàm thuần: trả danh sách { name, label, value, group }. Điền vào trang QLTN do dấu trang
// "Điền từ SiteTest" (js/ui/qltn-ui.js) làm trong trình duyệt của người dùng; app không gửi gì tới QLTN.
// Phiếu có bảng riêng theo cấu hình: cách điện (1 chỗ cắt: 1 bộ / 3 bộ truyền động; 2, 3, 4 chỗ cắt), R cuộn (1 bộ, 3 bộ,
// 3 bộ hai trụ), động cơ, khí SF6 (1 bộ, 3 bộ), thời gian (1–4 chỗ cắt). Tên ô đối chiếu trên phiếu thật (09/12/2026).
// Ô "Không thực hiện" của từng bảng do máy chủ QLTN sinh tên → người dùng tự tích các bảng không dùng.
(function () {
  'use strict';
  const FORM = 'LAB_MAY_CAT_SF6';
  const P = s => `${FORM}_${s}`;
  const PH = ['A', 'B', 'C'];
  const SEC_NO = { visual: 1, ir: 2, coil: 3, motor: 4, timing: 5, aux: 6, sf6: 7, cap: 8, hv: 9, hyd: 10 };
  const AUX_MAX = 12;

  const HEADER = [['#formDlg:txtWt_input', 'meta.ambT', 'Nhiệt độ môi trường'], ['#formDlg:txtWh_input', 'meta.hum', 'Độ ẩm'],
    ['#formDlg:txtNote', 'meta.remark', 'Ghi chú']];
  const COIL = { close: 'cuondong', trip1: 'cuoncat1', trip2: 'cuoncat2' };

  const str = x => (x === undefined || x === null ? '' : String(x).trim());
  const toNum = x => { const m = str(x).replace(/\s/g, '').replace(',', '.').match(/^[-+]?\d+(?:\.\d+)?$/); return m ? +m[0] : NaN; };
  const ok = Number.isFinite;
  // ô số của QLTN: dấu chấm thập phân; "> 10000" → "10000"
  const numText = x => { const n = toNum(str(x).replace(/^\s*>\s*/, '')); return ok(n) ? String(n) : ''; };

  // ---------------------------------------------------------------- tên ô theo cấu hình
  // Cách điện. row: main | open | ctrl | close | trip1 | trip2 | motor; col: 'u' (điện áp đo) hoặc pha; b: chỗ cắt; pole: trụ (2 = trụ 2)
  function irName(n, drives, row, col, b, pole) {
    if (n === 1) {
      const one = drives === '1';
      const r = { main: 1, open: 2, ctrl: 3, close: 4, trip1: 5, trip2: 6, motor: 7 }[row];
      const pre = one ? '02_1_a_Mc3p1_' : '02_1_b_Mc3p3_';
      if (col === 'u') return `${pre}Cell${r}_1`;
      if (pole === 2) return null;
      // 1 bộ truyền động: mạch điều khiển, cuộn, động cơ một ô chung (cột 2)
      if (one && r >= 3) return col === 'A' ? `${pre}Cell${r}_2` : null;
      return `${pre}Cell${r}_${PH.indexOf(col) + 2}`;
    }
    const pre = `02_${n}_${n}tiepdiem_`;
    const q = { main: 'sc', open: 'giuatiepdiemMC', ctrl: 'machdieukhien', close: 'cuondong', trip1: 'cuoncat1', trip2: 'cuoncat2', motor: 'dongcotichnang' }[row];
    if (col === 'u') return `${pre}${q}_dienapdo`;
    if (row === 'open') return `${pre}${q}_pha${col}${b}`;
    if (pole === 2) return n === 4 && COIL[row] ? `${pre}${q}_pha${col}2` : null;
    return `${pre}${q}_pha${col}`;
  }
  // R cuộn: cột 'ABC' (1 bộ) hoặc pha; trụ 1, 2 (hai trụ mỗi pha)
  function coilName(drives, coil, col, pole) {
    if (drives === '1') return `03_1_3pha1bo_phaA_${COIL[coil]}`;
    if (drives === '3x2') return `03_3_3pha3bo_1pha_Pha${col}${pole || 1}_${COIL[coil]}`;
    return `03_2_3pha3bo_pha${col}_${COIL[coil]}`;
  }
  const MOT = { r: 'dientro', i: 'dong', t: 'thoigian' };
  const motorName = (drives, row, col) => (drives === '1' ? `04_1_3pha1bo_PhaA_${MOT[row]}` : `04_2_3pha3bo_Pha${col}_${MOT[row]}`);
  // Thời gian: q của app (rc, o1, o2, c, pir, co, dead) → ô phiếu; 1 chỗ cắt không có ô PIR
  const T1 = { rc: 'dientrotx', o1: 'tgcatcuon1', o2: 'tgcatcuon2', c: 'tgdong', co: 'tgtiepxucCO', dead: 'tgngungtx3s_CO' };
  const TN = { rc: 'dientrotx', o1: 'tgcatcuon1', o2: 'tgcatcuon2', c: 'tgdong', pir: 'tgdtdong', co: 'tgtx', dead: 'tgngungtx' };
  function timeName(n, ph, b, q) {
    if (n === 1) return T1[q] ? `05_1_1tiepdiem_1pha_Pha${ph}_${T1[q]}` : null;
    return `05_${n}_${n}tiepdiem_1pha_Pha${ph}${b}_${TN[q]}`;
  }
  // Độ không đồng thời: kind 'in' (trong pha, theo pha) | 'ph' (giữa các pha); q: o1 | o2 | c (PIR: phiếu không có ô)
  const SY = { o1: 'cuoncat1', o2: 'cuoncat2', c: 'dong' };
  function syncName(n, kind, q, ph) {
    if (!SY[q]) return null;
    if (n === 1) return kind === 'ph' ? `05_1_1tiepdiem_1pha_PhaA_${SY[q]}` : null;
    const pre = `05_${n}_${n}tiepdiem_1pha_`;
    return kind === 'in' ? `${pre}Pha${ph}1_1pha${SY[q]}` : `${pre}PhaA1_cacpha${SY[q]}`;
  }
  const SF1 = { p: 'apluc', ppm: 'doamppm', dew: 'doamof', pur: 'dotinhkhiet', so2: 'tpso2', hf: 'tphf', lv1: 'tdal', lv2: 'tdal2' };
  const SF3 = Object.assign({}, SF1, { lv1: 'tphfC1', lv2: 'tphfC2' });
  const sf6Name = (drives, row, ph) => (drives === '1' ? `07_1_3pha1bo_PhaA_${SF1[row]}` : `07_2_3pha3bo_Pha${ph}_${SF3[row]}`);

  /**
   * Danh sách ô cần điền (bỏ ô trống). Hạng mục không thực hiện không có số liệu. out.skipped: số liệu phiếu không có ô.
   * @returns {{ name, label, value, group }[]}
   */
  function values(state, res, schema) {
    const v = state.v || {}, cfg = state.cfg || {}, calc = (res && res.calc) || {}, out = [], skipped = [];
    const off = id => !!(window.Report && Report.isSkipped ? Report.isSkipped(state, id) : ((cfg.skip || {})[id]));
    const add = (group, name, label, value) => { if (value !== '' && value !== undefined && value !== null) out.push({ name: P(name), label, value, group }); };
    const txt = k => str(v[k]);
    const n = schema.breaks, drives = schema.drives;
    const grid = id => (window.Common && Common.findGrid ? Common.findGrid(schema, id) : null);
    // ô phiếu không có: ghi lại để người dùng nhập tay
    const put = (group, name, label, value) => {
      if (value === '' || value === undefined || value === null) return;
      if (name) add(group, name, label, value); else skipped.push(`${label}: ${value}`);
    };

    HEADER.forEach(([name, key, label]) => {
      const x = key === 'meta.remark' ? txt(key) : numText(v[key]);
      if (x) out.push({ name, label, value: x, group: 'head' });
    });
    const concl = txt('meta.conclusion') || str(McEvaluate.autoConclusion(res, schema, state));
    if (concl) out.push({ name: '#formDlg:txtResult', label: 'Kết luận', value: concl, group: 'head' });

    // trang 1: đã thực hiện + đánh giá (ô QLTN chỉ có Đạt / Không đạt)
    const sum = state.sum || {};
    schema.sections.forEach(s => {
      const no = SEC_NO[s.id];
      if (!no) return;
      const S = (res.sec || {})[s.id] || {};
      const tick = !off(s.id) && ((sum.tick || {})[s.id] ?? !!S.status);
      const ev = (sum.ev || {})[s.id], t = ev === '—' ? '' : str(ev || (tick ? S.text : ''));
      add(s.id, `00_${no}_1`, `Hạng mục ${no}: đã thực hiện`, tick ? true : '');
      add(s.id, `00_${no}_2`, `Hạng mục ${no}: đánh giá`, tick && /^(Đạt|Không đạt)$/.test(t) ? t : '');
    });

    // 1. Kiểm tra bên ngoài + thao tác (tên ô của phiếu: hàng "đóng" mang chữ 70UDK, hàng "cắt" mang chữ 75UDK)
    if (!off('visual')) {
      add('visual', '01_kiemtrabenngoai', '1. Kiểm tra bên ngoài', txt('visual.text'));
      add('visual', '01_ThaoTacDongMo_Tay3Lan_DanhGia_02_03', '1. Thao tác bằng tay: đánh giá', txt('mc.op.man.eval'));
      add('visual', '01_DienAp_70UDK_DanhGia_03_02', '1. Đóng bằng điện: % UĐK', numText(v['mc.op.close.u']));
      add('visual', '01_DienAp_70UDK_DanhGia_03_03', '1. Đóng bằng điện: đánh giá', txt('mc.op.close.eval'));
      add('visual', '01_DienAp_75UDK_DanhGia_03_02', '1. Cắt bằng điện: % UĐK', numText(v['mc.op.open.u']));
      add('visual', '01_DienAp_75UDK_DanhGia_03_03', '1. Cắt bằng điện: đánh giá', txt('mc.op.open.eval'));
    }

    // 2. Cách điện
    const ir = grid('mc.ir');
    if (!off('ir') && ir) {
      const kindOf = r => (r.k === 'main' ? 'main' : /^open/.test(r.k) ? 'open' : r.coil || r.k);
      const uDone = new Set();
      ir.rows.forEach(r => {
        const kind = kindOf(r);
        const has = PH.some(ph => txt(`mc.ir.${r.k}.${ph}`));
        if (has && !uDone.has(kind)) { uDone.add(kind); put('ir', irName(n, drives, kind, 'u'), `2. ${r.label}: điện áp đo`, numText(txt(`mc.ir.${r.k}.u`) || r.u)); }
        // 1 bộ truyền động: mạch điều khiển / cuộn / động cơ ghi một ô — lấy pha đầu tiên có số
        const one = n === 1 && drives === '1' && kind !== 'main' && kind !== 'open';
        if (one) {
          const ph = PH.find(x => txt(`mc.ir.${r.k}.${x}`));
          if (ph) put('ir', r.pole === 2 ? null : irName(n, drives, kind, 'A'), `2. ${r.label}`, numText(v[`mc.ir.${r.k}.${ph}`]));
          return;
        }
        PH.forEach(ph => put('ir', irName(n, drives, kind, ph, r.b, r.pole), `2. ${r.label} pha ${ph}`, numText(v[`mc.ir.${r.k}.${ph}`])));
      });
    }
    // 3. R cuộn đóng / cắt
    const coil = grid('mc.coil');
    if (!off('coil') && coil) coil.rows.forEach(r => coil.cols.forEach(c => {
      const name = drives === '3x2' || !r.pole || r.pole === 1 ? coilName(drives, r.coil, c.k, r.pole) : null;
      put('coil', name, `3. ${r.label}${c.k === 'ABC' ? '' : ` pha ${c.k}`}`, numText(v[`mc.coil.${r.k}.${c.k}`]));
    }));
    // 4. Động cơ
    const mot = grid('mc.motor');
    if (!off('motor') && mot) mot.rows.forEach(r => mot.cols.forEach(c => put('motor', motorName(drives, r.k, c.k), `4. ${r.label}${c.k === 'ABC' ? '' : ` pha ${c.k}`}`, numText(v[`mc.motor.${r.k}.${c.k}`]))));
    // 5. Thời gian, R tiếp xúc, độ không đồng thời (ô trống: giá trị app tính)
    const tg = grid('mc.t');
    if (!off('timing') && tg) {
      tg.rows.forEach(r => tg.cols.forEach(c => put('timing', timeName(n, r.ph, r.b, c.k), `5. ${c.label} ${r.k}`, numText(v[`mc.t.${r.k}.${c.k}`]))));
      const sIn = grid('mc.syncp');
      if (sIn) sIn.rows.forEach(r => PH.forEach(ph => {
        const k = `mc.syncp.${r.k}.${ph}`;
        put('timing', syncName(n, 'in', r.k, ph), `5. Không đồng thời trong pha ${ph} – ${r.label}`, numText(txt(k) || calc[k]));
      }));
      const sPh = grid('mc.synca');
      if (sPh) sPh.rows.forEach(r => {
        const k = `mc.synca.${r.k}.v`;
        put('timing', syncName(n, 'ph', r.k), `5. Không đồng thời giữa các pha – ${r.label}`, numText(txt(k) || calc[k]));
      });
    }
    // 6. Tiếp điểm phụ (phiếu 12 dòng; ô chữ giữ nguyên cách ghi, vd 0,3/0,3/0,5)
    const aux = grid('mc.aux');
    if (!off('aux') && aux) {
      let row = 0;
      aux.rows.forEach(r => {
        const cl = txt(`mc.aux.${r.k}.clamp`), ab = txt(`mc.aux.${r.k}.ab`), rr = txt(`mc.aux.${r.k}.r`);
        if (!cl && !rr) return;
        row++;
        if (row > AUX_MAX) { skipped.push(`6. Tiếp điểm phụ ${cl || r.label}${ab ? ` (${ab})` : ''}: ${rr}`); return; }
        add('aux', `06_Dodientro_hangkep_${row}`, `6. Dòng ${row}: hàng kẹp`, cl);
        add('aux', `06_Dodientro_tiepdiem_${row}`, `6. Dòng ${row}: tiếp điểm`, ab);
        add('aux', `06_Dodientro_dientro_${row}`, `6. Dòng ${row}: điện trở (Ω)`, rr);
      });
    }
    // 7. Khí SF6 (1 bộ truyền động: một cột — lấy pha đầu tiên có số)
    const sf = grid('mc.sf6');
    if (!off('sf6') && sf) sf.rows.forEach(r => {
      if (drives === '1') {
        const ph = PH.find(x => txt(`mc.sf6.${r.k}.${x}`));
        if (ph) put('sf6', sf6Name(drives, r.k), `7. ${r.label}`, numText(v[`mc.sf6.${r.k}.${ph}`]));
        return;
      }
      PH.forEach(ph => put('sf6', sf6Name(drives, r.k, ph), `7. ${r.label} pha ${ph}`, numText(v[`mc.sf6.${r.k}.${ph}`])));
    });
    // 8. Tụ phân áp
    const cap = grid('mc.cap');
    if (cap && !off('cap')) cap.rows.forEach(r => PH.forEach(ph => put('cap', `08_diendungtuphanap_Pha${ph}_${r.b}`, `8. Tụ ${r.b} pha ${ph}`, numText(v[`mc.cap.${r.k}.${ph}`]))));
    // 9. Cao áp: hàng sơ cấp – đất (app có một kết quả chung cho 3 pha)
    if (schema.sections.some(s => s.id === 'hv') && !off('hv') && (txt('hv.u') || txt('hv.eval'))) {
      add('hv', '09_dienapxoaychieu_Dienapdo_dandiensc', '9. Điện áp thử (kV)', numText(v['hv.u']));
      add('hv', '09_dienapxoaychieu_Tgthu_dandiensc', '9. Thời gian thử (s)', numText(txt('hv.time') || (txt('hv.u') ? '60' : '')));
      [['A', '02_04'], ['B', '02_05'], ['C', '02_06']].forEach(([ph, s]) => add('hv', `09_DanDienSoCap_Dat_Pha${ph}_${s}`, `9. Đánh giá pha ${ph}`, txt('hv.eval')));
    }
    // 9. hàng "giữa 2 tiếp điểm ở trạng thái mở"
    if (schema.sections.some(s => s.id === 'hv') && !off('hv') && (txt('hv.ou') || txt('hv.oeval'))) {
      add('hv', '09_dienapxoaychieu_Dienapdo_2tiepdiemmo', '9. Tiếp điểm mở: điện áp thử (kV)', numText(v['hv.ou']));
      add('hv', '09_dienapxoaychieu_Tgthu_2tiepdiemmo', '9. Tiếp điểm mở: thời gian thử (s)', numText(txt('hv.otime') || (txt('hv.ou') ? '60' : '')));
      [['A', '03_04'], ['B', '03_05'], ['C', '03_06']].forEach(([ph, s]) => add('hv', `09_2TiepDiem_TrangThaiMo_Pha${ph}_${s}`, `9. Tiếp điểm mở: đánh giá pha ${ph}`, txt('hv.oeval')));
    }
    // 10. Áp lực truyền động: ô số của phiếu — ô ghi dạng "20/15" (∆P/t) phải nhập tay
    const hyd = grid('mc.hyd');
    if (hyd && !off('hyd')) hyd.rows.forEach(r => hyd.cols.forEach(c => {
      const raw = txt(`mc.hyd.${r.k}.${c.k}`), ph = c.k === 'ABC' ? 'A' : c.k;
      if (!raw) return;
      const x = numText(raw), label = `10. ${r.label}${c.k === 'ABC' ? '' : ` pha ${c.k}`}`;
      if (x) add('hyd', `10_apluc_thuyluc_Pha${ph}_${r.k === 'loss' ? 'tonhaoapluc' : 'tgapluc'}`, label, x);
      else skipped.push(`${label}: ${raw}`);
    }));
    out.skipped = skipped;
    return out;
  }

  function groups(list, schema) {
    const secs = (schema && schema.sections) || [];
    return ['head'].concat(Object.keys(SEC_NO)).map(id => {
      const k = list.filter(x => x.group === id).length;
      const s = secs.find(x => x.id === id);
      return { id, label: id === 'head' ? 'Đầu phiếu (nhiệt độ, độ ẩm, ghi chú, kết luận)' : s ? `${s.no}. ${s.title}` : id, n: k };
    }).filter(g => g.n);
  }

  function payload(state, res, schema, pick) {
    const only = pick ? new Set(pick) : null;
    const list = values(state, res, schema).filter(x => !only || only.has(x.name));
    const v = state.v || {};
    return { mark: MbaQltn.MARK, ver: 1, form: FORM, serial: [v['meta.serial'], v['meta.serialB'], v['meta.serialC']].map(str).filter(Boolean).join(', '),
      site: [str(v['meta.project']), str(v['meta.site'])].filter(Boolean).join(' – '), date: str(v['meta.date']), created: new Date().toISOString(),
      values: Object.fromEntries(list.map(x => [x.name, x.value])) };
  }
  const supports = schema => !!schema && schema.layout === 'MC';

  window.McQltn = {
    FORM, title: 'Thí nghiệm máy cắt SF6', values, groups, payload, supports, irName, coilName, motorName, timeName, syncName, sf6Name,
    statusOf: (x, sent) => MbaQltn.statusOf(x, sent), defaultPick: (l, s) => MbaQltn.defaultPick(l, s), markSent: (s, l, n, at) => MbaQltn.markSent(s, l, n, at),
    note: 'Phiếu có bảng riêng theo số chỗ cắt và số bộ truyền động: tích “Không thực hiện” ở các bảng không dùng trên QLTN. '
      + 'Phiếu không có ô cho: thời gian / độ không đồng thời điện trở đóng trước của MC 1 chỗ cắt, cuộn trụ 2 (trừ MC 4 chỗ cắt ở bảng cách điện), '
      + 'tiếp điểm phụ quá 12 dòng — app liệt kê để nhập tay.',
  };
  window.QltnForms = Object.assign(window.QltnForms || {}, { MC: window.McQltn });
})();
