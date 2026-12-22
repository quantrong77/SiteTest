// Trang CSDL (kết nối, đăng nhập, biên bản đã lưu, nhập Test report) và trang Xu hướng.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => App.esc(s);
  const fmt = (x, d) => (x === null || x === undefined || x === '' ? '' : Common.fmt(Number(x), d));
  const ST = { pass: 'Đạt', warn: 'Cần xem xét', fail: 'Không đạt', missing: 'Thiếu dữ liệu', info: 'Tham khảo' };
  const ITEM = {
    IR: 'Điện trở cách điện', WTGD: 'tgδ & điện dung cuộn dây', DCR: 'Điện trở một chiều', RATIO: 'Tỷ số biến', BUSHING: 'Sứ đầu vào',
    BUSHING_AC: 'Thử AC sứ', NOLOAD: 'Không tải', MOISTURE: 'Độ ẩm cách điện cứng', OLTC: 'OLTC', BCT_IR: 'TI chân sứ – cách điện',
    BCT_RATIO: 'TI chân sứ – tỷ số', BCT_DCR: 'TI chân sứ – R một chiều', BCT_EXC: 'TI chân sứ – đặc tính V-A', VECTOR: 'Tổ đấu dây', VISUAL: 'Kiểm tra bên ngoài', BCT: 'TI chân sứ',
  };
  // màu lấy từ token CSS (css/app/01-tokens.css): pha --ph-a/b/c/n (cùng vạch màu đầu cột bảng nhập),
  // đường không gắn pha --series-1..6 (tránh vàng / xanh lá / đỏ của pha A, B, C)
  const PHASES = ['A', 'B', 'C', 'N'], N_SERIES = 6;
  function token(name) {
    return typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  }
  function phaseColor(ph) {
    const k = String(ph || '').trim().toUpperCase();
    return PHASES.includes(k) ? token(`--ph-${k.toLowerCase()}`) || 'currentColor' : '';
  }
  const seriesColor = j => token(`--series-${j % N_SERIES + 1}`) || 'currentColor';
  // Ký hiệu điểm từng đường: pha A tròn, B vuông, C tam giác (không phân biệt chỉ bằng màu — vàng pha A chỉ ~2:1 trên nền trắng,
  // WCAG 1.4.1 / 1.4.11); đường không gắn pha lần lượt theo thứ tự. Điểm đặc có viền sẫm; xuất xưởng: cùng hình, rỗng; đang nhập: hình thoi.
  const SHAPES = ['circle', 'square', 'triangle', 'tri-down'];
  function lineShapes(lines, names) {
    const used = new Set(), out = {};
    let j = 0;
    names.forEach(n => {
      const ph = String(lines[n][0] && lines[n][0].phase || '').trim().toUpperCase(), i = ['A', 'B', 'C'].indexOf(ph);
      if (i >= 0 && !used.has(i)) { out[n] = SHAPES[i]; used.add(i); } else out[n] = SHAPES[j++ % SHAPES.length];
    });
    return out;
  }
  // hình điểm tại (cx, cy), cỡ r (bán kính tương đương); attrs: thuộc tính SVG thêm (fill, stroke, class…)
  function marker(shape, cx, cy, r, attrs, inner = '') {
    const p = pts => `<polygon points="${pts.map(([x, y]) => `${(cx + x).toFixed(1)},${(cy + y).toFixed(1)}`).join(' ')}" ${attrs}>${inner}</polygon>`;
    if (shape === 'square') { const s = r * 0.9; return p([[-s, -s], [s, -s], [s, s], [-s, s]]); }
    if (shape === 'triangle') { const s = r * 1.25; return p([[0, -s], [s, s * 0.75], [-s, s * 0.75]]); }
    if (shape === 'tri-down') { const s = r * 1.25; return p([[0, s], [s, -s * 0.75], [-s, -s * 0.75]]); }
    return `<circle cx="${cx}" cy="${cy}" r="${r}" ${attrs}>${inner}</circle>`;
  }
  const legendMark = (shape, col, hollow) => `<svg class="lg-mark" viewBox="0 0 14 14" aria-hidden="true" focusable="false">${marker(shape, 7, 7, 4.2,
    hollow ? `class="tc-hollow"${col ? ` stroke="${col}"` : ''} stroke-width="1.8"` : `fill="${col}" class="tc-mark"`)}</svg>`;
  // màu từng đường (máy · pha): theo pha nếu có, trùng pha / không pha → bảng màu phụ
  function lineColors(lines, names) {
    const used = new Set(), out = {};
    let j = 0;
    names.forEach(n => {
      const pc = phaseColor(lines[n][0] && lines[n][0].phase);
      if (pc && !used.has(pc)) { out[n] = pc; used.add(pc); } else out[n] = seriesColor(j++);
    });
    return out;
  }
  // giãn các nhãn theo trục y cho khỏi chồng nhau (gap px), giữ trong [lo, hi]
  function spread(items, gap, lo, hi) {
    items.sort((a, b) => a.y - b.y);
    items.forEach((it, i) => { it.y = Math.max(it.y, lo, i ? items[i - 1].y + gap : lo); });
    for (let i = items.length - 1; i >= 0; i--) items[i].y = Math.min(items[i].y, i < items.length - 1 ? items[i + 1].y - gap : hi);
    return items;
  }

  let sessions = null, sessErr = null, docs = {}, busy = false;
  const T = { equipment: null, eqErr: null, eqId: '', withChildren: true, data: null, dataErr: null, series: '', loadedFor: '', fcYears: 3, pending: null, back: null, current: null };
  const CUR_LABEL = 'Biên bản đang nhập';

  // ------------------------------------------------------------------ trang CSDL
  function renderDb() {
    const c = DB.cfgGet();
    const st = App.state;
    let h = `<div class="panel-head"><span class="secno">DB</span><h2>Cơ sở dữ liệu thí nghiệm</h2><span class="en">Supabase</span></div>`;
    if (c.fromSite) {
      h += `<h3>Kết nối</h3><div class="callout">Trang này đã được cấu hình sẵn kết nối tới <b>${esc(c.url)}</b>.</div>`;
    } else {
      h += '<h3>Kết nối</h3><div class="fields">';
      h += `<div class="field wide"><label for="dbUrl">Supabase URL</label><input id="dbUrl" value="${esc(c.url || '')}" placeholder="https://xxxx.supabase.co"></div>`;
      h += `<div class="field wide"><label for="dbKey">Anon (publishable) key</label><input id="dbKey" value="${esc(c.key || '')}" placeholder="eyJhbGciOi…"></div>`;
      h += `</div><div class="row-actions"><button class="btn" data-act="dbConnect">Kết nối</button><span class="hint-text">${DB.client ? 'Đã cấu hình kết nối.' : 'Chưa kết nối — app vẫn dùng được ở chế độ offline.'}</span></div>`;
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
      h += `<h3>Biên bản đang mở</h3><div class="callout">${esc(st.v['meta.serial'] || '—')} · ${esc(st.v['meta.date'] || '')} · ${esc(st.v['meta.reason'] || '')}
        — ${saved ? `đã lưu CSDL (id <code>${esc(st.db.sessionId.slice(0, 8))}</code>${st.db.savedAt ? ', ' + esc(new Date(st.db.savedAt).toLocaleString('vi-VN')) : ''})` : 'chưa lưu CSDL'}
        <div class="hint-text gap-top">Gắn thiết bị vào ngăn lộ (áp dụng khi thiết bị chưa thuộc ngăn nào):</div><div id="bayPicker">${Catalog.bayPickerHTML()}</div>
        <div class="row-actions">
          <button class="btn primary" data-act="dbSave" ${DB.canEdit() ? '' : 'disabled'}>Lưu lên CSDL (bản nháp)</button>
          <button class="btn" data-act="dbSaveFinal" ${DB.canEdit() ? '' : 'disabled'}>Lưu & chốt (final)</button>
          ${saved ? '<button class="btn" data-act="dbSaveAsNew">Lưu thành biên bản mới</button>' : ''}
        </div></div>`;
      // giao biên bản đang mở cho người nhập ở hiện trường: trang riêng ở bước Khởi tạo (js/ui/field-trip-ui.js)
      if (window.FieldTripUI && DB.canEdit()) h += '<div class="callout">Giao biên bản đang mở cho người nhập ở hiện trường: <button type="button" class="btn small" data-nav="fieldTrip">Lưu nháp & giao hiện trường ›</button></div>';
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
      h += `<tr class="${s.n_fail && !sup ? 'st-fail' : ''}${sup ? ' sess-sup' : ''}"><td class="num">${esc(s.test_date)}${s.report_no ? `<div class="note">Số ${esc(s.report_no)}</div>` : ''}</td>`
        + (seqCol ? `<td>${(s.day_seq || 1) > 1 ? `<b>${s.day_seq}</b>${s.same_day_reason ? `<div class="note">${esc(s.same_day_reason)}</div>` : ''}` : '1'}</td>` : '') + `<td>${esc(Common.KIND_LABEL[s.kind] || s.kind)}</td>
        <td>${esc(s.serial_no)}${s.equipment_name ? `<div class="note">${esc(s.equipment_name)}</div>` : ''}${s.bay_code ? `<div class="note">${esc(s.substation_name || '')} · ${esc(s.bay_code)}</div>` : ''}</td>
        <td>${stBadge}${cur ? ' <span class="badge st-missing">đang mở</span>' : ''}${sup ? '<div class="note">Không tính trong xu hướng</div>' : ''}</td>
        <td class="num">${s.n_values}</td><td class="num">${s.n_fail || ''}</td><td>${s.source === 'factory_import' ? 'Test report' : s.source === 'manual' ? 'BBTN cũ' : 'Hiện trường'}</td>
        <td><div class="row-actions flush">
          ${s.has_form ? `<button class="btn small" data-act="dbOpen" data-id="${s.id}">Mở</button><button class="btn small" data-act="dbReviewPdf" data-id="${s.id}">Mở cùng PDF</button><button class="btn small" data-act="dbExport" data-id="${s.id}">Xuất BBTN .docx</button>` : ''}
          <button class="btn small" data-act="dbDocs" data-id="${s.id}">Tài liệu</button>
          <button class="btn small" data-act="dbTrendOf" data-eq="${s.equipment_id}">Xu hướng</button>
          <button class="btn small" data-act="dbDelete" data-id="${s.id}">Xóa</button></div>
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
  function renderTrend() {
    let h = `<div class="panel-head"><span class="secno">↗</span><h2>Xu hướng số liệu thí nghiệm</h2><span class="en">FAT → sau lắp đặt → định kỳ</span>`
      + (T.back ? `<span class="spacer"></span><button type="button" class="btn small" data-act="dbTrendBack">← Về ô vừa xem (${esc(T.back.label)})</button>` : '') + '</div>';
    if (!DB.user) return `<section class="panel">${h}<div class="empty">Kết nối và đăng nhập CSDL ở trang “CSDL” để xem xu hướng.</div></section>`;
    h += '<div class="fields">';
    h += `<div class="field"><label for="trEq">Thiết bị</label><select id="trEq">${eqOptions()}</select></div>`;
    h += `<div class="field"><label><input type="checkbox" id="trKids" ${T.withChildren ? 'checked' : ''}> Gồm sứ / OLTC của MBA</label></div>`;
    h += `<div class="field wide"><label for="trSeries">Chuỗi số liệu (hạng mục · đại lượng · sơ đồ/cuộn · nấc)</label><select id="trSeries">${seriesOptions()}</select></div>`;
    h += `<div class="field"><label for="trYears">Dự báo</label><select id="trYears">${[[0, 'Không dự báo'], [1, '1 năm'], [3, '3 năm'], [5, '5 năm'], [10, '10 năm']].map(([v, t]) => `<option value="${v}" ${v === T.fcYears ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>`;
    h += '<div class="callout">So sánh theo giá trị quy đổi chuẩn khi có (R cách điện, tgδ @20 °C; R một chiều @75 °C). % thay đổi tính so với giá trị khởi đầu: '
      + 'lần sau sửa chữa được lấy làm khởi đầu mới → xuất xưởng → sau lắp đặt → lần đo sớm nhất. Đánh giá cuối cùng vẫn phải xét tổng thể theo Điều 3 QĐ 1901.</div>';
    h += `<div id="trChart">${chartHTML()}</div><div id="trTop">${topChangesHTML()}</div>`;
    return `<section class="panel">${h}</section>`;
  }
  function eqOptions() {
    if (T.eqErr) return '<option value="">Không tải được danh sách thiết bị</option>';
    if (!T.equipment) return '<option>Đang tải…</option>';
    // Nhóm theo Trạm · Ngăn lộ
    const groups = {};
    T.equipment.filter(e => !e.parent_id).forEach(e => {
      const g = e.bay_code ? `${e.substation_name || ''} · ${e.bay_code}` : 'Chưa gắn ngăn lộ';
      (groups[g] = groups[g] || []).push(e);
    });
    return Object.keys(groups).sort().map(g => `<optgroup label="${esc(g)}">${groups[g].map(e =>
      `<option value="${e.id}" ${e.id === T.eqId ? 'selected' : ''}>${esc(e.class_code)} · ${esc(e.serial_no)}${e.name ? ' — ' + esc(e.name) : ''}</option>`).join('')}</optgroup>`).join('');
  }
  const seriesKey = r => [r.item, r.param, r.config, r.tap].join('|');
  function seriesOptions() {
    if (!T.data) return '<option>—</option>';
    const groups = {};
    T.data.forEach(r => { if (r.value_cmp === null) return; const k = seriesKey(r); (groups[k] = groups[k] || { r, n: 0, d: new Set() }).n++; groups[k].d.add(r.test_date); });
    const keys = Object.keys(groups).sort((a, b) => (groups[b].d.size - groups[a].d.size) || a.localeCompare(b));
    if (!T.series || !groups[T.series]) T.series = keys.find(k => k.startsWith('DCR|R|HV|1')) || keys[0] || '';
    return keys.map(k => {
      const g = groups[k], r = g.r;
      return `<option value="${esc(k)}" ${k === T.series ? 'selected' : ''}>${esc(ITEM[r.item] || r.item)} · ${esc(r.param)}${r.config ? ' · ' + esc(r.config) : ''}${r.tap ? ' · nấc ' + esc(r.tap) : ''} (${g.d.size} lần đo)</option>`;
    }).join('');
  }

  // Điểm của biên bản đang nhập (chưa lưu, hoặc đã lưu nhưng đang sửa): thay dòng CSDL cùng lần thí nghiệm,
  // mốc khởi đầu lấy theo các lần đo đã lưu của cùng máy · pha
  function withCurrent(pts) {
    const c = T.current;
    if (!c || seriesKey(c) !== T.series) return pts;
    const eq = (T.equipment || []).find(e => e.id === T.eqId);
    if (!eq || String(eq.serial_no || '').trim() !== String(c.serial_no || '').trim()) return pts;
    const rest = pts.filter(r => !(c.session_id && r.session_id === c.session_id));
    const same = rest.filter(r => r.serial_no === c.serial_no && (r.phase || '') === (c.phase || '')).sort((a, b) => a.test_date.localeCompare(b.test_date));
    const last = same[same.length - 1] || {};
    const base = Number(last.base_value);
    const v = Number(c.value_cmp);
    return rest.concat([Object.assign({}, c, {
      value_cmp: v, value: Number(c.value), base_value: Number.isFinite(base) ? base : null, base_date: last.base_date || null, base_kind: last.base_kind,
      change_pct: Number.isFinite(base) && base !== 0 ? (v - base) / Math.abs(base) * 100 : null, status: null,
      value_norm: c.cmp_basis === 'norm' ? v : null, norm_temp_c: c.cmp_basis === 'norm' ? c.norm_temp_c : null, temp_c: c.temp_c ?? null,
    })]);
  }

  function chartHTML() {
    if (T.eqErr) return States.error('Không tải được danh sách thiết bị', T.eqErr, { retry: 'trendEq' });
    if (T.dataErr) return States.error('Không tải được số liệu xu hướng', T.dataErr, { retry: 'trend' });
    if (!T.data) return T.eqId || !T.equipment ? States.loading('Đang tải số liệu xu hướng…') : States.empty('Chọn thiết bị ở trên để xem xu hướng.');
    const pts = withCurrent(T.data.filter(r => seriesKey(r) === T.series && r.value_cmp !== null));
    if (!pts.length) return '<div class="empty">Chưa có số liệu cho chuỗi này.</div>';
    const lines = {};
    pts.forEach(r => { const k = `${r.serial_no}${r.phase ? ' · pha ' + r.phase : ''}`; (lines[k] = lines[k] || []).push(r); });
    const names = Object.keys(lines).sort();
    const colOf = lineColors(lines, names), shapeOf = lineShapes(lines, names);
    const tagOf = n => (lines[n][0] && lines[n][0].phase ? `pha ${lines[n][0].phase}` : n);
    const t = s => new Date(s + 'T00:00:00').getTime();
    const fcs = forecastsOf(lines, names);
    const xs = pts.map(r => t(r.test_date)), ys = pts.map(r => Number(r.value_cmp));
    // trục mở rộng tới cuối khoảng dự báo, gồm ngưỡng và dải dự báo
    Object.values(fcs).forEach(f => {
      if (!f.fc.ok) return;
      xs.push(t(f.fc.methods.ols ? f.fc.methods.ols.forecastDate : f.fc.lastDate));
      const m = f.fc.methods.ols; if (m && m.interval) ys.push(m.interval.lower, m.interval.upper);
      if (f.fc.methods.sen) ys.push(f.fc.methods.sen.forecastValue);
      (f.fc.limits || []).forEach(l => ys.push(Number(l.value)));
    });
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x0 === x1) { x0 -= 86400e3 * 30; x1 += 86400e3 * 30; }
    const pad = (y1 - y0) * 0.15 || Math.abs(y1) * 0.02 || 1; y0 -= pad; y1 += pad;
    const W = 920, H = 334, L = 64, R = 44, Tp = 14, B = 56;
    const sx = x => L + (x - x0) / (x1 - x0) * (W - L - R), sy = y => Tp + (1 - (y - y0) / (y1 - y0)) * (H - Tp - B);
    const unit = pts[0].unit || '';
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ xu hướng" class="trend-svg">`;
    for (let i = 0; i <= 4; i++) {
      const y = y0 + (y1 - y0) * i / 4, py = sy(y);
      svg += `<line x1="${L}" x2="${W - R}" y1="${py}" y2="${py}" class="tc-grid"/><text x="${L - 8}" y="${py + 4}" text-anchor="end" font-size="11" class="tc-ink">${esc(fmt(y))}</text>`;
    }
    // nhãn ngày: hai hàng so le khi các lần đo gần nhau; hết chỗ thì chỉ để vạch (rê chuột xem ngày)
    const lastX = [-Infinity, -Infinity], LBL = 66;
    [...new Set(pts.map(r => r.test_date))].sort().forEach(d => {
      const px = sx(t(d)), txt = esc(d.split('-').reverse().join('/'));
      const row = px - lastX[0] >= LBL ? 0 : px - lastX[1] >= LBL ? 1 : -1;
      svg += `<line x1="${px}" x2="${px}" y1="${Tp}" y2="${H - B + (row === 1 ? 16 : 4)}" class="${row < 0 ? 'tc-gx' : 'tc-gx2'}"><title>${txt}</title></line>`;
      if (row >= 0) { lastX[row] = px; svg += `<text x="${px}" y="${H - B + 16 + row * 15}" text-anchor="middle" font-size="11" class="tc-ink">${txt}</text>`; }
    });
    svg += `<text x="12" y="${Tp + 4}" font-size="11" class="tc-ink" transform="rotate(-90 12 ${Tp + 4})" text-anchor="end">${esc(unit)}</text>`;
    // dự báo (tham khảo): dải khoảng dự báo 95% (OLS), đường Sen (khớp: liền mảnh; dự báo: nét đứt), ngưỡng QĐ 1901 (nét đứt đỏ), mốc khởi đầu sau sửa chữa
    const day = 86400e3, limLabels = [];
    names.forEach(n => {
      const f = fcs[n], col = colOf[n];
      if (!f || !f.fc.ok) return;
      const fc = f.fc, t0 = t(fc.firstDate), tl = t(fc.lastDate), m = fc.methods.sen || fc.methods.ols, o = fc.methods.ols;
      if (o && o.reg && o.reg.s !== null) {
        const xsBand = Array.from({ length: 13 }, (_, k) => tl + (t(o.forecastDate) - tl) * k / 12);
        const band = xsBand.map(x => [x, TrendForecast.olsPredictionInterval(o.reg, (x - t0) / day)]).filter(([, pi]) => pi);
        if (band.length) svg += `<polygon fill="${col}" fill-opacity="0.10" stroke="none" points="${band.map(([x, pi]) => `${sx(x)},${sy(pi.upper)}`).concat(band.slice().reverse().map(([x, pi]) => `${sx(x)},${sy(pi.lower)}`)).join(' ')}"><title>Khoảng dự báo 95% (hồi quy tuyến tính)</title></polygon>`;
      }
      if (m) {
        const yAt = x => m.intercept + m.slopePerDay * (x - t0) / day;
        svg += `<line x1="${sx(t0)}" y1="${sy(yAt(t0))}" x2="${sx(tl)}" y2="${sy(yAt(tl))}" stroke="${col}" stroke-width="1" stroke-opacity="0.6"/>`;
        svg += `<line x1="${sx(tl)}" y1="${sy(yAt(tl))}" x2="${sx(t(m.forecastDate))}" y2="${sy(m.forecastValue)}" stroke="${col}" stroke-width="2" stroke-dasharray="6 4"><title>${esc(m.label)}: ${esc(fmt(m.ratePerYear))} ${esc(pts[0].unit || '')}/năm</title></line>`;
      }
      // ngưỡng: một đường → đỏ; nhiều pha → màu của pha (nét chấm), nhãn giãn ra cho khỏi chồng
      if (names.length <= 3) (fc.limits || []).forEach(l => {
        const lc = names.length > 1 ? col : '', ly = sy(Number(l.value));
        svg += `<line x1="${L}" x2="${W - R}" y1="${ly}" y2="${ly}" ${lc ? `stroke="${lc}"` : 'class="tc-limit"'} stroke-width="1.2" stroke-dasharray="3 3"><title>Ngưỡng QĐ 1901: ${esc(fmt(l.value))} ${esc(unit)} (${esc(n)})</title></line>`;
        limLabels.push({ y: ly - 4, col: lc, text: `${l.pct > 0 ? '+' : ''}${fmt(l.pct, 0)}% khởi đầu${names.length > 1 ? ` (${tagOf(n)})` : ''}` });
      });
      if (f.reset) svg += `<line x1="${sx(t(f.reset))}" x2="${sx(t(f.reset))}" y1="${Tp}" y2="${H - B}" class="tc-reset" stroke-dasharray="4 3"><title>Giá trị khởi đầu sau sửa chữa ${esc(f.reset)}</title></line>`;
    });
    names.forEach(n => {
      const col = colOf[n];
      const s = lines[n].sort((a, b) => a.test_date.localeCompare(b.test_date));
      svg += `<polyline fill="none" stroke="${col}" stroke-width="2" points="${s.map(r => `${sx(t(r.test_date))},${sy(Number(r.value_cmp))}`).join(' ')}"/>`;
      s.forEach(r => {
        const fat = r.kind === 'FAT';
        // biên bản đang nhập: hình thoi viền đậm
        if (r.kind === 'CUR') {
          const cx = sx(t(r.test_date)), cy = sy(Number(r.value_cmp)), d = 7;
          svg += `<polygon points="${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}" class="tc-hollow" stroke="${col}" stroke-width="3"><title>${esc(n)} — ${esc(r.test_date)} (${CUR_LABEL}, chưa lưu CSDL)\n${esc(fmt(r.value_cmp))} ${esc(unit)}${r.change_pct !== null ? `\nThay đổi so với khởi đầu: ${esc(fmt(r.change_pct, 2))} %` : ''}</title></polygon>`;
          return;
        }
        svg += marker(shapeOf[n], sx(t(r.test_date)), sy(Number(r.value_cmp)), fat ? 5 : 4.5, fat ? `class="tc-hollow" stroke="${col}" stroke-width="2"` : `fill="${col}" class="tc-mark"`, `<title>${esc(n)} — ${esc(r.test_date)} (${esc(Common.KIND_LABEL[r.kind] || r.kind)})\n${esc(fmt(r.value_cmp))} ${esc(unit)}${r.change_pct !== null ? `\nThay đổi so với khởi đầu: ${esc(fmt(r.change_pct, 2))} %` : ''}</title>`);
      });
    });
    spread(limLabels, 13, Tp + 10, H - B - 4).forEach(l => {
      svg += `<text x="${W - R - 4}" y="${l.y}" text-anchor="end" font-size="10.5" font-weight="600" ${l.col ? `fill="${l.col}" class="tc-halo"` : 'class="tc-halo tc-limit-ink"'} stroke-width="3" paint-order="stroke">${esc(l.text)}</text>`;
    });
    svg += '</svg>';
    const hasFc = Object.values(fcs).some(f => f.fc.ok);
    const legend = `<div class="legend">${names.map(n => `<span>${legendMark(shapeOf[n], colOf[n])}${esc(n)}</span>`).join('')}<span>${legendMark(names.length > 1 ? 'circle' : shapeOf[names[0]], '', true)}Xuất xưởng (FAT)</span>${pts.some(r => r.kind === 'CUR') ? `<span><i class="diamond"></i>${CUR_LABEL}</span>` : ''}`
      + (hasFc ? `<span>— — dự báo (độ dốc Sen) · vùng mờ: khoảng dự báo 95% · <span class="tc-limit-key">- - ngưỡng QĐ 1901</span>${names.length > 1 ? ' (màu theo pha)' : ''}</span>` : '') + '</div>';
    let tbl = '<div class="table-scroll"><table class="ftable"><thead><tr><th>Ngày</th><th>Lần TN</th><th>Thiết bị / pha</th><th>Giá trị đo</th><th>Nhiệt độ</th><th>Giá trị so sánh</th><th>Khởi đầu</th><th>% thay đổi</th><th>Đánh giá lúc đo</th></tr></thead><tbody>';
    pts.slice().sort((a, b) => a.test_date.localeCompare(b.test_date) || a.serial_no.localeCompare(b.serial_no)).forEach(r => {
      tbl += `<tr${r.kind === 'CUR' ? ' class="tr-current"' : ''}><td class="num">${esc(r.test_date)}</td><td>${r.kind === 'CUR' ? `<b>${CUR_LABEL}</b>` : esc(Common.KIND_LABEL[r.kind] || r.kind)}</td><td>${esc(r.serial_no)}${r.phase ? ' · ' + esc(r.phase) : ''}</td>
        <td class="num">${esc(fmt(r.value))} ${esc(r.unit || '')}</td><td class="num">${r.temp_c !== null ? esc(fmt(r.temp_c, 1)) + ' °C' : ''}</td>
        <td class="num">${esc(fmt(r.value_cmp))}${r.norm_temp_c !== null && r.value_norm !== null ? ` @${esc(fmt(r.norm_temp_c, 0))} °C` : ''}</td>
        <td class="num">${esc(fmt(r.base_value))}</td><td class="num">${r.change_pct !== null ? esc(fmt(r.change_pct, 2)) + ' %' : ''}</td>
        <td>${r.status ? `<span class="badge st-${r.status}">${ST[r.status]}</span>` : ''}</td></tr>`;
    });
    return svg + legend + forecastTableHTML(fcs, names, pts[0]) + tbl + '</tbody></table></div>';
  }

  // Dự báo từng đường (máy · pha): từ mốc khởi đầu (base_date của v_trend_delta), cùng cơ sở so sánh (quy đổi / thô) với lần đo mới nhất
  function forecastsOf(lines, names) {
    const out = {};
    if (!T.fcYears || !window.TrendForecast) return out;
    const L = window.Criteria ? Criteria.limits() : null;
    names.forEach(n => {
      const s = lines[n].slice().sort((a, b) => a.test_date.localeCompare(b.test_date));
      const last = s[s.length - 1];
      const same = s.filter(r => (r.cmp_basis || 'raw') === (last.cmp_basis || 'raw'));
      const since = last.base_date ? String(last.base_date).slice(0, 10) : null;
      const reset = same.find(r => r.test_date === since && r.baseline_reset) ? since : null;
      const limits = TrendForecast.limitsFor(last.item, last.param, last.base_value, L, last.config);
      out[n] = { fc: TrendForecast.forecast(same.map(r => ({ date: r.test_date, value: r.value_cmp })), T.fcYears, limits, { sinceDate: since }), reset, base: last.base_value, baseDate: since, baseKind: last.base_kind };
    });
    return out;
  }
  function forecastTableHTML(fcs, names, r0) {
    if (!T.fcYears) return '';
    const unit = r0.unit || '', vn = d => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
    const rows = names.filter(n => fcs[n]).map(n => {
      const { fc, baseDate, baseKind } = fcs[n];
      if (!fc.ok) return `<tr><td>${esc(n)}</td><td colspan="6" class="muted">Chưa đủ số liệu từ mốc khởi đầu (cần ≥ 2 lần đo khác ngày; kiểm định xu hướng cần ≥ 4).</td></tr>`;
      const mk = fc.trend, sen = fc.methods.sen, ols = fc.methods.ols;
      const dir = mk.direction === 'increasing' ? 'Tăng' : mk.direction === 'decreasing' ? 'Giảm' : mk.direction === 'insufficient' ? 'Chưa đủ số liệu' : 'Không rõ xu hướng';
      const w = TrendForecast.warning(fc);
      const c = (sen && sen.crossing) || (ols && ols.crossing);
      const cross = !c ? '<span class="muted">Không có ngưỡng</span>' : c.status === 'already_exceeded' ? '<b>Đã vượt</b>'
        : c.status === 'not_toward' ? 'Không đi về phía ngưỡng' : `${vn(c.date)} (~${fmt(c.yearsFromLast, 1)} năm)${c.significant ? '' : ' <span class="muted">— xu hướng chưa có ý nghĩa</span>'}`;
      return `<tr><td>${esc(n)}</td><td class="num">${fc.n}${fc.nBefore ? ` <span class="muted">(từ ${esc(vn(baseDate))}${baseKind ? ` · ${esc(Common.KIND_LABEL[baseKind] || baseKind)}` : ''})</span>` : ''}</td>`
        + `<td>${esc(dir)}${mk.direction !== 'insufficient' ? ` <span class="muted">p = ${esc(fmt(mk.p, 3))}</span>` : ''}</td>`
        + `<td class="num">${sen ? `${esc(fmt(sen.ratePerYear))}${sen.interval ? ` <span class="muted">[${esc(fmt(sen.interval.lower))}; ${esc(fmt(sen.interval.upper))}]</span>` : ''}` : ''}${fc.rateChange === 'faster' ? ' <span class="badge st-warn">gần đây nhanh hơn</span>' : ''}</td>`
        + `<td class="num">${ols ? `${esc(fmt(ols.forecastValue))}${ols.interval ? ` <span class="muted">[${esc(fmt(ols.interval.lower))}; ${esc(fmt(ols.interval.upper))}]</span>` : ''}` : ''}</td>`
        + `<td>${cross}</td><td>${w ? `<span class="badge st-${w.status === 'exceeded' ? 'fail' : 'warn'}">${w.status === 'exceeded' ? 'Đã vượt ngưỡng' : `Dự báo chạm ngưỡng ${esc(vn(w.date))}`}</span>` : ''}</td></tr>`;
    }).join('');
    return `<h3>Dự báo xu hướng ${T.fcYears} năm (tham khảo)</h3><div class="table-scroll"><table class="ftable"><thead><tr><th>Thiết bị / pha</th><th>Số lần đo</th><th>Xu hướng (Mann–Kendall)</th>`
      + `<th>Tốc độ Sen (${esc(unit)}/năm) [KTC 95%]</th><th>Dự báo sau ${T.fcYears} năm [khoảng 95%]</th><th>Chạm ngưỡng QĐ 1901</th><th>Cảnh báo</th></tr></thead><tbody>${rows}</tbody></table></div>`
      + '<div class="hint-text">Dự báo dùng các lần đo từ <b>mốc khởi đầu</b> (lần sau sửa chữa được lấy làm khởi đầu mới → xuất xưởng → sau lắp đặt → lần sớm nhất). '
      + 'Ngưỡng tính từ giá trị khởi đầu theo tiêu chí xu hướng QĐ 1901 (R60 giảm, tgδ tăng, C / R một chiều / P0 lệch). Chỉ cảnh báo khi xu hướng có ý nghĩa thống kê (p < 0,05) '
      + 'và mốc chạm ngưỡng nằm trong số năm dự báo. Đây là công cụ <b>tham khảo</b> (giả định tốc độ thay đổi không đổi), không thay đánh giá tổng hợp theo Điều 3 QĐ 1901.</div>';
  }

  // Các chuỗi có % thay đổi lớn nhất ở lần đo mới nhất — gợi ý chỗ cần xem kỹ
  function topChangesHTML() {
    if (!T.data) return '';
    const last = {};
    T.data.forEach(r => {
      if (r.change_pct === null || r.kind === 'FAT') return;
      const k = seriesKey(r) + '|' + r.equipment_id + '|' + r.phase;
      if (!last[k] || r.test_date > last[k].test_date) last[k] = r;
    });
    const top = Object.values(last).filter(r => Math.abs(r.change_pct) > 0).sort((a, b) => Math.abs(b.change_pct) - Math.abs(a.change_pct)).slice(0, 25);
    if (!top.length) return '';
    let h = '<h3>Thay đổi lớn nhất so với giá trị khởi đầu (lần đo gần nhất)</h3><div class="table-scroll"><table class="ftable"><thead><tr><th>Chuỗi</th><th>Thiết bị / pha</th><th>Ngày</th><th>Giá trị</th><th>Khởi đầu</th><th>% thay đổi</th><th></th></tr></thead><tbody>';
    top.forEach(r => {
      h += `<tr><td>${esc(ITEM[r.item] || r.item)} · ${esc(r.param)}${r.config ? ' · ' + esc(r.config) : ''}${r.tap ? ' · nấc ' + esc(r.tap) : ''}</td><td>${esc(r.serial_no)}${r.phase ? ' · ' + esc(r.phase) : ''}</td>
        <td class="num">${esc(r.test_date)}</td><td class="num">${esc(fmt(r.value_cmp))}</td><td class="num">${esc(fmt(r.base_value))}</td><td class="num"><b>${esc(fmt(r.change_pct, 2))} %</b></td>
        <td><button class="btn small" data-act="dbSeries" data-key="${esc(seriesKey(r))}">Xem</button></td></tr>`;
    });
    return h + '</tbody></table></div>';
  }

  async function loadTrend() {
    if (!T.eqId) return;
    const ids = [T.eqId].concat(T.withChildren ? T.equipment.filter(e => e.parent_id === T.eqId).map(e => e.id) : []);
    const key = ids.join(',');
    if (T.loadedFor !== key) {
      T.data = null; T.dataErr = null; refreshTrend();
      try {
        T.data = (await DB.trend(ids)).map(r => Object.assign(r, { test_date: String(r.test_date).slice(0, 10) }));
        T.loadedFor = key;
      } catch (e) { T.data = null; T.dataErr = e; }
    }
    refreshTrend();
  }
  function refreshTrend() {
    const s = $('#trSeries'); if (s) s.innerHTML = seriesOptions();
    const c = $('#trChart'); if (c) c.innerHTML = chartHTML();
    const t = $('#trTop'); if (t) t.innerHTML = topChangesHTML();
  }

  async function afterRender(page) {
    // rời trang Xu hướng: bỏ điểm "biên bản đang nhập" và nút quay lại (mở lại từ icon ô sẽ lấy số mới)
    if (page !== 'trend') { T.current = null; T.back = null; }
    if (page === 'db' && DB.user && DB.role !== 'none' && !sessions && !busy) loadSessions();
    if (page === 'db' && DB.user) {
      await Catalog.load(false);
      const w = $('#bayPicker'); if (w) { w.innerHTML = Catalog.bayPickerHTML(); Catalog.bindBayPicker(); }
    }
    if (page === 'trend' && DB.user) {
      if (!T.equipment) {
        T.eqErr = null;
        try { T.equipment = await DB.listEquipment(); } catch (e) { T.equipment = []; T.eqErr = e; refreshTrend(); }
        const main = T.equipment.find(e => !e.parent_id && e.serial_no === App.state.v['meta.serial']);
        if (!T.eqId) T.eqId = main ? main.id : ((T.equipment.find(e => !e.parent_id) || {}).id || '');
        const sel = $('#trEq'); if (sel) sel.innerHTML = eqOptions();
      }
      // mở từ icon xu hướng của một ô: chọn máy theo số chế tạo của cột pha và chuỗi số liệu của ô đó
      if (T.pending) {
        const p = T.pending; T.pending = null;
        const eq = T.equipment.find(e => !e.parent_id && String(e.serial_no || '').trim() === String(p.serial_no || '').trim());
        if (eq) { T.eqId = eq.id; T.series = p.series; const sel = $('#trEq'); if (sel) sel.innerHTML = eqOptions(); }
        else App.toast(`Chưa có thiết bị số chế tạo ${p.serial_no} trong CSDL`, true);
      }
      if (!$('#trEq')) return; // đã chuyển trang trong lúc tải danh sách thiết bị
      $('#trEq').onchange = e => { T.eqId = e.target.value; loadTrend(); };
      $('#trKids').onchange = e => { T.withChildren = e.target.checked; loadTrend(); };
      $('#trSeries').onchange = e => { T.series = e.target.value; refreshTrend(); };
      $('#trYears').onchange = e => { T.fcYears = Number(e.target.value) || 0; refreshTrend(); };
      loadTrend();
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
        sessions = null; T.equipment = null; T.loadedFor = ''; Catalog.reset();
        App.toast(DB.client ? 'Đã lưu cấu hình kết nối' : 'Thiếu URL hoặc key', !DB.client);
      } else if (act === 'dbGoCatalog') {
        busy = false; App.go('catalog'); return;
      } else if (act === 'dbSignOut') {
        busy = false; await AuthUI.signOut(); return;
      } else if (act === 'dbSave' || act === 'dbSaveFinal' || act === 'dbSaveAsNew') {
        const st = App.state, asNew = act === 'dbSaveAsNew';
        App.recompute();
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
        if (prevDb && prevDb.sessionId === r.id && prevDb.fieldRev != null) st.db.fieldRev = prevDb.fieldRev;
        if (window.FieldTripUI) FieldTripUI.reset();
        // file đính kèm (báo cáo SFRA) lên Storage để mở biên bản trên máy khác vẫn có phụ lục
        try { await AppendixUI.afterDbSave(st); } catch (err) { App.toast('Đã lưu biên bản nhưng chưa lưu được file phụ lục SFRA: ' + err.message, true); }
        Catalog.reset();
        App.persist(); sessions = null; T.loadedFor = '';
        App.toast(`${SaveConflictUI.doneText(r)}: ${r.n} giá trị đo`);
      } else if (act === 'dbImportFactory') {
        const FX = App.FXfile;
        if (!FX) throw new Error('Chưa nạp file số liệu xuất xưởng (.xlsx) — nạp ở mục 0');
        // file gốc đang dùng (nhúng hoặc nạp trên máy) lưu kèm số liệu
        const cur = (App.factories || []).find(x => x.api === FX);
        const blob = cur ? App.factoryBlob(cur.name) : null;
        const out = await Records.importFactory(App.state, FX, blob, App.state.cfg.bayId || null);
        Catalog.reset();
        sessions = null; T.loadedFor = ''; T.equipment = null;
        App.toast(`Đã nhập Test report: ${out.map(o => `${o.serial} (${o.n} giá trị)`).join(', ')}`);
      } else if (act === 'dbRefresh') {
        sessions = null;
      } else if (act === 'dbReviewPdf') {
        const row = await DB.loadSession(btn.dataset.id);
        if (!row.app_state) throw new Error('Biên bản này không có dữ liệu biểu mẫu để mở lại');
        const files = await DB.listDocs(row.id);
        const source = files.find(d => d.kind === 'BBTN_PDF');
        if (!source) throw new Error('Phiên này chưa lưu PDF BBTN gốc. Mở “Tài liệu” để kiểm tra tệp đã đính kèm.');
        const blob = await DB.downloadDoc(source.storage_path);
        App.openState(row.app_state, { sessionId: row.id, equipmentId: row.equipment_id, savedAt: row.updated_at }, {
          blob, fileName: source.file_name, returnTo: 'db',
        });
        try { await AppendixUI.ensureFiles(App.state); } catch (err) { App.toast('Không tải được file phụ lục SFRA từ CSDL: ' + err.message, true); }
        App.toast('Đã mở biểu mẫu cạnh PDF gốc');
        busy = false; return;
      } else if (act === 'dbOpen' || act === 'dbExport') {
        const row = await DB.loadSession(btn.dataset.id);
        if (!row.app_state) throw new Error('Biên bản này không có dữ liệu biểu mẫu (nhập từ Test report)');
        App.openState(row.app_state, { sessionId: row.id, equipmentId: row.equipment_id, savedAt: row.updated_at, fieldRev: Number(row.field_rev) || 0 });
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
        sessions = null; T.loadedFor = '';
        App.toast('Đã xóa biên bản');
      } else if (act === 'dbTrendOf') {
        T.eqId = btn.dataset.eq; T.loadedFor = '';
        busy = false; App.go('trend'); return;
      } else if (act === 'dbTrendBack') {
        const back = T.back; T.back = null; busy = false;
        if (back) App.focusCell(back.sec, back.key);
        return;
      } else if (act === 'dbSeries') {
        T.series = btn.dataset.key; refreshTrend(); window.scrollTo(0, 0);
        busy = false; return;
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

  function reset() { sessions = null; sessErr = null; docs = {}; T.equipment = null; T.eqErr = null; T.data = null; T.dataErr = null; T.loadedFor = ''; T.eqId = ''; }
  States.onRetry('dbSessions', () => { sessions = null; const el = $('#dbSessions'); if (el) el.innerHTML = sessionsHTML(); return loadSessions(); });
  States.onRetry('trend', () => { T.loadedFor = ''; T.dataErr = null; return loadTrend(); });
  States.onRetry('trendEq', () => { T.equipment = null; T.eqErr = null; App.render(); });
  // Mở trang Xu hướng cho chuỗi số liệu của một ô (icon xu hướng tại ô): target { item, param, config, tap, serial_no, phase }
  function openSeries(target, back, current) {
    T.pending = { serial_no: target.serial_no, series: seriesKey(target) };
    T.back = back || null;
    T.current = current || null;
    App.go('trend');
  }

  window.DbUI = { renderDb, renderTrend, afterRender, action, reset, ITEM, openSeries, lockSaveButtons };
})();
