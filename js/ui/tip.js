// Tip có chủ đích: phần giải thích không cần đọc mỗi lần nằm trong bong bóng sau nút ⓘ, màn hình chỉ giữ việc cần làm.
// Đóng / mở, Esc, bấm ra ngoài: js/ui/tips-ui.js (dùng chung với bộ tự thu gọn đoạn dài còn sót).
//   Tip.icon(html, label)     → nút ⓘ + bong bóng (đặt cạnh tiêu đề, nhãn ô, nút)
//   Tip.hint(summary, more)   → dòng gợi ý ngắn + ⓘ chứa phần còn lại (more rỗng: chỉ dòng gợi ý)
// html / summary / more là HTML đã escape sẵn. Khối có data-notip: bộ tự thu gọn bỏ qua.
(function () {
  'use strict';
  let seq = 0;
  function icon(html, label) {
    if (!html) return '';
    const id = `tipx${++seq}`;
    const lbl = String(label || 'Xem giải thích').replace(/"/g, '&quot;');
    const ic = window.Icons ? Icons.svg('info') : 'i';
    return `<span class="tip" data-notip><button type="button" class="tip-btn" aria-expanded="false" aria-controls="${id}" aria-label="${lbl}" title="${lbl}">${ic}</button>`
      + `<span class="tip-more" id="${id}" role="note" hidden>${html}</span></span>`;
  }
  function hint(summary, more, cls) {
    return `<p class="hint-text${cls ? ' ' + cls : ''}" data-notip>${summary}${more ? ' ' + icon(more) : ''}</p>`;
  }
  window.Tip = { icon, hint };
})();
