// Biến điện áp kiểu tụ (TU): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: bộ 3 pha / 1 pha,
// số cuộn thứ cấp, ký hiệu đầu và cấp chính xác từng cuộn, sơ đồ đo tgδ, loại điện môi khối tụ, giới hạn R cách điện của NSX.
// Lõi giao diện (js/ui/app.js) gọi qua TypeUI.TU.
(function () {
  'use strict';

  function configStep(A) {
    const { state, esc } = A, cfg = state.cfg;
    const n = TuSchema.clampWindings(cfg.windings);
    const inp = (path, val, ph, w) => `<input data-cfg="${path}" value="${esc(val ?? '')}" placeholder="${esc(ph)}" aria-label="${esc(w)}">`;
    const clsPlate = TuSchema.classes(state.v['meta.class']);
    const ind = TuSchema.variantOf(cfg) === 'ind';
    let h = '<h3>Kiểu biến điện áp</h3><div class="fields">'
      + A.cfgField('variant', 'Kiểu TU', { options: Object.entries(TuSchema.VARIANTS) })
      + '</div><div class="hint-text">Kiểu tụ: mục 6 đo tgδ, điện dung tụ (Bảng 14 mục II). Kiểu cảm ứng: R một chiều có cuộn sơ cấp (Ω), '
      + 'mục 6 thử cách điện vòng dây bằng điện áp cảm ứng, R cách điện sơ cấp theo Bảng 15 (Bảng 14 mục I). Mỗi kiểu một mẫu BBTN.</div>';
    h += '<h3>Mẫu BBTN</h3><div class="fields">'
      + `<div class="field"><label>Mẫu đang dùng</label><div class="calcval file">${esc(A.templateName())}</div></div>`
      + '<div class="field"><label>Nạp mẫu BBTN biến điện áp (.docx)</label><button class="btn" data-act="loadDocx">Chọn file template…</button></div></div>';
    if (!A.hasTemplate) {
      h += '<div class="callout warn">Máy này chưa có mẫu BBTN biến điện áp. Bấm “Chọn file template…” và chọn file mẫu trống của đơn vị '
        + `(trang 1 “BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP ${ind ? 'KIỂU CẢM ỨNG' : 'KIỂU TỤ'}” và 6 đề mục hạng mục). Bảng số liệu sinh theo số cuộn${ind ? '' : ' và sơ đồ đo'} ở dưới.</div>`;
    }
    h += '<h3>Bố trí và cuộn thứ cấp</h3><div class="fields">'
      + A.cfgField('onePhase', 'Số máy trong biên bản', { options: [['', 'Bộ 3 máy 1 pha A, B, C'], ['1', 'Một máy (TU 1 pha, vd 500 kV)']] })
      + A.cfgField('windings', 'Số cuộn thứ cấp', { options: Array.from({ length: TuSchema.MAX_WINDINGS }, (_, i) => [String(i + 1), `${i + 1} cuộn`]) })
      + '</div>';
    h += '<div class="table-wrap"><table class="grid ti-cores"><thead><tr><th>Cuộn</th><th>Ký hiệu đầu cuộn</th><th>Cấp chính xác</th></tr></thead><tbody>';
    for (let w = 1; w <= n; w++) {
      h += `<tr><th>${w}</th><td>${inp(`term.w${w}`, (cfg.term || {})[`w${w}`], TuSchema.defaultTerm(n, w), `Ký hiệu đầu cuộn ${w}`)}</td>`
        + `<td>${inp(`cls.w${w}`, (cfg.cls || {})[`w${w}`], clsPlate[w - 1] || 'vd 0,5 / 3P', `Cấp chính xác cuộn ${w}`)}</td></tr>`;
    }
    h += '</tbody></table></div>'
      + '<div class="hint-text">Ký hiệu đầu cuộn ghi ở bảng R một chiều (trống = như mẫu: 1a1n, 2a2n…, cuộn cuối dadn). '
      + 'Cấp chính xác trống = theo ô “Cấp chính xác” của thông tin chung (vd 0,2-0,5-3P); dùng để xem xét sai số tỷ số (0,1 … 3; 3P → 3 %, 6P → 6 %).</div>';
    if (ind) {
      h += '<div class="fields">' + inp('termP', cfg.termP, 'A-N', 'Ký hiệu đầu cuộn sơ cấp').replace('<input', '<div class="field"><label>Ký hiệu đầu cuộn sơ cấp (R một chiều)</label><input') + '</div></div>';
    } else {
      h += '<h3>tgδ và điện dung</h3><div class="fields">'
        + A.cfgField('tgdDiag', 'Sơ đồ đo', { options: Object.entries(TuSchema.DIAGRAMS) })
        + A.cfgField('diel', 'Loại điện môi khối tụ (Bảng 16)', { options: [['N.1', 'N.1 — giấy'], ['N.2', 'N.2 — film-giấy-film'], ['N.3', 'N.3 — giấy-film-giấy'], ['N.4', 'N.4 — film']] })
        + '</div><div class="hint-text">Sơ đồ 1: đo cả TU (GND), giới hạn tgδ toàn bộ TU ≤1 %. Sơ đồ 2: đo từng tầng tụ C1, C2 và Ctổng (GST), giới hạn theo loại điện môi. '
        + 'Sơ đồ 3, 4, 5: TU nhiều tầng tụ, C1 chia 2, 3, 4 phần (C11 tầng dưới cùng, thường đo chung C2); sơ đồ 5 phiếu QLTN không có. '
        + 'Phần lớn TU của đơn vị dùng điện môi N.1.</div>';
    }
    h += '<h3>Giới hạn của nhà sản xuất (nếu có)</h3><div class="fields">'
      + A.cfgField('irPriMin', 'R cách điện sơ cấp tối thiểu (MΩ)', { num: true, note: ind ? 'Trống: theo Bảng 15 (cấp điện áp, nhiệt độ đo)' : 'Trống: >50 MΩ (QĐ 1901 Điều 11, TU kiểu tụ)' })
      + A.cfgField('irSecMin', 'R cách điện thứ cấp tối thiểu (MΩ)', { num: true, note: 'Trống: theo bảng Tiêu chuẩn theo hãng (trang Bộ tiêu chí); không có thì >200 MΩ (QĐ 1901 Điều 11)' })
      + '</div>';
    return h;
  }

  // Mục 6 (tgδ, điện dung): nhập file .txt máy Doble M4000 — js/ui/types/tu/m4000-dialog.js
  function sectionTools(id) {
    if (id !== 'tgd') return '';   // TU cảm ứng không có mục tgd
    return '<div class="bct-tools"><div class="fields"><div class="field"><label>Số liệu từ máy đo</label><div class="row-actions">'
      + '<button class="btn primary" data-act="loadTuDoble">Nhập file Doble M4000 (.txt)…</button></div></div></div>'
      + '<div class="hint-text">Chọn file .txt (M4000 - Clipboard). App xếp tầng tụ theo tên (C11+C2, C12, C13… hoặc C1-1+C2, C1-2…), '
      + 'tự chọn sơ đồ theo số tầng và điền tgδ (%PF đo), C đo, sơ đồ đo, nhiệt độ đo.</div></div>';
  }
  const actions = {
    loadTuDoble: () => { document.getElementById('fileTuDoble').click(); },
  };
  function init(A) {
    const inp = document.getElementById('fileTuDoble');
    if (inp) inp.addEventListener('change', e => {
      const f = e.target.files[0]; e.target.value = '';
      if (f) TuM4000Import.open(f, A).catch(err => A.toast('Lỗi đọc file Doble: ' + err.message, true));
    });
  }

  window.TypeUI = window.TypeUI || {};
  // khóa cấu hình làm đổi biểu mẫu (lõi dựng lại schema khi đổi)
  window.TypeUI.TU = { configStep, sectionTools, actions, init, rebuildCfg: /^(variant|windings|onePhase|tgdDiag|term\.|termP)/ };
})();
