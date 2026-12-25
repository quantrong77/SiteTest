// Trang CSDL, mục "Giao nhập hiện trường" cho biên bản đang mở (văn phòng, vai trò Nhập liệu / Quản trị):
// chọn người (vai trò Hiện trường…), mở giai đoạn hiện trường, theo dõi, kết thúc và lấy số về máy, mở lại.
// Chặn lưu đè: trước khi lưu cả biên bản, beforeSave() kiểm hiện trường không đang nhập và máy này đã lấy số mới nhất.
// Quy tắc ở js/domain/field-trip.js; CSDL: DB.field* (migration 20261222000100_field_sync.sql).
(function () {
  'use strict';
  const esc = s => App.esc(s);
  const ROLE = { field: 'Hiện trường', editor: 'Nhập liệu', admin: 'Quản trị' };
  /** @type {{ id: string, fs: any, people: any[]|null, err: string, pick: Set<string>|null, busy: boolean }} */
  const S = { id: '', fs: null, people: null, err: '', pick: null, busy: false, files: [] };

  const canUse = () => !!(window.DB && DB.user && DB.canEdit());
  const sessionId = () => { const st = App.state; return (st.db && st.db.sessionId) || ''; };

  function panelHTML() {
    if (!canUse()) return '';
    return `<h3>Giao nhập hiện trường</h3><div class="callout" id="ftPanel" data-notip>${bodyHTML()}</div>`;
  }

  // Trang "Lưu nháp & giao hiện trường" (bước 3 của biên bản đang mở): ① lưu nháp lên CSDL → ② chọn người, giao
  function pageHTML() {
    const st = App.state, saved = !!sessionId();
    const head = '<div class="panel-head ph"><span class="secno">GH</span><div class="ph-title"><h2>Lưu nháp & giao hiện trường</h2><span class="en">Assign to field</span></div></div>';
    const intro = '<p>Văn phòng lập biên bản (bước Khởi tạo), lưu nháp lên CSDL rồi giao cho người ở hiện trường. Người được giao thấy biên bản ở Trang chủ và nhập số trên điện thoại; '
      + 'xong thì văn phòng kết thúc hiện trường, lấy số về để đối chiếu, đánh giá và xuất báo cáo.</p>';
    if (!window.DB || !DB.user) {
      return `<section class="panel">${head}${intro}<div class="callout warn">Chưa đăng nhập. Đăng nhập ở trang Biên bản đã lưu (CSDL) rồi quay lại. `
        + '<button type="button" class="btn small" data-nav="db">Đăng nhập' + Icons.svg('chevron-right') + '</button></div></section>';
    }
    if (!canUse()) return `<section class="panel">${head}${intro}<div class="callout warn">Chỉ tài khoản vai trò Nhập liệu hoặc Quản trị lưu và giao được.</div></section>`;
    const step1 = `<h3>① Lưu nháp lên CSDL</h3><div id="ftSave">${saveHTML()}</div>`;
    const step2 = `<h3>② Giao cho người nhập ở hiện trường</h3><div class="callout" id="ftPanel" data-notip>${bodyHTML()}</div>`;
    return `<section class="panel">${head}${intro}${step1}${step2}</section>`;
  }

  // Bước ①: lưu nháp; hiện trường đang nhập → khóa nút lưu (lưu cả biên bản sẽ đè số hiện trường, beforeSave cũng chặn)
  function saveHTML() {
    const st = App.state, saved = !!sessionId();
    const sn = String(st.v['meta.serial'] || '').trim();
    const dev = sn || ((st.cfg.eqTempSn && Object.keys(st.cfg.eqTempSn).length) ? `${st.v['meta.site'] || 'thiết bị'} (chưa có số chế tạo)` : '');
    const open = saved && S.id === sessionId() && S.fs && S.fs.phase === 'open';
    return `<div class="callout${saved ? '' : ' warn'}">`
      + (dev ? `Thiết bị: <b>${esc(dev)}</b> · ${esc(st.v['meta.date'] || '')} · ${esc(st.v['meta.reason'] || '')}. ` : 'Chưa chọn thiết bị — chọn ở bước Khởi tạo trước. <button type="button" class="btn small" data-nav="general">Khởi tạo' + Icons.svg('chevron-right') + '</button> ')
      + (saved ? '<span class="badge st-pass">Đã lưu CSDL</span>' : 'Chưa lưu CSDL.')
      + (open ? '<p>Hiện trường đang nhập: chưa lưu lại cả biên bản được (sẽ đè số hiện trường). Chờ hiện trường báo <b>Xong hiện trường</b> hoặc bấm <b>Kết thúc hiện trường và lấy số về</b> ở mục ② rồi mới lưu.</p>' : '')
      + `<div class="row-actions"><button class="btn${saved ? '' : ' primary'}" data-act="dbSave"${dev && !open ? '' : ' disabled'}>${saved ? 'Lưu lại bản nháp' : 'Lưu lên CSDL (bản nháp)'}</button></div></div>`;
  }

  function bodyHTML() {
    const id = sessionId();
    const intro = '<p>Người được giao mở biên bản trên điện thoại và nhập số; nhiều người nhập cùng lúc, số gửi từng ô nên không ghi đè nhau. '
      + 'Trong lúc hiện trường đang nhập, máy văn phòng không lưu đè được cả biên bản.</p>';
    if (!id) return intro + '<p>Lưu biên bản lên CSDL (bản nháp) trước, rồi giao cho hiện trường.</p>';
    if (S.id !== id) { load(id); return intro + '<p class="hint-text">Đang tải…</p>'; }
    if (S.err) return intro + `<div class="callout warn">${esc(S.err)}</div><div class="row-actions"><button class="btn small" data-ft="reload">Thử lại</button></div>`;
    if (!S.fs) return intro + '<p class="hint-text">Đang tải…</p>';
    const fs = S.fs, people = S.people || [];
    if (fs.status !== 'draft') return intro + '<p>Biên bản đã chốt: không giao nhập hiện trường.</p>';
    const picked = S.pick || new Set(fs.assignees);
    const badge = { open: 'st-warn', done: 'st-pass' }[fs.phase] || 'st-none';
    let h = intro + `<div class="row-actions"><span class="badge ${badge}">${esc(FieldTrip.phaseText(fs.phase))}</span>${fs.phase ? `<span>phiên bản ${fs.rev}</span>` : ''}</div>`;
    h += people.length
      ? `<div>Người nhập:</div><div class="sec-checklist">${people.map(p => `<label><input type="checkbox" data-ft-user="${esc(p.user_id)}"${picked.has(p.user_id) ? ' checked' : ''}> <span>${esc(p.name)} · ${esc(ROLE[p.role] || p.role)}</span></label>`).join('')}</div>`
      : '<p class="hint-text">Chưa có tài khoản nào được cấp quyền nhập. Cấp vai trò Hiện trường ở trang Người dùng.</p>';
    const acts = [];
    if (!fs.phase) acts.push(['assign', 'Giao và mở nhập hiện trường', 'primary']);
    else acts.push(['people', 'Lưu danh sách người']);
    if (fs.phase === 'open') acts.push(['finish', 'Kết thúc hiện trường và lấy số về', 'primary']);
    if (fs.phase) acts.push(['pull', 'Lấy số hiện trường về máy này']);
    if (fs.phase === 'done') acts.push(['reopen', 'Mở lại cho hiện trường'], ['off', 'Bỏ giai đoạn hiện trường']);
    h += `<div class="row-actions">${acts.map(([k, l, c]) => `<button class="btn${c ? ' ' + c : ''}" data-ft="${k}"${S.busy ? ' disabled' : ''}>${l}</button>`).join('')}</div>`;
    if (S.files.length) {
      h += `<div>Ảnh / file hiện trường gửi lên (${S.files.length}):</div>`
        + S.files.map(d => `<div><a href="#" data-dl="${esc(d.storage_path)}" data-name="${esc(d.file_name)}">${esc(d.file_name)}</a> · ${d.kind === 'PHOTO' ? 'ảnh' : 'file'}${d.size_bytes ? ` · ${Math.max(1, Math.round(d.size_bytes / 1024))} kB` : ''}</div>`).join('');
    }
    return h;
  }

  function redraw() {
    const el = document.getElementById('ftPanel'); if (el) el.innerHTML = bodyHTML();
    const sv = document.getElementById('ftSave'); if (sv) sv.innerHTML = saveHTML();
  }

  async function load(id) {
    S.id = id; S.fs = null; S.err = ''; S.pick = null;
    try {
      const [fs, people] = await Promise.all([DB.fieldStatus(id), DB.fieldPeople()]);
      if (S.id !== id) return;
      if (!fs) { S.err = 'Không thấy biên bản trên CSDL (đã bị xóa?). Lưu lại biên bản.'; }
      S.fs = fs; S.people = people;
      // ảnh / file hiện trường gửi lên (thư mục field/…); lỗi đọc danh sách không chặn phần giao
      try { S.files = (await DB.listDocs(id)).filter(d => /^field\//.test(d.storage_path || '')); } catch (e) { S.files = []; }
    } catch (err) {
      if (S.id === id) S.err = err.message;
    }
    redraw();
  }
  const reload = () => { S.id = ''; redraw(); };

  const ok = r => { if (r && r.ok === false) throw new Error(r.message || r.code); return r; };

  // Thay biên bản trên máy bằng bản trên CSDL (có số hiện trường); hỏi trước nếu máy có ô khác
  async function pull(id, quiet) {
    const row = await DB.loadSession(id);
    if (!row.app_state) throw new Error('Biên bản trên CSDL không có dữ liệu biểu mẫu');
    const d = FieldTrip.diffKeys(App.state, row.app_state);
    if (!quiet && d.length && !(await AppDialog.confirm(`Thay biên bản trên máy bằng bản trên CSDL (${d.length} ô khác, gồm số hiện trường)? Chỉnh sửa chưa lưu trên máy này sẽ mất.`, { ok: 'Lấy số về máy này' }))) return false;
    App.openState(row.app_state, { sessionId: row.id, equipmentId: row.equipment_id, savedAt: row.updated_at, fieldRev: Number(row.field_rev) || 0 });
    App.go('db');
    return true;
  }

  async function action(k) {
    const id = sessionId();
    if (!id || S.busy) return;
    if (k === 'reload') return reload();
    const picked = [...(S.pick || new Set(S.fs ? S.fs.assignees : []))];
    S.busy = true; redraw();
    try {
      if (k === 'assign' || k === 'reopen') {
        if (k === 'assign' && !picked.length) throw new Error('Chọn ít nhất một người nhập.');
        const row = await DB.loadSession(id);
        const block = FieldTrip.assignBlock(App.state, row.app_state, S.fs);
        if (block) throw new Error(block);
        if (k === 'assign') ok(await DB.fieldSetAssignees(id, picked));
        const r = ok(await DB.fieldSetPhase(id, 'open'));
        App.state.db.fieldRev = Number(r.rev) || 0; App.persist();
        App.toast(k === 'assign' ? `Đã giao cho ${picked.length} người; hiện trường nhập được từ bây giờ.` : 'Đã mở lại cho hiện trường.');
      } else if (k === 'people') {
        const r = ok(await DB.fieldSetAssignees(id, picked));
        App.toast(`Đã lưu danh sách: ${r.n} người.`);
      } else if (k === 'finish') {
        if (!(await AppDialog.confirm('Kết thúc giai đoạn hiện trường? Người hiện trường không nhập thêm được (mở lại được), máy này lấy toàn bộ số về.', { ok: 'Kết thúc và lấy số' }))) return;
        ok(await DB.fieldSetPhase(id, 'done'));
        await pull(id, true);
        App.toast('Đã kết thúc hiện trường và lấy số về máy này. Kiểm tra, đánh giá rồi lưu biên bản.');
      } else if (k === 'pull') {
        if (await pull(id, false)) App.toast('Đã lấy số hiện trường về máy này.');
      } else if (k === 'off') {
        if (!(await AppDialog.confirm('Bỏ giai đoạn hiện trường? Biên bản thành biên bản thường; người được giao không còn thấy biên bản này.', { ok: 'Bỏ giai đoạn hiện trường' }))) return;
        ok(await DB.fieldSetPhase(id, null));
        App.toast('Đã bỏ giai đoạn hiện trường.');
      }
    } catch (err) {
      App.toast(err.message, true);
    } finally {
      S.busy = false; reload();
      // danh sách "Biên bản đang ở hiện trường" ở trang chủ tải lại theo lần giao / kết thúc mới
      if (window.FieldSyncUI && FieldSyncUI.resetJobs) FieldSyncUI.resetJobs();
    }
  }

  // Gọi trước khi lưu cả biên bản (trang CSDL): ném lỗi nếu lưu sẽ đè số hiện trường. CSDL chưa có phần hiện trường → bỏ qua
  async function beforeSave(st) {
    const id = st && st.db && st.db.sessionId;
    if (!id || !window.DB || !DB.fieldStatus) return;
    let fs;
    try { fs = await DB.fieldStatus(id); } catch (err) {
      if (/field_sync/.test(String(err && err.message))) return;
      throw err;
    }
    const block = FieldTrip.saveBlock(fs, st.db.fieldRev);
    if (block) throw new Error(block);
  }

  document.addEventListener('click', e => {
    const b = /** @type {HTMLElement|null} */ (e.target instanceof Element ? e.target.closest('[data-ft]') : null);
    if (b && b.dataset.ft) action(b.dataset.ft);
  });
  document.addEventListener('change', e => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (!el || !el.dataset || !el.dataset.ftUser) return;
    if (!S.pick) S.pick = new Set(S.fs ? S.fs.assignees : []);
    if (el.checked) S.pick.add(el.dataset.ftUser); else S.pick.delete(el.dataset.ftUser);
  });

  window.FieldTripUI = { panelHTML, pageHTML, beforeSave, reset: reload };
})();
