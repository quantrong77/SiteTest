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

  // ---------------------------------------------------------------- thanh điều hướng đáy (điện thoại)
  // 5 nút cho ngón cái: Trang chính · Nhập số · Đánh giá · Báo cáo · Menu (mở danh sách đầy đủ các trang).
  // Nút sáng theo nhóm của trang đang mở (sự kiện legacy:navigation của app.js). Ẩn khi bàn phím đang mở (đang gõ ô).
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
  const TABS = [
    { key: 'home', nav: 'home', label: 'Trang chính', groups: ['home'], icon: svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>') },
    { key: 'field', nav: 'field', label: 'Nhập số', groups: ['f3', 'f4'], icon: svg('<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>') },
    { key: 'eval', nav: 'summary', label: 'Đánh giá', groups: ['f5', 'f6', 'f7'], icon: svg('<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9"/>') },
    { key: 'report', nav: 'siteReport', label: 'Báo cáo', groups: ['f8'], icon: svg('<path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>') },
    { key: 'menu', label: 'Menu', groups: [], icon: svg('<path d="M4 7h16M4 12h16M4 17h16"/>') },
  ];
  const groupTab = g => (TABS.find(t => t.groups.includes(g)) || TABS[TABS.length - 1]).key;
  let bnav = null;
  function mountNav() {
    if (bnav || !document.body) return;
    bnav = document.createElement('nav');
    bnav.className = 'bnav';
    bnav.setAttribute('aria-label', 'Điều hướng nhanh');
    bnav.innerHTML = TABS.map(t => `<button type="button" class="bnav-btn" data-bnav="${t.key}"${t.nav ? ` data-nav="${t.nav}"` : ''}>`
      + `${t.icon}<span>${t.label}</span>${t.key === 'eval' ? '<b class="bnav-badge" hidden></b>' : ''}</button>`).join('');
    // Menu: mở thanh điều hướng đầy đủ (nút ☰ của khung)
    bnav.querySelector('[data-bnav="menu"]').addEventListener('click', () => { const t = document.getElementById('navToggle'); if (t) t.click(); });
    document.body.appendChild(bnav);
    document.documentElement.classList.add('has-bnav');
  }
  function markNav(items) {
    if (!bnav) return;
    const cur = (items || []).find(it => it.current);
    const on = cur ? groupTab(cur.groupId) : '';
    bnav.querySelectorAll('[data-bnav]').forEach(b => {
      const yes = b.dataset.bnav === on;
      b.classList.toggle('on', yes);
      if (yes) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    // số hạng mục không đạt → nhãn đỏ trên nút Đánh giá
    const fails = (items || []).filter(it => it.groupId === 'f4' && (it.failCount > 0 || it.status === 'fail')).length;
    const badge = bnav.querySelector('.bnav-badge');
    if (badge) { badge.hidden = !fails; badge.textContent = fails > 9 ? '9+' : String(fails); badge.title = fails ? `${fails} hạng mục không đạt` : ''; }
  }
  window.addEventListener('legacy:navigation', e => { mountNav(); markNav(e.detail && e.detail.items); });
  // bàn phím ảo mở (đang gõ ô) → ẩn thanh đáy để không che ô / nút Tiếp
  const typing = el => el && el.matches && el.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]), textarea, select, [contenteditable="true"]');
  document.addEventListener('focusin', e => { if (touch && typing(e.target)) document.documentElement.classList.add('kb-open'); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!typing(document.activeElement)) document.documentElement.classList.remove('kb-open'); }, 80));
  if (document.body) mountNav(); else document.addEventListener('DOMContentLoaded', mountNav);

  window.MobileUI = { update, isMobile: () => mq.matches, markNav, TABS };
})();
