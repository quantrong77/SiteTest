// Mã QR thiết bị (X41): trang "Hồ sơ thiết bị" mở khi quét tem (?tb=<id>) và trang "In tem mã QR" (tờ A4 dán tem 3 × 3 cm).
// Hồ sơ: thông tin, tình trạng kỹ thuật theo lần thí nghiệm gần nhất (Đạt / Cần xem xét / Không đạt), thông số định mức,
// lịch sử thí nghiệm (mở biên bản), xu hướng, tài liệu, lập biên bản mới. Hồ sơ đã xem lưu trên máy để xem lại khi mất sóng.
// Quy tắc thuần ở js/domain/equipment-label.js; CSDL: DB.equipmentById / equipmentSessions / sessionFindings / equipmentDocs.
(function () {
  'use strict';
  const esc = s => App.esc(s);
  const L = () => window.EquipLabel;
  const LS_PENDING = 'bbtn-mba.qrPending';
  const LS_CACHE = 'bbtn-mba.eqProfiles';
  const CACHE_MAX = 30;

  /** @type {{ id: string, eq: any, sessions: any[]|null, findings: any[]|null, docs: any[]|null, err: any, loading: boolean, loadedFor: string, cachedAt: string, q: string, all: any[]|null, allErr: any }} */
  const S = { id: '', eq: null, sessions: null, findings: null, docs: null, err: null, loading: false, loadedFor: '', cachedAt: '', q: '', all: null, allErr: null };
  /** Trang in tem: lọc theo trạm / ngăn, chọn từng thiết bị */
  const P = { sub: '', bay: '', off: new Set(), cut: true };

  // ---------------------------------------------------------------- đường dẫn quét mã
  // Mở trang bằng ?tb=<id>: nhớ id (đăng nhập xong vẫn mở đúng thiết bị), bỏ tham số khỏi thanh địa chỉ
  (function capture() {
    const id = L() ? L().parseId(location.search) : '';
    if (!id) return;
    LocalStore.set(LS_PENDING, id);
    try {
      const p = new URLSearchParams(location.search); p.delete(L().PARAM);
      const qs = p.toString();
      history.replaceState(history.state, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    } catch (e) { /* trình duyệt chặn: giữ nguyên địa chỉ */ }
  })();

  /** Gọi sau khi app khởi động: có id chờ mở → vào trang Hồ sơ thiết bị @returns {boolean} */
  function boot() {
    const id = LocalStore.get(LS_PENDING);
    if (!id) return false;
    LocalStore.remove(LS_PENDING);
    open(id);
    return true;
  }
  function open(id) {
    if (id !== S.id) { S.id = id; S.loadedFor = ''; S.eq = null; S.sessions = null; S.findings = null; S.docs = null; S.err = null; S.cachedAt = ''; }
    App.go('equipment');
  }
  const loggedIn = () => !!(window.DB && DB.user);
  const baseUrl = () => location.origin + location.pathname;

  // ---------------------------------------------------------------- lưu trên máy (xem lại khi mất sóng)
  function cacheAll() { const o = LocalStore.getJSON(LS_CACHE, {}); return o && typeof o === 'object' ? o : {}; }
  function cachePut(id, data) {
    const all = cacheAll();
    all[id] = Object.assign({ at: new Date().toISOString() }, data);
    const keep = Object.entries(all).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, CACHE_MAX);
    LocalStore.setJSON(LS_CACHE, Object.fromEntries(keep));
  }
  function cacheGet(id) { return cacheAll()[id] || null; }

  // ---------------------------------------------------------------- tải hồ sơ
  async function load(force) {
    if (!S.id || S.loading) return;
    // chưa đăng nhập: bản lưu trên máy (nếu có) — vẽ lại một lần, đánh dấu đã xử lý để không lặp vẽ → tải → vẽ;
    // đăng nhập xong (lần vẽ sau) thì khóa khác → tải từ CSDL
    const key = S.id + (loggedIn() ? '' : '#khach');
    if (!force && S.loadedFor === key) return;
    if (!loggedIn()) { S.loadedFor = key; const had = !!S.eq; useCache(); if (!had && S.eq) redraw(); return; }
    S.loading = true; S.err = null; redraw();
    try {
      const eq = await DB.equipmentById(S.id);
      S.eq = eq; S.cachedAt = '';
      if (eq) {
        const [sessions, docs] = await Promise.all([DB.equipmentSessions(S.id), DB.equipmentDocs(S.id).catch(() => [])]);
        S.sessions = (sessions || []).map(s => Object.assign(s, { test_date: String(s.test_date).slice(0, 10) }));
        S.docs = docs || [];
        const st = L().statusOf(S.sessions, null);
        S.findings = st.session ? await DB.sessionFindings(st.session.id) : [];
        cachePut(S.id, { eq, sessions: S.sessions, findings: S.findings });
      }
      S.loadedFor = S.id;
    } catch (err) {
      S.err = err;
      useCache();
    } finally { S.loading = false; }
    redraw();
  }
  function useCache() {
    const c = cacheGet(S.id);
    if (!c) return;
    S.eq = c.eq; S.sessions = c.sessions; S.findings = c.findings; S.docs = null; S.cachedAt = c.at;
  }
  let allBusy = null; // danh mục vài nghìn thiết bị: một lần tải, các lần vẽ trong lúc chờ dùng chung
  function loadAll(force) {
    if (!loggedIn() || (S.all && !force)) return Promise.resolve();
    if (allBusy) return allBusy;
    allBusy = (async () => {
      try { S.all = await DB.listEquipment(); S.allErr = null; } catch (err) { S.all = []; S.allErr = err; }
      allBusy = null; redraw();
    })();
    return allBusy;
  }
  function redraw() {
    const cur = App.currentSection();
    if (cur === 'equipment' || cur === 'labels') App.renderMain();
  }

  // ---------------------------------------------------------------- trang Hồ sơ thiết bị
  const HEAD = '<div class="panel-head ph"><span class="secno">HS</span><div class="ph-title"><h2>Hồ sơ thiết bị</h2><span class="en">Equipment profile</span></div></div>';
  const vnDate = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const vnTime = t => { const d = new Date(t); return isNaN(+d) ? '' : d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }); };
  const RATED = { power_mva: 'Công suất (MVA)', voltage: 'Điện áp định mức', current_a: 'Dòng điện định mức (A)', vector_group: 'Tổ đấu dây', ratio: 'Tỷ số biến',
    accuracy_class: 'Cấp chính xác', burden_va: 'Dung lượng (VA)', insulation: 'Cách điện', breaks: 'Số buồng cắt', oltc_winding: 'Cuộn có bộ điều áp', kind: 'Kiểu', length: 'Chiều dài', elements: 'Số phần tử' };
  const STATUS = { in_service: 'Đang vận hành', spare: 'Dự phòng', retired: 'Đã loại bỏ' };

  function render() {
    if (!S.id) return `<section class="panel">${HEAD}${searchHTML()}</section>`;
    let body = '';
    if (!loggedIn() && !S.eq) {
      body = States.empty('Đăng nhập để xem hồ sơ thiết bị (mã quét từ tem).', { label: 'Đăng nhập', nav: 'db' });
    } else if (S.loading && !S.eq) body = States.loading('Đang tải hồ sơ thiết bị…');
    else if (S.err && !S.eq) body = States.error('Không tải được hồ sơ thiết bị', S.err, { action: { label: 'Thử lại', attrs: 'data-eqp="reload"' } });
    else if (!S.eq && S.loadedFor === S.id) {
      body = '<div class="callout warn" role="alert"><b>Không tìm thấy thiết bị của mã này.</b> Thiết bị có thể đã bị xóa hoặc gộp vào thiết bị khác trong danh mục, '
        + `hoặc tài khoản chưa có quyền xem. Mã: <code>${esc(L().shortCode(S.id))}</code>.</div>${searchHTML()}`;
    } else if (S.eq) body = profileHTML();
    else body = States.loading('Đang tải hồ sơ thiết bị…');
    return `<section class="panel eqp">${HEAD}${body}</section>`;
  }

  function profileHTML() {
    const e = S.eq, lines = L().labelLines(e);
    const temp = Common.isTempSerial ? Common.isTempSerial(e.serial_no) : /^TAM-/i.test(String(e.serial_no || ''));
    let h = '';
    if (S.cachedAt) {
      h += `<div class="callout warn" role="status">Đang xem bản lưu trên máy lúc ${esc(vnTime(S.cachedAt))}${S.err ? ' (không kết nối được CSDL)' : loggedIn() ? '' : ' — chưa đăng nhập'}. `
        + `<button type="button" class="btn small" data-eqp="reload">Tải lại</button></div>`;
    }
    h += `<div class="eqp-id"><div class="eqp-name">${esc(lines.name || e.class_code)}</div>`
      + `<div class="eqp-where">${esc([e.class_name || e.class_code, lines.where].filter(Boolean).join(' · '))}</div>`
      + `<div class="eqp-sn">Số chế tạo: <b>${temp ? 'chưa có (số tạm)' : esc(e.serial_no || '')}</b>${e.removed_on ? ` · <span class="badge st-warn">Đã tháo ${vnDate(e.removed_on)}</span>` : ''}`
      + `${e.status && e.status !== 'in_service' ? ` · ${esc(STATUS[e.status] || e.status)}` : ''}</div></div>`;
    h += statusHTML();
    h += '<div class="row-actions eqp-acts">'
      + `<button type="button" class="btn small primary" data-act="dbTrendOf" data-eq="${esc(e.parent_id || e.id)}">Xem xu hướng</button>`
      + (DB.canEdit && DB.canEdit() ? `<button type="button" class="btn small" data-eqp="newRecord">Lập biên bản mới</button>` : '')
      + `<button type="button" class="btn small" data-eqp="labelOne">In tem QR</button>`
      + `<button type="button" class="btn small" data-eqp="search">Thiết bị khác</button></div>`;
    h += specsHTML(e);
    h += historyHTML();
    h += docsHTML();
    return h;
  }

  function statusHTML() {
    const st = L().statusOf(S.sessions, S.findings);
    const s = st.session;
    const when = s ? `Lần gần nhất: ${vnDate(s.test_date)} · ${esc(Common.KIND_LABEL[s.kind] || s.kind)}${s.status === 'draft' ? ' (nháp)' : ''}` : '';
    let h = `<div class="eqp-status st-${st.tone}" role="status"><div class="eqp-status-k">Tình trạng kỹ thuật hiện tại</div>`
      + `<div class="eqp-status-v">${esc(st.text)}</div>${when ? `<div class="eqp-status-s">${when}</div>` : ''}</div>`;
    const bad = (S.findings || []).filter(f => f.status === 'fail' || f.status === 'warn')
      .sort((a, b) => (a.status === 'fail' ? 0 : 1) - (b.status === 'fail' ? 0 : 1));
    if (bad.length) {
      h += '<ul class="eqp-finds">' + bad.slice(0, 12).map(f => `<li><span class="badge st-${f.status}">${f.status === 'fail' ? 'Không đạt' : 'Cần xem xét'}</span> `
        + `${esc([f.section, f.item, f.location].filter(Boolean).join(' · '))}${f.measured ? ` — đo ${esc(f.measured)}` : ''}${f.limit_text ? ` (giới hạn ${esc(f.limit_text)})` : ''}</li>`).join('')
        + (bad.length > 12 ? `<li class="note">… và ${bad.length - 12} hạng mục khác — mở biên bản để xem đủ.</li>` : '') + '</ul>';
    }
    return h;
  }

  function specsHTML(e) {
    const rows = [];
    const add = (k, v) => { if (v !== null && v !== undefined && String(v).trim() !== '') rows.push([k, String(v)]); };
    add('Hãng sản xuất', e.manufacturer); add('Kiểu', e.model); add('Năm sản xuất', e.year_made);
    add('Ngày đưa vào vận hành', e.commissioned_on && vnDate(e.commissioned_on));
    add('Pha', e.phase); add('Vị trí', e.position);
    Object.entries(e.rated || {}).forEach(([k, v]) => { if (v === null || typeof v === 'object') return; add(RATED[k] || k, v); });
    if (e.parent_name || e.parent_serial) add('Thuộc thiết bị', [e.parent_name, e.parent_serial].filter(Boolean).join(' · '));
    if (!rows.length) return '<h3>Thông số kỹ thuật</h3><p class="note">Danh mục chưa ghi thông số của thiết bị này.</p>';
    return '<h3>Thông số kỹ thuật</h3><dl class="eqp-specs">' + rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('') + '</dl>';
  }

  function historyHTML() {
    const list = S.sessions || [];
    let h = `<h3>Lịch sử thí nghiệm (${list.length})</h3>`;
    if (!list.length) return h + '<p class="note">Chưa có lần thí nghiệm nào trong CSDL.</p>';
    const ST = { draft: 'nháp', final: 'đã chốt', superseded: 'đã thay thế' };
    h += '<ul class="eqp-hist">' + list.map(s => {
      const label = `${vnDate(s.test_date)} · ${Common.KIND_LABEL[s.kind] || s.kind}`;
      const fail = Number(s.n_fail) > 0 ? ` · <span class="badge st-fail">${s.n_fail} không đạt</span>` : '';
      const btn = s.has_form && loggedIn() && !S.cachedAt
        ? `<button type="button" class="btn small" data-act="sessOpen" data-id="${esc(s.id)}" data-label="${esc(label)}">Mở</button>` : '';
      return `<li${s.status === 'superseded' ? ' class="eqp-old"' : ''}><div><b>${esc(label)}</b>${s.report_no ? ` · số ${esc(s.report_no)}` : ''} · ${esc(ST[s.status] || s.status)}${fail}`
        + `${s.reason ? `<div class="note">${esc(s.reason)}</div>` : ''}</div>${btn}</li>`;
    }).join('') + '</ul>';
    return h;
  }

  function docsHTML() {
    if (!S.docs || !S.docs.length) return '';
    const label = { BBTN_DOCX: 'BBTN DOCX', BBTN_PDF: 'BBTN gốc (PDF)', FACTORY_REPORT: 'Test report' };
    return `<h3>Tài liệu (${S.docs.length})</h3><ul class="eqp-docs">` + S.docs.map(d => `<li><a href="#" data-dl="${esc(d.storage_path)}" data-name="${esc(d.file_name)}">${esc(d.file_name)}</a>`
      + ` <span class="note">${esc(label[d.kind] || d.kind || '')}</span></li>`).join('') + '</ul>';
  }

  // Tìm thiết bị (mở trang không có mã quét, tem mờ: gõ mã ngắn 8 ký tự in trên tem, số chế tạo, tên, trạm, ngăn)
  const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  function searchHTML() {
    let h = '<p>Quét mã QR dán trên thiết bị bằng camera điện thoại để mở hồ sơ. Tem mờ: gõ mã 8 ký tự in dưới mã QR, số chế tạo hoặc tên thiết bị.</p>'
      + `<div class="field"><label for="eqpQ">Tìm thiết bị</label><input id="eqpQ" type="search" autocomplete="off" value="${esc(S.q)}" placeholder="Mã trên tem, số chế tạo, tên, trạm, ngăn"></div>`;
    if (!loggedIn()) return h + States.empty('Đăng nhập để tìm thiết bị.', { label: 'Đăng nhập', nav: 'db' });
    return h + `<div id="eqpResults">${resultsHTML()}</div>` + recentHTML();
  }
  function resultsHTML() {
    if (S.allErr) return States.error('Không tải được danh mục thiết bị', S.allErr);
    if (!S.all) return States.loading('Đang tải danh mục…');
    const q = fold(S.q).trim();
    if (!q) return '';
    const words = q.split(/\s+/);
    const hits = S.all.filter(e => {
      const hay = fold([e.id, e.name, e.serial_no, e.class_code, e.substation_name, e.bay_code, e.bay_name].join(' '));
      return words.every(w => hay.includes(w));
    }).slice(0, 30);
    if (!hits.length) return '<p class="note">Không có thiết bị nào khớp.</p>';
    return '<ul class="eqp-pick">' + hits.map(e => { const l = L().labelLines(e); return `<li><button type="button" class="eqp-pick-b" data-eqp="open" data-id="${esc(e.id)}">`
      + `<b>${esc(l.name || e.class_code)}</b><span>${esc([l.where, l.serial].filter(Boolean).join(' · '))}</span><span class="note">${esc(l.code)}</span></button></li>`; }).join('') + '</ul>';
  }
  function recentHTML() {
    const list = Object.entries(cacheAll()).sort((a, b) => String(b[1].at).localeCompare(String(a[1].at))).slice(0, 8);
    if (!list.length) return '';
    return '<h3>Đã xem gần đây</h3><ul class="eqp-pick">' + list.map(([id, c]) => { const l = L().labelLines(Object.assign({ id }, c.eq || {})); return `<li><button type="button" class="eqp-pick-b" data-eqp="open" data-id="${esc(id)}">`
      + `<b>${esc(l.name || 'Thiết bị')}</b><span>${esc(l.where)}</span><span class="note">xem lúc ${esc(vnTime(c.at))}</span></button></li>`; }).join('') + '</ul>';
  }

  // Lập biên bản mới cho thiết bị: chọn loại theo mã loại CSDL, điền sẵn trạm / ngăn / thiết bị ở bước Khởi tạo
  async function newRecord() {
    const e = S.eq;
    const t = EquipmentTypes.list().find(x => x.classCode === e.class_code && x.ready);
    if (!t) { App.toast(`Chưa có biểu mẫu biên bản cho loại ${e.class_code}`, 'warn'); return; }
    const st = App.state, saved = !!(st.db && st.db.sessionId), dirty = Object.keys(st.v || {}).some(k => !/^meta\.(date|time|reason)$/.test(k) && String(st.v[k] || '').trim());
    if (dirty) {
      const msg = `Lập biên bản ${t.label} mới cho ${L().labelLines(e).name || e.serial_no}? Biên bản đang mở sẽ được thay.`
        + (saved ? '' : '\n\nBiên bản đang mở CHƯA lưu CSDL — số liệu chưa lưu sẽ mất.');
      if (!(await AppDialog.confirm(msg, { ok: 'Lập biên bản mới', danger: !saved }))) return;
    }
    await App.newRecordFor(t.code, { pickSub: e.substation_id || '', pickBay: e.bay_id || '', pickEq: e.parent_id || e.id });
  }

  // ---------------------------------------------------------------- trang In tem mã QR
  const LHEAD = '<div class="panel-head ph"><span class="secno">QR</span><div class="ph-title"><h2>In tem mã QR</h2><span class="en">QR labels</span></div></div>';
  function subsOf(all) {
    const m = new Map();
    all.forEach(e => { if (e.substation_id && !m.has(e.substation_id)) m.set(e.substation_id, e.substation_name || '(trạm)'); });
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'vi', { numeric: true }));
  }
  function baysOf(all, sub) {
    const m = new Map();
    all.forEach(e => { if (e.substation_id === sub && e.bay_id && !m.has(e.bay_id)) m.set(e.bay_id, [e.bay_code, e.bay_name].filter(Boolean).join(' – ')); });
    return [...m].sort((a, b) => a[1].localeCompare(b[1], 'vi', { numeric: true }));
  }
  function candidates() {
    if (!S.all || !P.sub) return [];
    return L().labelTargets(S.all.filter(e => e.substation_id === P.sub && (!P.bay || e.bay_id === P.bay)));
  }
  const chosen = () => candidates().filter(e => !P.off.has(e.id));

  function tileHTML(e) {
    const l = L().labelLines(e);
    const qr = L().qrSvg(L().urlFor(baseUrl(), e.id), { label: `Mã QR hồ sơ ${l.name}` });
    return `<div class="qr-tile"><div class="qr-code">${qr}</div><div class="qr-name">${esc(l.name)}</div><div class="qr-sub">${esc(l.sub)}</div>`
      + `<div class="qr-sub">${esc([l.bay, l.serial].filter(Boolean).join(' · '))}</div><div class="qr-sub"><b>${esc(l.code)}</b></div></div>`;
  }

  function renderLabels() {
    if (!loggedIn()) return `<section class="panel">${LHEAD}${States.empty('Đăng nhập để in tem cho thiết bị trong danh mục.', { label: 'Đăng nhập', nav: 'db' })}</section>`;
    if (S.allErr) return `<section class="panel">${LHEAD}${States.error('Không tải được danh mục thiết bị', S.allErr)}</section>`;
    if (!S.all) return `<section class="panel">${LHEAD}${States.loading('Đang tải danh mục…')}</section>`;
    // báo lỗi một lần rồi bỏ: lần vẽ sau tải lại thư viện
    if (S.qrErr) { const err = S.qrErr; S.qrErr = null; return `<section class="panel">${LHEAD}${States.error('Không tạo được mã QR', err)}</section>`; }
    if (!window.qrcode) {
      Libs.need('qrcode').catch(e => { S.qrErr = e; }).then(() => App.renderMain());
      return `<section class="panel">${LHEAD}${States.loading('Đang tải bộ tạo mã QR…')}</section>`;
    }
    const opt = (v, t, on) => `<option value="${esc(v)}"${on ? ' selected' : ''}>${esc(t)}</option>`;
    const subs = subsOf(S.all), bays = P.sub ? baysOf(S.all, P.sub) : [];
    let h = '<p>Tem 3 × 3 cm, tờ A4 6 cột × 9 hàng (54 tem), in máy in laser trên giấy decal. Quét tem bằng camera điện thoại mở hồ sơ thiết bị (cần đăng nhập). '
      + 'Mã 8 ký tự dưới tem để tìm tay khi tem mờ.</p>';
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
      h += '<div class="callout warn">Đang mở trên máy cục bộ: mã QR sẽ trỏ về địa chỉ này, điện thoại không mở được. In tem từ trang chính thức.</div>';
    }
    h += '<div class="fields">'
      + `<div class="field"><label for="qrSub">Trạm</label><select id="qrSub" data-qr="sub">${opt('', '— Chọn trạm —', !P.sub)}${subs.map(([id, n]) => opt(id, n, id === P.sub)).join('')}</select></div>`
      + `<div class="field"><label for="qrBay">Ngăn</label><select id="qrBay" data-qr="bay" ${P.sub ? '' : 'disabled'}>${opt('', 'Tất cả ngăn', !P.bay)}${bays.map(([id, n]) => opt(id, n, id === P.bay)).join('')}</select></div>`
      + `<div class="field"><label><input type="checkbox" data-qr="cut" ${P.cut ? 'checked' : ''}> In đường cắt mờ quanh tem</label></div></div>`;
    if (!P.sub) return `<section class="panel">${LHEAD}${h}${States.empty('Chọn trạm để xem các thiết bị cần in tem.')}</section>`;
    const list = candidates(), n = list.length - list.filter(e => P.off.has(e.id)).length;
    if (!list.length) return `<section class="panel">${LHEAD}${h}${States.empty('Ngăn / trạm này chưa có thiết bị.')}</section>`;
    const sheets = Math.ceil(n / (L().SHEET.cols * L().SHEET.rows));
    h += `<div class="row-actions"><button type="button" class="btn primary" data-eqp="print" ${n ? '' : 'disabled'}>In ${n} tem${sheets > 1 ? ` (${sheets} tờ A4)` : ''}</button>`
      + `<button type="button" class="btn small" data-eqp="allOn">Chọn hết</button><button type="button" class="btn small" data-eqp="allOff">Bỏ hết</button></div>`
      + '<p class="note">Hộp thoại in: khổ A4, tỷ lệ 100 % (“Kích thước thực”), lề “Không”, tắt đầu trang / chân trang.</p>';
    h += '<ul class="qr-list">' + list.map(e => { const l = L().labelLines(e); return `<li><label><input type="checkbox" data-qr-eq="${esc(e.id)}" ${P.off.has(e.id) ? '' : 'checked'}> `
      + `<b>${esc(l.name || e.class_code)}</b> <span class="note">${esc([e.bay_code, l.serial].filter(Boolean).join(' · '))}</span></label></li>`; }).join('') + '</ul>';
    const prev = list.filter(e => !P.off.has(e.id)).slice(0, 12);
    if (prev.length) h += `<h3>Xem trước (kích thước thật${n > prev.length ? `, ${prev.length}/${n} tem đầu` : ''})</h3><div class="qr-preview">${prev.map(tileHTML).join('')}</div>`;
    return `<section class="panel">${LHEAD}${h}</section>`;
  }

  // Tài liệu in riêng (khung ẩn): CSS theo mm, không phụ thuộc giao diện app
  // { css, body } của tài liệu in: print() gắn css bằng CSSStyleSheet (CSP không cho thẻ <style> trong khung in)
  function printParts(items) {
    const G = L().SHEET;
    const css = `@page{size:A4;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0;background:#fff;color:#000;font-family:Arial,Helvetica,sans-serif}`
      + `.sheet{width:210mm;height:297mm;padding:${G.marginYmm}mm ${G.marginXmm}mm;display:grid;grid-template-columns:repeat(${G.cols},${G.cellMm}mm);grid-auto-rows:${G.cellMm}mm;break-after:page;page-break-after:always;overflow:hidden}`
      + '.sheet:last-child{break-after:auto;page-break-after:auto}'
      + '.qr-tile{width:30mm;height:30mm;padding:1.2mm 1.2mm .8mm;display:flex;flex-direction:column;align-items:center;overflow:hidden;text-align:center}'
      + (P.cut ? '.qr-tile{outline:.1mm dashed #bbb;outline-offset:-.05mm}' : '')
      + '.qr-code{width:18mm;height:18mm;flex:none}.qr-code svg{width:100%;height:100%;display:block}'
      + '.qr-name{margin-top:.3mm;font-size:6pt;line-height:1.12;font-weight:700;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.qr-sub{font-size:5pt;line-height:1.12;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}';
    const pages = L().pages(items).map(p => `<div class="sheet">${p.map(tileHTML).join('')}</div>`).join('');
    return { css, body: pages };
  }
  const printShell = (head, body) => `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Tem mã QR thiết bị</title>${head}</head><body>${body}</body></html>`;
  function printDoc(items) { const d = printParts(items); return printShell(`<style>${d.css}</style>`, d.body); }
  function print() {
    const items = chosen();
    if (!items.length) return;
    let fr = /** @type {HTMLIFrameElement|null} */ (document.getElementById('qrPrintFrame'));
    if (fr) fr.remove();
    fr = document.createElement('iframe');
    fr.id = 'qrPrintFrame'; fr.className = 'qr-print-frame'; fr.setAttribute('aria-hidden', 'true'); fr.tabIndex = -1;
    document.body.appendChild(fr);
    const w = fr.contentWindow;
    if (!w) return;
    const d = printParts(items);
    w.document.open(); w.document.write(printShell('', d.body)); w.document.close();
    const sheet = new w.CSSStyleSheet();
    sheet.replaceSync(d.css);
    w.document.adoptedStyleSheets = [sheet];
    setTimeout(() => { try { w.focus(); w.print(); } catch (err) { App.toast('Không mở được hộp thoại in: ' + err.message, true); } }, 150);
  }

  /** Mở trang In tem cho trạm / ngăn / một thiết bị (nút trong Danh mục, Hồ sơ thiết bị) */
  function labelsFor(o) {
    o = o || {};
    const all = S.all || [];
    const eq = o.eq ? all.find(e => e.id === o.eq) || (S.eq && S.eq.id === o.eq ? S.eq : null) : null;
    const bay = o.bay || (eq && eq.bay_id) || '';
    const sub = o.sub || (eq && eq.substation_id) || (bay && (all.find(e => e.bay_id === bay) || {}).substation_id) || '';
    P.sub = sub; P.bay = bay; P.off = new Set();
    if (eq) candidatesAfterLoad(eq.id);
    App.go('labels');
  }
  // chỉ in một thiết bị: bỏ chọn các thiết bị khác của ngăn (khi danh mục đã tải)
  let onlyEq = '';
  function candidatesAfterLoad(id) { onlyEq = id; applyOnly(); }
  function applyOnly() {
    if (!onlyEq || !S.all) return;
    P.off = new Set(candidates().filter(e => e.id !== onlyEq).map(e => e.id));
    onlyEq = '';
  }

  // ---------------------------------------------------------------- sự kiện
  function afterRender(page) {
    if (page === 'equipment') {
      if (S.id) load(false);
      else loadAll(false);
    }
    if (page === 'labels') loadAll(false).then(() => { if (onlyEq) { applyOnly(); redraw(); } });
  }
  async function action(act, b) {
    if (act === 'reload') { S.loadedFor = ''; S.err = null; await load(true); }
    else if (act === 'open') open(b.dataset.id || '');
    else if (act === 'search') { S.id = ''; S.loadedFor = ''; App.go('equipment'); }
    else if (act === 'newRecord') await newRecord();
    else if (act === 'labelOne' && S.eq) labelsFor({ eq: S.eq.id, bay: S.eq.bay_id, sub: S.eq.substation_id });
    else if (act === 'labels') labelsFor({ sub: b.dataset.sub, bay: b.dataset.bay, eq: b.dataset.eq });
    else if (act === 'print') print();
    else if (act === 'allOn') { P.off = new Set(); redraw(); }
    else if (act === 'allOff') { P.off = new Set(candidates().map(e => e.id)); redraw(); }
  }
  document.addEventListener('click', e => {
    const b = /** @type {HTMLElement|null} */ (e.target instanceof Element ? e.target.closest('[data-eqp]') : null);
    if (!b || !b.dataset.eqp) return;
    action(b.dataset.eqp, b).catch(err => App.toast('Lỗi: ' + err.message, true));
  });
  document.addEventListener('change', e => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (!el || !el.dataset) return;
    if (el.dataset.qr === 'sub') { P.sub = el.value; P.bay = ''; P.off = new Set(); redraw(); }
    else if (el.dataset.qr === 'bay') { P.bay = el.value; P.off = new Set(); redraw(); }
    else if (el.dataset.qr === 'cut') P.cut = el.checked;
    else if (el.dataset.qrEq) { if (el.checked) P.off.delete(el.dataset.qrEq); else P.off.add(el.dataset.qrEq); redraw(); }
  });
  document.addEventListener('input', e => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (!el || el.id !== 'eqpQ') return;
    S.q = el.value;
    const box = document.getElementById('eqpResults');
    if (box) box.innerHTML = resultsHTML();
  });
  document.addEventListener('auth:changed', () => { S.all = null; S.allErr = null; S.loadedFor = ''; S.err = null; });
  /** Đăng nhập có sẵn đã kiểm xong (AuthUI.init): trang Hồ sơ / In tem đang mở thì tải */
  function authReady() { const cur = App.currentSection(); if (cur === 'equipment' || cur === 'labels') { S.loadedFor = ''; redraw(); } }

  window.EquipProfileUI = { boot, open, render, renderLabels, afterRender, labelsFor, authReady, printDoc, printParts, tileHTML, _state: S };
})();
