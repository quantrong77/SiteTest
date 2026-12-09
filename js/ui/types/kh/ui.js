// Kháng điện dầu (KH): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: máy 3 pha chung / máy 1 pha
// của tổ 3 pha rời, điểm nối đất lõi từ – gông từ, số cuộn nhị thứ BCT. Lõi giao diện (js/ui/app.js) gọi qua TypeUI.KH.
(function () {
  'use strict';

  function configStep(A) {
    let h = '<h3>Mẫu BBTN</h3><div class="fields">'
      + `<div class="field"><label>Mẫu đang dùng</label><div class="calcval file">${A.esc(A.templateName())}</div></div>`
      + '<div class="field"><label>Nạp mẫu BBTN kháng dầu (.docx)</label><button class="btn" data-act="loadDocx">Chọn file template…</button></div></div>';
    if (!A.hasTemplate) {
      h += '<div class="callout warn">Máy này chưa có mẫu BBTN kháng dầu. Bấm “Chọn file template…” và chọn file mẫu trống của đơn vị '
        + '(trang 1 “BIÊN BẢN THÍ NGHIỆM KHÁNG DẦU” và 8 đề mục hạng mục). Bảng số liệu sinh theo cấu hình ở dưới.</div>';
    }
    h += '<h3>Kết cấu</h3><div class="fields">'
      + A.cfgField('unit', 'Máy trong biên bản', { options: [['', 'Kháng 3 pha chung (cuộn A, B, C, N)'], ['A', 'Tổ 3 pha rời — máy pha A'], ['B', 'Tổ 3 pha rời — máy pha B'], ['C', 'Tổ 3 pha rời — máy pha C']] })
      + A.cfgField('coreGround', 'Điểm nối đất lõi từ / gông từ', { options: [['', 'Không đưa ra ngoài vỏ'], ['1', 'Có đưa ra ngoài vỏ — đo R cách điện lõi, gông']] })
      + A.cfgField('bctCores', 'Số cuộn nhị thứ BCT', { options: [4, 5, 6, 7].map(n => [String(n), `${n} cuộn`]) })
      + '</div><div class="hint-text">Tổ 3 pha rời: mỗi máy một BBTN (cột sứ, BCT: pha của máy và N). Ở bảng R một chiều và trở kháng có thể nhập số đo của 2 máy còn lại '
      + 'trong tổ để so sánh giữa 3 máy (±2 %); số liệu đó không lưu vào máy này. Lõi từ, gông từ chỉ đo khi có điểm nối đất đưa ra ngoài (QĐ 1901 Bảng 3 ghi chú a).</div>';
    return h;
  }

  window.TypeUI = window.TypeUI || {};
  // khóa cấu hình làm đổi biểu mẫu (lõi dựng lại schema khi đổi)
  window.TypeUI.KH = { configStep, rebuildCfg: /^(unit|coreGround|bctCores)$/ };
})();
