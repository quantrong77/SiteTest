// MBA: phần giao diện riêng của loại thiết bị — chú thích từng hạng mục, cấu hình ở mục 0, công cụ mục 5/6/7/8/9/11
// (sứ, đối tượng đo tgδ, Haefely 2293 và xem trước chụp sóng OLTC, CPC 100), file test report sứ Hitachi. Lõi giao diện (js/ui/app.js) gọi qua TypeUI.MBA.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const LS_HIT = 'bbtn-mba.customHitachi'; // (cũ) một file
  const LS_BCT_TPL = 'bbtn-mba.bctTemplate'; // mẫu phụ lục BCT (.docx) của đơn vị: { name, b64 }
  const LS_BCT_RPT = 'bbtn-mba.bctReportTemplate'; // mẫu BBTN BCT rời (.docx): { name, b64 }
  const LS_HITS = 'bbtn-mba.hitachiFiles'; // các file test report sứ nạp thêm: [{ name, b64 }]
  let cpcTarget = null; // ô pha/phía đang tải XML CPC 100

  // ---------------------------------------------------------------- số liệu xuất xưởng nhập / sửa tay (state.fxo)
  // Mục điện trở cách điện / tgδ cuộn dây: mỗi máy một bảng số liệu XX (Test Report, sửa được) + nhiệt độ đo XX để quy đổi;
  // giá trị nhập tay chồng lên Test Report (Factory.overlay) cho đánh giá; nút lưu ghi lần FAT của máy vào CSDL.
  const FXO_PARAMS = { ir: [['r60', 'R60 (MΩ)', 0], ['kht', 'Kht', 2], ['pi', 'PI', 2]], wtgd: [['tgd', 'tgδ (%)', 3], ['c', 'C (pF)', 1]] };
  const fxoUnits = state => (Schema.layoutOf(state.cfg) === Schema.LAYOUT_3P
    ? ['A', 'B', 'C'].map(p => ({ phase: p, serial: state.cfg.ps[p] || '', grid: id => `${id}.${p}.meas` }))
    : [{ phase: '', serial: state.v['meta.serial'] || '', grid: id => `${id}.meas` }]).filter(u => String(u.serial).trim());
  function fxoBox(id, A) {
    if (!FXO_PARAMS[id]) return '';
    const { state, esc } = A, fm = Common.fmt, ov = state.fxo || {};
    const FXo = Factory.overlay(A.FX, ov), base = A.FX;
    const units = fxoUnits(state);
    if (!units.length) return '';
    const vn = x => (x === null || x === undefined ? '' : String(x));
    const params = FXO_PARAMS[id];
    const tables = units.map(u => {
      const g = Common.findGrid(A.schema, u.grid(id));
      if (!g) return '';
      const rows = g.rows.filter(r => r.fcfg && (id === 'ir' || !r.core));
      const o = ov[u.serial] || {}, sn = esc(u.serial);
      const tBase = base && base.insT ? base.insT(u.serial) : null, tNow = FXo ? FXo.insT(u.serial) : null;
      const cell = (r, p, n) => {
        if (r.core && p !== 'r60') return '<td class="na"></td>';
        const raw = ((o.ins || {})[r.fcfg] || {})[p], b = base ? base.ins(r.fcfg, p, u.serial) : null;
        return `<td><input class="fxo-in${raw !== undefined && raw !== '' ? ' is-edited' : ''}" inputmode="decimal" data-fxo="${sn}|${esc(r.fcfg)}|${p}" value="${esc(vn(raw))}" placeholder="${b !== null && b !== undefined ? esc(fm(b, n)) : '—'}" aria-label="${esc(`${p} xuất xưởng ${r.label} máy ${u.serial}`)}"></td>`;
      };
      const r20 = r => {
        if (id !== 'ir') return '';
        const x = FXo && !r.core ? FXo.ins(r.fcfg, 'r60', u.serial) : null;
        if (!Number.isFinite(x)) return '<td class="num">—</td>';
        return Number.isFinite(tNow) ? `<td class="num">${fm(QD.convIR(x, tNow, 20).val, 0)}</td>`
          : `<td class="num" title="Thiếu nhiệt độ đo XX: coi như đo ở 20 °C">${fm(x, 0)}*</td>`;
      };
      return `<div class="fxo-unit"><div class="fxo-head"><b>${u.phase ? `Pha ${u.phase} · ` : ''}${sn}</b>
          <label>Nhiệt độ đo XX (°C) <input class="fxo-in fxo-t${o.insT !== undefined && o.insT !== '' ? ' is-edited' : ''}" inputmode="decimal" data-fxo="${sn}|insT" value="${esc(vn(o.insT))}" placeholder="${Number.isFinite(tBase) ? esc(fm(tBase, 1)) : 'chưa có'}" aria-label="Nhiệt độ đo cách điện xuất xưởng máy ${sn}"></label>
          ${Number.isFinite(tNow) ? '' : '<span class="badge st-warn">Thiếu nhiệt độ XX — coi như 20 °C (*)</span>'}</div>
        <div class="ftable-wrap"><table class="ftable fxo-table"><thead><tr><th>Đối tượng đo</th>${params.map(([, l]) => `<th>${esc(l)} XX</th>`).join('')}${id === 'ir' ? '<th>R60 XX @20 °C</th>' : ''}</tr></thead>
        <tbody>${rows.map(r => `<tr><th>${esc(r.label)}</th>${params.map(([p, , n]) => cell(r, p, n)).join('')}${r20(r)}</tr>`).join('')}</tbody></table></div></div>`;
    }).join('');
    const manual = units.some(u => ov[u.serial] && Object.keys(ov[u.serial]).some(k => k !== 'phase'));
    const can = !!(window.DB && DB.client && DB.user && DB.canEdit());
    const missingT = units.some(u => !Number.isFinite(FXo ? FXo.insT(u.serial) : NaN));
    return `<details class="fxo-box"${manual || missingT ? ' open' : ''}><summary>Số liệu xuất xưởng dùng để so sánh — ${esc(A.FX ? A.FX.data.fileName : 'chưa nạp Test Report')}${manual ? ' <span class="badge st-info">có số nhập tay</span>' : ''}</summary>
      <p class="hint-text" data-notip>Ô trống lấy theo Test Report (số mờ); nhập số để sửa hoặc bổ sung.${Tip.icon(`Ô đã sửa tô nền, xóa ô để lấy lại số Test Report. <b>Nhiệt độ đo XX</b> dùng để quy R60, tgδ xuất xưởng về 20 °C (Bảng 4, Bảng 7) trước khi so; dùng chung cho mục điện trở cách điện và tgδ cuộn dây. Số nhập tay lưu cùng biên bản; bấm nút dưới để lưu vào số liệu xuất xưởng trong CSDL.`)}</p>
      <div class="fxo-units">${tables}</div>
      <div class="row-actions"><button class="btn" data-act="xxManualSave"${can ? '' : ` aria-disabled="true" title="${esc(window.DB && DB.user ? 'Tài khoản chỉ xem' : 'Đăng nhập CSDL để lưu')}"`}>Lưu số liệu XX vào CSDL…</button>${manual ? '<button class="btn small danger" data-act="xxManualClear">Bỏ số nhập tay</button>' : ''}</div>
      ${fxoStatus(units, state, esc)}</details>`;
  }
  // Dòng trạng thái lần lưu CSDL gần nhất (lưu cùng biên bản: state.fxoSaved[serial] = { at, n, date } | { at, error })
  function fxoStatus(units, state, esc) {
    const S = state.fxoSaved || {};
    const dt = iso => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }); };
    const items = units.filter(u => S[u.serial]).map(u => {
      const s = S[u.serial];
      return s.error
        ? `<li class="st-fail">${esc(u.serial)}: chưa lưu được (${esc(dt(s.at))}) — ${esc(s.error)}</li>`
        : `<li class="st-pass">${esc(u.serial)}: đã lưu vào CSDL lúc ${esc(dt(s.at))} — ${esc(String(s.n))} giá trị, ngày thí nghiệm XX ${esc(String(s.date || '').split('-').reverse().join('/'))}</li>`;
    });
    return items.length ? `<ul class="fxo-status" role="status">${items.join('')}</ul>` : '';
  }
  // Lưu lần FAT của các máy có số nhập tay (Test Report + số sửa) vào CSDL — thay lần nhập Test Report đã lưu của máy đó.
  // Mọi nhánh đều báo cho người dùng: thiếu quyền / chưa có số / hủy → thông báo; đang lưu → nút "Đang lưu…" + thông báo chờ;
  // xong → thông báo kết quả từng máy và dòng trạng thái trong khung (giữ lại cùng biên bản).
  async function fxoSave(A, btn) {
    const st = A.state, ov = st.fxo || {};
    if (!(window.DB && DB.client && DB.user)) {
      Notify.show({ type: 'error', title: 'Chưa lưu số liệu XX', msg: 'Cần đăng nhập CSDL (tài khoản có quyền ghi) rồi bấm lưu lại.' });
      return;
    }
    if (!(DB.canEdit && DB.canEdit())) {
      Notify.show({ type: 'error', title: 'Chưa lưu số liệu XX', msg: 'Tài khoản đang dùng chỉ có quyền xem — liên hệ quản trị để được cấp quyền ghi.' });
      return;
    }
    const serials = fxoUnits(st).map(u => u.serial).filter(s => ov[s] && Object.keys(ov[s]).some(k => k !== 'phase'));
    if (!serials.length) {
      Notify.show({ type: 'info', title: 'Không có gì để lưu', msg: 'Chưa có số liệu xuất xưởng nhập / sửa tay. Nhập nhiệt độ đo XX hoặc sửa số trong bảng rồi bấm lưu.' });
      return;
    }
    const FXo = Factory.overlay(A.FX, ov);
    let date = FXo.data.reportDate ? (Common.isoDate(FXo.data.reportDate) || '') : '';
    if (!date) {
      const typed = await AppDialog.prompt('Test Report không ghi ngày thí nghiệm. Nhập ngày thí nghiệm xuất xưởng (dd/mm/yyyy):', { title: 'Ngày thí nghiệm xuất xưởng', placeholder: 'dd/mm/yyyy', ok: 'Tiếp tục' });
      if (typed === null) { Notify.show({ type: 'info', msg: 'Đã hủy lưu số liệu XX vào CSDL.' }); return; }
      date = Common.isoDate(typed) || '';
      if (!date) { Notify.show({ type: 'error', title: 'Chưa lưu số liệu XX', msg: `Ngày “${typed}” không hợp lệ — nhập theo dạng dd/mm/yyyy.` }); return; }
    }
    if (!(await AppDialog.confirm(`Lưu số liệu xuất xưởng của ${serials.join(', ')} vào CSDL (ngày ${date.split('-').reverse().join('/')})?\n`
      + 'Lần nhập Test Report đã lưu của máy này (nếu có) được thay bằng Test Report đang dùng cộng số liệu sửa / nhiệt độ nhập tay.', { ok: 'Lưu vào CSDL' }))) {
      Notify.show({ type: 'info', msg: 'Đã hủy lưu số liệu XX vào CSDL.' });
      return;
    }
    const label = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Đang lưu…'; }
    const id = Notify.show({ type: 'loading', msg: `Đang lưu số liệu xuất xưởng ${serials.join(', ')} vào CSDL…` });
    const at = new Date().toISOString();
    st.fxoSaved = st.fxoSaved || {};
    try {
      const out = await Records.importFactory(st, FXo, null, st.cfg.bayId || null, serials, { test_date: date });
      out.forEach(o => { st.fxoSaved[o.serial] = { at, n: o.n, date }; });
      Notify.show({ id, type: 'success', title: 'Đã lưu số liệu XX vào CSDL',
        msg: `${out.map(o => `${o.serial}: ${o.n} giá trị`).join('; ')} — ngày thí nghiệm ${date.split('-').reverse().join('/')}. Các lần thí nghiệm sau dùng số liệu này để so sánh.` });
    } catch (err) {
      serials.forEach(s => { st.fxoSaved[s] = { at, error: err.message || String(err) }; });
      Notify.show({ id, type: 'error', title: 'Không lưu được số liệu XX', msg: err.message || String(err) });
    } finally {
      if (btn && btn.isConnected) { btn.disabled = false; btn.textContent = label; }
      A.persist(); A.renderMain();
    }
  }

  // ---------------------------------------------------------------- chú thích đầu mỗi hạng mục
  function intro(id, A) {
    const FXo = window.Factory && Factory.overlay ? Factory.overlay(A.FX, A.state.fxo) : A.FX;
    return introBase(id, { state: A.state, FX: FXo, esc: A.esc }) + fxoBox(id, A);
  }
  function introBase(id, A) {
    const { state, FX, esc } = A, fm = Common.fmt;
    if (!FX) return '<div class="callout warn">Chưa nạp số liệu xuất xưởng — chỉ đánh giá theo ngưỡng QĐ 1901.</div>';
    const D = FX.data, s = state.v['meta.serial'], u = FX.unit(s);
    const is3P = Schema.layoutOf(state.cfg) === Schema.LAYOUT_3P;
    // mẫu chung 3 pha: hạng mục theo máy so với số liệu xuất xưởng của từng máy A, B, C
    const mainLine = is3P ? `Mẫu chung 3 pha: mỗi pha so với xuất xưởng của máy cùng pha (${['A', 'B', 'C'].map(p => `${p}: <b>${esc(state.cfg.ps[p] || '—')}</b>`).join(', ')})`
      : u && u.threePhase ? `MBA 3 pha <b>${esc(s)}</b> — mỗi cột pha A, B, C so với số liệu xuất xưởng của đúng pha đó`
      : u ? `Máy chính <b>${esc(s)}</b> (pha ${esc(u.phase)})` : `<b>Số chế tạo “${esc(s || '')}” không có trong file xuất xưởng</b> — kiểm tra lại mục 0`;
    const cond = (D.conditions[s] || {});
    const ps = u && u.threePhase ? `Cột pha A/B/C ↔ pha A/B/C của MBA 3 pha ${esc(s)}` : `Cột pha A/B/C ↔ ${['A', 'B', 'C'].map(p => esc(state.cfg.ps[p] || '—')).join(' / ')}`;
    // mẫu 3 pha: giá trị xuất xưởng của từng máy A, B, C
    const perUnit = f => ['A', 'B', 'C'].map(p => { const sn = state.cfg.ps[p]; const x = sn && FX.unit(sn) ? f(sn) : NaN; return `${p}: <b>${fm(x, 2)}</b>`; }).join(', ');
    // các mức điện áp test report có số liệu không tải → lần đo cùng mức (U lệch ≤ 5 %) tự so ΔP0, ΔI0
    const lvTxt = l => (l.kv != null ? (l.kv < 1 ? `${fm(l.kv * 1000, 0)} V` : `${fm(l.kv, 2)} kV`) : `${fm(l.pu, 0)} % Ur`);
    // MBA 3 pha đo theo cặp pha: gộp các cặp cùng mức, cùng cuộn — "380 V hạ áp (ab, bc, ca)"
    const levels = sn => {
      const g = new Map();
      (FX.unit(sn) && FX.unit(sn).noLoad || []).forEach(l => {
        const k = `${lvTxt(l)}${l.side ? (l.side === 'lv' ? ' hạ áp' : ' cao/trung áp') : ''}`;
        if (!g.has(k)) g.set(k, []);
        if (l.pair) g.get(k).push(l.pair);
      });
      return [...g].map(([k, prs]) => (prs.length ? `${k} (${prs.join(', ')})` : k)).join(', ');
    };
    // sns: { nhãn: số chế tạo } — mẫu 3 pha ghi theo pha, mẫu theo pha một máy
    const nlLevels = sns => { const t = Object.entries(sns).map(([k, sn]) => (sn && levels(sn) ? `${k ? `${k}: ` : ''}${levels(sn)}` : '')).filter(Boolean); return t.length ? ` Test report có P0 / I0 ở: <b>${esc(t.join('; '))}</b> — lần đo cùng mức điện áp (U lệch ≤ 5 %) tự tính ΔP0, ΔI0 và đánh giá; lệch hơn 5 % (đến 25 %) vẫn ghép mức gần nhất, độ lệch chỉ để tham khảo.` : ''; };
    if (is3P && id === 'noload') return `<div class="callout" data-notip>P0 xuất xưởng (kW) ${perUnit(sn => FX.unit(sn).noLoadLoss)}.${nlLevels({ A: state.cfg.ps.A, B: state.cfg.ps.B, C: state.cfg.ps.C })}${Tip.icon(`Mỗi máy đưa điện áp vào phía hạ áp. ${NL_CALC(state.cfg, esc)}`, 'Cách tính P0, I0%')}</div>`;
    if (is3P && id === 'moisture') return `<div class="callout">Độ ẩm cách điện cứng theo DFR xuất xưởng (%) ${perUnit(sn => FX.moisture(sn))}. Phân loại theo Điều 28.</div>`;
    switch (id) {
      case 'noload': return `<div class="callout" data-notip>${mainLine}: P0 xuất xưởng = <b>${u ? fm(u.noLoadLoss, 1) : '—'} kW</b> (đo ${fm(cond.noload, 1)} °C).${nlLevels({ '': s })}${Tip.icon(NL_CALC(state.cfg, esc), 'Cách tính P0, I0%')}</div>`;
      case 'ir': return `<div class="callout" data-notip>${mainLine}. Tiêu chuẩn: <b>R60@20 ≥ Bảng 5 tại 20 °C</b> (MBA ≥110 kV: 600 MΩ).${Tip.icon(`Quy đổi về 20 °C theo <b>Bảng 4 QĐ 1901</b>: R20 = R(t) × K1 (đo dưới 20 °C thì chia K1); K1 tự tra theo độ chênh nhiệt độ, độ chênh không có trong bảng thì nhân các hệ số (vd 12 °C = K(10)×K(2)). Xuất xưởng (đo ${fm(cond.ins, 1)} °C) chỉ có Kht, PI và R lõi/gông.`, 'Cách quy đổi về 20 °C')}</div>`;
      case 'bushing': {
        const bl = D.bushings.filter(b => Object.values(state.cfg.ps).includes(b.mba));
        const HB = window.HitachiBushing, HK = HB && HB.consts, tl = HK && HK.tol;
        return `<div class="callout" data-notip><b>Sứ RIP Hitachi Energy</b> quy đổi theo HD vận hành sứ của hãng (mục 19.6–19.8), so với <b>test report của hãng tra theo S/N sứ</b> (${esc(HB && HB.source ? `${HB.source}, ${HB.reports.length} sứ` : 'chưa nạp — nạp bằng nút Thêm file .xlsx ở trên')}).${Tip.icon(`
          T sứ = T môi trường khi <b>chưa lắp</b>, = (2·T môi trường + T dầu)/3 khi <b>đã lắp</b>; tanδ20 = tanδ/fc; C20 = C·(1 − ∆T·${HK ? String(HK.cCoef).replace('.', ',') : '0,0004'});
          sứ đã lắp cộng ΔC lắp đặt vào C1 (${HK ? HK.dC.map(r => `Ur ≤ ${r.ur} kV: ${r.pf} pF`).join('; ') : ''}).
          Dung sai: ${tl ? `Ur ≤ ${HK.urSplit} kV: C1 ±${tl.low.c1 * 100}%, tanδ1 ±${String(tl.low.tgd1).replace('.', ',')}, C2 ±${tl.low.c2 * 100}%, tanδ2 ±${String(tl.low.tgd2).replace('.', ',')} % (cộng/trừ vào tanδ xuất xưởng); Ur > ${HK.urSplit} kV: C1 ±${tl.high.c1 * 100}%` : ''}.
          Sứ không có trong test report thì so với giá trị nhãn trong hồ sơ MBA (${bl.length} sứ của các máy đang chọn; ${ps}).
          <br>Chọn <b>Theo QĐ 1901</b> hoặc <b>Theo hãng</b> ở ô “Cách quy đổi về 20 °C”: tra hệ số K theo loại cách điện sứ và nhiệt độ sứ (đã lắp: nhiệt độ dầu; chưa lắp: nhiệt độ môi trường), tgδ20 = tgδ(t) × K. Bảng K do Admin cấu hình ở trang “Hệ số quy đổi sứ”.`, 'Cách quy đổi và dung sai sứ')}
          <div class="row-actions"><button class="btn small" data-nav="kconf">Xem bảng hệ số K</button><button class="btn small" data-act="fillBushingSN">Điền S/N sứ theo hồ sơ xuất xưởng (cần đối chiếu thực tế)</button></div></div>`;
      }
      case 'wtgd': return `<div class="callout" data-notip>${mainLine}. Tiêu chuẩn: <b>tgδ@20 °C ≤ 1 %</b>.${Tip.icon(`Quy đổi về 20 °C theo <b>Bảng 7 QĐ 1901</b>: tgδ20 = tgδ(t) ÷ K2 (đo dưới 20 °C thì nhân K2); K2 tự tra theo độ chênh nhiệt độ. Số liệu xuất xưởng (đo ${fm(FX.tgdT ? FX.tgdT(s) : FX.insT(s), 1)} °C) chỉ để tham khảo xu hướng.`, 'Cách quy đổi về 20 °C')}</div>`;
      case 'dcr': return `<div class="callout" data-notip>So sánh theo số chế tạo của từng cột pha (${ps}). Cuộn cao áp đo <b>${state.cfg.hvMeas === 'SER' ? 'A-Am, B-Bm, C-Cm — so với cuộn SER' : 'A-N, B-N, C-N — so với SER + COM'}</b>.${Schema.build(state.cfg).oltcWinding === 'MV' ? ' <b>OLTC ở cuộn trung áp</b>: cuộn trung áp nhập theo nấc, cuộn cao áp một giá trị.' : ''}${Tip.icon(`Xuất xưởng cho R quy đổi ${D.dcr.refT} °C: cuộn SER theo nấc, COM, LV. Phép đo cuộn cao áp chọn ở ô “Phép đo cuộn cao áp”. Cuộn hạ áp: ${Schema.lvBankDelta(state.cfg) ? 'tam giác đã đấu (×2/3) — đổi ở mục 0' : state.cfg.topology === 'threePhase' || Schema.layoutOf(state.cfg) === Schema.LAYOUT_110 ? 'MBA 3 pha, so trực tiếp với xuất xưởng (không quy đổi ×2/3)' : 'từng máy (a–x) — đổi ở mục 0'}. ${is3P ? 'Mẫu chung 3 pha: 17 nấc, nhiệt độ đo theo từng máy, ghi BBTN đơn vị mΩ.' : 'Nấc 9a/9b/9c ứng với nấc 9A xuất xưởng.'}${state.cfg.oltcWinding === 'MV' && Schema.layoutOf(state.cfg) === Schema.LAYOUT_110 ? ' <b>OLTC ở cuộn trung áp</b>: cuộn trung áp nhập theo nấc, chỉ so xuất xưởng khi file xuất xưởng có R cuộn chung theo nấc; cuộn cao áp một giá trị. Khi xuất BBTN, bảng nấc của mẫu ghi cuộn trung áp (đổi nhãn đề mục).' : ''}`, 'Cách so sánh R một chiều')}</div>`;
      case 'ratio': return `<div class="callout" data-notip>Tỷ số định mức từng nấc tính từ <b>dải điều chỉnh điện áp</b>. ${ps}.${Tip.icon(`Dải điều chỉnh lấy từ file xuất xưởng, hoặc nhập ở khung bên dưới; không có thì lấy bảng tỷ số theo nấc của xuất xưởng${Schema.lvBankDelta(state.cfg) ? '; tổ đã đấu tam giác: HV:LV, MV:LV × √3' : ''}. ΔK tự tính nếu để trống; có thể nhập ΔK đọc từ máy đo.`, 'Cách tính tỷ số định mức')}</div>`;
      case 'oltc': return `<div class="callout">OLTC theo hồ sơ xuất xưởng: <b>${esc(D.specs.oltc || '—')}</b>.</div>`;
      case 'moisture': return `<div class="callout">${mainLine}: độ ẩm cách điện cứng theo DFR xuất xưởng = <b>${fm(FX.moisture(s), 2)} %</b>. Phân loại theo Điều 28.</div>`;
      case 'bct': return `<div class="callout" data-notip>Tra số liệu BCT theo <b>số chế tạo MBA (cột pha) + ký hiệu đầu cuộn</b> (vd 2S1-2S3). Hồ sơ có ${D.bct.length} cuộn BCT.${Tip.icon(`Mã lõi CT ứng với “cuộn 1..n” của từng phía đặt ở mục 0 (HV: ${esc(state.cfg.ctNo.hv)}; MV: ${esc(state.cfg.ctNo.mv)}; N: ${esc(state.cfg.ctNo.n)}; LV: ${esc(state.cfg.ctNo.lv)}). R một chiều quy về 75 °C.`, 'Cách tra số liệu BCT')}${is3P ? ' <b>Mẫu chung 3 pha: số liệu mục này xuất thành Phụ lục biến dòng chân sứ</b> nối cuối BBTN.' : ''}</div>`;
      default: return '';
    }
  }

  // Mẫu 3 pha chung: chọn chỗ trình bày số liệu biến dòng chân sứ trong BBTN xuất ra
  const BCT_PLACES = [['appendix', 'Đính kèm cuối BBTN như phụ lục'], ['body', 'Đưa vào mục Kiểm tra biến dòng chân sứ của biên bản'], ['separate', 'Xuất BBTN BCT rời (file riêng, không đính kèm)']];
  function bctPlaceField(A) {
    if (A.schema.layout !== Schema.LAYOUT_3P) return '';
    const place = A.state.cfg.bctPlace;
    return A.cfgField('bctPlace', 'Số liệu BCT trong BBTN', { options: BCT_PLACES })
      + (place === 'separate' ? bctTplField(A, LS_BCT_RPT, 'Mẫu BBTN BCT rời (.docx)', 'Rpt', 'Chưa nạp — cần mẫu để xuất BBTN BCT rời')
        + '<div class="field"><label>BBTN biến dòng chân sứ</label><button class="btn primary" data-act="exportBctDocx">Xuất BBTN BCT .docx</button></div>'
        : place === 'body' ? '' : bctTplField(A, LS_BCT_TPL, 'Mẫu phụ lục BCT (.docx)', 'Tpl', 'Chưa nạp — phụ lục do app tự dựng bảng') + AppendixUI.bctFileHTML(A))
      + '<div class="field"><label>Số liệu từ BBTN BCT đã có (.docx)</label><button class="btn" data-act="bctDocxImport">Nhập BBTN / phụ lục BCT…</button></div>';
  }
  const lsJson = (A, k) => { try { return JSON.parse(A.lsGet(k) || 'null'); } catch (e) { return null; } };
  const bctTpl = A => lsJson(A, LS_BCT_TPL);
  // Mẫu .docx của đơn vị (phụ lục BCT / BBTN BCT rời): xuất theo đúng mẫu (bảng theo phía, CT, đầu phân dòng)
  function bctTplField(A, key, label, tag, empty) {
    const t = lsJson(A, key);
    return `<div class="field"><label>${label}</label><div class="row-actions"><button class="btn" data-act="loadBct${tag}">${t ? 'Đổi mẫu…' : 'Nạp mẫu…'}</button>${t ? `<button class="btn" data-act="clearBct${tag}">Bỏ mẫu</button>` : ''}</div>`
      + `<div class="hint-text">${t ? `Đang dùng: <b>${A.esc(t.name)}</b>` : empty}</div></div>`;
  }
  // Xuất BBTN BCT rời theo mẫu đã nạp
  async function exportBctDocx() {
    const A = App, t = lsJson(A, LS_BCT_RPT);
    if (!t) { A.toast('Chưa nạp mẫu BBTN BCT rời (.docx) — bấm “Nạp mẫu…” ở mục Biến dòng chân sứ', true); return; }
    A.recompute();
    const st = A.state, out = Report.decimal(st.cfg.decSep);
    const doc = await DocxTemplate.load(t.b64);
    BctDocx.fillReport(doc, BctAppendix.model(st, A.schema, A.res, out), BctAppendix.header(st, A.res));
    // phụ lục PDF (vd báo cáo MRCT) nối cuối BBTN BCT rời
    const pdfAppx = window.PdfAppendixUI ? await PdfAppendixUI.blocks(A) : [];
    if (pdfAppx.length) doc.appendBlocks(pdfAppx);
    const sn = ['A', 'B', 'C'].map(p => st.cfg.ps && st.cfg.ps[p]).filter(Boolean).join('-') || st.v['meta.serial'];
    const name = `BBTN_BCT_${A.safeName(sn)}_${A.safeName(st.v['meta.date'])}.docx`;
    A.download(await doc.toBlob(), name);
    A.toast(`Đã xuất ${name} (${doc.bctFilled.rows} hàng số liệu trong ${doc.bctFilled.tables} bảng)`);
  }
  // Nhập số liệu từ BBTN BCT rời / phụ lục BCT (.docx theo mẫu)
  async function importBctDocx(f) {
    const A = App, st = A.state;
    const R = BctDocx.read(await DocxTemplate.load(await f.arrayBuffer()));
    if (!R.tables) { A.toast(`${f.name}: không thấy bảng số liệu BCT (cần các phần a–e “BCT sứ xuyên …” như mẫu)`, true); return; }
    const X = BctAppendix.toValues(R, st.cfg);
    const n = Object.keys(X.values).length;
    if (!n) { A.toast(`${f.name}: không có số liệu BCT`, true); return; }
    A.track('Nhập BBTN BCT (.docx)', () => {
      Object.assign(st.cfg.ctNo, X.ctNo);
      Object.assign(st.cfg.bctCores, X.cores);
      A.rebuild(true);
      Object.assign(st.v, X.values);
      A.rebuild(false);
    });
    const ct = Object.entries(X.ctNo).map(([s, l]) => `${Schema.BCT_SIDE_TXT[s]}: ${l}`).join('; ');
    A.toast(`Đã nhập ${n} ô số liệu BCT từ ${f.name}${ct ? `. Mã lõi CT theo file — ${ct}` : ''}${X.skipped.length ? `. Không có ô: ${X.skipped.slice(0, 5).join('; ')}${X.skipped.length > 5 ? '…' : ''}` : ''}`, X.skipped.length > 0);
  }

  // Nút nhập file .txt máy đo tgδ Doble M4000 (mục 5 sứ, mục 7 cuộn dây): một file có cả sứ và cuộn dây của các pha
  const dobleField = (what, lead = 'tgδ, điện dung') => `<div class="field"><label>${lead === 'tgδ, điện dung' ? `tgδ, điện dung ${what}` : what} từ máy đo</label><button class="btn primary" data-act="loadDoble">Nhập file Doble M4000 (.txt)…</button></div>`;
  const DOBLE_HINT = 'Doble M4000: file .txt xuất từ máy (Clipboard) có cả cuộn dây và sứ của các pha — app ghép theo đề mục pha, tên phép đo và sơ đồ đo, cho xem và sửa ô đích trước khi điền; tgδ lấy %PF đo (app tự quy đổi về 20 °C).';
  // Công thức không tải (Điều 34) — nằm trong tip cạnh dòng P0 xuất xưởng
  const NL_CALC = (c, e) => `P0 = Pm(1+d), d=(U′−U)/U′ (Điều 34), U′ mean để trống = U rms (d = 0); I0% = Io/I<sub>LV</sub> × S<sub>LV</sub>/S<sub>r</sub> × 100 với I<sub>LV</sub>=${e(c.iLV)} A, S<sub>LV</sub>=${e(c.sLV)} MVA, S<sub>r</sub>=${e(c.sR)} MVA (sửa ở mục 0).`;

  // Công cụ đầu hạng mục (mục 7, 8, 9: nhập file Haefely 2293; mục 11: số cuộn thứ cấp, nhập XML CPC 100)
  function sectionTools(id, A) {
    if (['dcr', 'ratio', 'oltc'].includes(id)) {
      const moves = id === 'dcr' && Schema.layoutOf(A.state.cfg) === '1P' ? Schema.dcrMidMoves(A.state.v, A.state.cfg) : [];
      const midNote = moves.length ? `<div class="callout warn">Có ${moves.length} ô R một chiều đang nằm ở hàng nấc <b>9b / 9c</b> (đã ẩn — chạy bypass, vận hành dùng 9a) trong khi hàng <b>9a</b> cùng cột trống. <button class="btn small primary" data-act="moveDcrMid">Chuyển sang nấc 9a</button></div>` : '';
      return midNote + (id === 'ratio' ? tapRangeHTML(A) : '') + phaseFillHTML(id, A) + `<div class="bct-tools"><div class="fields"><div class="field"><label>Số liệu từ máy đo</label><button class="btn primary" data-act="load2293">Nhập file Haefely 2293…</button></div>${id === 'oltc' ? A.cfgField('oltcCharts', 'Đồ thị chụp sóng trong phụ lục BBTN', { options: [['all', 'Từng lần chuyển nấc (2 đồ thị/hàng)'], ['overlay', 'Gộp theo chiều tăng / giảm nấc']] }) + A.cfgField('oltcTaps', 'Nấc chụp sóng đưa vào phụ lục', { note: 'vd 1-2, 8-9, 16-17 — lấy cả tăng và giảm nấc; để trống: tất cả' }) : ''}</div>`
        + Tip.hint('Chọn cùng lúc các file <b>.csv</b> và <b>.bin</b> cùng tên, được chọn file của cả ba pha.', 'File .csv: điện trở một chiều, tỷ số biến, chuyển nấc; file .bin: dạng sóng chụp OLTC. Bỏ qua các file .dat, .mat.') + '</div>';
    }
    // mục 5: test report sứ của hãng (tra theo S/N sứ) — nạp ngay tại mục dùng nó
    if (id === 'bushing') return `<div class="bct-tools"><div class="fields">${generalFiles(A)}${dobleField('sứ')}</div>${Tip.hint('Test report sứ của hãng (.xlsx) và file Doble M4000 (.txt); nạp được nhiều file.', `Test report sứ (sheet TestReport + TraCuu): app gộp theo S/N sứ, so C1, tanδ đo được với giá trị hãng; nạp được sứ của nhiều máy. ${DOBLE_HINT}`)}</div>`;
    // mục 7: tgδ, điện dung cuộn dây từ file Doble M4000; mục 2: không tải (U rms, I0, Pm) cùng file
    if (id === 'noload') return `<div class="bct-tools"><div class="fields">${dobleField('không tải (U, I0, P)', 'không tải')}</div>${Tip.hint('Mỗi pha: lần đo điện áp thấp vào lần 1, điện áp cao nhất vào lần 2.', `Vd 380 V vào lần 1; 2 kV, 10 kV vào lần 2. U'mean Doble không đo. ${DOBLE_HINT}`)}</div>`;
    if (id === 'wtgd') return `<div class="bct-tools"><div class="fields">${dobleField('cuộn dây')}</div>${Tip.hint('File .txt xuất từ Doble M4000 (Clipboard).', DOBLE_HINT)}</div>`;
    // mục 3 mẫu chung 3 pha: bảng điện trở cách điện Excel của đơn vị (3 máy A, B, C trong một sheet)
    if (id === 'ir' && A.schema.layout === Schema.LAYOUT_3P) return `<div class="bct-tools"><div class="fields"><div class="field"><label>Số liệu từ file Excel</label><button class="btn primary" data-act="loadIrXlsx">Nhập file Excel điện trở cách điện (.xlsx)…</button></div></div>${Tip.hint('File Excel điện trở cách điện của đơn vị (3 máy trong một sheet).', `Mỗi máy một khối “+ PHA A: (N0: số chế tạo)”, nhiệt độ đo, bảng R15″–R600″, Kht, KpI, điện áp đo. App điền nhiệt độ, R15″–R600″, điện áp đo của đủ 6 đối tượng đo cuộn dây và 3 hàng lõi từ – gông từ; Kht, PI và bảng quy đổi về 20 °C app tự tính.`)}</div>`;
    if (id !== 'bct') return '';
    return `<div class="bct-tools"><div class="fields">${bctPlaceField(A)}${A.cfgField('bctCores.hv', 'Số cuộn thứ cấp TI phía HV', { options: [4, 5, 6] })}${A.cfgField('bctCores.mv', 'Số cuộn thứ cấp TI phía MV', { options: [4, 5] })}<div class="field"><label>Đặc tính từ hóa từ máy đo</label><button class="btn primary" data-act="loadCpc">Nhập XML CPC 100…</button></div><div class="field"><label>Tỷ số, điện trở, từ hóa</label><button class="btn primary" data-act="loadMrct">Nhập Megger MRCT (.pdbxml, PDF)…</button></div></div><div class="hint-text" data-notip>CPC 100: file XML; Megger MRCT: file .pdbxml và/hoặc báo cáo PDF “CT TEST REPORT”.${Tip.icon(`CPC 100: mỗi file XML một pha/một phía; app lấy 3 điểm (U, I) theo IEC 61869-2 và điền vào bảng đặc tính từ hóa. Megger MRCT: tỷ số đo, sai số, góc pha, cực tính chỉ có trong báo cáo PDF. File có cuộn 5, 6 sẽ tự mở thêm cuộn. Phía LV và trung tính theo template chỉ có 4 và 3 cuộn.`)}</div></div>`
      + (window.PdfAppendixUI ? PdfAppendixUI.html(A, { where: A.state.cfg.bctPlace === 'separate' ? 'BBTN BCT rời' : 'BBTN', phases: Schema.layoutOf(A.state.cfg) === Schema.LAYOUT_3P }) : '');
  }

  // ---------------------------------------------------------------- mục 8: dải điều chỉnh điện áp → tỷ số định mức từng nấc
  // File XX có dòng "Dải điều chỉnh điện áp" (hoặc "Điện áp định mức" có ±): tóm tắt; không có: ô nhập dùng chung cho 8.1, 8.2, 8.3
  function tapRangeHTML(A) {
    if (!window.MbaTapRange) return '';
    const st = A.state, esc = A.esc, T = MbaTapRange, f = (x, d) => Common.fmt(x, d);
    const FX = A.FX, vector = String(st.v['meta.vector'] || '').trim();
    const fromXX = FX ? T.fromSpecs(FX.data.specs) : null;
    const R = fromXX || T.fromInput(st.cfg.tapRange, vector, st.cfg.oltcWinding);
    const bank = Schema.lvBankDelta(st.cfg), k3 = pair => (bank && /LV$/.test(pair) ? Math.sqrt(3) : 1);
    const n = T.tapCount(R), mid = R ? R.plus + 1 : 0;
    const kOf = (pair, tap) => T.ratio(R, pair, tap) * k3(pair);
    const hasMV = R && Number.isFinite(R.winding_kv.MV);
    // bảng tóm tắt: nấc đầu, giữa, cuối (đủ để đối chiếu nhanh với nameplate)
    const preview = R ? `<div class="grid-wrap"><table class="ftable tr-prev"><thead><tr><th>Nấc</th><th>U ${R.winding} (kV)</th>${hasMV ? '<th>K HV:MV</th>' : ''}<th>K HV:LV</th>${hasMV ? '<th>K MV:LV</th>' : ''}</tr></thead><tbody>`
      + [1, mid, n].filter((x, i, a) => a.indexOf(x) === i).map(t => `<tr><td>${t}</td><td>${f(R.kv[R.winding] * (1 + (R.plus - (t - 1)) * R.step / 100), 3)}</td>`
        + `${hasMV ? `<td>${f(kOf('HV:MV', String(t)), 4)}</td>` : ''}<td>${f(kOf('HV:LV', String(t)), 4)}</td>${hasMV ? `<td>${f(kOf('MV:LV', String(t)), 4)}</td>` : ''}</tr>`).join('')
      + `</tbody></table></div>` : '';
    const how = R ? `Tổ đấu ${esc(R.vector || 'chưa rõ — coi HV, MV nối sao, LV tam giác')}: điện áp cuộn = U dây / √3 với cuộn nối sao, = U dây với cuộn tam giác (giá trị ghi "/√3" là điện áp cuộn). `
      + `Nấc 1 ứng điện áp cao nhất (+${R.plus} × ${f(R.step, 2)} %), ${n} nấc; nhãn 9a/9b/9c tính như nấc 9.${bank ? ' Tổ đã đấu tam giác: HV:LV, MV:LV × √3.' : ''}` : '';
    if (fromXX) {
      const tx = R.text;
      return `<div class="callout"><b>Tỷ số định mức tính từ dải điều chỉnh điện áp của file xuất xưởng</b> (dùng cho ΔK ở 8.1, 8.2, 8.3): `
        + `${esc([tx.HV, tx.MV, tx.LV].filter(x => x !== null && x !== undefined && String(x).trim()).map(x => String(x).trim()).join(' / '))} kV. ${how}${preview}</div>`;
    }
    const cf = (k, label, ph, note) => A.cfgField(`tapRange.${k}`, label, { note }).replace('<input ', `<input placeholder="${esc(ph)}" `);
    return `<div class="callout${R ? '' : ' warn'}"><b>Dải điều chỉnh điện áp</b> — ${FX ? 'file xuất xưởng không có dòng "Dải điều chỉnh điện áp"' : 'chưa có số liệu xuất xưởng'}; nhập để tính tỷ số định mức từng nấc (ΔK ở 8.1 HV:MV, 8.2 HV:LV, 8.3 MV:LV).`
      + `<div class="fields">${cf('hv', 'Uđm HV (kV)', '225 hoặc 500/√3')}${cf('steps', 'Số nấc mỗi phía', '8 (= ±8) hoặc +8/-8')}${cf('step', 'Bước điều chỉnh (%)', '1,25')}${cf('mv', 'Uđm MV (kV)', '115 — để trống nếu 2 cuộn dây')}${cf('lv', 'Uđm LV (kV)', '23')}</div>`
      + `<div class="hint-text">Bộ điều áp ở cuộn ${st.cfg.oltcWinding === 'MV' ? 'trung áp' : 'cao áp'}${Schema.layoutOf(st.cfg) === Schema.LAYOUT_110 ? ' (đổi ở cấu hình "OLTC ở cuộn")' : ''}. Tổ đấu dây lấy ở mục Thông tin chung${vector ? ` (${esc(vector)})` : ' — chưa nhập'}. ${how}</div>${preview}</div>`;
  }

  // ---------------------------------------------------------------- BBTN riêng từng pha: bổ sung số liệu 2 pha còn lại từ CSDL
  function phaseFillPlan(A) {
    const st = A.state;
    return MbaPhaseFill.plan({ state: st, schema: A.schema, cells: TrendInlineUI.cellMap(), history: TrendInlineUI.history(),
      sessionId: st.db && st.db.sessionId, val: k => Common.toNum(st.v[k]) });
  }
  function phaseFillHTML(id, A) {
    if (!['dcr', 'ratio'].includes(id) || !window.MbaPhaseFill) return '';
    const ap = MbaPhaseFill.applies(A.state, A.schema);
    if (!ap) return '';
    const esc = A.esc, ps = A.state.cfg.ps;
    const p = phaseFillPlan(A);
    const filled = Object.values((A.state.att && A.state.att.phaseFill) || {}).length;
    const who = ap.others.map(x => `pha ${x} (${ps[x]})`).join(', ');
    let msg;
    if (p.reason === 'no-date') msg = 'Nhập <b>ngày thí nghiệm</b> (bước ③ trình khởi tạo) để tìm lần đo cùng đợt.';
    else if (!TrendInlineUI.history().length) msg = window.DB && DB.user ? 'Chưa có số liệu của các máy này trong CSDL (hoặc đang tải).' : 'Đăng nhập để lấy số liệu từ CSDL.';
    else if (p.fills.length) {
      const by = [...new Map(p.fills.map(f => [f.phase, f])).values()];
      msg = `Có <b>${p.fills.length}</b> giá trị cùng đợt: ${by.map(f => `pha ${esc(f.phase)} ngày ${esc(f.date.split('-').reverse().join('/'))}`).join(', ')}.`;
    } else msg = `Không có lần đo cùng đợt (cách ngày thí nghiệm ≤ ${p.days} ngày) cho ô còn trống.`;
    return `<div class="callout"><b>BBTN riêng máy pha ${esc(ap.cur)} của tổ 3 máy 1 pha.</b> So sánh giữa các pha (QĐ 1901 Điều 9 mục 6, 7) cần số liệu ${esc(who)}. `
      + `${msg}${filled ? ` Đã bổ sung ${filled} ô (tô vàng; không ghi vào lần thí nghiệm này khi lưu CSDL).` : ''}`
      + `<div class="fields">${A.cfgField('campaignDays', 'Cùng đợt: cách ngày thí nghiệm tối đa (ngày)', { num: true })}`
      + `<div class="field"><label>&nbsp;</label><button class="btn" data-act="pfFill" ${p.fills.length ? '' : 'disabled'}>Bổ sung số liệu pha ${esc(ap.others.join(', '))} từ CSDL</button></div></div></div>`;
  }

  // ---------------------------------------------------------------- mục 9: chụp sóng OLTC (xem trước phụ lục)
  const thumbs = new Map(); // ảnh xem trước theo dạng sóng nén (vẽ lại chỉ khi số liệu đổi)
  function thumb(series, o, key) {
    if (!thumbs.has(key)) thumbs.set(key, OltcChart.draw(document.createElement('canvas'), series, o).toDataURL('image/png'));
    return thumbs.get(key);
  }
  const OSC_COLS = ['t', 'ub', 'ib', 'rb', 'ua', 'ia', 'ra', 'tFall', 'tRise', 'delta'];
  function sectionFooter(id, A) {
    // mục độ ẩm cách điện rắn: nạp CSV DIRANA cách điện cuộn dây, đồ thị vào phụ lục BBTN
    if (id === 'moisture') return MoistDfrUI.html(A);
    if (id !== 'oltc') return '';
    const osc = (A.state.att && A.state.att.oltc) || {}, esc = A.esc, f = Common.fmt;
    const phases = Object.keys(osc).sort();
    let h = '<h3>Chụp sóng OLTC (phụ lục BBTN)</h3>';
    if (!phases.length) return h + '<div class="hint-text">Chưa có số liệu chụp sóng — nhập file .csv và .bin của Haefely 2293 bằng nút ở đầu mục.</div>';
    const mode = A.state.cfg.oltcCharts || 'all', pick = OltcWave.tapPick(A.state.cfg.oltcTaps);
    if (pick.bad.length) h += `<div class="callout warn">Không hiểu “${esc(pick.bad.join(', '))}” ở ô nấc chụp sóng — ghi dạng 1-2, 8-9, 16-17 (bỏ qua mục này).</div>`;
    phases.forEach(ph => {
      const r0 = osc[ph], an = OltcWave.anomalies(r0);
      const r = Object.assign({}, r0, { waves: r0.waves.filter(pick.test) });
      h += `<section class="osc-phase" data-ph="${ph}"><div class="osc-head"><b>Pha ${ph}</b><span>${r0.rows.length || r0.waves.length} lần chuyển nấc${pick.all ? '' : ` · phụ lục: ${r0.waves.length ? `${r.waves.length} đồ thị` : `${r0.rows.filter(pick.test).length} dòng`} (nấc ${esc(pick.text)})`} · ${esc([r.file, r.bin].filter(Boolean).join(' + '))}</span>`
        + `${an.length ? `<span class="badge st-warn" title="${esc(an.map(a => a.text).join('; '))}">${an.length} điểm cần xem xét</span>` : ''}<span class="spacer"></span><button class="btn small" data-act="delOltc" data-ph="${ph}">Xóa pha ${ph}</button></div>`;
      if (an.length) h += `<ul class="osc-warn">${an.map(a => `<li>${esc(a.text)}</li>`).join('')}</ul>`;
      if (r0.rows.length) {
        h += '<details class="osc-data"><summary>Bảng số liệu chuyển nấc</summary><div class="grid-wrap"><table class="ftable"><thead><tr><th>Chuyển nấc</th><th>T (°C)</th><th>U trước (V)</th><th>I trước (A)</th><th>R trước (Ω)</th><th>U sau (V)</th><th>I sau (A)</th><th>R sau (Ω)</th><th>tFall (ms)</th><th>tRise (ms)</th><th>Delta</th></tr></thead><tbody>'
          + r0.rows.map(x => `<tr class="${x.tFall === 0 && x.tRise === 0 ? 'st-warn' : ''}${pick.all || pick.test(x) ? '' : ' muted'}"><td>${esc(Mba2293.phaseTr(x.tr, ph))}</td>${OSC_COLS.map(k => `<td class="num">${Number.isFinite(x[k]) ? String(x[k]).replace('.', ',') : ''}</td>`).join('')}</tr>`).join('')
          + '</tbody></table></div></details>';
      }
      if (!r0.waves.length) { h += '<div class="hint-text">Chưa có file .bin của pha này — phụ lục chỉ có bảng số liệu.</div></section>'; return; }
      if (!r.waves.length) { h += `<div class="hint-text">Không có lần chuyển nấc nào thuộc nấc ${esc(pick.text)} — phụ lục pha này không có đồ thị.</div></section>`; return; }
      h += `<div class="osc-grid ${mode === 'overlay' ? 'wide' : ''}">`;
      if (mode === 'overlay') {
        [['up', 'tăng nấc'], ['down', 'giảm nấc']].forEach(([d, t]) => {
          const xs = r.waves.filter(w => OltcWave.dir(w) === d);
          if (!xs.length) return;
          const col = OltcChart.ramp(xs.length);
          const src = thumb(xs.map((c, k) => ({ c, color: col[k] })), { title: `Pha ${ph}: ${t} ${xs[0].from} -> ${xs[xs.length - 1].to}` }, `o|${ph}|${d}|${xs.map(c => c.tr + c.q.slice(0, 40)).join()}`);
          h += `<figure><img src="${src}" alt="Đồ thị R(t) chồng ${xs.length} lần ${t}, pha ${ph}"><figcaption>${xs.length} lần ${t}, màu đậm dần theo thứ tự đo</figcaption></figure>`;
        });
      } else {
        r.waves.forEach(w => {
          const src = thumb([{ c: w }], { title: OltcChart.title(w, ph) }, `w|${ph}|${w.tr}|${w.q}`);
          const drop = w.iMinPct !== null && w.iMinPct < 50;
          h += `<figure class="${drop ? 'warn' : ''}"><img src="${src}" alt="Đồ thị R(t) chuyển nấc ${esc(w.from)} → ${esc(w.to)}, pha ${ph}" loading="lazy"><figcaption>${esc(w.from)} → ${esc(w.to)}${w.iMinPct !== null ? ` · I nhỏ nhất ${f(w.iMinPct, 0)} %` : ''}</figcaption></figure>`;
        });
      }
      h += '</div></section>';
    });
    return h;
  }

  // Ảnh đồ thị cho phụ lục BBTN (gọi khi xuất .docx)
  async function reportAssets(A) {
    const osc = (A.state.att && A.state.att.oltc) || {}, mode = A.state.cfg.oltcCharts || 'all', pick = OltcWave.tapPick(A.state.cfg.oltcTaps);
    const out = {};
    for (const ph of Object.keys(osc)) {
      const ws = osc[ph].waves.filter(pick.test);
      out[ph] = [];
      if (mode === 'overlay') {
        for (const [d, t] of [['up', 'tăng nấc'], ['down', 'giảm nấc'], ['', 'chuyển nấc']]) {
          const xs = ws.filter(w => OltcWave.dir(w) === d);
          if (!xs.length) continue;
          const col = OltcChart.ramp(xs.length);
          const img = await OltcChart.png(xs.map((c, k) => ({ c, color: col[k] })), { title: `Pha ${ph}: ${t} ${xs[0].from} -> ${xs[xs.length - 1].to}` });
          out[ph].push(Object.assign(img, { dir: d, perRow: 1, caption: `${xs.length} lần ${t}, màu đậm dần theo thứ tự đo` }));
        }
      } else {
        for (const w of ws) out[ph].push(Object.assign(await OltcChart.png([{ c: w }], { title: OltcChart.title(w, ph) }), { dir: OltcWave.dir(w), perRow: 2, caption: '' }));
      }
    }
    const dfrItems = ((A.state.att || {}).dfr || {}).items || [];
    const chosen = Dfr.table(dfrItems).map(row => row.m);
    // DFR sứ: mỗi phía một bộ đồ thị riêng từng pha + xếp chồng, chung thang tgδ để so sánh bằng mắt
    const dfrCharts = {};
    for (const side of Dfr.SIDES) {
      const ms = chosen.filter(m => m.side === side);
      if (!ms.length) continue;
      const label = ms[0].label || (side === 'N' ? 'TT' : side);
      const yMax = DfrChart.maxTan(ms);
      const individual = [];
      for (const m of ms) {
        const img = await DfrChart.png([m], false, { yMax, title: `Pha ${m.phase}` });
        individual.push(Object.assign(img, { caption: m.date ? `Đo ${m.date}` : '', perRow: 2 }));
      }
      const overlay = await DfrChart.png(ms, true, { yMax, title: `Sứ ${side === 'N' ? 'trung tính' : side} (${label}) – ${ms.length} pha` });
      dfrCharts[side] = { individual, overlay: Object.assign(overlay, { caption: '' }) };
    }
    // DFR cách điện cuộn dây (mục độ ẩm cách điện rắn)
    const dfrwCharts = await MoistDfrUI.charts(A);
    // mẫu phụ lục BCT (mẫu chung 3 pha, đặt phụ lục): mở bản mới mỗi lần xuất để điền
    const t = A.schema.layout === Schema.LAYOUT_3P && bctTpl(A);
    const bct = t ? { bctDoc: await DocxTemplate.load(t.b64), bctFill: BctDocx.fill } : {};
    return Object.assign({ oltcCharts: out, dfrCharts, dfrwCharts }, bct);
  }

  // Ô hệ số K sứ: tự tra (Hitachi, bảng K) thì hiện giá trị tính, nhập tay thì là ô nhập thường
  function field(f, A) {
    const m = f.k.match(/^b\.(\w+)\.k$/);
    if (!m) return null;
    const rip = !/Nhập/i.test(A.state.v[`b.${m[1]}.kmode`] || '');
    const mode = typeof BushingK !== 'undefined' ? BushingK.resolve(A.state.v[`b.${m[1]}.kmode`]) : null;
    const label = mode && mode.kind === 'table' ? `Hệ số K tra bảng (tgδ20 = tgδ ${mode.table && mode.table.formula === 'MUL' ? '×' : '÷'} K)` : f.label;
    return rip ? `<div class="field"><label>${A.esc(label)}</label><div class="calcval" data-n="${f.k}"></div></div>` : null;
  }
  // Đổi cách quy đổi sứ / trạng thái lắp → vẽ lại hạng mục (ô K đổi giữa ô nhập và giá trị tính)
  // đổi lý do thí nghiệm: hiện / ẩn ô "lấy làm giá trị khởi đầu" (sau sửa chữa)
  const rerenderOn = /\.(kmode|mount)$|^meta\.reason$|^bct\.\w+\.ex\.\w+\.tap\.w\d+$/;

  // Lưới đặc tính từ hóa: nút tải XML cho đúng phía/pha; nhãn hàng theo đầu cuộn thực đo
  // Tỷ số biến: nút / Ctrl+D chép giá trị một pha sang 2 pha còn lại cùng nấc (rồi sửa số lẻ)
  const phaseCopy = g => /^ratio\./.test(g.id);
  const gridTools = g => (g.ex ? `<button class="btn small" data-act="cpcSlot" data-grid="${g.id}">Tải XML CPC 100…</button>` : '');
  function rowLabel(g, r, A) {
    const tap = /^bct\.\w+\.ex\./.test(g.id) && A.state.v[`${g.id}.tap.${r.k.slice(0, -1)}`];
    return tap ? r.label.replace(/^[^:]+/, tap) : null;
  }
  // Đầu phân dòng (vd 1S1-1S3) sửa tay ở hàng U của mỗi cuộn; để trống dùng nhãn mẫu (1S1-1S4). Xuất BBTN / phụ lục BCT
  // ghi theo nhãn này (khóa <lưới>.tap.w<n> — cùng khóa bộ nhập CPC 100 / MRCT ghi)
  function rowLabelEdit(g, r, A) {
    if (!/^bct\.\w+\.ex\./.test(g.id) || !/^w\d+u$/.test(r.k)) return null;
    const w = r.k.slice(0, -1), def = r.label.replace(/:.*$/, '');
    return { key: `${g.id}.tap.${w}`, value: A.state.v[`${g.id}.tap.${w}`] || '', placeholder: def, suffix: ': U (V)',
      aria: `${g.title} — đầu phân dòng cuộn ${w.slice(1)}`, title: 'Đầu phân dòng thực đo — sửa được; để trống dùng nhãn mẫu' };
  }

  // ---------------------------------------------------------------- mục 0
  // Nút đọc ảnh nameplate ở đầu khối Thông tin thiết bị
  // Vùng thả ảnh: bấm nút chọn file, kéo thả ảnh vào vùng, hoặc dán ảnh (Ctrl+V) khi đang ở mục 0
  const headTools = () => '<div class="np-tools" data-npdrop><button class="btn primary" data-act="loadNameplate">Nhập ảnh nameplate…</button>'
    + '<span class="hint-text" data-notip>hoặc <b>kéo thả ảnh</b> vào đây, hoặc <b>dán ảnh (Ctrl+V)</b>.' + Tip.icon('Chụp gần vùng bảng thông số, thẳng góc, không lóa. App đọc chữ ngay trên máy này và điền các ô; ô tô vàng cần kiểm tra, ô tô đỏ chưa đọc được — nhập tay.', 'Cách chụp nhãn máy') + '</span>'
    + '<div class="np-dropmsg" aria-hidden="true">Thả ảnh nameplate để đọc</div></div>';

  // Ảnh đầu tiên trong danh sách file kéo thả / dán; không có ảnh thì báo
  function openImage(files, A) {
    const f = Array.from(files || []).find(x => /^image\//.test(x.type));
    if (f) NameplateImport.open(f);
    else if (files && files.length) A.toast('Chỉ nhận file ảnh (JPG, PNG…) để đọc nameplate', true);
  }
  function bindDrop(A) {
    const zone = e => e.target.closest && e.target.closest('[data-npdrop]');
    const hasFiles = e => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files');
    document.addEventListener('dragover', e => {
      const z = zone(e);
      if (!z || !hasFiles(e)) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
      z.classList.add('drag');
    });
    document.addEventListener('dragleave', e => { const z = zone(e); if (z && !z.contains(e.relatedTarget)) z.classList.remove('drag'); });
    document.addEventListener('drop', e => {
      const z = zone(e);
      if (!z) return;
      e.preventDefault(); z.classList.remove('drag');
      openImage(e.dataTransfer.files, A);
    });
    // dán ảnh chụp màn hình / ảnh đã sao chép khi đang ở mục 0 (không chặn dán chữ vào ô nhập)
    document.addEventListener('paste', e => {
      if (!document.querySelector('[data-npdrop]') || document.querySelector('dialog[open]')) return;
      const files = Array.from((e.clipboardData && e.clipboardData.files) || []);
      if (!files.some(f => /^image\//.test(f.type))) return;
      e.preventDefault();
      openImage(files, A);
    });
  }

  function generalFiles(A) {
    const HB = HitachiBushing;
    const extra = hitFiles(A).length;
    // chỉ tính test report có số chế tạo sứ của biên bản (ô số chế tạo bảng sứ mục 5); file khác trên máy không tính là "đã có"
    const sus = [...new Set(Object.entries(A.state.v || {}).filter(([k, x]) => /^b\.\w+\.meas\.serial\./.test(k) && String(x || '').trim()).map(([, x]) => String(x).trim()))];
    const hit = sus.filter(sn => HB.report(sn));
    const val = hit.length ? `Có test report của ${hit.length}/${sus.length} sứ` : sus.length ? 'Chưa có test report sứ của máy này' : 'Chưa có (chưa nhập số chế tạo sứ ở mục 5)';
    return `<div class="field"><label>Test report sứ xuyên (quy đổi 20 °C)</label><div class="calcval file" title="${A.esc(hit.join(', '))}">${A.esc(val)}</div>`
      + `${HB.sources.length && !hit.length ? `<span class="note">Trên máy có ${HB.sources.length} file test report sứ (${HB.reports.length} sứ) — không có sứ nào của biên bản.</span>` : ''}</div>`
      + `<div class="field"><label>Thêm test report sứ (.xlsx, sheet TestReport + TraCuu; gộp theo S/N sứ)</label><div class="row-actions"><button class="btn" data-act="loadHitachi">Thêm file .xlsx…</button>${extra ? `<button class="btn" data-act="resetHitachi">Bỏ ${extra} file đã thêm</button>` : ''}</div></div>`;
  }

  function generalConfig(A) {
    const { cfgField } = A;
    let h = '';
    h += '<h3>Phụ lục BBTN</h3><div class="fields">'
      + cfgField('stdAppendix', 'Phụ lục bảng tra cứu tiêu chuẩn thí nghiệm (QĐ EVNNPT, IEC, IEEE)', { options: [['off', 'Không kèm (như mẫu BBTN)'], ['on', 'Kèm phụ lục cuối BBTN']] })
      + '</div>';
    h += '<h3>Thông số tính toán & quy ước so sánh</h3><div class="fields">';
    h += cfgField('taps', 'Nhãn 19 nấc (thứ tự hàng 1..19 của template)', { wide: true, note: 'Ngăn cách bằng dấu phẩy. Nhãn 9a/9b/9c được so với nấc 9A của xuất xưởng.' });
    h += cfgField('hvMeas', 'Phép đo R một chiều cuộn cao áp (mục 7.1)', { options: Schema.HV_MEAS });
    if (Schema.layoutOf(A.state.cfg) === Schema.LAYOUT_110) {
      h += cfgField('oltcWinding', 'Bộ điều áp dưới tải (OLTC) đặt ở cuộn', { options: Schema.OLTC_WINDINGS,
        note: 'Trung áp: R một chiều cuộn trung áp và tỷ số MV:LV nhập theo nấc; cuộn cao áp, tỷ số HV:LV một giá trị' });
    }
    if (A.state.cfg.topology !== 'threePhase' && Schema.layoutOf(A.state.cfg) !== Schema.LAYOUT_110) h += cfgField('lvMode', 'Cuộn hạ áp khi đo', { options: [['unit', 'Từng máy 1 pha (chưa đấu tam giác)'], ['delta', 'Tổ 3 pha đã đấu tam giác']] });
    h += cfgField('iLV', 'Dòng định mức cuộn hạ áp I_LV (A)', { num: true });
    h += cfgField('sLV', 'Công suất cuộn hạ áp S_LV (MVA)', { num: true });
    h += cfgField('sR', 'Công suất định mức S_r (MVA)', { num: true });
    h += cfgField('i0Ref', 'I0 nameplate (%) — để so sánh', { num: true, note: 'vd 0.04 theo nameplate AT1' });
    h += cfgField('bC1Dev', 'Sứ (bảng K / nhập K): lệch C1 tối đa (%)', { num: true, note: 'Dùng khi quy đổi theo bảng K (QĐ 1901, theo hãng) hoặc nhập K. Sứ Hitachi dùng dung sai Bảng 15 của hãng' });
    h += cfgField('bTgdMax', 'Sứ (bảng K / nhập K): tgδ C1 @20 °C tối đa (%)', { num: true });
    h += cfgField('bctCores.hv', 'TI chân sứ HV: số cuộn thứ cấp', { options: [4, 5, 6] });
    h += cfgField('bctCores.mv', 'TI chân sứ MV: số cuộn thứ cấp', { options: [4, 5] });
    h += cfgField('ctNo.hv', 'Mã lõi CT phía HV (cuộn 1..n)');
    h += cfgField('ctNo.mv', 'Mã lõi CT phía MV (cuộn 1..n)');
    h += cfgField('ctNo.n', 'Mã lõi CT trung tính');
    h += cfgField('ctNo.lv', 'Mã lõi CT phía LV');
    h += cfgField('bctErrLimit', 'Giới hạn sai số tỷ số TI chân sứ (%)', { num: true, note: 'QĐ 1901 không nêu số — nhập theo cấp chính xác nếu muốn tự đánh giá Đạt/Không đạt' });
    h += cfgField('decSep', 'Dấu thập phân trong BBTN xuất ra', { options: [[',', 'Dấu phẩy (12,5)'], ['.', 'Dấu chấm (12.5)']] });
    return h + '</div>';
  }

  function generalTopology(A) {
    return '<h3>Cấu hình MBA</h3><div class="fields">'
      + A.cfgField('topology', 'Cấu hình thiết bị', { options: [
        ['bank1p', 'Tổ 3 MBA một pha — 3 số chế tạo'],
        ['threePhase', 'MBA ba pha — 1 số chế tạo (110/220 kV)'],
        ['single1p', 'MBA một pha độc lập — 1 số chế tạo'],
      ] })
      + '<div class="field wide"><span class="note">Cấu hình quyết định trường số chế tạo và cách xuất BBTN; điện áp định mức không tự đổi cấu hình.</span></div></div>';
  }

  function unitSerialFields(A) {
    const { cfgField } = A;
    // mẫu theo pha: bảng R một chiều / tỷ số biến có cột pha B, C — số liệu của máy B, C trong tổ (so xuất xưởng, ghi CSDL theo máy đó)
    if (A.state.cfg.topology === 'single1p') {
      return '<h3>Số chế tạo máy pha B, C trong tổ</h3><div class="fields serial-fields">'
        + ['B', 'C'].map(ph => cfgField(`ps.${ph}`, `Số chế tạo máy pha ${ph}`, { list: true,
          note: ph === 'B' ? 'Cột pha B, C của bảng R một chiều, tỷ số biến được so với xuất xưởng và ghi CSDL theo máy này. Máy độc lập: để trống.' : '' })).join('')
        + '</div>';
    }
    if (A.state.cfg.topology !== 'bank1p') return '';
    return '<h3>Số chế tạo từng máy trong tổ</h3><div class="fields serial-fields">'
      + A.fieldHTML({ k: 'meta.serial', label: 'Số chế tạo máy pha A', serial: true })
      + ['B', 'C'].map(ph => cfgField(`ps.${ph}`, `Số chế tạo máy pha ${ph}`, { list: true })).join('')
      + '</div>';
  }

  function reportScopeFields(A) {
    if (A.state.cfg.topology !== 'bank1p') return '';
    const selected = new Set(A.state.cfg.reportPhases || ['A', 'B', 'C']);
    let h = '<h3>Phạm vi xuất BBTN</h3><div class="fields">'
      + A.cfgField('reportScope', 'Cách lập biên bản', { options: [['combined', 'Một BBTN chung cho cả tổ A+B+C'], ['separate', 'Tách thành BBTN riêng theo pha']] })
      + '</div>';
    if (A.state.cfg.reportScope === 'separate') {
      h += '<div class="phase-export"><span class="phase-export-title">Chọn pha cần xuất</span><div class="phase-export-options">'
        // số chế tạo từng máy nhập / sửa ngay tại đây (cùng ô với bước ① Thiết bị): pha A = số chế tạo đầu biên bản, pha B, C = cfg.ps
        + ['A', 'B', 'C'].map(ph => {
          const sn = String(A.state.cfg.ps[ph] || (ph === 'A' ? A.state.v['meta.serial'] : '') || '');
          const input = ph === 'A'
            ? `<input data-k="meta.serial" value="${A.esc(sn)}" list="dlSerials" placeholder="Số chế tạo máy pha A" aria-label="Số chế tạo máy pha A">`
            : `<input data-cfg="ps.${ph}" value="${A.esc(sn)}" list="dlSerials" placeholder="Nhập số chế tạo máy pha ${ph}" aria-label="Số chế tạo máy pha ${ph}">`;
          return `<div class="phase-export-card${sn.trim() ? '' : ' flag-missing'}"><label><input type="checkbox" data-export-phase="${ph}" ${selected.has(ph) ? 'checked' : ''}> Pha ${ph}</label>${input}</div>`;
        }).join('')
        + '</div><span class="note" data-notip>Nhập / sửa số chế tạo từng máy ngay tại đây.' + Tip.icon('Cũng là ô ở bước ① Thiết bị. Một pha tải DOCX riêng; nhiều pha tải thành một ZIP chứa từng BBTN.') + '</span></div>'
        + '<div class="fields">' + A.cfgField('oltcSplitDirs', 'Số vòng quay OLTC trong BBTN từng pha', {
          options: [['both', 'Cả chiều tăng và giảm nấc'], ['up', 'Chỉ chiều tăng nấc'], ['down', 'Chỉ chiều giảm nấc']],
          note: 'Áp dụng chung cho cả 3 pha; ghi các lần chuyển nấc có số liệu của pha đó.' }) + '</div>';
    }
    return h;
  }

  function factoryUnits(A) {
    const D = A.FX && A.FX.data, esc = A.esc, f = Common.fmt;
    if (!D) return '';
    let h = '<h3>Các máy trong file xuất xưởng</h3><div class="grid-wrap"><table class="grid"><thead><tr><th>Số chế tạo</th><th>Pha</th><th>Job No.</th><th>P0 (kW)</th><th>T đo cách điện (°C)</th><th>T đo R 1 chiều (°C)</th><th>Độ ẩm DFR (%)</th></tr></thead><tbody>';
    D.order.forEach(s => { const u = D.units[s], c = D.conditions[s] || {}; h += `<tr><th>${esc(s)}</th><td class="calc"><span class="cv">${esc(u.phase)}</span></td><td class="calc"><span class="cv">${esc(u.jobNo || '')}</span></td><td class="calc"><span class="cv">${f(u.noLoadLoss, 1)}</span></td><td class="calc"><span class="cv">${f(c.ins, 1)}</span></td><td class="calc"><span class="cv">${f(c.dcr, 1)}</span></td><td class="calc"><span class="cv">${f(c.moisture, 2)}</span></td></tr>`; });
    return h + '</tbody></table></div>';
  }

  // ---------------------------------------------------------------- hành động
  function fillBushingSN(A) {
    const { state, FX } = A;
    let n = 0;
    const put = (k, val) => { if (val && !state.v[k]) { state.v[k] = val; n++; } };
    [['hv', '1.1', ['A', 'B', 'C']], ['mv', '2.1', ['A', 'B', 'C']], ['lv', '3.1', ['a', 'b', 'c']]].forEach(([side, term, cols]) => {
      cols.forEach(c => { const b = FX.bushingByUnit(state.cfg.ps[c.toUpperCase()], term); put(`b.${side}.meas.serial.${c}`, b && b.serial); });
    });
    const bn = FX.bushingByUnit(state.v['meta.serial'], '2');
    put('b.mv.meas.serial.N', bn && bn.serial);
    A.recompute(); A.renderMain(); A.persist();
    A.toast(n ? `Đã điền ${n} số chế tạo sứ — hãy đối chiếu với nameplate thực tế` : 'Không có ô trống cần điền');
  }

  const actions = {
    moveDcrMid(b, A) {
      const moves = Schema.dcrMidMoves(A.state.v, A.state.cfg);
      moves.forEach(({ from, to }) => { A.state.v[to] = A.state.v[from]; delete A.state.v[from]; });
      A.recompute(); A.renderMain(); A.persist();
      A.toast(`Đã chuyển ${moves.length} ô R một chiều từ nấc 9b / 9c sang 9a`);
    },
    fillBushingSN: (b, A) => fillBushingSN(A),
    xxManualSave: (b, A) => fxoSave(A, b).catch(err => Notify.show({ type: 'error', title: 'Không lưu được số liệu XX', msg: err.message || String(err) })),
    async xxManualClear(b, A) {
      const units = fxoUnits(A.state).map(u => u.serial);
      if (!(await AppDialog.confirm(`Bỏ số liệu xuất xưởng nhập tay của ${units.join(', ')}? (Test Report và CSDL không đổi)`, { ok: 'Bỏ số liệu nhập tay', danger: true }))) return;
      units.forEach(s => { if (A.state.fxo) delete A.state.fxo[s]; });
      A.recompute(); A.persist(); A.renderMain();
    },
    // mục độ ẩm cách điện rắn: nạp / bỏ phép đo DFR cuộn dây (MoistDfrUI)
    moistDfrFiles: (b, A) => MoistDfrUI.actions.moistDfrFiles(b, A),
    moistDfrFolder: (b, A) => MoistDfrUI.actions.moistDfrFolder(b, A),
    moistDfrDel: (b, A) => MoistDfrUI.actions.moistDfrDel(b, A),
    moistDfrClear: (b, A) => MoistDfrUI.actions.moistDfrClear(b, A),
    addWtgdRow(b, A) {
      A.state.cfg.wtgdRows.push({ k: 'x' + Date.now().toString(36) });
      A.rebuild(true);
      const ins = Array.from(document.querySelectorAll('[data-grid="wtgd.meas"] input.lbl')); if (ins.length) ins[ins.length - 1].focus();
    },
    delWtgdRow(b, A) {
      const rk = b.dataset.rk, st = A.state;
      st.cfg.wtgdRows = st.cfg.wtgdRows.filter(x => x.k !== rk);
      delete st.cfg.wtgdLabels[rk];
      Object.keys(st.v).filter(k => k.startsWith(`wtgd.meas.${rk}.`)).forEach(k => delete st.v[k]);
      A.rebuild(true);
    },
    loadHitachi: () => $('#fileHitachi').click(),
    pfFill(b, A) {
      const p = phaseFillPlan(A), st = A.state;
      if (!p.fills.length) { A.toast('Không có số liệu cùng đợt để bổ sung'); return; }
      st.att = st.att || {};
      const ocr = st.att.ocr = st.att.ocr || {}, pf = st.att.phaseFill = st.att.phaseFill || {};
      p.fills.forEach(f => {
        st.v[f.k] = f.value;
        const src = `CSDL — máy pha ${f.phase} (${f.serial}) ngày ${f.date.split('-').reverse().join('/')}`;
        pf[f.k] = { serial: f.serial, phase: f.phase, date: f.date };
        ocr[f.k] = { status: 'check', label: f.k, src, why: f.note || '' };
      });
      A.rebuild(false);
      A.toast(`Đã bổ sung ${p.fills.length} giá trị của pha ${[...new Set(p.fills.map(f => f.phase))].join(', ')} để so sánh giữa các pha`);
    },
    async resetHitachi(b, A) {
      if (A.EMB.bushingTR) await Libs.need('XLSX');
      A.lsSet(LS_HITS, null); A.lsSet(LS_HIT, null);
      loadHitachiDefault(A); A.recompute(); A.renderMain();
      A.toast('Đã bỏ các file test report sứ nạp thêm — dùng file nhúng sẵn');
    },
    load2293: () => $('#file2293').click(),
    loadNameplate: () => $('#fileNameplate').click(),
    async delOltc(b, A) {
      const st = A.state, ph = b.dataset.ph;
      if (!st.att || !st.att.oltc || !(await AppDialog.confirm(`Xóa số liệu chụp sóng OLTC pha ${ph}? Các ô đã điền ở mục 7, 8, 9 giữ nguyên.`, { ok: 'Xóa số liệu OLTC', danger: true }))) return;
      delete st.att.oltc[ph];
      const sum = Mba2293.oltcSummary(st.att.oltc);
      if (String(st.v['oltc.osc'] ?? '').trim() === st.att.oscAuto) st.v['oltc.osc'] = sum;
      st.att.oscAuto = sum;
      A.rebuild(false);
    },
    loadMrct: () => { $('#fileMrct').click(); },
    loadBctTpl: () => { $('#fileBctTpl').click(); },
    clearBctTpl: () => { App.lsSet(LS_BCT_TPL, null); App.renderMain(); App.toast('Đã bỏ mẫu phụ lục BCT — phụ lục do app tự dựng bảng'); },
    loadBctRpt: () => { $('#fileBctRpt').click(); },
    clearBctRpt: () => { App.lsSet(LS_BCT_RPT, null); App.renderMain(); App.toast('Đã bỏ mẫu BBTN BCT rời'); },
    exportBctDocx: () => { exportBctDocx().catch(e => App.toast('Lỗi xuất BBTN BCT: ' + e.message, true)); },
    bctDocxImport: () => { $('#fileBctDocx').click(); },
    loadDoble: () => { $('#fileDoble').click(); },
    loadIrXlsx: () => { $('#fileIrXlsx').click(); },
    loadCpc: () => { cpcTarget = null; $('#fileCpc').multiple = true; $('#fileCpc').click(); },
    cpcSlot(b) {
      const m = b.dataset.grid.match(/^bct\.(\w+)\.ex\.(\w|N[ABC])$/);
      cpcTarget = { side: m[1], phase: m[2] };
      $('#fileCpc').multiple = false; $('#fileCpc').click();
    },
  };

  // ---------------------------------------------------------------- khởi động
  // Test report sứ Hitachi + hằng số quy đổi: file nhúng sẵn rồi gộp các file nạp thêm (lưu trình duyệt) theo S/N sứ
  const hitFiles = A => {
    try {
      const list = JSON.parse(A.lsGet(LS_HITS) || '[]');
      const old = A.lsGet(LS_HIT); // chuyển dữ liệu dạng cũ (một file) sang danh sách
      if (old) { const o = JSON.parse(old); if (!list.some(x => x.name === o.name)) list.push(o); A.lsSet(LS_HITS, JSON.stringify(list)); A.lsSet(LS_HIT, null); }
      return list;
    } catch (e) { return []; }
  };
  const hasXlsx = A => !!A.EMB.bushingTR || hitFiles(A).length > 0;
  function loadHitachiDefault(A) {
    HitachiBushing.clear();
    if (A.EMB.bushingTR) {
      try { HitachiBushing.fromBase64(A.EMB.bushingTR.b64, A.EMB.bushingTR.name, { append: true }); } catch (e) { console.warn('Hitachi test report:', e); }
    }
    hitFiles(A).forEach(o => {
      try { HitachiBushing.fromBase64(o.b64, o.name, { append: true }); } catch (e) { A.toast(`Không đọc được file test report sứ ${o.name}: ${e.message}`, true); }
    });
  }

  // Nhập bảng điện trở cách điện Excel (mẫu chung 3 pha): báo số chế tạo lệch mục 0, ô đã có số liệu sẽ bị ghi đè
  async function importIrXlsx(f, A) {
    await Libs.need('XLSX');
    const parsed = MbaIrXlsx.parse(IrXlsxFile.read(await f.arrayBuffer()));
    const res = MbaIrXlsx.writes(parsed, A.schema);
    const keys = Object.keys(res.writes);
    if (!keys.length) { A.toast(`${f.name}: không thấy khối “PHA A/B/C” có bảng R15″–R600″ — kiểm tra lại file.`, true); return; }
    const st = A.state;
    const mism = MbaIrXlsx.serialMismatch(parsed, st.cfg.ps);
    if (mism.length && !(await AppDialog.confirm(`Số chế tạo trong file khác mục 0: ${mism.map(m => `pha ${m.phase} file ghi ${m.file}, biên bản ${m.form}`).join('; ')}. Vẫn nhập?`, { ok: 'Vẫn nhập' }))) return;
    const filled = keys.filter(k => String(st.v[k] ?? '').trim() && String(st.v[k]).trim() !== res.writes[k]);
    if (filled.length && !(await AppDialog.confirm(`${filled.length} ô điện trở cách điện đã có số liệu khác sẽ bị ghi đè. Tiếp tục?`, { ok: 'Ghi đè' }))) return;
    await App.track('Nhập điện trở cách điện từ Excel', () => { keys.forEach(k => { st.v[k] = res.writes[k]; }); });
    A.rebuild(false);
    const skip = [...new Set(res.skipped.map(x => x.row))];
    A.toast(`Đã điền ${keys.length} ô điện trở cách điện pha ${res.phases.join(', ')} từ ${f.name}.${skip.length ? ` Bỏ qua hàng không có trong mẫu 3 pha: ${skip.join('; ')}.` : ''}`);
  }

  // Gọi một lần khi app khởi động, trước khi đánh giá biên bản đầu tiên
  function init(A) {
    loadHitachiDefault(A);
    // ô số liệu xuất xưởng nhập tay: "serial|insT" hoặc "serial|sơ đồ|đại lượng"; để trống → bỏ (lấy lại Test Report)
    document.addEventListener('change', e => {
      const el = e.target;
      if (!el.dataset || el.dataset.fxo === undefined) return;
      const st = A.state, parts = el.dataset.fxo.split('|'), v = String(el.value || '').trim();
      st.fxo = st.fxo || {};
      const o = st.fxo[parts[0]] = st.fxo[parts[0]] || {};
      if (parts[1] === 'insT') { if (v) o.insT = v; else delete o.insT; }
      else {
        const ins = o.ins = o.ins || {}, g = ins[parts[1]] = ins[parts[1]] || {};
        if (v) g[parts[2]] = v; else delete g[parts[2]];
        if (!Object.keys(g).length) delete ins[parts[1]];
        if (!Object.keys(ins).length) delete o.ins;
      }
      const ph = (Object.entries(st.cfg.ps || {}).find(([, sn]) => sn === parts[0]) || [])[0];
      if (ph) o.phase = ph;
      if (!Object.keys(o).some(k => k !== 'phase')) delete st.fxo[parts[0]];
      A.recompute(); A.persist(); A.renderMain();
    });
    MoistDfrUI.init(A);
    $('#fileNameplate').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) NameplateImport.open(f); });
    bindDrop(A);
    $('#file2293').addEventListener('change', e => { const fl = Array.from(e.target.files); e.target.value = ''; if (fl.length) Wa2293Import.open(fl).catch(err => A.toast('Lỗi đọc file 2293: ' + err.message, true)); });
    $('#fileIrXlsx').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) importIrXlsx(f, A).catch(err => A.toast('Lỗi đọc file Excel điện trở cách điện: ' + err.message, true)); });
    $('#fileDoble').addEventListener('change', e => { const fl = Array.from(e.target.files); e.target.value = ''; if (fl.length) DobleImport.open(fl).catch(err => A.toast('Lỗi đọc file Doble: ' + err.message, true)); });
    $('#fileMrct').addEventListener('change', e => { const fl = Array.from(e.target.files); e.target.value = ''; if (fl.length) MrctImport.open(fl).catch(err => A.toast('Lỗi đọc file MRCT: ' + err.message, true)); });
    // mẫu phụ lục BCT / BBTN BCT rời: nhận dạng được các phần a–e thì mới nhận
    const loadTpl = (key, what, done) => e => A.readFile(e.target, async f => {
      const buf = await f.arrayBuffer();
      const doc = await DocxTemplate.load(buf);
      const parts = new Set(doc.children.filter(n => n.localName === 'p').map(p => (BctAppendix.classify(doc.paraText(p)) || {}).part).filter(Boolean));
      if (!['ir', 'ex', 'ratio', 'dcr'].every(p => parts.has(p))) { A.toast(`${f.name}: không thấy đủ các phần a–e của ${what} (cách điện, từ hóa, tỷ số, điện trở một chiều)`, true); return; }
      if (!A.lsSet(key, JSON.stringify({ name: f.name, b64: A.abToB64(buf) }))) { A.toast('Không lưu được mẫu trên máy (bộ nhớ trình duyệt đầy)', true); return; }
      A.renderMain(); A.toast(`Đã nạp mẫu ${what} ${f.name} — ${done}`);
    });
    $('#fileBctTpl').addEventListener('change', loadTpl(LS_BCT_TPL, 'phụ lục BCT', 'xuất BBTN sẽ ghép phụ lục theo mẫu này'));
    $('#fileBctRpt').addEventListener('change', loadTpl(LS_BCT_RPT, 'BBTN BCT rời', 'bấm “Xuất BBTN BCT .docx” để xuất'));
    $('#fileBctDocx').addEventListener('change', e => A.readFile(e.target, f => importBctDocx(f).catch(err => A.toast(`Lỗi đọc ${f.name}: ${err.message}`, true))));
    $('#fileCpc').addEventListener('change', e => { const fl = Array.from(e.target.files); e.target.value = ''; if (fl.length) CpcImport.open(fl, cpcTarget); });
    $('#fileHitachi').addEventListener('change', e => A.readFile(e.target, async f => {
      const buf = await f.arrayBuffer();
      await Libs.need('XLSX');
      const info = HitachiBushing.fromArrayBuffer(buf, f.name, { append: true });
      const list = hitFiles(A).filter(x => x.name !== f.name).concat([{ name: f.name, b64: A.abToB64(buf) }]);
      if (!A.lsSet(LS_HITS, JSON.stringify(list))) A.toast('File lớn — chỉ dùng trong phiên này', true);
      A.recompute(); A.renderMain(); A.toast(`Đã thêm test report sứ ${f.name}: ${info.count} sứ (tổng ${info.total} sứ)`);
      // trang XX (đã đăng nhập): mở khung lưu lên CSDL
      document.dispatchEvent(new CustomEvent('bushingtr:added', { detail: { name: f.name, count: info.count } }));
    }));
  }

  window.TypeUI = window.TypeUI || {};
  window.TypeUI.MBA = { intro, headTools, sectionTools, sectionFooter, reportAssets, field, rerenderOn, gridTools, phaseCopy, rowLabel, rowLabelEdit, generalFiles, generalConfig, generalTopology, unitSerialFields, reportScopeFields, factoryUnits, actions, init, hasXlsx };
})();
