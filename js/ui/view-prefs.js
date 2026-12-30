// Kiểu hiển thị của từng màn (chủ dự án duyệt 30/12/2026: đưa cả các mẫu A1–C2 vào app để tùy chọn, giữ kiểu cũ).
// Nhớ theo máy, không phải dữ liệu biên bản. Kiểu nào cũng dùng chung ô [data-k], cách lưu, hoàn tác và đánh giá.
(function () {
  'use strict';
  const LS = 'bbtn-ui.view';
  // kiểu đứng đầu là mặc định (kiểu đang dùng từ trước)
  const SCREENS = {
    field: [['cell', 'Từng ô'], ['pad', 'Từng ô, bàn phím số lớn'], ['row', 'Cả hàng một lần']],
    grid: [['full', 'Bảng đầy đủ'], ['compact', 'Bảng gọn, xem chi tiết từng ô'], ['inline', 'Kết quả ngay dưới ô']],
    summary: [['table', 'Bảng tổng hợp'], ['list', 'Danh sách, mở sẵn chỗ cần xử lý'], ['page', 'Như trang 1 của BBTN']],
  };
  const valid = (screen, id) => (SCREENS[screen] || []).some(([k]) => k === id);
  let P = LocalStore.getJSON(LS, {});
  if (!P || typeof P !== 'object') P = {};
  const get = screen => (valid(screen, P[screen]) ? P[screen] : SCREENS[screen][0][0]);
  function set(screen, id) {
    if (!valid(screen, id) || get(screen) === id) return;
    const from = get(screen);
    P[screen] = id;
    LocalStore.setJSON(LS, P);
    document.dispatchEvent(new CustomEvent('view:change', { detail: { screen, from, to: id } }));
    App.renderMain();
    const again = document.querySelector(`#main [data-viewpref="${screen}"]`);
    if (again) again.focus({ preventScroll: true });
  }
  const pickerHTML = screen => `<label class="view-pick"><span>Kiểu hiển thị</span><select data-viewpref="${screen}">${SCREENS[screen]
    .map(([k, t]) => `<option value="${k}" ${k === get(screen) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;

  document.addEventListener('change', e => {
    const s = e.target.closest && e.target.closest('[data-viewpref]');
    if (s) set(s.dataset.viewpref, s.value);
  });
  window.ViewPrefs = { SCREENS, get, set, pickerHTML };
})();
