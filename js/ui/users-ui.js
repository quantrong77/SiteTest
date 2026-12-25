// Quản lý người dùng (chỉ admin, trang riêng ở nhóm Quản trị trên thanh bên): duyệt tài khoản mới đăng ký, đổi / thu hồi quyền.
// Tài khoản mới ở trạng thái 'none' (chờ duyệt) — không xem được số liệu cho tới khi được cấp quyền.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => App.esc(s);
  const ROLE_LABEL = { none: 'Chờ duyệt / thu hồi', viewer: 'Chỉ xem', field: 'Hiện trường', editor: 'Nhập liệu', admin: 'Quản trị' };
  const ROLE_BADGE = { none: 'st-warn', viewer: 'st-info', field: 'st-info', editor: 'st-pass', admin: 'st-pass' };
  let users = null, usersErr = null, loading = false;

  const isAdmin = () => !!(window.DB && DB.user && DB.role === 'admin');
  const when = t => (t ? new Date(t).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—');

  function rowHTML(u) {
    const self = DB.user && u.user_id === DB.user.id;
    const opts = Object.keys(ROLE_LABEL).map(r => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${ROLE_LABEL[r]}</option>`).join('');
    const quick = u.role === 'none'
      ? `<button class="btn small primary" data-act="usrRole" data-id="${esc(u.user_id)}" data-role="viewer">Duyệt · Chỉ xem</button>
         <button class="btn small" data-act="usrRole" data-id="${esc(u.user_id)}" data-role="editor">Duyệt · Nhập liệu</button>`
      : '';
    return `<tr class="${u.role === 'none' ? 'usr-pending' : ''}">
      <td><b>${esc(u.full_name || (u.email || '').split('@')[0])}</b>${self ? ' <span class="badge st-missing">bạn</span>' : ''}<div class="note">${esc(u.email || '')}</div></td>
      <td class="num">${when(u.created_at)}</td><td class="num">${when(u.last_sign_in_at)}</td>
      <td><span class="badge ${ROLE_BADGE[u.role] || 'st-info'}">${esc(u.role === 'none' ? (u.role_changed_at ? 'Đã thu hồi' : 'Chờ duyệt') : ROLE_LABEL[u.role] || u.role)}</span>
        ${u.role_changed_at ? `<div class="note">đổi ${when(u.role_changed_at)}</div>` : ''}</td>
      <td><div class="row-actions flush">${quick}
        <select data-usr-role="${esc(u.user_id)}" aria-label="Vai trò của ${esc(u.email || '')}" ${self ? 'disabled title="Không tự đổi quyền của chính mình"' : ''}>${opts}</select></div></td></tr>`;
  }

  function listHTML() {
    if (!users) return States.loading('Đang tải danh sách người dùng…');
    if (usersErr) return States.error('Không tải được danh sách người dùng', usersErr, { retry: 'users' });
    if (!users.length) return States.empty('Chưa có tài khoản nào. Người dùng mới tự đăng ký ở menu tài khoản, rồi được duyệt ở đây.');
    const pending = pendingOf(users);
    const sorted = pending.concat(users.filter(u => !pending.includes(u)));
    return `${pending.length ? `<div class="callout warn"><b>${pending.length}</b> tài khoản mới đang chờ duyệt — chưa xem được số liệu cho tới khi được cấp quyền.</div>` : ''}
      <div class="table-scroll"><table class="ftable usr-table"><thead><tr><th>Người dùng</th><th>Đăng ký</th><th>Đăng nhập gần nhất</th><th>Vai trò</th><th>Cấp / đổi quyền</th></tr></thead>
      <tbody>${sorted.map(rowHTML).join('')}</tbody></table></div>`;
  }

  const pendingOf = list => (list || []).filter(u => u.role === 'none' && !u.role_changed_at);
  /** Số tài khoản mới đang chờ duyệt (null: chưa tải) — hiện trên thanh bên */
  const pendingCount = () => (users ? pendingOf(users).length : null);

  // Trang Người dùng & phân quyền (thanh bên, nhóm Quản trị — chỉ admin)
  function renderPage() {
    const head = '<div class="panel-head ph"><span class="secno">ND</span><div class="ph-title"><h2>Người dùng &amp; phân quyền</h2><span class="en">duyệt tài khoản, phân quyền</span></div></div>';
    if (!isAdmin()) {
      return `<section class="panel">${head}<div class="callout warn">${window.DB && DB.user ? 'Chỉ quản trị viên xem được trang này.' : 'Đăng nhập bằng tài khoản quản trị để duyệt người dùng.'}</div></section>`;
    }
    return `<section class="panel">${head}${body()}</section>`;
  }
  function body() {
    return `<p class="hint-text">Tài khoản mới đăng ký (email hoặc Google) ở trạng thái <b>Chờ duyệt</b>: không xem được số liệu. Cấp <b>Chỉ xem</b> để xem,
        <b>Hiện trường</b> để nhập số ở hiện trường vào biên bản được giao (không lưu / chốt biên bản), <b>Nhập liệu</b> để lưu biên bản, <b>Quản trị</b> để quản lý danh mục, tiêu chí và người dùng. Chọn <b>Chờ duyệt / thu hồi</b> để khóa lại một tài khoản.</p>
      <div class="row-actions"><button class="btn small" data-act="usrRefresh">Tải lại danh sách người dùng</button></div>
      <div id="dbUsers">${listHTML()}</div>`;
  }
  const paint = () => { const el = $('#dbUsers'); if (el) el.innerHTML = listHTML(); };

  async function load(force) {
    if (!isAdmin() || loading || (users && !force)) return;
    loading = true;
    usersErr = null;
    try { users = await DB.listUsers(); } catch (e) { users = []; usersErr = e; }
    loading = false;
    paint();
    if (window.AuthUI) AuthUI.renderAccount(); // số chờ duyệt trên menu tài khoản (Quản trị → Người dùng & phân quyền)
  }

  async function setRole(id, role) {
    const u = (users || []).find(x => x.user_id === id);
    if (!u || u.role === role) return;
    const who = u.email || u.full_name || id;
    if (role === 'admin' && !(await AppDialog.confirm(`Cấp quyền Quản trị cho ${who}? Người này sẽ đổi được quyền của mọi tài khoản và sửa bộ tiêu chí.`, { ok: 'Cấp quyền Quản trị' }))) { paint(); return; }
    if (role === 'none' && !(await AppDialog.confirm(`Thu hồi quyền của ${who}? Tài khoản sẽ không xem được số liệu nữa.`, { ok: 'Thu hồi quyền', danger: true }))) { paint(); return; }
    try {
      await DB.setUserRole(id, role);
      Object.assign(u, { role, role_changed_at: new Date().toISOString() });
      App.toast(`${who}: ${ROLE_LABEL[role]}`);
    } catch (e) { App.toast('Không đổi được quyền: ' + e.message, true); }
    App.render();
  }

  async function action(act, btn) {
    if (act === 'usrRefresh') await load(true);
    else if (act === 'usrRole') await setRole(btn.dataset.id, btn.dataset.role);
  }

  document.addEventListener('change', e => {
    const sel = e.target.closest && e.target.closest('select[data-usr-role]');
    if (sel) setRole(sel.dataset.usrRole, sel.value);
  });

  function reset() { users = null; usersErr = null; }
  States.onRetry('users', () => { users = null; paint(); return load(true); });
  // đăng nhập bằng tài khoản quản trị: tải danh sách để thanh bên báo số tài khoản chờ duyệt
  document.addEventListener('auth:changed', () => { reset(); if (isAdmin()) load(true); });

  window.UsersUI = { renderPage, load, action, reset, pendingCount };
})();
