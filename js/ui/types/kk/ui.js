// Kháng điện khô (KK): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: mẫu BBTN, kết cấu
// (kháng trung tính nhiều tầng / kháng hạn dòng 3 pha), số tầng. Lõi giao diện (js/ui/app.js) gọi qua TypeUI.KK.
(function () {
  'use strict';

  function configStep(A) {
    let h = '<h3>Mẫu BBTN</h3><div class="fields">'
      + `<div class="field"><label>Mẫu đang dùng</label><div class="calcval file">${A.esc(A.templateName())}</div></div>`
      + '<div class="field"><label>Nạp mẫu BBTN kháng khô (.docx)</label><button class="btn" data-act="loadDocx">Chọn file template…</button></div></div>';
    if (!A.hasTemplate) {
      h += '<div class="callout warn">Máy này chưa có mẫu BBTN kháng khô. Bấm “Chọn file template…” và chọn file mẫu trống của đơn vị '
        + '(trang 1 “BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ” và 4 đề mục hạng mục). Bảng số liệu sinh theo kết cấu ở dưới.</div>';
    }
    const kt = KkSchema.kindOf(A.state.cfg) === 'kt';
    h += '<h3>Kết cấu</h3><div class="fields">'
      + A.cfgField('variant', 'Loại kháng', { options: Object.entries(KkSchema.KINDS) })
      + (kt ? A.cfgField('taps', 'Số tầng (T1 … Tn)', { options: [1, 2, 3, 4, 5, 6].map(n => [String(n), `${n} tầng`]) }) : '')
      + '</div><div class="hint-text">Kháng trung tính: các cột đo T1, T1+T2, T1+T2+T3… là các tầng của kháng (đo tích lũy). '
      + 'Kháng hạn dòng: cột theo pha A, B, C. Đề mục cột và nhãn hàng của bảng số liệu sửa trực tiếp trên bảng khi nhập liệu; '
      + 'BBTN xuất ra dùng đúng nhãn đã sửa. Tiêu chí theo QĐ 1901 Điều 16: kết quả theo NSX; R một chiều quy về 20 °C '
      + '(hoặc nhiệt độ NSX đo xuất xưởng); trở kháng lệch so với định mức trong −0/+10 % hoặc ±5 % (theo NSX).</div>';
    return h;
  }

  window.TypeUI = window.TypeUI || {};
  // khóa cấu hình làm đổi biểu mẫu (lõi dựng lại schema khi đổi)
  window.TypeUI.KK = { configStep, rebuildCfg: /^(variant|taps)$/ };
})();
