// Nhập hiện trường trên điện thoại: danh sách phiếu được giao (trang chính), mở biên bản từ CSDL, gửi từng ô khi có sóng,
// lấy số người khác nhập (khoảng 20 giây một lần), chọn khi hai người sửa cùng ô, báo xong hiện trường.
// Ô nhập vẫn là các trang của app (Nhập hiện trường từng ô, trang hạng mục đầy đủ): sau mỗi lần app lưu tạm biên bản,
// changed() so ảnh dữ liệu với lần trước và đưa ô khác vào hàng chờ (FieldSync, js/domain/field-sync.js).
// Hàng chờ lưu trên máy (LocalStore) — tắt máy, mất sóng không mất số; có sóng lại thì gửi tiếp.
// CSDL: DB.fieldJobs / fieldPull / fieldPush / fieldSetPhase (migration 20261222000100_field_sync.sql).
(function () {
  'use strict';
  const LS = 'bbtn-mba.fsync';
  const POLL_MS = 20000;
  const esc = s => App.esc(s);
  const PHASE_BADGE = { open: 'st-warn', done: 'st-pass' };

  /** @type {{ dev: string, s: Record<string, any> }} */
  const store = Object.assign({ dev: '', s: {} }, LocalStore.getJSON(LS, {}));
  if (!store.dev) store.dev = Math.random().toString(36).slice(2, 10);
  store.s = store.s || {};
  const save = () => { LocalStore.setJSON(LS, store); };
  let seq = 0;
  const mkCid = () => `${store.dev}-${Date.now().toString(36)}-${(++seq).toString(36)}`;

  const U = { jobs: null, jobsErr: '', loadingJobs: false, busy: false, net: '', pulledAt: 0, got: 0, gotBy: '', showConf: false, pendingRender: false };

  const canField = () => !!(window.DB && DB.user && ['field', 'editor', 'admin'].includes(DB.role));
  const activeId = () => { const db = App.state && App.state.db; return (db && db.field && db.sessionId) || ''; };
  const active = () => store.s[activeId()] || null;
  const hhmm = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); };

  // ---------------------------------------------------------------- hàng chờ
  // Biên bản trên máy → ô khác lần trước vào hàng chờ. Ô có khóa CSDL không nhận: ghi lỗi một lần, không gửi.
  function capture() {
    const S = active();
    if (!S) return;
    const d = FieldSync.diff(S.base, FieldSync.snapshot(App.state));
    if (!d.edits.length && !d.bad.length) return;
    FieldSync.enqueue(S, d.edits, mkCid);
    d.bad.forEach(k => {
      const v = FieldSync.snapshot(App.state)[k];
      if (v === undefined) delete S.base[k]; else S.base[k] = v;
      S.errors = S.errors.filter(x => x.k !== k).concat([{ k, message: 'Ô này không gửi được lên CSDL (tên ô lạ hoặc quá dài)' }]);
    });
    save();
  }

  async function pushOne(sid) {
    const S = store.s[sid];
    for (let round = 0; round < 10 && S && S.queue.length && !S.stop; round++) {
      const sent = FieldSync.batch(S);
      save();
      if (!sent.length) break;
      const before = S.queue.length;
      FieldSync.afterPush(S, await DB.fieldPush(sid, sent));
      save();
      if (S.queue.length >= before) break;
    }
  }
  async function pushAll() {
    capture();
    for (const sid of Object.keys(store.s)) {
      const S = store.s[sid];
      if (S && S.queue.length && !S.stop) await pushOne(sid);
    }
  }

  async function pull() {
    const S = active();
    if (!S) return;
    capture();
    const res = await DB.fieldPull(S.sid, S.rev);
    capture(); // ô vừa gõ trong lúc chờ mạng: vào hàng chờ trước khi ghi số người khác
    const r = FieldSync.afterPull(S, res);
    U.pulledAt = Date.now();
    U.got = 0;
    if (r.full && r.state) {
      // văn phòng mở lại (hoặc máy quá cũ): nạp lại cả biên bản, giữ trang đang xem
      const page = App.currentSection();
      App.openState(r.state, Object.assign({}, App.state.db, { fieldRev: S.rev }));
      S.base = FieldSync.snapshot(App.state);
      save();
      App.go(page);
      App.toast('Đã nạp lại cả biên bản từ CSDL (văn phòng đã mở lại hoặc đổi biên bản).');
      return;
    }
    App.state.db.fieldRev = S.rev;
    save();
    if (r.apply.length) {
      U.got = r.apply.length;
      U.gotBy = [...new Set(r.apply.map(x => x.by).filter(Boolean))].join(', ');
      applyToView(r.apply);
    }
  }

  // Ghi ô người khác nhập vào biên bản đang mở. Đang gõ ở một ô: không vẽ lại trang (giữ bàn phím), chỉ thay giá trị các ô khác.
  function applyToView(list) {
    const st = App.state, ae = document.activeElement;
    const typing = !!(ae && ae.closest && ae.closest('#main') && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName));
    const skipChanged = list.some(x => x.k.startsWith('skip:'));
    list.forEach(x => {
      const name = x.k.slice(x.k.indexOf(':') + 1);
      const prev = x.k.startsWith('v:') ? String(st.v[name] ?? '') : '';
      FieldSync.setIn(st, x.k, x.val);
      if (typing && x.k.startsWith('v:')) {
        document.querySelectorAll(`#main [data-k="${CSS.escape(name)}"]`).forEach(el => {
          if (el !== ae || el.value === prev) el.value = x.val;
        });
      }
    });
    if (!typing) { App.rebuild(false); return; }
    App.recompute();
    if (window.FieldUI) FieldUI.refresh();
    App.persist();
    if (skipChanged) U.pendingRender = true;
  }

  // ---------------------------------------------------------------- vòng gửi / lấy số
  async function tick(force) {
    if (U.busy || !window.DB || !DB.user) return;
    const hasWork = Object.values(store.s).some(S => S && S.queue.length && !S.stop);
    if (!activeId() && !hasWork) return;
    if (!force && document.visibilityState === 'hidden') return;
    if (navigator.onLine === false) { U.net = 'Mất sóng: số vẫn lưu trên máy, có sóng lại sẽ tự gửi.'; updateBar(); return; }
    U.busy = true; updateBar();
    try {
      await pushAll();
      if (activeId()) await pull();
      U.net = '';
    } catch (e) {
      U.net = /fetch|network|Failed|timeout/i.test(e.message || '') ? 'Mất sóng: số vẫn lưu trên máy, có sóng lại sẽ tự gửi.' : (e.message || 'Lỗi khi gửi số');
    } finally {
      U.busy = false;
      if (U.pendingRender && !isTyping()) { U.pendingRender = false; App.rebuild(false); }
      updateBar();
    }
  }
  const isTyping = () => { const ae = document.activeElement; return !!(ae && ae.closest && ae.closest('#main') && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)); };

  let changeT = null;
  // app gọi sau mỗi lần lưu tạm biên bản (persist): gom ô sửa, gửi sau khi ngừng gõ một chút
  function changed() {
    if (!activeId()) return;
    clearTimeout(changeT);
    changeT = setTimeout(() => {
      capture(); updateBar();
      if (navigator.onLine !== false && !U.busy) {
        U.busy = true;
        pushAll().then(() => { U.net = ''; }, e => { U.net = e.message || 'Lỗi khi gửi số'; }).finally(() => { U.busy = false; updateBar(); });
      }
    }, 900);
  }

  setInterval(() => { tick(false); }, POLL_MS);
  window.addEventListener('online', () => { tick(true); });
  window.addEventListener('offline', () => { U.net = 'Mất sóng: số vẫn lưu trên máy, có sóng lại sẽ tự gửi.'; updateBar(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(false); });
  document.addEventListener('auth:changed', () => { U.jobs = null; U.jobsErr = ''; });
  // trước khi gập máy / chuyển ứng dụng: gom ô vừa sửa vào hàng chờ (lưu trên máy)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') capture(); });

  // ---------------------------------------------------------------- phiếu được giao (trang chính)
  async function loadJobs() {
    if (U.loadingJobs) return;
    U.loadingJobs = true;
    try { U.jobs = await DB.fieldJobs(false); U.jobsErr = ''; } catch (e) { U.jobs = []; U.jobsErr = e.message; }
    U.loadingJobs = false;
    if (App.currentSection() === 'home') App.render();
  }

  function jobsHTML() {
    if (!canField()) return '';
    if (U.jobs === null) { loadJobs(); return ''; }
    const field = DB.role === 'field';
    if (!U.jobs.length && !U.jobsErr && !field) return '';
    let h = '<div class="callout" data-notip data-fs-jobs><h3>Phiếu hiện trường được giao</h3>';
    if (U.jobsErr) h += `<div class="callout warn">${esc(U.jobsErr)}</div>`;
    else if (!U.jobs.length) h += '<p>Chưa có biên bản nào được giao cho bạn. Văn phòng lập biên bản, lưu lên CSDL rồi giao ở trang CSDL.</p>';
    U.jobs.forEach(j => {
      const S = store.s[j.id], wait = S ? S.queue.length + S.conflicts.length : 0, cur = activeId() === j.id;
      const title = [j.substation, j.bay, [j.class_code, j.serial_no].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
      h += `<div class="row-actions"><button type="button" class="btn${cur ? ' primary' : ''}" data-fs-open="${esc(j.id)}">${cur ? 'Đang mở: ' : ''}${esc(title || 'Biên bản')}</button>`
        + `<span class="badge ${PHASE_BADGE[j.phase] || 'st-none'}">${esc(FieldTrip.phaseText(j.phase))}</span>`
        + (wait ? `<span class="badge st-warn">${wait} ô chưa gửi</span>` : '')
        + (j.assignees && j.assignees.length ? `<span>${esc(j.assignees.join(', '))}</span>` : '') + '</div>';
    });
    h += '<div class="row-actions"><button type="button" class="btn small" data-fs="jobs">Tải lại danh sách</button></div></div>';
    return h;
  }

  async function openJob(id) {
    if (activeId() === id) { App.go('field'); return; }
    const job = (U.jobs || []).find(j => j.id === id) || {};
    const st = App.state, hasLocal = Object.keys(FieldTrip.dataOf(st).v).some(k => !/^meta\.(date|time|reason)$/.test(k));
    if (hasLocal && !(st.db && st.db.sessionId)) {
      const ok = await AppDialog.confirm('Biên bản đang mở trên máy này chưa lưu lên CSDL. Mở phiếu hiện trường sẽ thay biên bản đó trên máy. Tiếp tục?', { ok: 'Mở phiếu', title: 'Mở phiếu hiện trường' });
      if (!ok) return;
    }
    let res;
    try { res = await DB.fieldPull(id, 0); } catch (e) { App.toast('Không mở được phiếu: ' + e.message, true); return; }
    if (!res || res.ok === false) { App.toast((res && res.message) || 'Không mở được phiếu', true); return; }
    let S = store.s[id], state;
    if (S && (S.queue.length || S.conflicts.length)) state = FieldSync.afterPull(S, res).state; // số chưa gửi của lần trước giữ nguyên
    else { S = store.s[id] = FieldSync.create(id, res.rev, res.app_state); S.phase = res.phase; S.status = res.status; state = res.app_state; }
    App.openState(state, { sessionId: id, equipmentId: job.equipment_id || null, savedAt: res.updated_at || null, fieldRev: S.rev, field: true });
    // mốc so sánh = biên bản app vừa nạp (app có thể chuẩn hóa vài ô khi mở: không coi là ô sửa); số chưa gửi đã nằm trong đó
    S.base = FieldSync.snapshot(App.state);
    U.pulledAt = Date.now(); U.got = 0;
    save();
    App.go('field');
    App.toast(`Đã mở ${[job.substation, job.bay, job.serial_no].filter(Boolean).join(' · ') || 'phiếu hiện trường'}. Số nhập được gửi từng ô.`);
  }

  async function finish() {
    const S = active();
    if (!S) return;
    await tick(true);
    const why = FieldSync.finishBlock(S);
    if (why) { App.toast(why, true); return; }
    const ok = await AppDialog.confirm('Báo xong hiện trường? Văn phòng sẽ lấy số về để soát và lưu. Sau khi báo xong, muốn nhập thêm phải nhờ văn phòng mở lại.', { ok: 'Báo xong', title: 'Xong hiện trường' });
    if (!ok) return;
    try {
      const r = await DB.fieldSetPhase(S.sid, 'done');
      if (r && r.ok === false) { App.toast(r.message || 'Không báo xong được', true); return; }
      S.phase = 'done'; save();
      U.jobs = null;
      App.toast('Đã báo xong hiện trường.');
      updateBar();
    } catch (e) { App.toast('Không báo xong được: ' + e.message, true); }
  }

  // ---------------------------------------------------------------- thanh trạng thái (đầu mỗi trang của biên bản)
  function keyLabel(k) {
    const name = k.slice(k.indexOf(':') + 1);
    if (k.startsWith('skip:')) { const s = App.schema.sections.find(x => x.id === name); return `Hạng mục ${s ? `${s.no}. ${s.title}` : name} (thực hiện / không)`; }
    try { return App.cellLabel(name) || name; } catch (e) { return name; }
  }
  const showVal = (k, v) => (k.startsWith('skip:') ? (v ? 'không thực hiện' : 'thực hiện') : (v === '' ? '(trống)' : v));

  function barBody() {
    const S = active();
    if (!S) return '';
    const st = FieldSync.state(S);
    let badge;
    if (st === 'stop') badge = `<span class="badge st-fail">${esc(S.stop.message)}</span>${S.queue.length ? `<span class="badge st-warn">${S.queue.length} ô giữ trên máy, chưa gửi</span>` : ''}`;
    else if (st === 'conflict') badge = `<span class="badge st-fail">${S.conflicts.length} ô xung đột</span>`;
    else if (st === 'pending') badge = `<span class="badge st-warn">${U.busy ? 'Đang gửi' : 'Chờ gửi'} ${S.queue.length} ô</span>`;
    else badge = '<span class="badge st-pass">Đã gửi hết</span>';
    const phase = S.phase && S.phase !== 'open' ? ` <span class="badge ${PHASE_BADGE[S.phase] || 'st-none'}">${esc(FieldTrip.phaseText(S.phase))}</span>` : '';
    let h = `<div class="row-actions"><b>Phiếu hiện trường</b>${badge}${phase}<span>phiên bản ${S.rev}${U.pulledAt ? ` · lấy số ${hhmm(U.pulledAt)}` : ''}</span></div>`;
    if (U.net) h += `<div class="callout warn">${esc(U.net)}</div>`;
    if (U.got) h += `<p>Vừa nhận ${U.got} ô ${U.gotBy ? `của ${esc(U.gotBy)}` : 'của người khác'}.</p>`;
    const acts = [['sync', U.busy ? 'Đang gửi…' : 'Gửi và lấy số ngay']];
    if (S.conflicts.length) acts.push(['conf', U.showConf ? 'Ẩn xung đột' : `Xem ${S.conflicts.length} ô xung đột`]);
    if (S.phase === 'open') acts.push(['finish', 'Xong hiện trường']);
    acts.push(['home', 'Phiếu khác']);
    h += `<div class="row-actions">${acts.map(([a, t]) => `<button type="button" class="btn small${a === 'conf' ? ' primary' : ''}" data-fs="${a}"${U.busy && a === 'sync' ? ' disabled' : ''}>${esc(t)}</button>`).join('')}</div>`;
    if (S.conflicts.length && U.showConf) {
      h += '<p>Người khác đã nhập ô này trước bạn. Chọn số đúng cho từng ô:</p>';
      S.conflicts.forEach(c => {
        h += `<div class="callout warn"><div><b>${esc(keyLabel(c.k))}</b></div>`
          + `<div>Số của bạn: <b>${esc(showVal(c.k, c.val))}</b> · Trên CSDL: <b>${esc(showVal(c.k, c.cur))}</b>${c.by ? ` (${esc(c.by)}${c.at ? `, ${esc(hhmm(c.at))}` : ''})` : ''}</div>`
          + `<div class="row-actions"><button type="button" class="btn small" data-fs-keep="${esc(c.k)}">Giữ số của tôi</button><button type="button" class="btn small" data-fs-take="${esc(c.k)}">Lấy số trên CSDL</button></div></div>`;
      });
    }
    if (S.errors.length) h += `<p class="hint-text" data-notip>${S.errors.length} ô không gửi được: ${esc(S.errors.slice(0, 3).map(e => keyLabel(e.k)).join('; '))}${S.errors.length > 3 ? '…' : ''}</p>`;
    return h;
  }
  function updateBar() {
    const bar = document.querySelector('#main [data-fs-bar]');
    if (bar) { const h = barBody(); if (h) bar.innerHTML = h; else bar.remove(); }
  }
  // app gọi sau mỗi lần vẽ trang
  function afterRender(current, main) {
    if (current === 'home' || !active() || !main) return;
    if (main.querySelector('[data-fs-bar]')) return;
    const host = main.querySelector('.pdf-review-form') || main;
    host.insertAdjacentHTML('afterbegin', `<div class="callout" data-fs-bar data-notip>${barBody()}</div>`);
  }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-fs], [data-fs-open], [data-fs-keep], [data-fs-take]');
    if (!b) return;
    if (b.dataset.fsOpen) { openJob(b.dataset.fsOpen); return; }
    if (b.dataset.fsKeep || b.dataset.fsTake) {
      const S = active();
      if (!S) return;
      const k = b.dataset.fsKeep || b.dataset.fsTake;
      const x = FieldSync.resolve(S, k, b.dataset.fsKeep ? 'mine' : 'theirs', mkCid);
      save();
      if (x) applyToView([x]);
      if (!S.conflicts.length) U.showConf = false;
      updateBar();
      tick(true);
      return;
    }
    const a = b.dataset.fs;
    if (a === 'sync') tick(true);
    else if (a === 'conf') { U.showConf = !U.showConf; updateBar(); }
    else if (a === 'finish') finish();
    else if (a === 'home') { U.jobs = null; App.go('home'); }
    else if (a === 'jobs') { U.jobs = null; App.render(); }
  });

  window.FieldSyncUI = { jobsHTML, afterRender, changed, tick, get store() { return store; } };
})();
