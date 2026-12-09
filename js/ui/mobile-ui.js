// Điện thoại (màn ≤ 700 px): thanh đầu trang tự ẩn khi cuộn xuống để nhường chỗ cho ô nhập số, hiện lại khi cuộn lên
// hoặc về gần đầu trang. Không ẩn khi đang thao tác trong thanh (menu Mở / Lưu / Xuất, danh sách phiên, tài khoản đang mở).
// Thêm lớp html.is-touch trên thiết bị cảm ứng (CSS dùng cho cỡ chữ ô nhập ≥ 16 px: iPhone không tự phóng to khi chạm ô).
(function () {
  'use strict';
  const MOBILE = '(max-width: 700px)';
  const mq = window.matchMedia ? matchMedia(MOBILE) : { matches: false };
  const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  if (touch) document.documentElement.classList.add('is-touch');

  let lastY = window.scrollY, ticking = false;
  const header = () => document.querySelector('.shell-header');
  // thanh đang có menu / danh sách mở hoặc đang có tiêu điểm → giữ hiện
  const busy = h => h.contains(document.activeElement) && document.activeElement !== document.body
    || !!h.querySelector('details[open], [aria-expanded="true"], .menu-pop:not([hidden])');

  function show(h, on) {
    h.classList.toggle('hdr-hidden', !on);
    // chiều cao thanh đang hiện → các khối dính trên cùng (vd tiêu đề bảng) đặt ngay dưới thanh
    document.documentElement.style.setProperty('--hdr-h', on ? `${Math.round(h.getBoundingClientRect().height)}px` : '0px');
  }
  function update() {
    ticking = false;
    const h = header();
    if (!h) return;
    const y = window.scrollY;
    if (!mq.matches) { show(h, true); lastY = y; return; } // máy tính: thanh luôn hiện, chỉ cập nhật --hdr-h
    const dy = y - lastY;
    if (Math.abs(dy) < 6) return; // bỏ qua rung nhẹ khi chạm
    if (y < h.offsetHeight + 40 || dy < 0 || busy(h)) show(h, true);
    else show(h, false);
    lastY = y;
  }
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener('resize', () => { const h = header(); if (h) show(h, true); });
  if (mq.addEventListener) mq.addEventListener('change', () => { const h = header(); if (h) show(h, true); });
  // chạm vào thanh (vd mở menu) khi đang ẩn một phần → hiện đủ
  document.addEventListener('focusin', e => { const h = header(); if (h && h.contains(e.target)) show(h, true); });

  // chiều cao thanh lúc đầu (khung React dựng thanh sau khi tải)
  const init = () => { const h = header(); if (h) show(h, true); else setTimeout(init, 300); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.MobileUI = { update, isMobile: () => mq.matches };
})();
