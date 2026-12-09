// Máy cắt SF6 (MC): phần giao diện riêng của loại thiết bị. Bước ④ "Mẫu & cấu hình" của Khởi tạo: số chỗ cắt mỗi pha,
// số bộ truyền động, số cuộn cắt, điện trở đóng trước, tụ phân áp, kiểu truyền động, loại tiếp điểm phụ và giới hạn của NSX.
// Lõi giao diện (js/ui/app.js) gọi qua TypeUI.MC.
(function () {
  'use strict';

  function configStep(A) {
    const { esc } = A;
    let h = '<h3>Mẫu BBTN</h3><div class="fields">'
      + `<div class="field"><label>Mẫu đang dùng</label><div class="calcval file">${esc(A.templateName())}</div></div>`
      + '<div class="field"><label>Nạp mẫu BBTN máy cắt (.docx)</label><button class="btn" data-act="loadDocx">Chọn file template…</button></div></div>';
    if (!A.hasTemplate) {
      h += '<div class="callout warn">Máy này chưa có mẫu BBTN máy cắt. Bấm “Chọn file template…” và chọn file mẫu trống của đơn vị '
        + '(trang 1 “BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM MÁY CẮT SF6” và các đề mục hạng mục). Bảng số liệu sinh theo cấu hình ở dưới.</div>';
    }
    h += '<h3>Kết cấu máy cắt</h3><div class="fields">'
      + A.cfgField('breaks', 'Số chỗ cắt (tiếp điểm) mỗi pha', { options: Array.from({ length: McSchema.MAX_BREAKS }, (_, i) => [String(i + 1), `${i + 1} chỗ cắt`]) })
      + A.cfgField('drives', 'Bộ truyền động', { options: Object.entries(McSchema.DRIVES) })
      + A.cfgField('mech', 'Kiểu truyền động', { options: Object.entries(McSchema.MECHS) })
      + A.cfgField('trips', 'Số cuộn cắt', { options: [['2', '2 cuộn cắt'], ['1', '1 cuộn cắt']] })
      + A.cfgField('pir', 'Điện trở đóng trước (PIR)', { options: [['', 'Không có'], ['1', 'Có']] })
      + A.cfgField('gradCap', 'Tụ phân áp', { options: [['', 'Không có'], ['1', 'Có (đo điện dung từng tụ)']] })
      + '</div><div class="hint-text">MC 110–220 kV thường 1 chỗ cắt; MC 500 kV 2 hoặc 4 chỗ cắt mỗi pha. Nhiều chỗ cắt: bảng thời gian có một hàng cho mỗi chỗ cắt '
      + '(A1, A2…), BBTN ghi “A1:… A2:…” trong ô pha; độ không đồng thời trong pha và giữa các pha tự tính khi để trống. '
      + 'Truyền động thủy lực / khí nén thêm hạng mục 10 (đặc tính áp lực).</div>';
    h += '<h3>Tiếp điểm phụ</h3><div class="fields">'
      + A.cfgField('auxType', 'Loại tiếp điểm phụ', { options: Object.entries(McSchema.AUX_TYPES) })
      + A.cfgField('auxRows', 'Số dòng bảng tiếp điểm phụ', { num: true })
      + '</div>';
    h += '<h3>Giới hạn của nhà sản xuất (nếu có)</h3><div class="fields">'
      + A.cfgField('mk.toMin', 'Thời gian cắt tối thiểu (ms)', { num: true })
      + A.cfgField('mk.toMax', 'Thời gian cắt tối đa (ms)', { num: true })
      + A.cfgField('mk.tcMin', 'Thời gian đóng tối thiểu (ms)', { num: true })
      + A.cfgField('mk.tcMax', 'Thời gian đóng tối đa (ms)', { num: true })
      + A.cfgField('mk.rcMax', 'R tiếp xúc tối đa mỗi chỗ cắt (µΩ)', { num: true })
      + A.cfgField('mk.coilMin', 'R cuộn đóng/cắt tối thiểu (Ω)', { num: true })
      + A.cfgField('mk.coilMax', 'R cuộn đóng/cắt tối đa (Ω)', { num: true })
      + A.cfgField('mk.motorTMax', 'Thời gian tích năng tối đa (s)', { num: true })
      + A.cfgField('mk.pAlarm', 'Áp lực SF6 cảnh báo (bar, 20 °C)', { num: true })
      + '</div><div class="hint-text">Ô trống: theo bảng Tiêu chuẩn theo hãng (trang Bộ tiêu chí); không có thì app chỉ ghi nhận số đo, không tự đặt ngưỡng. '
      + 'Theo QĐ 1901 Điều 12, kết quả máy cắt đánh giá theo NSX; ngưỡng QĐ 1901 (cách điện, độ không đồng thời Bảng 20, R tiếp xúc giữa các pha ≤50 %, '
      + 'tiếp điểm phụ, khí SF6) dùng khi NSX không quy định.</div>';
    return h;
  }

  // Mục 5 (thời gian vận hành): nhập file lưu trữ máy đo TM1800 (.arc) — js/ui/types/mc/tm1800-dialog.js
  function sectionTools(id) {
    if (id !== 'timing') return '';
    return '<div class="bct-tools"><div class="fields"><div class="field"><label>Số liệu từ máy đo</label><div class="row-actions">'
      + '<button class="btn primary" data-act="loadMcTm">Nhập file TM1800 (.arc)…</button></div></div></div>'
      + '<div class="hint-text">Chọn file lưu trữ .arc xuất từ TM1800 (một file có thể chứa nhiều máy cắt). App điền thời gian đóng, cắt theo cuộn cắt, '
      + 'tiếp xúc CO và ngừng tiếp xúc O–0,3 s–CO của lần thử bạn chọn; R tiếp xúc nhập tay.</div></div>';
  }

  const actions = {
    loadMcTm: () => { document.getElementById('fileMcTm').click(); },
  };

  function init(A) {
    const inp = document.getElementById('fileMcTm');
    if (inp) inp.addEventListener('change', e => {
      const f = e.target.files[0]; e.target.value = '';
      if (f) McTm1800Import.open(f, A).catch(err => A.toast('Lỗi đọc file TM1800: ' + err.message, true));
    });
  }

  window.TypeUI = window.TypeUI || {};
  // khóa cấu hình làm đổi biểu mẫu (lõi dựng lại schema khi đổi)
  window.TypeUI.MC = { configStep, sectionTools, actions, init, rebuildCfg: /^(breaks|drives|mech|trips|pir|gradCap|auxRows)$/ };
})();
