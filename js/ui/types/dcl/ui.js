// Dao cách ly (DCL): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: mẫu BBTN, số bộ truyền
// động, số dao tiếp địa, động cơ, số dòng bảng tiếp điểm phụ. Lõi giao diện (js/ui/app.js) gọi qua TypeUI.DCL.
(function () {
  'use strict';

  function configStep(A) {
    let h = '<h3>Mẫu BBTN</h3><div class="fields">'
      + `<div class="field"><label>Mẫu đang dùng</label><div class="calcval file">${A.esc(A.templateName())}</div></div>`
      + '<div class="field"><label>Nạp mẫu BBTN dao cách ly (.docx)</label><button class="btn" data-act="loadDocx">Chọn file template…</button></div></div>';
    if (!A.hasTemplate) {
      h += '<div class="callout warn">Máy này chưa có mẫu BBTN dao cách ly. Bấm “Chọn file template…” và chọn file mẫu trống của đơn vị '
        + '(trang 1 “BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY” và 7 đề mục hạng mục). Bảng số liệu sinh theo cấu hình ở dưới.</div>';
    }
    h += '<h3>Kết cấu</h3><div class="fields">'
      + A.cfgField('drives', 'Bộ truyền động', { options: Object.entries(DclSchema.DRIVES) })
      + A.cfgField('es', 'Số dao tiếp địa', { options: [['0', 'Không có'], ['1', '1 dao tiếp địa'], ['2', '2 dao tiếp địa']] })
      + A.cfgField('motor', 'Truyền động động cơ', { options: [['1', 'Có (thí nghiệm động cơ)'], ['', 'Không (thao tác bằng tay)']] })
      + A.cfgField('auxRows', 'Số dòng bảng tiếp điểm phụ (mỗi bộ truyền động)', { num: true })
      + '</div><div class="hint-text">3 bộ truyền động: bảng tiếp điểm phụ và động cơ tách theo pha; 1 bộ: một bảng chung. '
      + 'Tiêu chí theo QĐ 1901 Điều 13: sơ cấp – đất ≥1000 MΩ, mạch điều khiển ≥2 MΩ, R tiếp xúc theo NSX (không có: lệch giữa các pha ≤50 %), '
      + 'tiếp điểm phụ ≤50 Ω (loại 2–10 A) hoặc ≤1 Ω (loại 200 mA); cao áp xoay chiều chỉ với DCL ≤35 kV (Bảng 23).</div>';
    return h;
  }

  window.TypeUI = window.TypeUI || {};
  // khóa cấu hình làm đổi biểu mẫu (lõi dựng lại schema khi đổi)
  window.TypeUI.DCL = { configStep, rebuildCfg: /^(drives|es|motor|auxRows)$/ };
})();
