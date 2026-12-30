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
  // Trình duyệt không cho ghi (đầy bộ nhớ, chế độ riêng tư): báo ngay — số chỉ còn trong tab đang mở, đóng tab là mất
  let saveFailed = false;
  const save = () => {
    const ok = LocalStore.setJSON(LS, store);
    if (!ok && !saveFailed) Notify.show({ type: 'error', title: 'Máy không lưu được số chờ gửi', msg: 'Bộ nhớ trình duyệt đầy hoặc bị chặn. Đừng đóng trang cho tới khi thanh trạng thái báo “Đã gửi hết”.', timeout: 0 });
    saveFailed = !ok;
  };
  let seq = 0;
  const mkCid = () => `${store.dev}-${Date.now().toString(36)}-${(++seq).toString(36)}`;

  const U = { jobs: null, jobsErr: '', loadingJobs: false, busy: false, net: '', pulledAt: 0, got: 0, gotBy: '', showConf: false, pendingRender: false, pendingSchema: false };

  const canField = () => !!(window.DB && DB.user && ['field', 'editor', 'admin'].includes(DB.role));
  const activeId = () => { const db = App.state && App.state.db; return (db && db.field && db.sessionId) || ''; };
  const active = () => store.s[activeId()] || null;
  const hhmm = t => { const d = new Date(t); return isNaN(d) ? '' : d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }); };

  // ---------------------------------------------------------------- hàng chờ
  // Biên bản trên máy → ô khác lần trước vào hàng chờ. Ô có khóa CSDL không nhận: ghi lỗi một lần, không gửi.
  let replacing = false; // đang thay biên bản bằng bản lấy từ CSDL: base đã mới, biên bản còn cũ → không so
  function capture() {
    const S = active();
    if (!S || replacing) return;
    const held = Object.keys(S.hold || {}).length, d = FieldSync.capture(S, FieldSync.snapshot(App.state));
    if (!d.edits.length && !d.bad.length) { if (held !== Object.keys(S.hold).length) save(); return; }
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
    // đã mở biên bản khác trong lúc chờ mạng: bỏ kết quả (rev giữ nguyên, lần sau lấy lại) — không ghi số phiếu này vào biên bản kia
    if (active() !== S) return;
    capture(); // ô vừa gõ trong lúc chờ mạng: vào hàng chờ trước khi ghi số người khác
    const wasLocked = locked(), r = FieldSync.afterPull(S, res);
    if (locked() !== wasLocked) U.pendingRender = true; // văn phòng / người khác báo xong, mở lại: vẽ lại để khóa / mở ô nhập
    U.pulledAt = Date.now();
    U.got = 0;
    if (r.full && r.state) {
      // văn phòng mở lại (hoặc máy quá cũ): nạp lại cả biên bản, giữ trang đang xem
      const page = App.currentSection();
      replacing = true;
      try { App.openState(r.state, Object.assign({}, App.state.db, { fieldRev: S.rev })); } finally { replacing = false; }
      FieldSync.rebase(S, FieldSync.snapshot(App.state));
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

  function rebuild() { const s = U.pendingSchema; U.pendingSchema = false; App.rebuild(s); }
  // Ghi ô người khác nhập vào biên bản đang mở. Đang gõ ở một ô: không vẽ lại trang (giữ bàn phím), chỉ thay giá trị các ô khác.
  function applyToView(list) {
    const st = App.state, ae = document.activeElement;
    const typing = !!(ae && ae.closest && ae.closest('#main') && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName));
    const skipChanged = list.some(x => !x.k.startsWith('v:'));
    // cấu hình thiết bị đổi (cuộn đặt OLTC, số cuộn…): dựng lại biểu mẫu
    if (list.some(x => x.k.startsWith('cfg:'))) U.pendingSchema = true;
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
    if (!typing) { rebuild(); return; }
    App.recompute();
    if (window.FieldUI) FieldUI.refresh();
    App.persist();
    if (skipChanged) U.pendingRender = true;
  }

  // ---------------------------------------------------------------- vòng gửi / lấy số
  async function tick(force) {
    if (U.busy || !window.DB || !DB.user) return;
    const hasWork = Object.values(store.s).some(S => S && ((S.queue.length && !S.stop) || (S.files || []).length));
    if (!activeId() && !hasWork) return;
    if (!force && document.visibilityState === 'hidden') return;
    if (navigator.onLine === false) { U.net = 'Mất sóng: số vẫn lưu trên máy, có sóng lại sẽ tự gửi.'; updateBar(); return; }
    U.busy = true; updateBar();
    try {
      await pushAll();
      await pushFilesAll();
      if (activeId()) await pull();
      U.net = '';
    } catch (e) {
      U.net = /fetch|network|Failed|timeout/i.test(e.message || '') ? 'Mất sóng: số vẫn lưu trên máy, có sóng lại sẽ tự gửi.' : (e.message || 'Lỗi khi gửi số');
    } finally {
      U.busy = false;
      if (U.pendingRender && !isTyping()) { U.pendingRender = false; rebuild(); }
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

  // ---------------------------------------------------------------- ảnh / file từ hiện trường
  // Chọn file → (ảnh: thu nhỏ cạnh dài 2000 px, JPEG) → giữ trong kho file của trình duyệt (IndexedDB) → gửi khi có sóng.
  const MAX_FILE = 25 * 1024 * 1024;
  async function shrink(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 600 * 1024 || !window.createImageBitmap) return file;
    try {
      const bmp = await createImageBitmap(file), k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.82));
      if (!blob || blob.size >= file.size) return file;
      return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
    } catch (e) { return file; }
  }
  async function addFiles(list) {
    const S = active();
    if (!S || !list || !list.length) return;
    S.files = S.files || [];
    const eq = (App.state.db && App.state.db.equipmentId) || null; // lúc gửi có thể đang mở biên bản khác
    let n = 0;
    for (const raw of Array.from(list)) {
      if (raw.size > MAX_FILE) { App.toast(`${raw.name}: lớn hơn 25 MB, không gửi.`, 'warn'); continue; }
      const f = await shrink(raw), id = mkCid();
      try { await FileStore.put('fsync-' + id, { name: f.name, type: f.type, bytes: await f.arrayBuffer() }); }
      catch (e) { App.toast(`Không giữ được ${raw.name} trên máy: ${e.message}`, true); continue; }
      S.files.push({ id, name: f.name, type: f.type || '', size: f.size, kind: FieldSync.fileKind(f.type), path: FieldSync.filePath(S.sid, f.name, new Date(), id), eq, err: '' });
      n++;
    }
    save(); updateBar();
    if (n) { App.toast(`Đã giữ ${n} ảnh / file trên máy, đang gửi…`); tick(true); }
  }
  async function pushFiles(sid) {
    const S = store.s[sid];
    if (!S || !(S.files || []).length) return;
    const curEq = (App.state.db && App.state.db.sessionId === sid && App.state.db.equipmentId) || null;
    for (const f of S.files.slice()) {
      const rec = await FileStore.get('fsync-' + f.id);
      if (!rec) { S.files = S.files.filter(x => x !== f); save(); continue; }
      try {
        await DB.fieldUpload(sid, f.eq || curEq, f.path, f.name, f.kind, new Blob([rec.bytes], { type: rec.type || f.type || 'application/octet-stream' }));
      } catch (e) {
        if (/fetch|network|Failed|timeout/i.test(e.message || '')) throw e;
        f.err = e.message || 'Không gửi được'; save(); continue;
      }
      S.files = S.files.filter(x => x !== f);
      S.sentFiles = (S.sentFiles || 0) + 1;
      save();
      try { await FileStore.del('fsync-' + f.id); } catch (e) { /* còn bản trong kho: lần sau không thấy trong danh sách, bỏ qua */ }
    }
  }
  async function pushFilesAll() {
    for (const sid of Object.keys(store.s)) await pushFiles(sid);
  }
  async function dropFile(id) {
    const S = active();
    if (!S) return;
    const f = (S.files || []).find(x => x.id === id);
    if (!f || !(await AppDialog.confirm(`Bỏ ${f.name}? File chưa gửi lên CSDL sẽ bị xóa khỏi máy.`, { ok: 'Bỏ file', danger: true }))) return;
    S.files = S.files.filter(x => x !== f); save();
    try { await FileStore.del('fsync-' + id); } catch (e) { /* không sao */ }
    updateBar();
  }
  // ô chọn file nằm ngoài vùng trang (thanh trạng thái vẽ lại khi gửi / lấy số; đang chụp ảnh lâu cũng không mất)
  function pick(kind) {
    let inp = document.querySelector(`body > input[data-fs-file="${kind}"]`);
    if (!inp) {
      inp = document.createElement('input');
      inp.type = 'file'; inp.multiple = true; inp.hidden = true; inp.dataset.fsFile = kind;
      if (kind === 'photo') { inp.accept = 'image/*'; inp.setAttribute('capture', 'environment'); }
      inp.addEventListener('change', () => { addFiles(inp.files).finally(() => { inp.value = ''; }); });
      document.body.appendChild(inp);
    }
    inp.click();
  }

  // ---------------------------------------------------------------- phiếu được giao (trang chính)
  async function loadJobs() {
    if (U.loadingJobs) return;
    U.loadingJobs = true;
    try { U.jobs = await DB.fieldJobs(DB.canEdit()); U.jobsErr = ''; } catch (e) { U.jobs = []; U.jobsErr = e.message; }
    U.loadingJobs = false;
    if (App.currentSection() === 'home') App.render();
  }

  function jobsHTML() {
    if (!canField()) return '';
    if (U.jobs === null) { loadJobs(); return ''; }
    const office = DB.canEdit();
    if (!U.jobs.length && !U.jobsErr && office) return '';
    let h = `<div class="callout" data-notip data-fs-jobs><h3>${office ? 'Biên bản đang ở hiện trường' : 'Phiếu hiện trường được giao'}</h3>`;
    if (U.jobsErr) h += `<div class="callout warn">${esc(U.jobsErr)}</div>`;
    else if (!U.jobs.length) h += '<p>Chưa có biên bản nào được giao cho bạn. Văn phòng lập biên bản, lưu lên CSDL rồi giao ở trang CSDL.</p>';
    U.jobs.forEach(j => {
      const S = store.s[j.id], wait = S ? S.queue.length + S.conflicts.length : 0, files = S ? (S.files || []).length : 0, cur = activeId() === j.id;
      // máy tạo trước chưa có số chế tạo (TAM-…): hiện tên máy, không hiện số tạm
      const dev = Common.isTempSerial(j.serial_no) ? `${j.name || j.class_code || ''} (chưa có số chế tạo)` : [j.class_code, j.serial_no].filter(Boolean).join(' ');
      const title = [j.substation, j.bay, dev].filter(Boolean).join(' · ') || 'Biên bản';
      const when = j.updated_at ? new Date(j.updated_at) : null;
      const meta = [`${Number(j.rev) || 0} lượt nhập`, when && !isNaN(when) ? `cập nhật ${when.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : '',
        j.assignees && j.assignees.length ? j.assignees.join(', ') : 'chưa giao người'].filter(Boolean).join(' · ');
      h += '<div class="fs-job">'
        + (office ? `<div><b>${esc(title)}</b></div>` : `<button type="button" class="btn${cur ? ' primary' : ''}" data-fs-open="${esc(j.id)}">${cur ? 'Đang mở: ' : ''}${esc(title)}</button>`)
        + `<div class="row-actions"><span class="badge ${PHASE_BADGE[j.phase] || 'st-none'}">${esc(FieldTrip.phaseText(j.phase))}</span>`
        + (wait ? `<span class="badge st-warn">${wait} ô chưa gửi</span>` : '') + (files ? `<span class="badge st-warn">${files} file chưa gửi</span>` : '')
        + `<span>${esc(meta)}</span></div>`
        + (office ? `<div class="row-actions"><button type="button" class="btn small" data-act="sessOpen" data-id="${esc(j.id)}" data-label="${esc(title)}">Mở xem ở văn phòng</button>`
          + `<button type="button" class="btn small${cur ? ' primary' : ''}" data-fs-open="${esc(j.id)}">${cur ? 'Đang nhập như hiện trường' : 'Nhập như hiện trường'}</button></div>` : '')
        + '</div>';
    });
    h += '<div class="row-actions"><button type="button" class="btn small" data-fs="jobs">Tải lại danh sách</button></div></div>';
    return h;
  }

  async function openJob(id) {
    if (activeId() === id) { App.go('field'); return; }
    const job = (U.jobs || []).find(j => j.id === id) || {};
    if (!(await App.confirmReplace('Mở phiếu hiện trường', 'Mở phiếu'))) return;
    let res;
    try { res = await DB.fieldPull(id, 0); } catch (e) { App.toast('Không mở được phiếu: ' + e.message, true); return; }
    if (!res || res.ok === false) { App.toast((res && res.message) || 'Không mở được phiếu', true); return; }
    capture(); // số vừa gõ ở phiếu đang mở: vào hàng chờ trước khi thay biên bản
    let S = store.s[id], state;
    if (S && (S.queue.length || S.conflicts.length || Object.keys(S.hold || {}).length)) state = FieldSync.afterPull(S, res).state; // số chưa gửi của lần trước giữ nguyên
    else { S = store.s[id] = FieldSync.create(id, res.rev, res.app_state); S.phase = res.phase; S.status = res.status; S.cfg = !!res.cfg; state = res.app_state; }
    App.openState(state, { sessionId: id, equipmentId: job.equipment_id || null, savedAt: res.updated_at || null, fieldRev: S.rev, field: true });
    // mốc so sánh = biên bản app vừa nạp (app có thể chuẩn hóa vài ô khi mở: không coi là ô sửa); số chưa gửi đã nằm trong đó
    FieldSync.rebase(S, FieldSync.snapshot(App.state));
    U.pulledAt = Date.now(); U.got = 0;
    save();
    App.go('field');
    App.toast(`Đã mở ${[job.substation, job.bay, job.serial_no].filter(Boolean).join(' · ') || 'phiếu hiện trường'}. Số nhập được gửi từng ô.`);
  }

  // Gom ô vừa gõ, chờ lượt gửi đang chạy (nếu có) rồi gửi hết
  async function sendAll() {
    capture();
    for (let i = 0; U.busy && i < 100; i++) await new Promise(r => setTimeout(r, 150));
    await tick(true);
  }
  async function finish() {
    const S = active();
    if (!S) return;
    await sendAll();
    if (active() !== S) return;
    const why = FieldSync.finishBlock(S);
    if (why) { App.toast(why, 'warn'); return; }
    const held = Object.keys(S.hold || {});
    if (held.length) App.toast(`Văn phòng cần chọn lại cấu hình: ${held.map(keyLabel).join('; ')}`, 'warn');
    App.recompute();
    const lines = FinalCheck.fieldLines(FinalCheck.review(App.state, App.res, App.schema));
    const ok = await AppDialog.confirm(`${lines.length ? `Còn điểm cần xem:\n${lines.map(x => `– ${x}`).join('\n')}\n\n` : ''}Báo xong hiện trường? Văn phòng sẽ lấy số về để soát và lưu. Sau khi báo xong, muốn nhập thêm phải nhờ văn phòng mở lại.`, { ok: 'Báo xong', title: 'Xong hiện trường' });
    if (!ok || active() !== S) return;
    // trong lúc hỏi có thể có số mới (gõ dở, người khác gửi): gửi nốt, còn vướng thì không báo xong
    await sendAll();
    const late = active() === S ? FieldSync.finishBlock(S) : 'Đã mở biên bản khác, chưa báo xong.';
    if (late) { App.toast(late, 'warn'); return; }
    try {
      const r = await DB.fieldSetPhase(S.sid, 'done');
      if (r && r.ok === false) { App.toast(r.message || 'Không báo xong được', true); return; }
      S.phase = 'done'; save();
      U.jobs = null;
      App.toast('Đã báo xong hiện trường.');
      App.render();
    } catch (e) { App.toast('Không báo xong được: ' + e.message, true); }
  }

  // ---------------------------------------------------------------- thanh trạng thái (đầu mỗi trang của biên bản)
  function keyLabel(k) {
    const name = k.slice(k.indexOf(':') + 1);
    if (k.startsWith('skip:')) { const s = App.schema.sections.find(x => x.id === name); return `Hạng mục ${s ? `${s.no}. ${s.title}` : name} (thực hiện / không)`; }
    if (k.startsWith('cfg:')) { const f = cfgField(name); return `Cấu hình: ${f ? f.label : name}`; }
    try { return App.cellLabel(name) || name; } catch (e) { return name; }
  }
  function cfgField(name) {
    let f = null;
    try { Common.eachField(App.schema, x => { if (x.cfg === name) f = x; }); } catch (e) { f = null; }
    return f;
  }
  // giá trị cấu hình (JSON) → chữ của ô chọn, hoặc nội dung gọn
  function cfgText(k, v) {
    let x; try { x = JSON.parse(v); } catch (e) { x = v; }
    const f = cfgField(k.slice(4)), o = f && Array.isArray(f.options) && f.options.find(y => (Array.isArray(y) ? y[0] : y) === x);
    if (o) return Array.isArray(o) ? o[1] : String(o);
    if (x && typeof x === 'object') return (Array.isArray(x) ? x : Object.entries(x).map(([a, b]) => `${a}: ${b && typeof b === 'object' ? '…' : b}`)).join(', ');
    return x === '' || x === undefined ? '(trống)' : String(x);
  }
  const showVal = (k, v) => (k.startsWith('cfg:') && v !== '' ? cfgText(k, v) : k.startsWith('skip:') ? (v ? 'không thực hiện' : 'thực hiện') : (v === '' ? '(trống)' : v));

  function barBody() {
    const S = active();
    if (!S) return '';
    const st = FieldSync.state(S);
    let badge;
    if (st === 'stop') badge = `<span class="badge st-fail">${esc(S.stop.message)}</span>${S.queue.length ? `<span class="badge st-warn">${S.queue.length} ô giữ trên máy, chưa gửi</span>` : ''}`;
    else if (st === 'conflict') badge = `<span class="badge st-fail">${S.conflicts.length} ô xung đột</span>`;
    else if (st === 'pending') badge = `<span class="badge st-warn">${U.busy ? 'Đang gửi' : 'Chờ gửi'} ${S.queue.length} ô</span>`;
    else if ((S.files || []).length) badge = `<span class="badge st-warn">Số đã gửi hết, chờ gửi ${S.files.length} ảnh / file</span>`;
    else badge = '<span class="badge st-pass">Đã gửi hết</span>';
    const phase = S.phase && S.phase !== 'open' ? ` <span class="badge ${PHASE_BADGE[S.phase] || 'st-none'}">${esc(FieldTrip.phaseText(S.phase))}</span>` : '';
    let h = `<div class="row-actions"><b>Phiếu hiện trường</b>${badge}${phase}<span>phiên bản ${S.rev}${U.pulledAt ? ` · lấy số ${hhmm(U.pulledAt)}` : ''}</span></div>`;
    if (U.net) h += `<div class="callout warn">${esc(U.net)}</div>`;
    const held = Object.keys(S.hold || {});
    if (held.length) h += `<div class="callout warn">Cấu hình đổi trên máy này chưa gửi được (CSDL chưa cập nhật): ${esc(held.map(keyLabel).join('; '))}. Báo văn phòng chọn cùng cấu hình.</div>`;
    if (U.got) h += `<p>Vừa nhận ${U.got} ô ${U.gotBy ? `của ${esc(U.gotBy)}` : 'của người khác'}.</p>`;
    const acts = [['sync', U.busy ? 'Đang gửi…' : 'Gửi và lấy số ngay']];
    if (S.conflicts.length) acts.push(['conf', U.showConf ? 'Ẩn xung đột' : `Xem ${S.conflicts.length} ô xung đột`]);
    if (S.phase === 'open') acts.push(['photo', 'Chụp ảnh'], ['file', 'Gửi file máy đo / ảnh'], ['finish', 'Xong hiện trường']);
    acts.push(['home', 'Phiếu khác']);
    h += `<div class="row-actions">${acts.map(([a, t]) => `<button type="button" class="btn small${a === 'conf' ? ' primary' : ''}" data-fs="${a}"${U.busy && a === 'sync' ? ' disabled' : ''}>${esc(t)}</button>`).join('')}</div>`;
    const fl = S.files || [];
    {
      if (S.sentFiles) h += `<p>Đã gửi ${S.sentFiles} ảnh / file.</p>`;
      fl.filter(f => f.err).forEach(f => {
        h += `<div class="callout warn"><div><b>${esc(f.name)}</b>: ${esc(f.err)}</div><div class="row-actions"><button type="button" class="btn small" data-fs-drop="${esc(f.id)}">Bỏ file này</button></div></div>`;
      });
    }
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
  // Người hiện trường không nhập thêm được khi đã báo xong (văn phòng vẫn nhập được) hoặc biên bản đã chốt → lý do, '' = nhập được
  function locked() {
    const S = active();
    if (!S) return '';
    if (S.status && S.status !== 'draft') return 'Biên bản đã chốt: không nhập thêm.';
    if (S.phase && S.phase !== 'open' && !DB.canEdit()) return 'Đã báo xong hiện trường: nhờ văn phòng mở lại để nhập thêm.';
    return '';
  }
  // app gọi sau mỗi lần vẽ trang
  function afterRender(current, main) {
    if (current !== 'home' && main && locked()) {
      main.querySelectorAll('[data-k], [data-g], [data-cfg], [data-skipsec], [data-hk], [data-lbl], [data-fxo], [data-sumev], [data-sumtick], [data-sumwhy]').forEach(el => { if ('disabled' in el) el.disabled = true; });
    }
    if (current === 'home' || !active() || !main) return;
    if (main.querySelector('[data-fs-bar]')) return;
    const host = main.querySelector('.pdf-review-form') || main;
    host.insertAdjacentHTML('afterbegin', `<div class="callout" data-fs-bar data-notip>${barBody()}</div>`);
  }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-fs], [data-fs-open], [data-fs-keep], [data-fs-take], [data-fs-drop]');
    if (!b) return;
    if (b.dataset.fsDrop) { dropFile(b.dataset.fsDrop); return; }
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
    else if (a === 'photo' || a === 'file') pick(a === 'photo' ? 'photo' : 'any');
    else if (a === 'home') { U.jobs = null; App.go('home'); }
    else if (a === 'jobs') { U.jobs = null; App.render(); }
  });

  const resetJobs = () => { U.jobs = null; };
  window.FieldSyncUI = { locked, jobsHTML, afterRender, changed, capture, tick, resetJobs, get store() { return store; } };
})();
