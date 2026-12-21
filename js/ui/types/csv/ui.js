// Chống sét van (CSV): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: mẫu BBTN, số phần tử
// (tầng) mỗi pha. Lõi giao diện (js/ui/app.js) gọi qua TypeUI.CSV.
(function () {
  'use strict';

  function configStep(A) {
    let h = '<h3>Mẫu BBTN</h3><div class="fields">'
      + `<div class="field"><label>Mẫu đang dùng</label><div class="calcval file">${A.esc(A.templateName())}</div></div>`
      + '<div class="field"><label>Nạp mẫu BBTN chống sét van (.docx)</label><button class="btn" data-act="loadDocx">Chọn file template…</button></div></div>';
    if (!A.hasTemplate) {
      h += '<div class="callout warn">Máy này chưa có mẫu BBTN chống sét van. Bấm “Chọn file template…” và chọn file mẫu trống của đơn vị '
        + '(trang 1 “BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN” và 6 đề mục hạng mục). Bảng số liệu sinh theo cấu hình ở dưới.</div>';
    }
    h += '<h3>Kết cấu</h3><div class="fields">'
      + A.cfgField('elems', 'Số phần tử (tầng) mỗi pha', { options: Array.from({ length: CsvSchema.MAX_ELEMS }, (_, i) => [String(i + 1), `${i + 1} phần tử`]) })
      + '</div><div class="hint-text">CSV 110 kV thường 1 phần tử; 220 kV 2 phần tử (tầng dưới, tầng trên); 500 kV 3–4 phần tử. '
      + 'Điện trở cách điện và tổn hao công suất có một hàng cho mỗi phần tử. Tiêu chí theo QĐ 1901 Điều 15: phần chính ≥1000 MΩ, phần đế ≥2 MΩ, '
      + 'dòng rò tổng ≤2 mA (hoặc ≤1,3 × Irò*), thành phần điện trở ≤4 lần giá trị khởi đầu, nhiệt độ 3 pha lệch ≤10 °C.</div>';
    return h;
  }

  window.TypeUI = window.TypeUI || {};
  // khóa cấu hình làm đổi biểu mẫu (lõi dựng lại schema khi đổi)
  window.TypeUI.CSV = { configStep, rebuildCfg: /^(elems)$/ };
})();
