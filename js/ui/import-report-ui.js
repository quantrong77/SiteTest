// Nhập BBTN cũ theo lô. Dữ liệu được lưu nháp tự động; PDF có thể soát cạnh sau.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  let items = [], busy = false;
  const LAYOUT_NAME = { '1P': 'MBA 500 kV theo pha', '3P': 'MBA 500 kV chung 3 pha', '110': 'MBA 3 pha 110–220 kV', KH: 'Kháng dầu', MC: 'Máy cắt SF6' };

  function activeState(it, A) {
    return it && A.state && A.state.imported && A.state.imported.importId === it.id ? A.state : it && it.state;
  }

  // Loại thiết bị của một biên bản (biên bản cũ không ghi loại → MBA)
  const typeOf = state => EquipmentTypes.get(EquipmentTypes.codeOf(state));

  function measuredCount(state) {
    const T = typeOf(state), schema = T.buildSchema(state.cfg), res = T.evaluate(state, null, schema);
    return T.toRows.fieldRows(state, res, schema).rows.filter(r => r.value !== null).length;
  }

  // Trùng: cùng số chế tạo + ngày thí nghiệm với file khác trong lô (dupList), hoặc file đã có trong CSDL (dup: bản hiệu lực
  // cùng máy theo số BB chuẩn hóa, không có thì theo ngày — DB.findExisting). File đã có thì không tự lưu thêm bản:
  // Soát mở BẢN ĐÃ LƯU (it.saved), "Đọc lại & so sánh" ghi các ô chọn vào bản đó, "Lần khác / thay thế…" hỏi lý do.
  // Mọi lần lưu qua save_session (js/domain/session-save.js) — CSDL không tạo bản trùng.
  const dupKey = st => `${Common.serialKey(st.v['meta.serial'])}|${Common.isoDate(st.v['meta.date']) || ''}`;
  const dupPending = it => !!(it && !it.saved && (it.dup || (it.dupList && !it.dupChoice)));
  function markListDups(A) {
    const seen = new Map();
    items.forEach(it => {
      const st = activeState(it, A);
      it.dupList = '';
      if (!st || it.error || !st.v || !String(st.v['meta.serial'] || '').trim() || !Common.isoDate(st.v['meta.date'])) return;
      const k = dupKey(st);
      if (seen.has(k)) it.dupList = seen.get(k).file; else seen.set(k, it);
    });
  }
  async function checkDbDup(it, A) {
    const st = activeState(it, A);
    if (!window.DB || !DB.user || !DB.findExisting || it.saved) { if (it) it.dup = null; return; }
    try {
      const r = await DB.findExisting(String(st.v['meta.serial']).trim(), reportNoOf(it, st), Common.isoDate(st.v['meta.date']));
      const mine = st.db && st.db.sessionId;
      it.dup = r && r.id !== mine ? r : null;
    } catch (e) { it.dup = null; }
  }
  const reportNoOf = (it, st) => it.reportNo || (st && st.imported && st.imported.reportNo) || '';
  const statusText = s => s === 'final' ? 'đã chốt' : s === 'superseded' ? 'đã thay thế' : 'nháp';

  // Số liệu xuất xưởng cho biên bản nhập: chỉ file có đúng số chế tạo; "Chưa có số liệu xuất xưởng" → không dùng.
  // Không lấy test report của máy khác (dù cùng chủng loại).
  function fxFor(st, A) {
    const sn = String(st && st.v && st.v['meta.serial'] || '').trim();
    if (!sn || st.cfg.noFactory) return null;
    const hit = (A.factories || []).find(x => x.api && x.api.has && x.api.has(sn));
    return hit ? hit.api : null;
  }
  function fxCell(it, A) {
    const st = activeState(it, A);
    if (!st || it.error || it.processing || !String(st.v && st.v['meta.serial'] || '').trim()) return '';
    if (fxFor(st, A)) return '<div class="note">Có số liệu xuất xưởng của máy này trên máy tính.</div>';
    return `<div class="note"><label class="imp-nofx"><input type="checkbox" data-impnofx="${it.id}"${st.cfg.noFactory ? ' checked' : ''}> Chưa có số liệu xuất xưởng</label>`
      + `${st.cfg.noFactory ? ' — không so sánh với XX' : ' — chưa thấy test report của máy này trên máy tính (app không dùng test report của máy khác)'}</div>`;
  }

  // ---------- Trạm / ngăn của thiết bị trong BBTN nhập (lưu CSDL gắn ngăn này khi thiết bị chưa thuộc ngăn nào)
  const signedIn = () => !!(window.DB && DB.user);
  const cat = () => (window.Catalog && Catalog.data) || {};
  let catAsked = false;
  function ensureCatalog(A) {
    if (!signedIn() || cat().subs || cat().loading || catAsked) return;
    catAsked = true;
    Catalog.load().then(() => { catAsked = false; items.forEach(it => suggestBay(it, A)); A.render(); }).catch(() => { catAsked = false; });
  }
  const foldTxt = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const subCore = s => foldTxt(s).replace(/\b(tram|tba|trạm|bien ap|biến áp|\d+\s*kv)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  // thiết bị đã có trong CSDL theo số chế tạo (máy chính)
  // (số chế tạo so bỏ qua khoảng trắng / hoa thường; nhiều bản ghi khớp: ưu tiên bản đã gắn ngăn)
  function eqOfSerial(sn, classCode) {
    const hits = (cat().eqs || []).filter(e => !e.parent_id && e.class_code === classCode && Common.sameSerial(e.serial_no, sn));
    const rank = e => (e.bay_id ? 2 : 0) + (e.serial_no === Common.cleanSerial(e.serial_no) ? 1 : 0);
    return hits.slice().sort((a, b) => rank(b) - rank(a))[0] || null;
  }
  // Số chế tạo cùng máy nhưng viết khác khoảng trắng: dùng cách viết đã có trong CSDL, nếu chưa có thì theo file
  // đầu tiên trong lô — để các BBTN của một máy gắn vào cùng một thiết bị (cùng ngăn, cùng chuỗi xu hướng)
  function canonSerial(it, A) {
    const st = activeState(it, A);
    if (!st || !st.v || it.error || it.processing) return;
    // dấu câu thừa đầu / cuối số chế tạo trong BBTN (vd "208 648 0010 01;") → bỏ
    ['meta.serial', 'meta.serialB', 'meta.serialC'].forEach(k => {
      const raw = st.v[k];
      if (raw == null || raw === '') return;
      const c = Common.cleanSerial(raw);
      if (c !== raw) [st, it.state].forEach(s => { if (s && s.v) s.v[k] = c; });
    });
    const sn = String(st.v['meta.serial'] || '').trim();
    if (!sn) return;
    const eq = eqOfSerial(sn, typeOf(st).classCode);
    let to = eq && eq.serial_no;
    if (!to) {
      const first = items.find(x => x !== it && !x.error && !x.processing && activeState(x, A) && Common.sameSerial(activeState(x, A).v['meta.serial'], sn));
      to = first && items.indexOf(first) < items.indexOf(it) ? String(activeState(first, A).v['meta.serial']).trim() : '';
    }
    if (!to || to === sn) return;
    [st, it.state].forEach(s => { if (s && s.v) s.v['meta.serial'] = to; });
    it.serialNote = `Số chế tạo trong file “${sn}” — dùng “${to}”${eq ? ' như trong CSDL' : ' như file cùng máy trong lô'} (không phân biệt khoảng trắng).`;
    if (st === A.state) A.persist();
  }
  // Ghi nhận ngăn của thiết bị vào danh mục đang tải (không tải lại): các file khác cùng máy hiện "đã gắn ngăn"
  function noteEqBay(st, equipmentId) {
    const c = cat(), bayId = st && st.cfg && st.cfg.bayId;
    if (!c.eqs || !bayId || !equipmentId) return;
    const e = c.eqs.find(x => x.id === equipmentId);
    if (e) { if (!e.bay_id) e.bay_id = bayId; }
    else c.eqs.push({ id: equipmentId, class_code: typeOf(st).classCode, serial_no: String(st.v['meta.serial'] || '').trim(), bay_id: bayId, parent_id: null });
  }
  // Gợi ý ngăn: tên trạm (Tên dự án / tên trạm) và mã ngăn (vd AT1) trong "Vị trí lắp đặt"; chỉ khi khớp duy nhất
  function suggestBay(it, A) {
    const st = activeState(it, A), c = cat();
    if (!st || !st.cfg || st.cfg.bayId || it.bayTouched || !c.bays) return;
    const eq = eqOfSerial(st.v['meta.serial'], typeOf(st).classCode);
    if (eq && eq.bay_id) return; // đã gắn ngăn trong CSDL
    const proj = subCore(st.v['meta.project']), site = ` ${foldTxt(st.v['meta.site']).replace(/[^a-z0-9]+/g, ' ')} `;
    const subs = (c.subs || []).filter(s => { const k = subCore(s.name); return k && proj && (proj.includes(k) || k.includes(proj)); });
    if (subs.length !== 1) return;
    const bays = (c.bays || []).filter(b => b.substation_id === subs[0].id && b.code && site.includes(` ${foldTxt(b.code).replace(/[^a-z0-9]+/g, ' ').trim()} `));
    if (bays.length !== 1) return;
    [st, it.state].forEach(s => { if (s && s.cfg) s.cfg.bayId = bays[0].id; });
    it.baySuggested = true;
  }
  function bayCell(it, A) {
    const st = activeState(it, A), esc = A.esc;
    if (!st || it.error || it.processing) return '—';
    if (!signedIn()) return '<span class="muted">Đăng nhập để chọn</span>';
    const c = cat();
    if (!c.subs) { ensureCatalog(A); return '<span class="muted">Đang tải danh mục…</span>'; }
    if (c.error) return '<span class="muted">Không tải được danh mục</span> <button type="button" class="btn small" data-state-retry="catalog">Thử lại</button>';
    const eq = eqOfSerial(st.v['meta.serial'], typeOf(st).classCode);
    const bayOf = id => (c.bays || []).find(b => b.id === id);
    const subOf = b => (c.subs || []).find(s => s.id === (b && b.substation_id)) || {};
    if (eq && eq.bay_id) {
      const b = bayOf(eq.bay_id);
      return `${esc(subOf(b).name || eq.substation_name || '')} · <b>${esc((b && b.code) || eq.bay_code || '')}</b><div class="note">thiết bị đã gắn ngăn trong CSDL</div>`;
    }
    const cur = st.cfg.bayId || '';
    const groups = (c.subs || []).map(s => {
      const bs = (c.bays || []).filter(b => b.substation_id === s.id);
      return bs.length ? `<optgroup label="${esc(s.name)}">${bs.map(b => `<option value="${esc(b.id)}" ${b.id === cur ? 'selected' : ''}>${esc(s.name)} · ${esc(b.code)}${b.name ? ` — ${esc(b.name)}` : ''}</option>`).join('')}</optgroup>` : '';
    }).join('');
    return `<select data-impbay="${it.id}" aria-label="Trạm / ngăn của ${esc(it.file)}" class="bay-select"><option value="">— Chưa gắn ngăn —</option>${groups}</select>`
      + (cur && it.baySuggested ? '<div class="note">gợi ý theo tên trạm / vị trí lắp đặt — kiểm tra</div>' : '')
      + (!cur ? '<div class="note">Lưu CSDL không gắn ngăn: chọn được sau ở bước ① (Thiết bị chưa gắn ngăn) hoặc mục XX</div>' : '');
  }

  function canSave(it, A) {
    const st = activeState(it, A);
    if (!it || it.error || (it.saved && it.saved.status !== 'draft') || !it.reviewed || !st || dupPending(it)) return false;
    if (!String(st.v['meta.serial'] || '').trim() || !Common.isoDate(st.v['meta.date'])) return false;
    return true;
  }

  function canSaveDraft(it, A) {
    const st = activeState(it, A);
    return Boolean(it && !it.error && !it.saved && !it.processing && st && !dupPending(it)
      && String(st.v['meta.serial'] || '').trim() && Common.isoDate(st.v['meta.date']));
  }

  // Nút bỏ dòng: chưa lưu → Xóa (chỉ bỏ khỏi danh sách); nháp đã tự lưu → Xóa nháp (xóa cả trong CSDL); đã chốt → Ẩn (giữ CSDL)
  function delBtn(it, esc) {
    if (it.processing || it.saving) return '';
    if (it.saved && it.saved.status === 'draft') return `<button class="btn small danger" data-act="impDelDraft" data-id="${it.id}"${busy ? ' disabled' : ''} title="Xóa bản nháp đã tự lưu của file này khỏi CSDL (số liệu, file đính kèm)" aria-label="Xóa nháp ${esc(it.file)}">Xóa nháp</button>`;
    if (it.saved) return `<button class="btn small" data-act="impDel" data-id="${it.id}" title="Bỏ khỏi danh sách; biên bản đã chốt vẫn giữ trong CSDL" aria-label="Ẩn ${esc(it.file)}">Ẩn</button>`;
    return `<button class="btn small danger" data-act="impDel" data-id="${it.id}" title="Bỏ file này khỏi danh sách (chưa lưu gì vào CSDL)" aria-label="Xóa ${esc(it.file)} khỏi danh sách">Xóa</button>`;
  }
  // Chữ tiến độ đọc file (OCR): cập nhật tại chỗ trong ô trạng thái, không vẽ lại cả trang
  function progressText(it) {
    if (!it.progress) return 'Đang xử lý';
    const raw = String(it.progress.status || 'Đang xử lý');
    const label = /recogniz/i.test(raw) ? 'Đang nhận dạng OCR' : /loading/i.test(raw) ? 'Đang tải OCR' : /initializ/i.test(raw) ? 'Đang khởi tạo OCR' : raw;
    const pct = it.progress.progress > 0 ? ` · ${Math.round(it.progress.progress * 100)}%` : '';
    return `${label}${it.progress.page ? ` ${it.progress.page}/${it.progress.total}` : ''}${pct}`;
  }
  function render(A) {
    const esc = A.esc;
    let h = '<div class="panel-head ph"><span class="secno">NB</span><div class="ph-title"><h2>Nhập BBTN cũ</h2><span class="en">Import reports</span></div></div>';
    h += A.type.importPdfReport
      ? `<p class="hint-text" data-notip>Chọn một/nhiều BBTN hoặc cả thư mục (.docx, .pdf); số liệu vào hạng mục tương ứng, lưu nháp để soát sau.${Tip.icon(`PDF scan được OCR tiếng Việt + tiếng Anh ngay trên máy này; lần đầu cần Internet để tải engine và dữ liệu ngôn ngữ.${sidecarOk(A) ? ' Đọc chính xác hơn khi chọn kèm tệp .mineru.json cùng tên (tạo bằng tools/ocr-mineru.ps1).' : ''} Mở “Soát cạnh PDF” để đối chiếu, bổ sung số liệu rồi xác nhận. Cần đăng nhập tài khoản có quyền nhập liệu; file thiếu số chế tạo hoặc ngày thí nghiệm sẽ chờ bổ sung trước khi lưu.`)}</p>`
      : `<p class="hint-text" data-notip>Chọn một/nhiều BBTN ${A.esc(A.type.label.toLowerCase())} hoặc cả thư mục (.docx); số liệu vào hạng mục tương ứng, lưu nháp để soát sau.${Tip.icon(`Loại này chưa đọc được PDF. Số cuộn, đầu phân dòng lấy theo bảng trong file. Mở từng biên bản để soát rồi xác nhận. Cần đăng nhập tài khoản có quyền nhập liệu; file thiếu số chế tạo hoặc ngày thí nghiệm sẽ chờ bổ sung trước khi lưu.`)}</p>`;
    h += `<div class="row-actions"><button class="btn primary" data-act="impFiles">Chọn file BBTN…</button><button class="btn" data-act="impFolder">Chọn cả thư mục…</button>
      ${items.length ? '<button class="btn" data-act="impClear">Ẩn danh sách</button>' : ''}
      ${items.some(it => canSaveDraft(it, A)) ? `<button class="btn" data-act="impSaveDraftAll"${busy ? ' disabled' : ''}>Lưu nháp chưa lưu (${items.filter(it => canSaveDraft(it, A)).length})</button>` : ''}
      ${items.some(it => canSave(it, A)) ? `<button class="btn primary" data-act="impSaveAll"${busy ? ' disabled' : ''}>Lưu các biên bản đã soát (${items.filter(it => canSave(it, A)).length})</button>` : ''}</div>`;
    if (!items.length) return `<section class="panel">${h}<p class="wf-none">Chưa chọn file nào.</p></section>`;
    markListDups(A);
    h += '<div class="grid-wrap"><table class="ftable imp-table"><thead><tr><th>File</th><th>Định dạng / mẫu</th><th>Số chế tạo</th><th>Trạm / ngăn</th><th>Ngày TN</th><th>Lý do</th><th>Số biên bản</th><th>Ô số liệu</th><th>Trạng thái</th><th></th></tr></thead><tbody>';
    items.forEach(it => { canonSerial(it, A); suggestBay(it, A); });
    h += items.map(it => {
      const st = activeState(it, A), v = st && st.v || {};
      const status = it.processing ? `<span class="badge st-info imp-prog" data-impprog="${it.id}">${esc(progressText(it))}</span>`
        : it.saving ? '<span class="badge st-info">Đang lưu bản nháp</span>'
        : it.error ? '<span class="badge st-fail">Lỗi đọc</span>'
        : it.saved ? `<span class="badge ${it.saved.status === 'final' ? 'st-pass' : 'st-info'}">${it.saved.status === 'final' ? 'Đã lưu · đã soát' : it.reviewed ? 'Đã soát · chờ cập nhật' : 'Đã lưu nháp · chờ soát'}</span>`
        : it.dup ? `<span class="badge st-info">Đã có trong CSDL (${statusText(it.dup.status)})</span>`
          : it.reviewed ? '<span class="badge st-info">Đã soát</span>' : '<span class="badge st-warn">Cần soát</span>';
      const dupNote = it.saved ? '' : it.dup ? `Đã có trong CSDL (${statusText(it.dup.status)}): ${v['meta.serial']} ngày ${SessionSave.fmtDate(it.dup.test_date)}`
        + `${it.dup.report_no ? `, số BB ${it.dup.report_no}` : ''} — không tự lưu thêm bản. Soát bản đã lưu, hoặc Đọc lại & so sánh để bổ sung ô từ file này.`
        : it.dupList && !it.dupChoice ? `Trùng số chế tạo và ngày với file ${it.dupList} trong lô — kiểm tra, hoặc Vẫn lưu.` : '';
      const notes = [...(dupNote ? [dupNote] : []), ...(it.serialNote ? [it.serialNote] : []), ...(it.warnings || []), ...(it.saveNotice && !dupNote ? [it.saveNotice] : [])];
      const warnings = it.error ? `<div class="note">${esc(it.error)}</div>`
        : notes.length ? `<div class="note">${notes.map(esc).join('<br>')}</div>` : '';
      const format = it.format === 'pdf' ? `PDF · ${esc(LAYOUT_NAME[it.layout] || it.layout || 'chưa nhận dạng')}` : `DOCX · ${esc(LAYOUT_NAME[it.layout] || it.layout || 'chưa nhận dạng')}`;
      const kind = v['meta.reason'] ? Common.kindOf(v['meta.reason']) : '';
      return `<tr><td>${esc(it.file)}</td><td>${format}</td><td>${esc(v['meta.serial'] || '—')}</td><td>${bayCell(it, A)}</td><td>${esc(v['meta.date'] || '—')}</td>`
        + `<td>${esc(v['meta.reason'] || '—')}${kind === 'SAT' ? ' <span class="badge st-pass" title="Lần sau lắp đặt: giá trị khởi đầu khi không có test report">khởi đầu</span>' : ''}</td><td>${esc(it.reportNo || st && st.imported && st.imported.reportNo || '—')}</td>
        <td class="num">${Number(it.count) || 0}</td><td class="imp-st">${status}${warnings}${fxCell(it, A)}</td><td><div class="row-actions flush">
        ${it.state && !it.error && !it.processing && it.dup && !it.saved ? `<button class="btn small primary" data-act="impOpenSaved" data-id="${it.id}"${busy ? ' disabled' : ''} title="Mở biên bản đã lưu trong CSDL${it.format === 'pdf' ? ' cạnh PDF này' : ''} — không đọc lại file">${it.format === 'pdf' ? 'Soát bản đã lưu cạnh PDF' : 'Mở bản đã lưu'}</button>` : ''}
        ${it.state && !it.error && !it.processing && !(it.dup && !it.saved) ? `<button class="btn small" data-act="impOpen" data-id="${it.id}">${it.format === 'pdf' ? 'Soát cạnh PDF' : 'Mở để soát'}</button>` : ''}
        ${it.state && !it.error && !it.processing && !it.reviewed && !(it.dup && !it.saved) ? `<button class="btn small" data-act="impReviewDone" data-id="${it.id}">Đã soát</button>` : ''}
        ${!it.error && !it.processing && (it.dup || (it.saved && it.fresh)) ? `<button class="btn small" data-act="impCompare" data-id="${it.id}"${busy ? ' disabled' : ''} title="So số liệu đọc từ file này với bản đã lưu; chọn ô để ghi vào bản đã lưu (mặc định chỉ điền ô đang trống)">Đọc lại &amp; so sánh</button>` : ''}
        ${dupPending(it) ? `<button class="btn small" data-act="impDupNew" data-id="${it.id}"${busy ? ' disabled' : ''} title="${it.dup ? 'Lưu file này thành lần thí nghiệm khác trong ngày (cần lý do) hoặc thay thế bản đã có' : 'Lưu dù trùng với file khác trong lô'}">${it.dup ? 'Lần khác / thay thế…' : 'Vẫn lưu'}</button>` : ''}
        ${canSaveDraft(it, A) ? `<button class="btn small" data-act="impSaveDraft" data-id="${it.id}"${busy ? ' disabled' : ''}>Lưu nháp</button>` : ''}
        ${canSave(it, A) ? `<button class="btn small primary" data-act="impSave" data-id="${it.id}"${busy ? ' disabled' : ''}>Lưu &amp; chốt</button>` : ''}
        ${delBtn(it, esc)}</div></td></tr>`;
    }).join('');
    return `<section class="panel">${h}</tbody></table></div></section>`;
  }

  // Loại thiết bị nhận kết quả OCR MinerU (.mineru.json) đi kèm PDF
  const sidecarOk = A => EquipmentTypes.feature(A.type.code, 'ocrSidecar');
  // MinerU có khi bỏ sót bảng thông tin chung ở trang 1: đọc bù riêng trang đó bằng OCR của app, chỉ điền ô còn thiếu
  async function fillHead(T, f, parsed, onProgress) {
    const v = parsed.state.v, blank = k => !String(v[k] || '').trim();
    if (!blank('meta.serial') && !blank('meta.date')) return;
    let got = 0;
    try {
      const x = await PdfText.extractWithOcr(f, onProgress, { force: true, only: [0] });
      if (x.pages[0].tables) x.pages[0].mineru = true; // OCR theo ô của app cùng dạng trang với MinerU: đọc thẳng theo ô bảng
      const head = T.importPdfReport(x.pages.slice(0, 1), f.name, { ocr: true }).state.v;
      Object.keys(head).filter(k => /^meta\./.test(k) && blank(k) && String(head[k] || '').trim()).forEach(k => { v[k] = head[k]; got++; });
    } catch (e) { console.warn('Đọc bù trang 1 lỗi', e); }
    parsed.warnings = parsed.warnings.filter(w => !(/^Không đọc được số chế tạo/.test(w) && !blank('meta.serial')) && !(/^Không đọc được ngày/.test(w) && Common.isoDate(v['meta.date'])));
    if (got) parsed.warnings.unshift(`MinerU bỏ sót thông tin chung ở trang 1: ${got} ô được đọc bù bằng OCR của app, kém chính xác hơn — soát kỹ số chế tạo, ngày thí nghiệm.`);
  }

  async function readFiles(files, A) {
    const side = MineruPages.pair(files), useSide = sidecarOk(A);
    if (!useSide && (side.of.size || side.alone.length)) A.toast(`${A.type.label} chưa dùng tệp .mineru.json — đọc PDF như bình thường`, 'warn');
    else if (side.alone.length) A.toast(`${side.alone.length} tệp .mineru.json không có PDF cùng tên (${side.alone[0].name}) — chọn kèm cả file PDF`, 'warn');
    // loại thiết bị chưa có bộ đọc PDF (importPdfReport): chỉ nhận .docx
    const pdfOk = !!A.type.importPdfReport;
    const all = Array.from(files || []).filter(f => /\.(docx|pdf)$/i.test(f.name) && !/^~\$/.test(f.name));
    const reports = all.filter(f => pdfOk || !/\.pdf$/i.test(f.name));
    if (all.length > reports.length) A.toast(`Bỏ qua ${all.length - reports.length} file PDF: ${A.type.label} chưa đọc được BBTN PDF, chọn bản .docx`, 'warn');
    if (!reports.length && side.alone.length) return;
    if (!reports.length) { A.toast(pdfOk ? 'Không có file .docx hoặc .pdf trong lựa chọn' : 'Không có file .docx trong lựa chọn', 'warn'); return; }
    let n = 0, saved = 0;
    // danh mục trạm / ngăn trước khi tự lưu nháp: gợi ý ngăn cho từng file
    if (signedIn() && !cat().subs) { try { await Catalog.load(); } catch (e) { /* lưu không gắn ngăn */ } }
    for (const f of reports) {
      const format = /\.pdf$/i.test(f.name) ? 'pdf' : 'docx';
      const it = { id: 'imp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), file: f.webkitRelativePath || f.name, blob: f, format, reviewed: format === 'docx', processing: true };
      items.push(it);
      A.render();
      try {
        // nhập trong trang con của loại đang mở: file đọc theo loại đó
        const T = A.type;
        let parsed, engine = '';
        if (format === 'pdf') {
          // vẽ lại cả trang mỗi lần OCR báo tiến độ làm bảng co giãn liên tục (giật màn hình) và làm mất chỗ đang
          // soát ở trang khác: chỉ thay chữ trong ô trạng thái nếu đang hiện, không thì bỏ qua (xong file mới vẽ lại)
          const onProgress = progress => {
            it.progress = progress;
            const el = document.querySelector(`[data-impprog="${it.id}"]`);
            if (el) el.textContent = progressText(it);
          };
          let ready = null;
          if (useSide && side.of.has(f)) {
            try { ready = await PdfText.readSidecar(f, side.of.get(f)); }
            catch (e) { it.sideNote = `Không dùng ${side.of.get(f).name}: ${e.message}`; }
          }
          let extracted = await PdfText.extractWithOcr(f, onProgress, { ready }), redone = false;
          const kind = ImportCommon.titleType(Array.from(extracted.pages[0] || []).map(w => w.str).join(' '));
          if (kind && kind !== T.code && EquipmentTypes.has(kind)) {
            throw new Error(`Đây là BBTN ${EquipmentTypes.get(kind).label.toLowerCase()}, app đang mở ${T.label.toLowerCase()}. Về Trang chủ, chọn ${EquipmentTypes.get(kind).label} rồi nhập lại file này`);
          }
          try {
            parsed = T.importPdfReport(extracted.pages, f.name, { ocr: extracted.ocrPages > 0 });
          } catch (e) {
            // lớp chữ có sẵn (bản scan đã OCR bằng phần mềm khác) đọc không ra mẫu: OCR lại mọi trang rồi đọc lần nữa
            if (extracted.engine || extracted.ocrPages >= extracted.pages.length) throw e;
            extracted = await PdfText.extractWithOcr(f, onProgress, { force: true, ready });
            parsed = T.importPdfReport(extracted.pages, f.name, { ocr: true });
            redone = true;
          }
          if (redone) parsed.warnings.unshift('Lớp chữ có sẵn trong PDF đọc không ra mẫu biên bản (bản scan đã OCR bằng phần mềm khác) — ' + (extracted.engine ? 'đã dùng kết quả OCR MinerU.' : 'app đã OCR lại toàn bộ.'));
          it.ocrPages = extracted.ocrPages;
          it.ocrConfidence = extracted.confidence;
          if (it.ocrPages) engine = extracted.engine || 'tesseract';
          if (extracted.engine) await fillHead(T, f, parsed, onProgress);
          if (it.sideNote) parsed.warnings.unshift(it.sideNote);
          if (extracted.engine) parsed.warnings.push('Đọc từ kết quả OCR MinerU (.mineru.json). Soát lại từng trường theo PDF gốc.');
          else if (it.ocrPages) {
            const quality = Number.isFinite(it.ocrConfidence) ? ` Độ tin cậy trung bình: ${Math.round(it.ocrConfidence)}%.` : '';
            parsed.warnings.push(`Đã OCR ${it.ocrPages} trang bằng tiếng Việt + tiếng Anh.${quality} Soát lại từng trường theo PDF gốc.${useSide ? ' Đọc chính xác hơn: OCR trước bằng tools/ocr-mineru.ps1 rồi chọn PDF kèm tệp .mineru.json.' : ''}`);
          }
        } else parsed = T.importReport(await DocxTemplate.load(await f.arrayBuffer()), f.name);
        Object.assign(it, parsed);
        if (T.code !== EquipmentTypes.DEFAULT) it.state.type = T.code; // MBA giữ như cũ (không ghi loại)
        it.reportNo = it.reportNo || (it.state.imported && it.state.imported.reportNo) || '';
        it.state.imported = Object.assign({}, it.state.imported, { importId: it.id, format, reportNo: it.reportNo }, engine ? { ocrEngine: engine } : {});
        it.reviewed = false;
        n++;
      } catch (e) { it.error = [e.message, it.sideNote].filter(Boolean).join(' — '); }
      it.processing = false;
      it.progress = null;
      if (!it.error) { canonSerial(it, A); suggestBay(it, A); }
      if (!it.error && await autoSaveDraft(it, A)) saved++;
      A.render();
    }
    A.toast(`Đã đọc ${n}/${reports.length} file BBTN; tự lưu ${saved}/${n} bản nháp. Mở từng file để soát sau.`);
  }

  async function autoSaveDraft(it, A) {
    if (!it || !it.state || it.error || it.saved) return false;
    const state = it.state;
    const missing = [];
    if (!String(state.v['meta.serial'] || '').trim()) missing.push('số chế tạo');
    if (!Common.isoDate(state.v['meta.date'])) missing.push('ngày thí nghiệm');
    if (missing.length) {
      it.saveNotice = 'Chưa tự lưu: cần bổ sung ' + missing.join(' và ') + ' trong biểu mẫu.';
      return false;
    }
    if (!window.DB || !DB.user || !DB.canEdit()) {
      it.saveNotice = 'Chưa tự lưu: đăng nhập bằng tài khoản có quyền nhập liệu để lưu vào CSDL.';
      return false;
    }
    markListDups(A);
    await checkDbDup(it, A);
    if (dupPending(it)) { it.saveNotice = 'Chưa tự lưu: trùng lần thí nghiệm đã có.'; return false; }
    it.saving = true; busy = true; A.render();
    try {
      return !!(await save(it, A, 'draft', { silent: true }));
    } catch (e) {
      it.saveNotice = 'Chưa lưu vào CSDL: ' + e.message;
      return false;
    } finally {
      it.saving = false; busy = false; A.render();
    }
  }

  // Đánh giá để lưu: có lịch sử đo như màn hình nhập (tiêu chí so với giá trị khởi đầu / lần trước)
  async function evalOf(it, A) {
    const state = activeState(it, A), T = typeOf(state), FX = fxFor(state, A);
    const schema = T.buildSchema(state.cfg), type = T, base = T.evaluate(state, FX, schema);
    let history = [], note = '';
    try { history = await TrendInlineUI.historyOf({ state, schema, type, res: base }); } catch (e) { note = `Chưa tải được lịch sử đo (${e.message}): đánh giá chưa so với lần trước.`; }
    if (!history.length) return { state, schema, res: base, note };
    return { state, schema, res: T.evaluate(state, FX, schema, { history, sessionId: state.db && state.db.sessionId }), note };
  }

  // o.silent: tự lưu hàng loạt — gặp bản đã có / bản đã chốt thì không hỏi, trả null kèm ghi chú
  // o.asNew + o.existing: "Lần khác / thay thế…" — bắt buộc chọn lần khác trong ngày (lý do) hoặc thay thế bản đã có
  async function save(it, A, status, o = {}) {
    if (!o.asNew && window.FieldTripUI) await FieldTripUI.beforeSave(activeState(it, A)); // không lưu đè số hiện trường
    const { state, schema, res, note } = await evalOf(it, A); // sau khi lấy số hiện trường: đánh giá đúng số sẽ lưu
    const sig = FieldTrip.sig(state), fieldRev = state.db && state.db.fieldRev, oldId = state.db && state.db.sessionId;
    status = status || 'final';
    it.saveNotice = '';
    const serial = String(state.v['meta.serial'] || '').trim();
    const ask = o.silent ? SessionSave.silentAsk : SaveConflictUI.ask(serial);
    if (window.DbUI && DbUI.lockSaveButtons) DbUI.lockSaveButtons(true);
    let r;
    try {
      r = await SessionSave.run(opts => Records.saveField(state, res, schema, status, opts), ask,
        { asNew: !!o.asNew, existing: o.existing || null, reportNo: reportNoOf(it, state) });
    } finally { if (window.DbUI && DbUI.lockSaveButtons) DbUI.lockSaveButtons(false); }
    if (!r) {
      it.saveNotice = o.silent ? 'Chưa tự lưu: CSDL đã có biên bản cùng ngày / cùng số BB — chọn cách lưu.' : 'Chưa lưu (đã hủy).';
      return null;
    }
    state.db = { sessionId: r.id, equipmentId: r.equipmentId, savedAt: new Date().toISOString(), status: r.status };
    if (oldId === r.id && fieldRev != null) state.db.fieldRev = fieldRev;
    state.sig = sig;
    it.state = JSON.parse(JSON.stringify(state));
    it.count = r.n;
    it.saved = { id: r.id, status: r.status };
    it.dup = null;
    if (r.action !== 'inserted') it.saveNotice = SaveConflictUI.doneText(r) + '.';
    if (note) it.saveNotice = `${it.saveNotice} ${note}`.trim();
    noteEqBay(state, r.equipmentId);
    if (A.state.imported && A.state.imported.importId === it.id) A.persist();
    try {
      const kind = it.format === 'pdf' ? 'BBTN_PDF' : 'BBTN_DOCX';
      await DB.uploadDoc(r.id, r.equipmentId, kind, `${state.v['meta.serial']}/${r.id}/imported/${it.blob.name}`, it.blob.name, it.blob);
    } catch (e) {
      it.saveNotice = `Đã lưu số liệu nhưng chưa lưu được file gốc (${e.message}).`;
      A.toast(`${it.file}: ${it.saveNotice}`, true);
    }
    return r;
  }

  // Gắn dòng file với bản đã lưu trong CSDL: biểu mẫu = bản đã lưu (state.db trỏ bản đó); kết quả đọc file giữ ở it.fresh để so sánh
  function linkSaved(it, row, fresh) {
    const st = JSON.parse(JSON.stringify(row.app_state));
    st.db = FieldTrip.dbOf(row);
    st.imported = Object.assign({}, st.imported, { importId: it.id, format: it.format, file: it.file, reportNo: reportNoOf(it, st) || row.report_no || '' });
    if (!it.saved) it.fresh = fresh || it.state;
    else if (fresh) it.fresh = fresh;
    it.state = st;
    it.saved = { id: row.id, status: row.status };
    it.dup = null;
    it.reviewed = !!st.imported.reviewed || row.status === 'final';
    try { it.count = measuredCount(st); } catch (e) { /* giữ số cũ */ }
  }
  async function openItem(it, A, msg) {
    const cur = A.state && A.state.v && Object.values(A.state.v).some(x => String(x ?? '').trim());
    if (cur && A.state.imported?.importId !== it.id && !(await AppDialog.confirm('Biên bản đang mở sẽ được thay bằng biên bản nhập. Đã lưu dữ liệu đang làm chưa? Tiếp tục?', { ok: 'Mở biên bản nhập' }))) return;
    const st = JSON.parse(JSON.stringify(activeState(it, A)));
    if (it.format === 'pdf') A.openState(st, st.db || null, { blob: it.blob, fileName: it.file, returnTo: 'importReport' });
    else A.openState(st, st.db || null);
    A.toast(msg ? `${msg}: ${it.file}` : it.format === 'pdf' ? `Đã mở ${it.file} cạnh biểu mẫu — sửa dữ liệu ở khung bên phải` : `Đã mở ${it.file} để soát`);
  }

  async function action(act, b, A) {
    const it = items.find(x => x.id === (b && b.dataset.id));
    if (act === 'impFiles') { $('#fileImpDocx').click(); return; }
    if (act === 'impFolder') { $('#dirImpDocx').click(); return; }
    if (act === 'impClear') { items = []; A.render(); return; }
    if (act === 'impDel' && it) { items = items.filter(x => x !== it); A.render(); return; }
    if (act === 'impDelDraft' && it && it.saved) {
      if (busy) return;
      if (it.saved.status !== 'draft') { A.toast('Biên bản đã chốt — không xóa ở đây.', 'warn'); return; }
      if (!(await AppDialog.confirm(`Xóa bản nháp của “${it.file}” khỏi CSDL (số liệu đo, file đính kèm)? Không thể hoàn tác. Thiết bị trong danh mục được giữ nguyên.`, { ok: 'Xóa bản nháp', danger: true }))) return;
      busy = true; A.render();
      try {
        const id = it.saved.id, r = await DB.deleteDraft(id);
        // biên bản đang mở là bản nháp vừa xóa → bỏ liên kết CSDL (lưu lại sẽ tạo lần mới)
        if (A.state && A.state.db && A.state.db.sessionId === id) { A.state.db = null; if (A.persist) A.persist(); }
        items = items.filter(x => x !== it);
        A.toast(`Đã xóa bản nháp ${it.file}${r.fileError ? ` (chưa xóa được file đính kèm: ${r.fileError})` : ''}`, !!r.fileError);
      } catch (err) { A.toast(`${it.file}: ${err.message}`, true); }
      finally { busy = false; A.render(); }
      return;
    }
    if (act === 'impOpen' && it && !it.error) {
      await openItem(it, A);
      return;
    }
    if (act === 'impReviewDone') {
      if (it) {
        if (!A.state.imported || A.state.imported.importId !== it.id) { A.toast('Mở biểu mẫu cạnh BBTN gốc, kiểm tra số liệu rồi đánh dấu đã soát.', 'warn'); return; }
        it.state = JSON.parse(JSON.stringify(A.state));
        try { it.count = measuredCount(it.state); } catch (e) { A.toast('Chưa thể kiểm tra số liệu: ' + e.message, true); return; }
        it.reviewed = true;
        A.state.imported.reviewed = true;
        it.state.imported.reviewed = true;
        A.persist();
        if (!window.DB || !DB.user || !DB.canEdit()) {
          it.saveNotice = 'Đã soát tại máy này; cần quyền nhập liệu để cập nhật trạng thái vào CSDL.';
          A.render();
          A.toast('Đã soát, nhưng chưa cập nhật được CSDL. Đăng nhập bằng tài khoản có quyền nhập liệu để lưu.', true);
          return;
        }
        busy = true; A.render();
        try {
          if (await save(it, A, 'final')) A.toast(`Đã soát và cập nhật ${it.file}: ${it.count} dòng số liệu`);
        } catch (e) {
          it.saveNotice = 'Đã soát nhưng chưa cập nhật được CSDL: ' + e.message;
          A.toast(it.saveNotice, true);
        } finally { busy = false; A.render(); }
        return;
      }
      const state = A.state;
      if (!state.imported || state.imported.importId !== (b && b.dataset.id) || !state.db || !state.db.sessionId) {
        A.toast('Không tìm thấy biên bản đã lưu để cập nhật.', true); return;
      }
      if (!window.DB || !DB.user || !DB.canEdit()) { A.toast('Cần tài khoản có quyền nhập liệu để cập nhật trạng thái đã soát trong CSDL.', 'warn'); return; }
      state.imported.reviewed = true;
      A.persist(); busy = true; A.render();
      try {
        if (window.FieldTripUI) await FieldTripUI.beforeSave(state);
        if (window.DbUI && DbUI.lockSaveButtons) DbUI.lockSaveButtons(true);
        const sig = FieldTrip.sig(state), fieldRev = state.db.fieldRev, oldId = state.db.sessionId;
        let r;
        try {
          r = await SaveConflictUI.save(opts => Records.saveField(state, A.res, A.schema, 'final', opts),
            { serial: String(state.v['meta.serial'] || '').trim(), reportNo: state.imported.reportNo });
        } finally { if (window.DbUI && DbUI.lockSaveButtons) DbUI.lockSaveButtons(false); }
        if (!r) { state.imported.reviewed = false; A.persist(); A.toast('Chưa cập nhật CSDL (đã hủy).'); return; }
        state.db = { sessionId: r.id, equipmentId: r.equipmentId, savedAt: new Date().toISOString(), status: r.status };
        if (oldId === r.id && fieldRev != null) state.db.fieldRev = fieldRev;
        state.sig = sig;
        A.persist();
        A.toast('Đã soát và cập nhật biên bản trong CSDL');
      } catch (e) {
        state.imported.reviewed = false; A.persist();
        A.toast('Đã soát nhưng chưa cập nhật được CSDL: ' + e.message, true);
      } finally { busy = false; A.render(); }
      return;
    }
    if (act === 'impDupNew' && it) {
      if (busy) return;
      if (!window.DB || !DB.user || !DB.canEdit()) { A.toast('Cần đăng nhập bằng tài khoản có quyền nhập liệu để lưu vào CSDL.', 'warn'); return; }
      busy = true; it.saving = true; A.render();
      try {
        // đã có trong CSDL: lần khác trong ngày (lý do) hoặc thay thế; trùng trong lô: lưu bình thường (CSDL hỏi nếu đụng bản đã có)
        const r = await save(it, A, 'draft', it.dup ? { asNew: true, existing: it.dup } : {});
        if (r) { it.dupChoice = 'new'; A.toast(`${it.file}: ${SaveConflictUI.doneText(r)}`); }
      } catch (e) { it.saveNotice = 'Chưa lưu vào CSDL: ' + e.message; A.toast(`${it.file}: ${e.message}`, true); }
      finally { it.saving = false; busy = false; A.render(); }
      return;
    }
    // Soát bản đã lưu: mở biểu mẫu từ CSDL (kèm PDF nếu là file PDF), không đọc lại file
    if ((act === 'impOpenSaved' || (act === 'impOpen' && it && it.dup && !it.saved)) && it && !it.error) {
      if (busy) return;
      busy = true; A.render();
      try {
        const row = await DB.loadSession(it.dup.id);
        if (!row.app_state) { A.toast('Bản đã lưu không có biểu mẫu (nhập từ dữ liệu cũ) — dùng Đọc lại & so sánh, hoặc mở ở trang Biên bản đã lưu.', 'warn'); return; }
        linkSaved(it, row);
      } catch (e) { A.toast(`${it.file}: không mở được bản đã lưu — ${e.message}`, true); return; }
      finally { busy = false; A.render(); }
      await openItem(it, A, 'Đã mở bản đã lưu trong CSDL');
      return;
    }
    // Đọc lại & so sánh: số liệu đọc từ file ↔ bản đã lưu; ô chọn ghi vào bản đã lưu (cập nhật, không tạo bản mới)
    if (act === 'impCompare' && it && !it.error) {
      if (busy) return;
      if (!window.DB || !DB.user || !DB.canEdit()) { A.toast('Cần đăng nhập bằng tài khoản có quyền nhập liệu để lưu vào CSDL.', 'warn'); return; }
      const id = (it.dup && !it.saved && it.dup.id) || (it.saved && it.saved.id);
      const fresh = it.saved ? it.fresh : it.state;
      if (!id || !fresh) { A.toast('Không có bản đã lưu hoặc kết quả đọc file để so sánh.', true); return; }
      busy = true; A.render();
      let row;
      try { row = await DB.loadSession(id); } catch (e) { A.toast(`${it.file}: không tải được bản đã lưu — ${e.message}`, true); busy = false; A.render(); return; }
      busy = false; A.render();
      const base = row.app_state ? JSON.parse(JSON.stringify(row.app_state)) : JSON.parse(JSON.stringify(fresh));
      if (!row.app_state) base.v = {};
      const T = typeOf(base), schema = T.buildSchema(base.cfg);
      const diffs = SessionSave.diffValues(base.v, fresh.v, schema);
      if (!diffs.length) {
        linkSaved(it, row, fresh);
        A.toast(`${it.file}: số liệu đọc từ file không khác bản đã lưu — không cần cập nhật.`);
        A.render();
        return;
      }
      const picked = await SaveConflictUI.compare(diffs, { file: it.file, status: row.status });
      if (!picked) return;
      base.v = SessionSave.mergeValues(base.v, fresh.v, picked);
      linkSaved(it, Object.assign({}, row, { app_state: base }), fresh);
      busy = true; it.saving = true; A.render();
      try {
        const r = await save(it, A, row.status === 'final' ? 'final' : 'draft');
        if (r) A.toast(`${it.file}: đã ghi ${picked.length} ô vào bản đã lưu`);
      } catch (e) { it.saveNotice = 'Chưa cập nhật được CSDL: ' + e.message; A.toast(`${it.file}: ${e.message}`, true); }
      finally { it.saving = false; busy = false; A.render(); }
      return;
    }
    if (act === 'impSaveDraft' || act === 'impSaveDraftAll') {
      if (!window.DB || !DB.user || !DB.canEdit()) { A.toast('Cần đăng nhập bằng tài khoản có quyền nhập liệu để lưu vào CSDL.', 'warn'); return; }
      const list = act === 'impSaveDraft' ? [it].filter(x => x && canSaveDraft(x, A)) : items.filter(x => canSaveDraft(x, A));
      if (!list.length) { A.toast('Chưa có biên bản đủ số chế tạo và ngày thí nghiệm để lưu nháp.', 'warn'); return; }
      busy = true; A.render();
      let n = 0;
      for (const x of list) {
        try { if (await save(x, A, 'draft')) n++; } catch (e) { x.saveNotice = 'Chưa lưu vào CSDL: ' + e.message; A.toast(`${x.file}: ${e.message}`, true); }
      }
      busy = false; A.render();
      A.toast(`Đã lưu nháp ${n}/${list.length} biên bản vào CSDL`);
      return;
    }
    if (act === 'impSave' || act === 'impSaveAll') {
      if (!window.DB || !DB.user || !DB.canEdit()) { A.toast('Cần đăng nhập bằng tài khoản có quyền nhập liệu để lưu vào CSDL.', 'warn'); return; }
      const list = act === 'impSave' ? [it].filter(x => x && canSave(x, A)) : items.filter(x => canSave(x, A));
      if (!list.length) { A.toast('Chưa có biên bản hợp lệ đã soát để lưu hoặc cập nhật.', 'warn'); return; }
      busy = true; A.render();
      let n = 0;
      for (const x of list) {
        try { if (await save(x, A)) n++; } catch (e) { A.toast(`${x.file}: ${e.message}`, true); }
      }
      busy = false; A.render();
      A.toast(`Đã lưu ${n}/${list.length} biên bản vào CSDL`);
    }
  }

  function init(A) {
    // chọn trạm / ngăn cho một file trong lô: lưu CSDL gắn thiết bị vào ngăn này (khi thiết bị chưa thuộc ngăn nào)
    document.addEventListener('change', e => {
      const el = e.target;
      if (!el.dataset || el.dataset.impbay === undefined) return;
      const it = items.find(x => x.id === el.dataset.impbay), st = activeState(it, A);
      if (!st) return;
      const setBay = (x, s) => { if (!s || !s.cfg) return; if (el.value) s.cfg.bayId = el.value; else delete s.cfg.bayId; };
      // các file khác trong lô cùng máy (cùng số chế tạo, bỏ qua khoảng trắng) chưa tự chọn ngăn: theo cùng ngăn
      const same = items.filter(x => x === it || (!x.bayTouched && !x.error && activeState(x, A)
        && Common.sameSerial(activeState(x, A).v['meta.serial'], st.v['meta.serial'])));
      same.forEach(x => { [activeState(x, A), x.state].forEach(s => setBay(x, s)); x.bayTouched = true; x.baySuggested = false; });
      if (same.some(x => activeState(x, A) === A.state)) A.persist();
      A.render();
      // file đã lưu (nháp hoặc đã chốt): lưu lại ngay để gắn thiết bị vào ngăn — không chờ lần lưu sau
      const saved = el.value && same.find(x => x.saved && !x.saving);
      if (!saved || busy || !window.DB || !DB.user || !DB.canEdit()) {
        if (saved) saved.saveNotice = 'Đã chọn ngăn — lần lưu tiếp theo sẽ gắn thiết bị vào ngăn.';
        A.render();
        return;
      }
      saved.saving = true; busy = true; A.render();
      save(saved, A, saved.saved.status)
        .then(r => { if (r) saved.saveNotice = 'Đã gắn thiết bị vào ngăn trong CSDL.'; })
        .catch(err => { saved.saveNotice = 'Chưa gắn được ngăn: ' + err.message; A.toast(`${saved.file}: ${saved.saveNotice}`, true); })
        .finally(() => { saved.saving = false; busy = false; A.render(); });
    });
    // tích "Chưa có số liệu xuất xưởng" của một file trong lô (ghi vào cấu hình biên bản, lưu kèm khi lưu CSDL)
    document.addEventListener('change', e => {
      const el = e.target;
      if (!el.dataset || el.dataset.impnofx === undefined) return;
      const it = items.find(x => x.id === el.dataset.impnofx), st = activeState(it, A);
      if (!st) return;
      [st, it.state].forEach(s => { if (!s || !s.cfg) return; if (el.checked) s.cfg.noFactory = true; else delete s.cfg.noFactory; });
      if (st === A.state) { A.recompute(); A.persist(); }
      A.render();
    });
    ['fileImpDocx', 'dirImpDocx'].forEach(id => $('#' + id).addEventListener('change', async e => {
      await readFiles(e.target.files, A);
      e.target.value = '';
    }));
  }

  window.ImportReportUI = { render, action, init };
})();
