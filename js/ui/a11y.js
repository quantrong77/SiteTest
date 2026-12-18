// Truy cập (GĐ 6, docs/KE_HOACH_PRODUCTION.md):
// - vùng cuộn (bảng rộng trên điện thoại, khung có thanh cuộn) không có ô nhập / nút bên trong → nhận tiêu điểm bàn phím
//   (tabindex="0", role="region", tên từ tiêu đề gần nhất) để cuộn được bằng phím mũi tên (WCAG 2.1.1);
// - A11y.announce(msg): đọc cho trình đọc màn hình qua vùng aria-live ẩn (kết quả đánh giá đổi khi nhập số).
(function () {
  'use strict';
  const SCROLLERS = '.grid-wrap, .table-scroll, .help-table-wrap';
  const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

  function nameOf(el) {
    const cap = el.querySelector('caption');
    if (cap && cap.textContent.trim()) return cap.textContent.trim();
    // tiêu đề gần nhất phía trước (cùng khối hoặc khối cha)
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      for (let p = n.previousElementSibling; p; p = p.previousElementSibling) {
        const h = p.matches('h2, h3, h4, .grid-title, .panel-head') ? p : p.querySelector('h2, h3, h4, .grid-title');
        if (h && h.textContent.trim()) return h.textContent.trim().replace(/\s+/g, ' ').slice(0, 80);
      }
    }
    return 'Bảng';
  }
  function scrollRegions(root = document) {
    root.querySelectorAll(SCROLLERS).forEach(el => {
      const scrolls = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
      const mine = el.dataset.a11yScroll === '1';
      if (scrolls && !mine && !el.hasAttribute('tabindex') && !el.querySelector(FOCUSABLE)) {
        el.tabIndex = 0; el.dataset.a11yScroll = '1';
        if (!el.getAttribute('role') && el.tagName !== 'TABLE') el.setAttribute('role', 'region');
        if (!el.hasAttribute('aria-label') && el.tagName !== 'TABLE') el.setAttribute('aria-label', `${nameOf(el)} (cuộn được)`);
      } else if (!scrolls && mine) {
        // màn hình rộng ra, hết cuộn: bỏ điểm dừng thừa của phím Tab
        el.removeAttribute('tabindex'); delete el.dataset.a11yScroll;
        if (el.getAttribute('role') === 'region') el.removeAttribute('role');
        if (/\(cuộn được\)$/.test(el.getAttribute('aria-label') || '')) el.removeAttribute('aria-label');
      }
    });
  }

  // gom nhiều thay đổi DOM liên tiếp (vẽ lại trang) thành một lần quét
  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; scrollRegions(); });
  }
  if (typeof MutationObserver === 'function' && document.body) {
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
  }

  // Vùng thông báo ẩn: cùng một câu đọc lại được (xóa rồi đặt lại)
  let live = null;
  function announce(msg) {
    if (!live) {
      live = document.createElement('div');
      live.className = 'sr-only'; live.id = 'a11yLive';
      live.setAttribute('aria-live', 'polite'); live.setAttribute('role', 'status');
      document.body.appendChild(live);
    }
    live.textContent = '';
    setTimeout(() => { live.textContent = msg; }, 50);
  }

  // Esc đóng menu thả xuống dạng <details> (Phiên khác), trả tiêu điểm về nút mở
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const d = e.target.closest && e.target.closest('details.sess-menu[open]');
    if (!d) return;
    e.preventDefault(); d.open = false;
    const s = d.querySelector('summary'); if (s) s.focus();
  });

  window.A11y = { scrollRegions, announce };
})();
