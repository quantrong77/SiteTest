// Biến dòng điện (TI): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: số cuộn thứ cấp,
// đầu phân dòng và cấp chính xác từng cuộn, giới hạn R cách điện của NSX. Lõi giao diện (js/ui/app.js) gọi qua TypeUI.TI.
(function () {
  'use strict';

  function configStep(A) {
    const { state, esc } = A, cfg = state.cfg;
    const n = TiSchema.clampCores(cfg.cores);
    const inp = (path, val, ph, w) => `<input data-cfg="${path}" value="${esc(val ?? '')}" placeholder="${esc(ph)}" aria-label="${esc(w)}">`;
    // Mẫu BBTN trống của đơn vị (trang 1, đề mục hạng mục): app dựng bảng số liệu theo số cuộn khi xuất
    let h = '<h3>Mẫu BBTN</h3><div class="fields">'
      + `<div class="field"><label>Mẫu đang dùng</label><div class="calcval file">${esc(A.templateName())}</div></div>`
      + '<div class="field"><label>Nạp mẫu BBTN biến dòng điện (.docx)</label><button class="btn" data-act="loadDocx">Chọn file template…</button></div></div>';
    if (!A.hasTemplate) {
      h += '<div class="callout warn">Máy này chưa có mẫu BBTN biến dòng điện. Bấm “Chọn file template…” và chọn file mẫu trống của đơn vị '
        + '(trang 1 “BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN” và các đề mục hạng mục). Bảng số liệu sinh theo số cuộn, đầu phân dòng ở dưới.</div>';
    }
    h += '<h3>Cuộn thứ cấp</h3><div class="fields">'
      + A.cfgField('cores', 'Số cuộn thứ cấp', { options: Array.from({ length: TiSchema.MAX_CORES }, (_, i) => [String(i + 1), `${i + 1} cuộn`]) })
      + '</div>';
    h += '<div class="table-wrap"><table class="grid ti-cores"><thead><tr><th>Cuộn</th><th>Đầu phân dòng (S1-Sx)</th><th>Cấp chính xác</th></tr></thead><tbody>';
    for (let w = 1; w <= n; w++) {
      h += `<tr><th>${w}</th><td>${inp(`taps.w${w}`, (cfg.taps || {})[`w${w}`], TiSchema.DEFAULT_TAPS, `Đầu phân dòng cuộn ${w}`)}</td>`
        + `<td>${inp(`cls.w${w}`, (cfg.cls || {})[`w${w}`], 'vd 0,5 / 5P20', `Cấp chính xác cuộn ${w}`)}</td></tr>`;
    }
    h += '</tbody></table></div>'
      + '<div class="hint-text">Đầu phân dòng: các số x của S1-Sx, cách nhau dấu phẩy (vd <b>2,3,4</b>) hoặc khoảng (vd <b>2-6</b>); trống = S1-S2 … S1-S6. '
      + 'Cấp chính xác dùng để đánh giá sai số tỷ số (0,1 … 5; 5P → ±1 %, 10P → ±3 %); cấp PX / TPY hoặc để trống: chỉ ghi nhận.</div>';
    h += '<h3>Giới hạn của nhà sản xuất (nếu có)</h3><div class="fields">'
      + A.cfgField('irPriMin', 'R cách điện sơ cấp tối thiểu (MΩ)', { num: true, note: 'Trống: QĐ 1901 Bảng 10 theo điện áp và nhiệt độ' })
      + A.cfgField('irSecMin', 'R cách điện thứ cấp tối thiểu (MΩ)', { num: true, note: 'Trống: theo bảng Tiêu chuẩn theo hãng (trang Bộ tiêu chí) theo hãng, kiểu máy; không có thì ≥200 MΩ (QĐ 1901 Điều 10)' })
      + '</div>';
    return h;
  }

  window.TypeUI = window.TypeUI || {};
  window.TypeUI.TI = { configStep };
})();
