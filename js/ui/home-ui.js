// Trang chính "Thí nghiệm hiện trường" (C107 GĐ 0.4): chọn loại thiết bị để lập biên bản mới, tiếp tục biên bản đang mở,
// biên bản gần đây trong CSDL (mọi loại, lọc theo loại). Loại chưa có gói hiện mờ "sắp có" (EquipmentTypes.catalog()).
// Mở một biên bản → trang con của loại đó (khung chung của app.js; loại lấy từ state.type, biên bản cũ không ghi loại là MBA).
(function () {
  'use strict';
  const RECENT_MAX = 12;
  const H = { sessions: null, loading: false, error: '', filter: '' };

  const esc = s => App.esc(s);
  const signedIn = () => !!(window.DB && DB.user && DB.role && DB.role !== 'none');
  // mã CSDL (equipment.class_code) → loại thiết bị trên trang chính
  const typeOfClass = cls => EquipmentTypes.catalog().find(t => t.classCode === cls) || null;

  function load(A) {
    if (!signedIn() || H.sessions || H.loading) return;
    H.loading = true; H.error = '';
    DB.listSessions(500)
      .then(rows => { H.sessions = rows.filter(s => s.kind !== 'FAT'); })
      .catch(e => { H.error = e; H.sessions = []; })
      .finally(() => { H.loading = false; if (A.currentSection() === 'home') A.render(); });
  }

  function currentHTML(A) {
    const st = A.state, T = A.type;
    if (!st) return '';
    const serial = st.v['meta.serial'] || (st.cfg.ps && st.cfg.ps.A) || '';
    const save = FieldTrip.saveState(st);
    const f = (lbl, val) => `<span class="home-f"><small>${lbl}</small><b>${esc(val)}</b></span>`;
    return '<h3>Biên bản đang mở</h3>'
      + `<div class="home-current"><span class="home-type">${esc(T.label)}</span>`
      + f('S/N', serial || 'chưa có') + f('Trạm', st.v['meta.project'] || '—') + f('Ngày', st.v['meta.date'] ? `${st.v['meta.date']}${st.v['meta.time'] ? ' ' + st.v['meta.time'] : ''}` : 'chưa có') + f('Lý do', st.v['meta.reason'] || 'chưa chọn')
      + `<span class="badge ${{ saved: 'st-pass', dirty: 'st-warn', none: 'st-info' }[save]}">${{ saved: 'Đã lưu CSDL', dirty: 'Có sửa chưa lưu', none: 'Chưa lưu CSDL' }[save]}</span>`
      + '<span class="spacer"></span><button type="button" class="btn primary" data-nav="general">Tiếp tục' + Icons.svg('chevron-right') + '</button></div>';
  }

  // Biểu tượng loại thiết bị (ký hiệu sơ đồ điện đơn giản hóa, nét theo màu chữ của ô)
  const ICON_PATHS = {
    // MBA: hai cuộn dây ghép (hai vòng tròn giao nhau)
    MBA: '<circle cx="15" cy="20" r="9"/><circle cx="25" cy="20" r="9"/><path d="M2 20h4M34 20h4"/>',
    // TI: dây sơ cấp xuyên qua lõi vòng, hai cực thứ cấp
    TI: '<path d="M2 18h36"/><circle cx="20" cy="18" r="8"/><path d="M16 26v8M24 26v8"/>',
    // TU: hai cuộn dây theo chiều đứng, nối đất
    TU: '<path d="M20 2v5"/><circle cx="20" cy="12.5" r="5.5"/><circle cx="20" cy="21.5" r="5.5"/><path d="M20 27v5M13 32h14M16 35h8M19 38h2"/>',
    // Kháng điện: ký hiệu một sợi — dây đứng, cung 3/4 vòng tròn, gạch ngang về tâm
    KH: '<path d="M20 2v12A6.5 6.5 0 1 1 13.5 20.5H20V38"/>',
    // Máy cắt: ký hiệu một sợi — hình chữ nhật trên dây đứng
    MC: '<path d="M20 2v11M20 27v11"/><rect x="14" y="13" width="12" height="14"/>',
    // Dao cách ly: lưỡi dao mở, tiếp điểm tĩnh
    DCL: '<path d="M20 2v10M15 12h10M20 30L11 15M20 30v8"/><circle cx="20" cy="30" r="1.6"/>',
    // Chống sét van: thân điện trở, mũi tên phóng điện, nối đất
    CSV: '<path d="M20 2v6"/><rect x="14" y="8" width="12" height="18" rx="1"/><path d="M20 12v9M17 18l3 3 3-3M20 26v6M13 32h14M16 35h8M19 38h2"/>',
    // Kháng khô (lõi không khí): cuộn dây xoắn trên dây đứng, không có lõi
    KK: '<path d="M20 2v7M20 31v7"/><path d="M20 9c6 0 6 5.5 0 5.5s-6 5.5 0 5.5 6 5.5 0 5.5-6 5.5 0 5.5"/>',
  };
  const DEFAULT_ICON = '<path d="M22 3L9 22h10l-2 15 14-20H21z"/>'; // tia sét
  const iconOf = code => `<svg class="home-ico" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[code] || DEFAULT_ICON}</svg>`;

  function tilesHTML(A) {
    const cur = EquipmentTypes.codeOf(A.state);
    const tiles = EquipmentTypes.catalog().map(t => (t.ready
      ? `<button type="button" class="type-opt home-tile" data-newtype="${esc(t.code)}" title="Lập biên bản ${esc(t.label)} mới">${iconOf(t.code)}`
        + `<span class="home-txt"><b>${esc(t.label)}</b>${t.code === cur ? '<span>Giữ cấu hình hiện tại</span>' : ''}</span></button>`
      : `<span class="type-opt home-tile off" aria-disabled="true" title="Đang phát triển — ${esc(t.qd1901 || '')}">${iconOf(t.code)}`
        + `<span class="home-txt"><b>${esc(t.label)}</b><span>${t.dev ? 'Đang phát triển' : 'Sắp có'}${t.qd1901 ? ` · QĐ 1901 ${esc(t.qd1901)}` : ''}</span></span></span>`)).join('');
    return '<h3>Lập biên bản mới</h3>'
      + '<p class="hint-text">Biên bản đang mở chưa lưu (file .json hoặc CSDL) sẽ bị thay thế.</p>'
      + `<div class="type-grid home-grid">${tiles}</div>`;
  }

  function recentHTML(A) {
    let h = '<h3>Biên bản gần đây</h3>';
    if (!signedIn()) return `${h}<div class="callout">Đăng nhập CSDL để xem các biên bản đã lưu. <button type="button" class="btn small" data-nav="db">Đăng nhập CSDL${Icons.svg('chevron-right')}</button></div>`;
    load(A);
    if (!H.sessions) return h + States.loading('Đang tải biên bản gần đây…');
    // lỗi tải: không hiện như danh sách rỗng
    if (H.error) return h + States.error('Không tải được biên bản gần đây', H.error, { retry: 'home' });
    const classes = [...new Set(H.sessions.map(s => s.class_code).filter(Boolean))];
    if (classes.length > 1) {
      const chip = (val, label) => `<button type="button" class="btn small${H.filter === val ? ' primary' : ''}" data-home-filter="${esc(val)}" aria-pressed="${H.filter === val}">${esc(label)}</button>`;
      h += `<div class="row-actions home-filter" role="group" aria-label="Lọc theo loại thiết bị">${chip('', 'Tất cả')}${classes.map(c => chip(c, (typeOfClass(c) || { label: c }).label)).join('')}</div>`;
    }
    const list = H.sessions.filter(s => !H.filter || s.class_code === H.filter).slice(0, RECENT_MAX);
    if (!list.length) {
      return h + (H.filter ? States.empty('Không có biên bản loại này.', { label: 'Xem tất cả', attrs: 'data-home-filter=""' })
        : States.empty('Chưa có biên bản nào trong CSDL. Biên bản lưu vào CSDL sẽ hiện ở đây — chọn loại thiết bị ở trên để lập biên bản mới.'));
    }
    h += '<div class="table-scroll"><table class="ftable"><thead><tr><th>Ngày TN</th><th>Loại thiết bị</th><th>Thiết bị</th><th>Lần TN</th><th>Trạng thái</th><th></th></tr></thead><tbody>';
    list.forEach(s => {
      const t = typeOfClass(s.class_code);
      const open = s.has_form && t && t.ready
        ? `<button type="button" class="btn small" data-act="dbOpen" data-id="${esc(s.id)}">Mở</button>`
        : `<span class="note">${t && !t.ready ? 'Loại sắp có' : 'Không có biểu mẫu'}</span>`;
      h += `<tr><td class="num">${esc(s.test_date)}</td><td>${esc(t ? t.label : s.class_code || '')}</td>`
        + `<td>${esc(s.serial_no)}${s.substation_name ? `<div class="note">${esc(s.substation_name)}</div>` : ''}</td>`
        + `<td>${esc(Common.KIND_LABEL[s.kind] || s.kind)}</td>`
        + `<td><span class="badge ${s.status === 'final' ? 'st-pass' : 'st-info'}">${s.status === 'final' ? 'Đã chốt' : 'Nháp'}</span></td><td>${open}</td></tr>`;
    });
    h += '</tbody></table></div>';
    return `${h}<div class="row-actions"><button type="button" class="btn small" data-nav="db">Tất cả biên bản${Icons.svg('chevron-right')}</button></div>`;
  }

  function render(A) {
    const head = '<div class="panel-head ph"><span class="secno">TN</span><div class="ph-title"><h2>Trang chủ</h2><span class="en">Thí nghiệm hiện trường</span></div></div>';
    return `<section class="panel home">${head}${window.FieldSyncUI ? FieldSyncUI.jobsHTML() : ''}${currentHTML(A)}${tilesHTML(A)}${recentHTML(A)}</section>`;
  }

  // Lọc danh sách gần đây (nút trên trang chính; các nút khác dùng data-nav / data-act / data-newtype của app.js)
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-home-filter]');
    if (!b || !window.App) return;
    H.filter = b.dataset.homeFilter || '';
    App.render();
  });
  // đăng nhập / đăng xuất → tải lại danh sách
  document.addEventListener('auth:changed', () => { H.sessions = null; H.error = ''; });
  States.onRetry('home', () => { H.sessions = null; H.error = ''; App.render(); });

  window.HomeUI = { render, reset() { H.sessions = null; H.error = ''; } };
})();
