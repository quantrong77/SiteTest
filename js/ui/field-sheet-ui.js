// Nhập từ phiếu hiện trường (Google Sheet, tools/gsheet): người dùng tải file .xlsx của bảng tính, chọn ở bước
// "Lần thí nghiệm"; app tìm phiếu của đúng thiết bị, hiện bảng đối chiếu rồi điền vào biên bản đang mở.
// Không ghi đè: ô mới điền, ô trùng bỏ qua, ô khác số chỉ lấy theo phiếu khi người dùng tích chọn.
// Trang Danh mục: nút chép danh mục thiết bị để dán vào tab DM_THIETBI (phiếu mang mã thiết bị → khớp đúng thiết bị).
// Đọc file: js/data/field-sheet-xlsx.js; đối chiếu: js/domain/field-sheet.js.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MAX_ROWS = 400; // bảng "ô mới" hiện tối đa bấy nhiêu dòng
  let A = null, fileName = '', list = [], sel = 0, P = null, take = new Set(), markSkip = true;

  function buttonHTML() {
    return '<h3>Phiếu nhập liệu hiện trường</h3><div class="hint-text">Số liệu đã nhập trên Google Sheet "Phiếu hiện trường": '
      + 'ở Google Sheet chọn Tệp → Tải xuống → Microsoft Excel (.xlsx), rồi chọn file đó ở đây. App chỉ điền ô còn trống; '
      + 'ô đã có số khác phiếu thì để bạn chọn.</div>'
      + '<div class="row-actions"><button class="btn" type="button" data-fsheet="pick">Nhập từ phiếu hiện trường (.xlsx)…</button></div>';
  }
  function catalogButtonHTML() {
    return '<div class="row-actions"><button class="btn small" type="button" data-fsheet="catalog" '
      + 'title="Chép danh sách thiết bị (kèm mã thiết bị) để dán vào ô A2 của tab DM_THIETBI trên Google Sheet Phiếu hiện trường">'
      + 'Chép danh mục cho phiếu hiện trường</button></div>';
  }

  function ctxOf(st) {
    const v = st.v || {}, ps = (st.cfg && st.cfg.ps) || {};
    return {
      eqId: (st.db && st.db.equipmentId) || '',
      serials: [v['meta.serial'], v['meta.serialB'], v['meta.serialC'], ps.A, ps.B, ps.C].filter(x => String(x || '').trim()),
      project: v['meta.project'], site: v['meta.site'], date: v['meta.date'],
    };
  }

  async function open(file, app) {
    A = app;
    fileName = file.name;
    const st = A.state;
    await Libs.need('XLSX');
    const found = FieldSheetXlsx.read(await file.arrayBuffer(), (st.cfg && st.cfg.decSep) || ',');
    if (!found.length) {
      A.toast('File không có phiếu hiện trường. Ở Google Sheet "Phiếu hiện trường" chọn Tệp → Tải xuống → Microsoft Excel (.xlsx) rồi chọn lại file đó.', 'warn');
      return;
    }
    const ctx = ctxOf(st), type = EquipmentTypes.codeOf(st);
    list = found.map(x => Object.assign({}, x, FieldSheet.match(x.sheet, ctx), { typeOk: x.sheet.type === type }))
      .sort((a, b) => (b.typeOk - a.typeOk) || (b.score - a.score) || a.name.localeCompare(b.name, 'vi'));
    select(0);
    const dlg = /** @type {HTMLDialogElement} */ ($('#fsDialog'));
    if (dlg && !dlg.open) dlg.showModal();
  }

  function select(i) {
    sel = i;
    const st = A.state;
    const x = list[sel], type = EquipmentTypes.codeOf(st);
    // phiếu MC nhiều chỗ cắt: đối chiếu với biểu mẫu theo cấu hình của phiếu (số chỗ cắt, PIR, tụ phân áp…)
    const patch = x.typeOk ? FieldSheet.cfgPatch(x.sheet, st.cfg) : [];
    let schema = A.schema;
    if (patch.length) {
      const T = EquipmentTypes.get(type);
      schema = T.buildSchema(T.normalizeCfg(Object.assign({}, st.cfg, Object.fromEntries(patch))));
    }
    P = FieldSheet.plan(schema, { v: st.v, cfg: st.cfg, type }, x.sheet);
    P.cfgPatch = patch;
    take = new Set(); markSkip = true;
    render();
  }

  function optionText(x) {
    const s = x.sheet, info = s.info;
    return [x.name, s.label, info.tiendo && `đã nhập ${info.tiendo}`, info.trangthai, !x.typeOk && 'khác loại thiết bị', x.typeOk && x.other && 'có thể của thiết bị khác']
      .filter(Boolean).join(' — ');
  }

  function render() {
    const x = list[sel], s = x.sheet, st = A.state;
    const typeName = t => (EquipmentTypes.has(t) ? EquipmentTypes.get(t).label : t);
    let h = '<div class="ad-body cpc"><h2 id="fsTitle">Nhập từ phiếu hiện trường</h2>'
      + `<p class="ad-lead">File <b>${esc(fileName)}</b> có ${list.length} phiếu. Chọn phiếu của thiết bị đang lập biên bản; app xếp phiếu khớp nhất lên đầu `
      + '(theo mã thiết bị, số chế tạo, trạm, ngày).</p>'
      + `<div class="fields"><div class="field span-2"><label for="fsPick">Phiếu</label><select id="fsPick" data-fsheet="sel" class="fill-w">${list.map((y, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(optionText(y))}</option>`).join('')}</select></div></div>`;
    if (!x.typeOk && FieldSheet.isManual(s.template)) {
      h += `<div class="callout warn">Phiếu “${esc(s.label)}” là mẫu chỉ có trên Google Sheet: app chưa có biên bản ${esc(typeName(s.type))}. `
        + 'Dùng phiếu trên sheet (đã có cột Đánh giá nhanh) để lập BBTN.</div>';
    } else if (!x.typeOk) {
      h += `<div class="callout bad">Phiếu theo mẫu “${esc(s.label)}” (${esc(typeName(s.type))}), còn biên bản đang mở là ${esc(typeName(EquipmentTypes.codeOf(st)))}. `
        + 'Chọn phiếu khác, hoặc mở / lập biên bản đúng loại thiết bị rồi nhập lại.</div>';
    } else if (x.other) {
      const sn = ['meta.serial', 'meta.serialB', 'meta.serialC'].map(k => s.values[k]).filter(Boolean).join(', ');
      h += `<div class="callout warn">Phiếu này có thể của thiết bị khác${sn ? ` (số chế tạo trên phiếu: ${esc(sn)})` : ''}. Kiểm tra lại trước khi điền.</div>`;
    }
    if (s.version > 1) h += '<div class="callout warn">Phiếu tạo bằng mẫu mới hơn bản app này. Tải lại app để có bản mới nhất rồi nhập lại.</div>';
    if (x.typeOk) h += planHTML();
    const n = x.typeOk ? FieldSheet.changes(P, take, markSkip) : null;
    const cnt = n ? Object.keys(n.v).length + n.cfg.length : 0;
    h += `<div class="row-actions end"><button class="btn" type="button" data-fsheet="cancel">Hủy</button>`
      + `<button class="btn primary" type="button" data-fsheet="apply" ${n && (cnt || n.skip.length) ? '' : 'disabled'}>${cnt ? `Điền ${cnt} ô vào biên bản` : 'Điền vào biên bản'}</button></div></div>`;
    $('#fsPanel').innerHTML = h;
  }

  function planHTML() {
    const c = P.counts;
    let h = '';
    if (P.cfgPatch && P.cfgPatch.length) {
      const cfg = A.state.cfg || {};
      h += '<div class="callout warn">Cấu hình biên bản sẽ đổi theo phiếu: '
        + P.cfgPatch.map(([k, v]) => { const t = FieldSheet.cfgText(k, cfg[k], v); return `${esc(t.label)} <b>${esc(t.cur)} → ${esc(t.val)}</b>`; }).join('; ')
        + '.</div>';
    }
    h += `<p><b>${c.new}</b> ô mới sẽ điền · <b>${c.same}</b> ô trùng số (bỏ qua) · <b>${c.diff}</b> ô khác số với biên bản</p>`;
    if (!P.rows.length) h += '<div class="callout warn">Phiếu chưa có số liệu nào ở các hạng mục đang thực hiện.</div>';
    const diff = P.rows.filter(r => r.kind === 'diff');
    if (diff.length) {
      h += '<h3>Ô khác số — mặc định giữ số của biên bản</h3><div class="hint-text">Tích ô nào muốn lấy theo phiếu.</div>'
        + `<label class="hint-text check-row"><input type="checkbox" data-fsheet="takeAll" ${take.size === diff.length ? 'checked' : ''}> Lấy theo phiếu tất cả ${diff.length} ô</label>`
        + '<div class="ftable-wrap"><table class="ftable cpc-tbl"><thead><tr><th>Lấy theo phiếu</th><th>Hạng mục</th><th>Ô</th><th>Biên bản</th><th>Phiếu</th></tr></thead><tbody>'
        + diff.map(r => `<tr><td><input type="checkbox" data-fsheet="take" data-k="${esc(r.key)}" ${take.has(r.key) ? 'checked' : ''} aria-label="Lấy theo phiếu: ${esc(r.label)}"></td>`
          + `<td>${esc(r.secTitle)}</td><td>${esc(r.label)}</td><td class="num">${esc(r.cur)}</td><td class="num">${esc(r.val)}</td></tr>`).join('')
        + '</tbody></table></div>';
    }
    const fresh = P.rows.filter(r => r.kind === 'new');
    if (fresh.length) {
      h += `<details><summary>Xem ${fresh.length} ô mới</summary><div class="ftable-wrap"><table class="ftable cpc-tbl"><thead><tr><th>Hạng mục</th><th>Ô</th><th>Giá trị</th></tr></thead><tbody>`
        + fresh.slice(0, MAX_ROWS).map(r => `<tr><td>${esc(r.secTitle)}</td><td>${esc(r.label)}</td><td class="num">${esc(r.val)}</td></tr>`).join('')
        + (fresh.length > MAX_ROWS ? `<tr><td colspan="3" class="muted">… và ${fresh.length - MAX_ROWS} ô nữa</td></tr>` : '')
        + '</tbody></table></div></details>';
    }
    if (P.skipSecs.length) {
      h += `<label class="hint-text check-row"><input type="checkbox" data-fsheet="skip" ${markSkip ? 'checked' : ''}> Đánh dấu <b>không thực hiện</b> các hạng mục đã bỏ tích trên phiếu: `
        + `${esc(P.skipSecs.map(id => P.secTitle[id] || id).join('; '))}</label>`;
    }
    if (P.unknown.length) {
      h += `<details><summary>${P.unknown.length} ô trên phiếu không có trong biểu mẫu biên bản đang dùng — bỏ qua</summary>`
        + '<div class="hint-text">Thường do phiếu theo mẫu khác cấu hình biên bản (vd mẫu 3 pha / 1 pha, số cuộn thứ cấp). '
        + 'Đổi cấu hình ở bước Mẫu &amp; cấu hình rồi nhập lại nếu cần.</div>'
        + `<p class="hint-text">${esc(P.unknown.slice(0, 60).join(', '))}${P.unknown.length > 60 ? '…' : ''}</p></details>`;
    }
    return h;
  }

  function setPath(o, path, val) {
    const ks = String(path).split('.');
    let x = o;
    ks.slice(0, -1).forEach(k => { if (!x[k] || typeof x[k] !== 'object') x[k] = {}; x = x[k]; });
    x[ks[ks.length - 1]] = val;
  }

  async function apply() {
    const st = A.state, x = list[sel];
    if (!x.typeOk) return;
    const ch = FieldSheet.changes(P, take, markSkip);
    const n = Object.keys(ch.v).length + ch.cfg.length;
    const kept = P.counts.diff - [...take].length;
    /** @type {HTMLDialogElement} */ ($('#fsDialog')).close();
    await A.track('Nhập phiếu hiện trường', () => {
      Object.assign(st.v, ch.v);
      ch.cfg.forEach(([p, val]) => setPath(st.cfg, p, val));
      if (ch.skip.length) { st.cfg.skip = Object.assign({}, st.cfg.skip); ch.skip.forEach(id => { st.cfg.skip[id] = true; }); }
      // phiếu tạo từ DM_THIETBI có mã thiết bị CSDL: thiết bị tạo trước (chưa có số chế tạo) nhận số thật khi lưu biên bản
      const eqid = String((x.sheet.info || {}).eqid || '').trim();
      if (eqid && !(st.cfg.eqClaim && Object.keys(st.cfg.eqClaim).length)) st.cfg.eqClaim = { '': eqid };
    });
    A.rebuild(ch.cfg.length > 0);
    const more = [ch.skip.length && `đánh dấu không thực hiện ${ch.skip.length} hạng mục`, kept > 0 && `giữ ${kept} ô khác số của biên bản`].filter(Boolean);
    A.toast(`Đã điền ${n} ô từ phiếu ${x.name}${more.length ? `; ${more.join('; ')}` : ''}.`);
  }

  // Trang Danh mục: chép danh mục (TSV, không có hàng tiêu đề) để dán vào ô A2 của DM_THIETBI; không chép được thì tải .xlsx
  async function copyCatalog(app) {
    const classOf = {};
    EquipmentTypes.list().forEach(t => { classOf[t.classCode] = t.code; });
    let eqs;
    try { eqs = await DB.listEquipment(); } catch (err) { app.toast('Không tải được danh mục thiết bị: ' + err.message, true); return; }
    const rows = FieldSheet.catalogRows(eqs, c => classOf[c] || '');
    if (!rows.length) { app.toast('Danh mục chưa có thiết bị chính đang lắp thuộc loại có mẫu phiếu (MBA, KH, MC, TU, TI, CSV, DCL).', 'warn'); return; }
    const tsv = rows.map(r => r.map(c => String(c).replace(/[\t\r\n]+/g, ' ')).join('\t')).join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      app.toast(`Đã chép ${rows.length} thiết bị. Mở tab DM_THIETBI trên Google Sheet, chọn ô A2 rồi dán (Ctrl+V).`);
    } catch (_) {
      await Libs.need('XLSX');
      app.download(FieldSheetXlsx.catalogBlob(rows), 'DM_THIETBI.xlsx');
      app.toast(`Trình duyệt không cho chép — đã tải DM_THIETBI.xlsx (${rows.length} thiết bị). Mở file, chép các dòng rồi dán vào ô A1 của DM_THIETBI.`);
    }
  }

  document.addEventListener('change', e => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (el && el.id === 'fileFieldSheet') {
      const f = el.files && el.files[0]; el.value = '';
      if (f && window.App) open(f, window.App).catch(err => window.App.toast('Lỗi đọc phiếu hiện trường: ' + err.message, true));
      return;
    }
    if (!el.dataset || !el.dataset.fsheet || !P) return;
    const k = el.dataset.fsheet;
    if (k === 'sel') { select(+el.value); return; }
    if (k === 'take') { if (el.checked) take.add(el.dataset.k || ''); else take.delete(el.dataset.k || ''); }
    else if (k === 'takeAll') {
      take = el.checked ? new Set(P.rows.filter(r => r.kind === 'diff').map(r => r.key)) : new Set();
      document.querySelectorAll('#fsPanel input[data-fsheet="take"]').forEach(x => { /** @type {HTMLInputElement} */ (x).checked = el.checked; });
    } else if (k === 'skip') markSkip = el.checked;
    else return;
    updateFoot();
  });

  // chỉ cập nhật ô "tất cả" và nút Điền (không vẽ lại bảng: giữ vị trí cuộn của hộp thoại)
  function updateFoot() {
    const all = /** @type {HTMLInputElement|null} */ ($('#fsPanel input[data-fsheet="takeAll"]'));
    if (all) all.checked = take.size === P.counts.diff;
    const n = FieldSheet.changes(P, take, markSkip), cnt = Object.keys(n.v).length + n.cfg.length;
    const btn = /** @type {HTMLButtonElement|null} */ ($('#fsPanel button[data-fsheet="apply"]'));
    if (btn) { btn.disabled = !(cnt || n.skip.length); btn.textContent = cnt ? `Điền ${cnt} ô vào biên bản` : 'Điền vào biên bản'; }
  }
  document.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button[data-fsheet]');
    if (!b) return;
    const k = /** @type {HTMLElement} */ (b).dataset.fsheet;
    if (k === 'pick') /** @type {HTMLInputElement} */ ($('#fileFieldSheet')).click();
    else if (k === 'catalog') copyCatalog(window.App);
    else if (k === 'cancel') /** @type {HTMLDialogElement} */ ($('#fsDialog')).close();
    else if (k === 'apply') apply().catch(err => A.toast('Lỗi điền số liệu từ phiếu: ' + err.message, true));
  });

  // ---------- Trang "Phiếu hiện trường" (thanh bên, mục PH) ----------
  // Link form nhập trên điện thoại (Web App của Apps Script, tools/gsheet/apps-script/NhapLieu.gs) và link file Google Sheet:
  // mỗi máy lưu riêng (LocalStore); chỉ nhận đúng dạng link của Google để không mở nhầm trang lạ.
  const LS_FORM = 'fieldSheet.formUrl', LS_BOOK = 'fieldSheet.bookUrl';
  const FORM_RE = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/(?:exec|dev)(?:\?[^\s"'<>]*)?$/;
  const BOOK_RE = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+(?:\/[^\s"'<>]*)?$/;
  const LINKS = {
    form: { key: LS_FORM, re: FORM_RE, open: 'Mở form nhập', bad: 'Link form phải có dạng script.google.com/macros/s/…/exec (bắt đầu bằng https)' },
    book: { key: LS_BOOK, re: BOOK_RE, open: 'Mở Google Sheet', bad: 'Link file phải có dạng docs.google.com/spreadsheets/d/… (bắt đầu bằng https)' },
  };
  const linkOf = k => { const u = String(LocalStore.get(LINKS[k].key) || '').trim(); return LINKS[k].re.test(u) ? u : ''; };
  function linkActs(k) {
    const u = linkOf(k), L = LINKS[k];
    return (u ? `<a class="btn primary" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${L.open}</a>` : `<button class="btn primary" type="button" disabled>${L.open}</button>`)
      + `<button class="btn" type="button" data-fsheet="copyLink" data-link="${k}" ${u ? '' : 'disabled'}>Chép link</button>`;
  }
  function linkField(k, label, ph) {
    return `<div class="fields"><div class="field span-2"><label for="fsLink-${k}">${label}</label>`
      + `<input id="fsLink-${k}" type="url" inputmode="url" autocomplete="off" spellcheck="false" data-fsheet="link" data-link="${k}" value="${esc(linkOf(k))}" placeholder="${esc(ph)}"></div></div>`
      + `<div class="hint-text" id="fsLinkMsg-${k}" aria-live="polite"></div><div class="row-actions" id="fsLinkActs-${k}">${linkActs(k)}</div>`;
  }
  function page() {
    return '<section class="panel"><div class="panel-head ph"><span class="secno">PH</span><div class="ph-title"><h2>Phiếu hiện trường</h2><span class="en">Google Sheet</span></div></div>'
      + '<div class="hint-text">Nhập số đo tại hiện trường trên file Google Sheet dùng chung, rồi đưa vào biên bản. '
      + 'Cách làm từng bước và lưu đồ: bấm <b>?</b> ở góc trên (hoặc F1).</div>'
      + '<h3>Nhập trên điện thoại</h3><div class="hint-text">Form nhập từng ô cỡ lớn: chỉ hiện ô cần nhập, bàn phím số tự bật, '
      + 'báo khi số lệch nhiều so với pha khác, không ghi đè ô người khác vừa sửa, mất sóng thì giữ lại và gửi khi có mạng. '
      + 'Người mở phải được chia sẻ file Google Sheet (quyền Người chỉnh sửa). Trên điện thoại: mở link → Chia sẻ → <b>Thêm vào Màn hình chính</b>.</div>'
      + linkField('form', 'Link form nhập (lấy ở Google Sheet: menu Phiếu hiện trường → Form nhập trên điện thoại)', 'script.google.com/macros/s/…/exec')
      + '<h3>File Google Sheet (văn phòng)</h3><div class="hint-text">Tạo phiếu ở tab HOME, theo dõi tiến độ, tải về .xlsx.</div>'
      + linkField('book', 'Link file Google Sheet', 'docs.google.com/spreadsheets/d/…')
      + '<h3>Đưa số liệu vào biên bản</h3><div class="hint-text">Ở Google Sheet chọn Tệp → Tải xuống → Microsoft Excel (.xlsx). '
      + 'Mở hoặc lập biên bản của thiết bị, rồi ở bước ③ bấm <b>Nhập từ phiếu hiện trường (.xlsx)…</b>.</div>'
      + '<div class="row-actions"><button class="btn" type="button" data-nav="general" data-setup="test">Mở bước ③ Lần thí nghiệm</button></div>'
      + '<h3>Danh mục cho tab DM_THIETBI</h3><div class="hint-text">Cần đăng nhập CSDL. Dán vào ô A2 của tab DM_THIETBI.</div>'
      + catalogButtonHTML()
      + '</section>';
  }
  function saveLink(el) {
    const k = el.dataset.link || '', L = LINKS[k];
    if (!L) return;
    const u = String(el.value || '').trim(), ok = !u || L.re.test(u);
    if (ok) LocalStore.set(L.key, u || null);
    el.setAttribute('aria-invalid', ok ? 'false' : 'true');
    const msg = $(`#fsLinkMsg-${k}`), acts = $(`#fsLinkActs-${k}`);
    if (msg) msg.textContent = ok ? (u ? 'Đã lưu link trên máy này.' : '') : L.bad;
    if (acts) acts.innerHTML = linkActs(k);
  }
  document.addEventListener('change', e => {
    const el = /** @type {HTMLInputElement} */ (e.target);
    if (el && el.dataset && el.dataset.fsheet === 'link') saveLink(el);
  });
  document.addEventListener('click', e => {
    const b = /** @type {HTMLElement} */ (e.target).closest('button[data-fsheet="copyLink"]');
    if (!b) return;
    const u = linkOf(/** @type {HTMLElement} */ (b).dataset.link || '');
    if (!u || !window.App) return;
    navigator.clipboard.writeText(u).then(() => window.App.toast('Đã chép link. Gửi cho người cùng nhóm (họ cần được chia sẻ file Google Sheet).'),
      () => window.App.toast('Trình duyệt không cho chép — chọn ô link rồi chép tay.', true));
  });

  window.FieldSheetUI = { buttonHTML, catalogButtonHTML, open, page, LINK_RE: { form: FORM_RE, book: BOOK_RE } };
})();
