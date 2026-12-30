// Trang CSDL (kết nối, đăng nhập, biên bản đã lưu, nhập Test report). Trang Xu hướng ở trend-ui.js.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => App.esc(s);
  const fmt = (x, d) => (x === null || x === undefined || x === '' ? '' : Common.fmt(Number(x), d));
  const ITEM = {
    IR: 'Điện trở cách điện', WTGD: 'tgδ & điện dung cuộn dây', DCR: 'Điện trở một chiều', RATIO: 'Tỷ số biến', BUSHING: 'Sứ đầu vào',
    BUSHING_AC: 'Thử AC sứ', NOLOAD: 'Không tải', MOISTURE: 'Độ ẩm cách điện cứng', OLTC: 'OLTC', BCT_IR: 'TI chân sứ – cách điện',
    BCT_RATIO: 'TI chân sứ – tỷ số', BCT_DCR: 'TI chân sứ – R một chiều', BCT_EXC: 'TI chân sứ – đặc tính V-A', VECTOR: 'Tổ đấu dây', VISUAL: 'Kiểm tra bên ngoài', BCT: 'TI chân sứ',
  };
  let sessions = null, sessErr = null, docs = {}, busy = false;

  // ------------------------------------------------------------------ trang CSDL
  function renderDb() {
    const c = DB.cfgGet();
    const st = App.state;
    let h = `<div class="panel-head ph"><span class="secno">DB</span><div class="ph-title"><h2>Cơ sở dữ liệu thí nghiệm</h2><span class="en">Supabase</span></div></div>`;
    if (c.fromSite) {
      h += `<h3>Kết nối</h3><div class="callout">Trang này đã được cấu hình sẵn kết nối tới <b>${esc(c.url)}</b>.</div>`;
    } else {
      // đã cấu hình: thu gọn (chỉ cần khi đổi máy chủ); chưa cấu hình: mở sẵn
      h += `<details class="db-conn"${DB.client ? '' : ' open'}><summary><h3>Kết nối</h3><span class="hint-text">${DB.client ? 'Đã cấu hình' : 'Chưa kết nối'}</span></summary><div class="fields">`;
      h += `<div class="field wide"><label for="dbUrl">Supabase URL</label><input id="dbUrl" value="${esc(c.url || '')}" placeholder="https://xxxx.supabase.co"></div>`;
      h += `<div class="field wide"><label for="dbKey">Anon (publishable) key</label><input id="dbKey" value="${esc(c.key || '')}" placeholder="eyJhbGciOi…"></div>`;
      h += `</div><div class="row-actions"><button class="btn" data-act="dbConnect">Kết nối</button><span class="hint-text">${DB.client ? 'Đã cấu hình kết nối.' : 'Chưa kết nối — app vẫn dùng được ở chế độ offline.'}</span></div></details>`;
    }
    if (DB.client && !DB.user) {
      h += `<h3>Tài khoản</h3><div class="callout">Đăng nhập để lưu biên bản, nhập Test report và xem xu hướng.
        <div class="row-actions"><button class="btn primary" data-auth="open">Đăng nhập</button><button class="btn" data-auth="signup">Tạo tài khoản</button></div></div>`;
    } else if (DB.user && DB.role === 'none') {
      h += `<h3>Tài khoản</h3><div class="callout warn">Tài khoản <b>${esc(DB.user.email)}</b> đang <b>chờ quản trị viên duyệt</b> — chưa xem được số liệu trong CSDL.
        Báo quản trị viên của đơn vị cấp quyền, sau đó tải lại trang. App vẫn dùng được ở chế độ offline (lập và xuất BBTN trên máy).</div>`;
      return `<section class="panel">${h}</section>`;
    } else if (DB.user && !DB.canEdit()) {
      h += `<div class="callout warn">Tài khoản <b>${esc(DB.user.email)}</b> đang ở quyền chỉ xem — xem được số liệu nhưng chưa lưu được. Đề nghị quản trị viên cấp quyền Nhập liệu.</div>`;
    }
    if (DB.user) {
      const saved = st.db && st.db.sessionId;
      h += `<h3>Biên bản đang mở</h3><div class="callout">${esc(st.v['meta.serial'] || 'Chưa có số chế tạo')} · ${esc(st.v['meta.date'] || '')} · ${esc(st.v['meta.reason'] || '')}
        — ${saved ? `đã lưu CSDL (id <code>${esc(st.db.sessionId.slice(0, 8))}</code>${st.db.savedAt ? ', ' + esc(new Date(st.db.savedAt).toLocaleString('vi-VN')) : ''})${FieldTrip.saveState(st) === 'dirty' ? ' — <b>có sửa chưa lưu</b>' : ''}` : 'chưa lưu CSDL'}
        <div class="hint-text gap-top">Gắn thiết bị vào ngăn lộ (áp dụng khi thiết bị chưa thuộc ngăn nào):</div><div id="bayPicker">${Catalog.bayPickerHTML()}</div>
        <div class="row-actions">
          <button class="btn primary" data-act="dbSave" ${DB.canEdit() ? '' : 'disabled'}>Lưu lên CSDL (bản nháp)</button>
          <button class="btn" data-act="dbSaveFinal" ${DB.canEdit() ? '' : 'disabled'}>Lưu & chốt (final)</button>
          ${saved ? `<button class="btn" data-act="dbSaveAsNew" ${DB.canEdit() ? '' : 'disabled'}>Lưu thành biên bản mới</button>` : ''}
        </div></div>`;
      // giao biên bản đang mở cho người nhập ở hiện trường: trang riêng ở bước Khởi tạo (js/ui/field-trip-ui.js)
      if (window.FieldTripUI && DB.canEdit()) h += '<div class="callout">Giao biên bản đang mở cho người nhập ở hiện trường: <button type="button" class="btn small" data-nav="fieldTrip">Lưu nháp & giao hiện trường' + Icons.svg('chevron-right') + '</button></div>';
      h += `<h3>Test report xuất xưởng</h3><div class="callout">Nạp số liệu xuất xưởng (<b>${esc(App.FXfile ? App.FXfile.data.fileName : '—')}</b>) vào CSDL làm lần thí nghiệm <b>FAT</b>
        cho ${App.FXfile ? App.FXfile.data.order.length : 0} máy (kèm sứ xuyên, BCT) — mốc khởi đầu để đánh giá xu hướng. Chạy lại sẽ cập nhật, không tạo trùng.
        Các máy được gắn vào ngăn lộ chọn ở mục “Biên bản đang mở” phía trên.
        <div class="row-actions"><button class="btn" data-act="dbImportFactory" ${DB.canEdit() ? '' : 'disabled'}>Nhập Test report vào CSDL</button></div></div>`;
      h += `<h3>Biên bản đã lưu</h3><div class="row-actions"><button class="btn small" data-act="dbRefresh">Tải lại danh sách</button></div><div id="dbSessions">${sessionsHTML()}</div>`;
    }
    return `<section class="panel">${h}</section>`;
  }

  // Lọc "Biên bản đã lưu" theo thiết bị: mặc định thiết bị của biên bản đang mở (theo phiên đã lưu hoặc số chế tạo,
  // không phân biệt khoảng trắng); chọn "Tất cả thiết bị" để xem hết. Mở biên bản máy khác → lọc lại theo máy đó.
  const EQ = { pick: null, forCur: '' };
  function eqChoices() {
    const by = new Map();
    (sessions || []).forEach(s => {
      if (!s.equipment_id || by.has(s.equipment_id)) return;
      by.set(s.equipment_id, { id: s.equipment_id, serial: s.serial_no || '', name: s.equipment_name || '', where: s.bay_code ? `${s.substation_name || ''} · ${s.bay_code}` : 'Chưa gắn ngăn', n: 0 });
    });
    (sessions || []).forEach(s => { const e = by.get(s.equipment_id); if (e) e.n++; });
    return [...by.values()].sort((a, b) => a.where.localeCompare(b.where, 'vi') || a.serial.localeCompare(b.serial, 'vi', { numeric: true }));
  }
  function curEqId() {
    const st = App.state, list = sessions || [];
    const id = st.db && st.db.equipmentId;
    if (id && list.some(s => s.equipment_id === id)) return id;
    const sn = st.v && st.v['meta.serial'];
    const hit = sn && list.find(s => Common.sameSerial(s.serial_no, sn));
    return hit ? hit.equipment_id : '';
  }
  function eqSelected() {
    const cur = curEqId();
    if (EQ.pick !== null && EQ.forCur !== cur) EQ.pick = null; // đã mở biên bản khác
    return EQ.pick === null ? cur : EQ.pick;
  }
  // Lọc theo trạm → ngăn lộ → thiết bị và ô tìm nhanh (số chế tạo, tên, trạm, ngăn, ngày, số biên bản, loại, lý do — gõ không dấu được)
  // showSup: hiện cả bản đã thay thế (status 'superseded') — mặc định ẩn
  const F = { sub: '', bay: '', q: '', showSup: false };
  const NO_BAY = '__none';
  const fold = x => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const bayKey = s => (s.bay_code ? `${s.substation_name || ''}|${s.bay_code}` : NO_BAY);
  const inLoc = s => (!F.sub || (s.substation_name || '') === F.sub) && (!F.bay || bayKey(s) === F.bay);
  function searchText(s) {
    return fold([s.serial_no, s.equipment_name, s.class_code, s.substation_name, s.bay_code, s.test_date, s.test_date && s.test_date.split('-').reverse().join('/'),
      s.report_no, s.reason, s.same_day_reason, Common.KIND_LABEL[s.kind] || s.kind, s.status === 'final' ? 'đã chốt' : s.status === 'superseded' ? 'đã thay thế' : 'nháp',
      s.source === 'factory_import' ? 'test report' : s.source === 'manual' ? 'bbtn cũ' : 'hiện trường'].join(' '));
  }
  // khớp chuỗi, hoặc khớp khi bỏ khoảng trắng / dấu câu (số chế tạo "2086480010" ≡ "208 648 0010")
  const hasText = (src, w) => { const c = w.replace(/[^a-z0-9]+/g, ''); return src.includes(w) || (!!c && src.replace(/[^a-z0-9]+/g, '').includes(c)); };
  function shownSessions() {
    const sel = eqSelected(), q = fold(F.q).trim().replace(/\s+/g, ' ');
    const base = (sessions || []).filter(s => inLoc(s) && (!sel || s.equipment_id === sel) && (F.showSup || s.status !== 'superseded'));
    if (!q) return base;
    // cả cụm từ khớp ở ít nhất một biên bản → chỉ lấy các biên bản khớp cụm ("tram thu b" không ra trạm A);
    // không thì từng từ đều phải có (thứ tự tùy ý)
    const texts = base.map(searchText), phrase = texts.map(t => hasText(t, q));
    if (phrase.some(Boolean)) return base.filter((_, i) => phrase[i]);
    const words = q.split(' ');
    return base.filter((_, i) => words.every(w => hasText(texts[i], w)));
  }
  function sessionsHTML() {
    if (!sessions) return States.loading('Đang tải danh sách biên bản…');
    if (sessErr) return States.error('Không tải được danh sách biên bản', sessErr, { retry: 'dbSessions' });
    if (!sessions.length) return States.empty('Chưa có biên bản nào trong CSDL. Biên bản đang mở lưu vào CSDL bằng nút Lưu ở trên sẽ hiện ở đây.');
    // thiết bị đang chọn nằm ngoài trạm / ngăn đã lọc → bỏ chọn thiết bị
    let sel = eqSelected();
    if (sel && !sessions.some(s => s.equipment_id === sel && inLoc(s))) { EQ.pick = ''; EQ.forCur = curEqId(); sel = ''; }
    const opt = (v, t, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(t)}</option>`;
    const count = list => list.length;
    const subs = [...new Set(sessions.map(s => s.substation_name || '').filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'));
    const subRows = sessions.filter(s => !F.sub || (s.substation_name || '') === F.sub);
    const bays = [...new Map(subRows.filter(s => s.bay_code).map(s => [bayKey(s), s])).values()]
      .sort((a, b) => (a.substation_name || '').localeCompare(b.substation_name || '', 'vi') || a.bay_code.localeCompare(b.bay_code, 'vi', { numeric: true }));
    const noBay = subRows.filter(s => !s.bay_code).length;
    const choices = eqChoices().filter(e => sessions.some(s => s.equipment_id === e.id && inLoc(s)));
    let h = '<div class="fields db-filters">';
    h += `<div class="field"><label for="dbSubSel">Trạm</label><select id="dbSubSel">${opt('', `Tất cả trạm (${count(sessions)})`, !F.sub)}`
      + subs.map(n => opt(n, `${n} (${count(sessions.filter(s => s.substation_name === n))})`, F.sub === n)).join('')
      + '</select></div>';
    h += `<div class="field"><label for="dbBaySel">Ngăn lộ</label><select id="dbBaySel">${opt('', `Tất cả ngăn (${count(subRows)})`, !F.bay)}`
      + bays.map(b => opt(bayKey(b), `${F.sub ? '' : `${b.substation_name || ''} · `}${b.bay_code} (${count(subRows.filter(s => bayKey(s) === bayKey(b)))})`, F.bay === bayKey(b))).join('')
      + (noBay ? opt(NO_BAY, `Chưa gắn ngăn (${noBay})`, F.bay === NO_BAY) : '') + '</select></div>';
    h += `<div class="field wide"><label for="dbEqSel">Thiết bị</label><select id="dbEqSel">${opt('', `Tất cả thiết bị (${choices.length})`, !sel)}`;
    const groups = [...new Set(choices.map(e => e.where))];
    h += groups.map(g => `<optgroup label="${esc(g)}">${choices.filter(e => e.where === g).map(e => opt(e.id, `${e.serial}${e.name ? ` — ${e.name}` : ''} (${e.n})${e.id === curEqId() ? ' · biên bản đang mở' : ''}`, e.id === sel)).join('')}</optgroup>`).join('');
    h += '</select></div>';
    h += `<div class="field wide"><label for="dbSessQ">Tìm nhanh</label><input id="dbSessQ" type="search" value="${esc(F.q)}" placeholder="Số chế tạo, tên thiết bị, ngày, số biên bản, lý do…" autocomplete="off"></div>`;
    const nSup = sessions.filter(s => s.status === 'superseded').length;
    if (nSup) h += `<div class="field"><label class="chk"><input id="dbShowSup" type="checkbox"${F.showSup ? ' checked' : ''}> Hiện bản đã thay thế (${nSup})</label></div>`;
    h += `</div>${F.sub || F.bay || sel || F.q ? '<div class="row-actions flush-top"><button class="btn small" data-act="dbFilterClear">Bỏ lọc</button></div>' : ''}`;
    return h + `<div id="dbSessList">${sessionsListHTML()}</div>`;
  }
  // ngày CSDL (yyyy-mm-dd) → dd/mm/yyyy như các trang khác
  const viDate = d => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? String(d).split('-').reverse().join('/') : String(d || ''));
  function sessionsListHTML() {
    const shown = shownSessions();
    const filtered = !!(F.sub || F.bay || eqSelected() || F.q);
    const total = sessions.filter(s => F.showSup || s.status !== 'superseded').length;
    let h = `<div class="hint-text">${filtered ? `Hiện ${shown.length}/${total} biên bản theo bộ lọc.` : `Hiện tất cả ${total} biên bản.`}</div>`;
    if (!shown.length) return h + '<div class="empty">Không có biên bản phù hợp bộ lọc.</div>';
    // cột "Lần": chỉ khi có lần thí nghiệm thứ 2+ trong ngày (kèm lý do)
    const seqCol = shown.some(s => (s.day_seq || 1) > 1);
    h += `<div class="table-scroll"><table class="ftable"><thead><tr><th>Ngày TN</th>${seqCol ? '<th>Lần</th>' : ''}<th>Loại</th><th>Thiết bị</th><th>Trạng thái</th><th>Số giá trị</th><th>Không đạt</th><th>Nguồn</th><th></th></tr></thead><tbody>`;
    shown.forEach(s => {
      const cur = App.state.db && App.state.db.sessionId === s.id, sup = s.status === 'superseded';
      const stBadge = sup ? '<span class="badge st-missing">Đã thay thế</span>' : `<span class="badge ${s.status === 'final' ? 'st-pass' : 'st-info'}">${s.status === 'final' ? 'Đã chốt' : 'Nháp'}</span>`;
      h += `<tr class="${s.n_fail && !sup ? 'st-fail' : ''}${sup ? ' sess-sup' : ''}"><td class="num">${esc(viDate(s.test_date))}${s.report_no ? `<div class="note">Số ${esc(s.report_no)}</div>` : ''}</td>`
        + (seqCol ? `<td>${(s.day_seq || 1) > 1 ? `<b>${s.day_seq}</b>${s.same_day_reason ? `<div class="note">${esc(s.same_day_reason)}</div>` : ''}` : '1'}</td>` : '') + `<td>${esc(Common.KIND_LABEL[s.kind] || s.kind)}</td>
        <td>${esc(s.serial_no)}${s.equipment_name ? `<div class="note">${esc(s.equipment_name)}</div>` : ''}${s.bay_code ? `<div class="note">${esc(s.substation_name || '')} · ${esc(s.bay_code)}</div>` : ''}</td>
        <td>${stBadge}${cur ? ' <span class="badge st-missing">đang mở</span>' : ''}${sup ? '<div class="note">Không tính trong xu hướng</div>' : ''}</td>
        <td class="num">${s.n_values}</td><td class="num">${s.n_fail || ''}</td><td>${s.source === 'factory_import' ? 'Test report' : s.source === 'manual' ? 'BBTN cũ' : 'Hiện trường'}</td>
        <td><div class="row-actions flush">
          ${s.has_form ? `<button class="btn small" data-act="dbOpen" data-id="${s.id}">Mở</button>` : ''}
          <button class="btn small" data-act="dbTrendOf" data-eq="${s.equipment_id}">Xu hướng</button>
          <details class="row-more"><summary class="btn small" aria-label="Thao tác khác: ${esc(s.serial_no)} ${esc(viDate(s.test_date))}" title="Thao tác khác">${Icons.svg('ellipsis')}</summary><div class="row-more-pop" role="group">
          ${s.has_form ? `<button class="btn small" data-act="dbReviewPdf" data-id="${s.id}">Mở cùng PDF</button><button class="btn small" data-act="dbExport" data-id="${s.id}">Xuất BBTN .docx</button>` : ''}
          <button class="btn small" data-act="dbDocs" data-id="${s.id}">Tài liệu</button>
          ${DB.canDeleteSession(s) ? `<button class="btn small danger" data-act="dbDelete" data-id="${s.id}">Xóa</button>` : ''}</div></details></div>
          ${docs[s.id] ? docsHTML(docs[s.id]) : ''}</td></tr>`;
    });
    return h + '</tbody></table></div>';
  }
  function docsHTML(list) {
    if (!list.length) return '<div class="note">Chưa có tài liệu.</div>';
    const label = { BBTN_DOCX: 'BBTN DOCX', BBTN_PDF: 'BBTN gốc (PDF)', FACTORY_REPORT: 'Test report' };
    return list.map(d => `<div class="note"><a href="#" data-dl="${esc(d.storage_path)}" data-name="${esc(d.file_name)}">${esc(d.file_name)}</a> · ${esc(label[d.kind] || d.kind)}</div>`).join('');
  }

  async function loadSessions() {
    sessErr = null;
    try { sessions = (await DB.listSessions()).map(s => Object.assign(s, { test_date: String(s.test_date).slice(0, 10) })); } catch (e) { sessions = []; sessErr = e; }
    const el = $('#dbSessions');
    if (el) el.innerHTML = sessionsHTML();
  }

  // ------------------------------------------------------------------ trang Xu hướng
  // Trang Xu hướng: js/ui/trend-ui.js (TrendUI)
  const renderTrend = () => TrendUI.render();

  async function afterRender(page) {
    TrendUI.afterRender(page);
    if (page === 'db' && DB.user && DB.role !== 'none' && !sessions && !busy) loadSessions();
    if (page === 'db' && DB.user) {
      await Catalog.load(false);
      const w = $('#bayPicker'); if (w) { w.innerHTML = Catalog.bayPickerHTML(); Catalog.bindBayPicker(); }
    }
  }

  // Chống bấm đúp: khóa mọi nút lưu biên bản (trang CSDL, thanh soát cạnh PDF) trong lúc chờ CSDL
  function lockSaveButtons(on) {
    document.querySelectorAll('[data-act^="dbSave"], [data-pdfsave], [data-act="impReviewDone"]').forEach(b => {
      if (on) { if (!b.disabled) { b.disabled = true; b.dataset.saveLock = '1'; } }
      else if (b.dataset.saveLock) { b.disabled = false; delete b.dataset.saveLock; }
    });
  }

  // ------------------------------------------------------------------ hành động
  async function action(act, btn) {
    if (act === 'dbFilterClear') { F.sub = ''; F.bay = ''; F.q = ''; EQ.pick = ''; EQ.forCur = curEqId(); redrawSessions(); return; }
    if (busy) return;
    if (/^dbSave/.test(act) && !DB.user) {
      if (DB.client) { Notify.show({ type: 'info', msg: 'Đăng nhập để lưu biên bản lên CSDL.' }); AuthUI.openDialog('signin'); }
      else { Notify.show({ type: 'info', msg: 'Nhập URL và key Supabase để kết nối CSDL trước.' }); App.go('db'); }
      return;
    }
    if (/^(dbSave|dbImport)/.test(act) && !DB.canEdit()) {
      Notify.show(DB.role === 'none'
        ? { type: 'info', title: 'Tài khoản chờ duyệt', msg: 'Quản trị viên chưa cấp quyền cho tài khoản này. Báo quản trị viên rồi tải lại trang.' }
        : { type: 'info', title: 'Tài khoản chỉ xem', msg: 'Bạn chưa lưu được lên CSDL. Đề nghị quản trị viên cấp quyền Nhập liệu.' });
      return;
    }
    busy = true; btn.disabled = true;
    try {
      if (act === 'dbConnect') {
        const bad = await DB.checkConfig($('#dbUrl').value, $('#dbKey').value);
        if (bad) throw new Error(bad);
        DB.connect($('#dbUrl').value, $('#dbKey').value);
        await AuthUI.init();
        sessions = null; TrendUI.invalidate(true); Catalog.reset();
        App.toast(DB.client ? 'Đã lưu cấu hình kết nối' : 'Thiếu URL hoặc key', !DB.client);
      } else if (act === 'dbGoCatalog') {
        busy = false; App.go('catalog'); return;
      } else if (act === 'dbSignOut') {
        busy = false; await AuthUI.signOut(); return;
      } else if (act === 'dbSave' || act === 'dbSaveFinal' || act === 'dbSaveAsNew') {
        const st = App.state, asNew = act === 'dbSaveAsNew';
        App.recompute();
        if (act === 'dbSaveFinal') {
          const chk = FinalCheck.review(st, App.res, App.schema), lines = FinalCheck.finalLines(chk);
          if (chk.needReason.length) {
            busy = false; App.go('summary');
            Notify.show({ type: 'warn', title: 'Chưa chốt', msg: `Ghi lý do cho hạng mục ghi tay Đạt trong khi đánh giá tự động Không đạt: ${chk.needReason.map(s => `${s.no}. ${s.title}`).join('; ')}.` });
            return;
          }
          if (lines.length && !(await AppDialog.confirm(`Biên bản còn điểm cần xem:\n${lines.map(x => `– ${x}`).join('\n')}\n\nVẫn chốt?`, { ok: 'Vẫn chốt', cancel: 'Quay lại soát', title: 'Soát trước khi chốt' }))) return;
        }
        const sig = FieldTrip.sig(st); // số tại lúc lưu; ô gõ thêm trong lúc chờ CSDL vẫn tính là chưa lưu
        const serial = String(st.v['meta.serial'] || '').trim(), date = Common.isoDate(st.v['meta.date']);
        // Lưu thành biên bản mới: đã có bản cùng ngày → bắt buộc chọn lần khác trong ngày (có lý do) hoặc thay thế bản cũ
        const existing = asNew && serial && date ? (await DB.findSessions(serial, date))[0] || null : null;
        // biên bản đang / đã nhập ở hiện trường: không lưu đè số hiện trường (lưu thành biên bản mới thì không đụng bản đó)
        if (!asNew && window.FieldTripUI) await FieldTripUI.beforeSave(st);
        const prevDb = st.db;
        lockSaveButtons(true);
        let r;
        try {
          r = await SaveConflictUI.save(opts => Records.saveField(st, App.res, App.schema, act === 'dbSaveFinal' ? 'final' : 'draft', opts),
            { serial, asNew, existing, reportNo: st.imported && st.imported.reportNo });
        } finally { lockSaveButtons(false); }
        if (!r) { App.toast('Chưa lưu biên bản (đã hủy).'); busy = false; return; }
        st.db = { sessionId: r.id, equipmentId: r.equipmentId, savedAt: new Date().toISOString(), status: r.status };
        st.sig = sig;
        if (prevDb && prevDb.sessionId === r.id && prevDb.fieldRev != null) { st.db.fieldRev = prevDb.fieldRev; st.db.fieldPhase = prevDb.fieldPhase || ''; }
        if (window.FieldTripUI) FieldTripUI.reset();
        // file đính kèm (báo cáo SFRA) lên Storage để mở biên bản trên máy khác vẫn có phụ lục
        try { await AppendixUI.afterDbSave(st); } catch (err) { App.toast('Đã lưu biên bản nhưng chưa lưu được file phụ lục SFRA: ' + err.message, true); }
        Catalog.reset();
        App.persist(); sessions = null; TrendUI.invalidate();
        App.toast(`${SaveConflictUI.doneText(r)}: ${r.n} giá trị đo`);
      } else if (act === 'dbImportFactory') {
        const FX = App.FXfile;
        if (!FX) throw new Error('Chưa nạp file số liệu xuất xưởng (.xlsx) — nạp ở mục 0');
        // file gốc đang dùng (nhúng hoặc nạp trên máy) lưu kèm số liệu
        const cur = (App.factories || []).find(x => x.api === FX);
        const blob = cur ? App.factoryBlob(cur.name) : null;
        const out = await Records.importFactory(App.state, FX, blob, App.state.cfg.bayId || null);
        Catalog.reset();
        sessions = null; TrendUI.invalidate(true);
        App.toast(`Đã nhập Test report: ${out.map(o => `${o.serial} (${o.n} giá trị)`).join(', ')}`);
      } else if (act === 'dbRefresh') {
        sessions = null;
      } else if (act === 'dbReviewPdf') {
        if (!(await App.confirmReplace('Mở cùng PDF', 'Mở biên bản'))) return;
        const row = await DB.loadSession(btn.dataset.id);
        if (!row.app_state) throw new Error('Biên bản này không có dữ liệu biểu mẫu để mở lại');
        const files = await DB.listDocs(row.id);
        const source = files.find(d => d.kind === 'BBTN_PDF');
        if (!source) throw new Error('Phiên này chưa lưu PDF BBTN gốc. Mở “Tài liệu” để kiểm tra tệp đã đính kèm.');
        const blob = await DB.downloadDoc(source.storage_path);
        App.openState(row.app_state, FieldTrip.dbOf(row), {
          blob, fileName: source.file_name, returnTo: 'db',
        });
        try { await AppendixUI.ensureFiles(App.state); } catch (err) { App.toast('Không tải được file phụ lục SFRA từ CSDL: ' + err.message, true); }
        App.toast('Đã mở biểu mẫu cạnh PDF gốc');
        busy = false; return;
      } else if (act === 'dbOpen' || act === 'dbExport') {
        // sessOpen đã hỏi trước khi gọi sang đây
        if (btn.dataset.act !== 'sessOpen' && !(await App.confirmReplace(act === 'dbExport' ? 'Xuất BBTN' : 'Mở biên bản', 'Mở biên bản'))) return;
        const row = await DB.loadSession(btn.dataset.id);
        if (!row.app_state) throw new Error('Biên bản này không có dữ liệu biểu mẫu (nhập từ Test report)');
        App.openState(row.app_state, FieldTrip.dbOf(row));
        try { await AppendixUI.ensureFiles(App.state); } catch (err) { App.toast('Không tải được file phụ lục SFRA từ CSDL: ' + err.message, true); }
        if (act === 'dbExport') await App.exportDocx(); else App.toast('Đã mở biên bản ' + row.test_date);
        busy = false; return;
      } else if (act === 'dbDocs') {
        docs[btn.dataset.id] = await DB.listDocs(btn.dataset.id);
      } else if (act === 'dbDelete') {
        if (!(await AppDialog.confirm('Xóa biên bản này và toàn bộ số liệu đo khỏi CSDL? Không thể hoàn tác.', { ok: 'Xóa biên bản', danger: true }))) { busy = false; btn.disabled = false; return; }
        const del = await DB.deleteSession(btn.dataset.id);
        if (!del.length) throw new Error('Không có quyền xóa (chỉ admin, hoặc editor xóa bản nháp do mình tạo)');
        if (App.state.db && App.state.db.sessionId === btn.dataset.id) { App.state.db = null; App.persist(); }
        sessions = null; TrendUI.invalidate();
        App.toast('Đã xóa biên bản');
      } else if (act === 'dbTrendOf') {
        busy = false; TrendUI.openEquipment(btn.dataset.eq); return;
      } else if (act === 'dbTrendBack') {
        busy = false; TrendUI.goBack(); return;
      } else if (act === 'dbSeries') {
        busy = false; TrendUI.pick(btn.dataset.key); return;
      }
      busy = false; // cho phép afterRender tải lại danh sách
      App.render();
    } catch (e) {
      console.error(e);
      App.toast('Lỗi: ' + e.message, true);
    } finally { busy = false; if (btn.isConnected) btn.disabled = false; }
  }

  // Lọc "Biên bản đã lưu": trạm → ngăn → thiết bị (vẽ lại cả bộ lọc vì danh sách lựa chọn đổi theo)
  const redrawSessions = () => { const el = $('#dbSessions'); if (el) el.innerHTML = sessionsHTML(); };
  document.addEventListener('change', e => {
    const id = e.target && e.target.id;
    if (id === 'dbSubSel') { F.sub = e.target.value; F.bay = ''; EQ.pick = ''; EQ.forCur = curEqId(); redrawSessions(); }
    else if (id === 'dbBaySel') { F.bay = e.target.value; EQ.pick = ''; EQ.forCur = curEqId(); redrawSessions(); }
    else if (id === 'dbEqSel') { EQ.pick = e.target.value; EQ.forCur = curEqId(); redrawSessions(); }
    else if (id === 'dbShowSup') { F.showSup = e.target.checked; redrawSessions(); }
  });
  // Tìm nhanh: lọc ngay khi gõ, chỉ vẽ lại bảng (giữ con trỏ trong ô tìm)
  document.addEventListener('input', e => {
    if (!e.target || e.target.id !== 'dbSessQ') return;
    F.q = e.target.value;
    const el = $('#dbSessList'); if (el) el.innerHTML = sessionsListHTML();
    const bar = $('#dbSessions .db-filters + .row-actions');
    if (!!bar !== !!(F.sub || F.bay || eqSelected() || F.q)) { const pos = e.target.selectionStart; redrawSessions(); const q = $('#dbSessQ'); if (q) { q.focus(); q.setSelectionRange(pos, pos); } }
  });
  // Tải tài liệu từ Storage
  document.addEventListener('click', async e => {
    const a = e.target.closest('a[data-dl]');
    if (!a) return;
    e.preventDefault();
    try { App.download(await DB.downloadDoc(a.dataset.dl), a.dataset.name); } catch (err) { App.toast('Lỗi tải tài liệu: ' + err.message, true); }
  });

  function reset() { sessions = null; sessErr = null; docs = {}; TrendUI.reset(); }
  States.onRetry('dbSessions', () => { sessions = null; const el = $('#dbSessions'); if (el) el.innerHTML = sessionsHTML(); return loadSessions(); });
  // Mở trang Xu hướng cho chuỗi số liệu của một ô (icon xu hướng tại ô): target { item, param, config, tap, serial_no, phase }
  const openSeries = (target, back, current) => TrendUI.openSeries(target, back, current);

  window.DbUI = { renderDb, renderTrend, afterRender, action, reset, ITEM, openSeries, lockSaveButtons };
})();
