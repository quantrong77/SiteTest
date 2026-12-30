// Lõi giao diện Site Test Report: vẽ biểu mẫu theo schema của loại thiết bị, đánh giá tức thời, lưu/mở, xuất DOCX/XLSX.
// Phép tính, đánh giá, dòng CSDL và cách ghi BBTN do loại thiết bị khai báo (EquipmentTypes, js/domain/);
// phần giao diện riêng của từng loại ở TypeUI (js/ui/types/<loại>/ui.js).
(function () {
  'use strict';
  const LS_STATE = 'bbtn-mba.state.v1';
  const LS_TPL = 'bbtn-mba.customTemplate';
  const LS_FAC = 'bbtn-mba.customFactory'; // (cũ) một file xuất xưởng nạp tay
  const LS_FACS = 'bbtn-mba.factoryFiles'; // các file xuất xưởng nạp thêm: [{ name, b64 }]
  const ST_TEXT = Common.ST_TEXT;

  // Template & Test report nhúng sẵn (js/embedded.js, tự sinh, không đưa lên Git). Thiếu thì người dùng nạp file ở mục 0.
  const EMB = window.EMBEDDED || { templates: {}, factory: null };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lsGet = k => LocalStore.get(k);
  const lsSet = (k, v) => LocalStore.set(k, v);

  let FX = null, state = null, schema = null, res = null, current = 'general';
  let activePdfReview = null;
  let FXS = []; // các file xuất xưởng đã nạp: [{ name, api, emb }] — FX là file đang dùng (chọn theo số chế tạo)
  const filters = {};

  // ---------------------------------------------------------------- helpers
  // kind: true / 'error' — lỗi; 'warn' — cần làm thêm; 'info' — cho biết; bỏ trống — đã xong. opts: { undo, title }
  function toast(msg, kind, opts) { return Notify.show(Object.assign({ type: kind === true ? 'error' : kind || 'success', msg }, opts)); }
  function abToB64(buf) {
    const bytes = new Uint8Array(buf); let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const safeName = s => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');

  // Loại thiết bị của biên bản đang mở và phần giao diện riêng của loại đó
  const T = () => EquipmentTypes.get(EquipmentTypes.codeOf(state));
  // Chức năng tùy chọn của loại đang mở (3D, QLTN, xuất xưởng, nhập BBTN cũ, phụ lục) — không so mã loại
  const typeHas = name => EquipmentTypes.feature(EquipmentTypes.codeOf(state), name);
  const TU = () => (window.TypeUI || {})[EquipmentTypes.codeOf(state)] || {};
  const applyFactoryDefaults = cfg => { const F = fxOn(); if (F && T().applyFactoryDefaults) T().applyFactoryDefaults(cfg, F); };
  // Số chế tạo của biên bản dùng để chọn số liệu xuất xưởng: máy chính; tổ 3 máy 1 pha rời thêm các máy pha A/B/C
  function fxSerials() {
    if (!state) return [];
    return [state.v['meta.serial']].concat(state.cfg.topology === 'bank1p' ? Object.values(state.cfg.ps || {}) : [])
      .map(x => String(x || '').trim()).filter(Boolean);
  }
  // Số liệu xuất xưởng áp dụng cho biên bản: chỉ khi file đang chọn có đúng số chế tạo của biên bản.
  // Không mượn test report của máy khác (dù cùng chủng loại); "Chưa có số liệu xuất xưởng" (cfg.noFactory) → không dùng XX.
  function fxOn() {
    if (!FX || !state || state.cfg.noFactory) return null;
    return fxSerials().some(sn => FX.has(sn)) ? FX : null;
  }

  // ---------------------------------------------------------------- xóa / hoàn tác theo hạng mục
  let secOfFn = null, secOfSchema = null, editStart = null;
  const secOf = () => { if (secOfSchema !== schema) { secOfSchema = schema; secOfFn = Common.sectionOfKey(schema); } return secOfFn; };
  // Chạy một thao tác sửa số liệu (nhập file, điền tự động, xóa…) và ghi một bước hoàn tác cho mỗi hạng mục bị đổi
  async function track(label, fn) {
    if (fieldLocked(true)) return undefined;
    const before = EditHistory.snapshot(state);
    try { return await fn(); } finally { EditHistory.record(label, before, state, secOf(), T().attSections); updateEditTools(); }
  }
  // Phiếu hiện trường đã báo xong (hoặc biên bản đã chốt): CSDL không nhận thêm số của người hiện trường → khóa nhập
  let lockToldAt = 0;
  function fieldLocked(tell) {
    const why = window.FieldSyncUI && FieldSyncUI.locked ? FieldSyncUI.locked() : '';
    if (why && tell && Date.now() - lockToldAt > 4000) { lockToldAt = Date.now(); toast(why, 'warn'); }
    return !!why;
  }
  function undoSection(sec) {
    if (fieldLocked(true)) return;
    const st = EditHistory.undo(sec, state);
    if (!st) return;
    editStart = null;
    recompute(); renderNav(); renderMain(); persist();
    toast(`Đã hoàn tác: ${st.label}`);
  }
  // Nút "Hoàn tác" trong thông báo: chỉ hoàn tác đúng bước vừa ghi. Đã sửa thêm hoặc đã mở biên bản khác thì không đụng tới
  // (thông báo còn hiện nhiều giây; lấy "bước gần nhất" lúc bấm sẽ hoàn tác nhầm bước khác)
  function undoLastStep(sec) {
    const step = EditHistory.last(sec);
    return () => {
      if (step && EditHistory.last(sec) === step) undoSection(sec);
      else toast('Số liệu đã thay đổi sau thao tác này. Dùng nút “Hoàn tác” ở đầu hạng mục để lùi từng bước.', 'info');
    };
  }
  async function clearSection(sec) {
    const s = schema.sections.find(x => x.id === sec);
    if (!s || !EditHistory.hasData(sec, state, secOf(), T().attSections)) return;
    if (!(await AppDialog.confirm(`Xóa toàn bộ số liệu đã nhập của hạng mục ${s.no}. ${s.title}?\nCó thể hoàn tác bằng nút “Hoàn tác”.`, { ok: 'Xóa số liệu', danger: true }))) return;
    let n = 0;
    track(`Xóa số liệu hạng mục ${s.no}`, () => { n = EditHistory.clearSection(sec, state, secOf(), T().attSections); }).then(() => {
      recompute(); renderNav(); renderMain(); persist();
      toast(`Đã xóa ${n} ô số liệu của hạng mục ${s.no}.`, '', { undo: undoLastStep(sec) });
    });
  }
  function editToolsHTML(sec) {
    const n = EditHistory.count(sec), last = EditHistory.last(sec);
    const has = EditHistory.hasData(sec, state, secOf(), T().attSections);
    return `<div class="sec-edit" data-edittools="${sec}"><button class="btn small" data-undo="${sec}" ${n ? '' : 'disabled'} title="${esc(last ? `Hoàn tác: ${last.label} (Ctrl+Z)` : 'Chưa có thay đổi để hoàn tác')}">Hoàn tác<span class="n">${n ? ` · ${n}` : ''}</span></button>`
      + `<button class="btn small danger" data-clearsec="${sec}" ${has ? '' : 'disabled'} title="Xóa toàn bộ số liệu đã nhập của hạng mục này">Xóa số liệu hạng mục</button></div>`;
  }
  // Cập nhật nút sau khi gõ / nhập mà không vẽ lại trang
  function updateEditTools() {
    $$('[data-edittools]').forEach(box => { box.outerHTML = editToolsHTML(box.dataset.edittools); });
  }

  // Bố cục template theo số bảng: mẫu chung 3 pha 28 bảng, MBA 3 pha 110-220 kV 71 bảng, còn lại mẫu theo pha
  const layoutOfTables = n => (n >= 26 && n <= 32 ? '3P' : n === 71 ? '110' : '1P');
  // Loại thiết bị khác MBA: template tự nạp lưu riêng theo loại (khóa bbtn-mba.customTemplate.<loại>), bố cục = mã loại
  const isMbaType = () => EquipmentTypes.codeOf(state) === EquipmentTypes.DEFAULT;
  const tplKey = () => (isMbaType() ? LS_TPL : `${LS_TPL}.${EquipmentTypes.codeOf(state)}`);
  const layoutKey = () => (isMbaType() ? Schema.layoutOf(state.cfg) : EquipmentTypes.codeOf(state));
  function customTemplate() {
    try { const b = lsGet(tplKey()); return b ? JSON.parse(b) : null; } catch (_) { return null; }
  }
  // Template đã nạp (lưu trên máy) có bố cục của biên bản đang mở: dùng thay template nhúng khi trang không có sẵn template đó
  // (GitHub Pages không có js/embedded.js nên EMB.templates trống)
  function customFor(layout) {
    const c = customTemplate();
    return c && c.layout && c.layout === layout ? c : null;
  }
  function templateData() {
    if (state.cfg.template === 'custom') {
      const c = customTemplate();
      if (c) return c.b64;
      toast('Không tìm thấy template tùy chỉnh — dùng template có sẵn', true);
      state.cfg.template = isMbaType() ? 'A' : EquipmentTypes.codeOf(state);
    }
    const t = EMB.templates[state.cfg.template];
    if (t) return t.b64;
    const c = customFor(layoutKey());
    if (c) return c.b64;
    // MBA: template nhúng bất kỳ (cùng cấu trúc theo pha); loại khác không dùng mẫu MBA
    const any = isMbaType() && Object.values(EMB.templates)[0];
    return any ? any.b64 : null;
  }
  function templateName() {
    if (state.cfg.template === 'custom') { const c = customTemplate(); return c ? c.name : '(thiếu)'; }
    const t = EMB.templates[state.cfg.template];
    if (t) return t.name;
    const c = customFor(layoutKey());
    return c ? c.name : 'chưa có template';
  }
  // Template đã nạp trước khi app ghi bố cục: đọc số bảng một lần rồi lưu lại bố cục
  async function tagCustomLayout() {
    const c = customTemplate();
    if (!isMbaType() || !c || c.layout || !c.b64) return;
    try {
      const t = await DocxTemplate.load(c.b64);
      c.layout = layoutOfTables(t.tables.length);
      lsSet(tplKey(), JSON.stringify(c));
    } catch (e) { console.warn('Không đọc được template đã nạp:', e); }
  }

  // ---------------------------------------------------------------- state
  // keepCfg: giữ cấu hình của biên bản đang mở (cùng loại thiết bị)
  async function newRecord(keepCfg, type) {
    if (state && window.FieldSyncUI) FieldSyncUI.capture();
    clearPdfReview();
    const code = type || EquipmentTypes.codeOf(state);
    const cfg = keepCfg ? JSON.parse(JSON.stringify(state.cfg)) : EquipmentTypes.get(code).defaultCfg();
    state = { type: code, v: {}, cfg, sum: { tick: {}, ev: {} }, att: {}, created: new Date().toISOString() };
    EditHistory.reset();
    applyFactoryDefaults(cfg);
    schema = T().buildSchema(state.cfg);
    await readTemplateDefaults();
    const key = T().templateKeyFor ? T().templateKeyFor(state, fxOn()) : null;
    if (key && state.cfg.template !== 'custom' && key !== state.cfg.template && EMB.templates[key]) {
      state.cfg.template = key;
      state.v = {};
      await readTemplateDefaults();
    }
    if (state.cfg.topology === 'bank1p') {
      state.cfg.ps.A = state.cfg.ps.A || state.v['meta.serial'] || '';
      state.v['meta.serial'] = state.cfg.ps.A;
    }
    if (!state.v['meta.reason']) state.v['meta.reason'] = T().report.defaultReason || '';
    // biên bản mới: ngày, giờ thí nghiệm mặc định là thời điểm hiện tại (sửa được ở mục Lần thí nghiệm)
    Object.assign(state.v, { 'meta.date': DT.now().date, 'meta.time': DT.now().time });
    rememberTemplateHead();
    // biên bản mới: chưa gắn ngăn / thiết bị của danh mục
    ['bayId', 'pickSub', 'pickBay', 'pickEq', 'pickPhase', 'pickOrphan', 'eqClaim', 'eqTempSn'].forEach(k => { delete state.cfg[k]; });
    state.sig = FieldTrip.sig(state);
  }

  // Lấy giá trị sẵn có trong template (thông tin chung, Uo = 10 kV…) làm mặc định
  async function readTemplateDefaults() {
    const data = templateData();
    if (!data) return;
    Object.assign(state.v, Report.readDefaults(await DocxTemplate.load(data), schema));
  }
  // Đổi template giữa biên bản: chỉ điền giá trị mặc định của template mới vào ô còn trống
  async function fillTemplateDefaults() {
    const data = templateData();
    if (!data) return;
    const d = Report.readDefaults(await DocxTemplate.load(data), schema);
    Object.entries(d).forEach(([k, x]) => { if (!String(state.v[k] ?? '').trim()) state.v[k] = x; });
  }

  let saveT = null, stateSaveFailed = false;
  // Thay biên bản đang mở: hỏi khi có số chưa lưu CSDL (phiếu hiện trường: số đã nằm trong hàng chờ, không mất). → true: được thay
  async function confirmReplace(title, ok) {
    if (!state || (state.db && state.db.field) || !FieldTrip.dirty(state)) return true;
    const sn = String(state.v['meta.serial'] || '').trim();
    return AppDialog.confirm(`Biên bản đang mở${sn ? ` (${sn})` : ''} có số liệu CHƯA lưu CSDL, thay biên bản thì số đó mất. Bấm Hủy rồi Lưu (CSDL hoặc file .json) trước nếu cần giữ.`, { ok: ok || 'Thay biên bản', title, danger: true });
  }
  function persist() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const ok = lsSet(LS_STATE, JSON.stringify(state));
      if (!ok && !stateSaveFailed) Notify.show({ type: 'error', title: 'Máy không lưu tạm được biên bản', msg: 'Bộ nhớ trình duyệt đầy hoặc bị chặn. Lưu lên CSDL hoặc lưu file .json trước khi đóng trang.', timeout: 0 });
      stateSaveFailed = !ok;
    }, 350);
    if (window.FieldSyncUI) FieldSyncUI.changed(); // phiếu hiện trường: ô sửa vào hàng chờ gửi CSDL
  }

  // Lịch sử đo để đánh giá so với giá trị khởi đầu / lần trước — dùng chung cho màn hình và mọi bản xuất
  const evalOpts = () => ({ history: TrendInlineUI.history(), sessionId: state.db && state.db.sessionId });
  function recompute() {
    // lịch sử đo của thiết bị (CSDL / bản lưu tạm) → đánh giá xu hướng so với giá trị khởi đầu / lần trước
    res = T().evaluate(state, fxOn(), schema, evalOpts());
  }

  // ---------------------------------------------------------------- nav
  // Nhóm điều hướng theo luồng công việc (Flow.STEPS, C105): 1 Xuất xưởng · 2 Lịch sử · 3 Khởi tạo · 4 Nhập số liệu · 5 Đối chiếu ·
  // 6 Đánh giá tiêu chuẩn · 7 Xu hướng · 8 Báo cáo; sau đó CSDL · Tiêu chuẩn & tra cứu · Trợ giúp.
  // collapsible: nhóm đóng / mở được trên sidebar (vỏ React, src/app-shell.tsx)
  const NAV_GROUPS = {
    // bước 4 (nhiều hạng mục): thu gọn được, mặc định gọn — bấm tiêu đề nhóm để xổ ra
    ...Object.fromEntries(Flow.STEPS.map(st => [st.id, { label: `${st.no} · ${st.label}`, step: st.no, collapsible: st.id === 'f4' }])),
    db: { label: 'Cơ sở dữ liệu', collapsible: true },
    std: { label: 'Tiêu chuẩn & tra cứu', collapsible: true },
    // danh mục thiết bị (đầu thanh bên, tra cứu nhanh) và trang chính Thí nghiệm hiện trường: không có tiêu đề nhóm
    catalog: { label: '' },
    home: { label: '' },
    // vùng Công việc (trang chủ, danh mục, biên bản đã lưu) và Tra cứu & công cụ: không có tiêu đề nhóm (đã có tiêu đề vùng)
    work: { label: '' },
    tools: { label: '' },
  };
  // Ba vùng trên thanh bên: Công việc · Biên bản đang mở (các bước của luồng) · Tra cứu & công cụ
  const NAV_ZONES = { work: 'Công việc', rec: 'Biên bản đang mở', ref: 'Tra cứu & công cụ' };
  const zoneOf = groupId => (groupId === 'work' ? 'work' : Flow.isFlowGroup(groupId) ? 'rec' : 'ref');
  // tóm tắt biên bản đang mở cạnh tiêu đề vùng: loại · thiết bị · ngày · tình trạng lưu
  function recordZoneHint() {
    const v = state.v, sn = String(v['meta.serial'] || (state.cfg.ps && state.cfg.ps.A) || '').trim();
    const dev = sn || String(v['meta.site'] || '').trim();
    return [T().code, dev, String(v['meta.date'] || '').slice(0, 5), FieldTrip.stageText(state)].filter(Boolean).join(' · ');
  }
  // Tài khoản vai trò Hiện trường (field): chỉ trang chủ (phiếu được giao), khởi tạo (nhập số chế tạo) và các hạng mục nhập số
  const fieldOnly = () => !!(window.DB && DB.user && DB.role === 'field');
  // Số thứ tự bước theo các bước đang có trên thanh bên (loại không có Xuất xưởng: Lịch sử thí nghiệm là bước 1)
  function stepNos(items) {
    const ids = [];
    items.forEach(it => { if (Flow.isFlowGroup(it.groupId) && !ids.includes(it.groupId)) ids.push(it.groupId); });
    return Object.fromEntries(ids.map((id, i) => [id, String(i + 1)]));
  }
  const stepLabel = (groupId, nos) => { const st = Flow.STEPS.find(s => s.id === groupId); return st && nos[groupId] ? `${nos[groupId]} · ${st.label}` : ''; };
  // "Bước N · <txt>" theo số bước thật của biên bản (loại không có bước Xuất xưởng: các bước sau lùi một số)
  const stepText = (groupId, txt) => { const n = stepNos(navItems())[groupId]; const st = Flow.STEPS.find(s => s.id === groupId); const t = txt || (st && st.label) || ''; return n ? `Bước ${n} · ${t}` : t; };
  const FIELD_NAV = id => ['home', 'general', 'field', 'equipment'].includes(id);
  // Hạng mục thí nghiệm trên thanh bên, đánh số như BBTN. Mẫu chung 3 pha: mục 11 (đáp ứng tần số quét SFRA) không phải
  // hạng mục nhập liệu — báo cáo SFRA nạp ở trang Phụ lục → thêm mục 11 mở trang Phụ lục để số thứ tự liền mạch 1–13
  function sectionNavItems() {
    const items = schema.sections.map(s => ({ id: s.id, no: String(s.no), title: s.title }));
    if (typeHas('appendix') && schema.layout === Schema.LAYOUT_3P && !schema.sections.some(s => String(s.no) === '11')) {
      const at = items.findIndex(it => Number(it.no) > 11);
      items.splice(at < 0 ? items.length : at, 0, { id: 'appendix', no: '11', title: 'Đáp ứng tần số quét (SFRA) — phụ lục' });
    }
    return items;
  }
  // Bước 8: gửi số liệu sang QLTN (mẫu có phiếu QLTN) và tệp phụ lục chụp sóng OLTC riêng (mẫu có phụ lục này)
  const qltnForm = () => (typeHas('qltn') && window.QltnUI ? QltnUI.formOf(state, schema) : null);
  const qltnOn = () => !!qltnForm();
  const oltcAppxOn = () => !!(T().report && T().report.oltcFile) && schema.sections.some(s => s.id === 'oltc');
  function navItems() {
    const all = navItemsAll();
    // vai trò Hiện trường: thanh bên rút gọn (trang chủ, khởi tạo, nhập số); các trang khác vẫn mở được qua liên kết
    return fieldOnly() ? all.filter(it => FIELD_NAV(it.id) || it.groupId === 'f4' && it.id !== 'model3d') : all;
  }
  function navItemsAll() {
    const g = groupId => it => Object.assign(it, { groupId });
    const opt = (name, it) => (typeHas(name) ? [it] : []);
    // Vùng Công việc: trang chủ, danh mục thiết bị (mọi tài khoản xem; thêm / sửa / xóa theo vai trò, Catalog.perm), biên bản đã lưu (CSDL)
    return [{ id: 'home', no: 'TN', title: 'Trang chủ' }, { id: 'catalog', no: '≡', title: 'Danh mục thiết bị' }, { id: 'db', no: 'DB', title: 'Biên bản đã lưu (CSDL)' }, { id: 'equipment', no: 'HS', title: 'Hồ sơ thiết bị (quét QR)' }].map(g('work'))
      // Vùng Biên bản đang mở: các bước của luồng
      .concat(opt('factory', { id: 'factory', no: 'XX', title: 'Số liệu xuất xưởng' }).map(g('f1')))
      .concat([{ id: 'history', no: 'LS', title: 'Các lần thí nghiệm trước' }].concat(opt('importReport', { id: 'importReport', no: 'NB', title: 'Nhập BBTN cũ' })).map(g('f2')))
      // Thông tin chung & cấu hình (trình khởi tạo 4 bước) — cũng mở bằng nút Mới hoặc bấm thanh thông tin BBTN; rồi lưu nháp, giao hiện trường
      .concat([{ id: 'general', no: 'KT', title: 'Thông tin chung & cấu hình' }, { id: 'fieldTrip', no: 'GH', title: 'Lưu nháp & giao hiện trường' }].map(g('f3')))
      .concat([{ id: 'field', no: 'HT', title: 'Nhập nhanh từng ô (điện thoại)' }].concat(opt('model3d', { id: 'model3d', no: '0', title: `Mô hình 3D ${T().code}` }), sectionNavItems()).map(g('f4')))
      .concat([{ id: 'compare', no: 'ĐC', title: 'Bảng đối chiếu' }].map(g('f5')))
      .concat([{ id: 'summary', no: 'Σ', title: 'Tổng hợp & kết luận' }].map(g('f6')))
      .concat([{ id: 'trend', no: '↗', title: 'Xu hướng' }].map(g('f7')))
      .concat([{ id: 'siteReport', no: 'BC', title: 'Báo cáo hiện trường' }]
        .concat(qltnOn() ? [{ id: 'qltn', no: 'QL', title: 'Gửi sang QLTN' }] : [])
        .concat(oltcAppxOn() ? [{ id: 'oltcAppx', no: 'SO', title: 'Phụ lục chụp sóng OLTC' }] : [])
        .concat(opt('appendix', { id: 'appendix', no: 'PL', title: 'Phụ lục BBTN' })).map(g('f8')))
      // Vùng Tra cứu & công cụ
      .concat([{ id: 'abnormal', no: 'BT', title: 'Thống kê bất thường' }, { id: 'fieldSheet', no: 'PH', title: 'Phiếu Google Sheet (cách cũ)' }, { id: 'labels', no: 'QR', title: 'In tem mã QR thiết bị' }].map(g('tools')))
      .concat([{ id: 'criteria', no: 'TC', title: 'Bộ tiêu chí đánh giá' }, { id: 'kconf', no: 'K', title: 'Hệ số quy đổi sứ' },
        { id: 'standards', no: 'TV', title: 'Thư viện tài liệu' }, { id: 'schematics', no: 'MN', title: 'Mạch nội bộ thiết bị' }, { id: 'guidecfg', no: 'HD', title: 'Cấu hình hướng dẫn đo' }].map(g('std')));
    // Không đặt trên thanh bên: Người dùng & phân quyền (admin mở từ menu tài khoản, nhóm Quản trị) và Hướng dẫn sử dụng
    // (nút ? góc trên phải, phím F1)
  }
  // Thanh điều hướng vẽ như sơ đồ một sợi: mỗi hạng mục là một ngăn lộ, trạng thái là ký hiệu máy cắt
  const BRK_LABEL = { pass: 'Đạt — máy cắt đóng', warn: 'Cần xem xét', fail: 'Không đạt — máy cắt cắt', missing: 'Thiếu dữ liệu', info: 'Tham khảo' };
  let navPrev = null;
  const navChangedAt = {};
  // Gợi ý trạng thái từng bước của luồng (cạnh tên nhóm trên thanh bên)
  function flowCtx() {
    const sec = (res && res.sec) || {};
    const secs = schema.sections.filter(s => !(sec[s.id] && sec[s.id].skipped));
    const st = id => sec[id] && sec[id].status;
    const hist = TrendInlineUI.history();
    const trend = (res && res.findings || []).filter(f => f.trend);
    return {
      noFactory: !!state.cfg.noFactory, hasFactory: !!fxOn(),
      // máy tạo trước trong danh mục (số tạm TAM-…) đã chọn: coi như đã có thiết bị
      hasSerial: !!String(state.v['meta.serial'] || (state.cfg.ps && state.cfg.ps.A) || '').trim() || !!Object.keys(state.cfg.eqTempSn || {}).length, hasDate: !!String(state.v['meta.date'] || '').trim(),
      historyCount: Readiness.sessions(hist, String(state.v['meta.date'] || ''), state.db && state.db.sessionId).length, historyLoaded: hist.length > 0 || !!(window.DB && DB.user), // chưa đăng nhập: không biết có lịch sử hay không
      items: { n: secs.length, done: secs.filter(s => st(s.id) && st(s.id) !== 'missing').length, fail: secs.filter(s => st(s.id) === 'fail').length, warn: secs.filter(s => st(s.id) === 'warn').length },
      trendFail: trend.filter(f => f.trendFail).length, trendCount: trend.length,
    };
  }
  // Nút Trước / Tiếp theo thứ tự luồng ở cuối trang
  function pagerHTML() {
    const { prev, next } = Flow.pager(navItems(), current);
    if (!prev && !next) return '';
    // mục trang (có icon trên thanh bên) không ghi mã ngắn; hạng mục thí nghiệm giữ số
    const nos = stepNos(navItems());
    const lbl = it => `${nos[it.groupId] ? `Bước ${nos[it.groupId]} · ` : ''}${/^\d+$/.test(String(it.no)) ? `${it.no}. ` : ''}${it.title}`;
    // dính đáy màn hình khi cuộn; nhãn hai tầng: hướng (Trước / Tiếp) + tên mục cắt bằng dấu … (title đủ tên)
    const btn = (it, dir, cls, ic) => `<button type="button" class="btn${cls}" data-nav="${esc(it.id)}" title="${esc(lbl(it))}">`
      + `${dir === 'Trước' ? Icons.svg(ic) : ''}<span class="pg-txt"><span class="pg-dir">${dir}</span><span class="pg-t">${esc(lbl(it))}</span></span>${dir === 'Tiếp' ? Icons.svg(ic) : ''}</button>`;
    // trang Nhập hiện trường có nút Trước / Tiếp chuyển ô riêng: thanh chuyển bước không dính đáy (tránh hai cặp nút chồng nhau)
    return `<nav class="flow-pager${current === 'field' ? ' is-static' : ''}" aria-label="Trang trước / tiếp theo luồng công việc">${prev ? btn(prev, 'Trước', ' pg-prev', 'chevron-left') : '<span></span>'}`
      + `${next ? btn(next, 'Tiếp', ' primary pg-next', 'chevron-right') : '<span></span>'}</nav>`;
  }
  function renderNav() {
    const items = navItems();
    const fctx = flowCtx();
    const zoneHintRec = recordZoneHint();
    const nos = stepNos(items);
    const first = !navPrev;
    navPrev = navPrev || {};
    const renderedItems = items.map(it => {
      const G = NAV_GROUPS[it.groupId] || {};
      const S = res && res.sec[it.id];
      const status = S && S.status ? S.status : '';
      if (!first && navPrev[it.id] !== status) navChangedAt[it.id] = Date.now();
      navPrev[it.id] = status;
      const flip = status && Date.now() - (navChangedAt[it.id] || 0) < 600;
      const tip = S && S.skipped ? 'Không thực hiện' : status ? BRK_LABEL[status] : (S ? 'Chưa nhập' : '');
      const workflow = S ? Workflow.stateOf(S, current === it.id) : '';
      return {
        id: it.id,
        no: it.no,
        title: it.title,
        groupId: it.groupId,
        group: stepLabel(it.groupId, nos) || G.label || '',
        zone: zoneOf(it.groupId),
        zoneLabel: NAV_ZONES[zoneOf(it.groupId)],
        zoneHint: zoneOf(it.groupId) === 'rec' ? zoneHintRec : '',
        groupHint: Flow.isFlowGroup(it.groupId) ? Flow.hint(it.groupId, fctx).text : '',
        groupTone: Flow.isFlowGroup(it.groupId) ? Flow.hint(it.groupId, fctx).tone : '',
        // vai trò Hiện trường: nhóm Nhập số liệu luôn mở (thanh bên đã rút gọn)
        collapsible: !!G.collapsible && !(fieldOnly() && it.groupId === 'f4'),
        status,
        flip: !!flip,
        tip,
        workflow,
        workflowLabel: workflow ? Workflow.STATE[workflow] : '',
        failCount: S && S.counts ? Number(S.counts.fail || 0) : 0,
        current: current === it.id,
      };
    });
    window.dispatchEvent(new CustomEvent('legacy:navigation', {
      detail: {
        items: renderedItems,
        progressHTML: Workflow.progressHTML(schema.sections, res ? res.sec : {}, esc),
      },
    }));
  }
  // Thanh "Phiên hiện tại" (C105): thiết bị, S/N · pha, ngày, loại thí nghiệm, tình trạng lưu CSDL — bấm để sửa (trình khởi tạo);
  // "Phiên khác" mở một phiên trong lịch sử của thiết bị (CSDL) thay cho biên bản đang lập
  function renderRecordChip() {
    const v = state.v, u = fxOn() && FX.unit(v['meta.serial']);
    const serial = v['meta.serial'] || (state.cfg.ps && state.cfg.ps.A) || '';
    const ps = state.cfg.ps || {};
    // một dòng giá trị; tên trường nằm ở title (di chuột) và chữ cho trình đọc màn hình
    const f = (lbl, val, cls = '', attrs = '') => `<span class="sess-f${cls}"${attrs} title="${lbl}"><span class="sr-only">${lbl}: </span>${val}</span>`;
    // mẫu chung 3 pha (tổ 3 máy 1 pha, chung BBTN): S/N đủ 3 máy A, B, C — mỗi máy một ô, vạch màu pha
    const sn = schema && schema.layout === Schema.LAYOUT_3P
      ? ['A', 'B', 'C'].map(p => f(`S/N pha ${p}`, esc(ps[p] || (p === 'A' ? serial : '') || '—'), ' sess-sn chip-sn', ` data-ph="${p}"`)).join('')
      : f(`Số chế tạo${u ? (u.threePhase ? ' · 3 pha' : ` · pha ${esc(u.phase)}`) : ''}`, serial ? esc(serial) : 'chưa có S/N', serial ? ' sess-sn' : ' sess-sn is-empty');
    const [dbCls, dbText, dbTip] = { saved: ['saved', 'Đã lưu', 'Phiên đã lưu trong CSDL'], dirty: ['unsaved', 'Có sửa chưa lưu', 'Có chỉnh sửa sau lần lưu CSDL gần nhất'],
      none: ['unsaved', 'Chưa lưu', 'Chỉ lưu tạm trên máy này'] }[FieldTrip.saveState(state)];
    const wrap = $('#recordChip');
    const wasOpen = !!(wrap.querySelector('details.sess-menu') || {}).open;
    wrap.innerHTML = '<div class="sess-bar">'
      + `<button type="button" class="record-edit sess-edit${current === 'general' ? ' on' : ''}" data-nav="general" data-setup="${current === 'general' ? setupStep : 'test'}" `
      + 'title="Biên bản đang lập — bấm để sửa thông tin chung & cấu hình"><span class="sr-only">Biên bản đang lập, sửa thông tin chung & cấu hình: </span>'
      + `<span class="sess-dev"><span class="sess-dev-l">${esc(T().label)}</span><span class="sess-dev-s" aria-hidden="true">${esc(EquipmentTypes.codeOf(state))}</span></span>${sn}`
      + f(`Ngày thí nghiệm${v['meta.time'] ? ' ' + esc(v['meta.date'] || '') + ' ' + esc(v['meta.time']) : ''}`, esc(v['meta.date'] || 'chưa có ngày'), ' sess-date')
      + f('Loại thí nghiệm', esc(v['meta.reason'] || 'chưa chọn loại'), ' sess-reason')
      + `<span class="sess-db ${dbCls}" title="${dbTip}">${dbText}</span>`
      + '<span class="record-edit-icon" aria-hidden="true">' + Icons.svg('pencil') + '</span></button>'
      + `<details class="sess-menu"${wasOpen ? ' open' : ''}><summary title="Mở một phiên thí nghiệm khác của thiết bị">${Icons.svg('history')}<span class="sess-menu-t">Phiên khác</span></summary><div class="sess-list" role="menu">${sessionMenuHTML(serial)}</div></details>`
      + '</div>';
  }
  // Danh sách phiên trong lịch sử của thiết bị (đã tải cho xu hướng) để mở lại
  function sessionMenuHTML(serial) {
    const KL = Common.KIND_LABEL;
    const head = '<div class="sess-list-head">Các phiên của thiết bị trong CSDL</div>';
    const all = '<button type="button" class="sess-item sess-all" data-nav="db" role="menuitem">Tất cả biên bản đã lưu' + Icons.svg('chevron-right') + '</button>';
    if (!serial) return head + '<div class="sess-empty">Chọn thiết bị ở bước 3 để xem các phiên của thiết bị.</div>' + all;
    if (!(window.DB && DB.user) && !TrendInlineUI.history().length) return head + '<div class="sess-empty">Đăng nhập CSDL để xem và mở các phiên thí nghiệm khác.</div>' + all;
    const list = Readiness.sessionList(TrendInlineUI.history(), state.db && state.db.sessionId);
    if (!list.length) return head + '<div class="sess-empty">Chưa có phiên nào khác của thiết bị trong CSDL.</div>' + all;
    const vn = Common.vnDate;
    return head + list.map(x => x.kind === 'FAT'
      ? `<div class="sess-item off" title="Lần xuất xưởng nhập từ Test report: chỉ có số liệu, không có biểu mẫu BBTN"><b>${esc(vn(x.date))}</b> ${esc(KL[x.kind] || x.kind)}<span class="note">${x.n} giá trị · chỉ số liệu</span></div>`
      : `<button type="button" class="sess-item" role="menuitem" data-act="sessOpen" data-id="${esc(x.id)}" data-label="${esc(`${vn(x.date)} · ${KL[x.kind] || x.kind}`)}"><b>${esc(vn(x.date))}</b> ${esc(KL[x.kind] || x.kind)}<span class="note">${x.n} giá trị</span></button>`).join('') + all;
  }

  // ---------------------------------------------------------------- ô đọc tự động cần kiểm tra (vd từ ảnh nameplate)
  // state.att.ocr[khóa] = { status: 'check' | 'missing', label, conf, why }; khóa cấu hình ghi "cfg.<đường dẫn>"
  const flagOf = k => (state.att && state.att.ocr && state.att.ocr[k]) || null;
  function flagHTML(k) {
    const fl = flagOf(k);
    if (!fl) return { cls: '', note: '' };
    // fl.src: tự điền khi khởi tạo BBTN (CSDL / Test report); không có src: đọc từ ảnh nameplate
    const note = fl.src ? (fl.status === 'missing' ? `Chưa có trong ${fl.src} — nhập tay` : `Tự điền từ ${fl.src} — kiểm tra lại`)
      : fl.status === 'missing' ? 'Không đọc được trên ảnh — nhập tay' : `Đọc từ ảnh, độ tin cậy ${fl.conf} %${fl.why ? ` (${fl.why})` : ''} — kiểm tra lại`;
    return { cls: ` flag-${fl.status}`, note: `<span class="note flag-note">${esc(note)}</span>` };
  }
  // Người dùng sửa ô → coi như đã kiểm tra, bỏ tô nền
  function clearFlag(k, el) {
    if (!flagOf(k)) return;
    delete state.att.ocr[k];
    if (state.att.phaseFill) delete state.att.phaseFill[k]; // số liệu pha khác người dùng sửa lại → coi là số đo của lần này
    const td = el && el.closest('td.flag-check');
    if (td) { td.classList.remove('flag-check'); td.removeAttribute('title'); }
    const box = el && el.closest('.field');
    if (box) { box.classList.remove('flag-check', 'flag-missing'); const n = box.querySelector('.flag-note'); if (n) n.remove(); }
    const banner = $('[data-flagbanner]');
    if (banner) banner.outerHTML = flagBannerHTML();
  }
  function flagBannerHTML() {
    const fl = Object.entries((state.att && state.att.ocr) || {});
    if (!fl.length) return '<div data-flagbanner hidden></div>';
    const chk = fl.filter(([, x]) => x.status === 'check').map(([, x]) => x.label), miss = fl.filter(([, x]) => x.status === 'missing').map(([, x]) => x.label);
    // nguồn: ảnh nameplate (không có src) hoặc tự điền khi khởi tạo (CSDL / test report)
    const fromPhoto = fl.some(([, x]) => !x.src), fromAuto = fl.some(([, x]) => x.src);
    const autoSrc = [...new Set(fl.filter(([, x]) => x.src && x.status === 'check').map(([, x]) => x.src))];
    const title = fromAuto && !fromPhoto ? `Thông tin tự điền${autoSrc.length ? ` từ ${autoSrc.join(', ')}` : ''} cần xem lại.`
      : fromPhoto && !fromAuto ? 'Thông tin đọc từ ảnh nameplate cần xem lại.' : 'Thông tin tự điền và đọc từ ảnh nameplate cần xem lại.';
    const missText = fromAuto && !fromPhoto ? 'Chưa có trong CSDL / test report, cần nhập tay' : 'Không đọc được, cần nhập tay';
    return `<div class="callout warn flag-banner" data-flagbanner><b>${esc(title)}</b>
      ${chk.length ? `<div><span class="flag-key check"></span>Cần kiểm tra: ${chk.map(esc).join(', ')}</div>` : ''}
      ${miss.length ? `<div><span class="flag-key missing"></span>${missText}: ${miss.map(esc).join(', ')}</div>` : ''}
      <div class="row-actions"><button class="btn small" data-act="flagsDone">Đã kiểm tra hết — bỏ tô nền</button></div></div>`;
  }

  // ---------------------------------------------------------------- render primitives
  // Ngày thí nghiệm: chọn ngày + giờ phút (lịch của trình duyệt), nút "Bây giờ", thanh kéo chỉnh giờ phút.
  // meta.date giữ dạng dd/mm/yyyy như cũ (BBTN, CSDL, nhập BBTN cũ dùng chuỗi này); giờ phút lưu riêng ở meta.time (HH:MM).
  // Ngày dạng khác (vd "12–14/05/2025" đọc từ BBTN cũ) → giữ ô chữ để không mất giá trị.
  const DT = {
    pad: n => String(n).padStart(2, '0'),
    time: s => { const m = String(s || '').match(/^(\d{1,2}):(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? `${DT.pad(m[1])}:${m[2]}` : ''; },
    mins: t => (t ? +t.slice(0, 2) * 60 + +t.slice(3) : 0),
    hm: n => `${DT.pad(Math.floor(n / 60))}:${DT.pad(n % 60)}`,
    vn: iso => { const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; },
    now: () => { const d = new Date(); return { date: `${DT.pad(d.getDate())}/${DT.pad(d.getMonth() + 1)}/${d.getFullYear()}`, time: DT.hm(d.getHours() * 60 + d.getMinutes()) }; },
  };
  function dateTimeHTML(f, id) {
    const val = String(state.v['meta.date'] ?? '').trim();
    const iso = Common.isoDate(val);
    if (val && !iso) return null;
    const tm = DT.time(state.v['meta.time']);
    const fl = flagHTML(f.k);
    return `<div class="field dt-field${fl.cls}"><label for="${id}">${esc(f.label)} (ngày, giờ)</label>`
      + `<input id="${id}" type="datetime-local" step="60" data-k="meta.date" data-dt value="${iso ? `${iso}T${tm || '00:00'}` : ''}">`
      + `<div class="dt-row"><input type="range" class="dt-slide" min="0" max="1439" step="1" value="${DT.mins(tm)}" data-dtslide aria-label="Kéo chỉnh giờ phút thí nghiệm"${iso ? '' : ' disabled'}>`
      + '<button type="button" class="btn small" data-act="dtNow" title="Đặt ngày, giờ hiện tại">Bây giờ</button></div>'
      + `<span class="note">Kéo thanh để chỉnh giờ: <b data-dtshow>${tm || '--:--'}</b></span>${fl.note}</div>`;
  }
  // ô ngày giờ → meta.date (dd/mm/yyyy) + meta.time; trả về giá trị meta.date
  function dtFromInput(el) {
    const [d, t] = String(el.value || '').split('T');
    state.v['meta.time'] = d ? DT.time(t) : '';
    syncDtSlide(el);
    return DT.vn(d);
  }
  function syncDtSlide(dtEl) {
    const box = dtEl.closest('.dt-field');
    if (!box) return;
    const tm = DT.time(state.v['meta.time']), s = $('[data-dtslide]', box), show = $('[data-dtshow]', box);
    if (s) { s.value = DT.mins(tm); s.disabled = !dtEl.value; }
    if (show) show.textContent = tm || '--:--';
  }
  function onDtSlide(el, e) {
    const box = el.closest('.dt-field'), dtEl = box && $('[data-dt]', box);
    if (!dtEl || !dtEl.value) return;
    const tm = DT.hm(+el.value);
    dtEl.value = `${dtEl.value.split('T')[0]}T${tm}`;
    state.v['meta.time'] = tm;
    const show = $('[data-dtshow]', box);
    if (show) show.textContent = tm;
    if (e.type === 'change') persist();
  }
  function setDtNow() {
    const n = DT.now();
    state.v['meta.date'] = n.date; state.v['meta.time'] = n.time;
    clearFlag('meta.date');
    renderMain(); scheduleEval();
  }

  function fieldHTML(f, opts = {}) {
    const k = f.k, val = state.v[k] ?? '';
    const id = 'f_' + k.replace(/\W/g, '_');
    if (k === 'meta.date' && !opts.calc) { const dt = dateTimeHTML(f, id); if (dt) return dt; }
    let ctrl;
    if (f.type === 'select') {
      // giá trị cũ không còn trong danh sách (vd lý do "Định kỳ" trước đây, chữ đọc từ PDF) vẫn hiện và giữ nguyên
      const opts2 = val && !f.options.includes(val) ? f.options.concat([val]) : f.options;
      ctrl = `<select id="${id}" data-k="${k}">${opts2.map(o => `<option ${o === val ? 'selected' : ''}>${esc(o)}${f.options.includes(o) ? '' : ' (giá trị cũ)'}</option>`).join('')}</select>`;
    } else if (f.type === 'textarea') {
      ctrl = `<textarea id="${id}" data-k="${k}" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>`;
    } else if (opts.calc) {
      ctrl = `<div class="calcval" data-c="${k}"></div>`;
    } else {
      const list = f.serial && FX ? ' list="dlSerials"' : '';
      ctrl = `<input id="${id}" data-k="${k}" value="${esc(val)}" ${f.num ? 'inputmode="decimal"' : ''} placeholder="${esc(f.placeholder || '')}"${list}>`;
    }
    const fl = flagHTML(k);
    return `<div class="field ${f.type === 'textarea' ? 'wide' : ''}${fl.cls}"><label for="${id}">${esc(f.label)}</label>${ctrl}${opts.note ? `<span class="note">${opts.note}</span>` : ''}${fl.note}</div>`;
  }
  function cfgField(path, label, opts = {}) {
    const val = path.split('.').reduce((o, p) => (o ? o[p] : ''), state.cfg) ?? '';
    const id = 'c_' + path.replace(/\W/g, '_');
    let ctrl;
    if (opts.options) ctrl = `<select id="${id}" data-cfg="${path}">${opts.options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
    else ctrl = `<input id="${id}" data-cfg="${path}" value="${esc(Array.isArray(val) ? val.join(', ') : val)}" ${opts.list ? 'list="dlSerials"' : ''} ${opts.num ? 'inputmode="decimal"' : ''}>`;
    const fl = flagHTML('cfg.' + path);
    return `<div class="field ${opts.wide ? 'wide' : ''}${fl.cls}"><label for="${id}">${esc(label)}</label>${ctrl}${opts.note ? `<span class="note">${opts.note}</span>` : ''}${fl.note}</div>`;
  }

  function gridHTML(g) {
    const ro = !!g.readonly;
    const cpcBtn = TU().gridTools ? TU().gridTools(g, App) : '';
    const gv = GridViewsUI.plan(g), gvTools = GridViewsUI.toolsHTML(gv, g); // kiểu bảng gọn / kết quả dưới ô (null: bảng đầy đủ)
    let h = `<div class="grid-block"${GridViewsUI.blockAttr(gv, g)}>${g.title || cpcBtn || gvTools ? `<div class="grid-title">${esc(g.title || '')}${cpcBtn}${gvTools}</div>` : ''}<div class="grid-wrap ${ro ? 'readonly' : ''}"><table class="grid" data-grid="${g.id}"><thead><tr><th>${esc(g.corner || '')}</th>`;
    // cột pha: gắn mã pha để tô vạch màu A vàng · B xanh · C đỏ
    g.cols.forEach(c => {
      const ph = c.phase ? String(c.k).charAt(0).toUpperCase() : '';
      // đề mục cột sửa được (cột có defLabel); khóa lưu c.hk (dùng chung nhiều bảng, vd chỉ danh BCT theo phía) hoặc lưới.cột
      const hk = c.hk || `${g.id}.${c.k}`;
      const lbl = g.editHdr && c.defLabel !== undefined && !c.noEdit
        ? `<input class="hdr" data-hk="${esc(hk)}" value="${esc(c.label)}" placeholder="${esc(c.defLabel)}" title="Sửa đề mục cột — để trống để dùng lại “${esc(c.defLabel)}”" aria-label="Đề mục cột ${esc(c.label)}" autocomplete="off">`
        : c.hk ? `<span data-hkm="${esc(c.hk)}">${esc(c.label)}</span>` : esc(c.label);
      h += `<th${ph ? ` data-ph="${ph}" title="Pha ${ph}"` : ''}${GridViewsUI.colAttr(gv, c)}>${lbl}</th>`;
    });
    h += `${GridViewsUI.headCell(gv)}</tr></thead><tbody>`;
    g.rows.forEach((r, ri) => {
      const typeLbl = TU().rowLabel ? TU().rowLabel(g, r, App) : null;
      if (g.editLabels) {
        h += `<tr><th class="lbl-cell"><input class="lbl" data-lbl="${esc(r.lk || r.k)}" data-lblcfg="${g.labelCfg}" value="${esc(r.label)}" placeholder="${esc(r.defLabel || g.corner || '')}" autocomplete="off">`
          + (r.extra && g.addRow ? `<button class="row-del" data-act="${g.addRow.del}" data-rk="${r.k}" title="Xóa dòng" aria-label="Xóa dòng">${Icons.svg('x')}</button>` : '') + '</th>';
      } else if (g.mirrorLabels) h += `<tr><th data-lblm="${esc(r.lk || r.k)}">${esc(r.label)}</th>`;
      else {
        // nhãn hàng sửa được, lưu vào một ô số liệu (vd đầu phân dòng BCT thực đo "1S1-1S3")
        const ed = TU().rowLabelEdit ? TU().rowLabelEdit(g, r, App) : null;
        if (ed) h += `<tr><th class="lbl-cell lbl-edit"><input class="lbl" data-k="${esc(ed.key)}" value="${esc(ed.value)}" placeholder="${esc(ed.placeholder)}" aria-label="${esc(ed.aria)}" title="${esc(ed.title)}" autocomplete="off"><span class="lbl-suffix">${esc(ed.suffix)}</span></th>`;
        else h += `<tr><th>${esc(typeLbl || r.label)}</th>`;
      }
      // tên ô cho trình đọc màn hình: "bảng: hàng – cột" (không hiện ra giao diện)
      const rowName = String(typeLbl || r.label || r.defLabel || r.k).replace(/<[^>]*>/g, '').trim();
      g.cols.forEach((c, ci) => {
        const key = `${g.id}.${r.k}.${c.k}`, gx = GridViewsUI.colAttr(gv, c);
        const aria = ` aria-label="${esc(`${g.title ? g.title + ': ' : ''}${rowName} – ${String(c.label || c.defLabel || c.k).replace(/<[^>]*>/g, '').trim()}`)}"`;
        if (g.skip && g.skip(r.k, c.k)) { h += `<td class="na"${gx}></td>`; return; }
        if (ro || c.calc) { h += `<td class="calc"${gx}><span class="cv" data-c="${key}"></span>${/\.c20$/.test(g.id) ? `<span class="hint" data-h="${key}"></span>` : ''}</td>`; return; }
        const val = esc(state.v[key] ?? '');
        if (c.options) {
          const cur = state.v[key] ?? '';
          const opts = (c.noBlank ? [] : ['']).concat(c.options, cur && !c.options.includes(cur) ? [cur] : []);
          h += `<td><select data-k="${key}" data-g="${g.id}" data-r="${ri}" data-col="${ci}"${aria}>${opts.map(o => `<option ${o === cur ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></td>`;
          return;
        }
        if (r.select) {
          h += `<td><select data-k="${key}" data-g="${g.id}" data-r="${ri}" data-col="${ci}"${aria}>${r.select.map(o => `<option ${o === state.v[key] ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></td>`;
          return;
        }
        const text = r.text || c.text;
        // Bảng đã có cột độ lệch riêng (ΔR, ΔK, sai số) thì không lặp lại gợi ý dưới ô
        const hasDevCol = g.cols.some(x => x.k === 'd' + c.k || x.k === c.k + 'e');
        const hint = hasDevCol || c.auto || r.auto ? '' : `<span class="hint" data-h="${key}"></span>`;
        const fl = flagOf(key);
        const flAttr = fl && fl.src ? ` class="flag-check" title="${esc(`Tự điền từ ${fl.src}${fl.why ? ` (${fl.why})` : ''} — kiểm tra lại; sửa ô là bỏ tô nền`)}"` : '';
        // cột pha của bảng cho phép chép nhanh (vd tỷ số biến): nút ⇉ chép giá trị ô sang 2 pha còn lại cùng hàng
        const phc = c.phase && TU().phaseCopy && TU().phaseCopy(g)
          ? `<button type="button" class="ph-copy" data-phcopy="${key}" tabindex="-1" title="Chép giá trị sang các pha còn lại cùng hàng để sửa số lẻ (Ctrl+D)" aria-label="Chép sang các pha còn lại">⇉</button>` : '';
        h += `<td${flAttr}${gx}><input data-k="${key}" data-g="${g.id}" data-r="${ri}" data-col="${ci}" class="${text ? 'text' : ''} ${c.auto || c.fill || r.text || r.auto ? 'auto' : ''}" value="${val}" ${text ? '' : 'inputmode="decimal"'}${aria}${phc ? ' placeholder=" "' : ''} autocomplete="off">${phc}${hint}${text ? '' : GridViewsUI.subHTML(gv, g, r, c, key)}</td>`;
      });
      h += `${GridViewsUI.rowCell(gv)}</tr>`;
    });
    h += `</tbody></table></div>${GridViewsUI.footHTML(gv)}`;
    if (g.addRow) h += `<div class="row-actions"><button class="btn small" data-act="${g.addRow.act}">${esc(g.addRow.label)}</button></div>`;
    return h + '</div>';
  }

  // kind (C105): 'standard' — chỉ dòng theo ngưỡng cứng (bước 6); 'trend' — chỉ dòng xu hướng (bước 7); bỏ trống — tất cả
  // Ô bảng đánh giá liệt kê nhiều giá trị / lần so ("a; b; c"): mỗi phần một dòng
  const lines = x => String(x || '').split('; ').map(esc).join('<br>');
  function findingsHTML(secId, kind) {
    const list = res.findings.filter(f => (secId === '*' || f.sec === secId) && (!kind || FindingKind.kindOf(f) === kind));
    const fkey = kind ? `${secId}:${kind}` : secId;
    const fk = filters[fkey] || 'all';
    const counts = { all: list.length };
    ['fail', 'warn', 'missing', 'pass', 'info'].forEach(s => { counts[s] = list.filter(f => f.status === s).length; });
    const shown = list.filter(f => fk === 'all' || f.status === fk);
    const secTitle = id => { const s = schema.sections.find(x => x.id === id); return s ? `${s.no}. ${s.title}` : id; };
    const title = kind === 'trend' ? 'Đánh giá xu hướng (so với giá trị khởi đầu / lần trước)' : kind === 'standard' ? 'Đánh giá theo tiêu chuẩn (ngưỡng QĐ 1901, nhà chế tạo, so với xuất xưởng)' : 'So sánh với số liệu xuất xưởng & đánh giá';
    let h = `<div class="findings" data-findings="${fkey}">${kind === 'trend' ? '' : criteriaNote()}<div class="findings-head"><h3>${title}</h3><div class="filters">`;
    [['all', 'Tất cả'], ['fail', 'Không đạt'], ['warn', 'Cần xem xét'], ['missing', 'Thiếu dữ liệu'], ['pass', 'Đạt'], ['info', 'Tham khảo']].forEach(([k, t]) => {
      if (k !== 'all' && !counts[k]) return;
      h += `<button data-filter="${k}" data-fsec="${fkey}" class="${fk === k ? 'on' : ''}">${t} · ${counts[k]}</button>`;
    });
    h += '</div></div>';
    const none = kind === 'trend' ? 'Chưa có dòng xu hướng: cần lịch sử thí nghiệm của máy trong CSDL (bước 2) và số liệu đo lần này.' : 'Chưa có số liệu để đánh giá — nhập số liệu ở các bảng phía trên.';
    if (!shown.length) return h + `<div class="empty">${list.length ? 'Không có mục nào theo bộ lọc.' : none}</div></div>`;
    h += `<div class="table-scroll"><table class="ftable"><thead><tr>${secId === '*' ? '<th>Hạng mục</th>' : ''}<th>Nội dung</th><th>Vị trí / pha / nấc</th><th>Giá trị đo</th><th>Quy đổi</th><th>Tham chiếu</th><th>Độ lệch</th><th>Giới hạn</th><th>Đánh giá</th><th>Căn cứ</th><th>Ghi chú</th></tr></thead><tbody>`;
    shown.forEach(f => {
      h += `<tr class="st-${f.status}">${secId === '*' ? `<td>${esc(secTitle(f.sec))}</td>` : ''}<td class="f-item">${esc(f.item)}</td><td class="f-loc">${esc(f.loc || '')}</td><td class="num f-val">${lines(f.meas)}</td><td class="num f-val">${lines(f.conv)}</td><td class="f-ref">${lines(f.ref)}</td><td class="num">${esc(f.dev || '')}</td><td class="f-lim">${esc(f.limit || '')}</td><td><span class="badge st-${f.status}">${ST_TEXT[f.status]}</span></td><td class="f-basis">${esc(f.basis || '')}${QD.stdOf(f) ? `<div class="std-ref" title="Tiêu chuẩn QĐ 1901 dẫn chiếu (tra cứu; ngưỡng đánh giá vẫn theo QĐ 1901)">${esc(QD.stdOf(f))}</div>` : ''}</td><td class="note">${f.note ? `<div class="clamp" title="Bấm để xem đủ / thu gọn">${esc(f.note)}</div>` : ''}</td></tr>`;
    });
    return h + '</tbody></table></div></div>';
  }

  // Đang dùng ngưỡng đơn vị khác QĐ 1901: nhắc ở trang đánh giá (nội dung cũng được ghi vào kết luận tự động)
  function criteriaNote() {
    const n = Criteria.changed().length;
    return n ? `<div class="callout warn">Đánh giá theo <b>bộ tiêu chí của đơn vị</b>: ${n} ngưỡng khác QĐ 1901. <button class="btn small" data-nav="criteria">Xem bộ tiêu chí</button></div>` : '';
  }

  // Ô nhập số có nội dung không đọc được thành số (vd "12 MΩ", "1.234,5"): báo ngay tại ô thay vì bỏ qua im lặng.
  // Quy tắc ở Common.notNumber; trang Nhập hiện trường đặt inputmode 'none' khi đang đọc giọng nói.
  const notNumber = (el, judged) => el.tagName === 'INPUT' && (el.getAttribute('inputmode') === 'decimal' || el.dataset.fe === 'cell')
    && Common.notNumber(el.value, judged);
  // Bật / tắt "Thực hiện" của một hạng mục: số liệu giữ nguyên, chỉ ẩn / hiện và đánh giá lại
  function setSkip(id, doIt) {
    state.cfg.skip = Object.assign({}, state.cfg.skip);
    if (doIt) delete state.cfg.skip[id]; else state.cfg.skip[id] = true;
    recompute(); renderNav(); renderMain(); persist();
  }
  function headHTML(no, title, en, secId) {
    const S = secId && res.sec[secId];
    const badge = S ? `<span class="badge ${S.status ? 'st-' + S.status : 'st-none'}">${S.text || 'Chưa nhập'}</span>` : '';
    // ô "Thực hiện": bỏ tích → hạng mục không thực hiện trong lần thí nghiệm này (ẩn vùng nhập liệu)
    const doIt = S ? `<label class="sec-do"><input type="checkbox" role="switch" data-skipsec="${secId}" ${S.skipped ? '' : 'checked'}> Thực hiện</label>` : '';
    const entry = secId && !(S && S.skipped) ? `<button type="button" class="btn small fe-open" data-fe-open="${secId}" title="Nhập từng ô cỡ lớn, có giọng nói — tiện trên điện thoại"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/></svg><span>Nhập từng ô</span></button>` + voiceHTML() : '';
    const tools = doIt || entry ? `<div class="ph-tools">${doIt}${entry}</div>` : '';
    return `<div class="panel-head ph"><span class="secno">${esc(no)}</span><div class="ph-title"><h2>${esc(title)}</h2>${en ? `<span class="en">${esc(en)}</span>` : ''}</div>${badge}<span class="spacer"></span>${tools}</div>`;
  }
  // Cảnh báo xu hướng tại hiện trường (vd R60@20 giảm >30% so với giá trị khởi đầu / lần trước — QĐ 1901 Điều 29 mục 3):
  // hiện ngay đầu hạng mục khi vừa nhập số, kèm hướng xử lý của từng kết luận
  // ---------------------------------------------------------------- khung tài liệu tham khảo: độ rộng kéo được, ẩn / hiện (nhớ theo máy)
  const LS_REFS = 'bbtn-ui.refs', REFS_MIN = 200, REFS_MAX = 560, REFS_DEFAULT = 280;
  const clampRefs = w => Math.min(REFS_MAX, Math.max(REFS_MIN, Math.round(w)));
  const refsUi = (() => {
    try { const o = LocalStore.getJSON(LS_REFS, {}); return { w: clampRefs(+o.w || REFS_DEFAULT), hidden: !!o.hidden }; }
    catch (e) { return { w: REFS_DEFAULT, hidden: false }; }
  })();
  const saveRefs = () => LocalStore.setJSON(LS_REFS, refsUi);
  const refsLayoutClass = () => `wf-layout${refsUi.hidden || activePdfReview ? ' refs-hidden' : ''}`;
  function applyRefs() {
    $$('.wf-layout').forEach(el => { el.className = refsLayoutClass(); el.style.setProperty('--refs-w', refsUi.w + 'px'); });
    $$('.wf-split').forEach(el => el.setAttribute('aria-valuenow', refsUi.w));
    $$('.wf-refs-toggle').forEach(el => el.setAttribute('aria-pressed', refsUi.hidden ? 'false' : 'true'));
  }
  function toggleRefs() {
    refsUi.hidden = !refsUi.hidden; saveRefs(); applyRefs();
    if (!refsUi.hidden) { const r = $('#wfRefs'); if (r) r.scrollIntoView({ block: 'nearest' }); }
  }
  // kéo thanh chia giữa vùng nhập và khung tham khảo (chuột / cảm ứng / bàn phím)
  let refsDrag = null;
  function onRefsPointerDown(e) {
    const sp = e.target.closest && e.target.closest('.wf-split');
    if (!sp) return;
    e.preventDefault();
    // độ lệch giữa điểm nắm và mép khung: không nhảy độ rộng khi bắt đầu kéo
    const layout = sp.parentElement;
    refsDrag = { layout, id: e.pointerId, off: layout.getBoundingClientRect().right - e.clientX - refsUi.w };
    sp.setPointerCapture(e.pointerId);
    document.body.classList.add('is-resizing');
  }
  function onRefsPointerMove(e) {
    if (!refsDrag || e.pointerId !== refsDrag.id) return;
    refsUi.w = clampRefs(refsDrag.layout.getBoundingClientRect().right - e.clientX - refsDrag.off);
    applyRefs();
  }
  function onRefsPointerUp(e) {
    if (!refsDrag || e.pointerId !== refsDrag.id) return;
    refsDrag = null; document.body.classList.remove('is-resizing'); saveRefs();
  }
  function onRefsKey(e) {
    if (!e.target.classList || !e.target.classList.contains('wf-split')) return;
    const step = e.shiftKey ? 48 : 16;
    // thanh chia ở bên trái khung: ← mở rộng khung, → thu hẹp
    if (e.key === 'ArrowLeft') refsUi.w = clampRefs(refsUi.w + step);
    else if (e.key === 'ArrowRight') refsUi.w = clampRefs(refsUi.w - step);
    else if (e.key === 'Home') refsUi.w = REFS_DEFAULT;
    else return;
    e.preventDefault(); applyRefs(); saveRefs();
  }

  function trendAlertHTML(secId) {
    const hits = (res.findings || []).filter(f => f.sec === secId && f.trendFail);
    if (!hits.length) return '';
    // hướng xử lý theo từng tiêu chí (căn cứ khác nhau), mỗi loại ghi một lần
    const actions = [...new Map(hits.map(f => [f.basis + (QD.stdOf(f) ? ` · ${QD.stdOf(f)}` : ''), (f.note || '').replace(/^.*?(Hướng xử lý:)/, '$1')])).entries()];
    return `<div class="callout bad" role="alert"><b>Cảnh báo xu hướng so với số liệu quá khứ (QĐ 1901):</b><ul>${hits.map(f =>
      `<li><b>${esc(f.item)}</b>${f.loc ? ` – ${esc(f.loc)}` : ''}: ${esc(f.meas)}, ${esc(f.dev)} — ${f.status === 'warn' ? 'cần xem xét' : 'không đạt'} (${esc(f.limit)}; ${esc(f.ref)})</li>`).join('')}</ul>`
      + actions.map(([basis, a]) => `<div><b>${esc(basis)}:</b> ${esc(a)}</div>`).join('')
      + '<div class="callout-foot"><button type="button" class="btn small" data-nav="trend">Xem biểu đồ xu hướng →</button></div></div>';
  }
  // Mục 0: chọn các hạng mục thực hiện trong lần thí nghiệm này
  // Sau sửa chữa / đại tu: chọn lấy số liệu lần này làm giá trị khởi đầu cho các lần thí nghiệm sau
  function baselineResetHTML() {
    if (!Schema.BASELINE_RESETS || Common.kindOf(state.v['meta.reason']) !== 'AFTER_REPAIR') return '';
    return '<h3>Giá trị khởi đầu sau sửa chữa</h3><div class="fields">'
      + cfgField('baselineReset', 'Lấy số liệu lần này làm giá trị khởi đầu cho các lần sau', { options: Schema.BASELINE_RESETS, wide: true,
        note: 'Lần thí nghiệm sau so xu hướng với lần này thay cho giá trị xuất xưởng. Lần này vẫn được so với giá trị khởi đầu cũ.' })
      + '</div>';
  }

  function itemsChecklistHTML() {
    const skip = state.cfg.skip || {};
    return '<h3>Hạng mục thực hiện trong lần thí nghiệm này' + Tip.icon('Bỏ tích hạng mục không thực hiện: vùng nhập liệu được ẩn, '
      + 'không đánh giá, không ghi CSDL và để trống ô "đã thí nghiệm" ở trang 1 BBTN. Số liệu đã nhập vẫn được giữ — tích lại để xem.') + '</h3>'
      + `<div class="sec-checklist">${schema.sections.map(s => `<label><input type="checkbox" data-skipsec="${s.id}" ${skip[s.id] ? '' : 'checked'}> ${esc(String(s.no))}. ${esc(s.title)}</label>`).join('')}</div>`;
  }

  // ---------------------------------------------------------------- pages
  // ---------------------------------------------------------------- trình khởi tạo BBTN (trang general, 4 bước)
  const SETUP_STEPS = [['device', 'Thiết bị'], ['specs', 'Thông số kỹ thuật'], ['test', 'Lần thí nghiệm'], ['config', 'Mẫu & cấu hình']];
  const TEST_KEYS = ['meta.reason', 'meta.date', 'meta.ambT', 'meta.hum'];
  let setupStep = 'device';
  function setupGo(step) { if (SETUP_STEPS.some(([k]) => k === step)) setupStep = step; current = 'general'; renderNav(); renderMain(); window.scrollTo(0, 0); }
  function setupStepsHTML() {
    const i = SETUP_STEPS.findIndex(([k]) => k === setupStep);
    return `<nav class="wf-steps setup-steps" aria-label="Các bước khởi tạo biên bản">${SETUP_STEPS.map(([k, t], j) => `<button type="button" class="wf-step ${k === setupStep ? 'on' : ''}${j < i ? ' done' : ''}" `
      + `data-act="setupStep" data-step="${k}" ${k === setupStep ? 'aria-current="step"' : ''}><span class="wf-n">${j + 1}</span><span>${t}</span></button>`).join('')}</nav>`;
  }
  function setupFootHTML() {
    const i = SETUP_STEPS.findIndex(([k]) => k === setupStep);
    const prev = i > 0 ? `<button class="btn" data-act="setupStep" data-step="${SETUP_STEPS[i - 1][0]}">${Icons.svg('chevron-left')}${SETUP_STEPS[i - 1][1]}</button>` : '<span></span>';
    const next = i < SETUP_STEPS.length - 1 ? `<button class="btn primary" data-act="setupStep" data-step="${SETUP_STEPS[i + 1][0]}">${SETUP_STEPS[i + 1][1]}${Icons.svg('chevron-right')}</button>`
      : '<button class="btn primary" data-act="setupDone">Bắt đầu nhập số liệu →</button>';
    return `<div class="setup-foot">${prev}${next}</div>`;
  }
  // Đổi template (mẫu theo pha A/B/C, mẫu chung 3 pha, 110–220 kV) như ô "Mẫu BBTN", lấy mặc định của template mới cho ô trống
  // force: người dùng chọn rõ mẫu (vd bước ① chọn máy pha B của tổ) → đổi cả khi đang dùng template tùy chỉnh (nạp tay)
  async function applyTemplate(key, force) {
    if (!key || !EMB.templates[key] || state.cfg.template === key || (state.cfg.template === 'custom' && !force)) return false;
    const before = schema.layout;
    state.cfg.template = key;
    state.cfg.topology = Schema.topologyOf(Schema.layoutOf(state.cfg));
    if (state.cfg.topology !== 'bank1p') state.cfg.reportScope = 'combined';
    applyFactoryDefaults(state.cfg);
    schema = T().buildSchema(state.cfg);
    if (schema.layout !== before) { await fillTemplateDefaults(); rememberTemplateHead(); }
    syncSitePhase();
    return true;
  }
  // Vị trí lắp đặt theo mẫu đang dùng: mẫu chung 3 pha bỏ chữ "pha X" (mặc định mẫu pha A, tên máy pha A trong CSDL),
  // mẫu theo pha đổi "pha X" thành pha của mẫu. Không có chữ "pha X" thì giữ nguyên.
  function syncSitePhase() {
    const site = state.v['meta.site'];
    if (!String(site ?? '').trim()) return;
    const phase = schema.layout === Schema.LAYOUT_3P ? '' : schema.layout === '1P' && ['A', 'B', 'C'].includes(state.cfg.template) ? state.cfg.template : null;
    if (phase === null) return;
    const next = Common.sitePhase(site, phase);
    if (next === site) return;
    state.v['meta.site'] = next;
    // ô còn là mặc định template: giữ quan hệ "chưa sửa tay" để tự điền thông số sau đó vẫn ghi được
    if (state.att && state.att.tplHead && state.att.tplHead['meta.site'] === site) state.att.tplHead['meta.site'] = next;
  }
  // giá trị mặc định của template ở các ô đầu biên bản (tự điền thông số được ghi đè các ô này)
  function rememberTemplateHead() {
    state.att = state.att || {};
    state.att.tplHead = Object.fromEntries(schema.head.map(f => [f.k, state.v[f.k] ?? '']));
  }
  // Tự điền thông số đầu biên bản (EquipmentSpecs.headFrom): ô trống, ô còn mặc định template, ô tự điền lần trước chưa sửa tay
  // nhãn ô: trường đầu biên bản, hoặc ô bảng (vd sứ xuyên: "Sứ phía cao áp (HV) · A · Kiểu loại")
  function cellLabel(k) {
    const f = schema.head.find(x => x.k === k);
    if (f) return f.label;
    let out = k;
    Common.eachGrid(schema, g => {
      if (!k.startsWith(g.id + '.')) return;
      const [rk, ck] = k.slice(g.id.length + 1).split('.');
      const r = g.rows.find(x => x.k === rk), c = g.cols.find(x => x.k === ck);
      if (r && c) out = `${(schema.sections.find(s => (s.groups || []).some(gr => (gr.grids || []).includes(g))) || {}).title || ''} · ${c.label} · ${r.label}`.replace(/^ · /, '');
    });
    return out;
  }
  // Số chế tạo sứ theo test report xuất xưởng đang dùng đối chiếu (mục 5): điền ô trống; ô đã tự điền từ test report trước đó
  // theo file mới; ô nhập tay giữ nguyên. Ô điền được tô nền "cần kiểm tra". → số ô đã điền
  function applyFactoryBushings() {
    const F = state && fxOn();
    if (!F) return 0;
    const fills = EquipmentSpecs.bushingFromFactory(F, schema, state);
    state.att = state.att || {};
    const ocr = state.att.ocr = state.att.ocr || {};
    let n = 0;
    Object.entries(fills).forEach(([k, f]) => {
      const cur = String(state.v[k] ?? '').trim();
      if (cur === f.value) return;
      if (cur && !(ocr[k] && ocr[k].src === 'Test report')) return;
      state.v[k] = f.value;
      ocr[k] = { status: 'check', label: cellLabel(k), src: f.src };
      n++;
    });
    if (n) toast(`Đã điền ${n} ô sứ xuyên mục 5 (số chế tạo, kiểu loại, dòng định mức) theo test report xuất xưởng — ô tô nền cần đối chiếu nameplate thực tế`);
    const bad = EquipmentSpecs.bushingFactoryConflicts(F, schema, state);
    if (n && bad.length) toast(`Test report ghi S/N sứ khác nhau giữa hai bảng — app điền S/N theo bảng C1, tanδ, để trống kiểu loại / dòng định mức ở vị trí lệch; kiểm tra nameplate: ${bad.slice(0, 3).join('; ')}${bad.length > 3 ? ` (+${bad.length - 3})` : ''}`, true);
    return n;
  }
  function applyHeadFills(fills) {
    state.att = state.att || {};
    const ocr = state.att.ocr = state.att.ocr || {};
    const tpl = state.att.tplHead || {};
    const auto = Object.fromEntries(Object.entries(ocr).filter(([, x]) => x.src).map(([k]) => [k, state.v[k]]));
    // ô tự điền lần trước (thiết bị khác) mà nguồn mới không có → trả về mặc định template
    Object.keys(auto).forEach(k => { if (!fills[k]) { state.v[k] = tpl[k] ?? ''; delete ocr[k]; } });
    const plan = EquipmentSpecs.fillPlan(state.v, fills, Object.assign({}, tpl, auto));
    const label = cellLabel;
    Object.entries(plan).forEach(([k, f]) => { state.v[k] = f.value; ocr[k] = { status: 'check', label: label(k), src: f.src }; });
    // ô không có trong CSDL / test report mà còn giá trị mẫu của template → để trống, tô đỏ "nhập tay"
    EquipmentSpecs.staleKeys(state.v, fills, tpl).forEach(k => { state.v[k] = ''; ocr[k] = { status: 'missing', label: label(k), src: 'CSDL / test report' }; });
    // tên máy trong CSDL "AT9 pha A" mà biên bản là mẫu chung 3 pha / mẫu pha khác → theo mẫu đang dùng
    syncSitePhase();
    return plan;
  }

  function renderGeneral() {
    const U = TU();
    let h = headHTML('KT', 'Thông tin chung & cấu hình', 'Khởi tạo biên bản');
    h += readinessHTML();
    h += setupStepsHTML();
    if (setupStep === 'device') {
      const topology = state.cfg.topology || 'single1p';
      h += SetupUI.deviceHTML(App);
      h += U.generalTopology ? U.generalTopology(App) : '';
      // ô số chế tạo của đầu biên bản (serial: MBA chỉ máy chính; TI: máy pha A, B, C)
      if (topology !== 'bank1p') h += `<h3>Số chế tạo</h3><div class="fields">${schema.head.filter(f => f.serial).map(f => fieldHTML(f)).join('')}</div>`;
      h += U.unitSerialFields ? U.unitSerialFields(App) : '';
      if (typeHas('factory')) h += SetupUI.reportHTML(App);
    } else if (setupStep === 'specs') {
      h += `<h3>Thông số kỹ thuật (điền vào đầu biên bản)</h3>${U.headTools ? U.headTools(App) : ''}`
        + '<div class="row-actions"><button class="btn" data-act="suFill" title="Theo số chế tạo đang nhập: CSDL trước, thiếu thì test report; ô đã nhập tay được giữ">Điền lại từ CSDL / test report</button></div>'
        + `${flagBannerHTML()}<div class="fields">${schema.head.filter(f => !f.serial && !TEST_KEYS.includes(f.k)).map(f => fieldHTML(f)).join('')}</div>`
        + (typeHas('factory') ? SetupUI.reportHTML(App) : '');
    } else if (setupStep === 'test') {
      h += `<h3>Lần thí nghiệm</h3><div class="fields">${schema.head.filter(f => TEST_KEYS.includes(f.k)).map(f => fieldHTML(f)).join('')}</div>`;
      h += baselineResetHTML();
      h += itemsChecklistHTML();
      // nhập số liệu từ phiếu hiện trường trên Google Sheet (js/ui/field-sheet-ui.js)
      if (window.FieldSheetUI) h += FieldSheetUI.buttonHTML();
    } else {
      h += renderConfigStep();
    }
    return `<section class="panel setup-panel">${h}${setupFootHTML()}</section>`;
  }

  function setNoFactory(on) {
    if (on) state.cfg.noFactory = true; else delete state.cfg.noFactory;
    schema = T().buildSchema(state.cfg); recompute(); renderNav(); renderMain(); persist();
    toast(on ? 'Biên bản này chưa có số liệu xuất xưởng — không so sánh với XX' : 'Dùng số liệu xuất xưởng khi có đúng số chế tạo của biên bản', 'info');
    if (!on) loadInlineTrend();
  }
  // có số liệu xuất xưởng của đúng số chế tạo (kể cả khi biên bản đang tắt so XX)
  const factoryAvail = () => { const sns = fxSerials(); return !!sns.length && FXS.some(x => sns.some(sn => x.api.has(sn))); };

  // Bảng kiểm "sẵn sàng so sánh" (bước 3, C105): Readiness.check ở lớp nghiệp vụ; nút sửa nhanh / mở đúng trang
  function readinessHTML() {
    const checks = Readiness.check({
      serial: String(state.v['meta.serial'] || (state.cfg.ps && state.cfg.ps.A) || ''), date: String(state.v['meta.date'] || ''),
      reason: String(state.v['meta.reason'] || ''), vector: String(state.v['meta.vector'] || ''), noFactory: !!state.cfg.noFactory, factory: typeHas('factory'),
      factoryAvail: factoryAvail(), historyKnown: TrendInlineUI.history().length > 0 || !!(window.DB && DB.user), history: TrendInlineUI.history(), sessionId: state.db && state.db.sessionId,
    });
    const ICON = { ok: Icons.svg('ok'), warn: Icons.svg('alert'), todo: Icons.svg('todo') };
    const nBad = checks.filter(c => c.level !== 'ok').length;
    const fix = f => !f ? '' : f.act ? `<button type="button" class="btn small" data-act="readyFix" data-fix="${esc(f.act)}">${esc(f.label)}</button>`
      : f.setup ? `<button type="button" class="btn small" data-act="setupStep" data-step="${esc(f.setup)}">${esc(f.label)}</button>`
        : `<button type="button" class="btn small" data-nav="${esc(f.nav)}">${esc(f.label)}${Icons.svg('chevron-right')}</button>`;
    return `<details class="ready-box${nBad ? ' has-todo' : ''}" ${nBad && !activePdfReview ? 'open' : ''}><summary><b>Sẵn sàng so sánh</b> <span class="hint-text">${nBad ? `— còn ${nBad} điểm cần xem` : '— đủ điều kiện so với xuất xưởng và lịch sử'}</span></summary>`
      + `<ul class="ready-list">${checks.map(c => `<li class="ready-${c.level}"><span class="ready-ic" aria-hidden="true">${ICON[c.level]}</span><b>${esc(c.title)}:</b> <span>${esc(c.text)}</span> ${fix(c.fix)}</li>`).join('')}</ul></details>`;
  }

  // Tùy chọn "Chưa có số liệu xuất xưởng": biên bản (vd BBTN cũ) của máy chưa có test report — không tìm / không áp XX
  function noFactoryHTML() {
    const sns = fxSerials(), has = sns.length && FXS.some(x => sns.some(sn => x.api.has(sn)));
    const on = !!state.cfg.noFactory;
    const note = on ? 'Không so sánh với số liệu xuất xưởng; giá trị khởi đầu lấy theo lần sau lắp đặt / lần trước trong CSDL.'
      : has ? `Đang dùng số liệu xuất xưởng của ${esc(sns.filter(sn => fxOn() && FX.has(sn)).join(', ') || sns.join(', '))}.`
        : `Chưa có số liệu xuất xưởng của ${esc(sns.join(', ') || 'máy này')} — không dùng test report của máy khác (dù cùng chủng loại).`;
    return `<div class="callout${on || has ? '' : ' warn'}"><label class="chk"><input type="checkbox" data-nofx${on ? ' checked' : ''}> <b>Chưa có số liệu xuất xưởng</b></label> — ${note}</div>`;
  }

  function renderConfigStep() {
    // loại thiết bị có bước cấu hình riêng (TI: số cuộn, đầu phân dòng, cấp chính xác, giới hạn NSX)
    if (TU().configStep) return TU().configStep(App);
    // loại không có số liệu xuất xưởng: bỏ các ô file .xlsx, "Chưa có số liệu xuất xưởng", nhiệt độ đo của file
    const fxPage = typeHas('factory'), D = fxPage && FX && FX.data, U = TU();
    const topology = state.cfg.topology || 'single1p';
    const templates = Object.keys(EMB.templates).filter(k => !EquipmentTypes.has(k) && Schema.topologyOf(k) === topology); // khóa trùng mã loại (vd TI) là mẫu của loại khác
    const custom = customTemplate();
    if (custom && Schema.topologyOf(custom.layout || state.cfg.layout) === topology) templates.push('custom');
    const templateOptions = templates.map(k => [k, k === 'custom' ? `Tùy chỉnh: ${custom.name}` : EMB.templates[k].name]);
    let h = `<h3>${fxPage ? 'Template & số liệu xuất xưởng' : 'Template'}</h3><div class="fields">`;
    h += cfgField('template', 'Mẫu BBTN theo cấu hình', { options: templateOptions.length ? templateOptions : [[state.cfg.template, topology === 'bank1p' ? 'Mẫu chung 3 MBA một pha' : topology === 'threePhase' ? 'Mẫu MBA ba pha' : 'Mẫu MBA một pha']] });
    h += `<div class="field"><label>Nạp template khác (.docx cùng cấu trúc)</label><button class="btn" data-act="loadDocx">Chọn file template…</button></div>`;
    // File xuất xưởng chỉ hiện khi có số chế tạo của biên bản (file khác nạp trên máy không tính là "đã có");
    // nhiều file khớp (vd AT1, AT2 cùng đợt): chọn file đang dùng — app tự chọn theo số chế tạo khi nhập hoặc mở biên bản
    const fxHits = fxPage && !state.cfg.noFactory ? FXS.filter(x => recordSerials().some(sn => x.api.has(sn))) : [];
    const fxOn = !!(FX && fxHits.some(x => x.api === FX));
    if (fxPage) h += fxHits.length > 1
      ? `<div class="field"><label>File số liệu xuất xưởng (${fxHits.length} file có số chế tạo của máy)</label><select data-fxsel>${FXS.map((x, i) => fxHits.includes(x) ? `<option value="${i}" ${x.api === FX ? 'selected' : ''}>${esc(x.name)} — ${esc(x.api.data.order.join(', '))}</option>` : '').join('')}</select></div>`
      : `<div class="field"><label>File số liệu xuất xưởng</label><div class="calcval file" title="${esc(fxOn ? D.fileName : '')}">${esc(state.cfg.noFactory ? 'Không dùng (đã tích “Chưa có số liệu xuất xưởng”)' : fxOn ? D.fileName : 'Chưa có số liệu xuất xưởng của máy này')}</div>`
        + `${!fxOn && FXS.length && !state.cfg.noFactory ? `<span class="note">Trên máy có ${FXS.length} file xuất xưởng nhưng không file nào có số chế tạo ${esc(recordSerials().join(', ') || 'của biên bản')}.</span>` : ''}</div>`;
    if (fxPage) h += `<div class="field"><label>Thêm file xuất xưởng (.xlsx, giữ cả các file đã nạp)</label><button class="btn" data-act="loadXlsx">Thêm file .xlsx…</button></div>`;
    h += (U.generalFiles ? U.generalFiles(App) : '') + '</div>';
    if (fxPage) h += noFactoryHTML();
    h += U.reportScopeFields ? U.reportScopeFields(App) : '';
    if (fxOn && D.warnings.length) h += `<div class="callout warn"><b>${esc(D.fileName)}:</b><br>${D.warnings.map(esc).join('<br>')}</div>`;
    if (fxPage && fxOn) h += fileTempsHTML(FXS.find(x => x.api === FX));
    h += U.generalConfig ? U.generalConfig(App) : '';
    // "Các máy trong file xuất xưởng": xem ở mục XX (khối File .xlsx trên máy này)
    if (fxOn) h += '<div class="hint-text">Các máy trong file xuất xưởng (Job No., P0, nhiệt độ đo, độ ẩm DFR): xem ở <button class="btn small" data-nav="factory">XX Số liệu xuất xưởng</button>.</div>';
    return h;
  }

  // Hạng mục thí nghiệm theo 4 bước; khung Tài liệu tham khảo bên phải
  function renderSection(s) {
    const U = TU(), step = Workflow.stepOf(s.id), S = res.sec[s.id];
    const hasGrid = step === 'data' && s.id !== 'shortCircuit' && !!((s.grids || []).length || (s.groups || []).some(gr => (gr.grids || []).length));
    let body = '';
    // Hướng dẫn đo: nội dung có hình, Admin chỉnh được (GuideUI); loại thiết bị chưa khai báo thì dùng danh sách bước
    if (step === 'guide' && window.GuideUI && GuideUI.has(s.id)) body = GuideUI.html(s.id);
    else if (step === 'prep' || step === 'guide') body = Workflow.procedureHTML(T(), s.id, step, esc, DB.role === 'admin');
    else if (step === 'eval') body = findingsHTML(s.id);
    else if (s.id === 'shortCircuit') body = AppendixUI.shortCircuitHTML(App) + `<div class="wf-sum" data-fsum="${s.id}"></div>`;
    else {
      body = hiddenHTML(s.id) + trendAlertHTML(s.id) + (U.intro ? U.intro(s.id, App) : '') + (U.sectionTools ? U.sectionTools(s.id, App) : '');
      if (s.fields) body += '<div class="fields">' + s.fields.map(f => sectionField(f)).join('') + '</div>';
      (s.grids || []).forEach(g => { body += gridHTML(g); });
      (s.groups || []).forEach(gr => {
        body += `<h3>${esc(gr.title)}</h3>`;
        if (gr.fields) body += '<div class="fields">' + gr.fields.map(f => sectionField(f)).join('') + '</div>';
        gr.grids.forEach(g => { body += gridHTML(g); });
      });
      if (s.extraDoc) body += '<div class="fields">' + s.extraDoc.map(x => `<div class="field"><label>${esc(x.label || (x.k === 'ir.k1' ? 'Hệ số quy đổi K1 (ghi vào BBTN)' : 'Hệ số quy đổi K2 (ghi vào BBTN)'))}</label><div class="calcval" data-n="${x.k}"></div></div>`).join('') + '</div>';
      if (U.sectionFooter) body += U.sectionFooter(s.id, App);
      body += `<div class="wf-sum" data-fsum="${s.id}"></div>`;
      if (hasGrid) body = GridViewsUI.wrap(body, true);
    }
    if (S && S.skipped) {
      return `<section class="panel" data-sec="${s.id}">${headHTML(String(s.no), s.title, s.en, s.id)}`
        + '<div class="callout">Hạng mục <b>không thực hiện</b> trong lần thí nghiệm này. Tích ô <b>Thực hiện</b> ở trên để nhập số liệu (số liệu đã nhập trước đó vẫn được giữ).</div></section>';
    }
    const refsBtn = `<button type="button" class="btn small wf-refs-toggle" data-act="refsToggle" aria-controls="wfRefs" aria-pressed="${refsUi.hidden ? 'false' : 'true'}" `
      + `title="Ẩn / hiện khung tài liệu tham khảo">Tài liệu tham khảo</button>`;
    const split = `<div class="wf-split" role="separator" tabindex="0" aria-orientation="vertical" aria-controls="wfRefs" `
      + `aria-label="Đổi độ rộng khung tài liệu tham khảo (mũi tên trái / phải, nhấp đúp: mặc định)" aria-valuemin="${REFS_MIN}" aria-valuemax="${REFS_MAX}" aria-valuenow="${refsUi.w}"></div>`;
    const h = headHTML(String(s.no), s.title, s.en, s.id) + `<div class="wf-bar">${Workflow.stepsHTML(s.id, S)}<div class="wf-bar-tools">${hasGrid ? ViewPrefs.pickerHTML('grid') : ''}${refsBtn}${editToolsHTML(s.id)}</div></div>`
      + `<div class="${refsLayoutClass()}" data-sv="--refs-w:${refsUi.w}px"><div class="wf-main" data-step="${step}">${body}</div>${split}${Workflow.referencesHTML(T(), s.id, esc, StandardsUI.docs || [], EquipmentTypes.codeOf(state), (id, path) => DB.libraryFileUrl(path),
        { maker: state.v['meta.manuf'], model: state.v['meta.type'], kv: state.v['meta.voltage'] })}</div>`;
    return `<section class="panel" data-sec="${s.id}">${h}</section>`;
  }
  // Tóm tắt kết quả cuối bước Nhập số liệu (chi tiết ở bước Đánh giá)
  function findingsSummary(secId) {
    const S = res.sec[secId];
    if (!S || !S.status) return '';
    const c = S.counts, parts = [['pass', c.pass], ['warn', c.warn], ['fail', c.fail], ['missing', c.missing]].filter(([, n]) => n);
    return `<span>Kết quả: ${parts.map(([k, n]) => `<span class="badge st-${k}">${ST_TEXT[k]} · ${n}</span>`).join(' ')}</span>`
      + `<button class="btn small" data-wfstep="eval" data-sec="${secId}">Xem đánh giá chi tiết</button>`;
  }
  function sectionField(f) {
    const custom = TU().field ? TU().field(f, App) : null;
    // ô cấu hình đặt ngay trong hạng mục (vd 7.1 cách đo cuộn cao áp): ghi vào state.cfg, đồng bộ với mục 0
    if (!custom && f.cfg) return cfgField(f.cfg, f.label, { options: f.options, num: f.num });
    return custom || fieldHTML(f);
  }

  // Ghi tay "Đạt" cho hạng mục tự động Không đạt: bắt buộc lý do (lưu cùng biên bản, không ghi vào BBTN)
  function sumWhyHTML(s) {
    const t = String((state.sum.why || {})[s.id] || '');
    return `<input class="sum-why" data-sumwhy="${s.id}" value="${esc(t)}" placeholder="Lý do (bắt buộc)" aria-invalid="${t ? 'false' : 'true'}" aria-label="Lý do ghi Đạt khi đánh giá tự động Không đạt — hạng mục ${esc(String(s.no))}" autocomplete="off">`;
  }
  // Số đã nhập nhưng hàng không còn trên biểu mẫu (đổi cuộn đặt OLTC, giảm số cuộn…): báo ngay trong hạng mục
  function hiddenHTML(secId) {
    const n = FinalCheck.hiddenCells(schema, secId, state.v).length;
    return n ? `<div class="callout warn" data-notip>Có <b>${n} ô</b> đã nhập không nằm trên biểu mẫu với cấu hình đang chọn: không đánh giá, không xuất BBTN. Số vẫn lưu trong biên bản, nếu vừa đổi cấu hình thì chọn lại cấu hình trước để xem.</div>` : '';
  }
  function renderSummary() {
    let h = headHTML('Σ', 'Tổng hợp & kết luận', stepText('f6')) + ViewPrefs.pickerHTML('summary');
    const view = ViewPrefs.get('summary');
    if (view !== 'table') {
      h += criteriaNote() + SummaryUI.render(view, { state, res, schema, typeLabel: T().label, selectHTML: sumSelHTML, tickHTML: sumTickHTML, findingsHTML: findingsHTML('*', 'standard'),
        tailHTML: `<div class="fields">${schema.tail.map(f => fieldHTML(f)).join('')}</div>`, actionsHTML: sumActsHTML() });
      return `<section class="panel">${h}${sumTrendHTML()}</section>`;
    }
    h += Tip.hint('Cột “Ghi vào BBTN” điền vào bảng hạng mục ở trang 1 của biên bản.', 'Để “Tự động” nếu muốn dùng kết quả đánh giá của app. Đánh giá tự động của hạng mục gộp cả tiêu chuẩn và xu hướng (như BBTN); cột Xu hướng tách riêng số dòng xu hướng — chi tiết ở bước 7.');
    h += '<div class="grid-wrap"><table class="ftable summary-table"><thead><tr><th>STT</th><th>Hạng mục</th><th>Đã thí nghiệm</th><th>Đánh giá tự động</th><th>Tiêu chuẩn (đạt / xem xét / không đạt / thiếu)</th><th>Xu hướng (đạt / vượt ngưỡng)</th><th>Ghi vào BBTN</th></tr></thead><tbody>';
    const byKind = FindingKind.split(res.findings);
    schema.sections.forEach(s => {
      const S = res.sec[s.id];
      h += `<tr class="${S.skipped ? 'sec-skipped' : S.status ? 'st-' + S.status : ''}"><td>${s.no}</td><td>${esc(s.title)}</td>
        <td>${sumTickHTML(s)}</td>
        <td><span class="badge ${S.status ? 'st-' + S.status : 'st-none'}">${S.text || 'Chưa nhập'}</span></td>
        ${(() => { const c = FindingKind.counts(byKind.standard.filter(f => f.sec === s.id)), tl = byKind.trend.filter(f => f.sec === s.id), tb = tl.filter(f => f.trendFail).length;
          return `<td class="num">${c.pass} / ${c.warn} / ${c.fail} / ${c.missing}</td><td class="num">${tl.length ? `${tl.length - tb} / ${tb ? `<b class="t-fail">${tb}</b>` : 0}` : '—'}</td>`; })()}
        <td>${sumSelHTML(s)}</td></tr>`;
    });
    h += '</tbody></table></div>';
    h += '<h3>Ghi chú & kết luận (điền vào BBTN)</h3><div class="fields">' + schema.tail.map(f => fieldHTML(f)).join('') + '</div>';
    h += sumActsHTML();
    h += findingsHTML('*', 'standard') + sumTrendHTML();
    return `<section class="panel">${h}</section>`;
  }
  // Các phần dùng chung của ba kiểu hiển thị trang Tổng hợp
  function sumTickHTML(s) {
    const S = res.sec[s.id], tick = !S.skipped && (state.sum.tick[s.id] ?? !!S.status);
    return `<input type="checkbox" data-sumtick="${s.id}" ${tick ? 'checked' : ''} ${S.skipped ? `disabled aria-label="Hạng mục ${esc(String(s.no))} không thực hiện"` : `aria-label="Đã thí nghiệm hạng mục ${esc(String(s.no))}"`}>`;
  }
  function sumSelHTML(s, showAuto) {
    const S = res.sec[s.id], ev = state.sum.ev[s.id] || '';
    return `<select data-sumev="${s.id}" aria-label="Ghi vào BBTN — hạng mục ${esc(String(s.no))}. ${esc(s.title)}">${[['', showAuto && S.text ? `Tự động: ${esc(S.text)}` : 'Tự động'], ['Đạt', 'Đạt'], ['Không đạt', 'Không đạt'], ['Cần xem xét', 'Cần xem xét'], ['—', '(để trống)']].map(([v, t]) => `<option value="${v}" ${v === ev ? 'selected' : ''}>${t}</option>`).join('')}</select>${FinalCheck.needsReason(S.status, ev) ? sumWhyHTML(s) : ''}`;
  }
  function sumActsHTML() {
    let h = `<div class="row-actions"><button class="btn" data-act="autoConclusion">Điền kết luận tự động</button><button class="btn" data-act="xlsx">Xuất so sánh .xlsx</button><button class="btn" data-nav="siteReport" title="Báo cáo hiện trường, Gửi sang QLTN, phụ lục chụp sóng OLTC">${esc(stepText('f8'))}${Icons.svg('chevron-right')}</button><button class="btn primary" data-act="docx">Xuất BBTN .docx</button></div>`;
    return h + `<div class="callout">Kết luận tự động chỉ tổng hợp kết quả so sánh; quyết định đóng điện thuộc người có thẩm quyền (QĐ 1901 Điều 3, Điều 9 mục 4). Gợi ý hiện tại: <i data-autoconc></i></div>`;
  }
  function sumTrendHTML() {
    const nt = FindingKind.split(res.findings).trend.length;
    return nt ? `<div class="callout">Còn ${nt} dòng đánh giá xu hướng (so với giá trị khởi đầu / lần trước) — xem ở <button type="button" class="btn small" data-nav="trend">${esc(stepText('f7'))}${Icons.svg('chevron-right')}</button></div>` : '';
  }
  // Bước 8 (C105): Gửi sang QLTN — hộp chọn hạng mục / chép dữ liệu (QltnUI), dấu trang điền phiếu
  function renderQltnPage() {
    let h = headHTML('QL', 'Gửi sang QLTN', stepText('f8', 'điền phiếu QLTN không phải gõ lại'));
    if (!qltnOn()) return `<section class="panel">${h}<div class="callout warn">Gửi sang QLTN hiện có cho MBA (phiếu QLTN “máy biến áp lực 220kV/500kV”: mẫu 3 pha 110–220 kV, mẫu theo pha, tổ 3 máy một pha), biến dòng điện, biến điện áp, kháng điện và máy cắt.</div></section>`;
    const n = schema.sections.filter(s => res.sec[s.id] && res.sec[s.id].status && !res.sec[s.id].skipped).length;
    h += Tip.hint(`Chép số liệu của biên bản đang lập sang phiếu “${esc(qltnForm().title)}” trên trang QLTN.`, 'Chọn hạng mục / ô cần chép (nạp nhiều lần: ô đã chép không chọn lại), bấm <b>Chép dữ liệu</b>, rồi trên trang QLTN bấm dấu trang <b>Điền từ SiteTest</b> và dán. App không kết nối tới QLTN, không ghi, chuyển hoàn thành hay ký phiếu.');
    h += `<ol class="steps-list"><li>Lần đầu: mở hộp thoại, kéo nút <b>Điền từ SiteTest</b> lên thanh dấu trang (Ctrl+Shift+B).</li><li>Chọn hạng mục / ô, bấm <b>Chép dữ liệu</b>.</li><li>Trên phiếu QLTN: bấm dấu trang, dán (Ctrl+V), kiểm tra ô viền xanh, tự bấm <b>Ghi phiếu</b>.</li></ol>`;
    h += `<div class="row-actions"><button class="btn primary" data-act="qltn">Chọn hạng mục &amp; chép dữ liệu…</button>${oltcAppxOn() ? '<button class="btn" data-nav="oltcAppx">Phụ lục chụp sóng OLTC' + Icons.svg('chevron-right') + '</button>' : ''}</div>`;
    if (!n) h += '<div class="callout">Biên bản chưa có hạng mục nào có số liệu — nhập ở ' + esc(stepText('f4')) + ' trước khi chép.</div>';
    return `<section class="panel">${h}</section>`;
  }
  // Bước 8 (C105): tệp .docx riêng chỉ có phụ lục chụp sóng OLTC (đính kèm lên QLTN)
  function renderOltcAppxPage() {
    let h = headHTML('SO', 'Phụ lục chụp sóng OLTC', stepText('f8', 'tệp .docx riêng để đính kèm'));
    const att = state.att && state.att.oltc ? Object.keys(state.att.oltc) : [];
    const skipped = !!(res.sec.oltc && res.sec.oltc.skipped);
    h += Tip.hint('Tệp .docx chỉ có phụ lục chụp sóng OLTC, để đính kèm lên phiếu QLTN.', 'Gồm dạng sóng và bảng số liệu các lần chuyển nấc đã chọn, cùng khổ giấy, đầu trang của template BBTN, đánh số “Trang x/y” theo tệp. Đính kèm lên phiếu QLTN: khung <b>Tài liệu đính kèm</b> → <b>Chọn file</b> → <b>Tải lên</b>. Phụ lục này cũng nằm trong BBTN khi xuất BBTN.');
    if (skipped) h += '<div class="callout warn">Hạng mục OLTC đang đánh dấu không thực hiện — không có phụ lục để xuất.</div>';
    else if (!att.length) h += '<div class="callout warn">Chưa có số liệu chụp sóng OLTC. Nạp file Haefely 2293 ở hạng mục OLTC. <button type="button" class="btn small" data-nav="oltc">Mở hạng mục OLTC' + Icons.svg('chevron-right') + '</button></div>';
    else h += `<div class="callout">Đã có số liệu chụp sóng ${att.length} pha (${att.map(esc).join(', ')}). Nấc đưa vào phụ lục chọn ở ô <b>Nấc chụp sóng đưa vào phụ lục</b> của hạng mục OLTC. <button type="button" class="btn small" data-nav="oltc">Mở hạng mục OLTC${Icons.svg('chevron-right')}</button></div>`;
    h += `<div class="row-actions"><button class="btn primary" data-act="oltcDocx" ${skipped || !att.length ? 'disabled' : ''}>Xuất phụ lục chụp sóng .docx</button>${qltnOn() ? '<button class="btn" data-nav="qltn">Gửi sang QLTN' + Icons.svg('chevron-right') + '</button>' : ''}</div>`;
    return `<section class="panel">${h}</section>`;
  }
  // Bước 7 (C105): các dòng đánh giá xu hướng của biên bản đang lập, trước đồ thị CSDL
  function trendEvalHTML() {
    return `<section class="panel">${headHTML('↗', 'Đánh giá xu hướng', stepText('f7', 'biên bản đang lập'))}<div class="hint-text" data-notip>So với giá trị khởi đầu và lần thí nghiệm trước${Tip.icon('Giá trị khởi đầu: xuất xưởng / sau lắp đặt / sau sửa chữa. Ngưỡng xu hướng theo QĐ 1901 (vd R60@20 giảm &gt; 30 %, Điều 29).')} <button type="button" class="btn small" data-nav="history">${esc(stepText('f2', 'Các lần thí nghiệm trước'))}${Icons.svg('chevron-right')}</button></div>${findingsHTML('*', 'trend')}</section>`;
  }

  let factoryTab = 0;
  // Trang XX: cây / danh sách / xem / sửa số liệu xuất xưởng (FactoryUI); bảng file .xlsx trên máy + sheet thô ở khối thu gọn
  function renderFactory() {
    return `<section class="panel">${headHTML('XX', 'Số liệu xuất xưởng', FX ? `Đang dùng: ${FX.data.fileName}` : '')}${recordFactoryHTML()}${FactoryUI.render(App)}</section>`;
  }
  // Bước 1 (C105): tình trạng số liệu xuất xưởng của thiết bị trong biên bản đang lập, ngay đầu trang XX
  function recordFactoryHTML() {
    const sns = fxSerials();
    if (!sns.length) return '<div class="callout">Biên bản chưa có số chế tạo — chọn thiết bị ở bước 3 để biết máy đã có số liệu xuất xưởng chưa. <button type="button" class="btn small" data-act="setupStep" data-step="device">Chọn thiết bị</button></div>';
    const has = sns.filter(sn => FXS.some(x => x.api.has(sn))), miss = sns.filter(sn => !has.includes(sn));
    const off = state.cfg.noFactory ? ' Biên bản đang chọn <b>Chưa có số liệu xuất xưởng</b> nên không so với XX. <button type="button" class="btn small" data-act="readyFix" data-fix="noFactoryOff">Bỏ chọn, so với XX</button>' : '';
    return `<div class="callout${miss.length ? ' warn' : ''}"><b>Thiết bị của biên bản đang lập:</b> `
      + (has.length ? `có số liệu xuất xưởng của ${esc(has.join(', '))}. ` : '')
      + (miss.length ? `chưa có số liệu xuất xưởng của ${esc(miss.join(', '))} — nạp test report (.xlsx) bên dưới hoặc tìm trên cây CSDL.` : '')
      + off + '</div>';
  }
  function localFactoryHTML() {
    let h = '';
    if (!FX) return '<div class="empty">Chưa nạp file .xlsx trên máy này.</div>';
    const sh = FX.data.sheets;
    h += '<div class="grid-wrap"><table class="grid"><thead><tr><th>File</th><th>Các máy (số chế tạo – pha)</th><th>Cảnh báo</th><th></th></tr></thead><tbody>'
      + FXS.map(x => { const d = x.api.data; return `<tr><th>${esc(x.name)}${x.emb ? ' <span class="badge">nhúng sẵn</span>' : ''}${x.api === FX ? ' <span class="badge st-pass">đang dùng</span>' : ''}</th>`
        + `<td>${esc(d.order.map(sn => `${sn} – ${d.units[sn].phase || '?'}`).join(', '))}</td><td>${d.warnings.length ? `<span title="${esc(d.warnings.join('\n'))}">${d.warnings.length}</span>` : '—'}</td>`
        + `<td class="row-actions">${x.api === FX ? '' : `<button class="btn small" data-act="useFx" data-name="${esc(x.name)}">Dùng file này</button>`}${x.emb ? '' : `<button class="btn small danger" data-act="delFx" data-name="${esc(x.name)}">Bỏ</button>`}</td></tr>`; }).join('')
      + '</tbody></table></div>';
    h += FXS.map(fileTempsHTML).join('');
    h += TU().factoryUnits ? TU().factoryUnits(App) : '';
    // số liệu dựng lại từ CSDL (không có file gốc): không có sheet để xem
    if (!sh || !sh.length) return h + `<p class="muted">Số liệu xuất xưởng đang dùng (${esc(FX.data.fileName)}) dựng lại từ CSDL — không có file .xlsx gốc để xem sheet.</p>`;
    h += `<h4>Xem sheet của file đang dùng: ${esc(FX.data.fileName)}</h4>`;
    h += '<div class="tabs" role="tablist" aria-label="Các sheet của file">' + sh.map((s, i) => `<button type="button" role="tab" aria-selected="${i === factoryTab}" data-ftab="${i}" class="${i === factoryTab ? 'on' : ''}">${esc(s.name)}</button>`).join('') + '</div>';
    const rows = (sh[factoryTab] || sh[0]).rows;
    h += '<div class="raw"><table>' + rows.map(r => '<tr>' + (r || []).map(c => `<td title="${esc(c)}">${esc(typeof c === 'number' ? +c.toFixed(6) : c)}</td>`).join('') + '</tr>').join('') + '</table></div>';
    return h;
  }

  // Thêm một file xuất xưởng (.xlsx) vào danh sách trên máy và dùng ngay (nút "Thêm file .xlsx", "Dùng cho biên bản" ở trang XX)
  async function addFactoryFile(name, buf, quiet) {
    await Libs.need('XLSX');
    const raw = factoryReader().fromArrayBuffer(buf, name);
    const prev = factoryFiles().find(x => x.name === name), temps = prev && prev.temps;
    const entry = { name, raw, api: withFileTemps(raw, temps), emb: false };
    if (!entry.api.data.order.length) throw new Error('không xác định được số chế tạo các máy trong file');
    const list = factoryFiles().filter(x => x.name !== name).concat([Object.assign({ name, b64: abToB64(buf) }, temps ? { temps } : {})]);
    if (!lsSet(LS_FACS, JSON.stringify(list))) toast('File lớn — chỉ dùng trong phiên này', 'warn');
    FXS = FXS.filter(x => x.name !== name).concat([entry]);
    setFactory(entry, true);
    recompute(); renderNav(); renderMain(); persist();
    const D = entry.api.data;
    const miss = factoryReader().missingTemps ? factoryReader().missingTemps(entry.api) : [];
    if (!quiet) toast(`Đã thêm ${name}: ${D.order.length} máy (${D.order.join(', ')})${miss.length ? ' — file thiếu nhiệt độ đo, nhập bổ sung ở trang XX (khung "Nhiệt độ đo xuất xưởng")'
      : D.warnings.length ? ' — có cảnh báo, xem mục 0' : ''}`, D.warnings.length > 0 || miss.length > 0);
    return entry;
  }
  // Nhiệt độ đo nhập bổ sung cho file xuất xưởng (lưu cùng file trên máy: { [số chế tạo]: { dcr, ins, tgd } })
  const withFileTemps = (raw, temps) => (temps && factoryReader().withTemps ? factoryReader().withTemps(raw, temps) : raw);
  const TEMP_LABEL = { dcr: 'Nhiệt độ đo R một chiều (°C) — quy đổi về 75 °C', ins: 'Nhiệt độ đo điện trở cách điện (°C) — quy đổi về 20 °C', tgd: 'Nhiệt độ đo tgδ cuộn dây (°C)' };
  function fileTempsHTML(entry) {
    const R = factoryReader();
    if (!entry || !entry.raw || entry.emb || !R.missingTemps) return '';
    const o = (factoryFiles().find(x => x.name === entry.name) || {}).temps || {};
    const miss = R.missingTemps(entry.raw);
    const sns = [...new Set(miss.map(m => m.serial).concat(Object.keys(o)))].filter(sn => entry.raw.data.order.includes(sn));
    if (!sns.length) return '';
    const vn = x => (x === undefined || x === null ? '' : String(x));
    const rows = sns.map(sn => {
      const m = miss.find(x => x.serial === sn) || {}, t = o[sn] || {};
      const keys = ['dcr', 'ins'].filter(k => m[k] || vn(t[k]) !== '');
      return keys.map(k => `<div class="field"><label>${esc(sn)} · ${esc(TEMP_LABEL[k])}</label><input inputmode="decimal" class="${vn(t[k]) !== '' ? 'is-edited' : ''}" data-fxtemp="${esc(entry.name)}|${esc(sn)}|${k}" value="${esc(vn(t[k]))}" placeholder="file không ghi — nhập °C" aria-label="${esc(`${TEMP_LABEL[k]} máy ${sn}`)}"></div>`).join('');
    }).join('');
    const need = miss.length ? '<span class="badge st-warn">file thiếu nhiệt độ đo</span>' : '<span class="badge st-info">đã nhập bổ sung</span>';
    return `<div class="callout fx-temps"><b>Nhiệt độ đo xuất xưởng — ${esc(entry.name)}</b> ${need}${Tip.hint('Nhập nhiệt độ ghi trong biên bản xuất xưởng gốc để quy đổi và so được với lần đo hiện trường.', 'Test Report không ghi nhiệt độ đo thì R một chiều xuất xưởng chưa quy về 75 °C, điện trở cách điện chưa quy về 20 °C. Nhiệt độ lưu cùng file trên máy này, mọi biên bản dùng file đều áp dụng. Xóa ô để bỏ.')}<div class="fields">${rows}</div></div>`;
  }
  // Lỗi tại ô nhập (thay thông báo nổi): viền đỏ + dòng nhắc ngay dưới ô; msg rỗng → bỏ lỗi
  function fieldError(el, msg) {
    if (!el) return;
    const box = el.closest('.field') || el.parentElement;
    let tip = box && box.querySelector(':scope > .field-err');
    if (!msg) { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); if (tip) tip.remove(); return; }
    if (!tip) { tip = document.createElement('div'); tip.className = 'field-err'; tip.id = `ferr${Math.random().toString(36).slice(2, 8)}`; el.insertAdjacentElement('afterend', tip); }
    tip.innerHTML = Icons.svg('alert') + `<span>${esc(msg)}</span>`;
    el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', tip.id);
  }
  function setFileTemp(name, sn, key, value, el) {
    const list = factoryFiles(), o = list.find(x => x.name === name);
    const entry = FXS.find(x => x.name === name);
    if (!o || !entry || !entry.raw) return;
    const v = String(value || '').trim();
    if (v && !Number.isFinite(Number(v.replace(',', '.')))) { fieldError(el, `“${v}” không phải số. Ghi nhiệt độ °C, vd 25 hoặc 24,5.`); return; }
    fieldError(el, '');
    const t = o.temps = o.temps || {}, u = t[sn] = t[sn] || {};
    if (v) u[key] = v; else delete u[key];
    if (!Object.keys(u).length) delete t[sn];
    if (!Object.keys(t).length) delete o.temps;
    lsSet(LS_FACS, JSON.stringify(list));
    const wasActive = entry.api === FX;
    entry.api = withFileTemps(entry.raw, o.temps);
    if (wasActive) setFactory(entry, true);
    recompute(); renderNav(); renderMain(); persist();
    toast(v ? `Đã lưu nhiệt độ đo xuất xưởng ${sn}: ${v} °C (${key === 'dcr' ? 'R một chiều' : 'cách điện'})` : `Đã bỏ nhiệt độ nhập bổ sung của ${sn}`);
  }
  // Số liệu xuất xưởng dựng lại từ CSDL (không có file gốc): chỉ dùng trong phiên, không lưu vào máy
  function addFactoryApi(name, api, quiet) {
    if (!api.data.order.length) throw new Error('không có máy nào trong số liệu xuất xưởng');
    const entry = { name, api, emb: false, db: true };
    FXS = FXS.filter(x => x.name !== name).concat([entry]);
    // biên bản có nhiều máy ở nhiều nguồn: dùng nguồn có máy chính
    if (!FX || !FX.has(String(state.v['meta.serial'] || '').trim()) || api.has(String(state.v['meta.serial'] || '').trim())) setFactory(entry, true);
    recompute(); renderNav(); renderMain(); persist();
    if (!quiet) toast(`Dùng số liệu xuất xưởng từ CSDL: ${api.data.order.join(', ')} — không có file gốc nên thiếu điện áp nấc (tỷ số HV:LV), thông số sứ, tổn hao ngắn mạch`);
    return entry;
  }
  // Bỏ một file xuất xưởng khỏi danh sách trên máy (file nhúng sẵn quay lại khi tải lại trang)
  function removeFactory(name) {
    lsSet(LS_FACS, JSON.stringify(factoryFiles().filter(x => x.name !== name)));
    const wasActive = FX && FXS.some(x => x.name === name && x.api === FX);
    FXS = FXS.filter(x => x.name !== name);
    if (wasActive) { if (!pickFactory(true) && FXS.length) setFactory(FXS[FXS.length - 1], true); if (!FXS.length) FX = null; }
    recompute(); renderNav(); renderMain(); persist(); toast(`Đã bỏ file xuất xưởng ${name}`);
  }
  // Chọn file test report (.xlsx) kèm mục đích: trang nhận sự kiện factory:added (FactoryUI: lưu CSDL cho thiết bị; SetupUI: trình khởi tạo)
  let xlsxPurpose = null;
  function pickXlsx(purpose) { xlsxPurpose = purpose || null; $('#fileXlsx').click(); }
  // file gốc đã nạp dưới dạng Blob (lưu kèm số liệu lên CSDL)
  function factoryBlob(name) {
    const b64 = factoryFileB64(name);
    return b64 ? new Blob([Uint8Array.from(atob(b64), ch => ch.charCodeAt(0))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }) : null;
  }
  // nội dung gốc của file đã nạp (base64) — để lưu file test report lên CSDL cùng số liệu
  function factoryFileB64(name) {
    const e = FXS.find(x => x.name === name);
    if (e && e.emb) return EMB.factory && EMB.factory.name === name ? EMB.factory.b64 : null;
    const o = factoryFiles().find(x => x.name === name);
    return o ? o.b64 : null;
  }

  // Trang dùng chung (không thuộc biên bản đang mở): không có dòng đường dẫn Thí nghiệm hiện trường › Loại › Thiết bị
  const SHARED_PAGES = ['home', 'db', 'catalog', 'abnormal', 'users', 'kconf', 'criteria', 'guidecfg', 'standards', 'schematics', 'help', 'fieldSheet', 'equipment', 'labels', 'backup', 'qltnBbtn'];
  // trang chủ trên dòng đường dẫn / thanh bên
  const HOME_TITLE = 'Trang chủ';
  let lastMain = '';
  // Trang con của biên bản: Trang chủ › Bước N · <tên bước>. Loại thiết bị, số chế tạo đã có ở thanh biên bản đầu trang,
  // tên trang ở đầu khung — dòng đường dẫn chỉ cho biết đang ở bước nào của luồng công việc.
  function crumbsHTML() {
    const items = navItems();
    const it = items.find(x => x.id === current);
    const step = it ? stepLabel(it.groupId, stepNos(items)) : '';
    const sep = Icons.svg('chevron-right', 'ic-sm crumb-sep');
    return `<nav class="crumbs" aria-label="Đường dẫn"><button type="button" class="crumb-link" data-nav="home">${HOME_TITLE}</button>`
      + `${sep}<span class="crumb-dev">${esc(step ? `Bước ${step}` : T().label)}</span></nav>`;
  }

  function renderMain() {
    TrendInlineUI.prepare({ state, schema, type: T(), res });
    const main = $('#main');
    // trang của chức năng loại đang mở không có (vd mở biên bản loại khác khi đang ở trang 3D) → về Thông tin chung
    if (['model3d', 'factory', 'importReport', 'appendix', 'qltn'].includes(current) && !typeHas(current)) current = 'general';
    if (current === 'home' && lastMain !== 'home') HomeUI.reset(); // vào trang chính: tải lại biên bản gần đây
    // vẽ lại cùng trang (vd tích / bỏ tích "Thực hiện"): giữ vị trí cuộn; đổi trang thì về đầu
    const samePage = lastMain === current;
    const keepScroll = samePage ? { main: main.scrollTop, win: window.scrollY } : null;
    lastMain = current;
    let html;
    // trình vẽ trang lỗi → khung báo lỗi có Thử lại / Về trang chính (States.pageError), không trắng trang
    try {
    if (current === 'home') html = HomeUI.render(App);
    else if (current === 'general') html = renderGeneral();
    else if (current === 'model3d') html = MbaModel3DUI.render(schema, res);
    else if (current === 'summary') html = renderSummary();
    else if (current === 'factory') html = renderFactory();
    else if (current === 'db') html = DbUI.renderDb();
    else if (current === 'trend') html = trendEvalHTML() + DbUI.renderTrend();
    else if (current === 'catalog') html = Catalog.render();
    else if (current === 'users') html = UsersUI.renderPage();
    else if (current === 'abnormal') html = AbnormalUI.render();
    else if (current === 'fieldSheet') html = FieldSheetUI.page(); // Phiếu hiện trường: form điện thoại, file Sheet, nhập .xlsx
    else if (current === 'fieldTrip') html = FieldTripUI.pageHTML(); // Lưu nháp & giao hiện trường (bước 3)
    else if (current === 'equipment') html = EquipProfileUI.render(); // Hồ sơ thiết bị (quét mã QR trên tem)
    else if (current === 'labels') html = EquipProfileUI.renderLabels(); // In tem mã QR
    else if (current === 'backup') html = BackupUI.render(); // Sao lưu dữ liệu (admin)
    else if (current === 'qltnBbtn') html = QltnBbtnUI.render(); // Tải BBTN từ QLTN (admin, trang ẩn: bấm 3 lần tiêu đề Sao lưu)
    else if (current === 'kconf') html = KConf.render();
    else if (current === 'appendix') html = AppendixUI.render(App);
    else if (current === 'criteria') html = CriteriaUI.render();
    else if (current === 'field') html = FieldUI.render();
    else if (current === 'guidecfg') html = GuideUI.renderConfig();
    else if (current === 'standards') html = StandardsUI.render();
    else if (current === 'schematics') html = StandardsUI.render({ schematic: true });
    else if (current === 'importReport') html = ImportReportUI.render(App);
    else if (current === 'history') html = '<section class="panel" data-react-page="history"></section>';
    else if (current === 'compare') html = '<section class="panel" data-react-page="compare"></section>';
    else if (current === 'siteReport') html = '<section class="panel" data-react-page="siteReport"></section>';
    else if (current === 'qltn') html = renderQltnPage();
    else if (current === 'oltcAppx') html = renderOltcAppxPage();
    else html = renderSection(schema.sections.find(s => s.id === current));
    } catch (err) {
      States.report(err, `Vẽ trang ${current}`, { quiet: true });
      let title = '';
      try { const it = navItems().find(x => x.id === current); title = it ? it.title : ''; } catch (_) { /* thanh bên cũng lỗi: tiêu đề mặc định */ }
      html = States.pageError(title, err);
    }
    const dl = FX ? `<datalist id="dlSerials">${FX.data.order.map(s => `<option value="${esc(s)}">`).join('')}</datalist>` : '';
    if (!SHARED_PAGES.includes(current)) html = crumbsHTML() + html;
    if (activePdfReview) html = pdfJumpHTML() + html;
    const tail = (current === 'home' ? '' : pagerHTML()) + dl;
    // soát song song: khung PDF đang mở giữ nguyên (không nạp lại, không mất trang đang xem), chỉ vẽ lại khung biểu mẫu
    const shell = activePdfReview && main.querySelector(':scope > .pdf-review-shell');
    if (shell && shell.dataset.url === activePdfReview.url) {
      const form = shell.querySelector('.pdf-review-form'), top = samePage ? form.scrollTop : 0;
      form.innerHTML = html; form.scrollTop = top;
      shell.querySelector('.pdf-review-fname').textContent = activePdfReview.fileName || 'Tài liệu PDF';
      updatePdfToolbar();
      while (shell.nextSibling) shell.nextSibling.remove();
      shell.insertAdjacentHTML('afterend', tail);
    } else {
      main.innerHTML = (activePdfReview ? pdfReviewHTML(html) : html) + tail;
    }
    if (keepScroll) { main.scrollTop = keepScroll.main; if (window.scrollY !== keepScroll.win) window.scrollTo(0, keepScroll.win); }
    try { afterRenderMain(main); } catch (err) { States.report(err, `Hoàn tất trang ${current}`); }
    if (activePdfReview && !samePage) scrollToData();
  }
  function afterRenderMain(main) {
    updateComputed();
    DbUI.afterRender(current); // trang khác: chỉ bỏ điểm “biên bản đang nhập” đã gửi sang trang Xu hướng
    if (current === 'model3d') MbaModel3DUI.init(main);
    if (current === 'catalog') Catalog.afterRender();
    if (current === 'users') UsersUI.load(false);
    if (current === 'abnormal') AbnormalUI.afterRender();
    if (current === 'general' && (setupStep === 'device' || setupStep === 'specs')) SetupUI.afterRender(App);
    if (current === 'factory') FactoryUI.afterRender(App);
    if (current === 'kconf') KConf.afterRender();
    if (current === 'appendix') AppendixUI.afterRender(App);
    if (current === 'criteria') CriteriaUI.afterRender();
    if (current === 'standards' || current === 'schematics') StandardsUI.afterRender();
    if (window.GuideUI && main.querySelector('[data-gimg]')) GuideUI.afterRender();
    if (window.MoistDfrUI && main.querySelector('[data-mdfr-preview]')) MoistDfrUI.afterRender(App);
    if (window.PdfAppendixUI && main.querySelector('[data-pdfappx-state]')) PdfAppendixUI.afterRender(App);
    if (current === 'field') FieldUI.afterRender();
    ReactBridge.mount(current, main); // trang React: LS, ĐC, BC (js/ui/react-bridge.js)
    if (current === 'guidecfg') GuideUI.afterRenderConfig();
    if (window.FieldSyncUI) FieldSyncUI.afterRender(current, main); // thanh trạng thái phiếu hiện trường
    if (current === 'equipment' || current === 'labels') EquipProfileUI.afterRender(current);
    if (current === 'backup') BackupUI.afterRender();
    if (current === 'qltnBbtn') QltnBbtnUI.afterRender();
  }

  function clearPdfReview() {
    if (activePdfReview && activePdfReview.url) URL.revokeObjectURL(activePdfReview.url);
    activePdfReview = null;
    pdfDirty = false;
  }

  // Thanh soát cạnh PDF: nút Lưu luôn có (Ctrl+S) + trạng thái "có chỉnh sửa chưa lưu" / "đã lưu lúc …".
  //   Chưa soát: Lưu = lưu nháp (giữ trạng thái chờ soát); "Đã soát & lưu" = xác nhận soát và chốt.
  //   Đã soát / mở từ CSDL: Lưu = lưu & chốt, ghi đè lần thí nghiệm đang mở.
  let pdfDirty = false;
  function pdfToolbarActs() {
    const importId = state.imported && state.imported.importId;
    const canMarkReviewed = state.imported && state.imported.format === 'pdf' && importId && !state.imported.reviewed;
    const canSave = !!(window.DB && DB.user && DB.canEdit && DB.canEdit());
    const savedAt = state.db && state.db.savedAt ? new Date(state.db.savedAt) : null;
    const when = savedAt && !isNaN(savedAt) ? savedAt.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
    const status = !canSave ? '<span class="pdf-save-state warn">Đăng nhập (quyền nhập liệu) để lưu CSDL</span>'
      : pdfDirty ? '<span class="pdf-save-state dirty">' + Icons.svg('dot') + 'Có chỉnh sửa chưa lưu</span>'
      : state.db && state.db.sessionId ? `<span class="pdf-save-state ok">${Icons.svg('check')}Đã lưu CSDL${when ? ` lúc ${when}` : ''}</span>`
      : '<span class="pdf-save-state">Chưa lưu CSDL</span>';
    const saveAct = canMarkReviewed ? 'dbSave' : 'dbSaveFinal';
    const save = `<button class="btn small ${pdfDirty || !canMarkReviewed ? 'primary' : ''}" type="button" data-act="${saveAct}" data-pdfsave ${canSave ? '' : 'disabled'}`
      + ` title="${canMarkReviewed ? 'Lưu chỉnh sửa vào CSDL (bản nháp, chưa xác nhận soát)' : `Lưu chỉnh sửa vào CSDL${state.db && state.db.sessionId ? ' — ghi đè lần thí nghiệm này' : ''}`} · Ctrl+S">Lưu</button>`;
    const done = canMarkReviewed ? `<button class="btn small primary" type="button" data-act="impReviewDone" data-id="${esc(importId)}" title="Xác nhận đã soát và lưu (kể cả chỗ vừa sửa) vào CSDL">Đã soát &amp; lưu</button>` : '';
    return `${status}${save}${done}<button class="btn small" type="button" data-act="closePdfReview">Đóng soát song song</button>`;
  }
  function updatePdfToolbar() { const el = $('#pdfRevActs'); if (el) el.innerHTML = pdfToolbarActs(); }
  // hạng mục → số ô đang có số
  function readCounts() {
    const n = {}, of = secOf();
    Object.keys(state.v).forEach(k => { const id = String(state.v[k] ?? '').trim() && of(k); if (id) n[id] = (n[id] || 0) + 1; });
    return n;
  }
  // Khung biểu mẫu khi soát thấp: phần đầu hạng mục (nút, bước, ghi chú) đẩy bảng số xuống khuất → cuộn tới ô có số đầu tiên
  function scrollToData() {
    const form = $('.pdf-review-form'), bar = form && form.querySelector('.pdf-review-jump');
    const hit = form && [...form.querySelectorAll('.wf-main table input[data-k]')].find(i => i.value && i.offsetParent);
    if (!hit) return;
    form.scrollTop += hit.closest('table').getBoundingClientRect().top - form.getBoundingClientRect().top - bar.offsetHeight - 44;
  }
  // Số đã đọc từ BBTN nằm ở nhiều hạng mục: thanh nút đi thẳng tới từng hạng mục có số, kèm số ô đã nhập
  function pdfJumpHTML() {
    const n = readCounts(), list = schema.sections.filter(s => n[s.id]);
    const btn = (id, text, count) => `<button type="button" class="btn small${current === id ? ' primary' : ''}" data-nav="${esc(id)}" title="${esc(text)}"${current === id ? ' aria-current="page"' : ''}><span>${esc(text)}</span>${count ? `<b>${count}</b>` : ''}</button>`;
    return `<nav class="pdf-review-jump" aria-label="Hạng mục có số liệu đã đọc">${btn('general', 'Thông tin chung')}`
      + `${list.map(s => btn(s.id, `${s.no}. ${s.title}`, n[s.id])).join('')}${list.length ? '' : '<span class="hint-text">Chưa đọc được số liệu đo nào.</span>'}</nav>`;
  }
  function pdfReviewHTML(formHTML) {
    if (!activePdfReview) return formHTML;
    return `<div class="pdf-review-shell" data-url="${esc(activePdfReview.url)}">
      <div class="pdf-review-toolbar"><div><strong>Đối chiếu BBTN PDF</strong><span class="pdf-review-fname">${esc(activePdfReview.fileName || 'Tài liệu PDF')}</span></div>
        <div class="row-actions flush" id="pdfRevActs">${pdfToolbarActs()}</div></div>
      <div class="pdf-review-split"><section class="pdf-review-source" aria-label="Biên bản PDF gốc">
        <iframe title="Biên bản PDF gốc" src="${esc(activePdfReview.url)}"></iframe></section>
        <section class="pdf-review-form" aria-label="Biểu mẫu để soát và nhập số liệu">${formHTML}</section></div>
    </div>`;
  }

  function closePdfReview() {
    const returnTo = activePdfReview && activePdfReview.returnTo || 'general';
    if (pdfDirty) toast('Chỉnh sửa khi soát chưa lưu CSDL — vẫn giữ trên máy; lưu ở trang CSDL hoặc mở lại Soát cạnh PDF rồi bấm Lưu.', 'warn');
    clearPdfReview();
    current = returnTo;
    renderNav();
    renderMain();
    window.scrollTo(0, 0);
  }

  // Xu hướng tại ô: tải lịch sử đo của thiết bị trong biên bản (đã lưu CSDL, đã đăng nhập); không dựng lại trang
  function loadInlineTrend() {
    // lịch sử về (hoặc đổi thiết bị) → đánh giá lại ngay để thấy vi phạm xu hướng tại hiện trường
    TrendInlineUI.load({ state, schema, type: T(), res }, $('#main'), () => { recompute(); renderNav(); renderMain(); })
      .catch(e => console.warn(e));
    autoFactory().catch(e => console.warn('Tự nạp số liệu xuất xưởng:', e.message));
  }

  // ---------------------------------------------------------------- tự nạp số liệu xuất xưởng của biên bản từ CSDL
  // Số chế tạo của biên bản (máy chính, cột pha A/B/C) chưa có trong file xuất xưởng nào trên máy → lấy lần nhập test
  // report (FAT) mới nhất của từng máy trong CSDL: có file .xlsx gốc thì tải file (đủ dữ liệu, lưu trên máy như file
  // nạp tay), không có thì dựng lại từ số đã lưu (Factory.fromRows) và lưu tạm dòng đo trên máy để dùng khi mất mạng.
  const LS_FXDB = 'bbtn-mba.fxdb';
  let autoFxFor = '';
  const recordSerials = () => [...new Set([state.v['meta.serial']].concat(Object.values(state.cfg.ps || {}))
    .map(x => String(x || '').trim()).filter(Boolean))];
  async function autoFactory() {
    if (!state || !typeHas('factory') || !factoryReader() || !factoryReader().fromRows || state.cfg.noFactory) return;
    const sns = recordSerials();
    if (!sns.length) return;
    const covered = sn => FXS.some(x => x.api.has(sn));
    if (sns.every(covered)) { if (pickFactory(true)) { recompute(); renderMain(); } return; }
    const key = sns.join('|');
    if (autoFxFor === key) return;
    autoFxFor = key;
    let cache = {};
    cache = LocalStore.getJSON(LS_FXDB, {});
    const missing = sns.filter(sn => !covered(sn));
    const sessions = [];
    const same = () => recordSerials().join('|') === key; // còn đúng biên bản lúc hỏi CSDL
    let files = 0;
    if (window.DB && DB.user) {
      let fat;
      try { fat = await DB.listFactorySessions(); } catch (e) { autoFxFor = ''; throw e; } // mất mạng: lần vẽ sau hỏi lại
      for (const sn of missing) {
        const ses = fat.filter(s => String(s.serial_no || '').trim() === sn && (s.n_values || 0) > 0)
          .sort((a, b) => String(b.test_date || '').localeCompare(String(a.test_date || '')))[0];
        if (!ses) continue;
        const doc = (await DB.listDocs(ses.id)).find(d => d.kind === 'FACTORY_REPORT' && /\.xlsx?$/i.test(d.file_name || ''));
        if (doc) {
          try {
            const entry = await addFactoryFile(doc.file_name, await (await DB.downloadDoc(doc.storage_path)).arrayBuffer(), true);
            files++;
            if (entry.api.has(sn)) continue;
          } catch (e) { console.warn('Tải test report gốc:', e.message); }
        }
        const rows = await DB.factoryMeasurements(ses.id);
        const S = { serial: sn, testDate: ses.test_date, reportNo: ses.report_no || '', rows };
        sessions.push(S);
        cache[sn] = S;
      }
      LocalStore.setJSON(LS_FXDB, cache); // đầy bộ nhớ: chỉ dùng trong phiên
    } else {
      missing.forEach(sn => { if (cache[sn] && !covered(sn)) sessions.push(cache[sn]); });
    }
    if (!same()) return;
    const todo = sessions.filter(S => !covered(S.serial));
    if (todo.length) {
      const label = `CSDL ${todo.map(S => S.serial).join(', ')}`;
      addFactoryApi(label, factoryReader().fromRows(todo, label), true);
    } else if (files) { pickFactory(true); recompute(); renderMain(); }
    if (todo.length || files) toast(`Đã nạp số liệu xuất xưởng từ CSDL cho ${(todo.map(S => S.serial).concat(files ? ['file gốc'] : [])).join(', ')} — so sánh ΔR với XX`);
  }

  // Cập nhật ô tính toán, trạng thái ô, bảng so sánh mà không render lại form (giữ focus)
  function updateComputed() {
    const main = $('#main');
    $$('[data-c]', main).forEach(el => { el.textContent = res.calc[el.dataset.c] || ''; });
    $$('[data-n]', main).forEach(el => {
      const k = el.dataset.n;
      el.textContent = (res.notes[k] || res.calc[k] || '').trim() || '—';
    });
    $$('input.auto', main).forEach(el => { el.placeholder = res.calc[el.dataset.k] || ''; });
    const byKey = {};
    res.findings.forEach(f => (f.keys || []).forEach(k => {
      if (!byKey[k] || Common.RANK[f.status] > Common.RANK[byKey[k].status]) byKey[k] = f;
    }));
    const nanKeys = new Set();
    $$('[data-k]', main).forEach(el => {
      el.classList.remove('st-pass', 'st-warn', 'st-fail', 'st-missing', 'st-info', 'inp-nan');
      // ">N" (điện trở cách điện vượt thang đo) là giá trị hợp lệ khi loại thiết bị đánh giá được ô này (có dòng đánh giá)
      if (notNumber(el, !!byKey[el.dataset.k])) {
        nanKeys.add(el.dataset.k);
        el.classList.add('inp-nan'); el.setAttribute('aria-invalid', 'true');
        el.title = `“${el.value.trim()}” không phải số: ô này không được tính và đánh giá. Ghi số với dấu phẩy thập phân, không kèm đơn vị.`;
        return;
      }
      const f = byKey[el.dataset.k];
      if (f && f.status !== 'info') el.classList.add('st-' + f.status);
      // Không đạt: báo cho trình đọc màn hình (kèm dấu ✕ ở góc ô — CSS), không chỉ bằng màu viền
      if (f && f.status === 'fail') el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
      el.title = f ? `${ST_TEXT[f.status]} — ${f.item}${f.loc ? ' · ' + f.loc : ''}\nĐo: ${f.meas || ''}${f.conv ? '\nQuy đổi: ' + f.conv : ''}${f.ref ? '\nTham chiếu: ' + f.ref : ''}${f.dev ? '\nĐộ lệch: ' + f.dev : ''}${f.limit ? '\nGiới hạn: ' + f.limit : ''}${f.note ? '\n' + f.note : ''}\n(${f.basis || ''}${QD.stdOf(f) ? ' · ' + QD.stdOf(f) : ''})` : '';
      // số liệu xuất xưởng của ô (vd điện trở cách điện): thêm vào chú thích khi rê chuột
      const xx = res.xx && res.xx[el.dataset.k];
      if (xx) el.title = el.title ? `${el.title}\n\n${xx}` : xx;
    });
    const hintOn = new Set($$('[data-h]', main).map(el => el.dataset.h));
    $$('[data-h]', main).forEach(el => {
      let f = byKey[el.dataset.h];
      // dòng so sánh trên giá trị quy về 20 °C: % lệch hiện ở bảng quy đổi, không lặp ở ô số đo
      const alt = el.dataset.h.replace('.meas.', '.c20.');
      if (f && alt !== el.dataset.h && hintOn.has(alt) && (f.keys || []).includes(alt)) f = null;
      if (nanKeys.has(el.dataset.h)) { el.className = 'hint st-nan'; el.textContent = 'không phải số'; return; }
      el.className = 'hint' + (f ? ' st-' + f.status : '');
      const tok = f && f.dev ? f.dev.trim().split(' ')[0] : '';
      el.textContent = tok ? (tok.endsWith('%') ? tok : tok + '%') : '';
    });
    $$('.calc .cv', main).forEach(el => {
      const f = byKey[el.dataset.c];
      el.classList.remove('st-pass', 'st-warn', 'st-fail');
      if (f && f.status !== 'info') el.classList.add('st-' + f.status);
      // ô tự tính (vd quy đổi về 20 °C): chú thích xuất xưởng đặt trên ô bảng
      const xx = res.xx && res.xx[el.dataset.c];
      el.parentElement.title = xx || '';
    });
    $$('[data-findings]', main).forEach(el => { const [sid, kind] = el.dataset.findings.split(':'); el.outerHTML = findingsHTML(sid, kind); });
    const ac = $('[data-autoconc]', main);
    TrendInlineUI.decorate(main, res);
    GridViewsUI.paint(main, res, nanKeys);
    if (ac) ac.textContent = T().autoConclusion(res, schema, state) || '(chưa có dữ liệu)';
    $$('[data-fsum]', main).forEach(el => { el.innerHTML = findingsSummary(el.dataset.fsum); });
    const head = $('.panel[data-sec] .panel-head .badge', main);
    const secEl = $('.panel[data-sec]', main);
    if (head && secEl) { const S = res.sec[secEl.dataset.sec]; head.className = `badge ${S.status ? 'st-' + S.status : 'st-none'}`; head.textContent = S.text || 'Chưa nhập'; }
    announceEval(secEl, byKey);
    const flag = $('[data-wfflag]', main);
    if (flag && secEl) { const c = res.sec[secEl.dataset.sec].counts, n = c.fail + c.warn; flag.textContent = n || ''; flag.hidden = !n; }
    renderNav();
    renderRecordChip();
    // trang Nhập hiện trường: trạng thái ô, tiến độ, bản đồ ô (không vẽ lại để giữ bàn phím)
    if (current === 'field' && window.FieldUI) FieldUI.refresh();
  }

  // Trình đọc màn hình: báo khi đánh giá của hạng mục đang mở hoặc của ô đang nhập đổi (màu viền / huy hiệu không tự được đọc)
  let lastEval = null;
  function announceEval(secEl, byKey) {
    const stOf = {}; Object.keys(byKey).forEach(x => { if (byKey[x].status !== 'info') stOf[x] = byKey[x].status; });
    if (!secEl || !window.A11y) { lastEval = null; return; }
    const sec = secEl.dataset.sec, S = res.sec[sec], a = document.activeElement;
    const k = a && a.dataset && a.dataset.k, f = k && byKey[k];
    const now = { sec, text: S.text || 'Chưa nhập', stOf };
    const was = lastEval; lastEval = now;
    if (!was || was.sec !== sec) return; // mở trang mới: tiêu đề trang đã có trạng thái, không đọc
    const parts = [];
    // ô đang nhập đổi trạng thái (so với lần đánh giá trước của chính ô đó)
    if (k && stOf[k] && stOf[k] !== 'missing' && was.stOf[k] !== stOf[k]) parts.push(`Ô đang nhập: ${ST_TEXT[stOf[k]]}${f.dev ? ` (${f.dev.trim()})` : ''}`);
    if (was.text !== now.text) parts.push(`Hạng mục ${(schema.sections.find(s => s.id === sec) || {}).no || ''}: ${now.text}`);
    if (parts.length) A11y.announce(parts.join('. '));
  }

  let evalT = null;
  function scheduleEval() {
    clearTimeout(evalT);
    evalT = setTimeout(() => { recompute(); updateComputed(); }, 120);
    persist();
  }

  // ---------------------------------------------------------------- events
  function setCfg(path, value) {
    const parts = path.split('.');
    let o = state.cfg;
    parts.slice(0, -1).forEach(p => { o[p] = o[p] || {}; o = o[p]; });
    const last = parts[parts.length - 1];
    if (path === 'taps') o[last] = value.split(/[,;]+/).map(x => x.trim()).filter(Boolean);
    else o[last] = value;
  }

  async function onInput(e) {
    const el = e.target;
    if (activePdfReview && !pdfDirty && el.closest && el.closest('.pdf-review-form')) { pdfDirty = true; updatePdfToolbar(); }
    const D = el.dataset;
    if ((D.k || D.g || D.hk || D.lbl || D.skipsec || D.cfg || D.fxo || D.dtslide !== undefined || D.sumtick || D.sumev !== undefined || D.sumwhy) && fieldLocked(true)) { if (e.type === 'change') renderMain(); return; }
    if (el.dataset.dtslide !== undefined) { onDtSlide(el, e); return; }
    if (el.dataset.k) {
      const val = el.dataset.dt !== undefined ? dtFromInput(el) : el.value;
      const prevVal = editStart && editStart.k === el.dataset.k ? editStart.v : undefined; // giá trị trước khi sửa ô này
      state.v[el.dataset.k] = val;
      if (e.type === 'change') clearFlag(el.dataset.k, el);
      // mỗi lần sửa xong một ô (change) là một bước hoàn tác của hạng mục chứa ô đó
      if (e.type === 'change' && editStart && editStart.k === el.dataset.k) {
        EditHistory.record('Sửa ô', { v: Object.assign({}, state.v, { [el.dataset.k]: editStart.v }), att: null }, state, secOf());
        editStart.v = val;
        updateEditTools();
      }
      if (TU().rerenderOn && TU().rerenderOn.test(el.dataset.k)) { recompute(); renderMain(); persist(); return; }
      // số chế tạo đầu biên bản (máy chính; TI: máy pha B, C — meta.serialB / meta.serialC)
      if (/^meta\.serial[BC]?$/.test(el.dataset.k) && e.type === 'change') {
        // biên bản đã lưu CSDL mà đổi số chế tạo: lần lưu tới chuyển lần thí nghiệm sang thiết bị theo số mới
        if (state.db && state.db.sessionId && String(prevVal || '').trim() && !Common.sameSerial(prevVal, val)) {
          toast(`Đổi số chế tạo “${prevVal}” → “${val}”: khi Lưu, lần thí nghiệm này chuyển sang thiết bị số chế tạo mới. Thiết bị “${prevVal}” vẫn còn trong danh mục — nếu tạo nhầm (đọc sai số), xóa ở Trạm – Ngăn – Thiết bị.`, 'warn');
        }
        if (state.cfg.topology === 'bank1p') {
          state.cfg.ps.A = el.value.trim();
          onSerialChange();
          schema = T().buildSchema(state.cfg);
          recompute(); renderMain(); persist(); loadInlineTrend(); return;
        }
        // loại không có số liệu xuất xưởng (TI…): không tìm test report theo số chế tạo
        if (typeHas('factory')) onSerialChange();
        oltcFromDb();
        loadInlineTrend(); // lịch sử đo của máy này → đánh giá xu hướng ngay khi nhập (biên bản mới tại hiện trường)
      }
      scheduleEval();
    } else if ((el.dataset.hk || el.dataset.lbl) && e.type === 'change') {
      // đề mục cột / nhãn hàng sửa được (vd mục 6, 8 MBA): lưu vào cấu hình, dựng lại schema mà không vẽ lại trang
      const t = el.value.trim();
      const map = el.dataset.hk ? (state.cfg.hdr = state.cfg.hdr || {}) : (state.cfg[el.dataset.lblcfg] = state.cfg[el.dataset.lblcfg] || {});
      const id = el.dataset.hk || el.dataset.lbl;
      if (t && t !== el.placeholder) map[id] = t; else delete map[id];
      if (el.dataset.lbl) $$(`[data-lblm="${CSS.escape(id)}"]`).forEach(x => { x.textContent = t || el.placeholder; });
      // cùng khóa ở bảng khác (bảng quy đổi 20 °C, các bảng BCT cùng phía): cập nhật ngay
      if (el.dataset.hk) {
        $$(`[data-hk="${CSS.escape(id)}"]`).forEach(x => { if (x !== el) x.value = t || el.placeholder; });
        $$(`[data-hkm="${CSS.escape(id)}"]`).forEach(x => { x.textContent = t || el.placeholder; });
      }
      if (!t) el.value = el.dataset.hk ? el.placeholder : '';
      schema = T().buildSchema(state.cfg); recompute(); updateComputed(); persist();
    } else if (el.dataset.skipsec && e.type === 'change') {
      // tích / bỏ tích "Thực hiện" của một hạng mục: số liệu giữ nguyên trong biên bản, chỉ ẩn / hiện và đánh giá lại
      const id = el.dataset.skipsec, was = el.checked, rec = state;
      setSkip(id, was);
      const s = schema.sections.find(x => x.id === id);
      toast(`${s ? `${s.no}. ${s.title}` : id}: ${was ? 'thực hiện.' : 'không thực hiện. Vùng nhập ẩn, không đánh giá, không ghi BBTN / CSDL; số đã nhập vẫn giữ.'}`, 'info',
        { undo: () => { if (state === rec) setSkip(id, !was); else toast('Đã mở biên bản khác — không hoàn tác được thao tác trên biên bản trước.', 'info'); } });
    } else if (el.dataset.cfg && e.type === 'change') {
      const before = schema.layout;
      const previousTopology = el.dataset.cfg === 'topology' ? state.cfg.topology : null;
      setCfg(el.dataset.cfg, el.value);
      clearFlag('cfg.' + el.dataset.cfg, el);
      if (/^ps\.[BC]$/.test(el.dataset.cfg) && state.cfg.topology === 'bank1p') {
        if (!pickFactory(true)) applyFactoryBushings();
      }
      // số chế tạo máy các pha đổi → tải lịch sử (xu hướng; BBTN riêng từng pha: số liệu 2 pha còn lại)
      if (/^ps\.[ABC]$/.test(el.dataset.cfg)) setTimeout(loadInlineTrend, 0);
      if (el.dataset.cfg === 'topology') {
        const topology = el.value;
        const requiredLayout = Schema.layoutForTopology(topology);
        const standard = requiredLayout === '1P' ? 'A' : requiredLayout;
        if (state.cfg.template === 'custom' && state.cfg.layout !== requiredLayout) {
          state.cfg.topology = previousTopology;
          toast(`Template tùy chỉnh hiện tại có bố cục ${state.cfg.layout}; nạp template phù hợp trước khi đổi cấu hình.`, 'warn');
        } else {
          if (state.cfg.template !== 'custom') {
            const currentIsSingle = ['A', 'B', 'C'].includes(state.cfg.template);
            state.cfg.template = topology === 'single1p' && currentIsSingle ? state.cfg.template : standard;
          }
          if (topology !== 'bank1p') state.cfg.reportScope = 'combined';
          applyFactoryDefaults(state.cfg);
          if (topology === 'bank1p') {
            state.cfg.ps.A = state.cfg.ps.A || state.v['meta.serial'] || '';
            state.v['meta.serial'] = state.cfg.ps.A;
          }
        }
      } else if (el.dataset.cfg === 'template') {
        if (state.cfg.template === 'custom') { const c = customTemplate(); if (c && c.layout) state.cfg.layout = c.layout; }
        state.cfg.topology = Schema.topologyOf(Schema.layoutOf(state.cfg));
        if (state.cfg.topology !== 'bank1p') state.cfg.reportScope = 'combined';
        applyFactoryDefaults(state.cfg);
        if (state.cfg.topology === 'bank1p') {
          state.cfg.ps.A = state.cfg.ps.A || state.v['meta.serial'] || '';
          state.v['meta.serial'] = state.cfg.ps.A;
        }
      }
      if (el.dataset.cfg === 'oltcWinding') {
        // đổi cuộn đặt OLTC: số liệu đã nhập theo cấu hình cũ vẫn giữ trong biên bản (khóa ô khác nhau), chỉ ẩn khỏi biểu mẫu
        toast(state.cfg.oltcWinding === 'MV'
          ? 'OLTC ở cuộn trung áp: R một chiều cuộn trung áp và tỷ số MV:LV nhập theo nấc. Số liệu đã nhập theo cấu hình cũ (nấc cuộn cao áp, HV:LV theo nấc) vẫn lưu trong biên bản nhưng không hiện, không đánh giá và không xuất BBTN — đổi lại cấu hình cũ để xem.'
          : 'OLTC ở cuộn cao áp: R một chiều cuộn cao áp và tỷ số HV:LV nhập theo nấc. Số liệu đã nhập theo cấu hình cũ (nấc cuộn trung áp, MV:LV theo nấc) vẫn lưu trong biên bản nhưng không hiện, không đánh giá và không xuất BBTN — đổi lại cấu hình cũ để xem.', 'info');
      }
      // loại thiết bị tự khai báo khóa cấu hình làm đổi biểu mẫu (TypeUI[code].rebuildCfg, vd TU: số cuộn, sơ đồ tgδ)
      const typeRebuild = ((window.TypeUI || {})[EquipmentTypes.codeOf(state)] || {}).rebuildCfg;
      const rebuildType = !!(typeRebuild && typeRebuild.test(el.dataset.cfg));
      if (rebuildType || /^(taps|cores|bctCores|hvMeas|oltcWinding|dcrRefT|template|topology|reportScope|ps\.)/.test(el.dataset.cfg)) {
        if (el.dataset.cfg === 'taps' && state.cfg.taps.length !== 19) toast(`Cần đúng 19 nhãn nấc (đang có ${state.cfg.taps.length}) — tạm dùng mặc định`, 'warn');
        schema = T().buildSchema(state.cfg);
        // đổi giữa mẫu theo pha và mẫu chung 3 pha: biểu mẫu đổi bố cục, lấy giá trị mặc định của template mới cho ô còn trống
        if (['template', 'topology'].includes(el.dataset.cfg)) syncSitePhase();
        if (['template', 'topology'].includes(el.dataset.cfg) && schema.layout !== before) {
          await fillTemplateDefaults();
          renderNav();
          toast(schema.layout === '3P' ? 'Đã chuyển sang mẫu chung 3 pha: không tải, cách điện, tgδ cuộn dây, ẩm nhập theo từng máy A, B, C'
            : schema.layout === '110' ? 'Đã chuyển sang mẫu MBA 3 pha 110–220 kV (nấc 1…19)' : 'Đã chuyển sang mẫu theo pha máy chính', 'info');
        }
      }
      recompute();
      if (rebuildType || /^(template|topology|reportScope|ps\.|cores|bctCores|bctPlace|taps|oltcCharts|oltcTaps|hvMeas|oltcWinding|dcrRefT|tapRange\.)/.test(el.dataset.cfg)) renderMain(); else updateComputed();
      persist();
    } else if (el.dataset.exportPhase && e.type === 'change') {
      const phase = el.dataset.exportPhase, selected = new Set(state.cfg.reportPhases || []);
      if (el.checked) selected.add(phase); else selected.delete(phase);
      state.cfg.reportPhases = ['A', 'B', 'C'].filter(ph => selected.has(ph));
      persist();
    } else if (el.dataset.nofx !== undefined && e.type === 'change') {
      setNoFactory(el.checked);
    } else if (el.dataset.fxtemp !== undefined && e.type === 'change') {
      const [name, sn, key] = el.dataset.fxtemp.split('|');
      setFileTemp(name, sn, key, el.value, el);
    } else if (el.dataset.fxsel !== undefined && e.type === 'change') {
      const entry = FXS[+el.value];
      if (entry) { setFactory(entry); recompute(); renderNav(); renderMain(); persist(); }
    } else if (el.dataset.sumtick) {
      state.sum.tick[el.dataset.sumtick] = el.checked; persist();
    } else if (el.dataset.sumev !== undefined && e.type === 'change') {
      const id = el.dataset.sumev;
      state.sum.ev[id] = el.value; persist();
      if (FinalCheck.needsReason((res.sec[id] || {}).status, el.value)) {
        renderMain();
        const w = $(`#main [data-sumwhy="${CSS.escape(id)}"]`);
        if (w) w.focus();
      } else { const w = $(`#main [data-sumwhy="${CSS.escape(id)}"]`); if (w) renderMain(); }
    } else if (el.dataset.sumwhy) {
      state.sum.why = state.sum.why || {};
      const t = el.value.trim();
      if (t) state.sum.why[el.dataset.sumwhy] = t; else delete state.sum.why[el.dataset.sumwhy];
      el.setAttribute('aria-invalid', t ? 'false' : 'true');
      persist();
    }
  }
  function onSerialChange() {
    pickFactory(); // số chế tạo thuộc file xuất xưởng khác (vd AT2) → chuyển sang file đó
    if (state.cfg.noFactory) return;
    const u = fxOn() && FX.unit(state.v['meta.serial']);
    if (!u) { toast('Chưa có số liệu xuất xưởng của số chế tạo này trên máy — không so sánh với XX (app sẽ tìm trong CSDL; không có thì chọn "Chưa có số liệu xuất xưởng" ở Mẫu & cấu hình)', 'info'); return; }
    applyFactoryDefaults(state.cfg);
    const key = T().templateKeyFor ? T().templateKeyFor(state, fxOn()) : null;
    if (key && state.cfg.template !== 'custom' && EMB.templates[key] && state.cfg.template !== key) {
      state.cfg.template = key;
      schema = T().buildSchema(state.cfg);
      syncSitePhase();
      toast(`Đã chọn template ${EMB.templates[key].name} theo pha ${key}`);
    }
    applyFactoryBushings();
  }

  // Mẫu 110–220 kV: máy đã lưu trong CSDL với cuộn đặt OLTC (equipment.rated.oltc_winding) → chọn sẵn theo CSDL
  async function oltcFromDb() {
    if (schema.layout !== Schema.LAYOUT_110 || !window.DB || !DB.user || !DB.equipmentRated) return;
    const sn = String(state.v['meta.serial'] || '').trim();
    if (!sn) return;
    let rated = null;
    try { rated = await DB.equipmentRated(T().classCode, sn); } catch (_) { return; } // mất mạng: giữ cấu hình hiện tại
    const w = rated && rated.oltc_winding;
    if (!['HV', 'MV'].includes(w) || w === state.cfg.oltcWinding || String(state.v['meta.serial'] || '').trim() !== sn) return;
    // đã nhập số theo cấu hình đang chọn: đổi sẽ ẩn các ô đó → hỏi trước
    const rec = state, next = T().buildSchema(Object.assign({}, state.cfg, { oltcWinding: w }));
    const hide = FinalCheck.hiddenCells(next, null, state.v).length - FinalCheck.hiddenCells(schema, null, state.v).length;
    if (hide > 0) {
      const yes = await AppDialog.confirm(`CSDL ghi máy ${sn} có bộ điều áp ở cuộn ${w === 'MV' ? 'trung áp' : 'cao áp'}, biên bản đang chọn cuộn ${w === 'MV' ? 'cao áp' : 'trung áp'}. Đổi theo CSDL thì ${hide} ô đã nhập không còn trên biểu mẫu (số vẫn giữ).`, { ok: 'Đổi theo CSDL', cancel: 'Giữ như biên bản', title: 'Cuộn đặt OLTC' });
      if (!yes || state !== rec || state.cfg.oltcWinding === w) return;
    }
    state.cfg.oltcWinding = w;
    schema = T().buildSchema(state.cfg); recompute(); renderMain(); persist();
    toast(`Máy ${sn} trong CSDL có bộ điều áp ở cuộn ${w === 'MV' ? 'trung áp' : 'cao áp'} — đã chọn theo CSDL (đổi ở mục 0 nếu cần)`, 'info');
  }

  function onPaste(e) {
    const el = e.target;
    if (!el.dataset || !el.dataset.g) return;
    const text = (e.clipboardData || window.clipboardData).getData('text');
    if (!/[\t\n]/.test(text.replace(/\r?\n$/, ''))) return;
    e.preventDefault();
    const before = EditHistory.snapshot(state, false);
    const table = el.closest('table');
    const map = {};
    // cột phụ đang ẩn (kiểu bảng gọn) không nhận số dán: khối A | B | C dán đúng ba cột nhìn thấy
    $$('[data-g]', table).filter(x => getComputedStyle(x.closest('td')).display !== 'none').forEach(x => { map[`${x.dataset.r}:${x.dataset.col}`] = x; });
    const r0 = +el.dataset.r, c0 = +el.dataset.col;
    const lines = text.replace(/\r/g, '').replace(/\n$/, '').split('\n');
    let n = 0;
    lines.forEach((line, i) => line.split('\t').forEach((cell, j) => {
      // bỏ qua các cột tính toán: tìm ô nhập thứ j bên phải
      let cc = c0, step = 0, target = null;
      while (cc < 60) { const t = map[`${r0 + i}:${cc}`]; if (t) { if (step === j) { target = t; break; } step++; } cc++; }
      if (target) { target.value = cell.trim(); state.v[target.dataset.k] = target.value; n++; }
    }));
    const changed = EditHistory.record(`Dán ${n} ô`, before, state, secOf());
    editStart = null;
    updateEditTools();
    const pasteSec = secOf()(el.dataset.k);
    // dán trùng số đang có: không ghi bước nào → không có gì để hoàn tác
    toast(`Đã dán ${n} ô.`, '', changed.includes(pasteSec) ? { undo: undoLastStep(pasteSec) } : undefined);
    scheduleEval();
  }

  // Ô nhập liệu (số liệu, thông tin chung, cấu hình): Tab / Shift+Tab chuyển thẳng sang ô nhập kế tiếp / trước,
  // bỏ qua nút công cụ và ô sửa đề mục giữa các bảng. Sửa ô làm vẽ lại trang (vd số chế tạo, cấu hình) vẫn giữ đúng ô kế tiếp.
  const ENTRY = 'input[data-k], select[data-k], textarea[data-k], input[data-cfg], select[data-cfg], textarea[data-cfg]';
  const entryKey = el => (el.dataset.k ? `[data-k="${CSS.escape(el.dataset.k)}"]` : el.dataset.cfg ? `[data-cfg="${CSS.escape(el.dataset.cfg)}"]` : null);
  const entryList = () => [...$('#main').querySelectorAll(ENTRY)]
    .filter(x => !x.disabled && !x.readOnly && !/^(hidden|file|button|submit)$/i.test(x.type || '') && x.tabIndex >= 0 && x.getClientRects().length);
  function focusEntry(x) {
    x.focus();
    if (x.select && x.tagName === 'INPUT') x.select();
  }
  function onTab(e) {
    const el = e.target;
    if (!el.matches || !el.matches(ENTRY)) return false;
    const list = entryList(), i = list.indexOf(el);
    const next = i < 0 ? null : list[i + (e.shiftKey ? -1 : 1)];
    if (!next) {
      // ô đầu / cuối trang: trình duyệt chuyển sang nút kế tiếp như thường; trang vẽ lại thì tìm lại nút cạnh ô vừa sửa
      const me = entryKey(el), back = e.shiftKey;
      setTimeout(() => {
        const a = document.activeElement;
        if (!me || (a && a !== document.body && a.isConnected)) return;
        const again = $('#main').querySelector(me);
        if (!again) return;
        const all = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]')]
          .filter(x => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length);
        const j = all.indexOf(again), t = all[j + (back ? -1 : 1)];
        (t || again).focus();
      }, 0);
      return false;
    }
    e.preventDefault();
    const sel = entryKey(next);
    focusEntry(next); // blur ô cũ → sự kiện change có thể vẽ lại trang
    const restore = () => {
      const a = document.activeElement;
      if (a && a !== document.body && a.isConnected) return;
      const again = sel && $('#main').querySelector(sel);
      if (again) focusEntry(again);
    };
    restore(); setTimeout(restore, 0); setTimeout(restore, 150); // vẽ lại sau bước bất đồng bộ (nạp dữ liệu)
    return true;
  }

  // Chép nhanh giá trị một pha sang các pha còn lại cùng hàng (ô trống; các pha đã có số thì hỏi trước khi ghi đè),
  // rồi đưa con trỏ về cuối số ở pha kế tiếp để sửa số lẻ
  async function phaseCopy(srcKey) {
    const src = $('#main').querySelector(`input[data-k="${CSS.escape(srcKey)}"]`);
    if (!src) return;
    const val = src.value.trim();
    if (!val) { toast('Nhập giá trị ô này trước rồi chép sang các pha còn lại', 'warn'); return; }
    const table = src.closest('table'), tr = src.closest('tr');
    const heads = [...table.tHead.rows[0].cells];
    const targets = [...tr.querySelectorAll('input[data-col]')]
      .filter(x => x !== src && x.parentElement.querySelector('.ph-copy') && heads[+x.dataset.col + 1] && heads[+x.dataset.col + 1].dataset.ph);
    if (!targets.length) return;
    const empty = targets.filter(x => !x.value.trim());
    let to = empty;
    if (!empty.length) {
      if (!(await AppDialog.confirm(`Các pha còn lại đã có số liệu. Ghi đè bằng ${val}?`, { ok: 'Ghi đè' }))) return;
      to = targets;
    }
    const before = EditHistory.snapshot(state, false);
    to.forEach(x => { x.value = val; state.v[x.dataset.k] = val; clearFlag(x.dataset.k, x); });
    state.v[srcKey] = src.value;
    EditHistory.record(`Chép sang ${to.length} pha`, before, state, secOf());
    editStart = null;
    updateEditTools();
    scheduleEval();
    const first = to[0];
    first.focus();
    first.setSelectionRange && first.setSelectionRange(first.value.length, first.value.length);
    editStart = { k: first.dataset.k, v: first.value };
  }

  function onKey(e) {
    const el = e.target;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'd' && el.dataset && el.dataset.k
      && el.parentElement && el.parentElement.querySelector('.ph-copy')) { e.preventDefault(); phaseCopy(el.dataset.k); return; }
    if (e.key === 'Tab' && !e.ctrlKey && !e.altKey && !e.metaKey && onTab(e)) return;
    if (e.key === 'Enter' && el.dataset && el.dataset.g && el.tagName === 'INPUT') {
      e.preventDefault();
      const table = el.closest('table');
      const at = i => $(`[data-r="${i}"][data-col="${el.dataset.col}"]`, table), d = e.shiftKey ? -1 : 1;
      let i = +el.dataset.r + d, next = at(i);
      while (next && !next.getClientRects().length) { i += d; next = at(i); } // hàng đang ẩn (chỉ hàng cần xử lý)
      if (next) { next.focus(); next.select && next.select(); }
    }
  }

  function voiceHTML() {
    return window.VoiceInput ? window.VoiceInput.buttonHTML() : '';
  }

  async function onClick(e) {
    document.querySelectorAll('details.sess-menu[open], details.row-more[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.sess-item, .row-more-pop .btn')) d.open = false; });
    const clamp = e.target.closest('.clamp');
    if (clamp) { clamp.classList.toggle('open'); return; } // ghi chú dài trong bảng đánh giá: mở / thu gọn
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.phcopy) { phaseCopy(b.dataset.phcopy); return; }
    if (b.dataset.m3dgo) { App.go(b.dataset.m3dgo); if (b.dataset.m3danchor) document.getElementById(b.dataset.m3danchor)?.scrollIntoView({ block: 'start' }); return; }
    if (b.dataset.nav === 'help') { HelpUI.open(App); return; }
    if (b.dataset.setup) setupStep = b.dataset.setup;
    if (b.dataset.nav) { current = b.dataset.nav; renderNav(); renderMain(); $('#main').scrollTop = 0; window.scrollTo(0, 0); return; }
    if (b.dataset.filter) { filters[b.dataset.fsec] = b.dataset.filter; updateComputed(); return; }
    if (b.dataset.ftab !== undefined) {
      // chỉ vẽ lại khối file trên máy (giữ khối mở, giữ vị trí cuộn); không vẽ lại cả trang XX
      factoryTab = +b.dataset.ftab;
      const body = b.closest('.fx-local-body');
      if (!body) { renderMain(); return; }
      body.innerHTML = localFactoryHTML();
      const on = body.querySelector(`[data-ftab="${factoryTab}"]`); if (on) on.focus({ preventScroll: true });
      return;
    }
    if (b.dataset.wfstep) { Workflow.setStep(b.dataset.sec, b.dataset.wfstep); renderMain(); return; }
    if (b.dataset.newtype) { if (await confirmReplace('Lập biên bản mới', 'Lập biên bản mới')) await chooseTypeDone(b.dataset.newtype); return; }
    if (b.dataset.undo) { undoSection(b.dataset.undo); return; }
    if (b.dataset.clearsec) { clearSection(b.dataset.clearsec); return; }
    const act = b.dataset.act;
    try {
      if (act === 'new') { current = 'home'; renderNav(); renderMain(); window.scrollTo(0, 0); }
      else if (act === 'dtNow') setDtNow();
      else if (act === 'closePdfReview') closePdfReview();
      else if (act === 'refsToggle') toggleRefs();
      else if (act === 'setupStep') setupGo(b.dataset.step);
      else if (act === 'readyFix') {
        if (b.dataset.fix === 'noFactoryOff') setNoFactory(false);
        else if (b.dataset.fix === 'vectorZero') {
          state.v['meta.vector'] = String(state.v['meta.vector'] || '').replace(/O/g, '0');
          recompute(); renderNav(); renderMain(); persist(); toast(`Tổ đấu dây: ${state.v['meta.vector']}`);
        }
      }
      else if (act === 'setupDone') { const first = schema.sections.find(s => !(res.sec[s.id] && res.sec[s.id].skipped)) || schema.sections[0]; App.go(first.id); }
      else if (act && act.startsWith('su')) await track(b.textContent.trim() || act, () => SetupUI.action(act, b));
      else if (act === 'help') HelpUI.open(App);
      else if (act === 'save') await saveJson();
      else if (act === 'open') $('#fileJson').click();
      else if (act === 'loadXlsx') pickXlsx(null);
      else if (act === 'loadDocx') $('#fileDocx').click();
      else if (act === 'useFx') { const e = FXS.find(x => x.name === b.dataset.name); if (e) { setFactory(e); recompute(); renderNav(); renderMain(); persist(); } }
      else if (act === 'delFx') removeFactory(b.dataset.name);
      else if (act === 'docx') await exportDocx();
      else if (act === 'siteReport') await ReactBridge.exportSiteReport();
      else if (act === 'xlsx') await exportXlsx();
      else if (act === 'oltcDocx') await exportOltcAppendix();
      else if (act === 'qltn') { recompute(); QltnUI.open(App); }
      else if (act === 'flagsDone') { if (state.att) delete state.att.ocr; renderMain(); persist(); toast('Đã bỏ tô nền các ô đọc từ ảnh'); }
      else if (act === 'autoConclusion') {
        state.v['meta.conclusion'] = T().autoConclusion(res, schema, state);
        renderMain(); persist();
      } else if (act && act.startsWith('fx')) await FactoryUI.action(act, b, App);
      else if (act === 'sessOpen') {
        // mở phiên lịch sử thay cho biên bản đang lập
        const saved = !!(state.db && (state.db.field || state.db.sessionId)) && (state.db.field || !FieldTrip.dirty(state));
        const warn = saved ? '' : '\n\nPhiên hiện tại có số CHƯA lưu CSDL — số liệu chưa lưu sẽ mất. Bấm Hủy rồi Lưu (CSDL hoặc file .json) trước nếu cần giữ.';
        if (!(await AppDialog.confirm(`Mở phiên ${b.dataset.label || ''} thay cho phiên hiện tại?${warn}`, { ok: 'Mở phiên', danger: !saved }))) return;
        await DbUI.action('dbOpen', b);
      }
      else if (act && act.startsWith('db')) {
        const before = state.db && state.db.savedAt;
        await DbUI.action(act, b);
        // lưu từ thanh soát cạnh PDF thành công → bỏ dấu "chưa lưu"
        if (activePdfReview && /^dbSave/.test(act) && state.db && state.db.savedAt && state.db.savedAt !== before) { pdfDirty = false; updatePdfToolbar(); }
      }
      else if (act && act.startsWith('usr')) await UsersUI.action(act, b);
      else if (act && act.startsWith('abn')) await AbnormalUI.action(act, b);
      else if (act && /^(appx|dfr)/.test(act)) await AppendixUI.action(act, b, App);
      else if (act && act.startsWith('imp')) {
        const before = state.db && state.db.savedAt;
        await ImportReportUI.action(act, b, App);
        if (activePdfReview && act === 'impReviewDone' && state.db && state.db.savedAt && state.db.savedAt !== before) { pdfDirty = false; updatePdfToolbar(); }
      }
      else if (act && window.PdfAppendixUI && PdfAppendixUI.actions[act]) await PdfAppendixUI.actions[act](b, App);
      else if (act && TU().actions && TU().actions[act]) await track(b.textContent.trim() || act, () => TU().actions[act](b, App));
    } catch (err) {
      console.error(err);
      toast('Lỗi: ' + err.message + errWhere(err), true);
    }
  }
  // Lỗi lập trình (TypeError…): kèm vị trí trong code (tệp:dòng, hàm) để báo lại — lỗi nghiệp vụ (Error) giữ nguyên câu chữ
  function errWhere(err) {
    if (!err || !err.stack || !(err instanceof TypeError || err instanceof ReferenceError || err instanceof RangeError)) return '';
    const m = String(err.stack).split(/\r?\n/).map(l => l.match(/at (?:(\S+) \()?.*?\/(js\/[\w\/.-]+\.js):(\d+)/)).find(Boolean);
    return m ? ` [${m[2]}:${m[3]}${m[1] ? ' ' + m[1] : ''}]` : '';
  }

  // ---------------------------------------------------------------- biên bản mới: chọn loại thiết bị
  async function chooseTypeDone(code) {
    try {
      await newRecord(code === EquipmentTypes.codeOf(state), code);
      current = 'general'; setupStep = 'device'; recompute(); renderNav(); renderMain(); persist();
      toast(`Đã tạo biên bản ${T().label} mới từ template`);
    } catch (err) { console.error(err); toast('Lỗi: ' + err.message, true); }
  }

  // ---------------------------------------------------------------- files
  // File .json mang theo file đính kèm (báo cáo SFRA) dạng base64 để mở được trên máy khác
  async function saveJson() {
    const data = { app: 'bbtn-mba', version: 1, savedAt: new Date().toISOString(), factoryFile: fxOn() ? FX.data.fileName : null, state, files: await AppendixUI.filesFor(state) };
    const name = `BBTN_${T().report.filePrefix}_${safeName(state.v['meta.serial'])}_${safeName(state.v['meta.date'])}.json`;
    download(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), name);
    toast('Đã lưu ' + name);
  }
  // Biên bản cũ (trước khi có nhiều loại thiết bị) không ghi loại → MBA
  function loadState(obj) {
    const st = obj.state || obj;
    if (!st || !st.v || !st.cfg) throw new Error('File không đúng định dạng dữ liệu BBTN');
    const type = EquipmentTypes.codeOf(st);
    if (!EquipmentTypes.ready(type)) throw new Error(`Biên bản loại “${type}” chưa được hỗ trợ trong phiên bản này`);
    const cfg = EquipmentTypes.get(type).normalizeCfg(st.cfg);
    state = { type, v: st.v, cfg, sum: st.sum || { tick: {}, ev: {} }, att: st.att || {}, created: st.created, db: st.db || null };
    if (cfg.topology === 'bank1p') {
      cfg.ps.A = cfg.ps.A || state.v['meta.serial'] || '';
      if (cfg.ps.A) state.v['meta.serial'] = cfg.ps.A;
    }
    if (st.sig) state.sig = st.sig;
    // số liệu xuất xưởng nhập / sửa tay trong biên bản và dòng trạng thái lưu của nó
    if (st.fxo) state.fxo = st.fxo;
    if (st.fxoSaved) state.fxoSaved = st.fxoSaved;
    if (st.imported) state.imported = st.imported; // BBTN cũ nhập từ .docx: lưu CSDL với nguồn 'manual'
    EditHistory.reset();
    state.sum.tick = state.sum.tick || {}; state.sum.ev = state.sum.ev || {};
    pickFactory(true);
    applyFactoryDefaults(state.cfg);
    schema = T().buildSchema(state.cfg);
  }
  async function readFile(input, fn) {
    const f = input.files[0];
    input.value = '';
    if (!f) return;
    try { await fn(f); } catch (err) { console.error(err); toast('Lỗi đọc file: ' + err.message, true); }
  }

  // Danh sách file xuất xưởng nạp thêm (chuyển dữ liệu dạng cũ một file sang danh sách)
  function factoryFiles() {
    let list = [];
    try { list = JSON.parse(lsGet(LS_FACS) || '[]'); } catch (e) { list = []; }
    const old = lsGet(LS_FAC);
    if (old) {
      try { const o = JSON.parse(old); if (!list.some(x => x.name === o.name)) list.push(o); } catch (e) { /* bỏ dữ liệu hỏng */ }
      lsSet(LS_FACS, JSON.stringify(list)); lsSet(LS_FAC, null);
    }
    return list;
  }
  // File nhúng sẵn + các file nạp thêm; mặc định dùng file nạp sau cùng, biên bản có số chế tạo thì chọn đúng file chứa máy đó
  function loadFactoryDefault() {
    FXS = [];
    const add = (o, emb) => {
      try { const raw = factoryReader().fromBase64(o.b64, o.name); FXS = FXS.filter(x => x.name !== o.name).concat([{ name: o.name, raw, api: withFileTemps(raw, o.temps), emb }]); }
      catch (e) { console.warn('factory', o.name, e); toast(`Không đọc được file xuất xưởng ${o.name}: ${e.message}`, true); }
    };
    if (EMB.factory) add(EMB.factory, true);
    factoryFiles().forEach(o => add(o, false));
    FX = FXS.length ? FXS[FXS.length - 1].api : null;
  }
  // Dùng file xuất xưởng `entry`: cột pha đang trỏ tới máy của file khác thì đặt lại theo các máy của file này
  function setFactory(entry, quiet) {
    FX = entry.api;
    if (state) {
      applyFactoryDefaults(state.cfg);
      schema = T().buildSchema(state.cfg);
    }
    if (!quiet) toast(`Dùng số liệu xuất xưởng ${entry.name} (${FX.data.order.join(', ')})`);
    // file không có số chế tạo của biên bản: chỉ chọn làm file đang xem, không áp vào biên bản
    if (!quiet && state && fxSerials().length && !state.cfg.noFactory && !fxOn()) toast(`${entry.name} không có số chế tạo ${fxSerials().join(', ')} của biên bản — không áp số liệu xuất xưởng máy khác vào biên bản này`, true);
    applyFactoryBushings();
  }
  // Chọn file chứa số chế tạo máy chính (rồi đến các cột pha) của biên bản đang mở
  function pickFactory(quiet) {
    if (!state || FXS.length < 2) return false;
    const sns = [state.v['meta.serial']].concat(state.cfg.topology === 'bank1p' ? Object.values(state.cfg.ps || {}) : [])
      .map(x => String(x || '').trim()).filter(Boolean);
    // file đang dùng đã có số chế tạo (vd vừa nạp bản test report mới) → giữ nguyên
    if (FX && sns.some(sn => FX.has(sn))) return false;
    const hit = sns.map(sn => FXS.find(x => x.api.has(sn))).find(Boolean);
    if (!hit || hit.api === FX) return false;
    setFactory(hit, quiet);
    return true;
  }
  // Bộ đọc Test report xuất xưởng của loại thiết bị (trước khi có biên bản: loại mặc định)
  const factoryReader = () => EquipmentTypes.get(EquipmentTypes.codeOf(state)).factory;
  // ---------------------------------------------------------------- export
  // Phụ lục chụp sóng OLTC thành tệp .docx riêng (khổ giấy, đầu / chân trang theo template BBTN đang dùng)
  async function exportOltcAppendix() {
    recompute();
    const R = T().report;
    if (!R.oltcFile || !state.att || !state.att.oltc || !Object.keys(state.att.oltc).length) { toast('Chưa có số liệu chụp sóng OLTC (mục OLTC → Nhập file Haefely 2293…).', 'warn'); return; }
    const data = templateData();
    if (!data) { toast('Chưa có template BBTN trên máy này — vào Mẫu & cấu hình, bấm “Chọn file template…” rồi xuất lại (tệp phụ lục dùng khổ giấy, chân trang của template).', 'warn'); return; }
    const tpl = await DocxTemplate.load(data);
    const assets = Object.assign(TU().reportAssets ? await TU().reportAssets(App) : {}, await AppendixUI.reportAssets(App));
    const n = R.oltcFile(tpl, { state, res, schema, assets });
    if (!n) { toast('Hạng mục OLTC đang đánh dấu không thực hiện — không có phụ lục để xuất.', 'warn'); return; }
    const v = state.v;
    const name = `Phu_luc_chup_song_OLTC_${safeName(v['meta.serial'])}_${safeName(v['meta.date'])}.docx`;
    download(await tpl.toBlob(), name);
    toast(`Đã xuất ${name} (${n} pha). Đính kèm lên QLTN: khung “Tài liệu đính kèm” → Chọn file → Tải lên.`);
  }

  // MBA: số liệu biến dòng chân sứ xuất thành BBTN BCT rời → phụ lục PDF (báo cáo MRCT) đi theo BBTN BCT rời, không vào BBTN MBA
  const pdfAppxElsewhere = () => isMbaType() && state.cfg.bctPlace === 'separate';
  async function exportDocx() {
    recompute();
    if (state.cfg.topology === 'bank1p' && schema.layout !== Schema.LAYOUT_3P) {
      toast('Cấu hình tổ 3 MBA một pha cần mẫu chung 3P trước khi xuất BBTN.', 'warn'); return;
    }
    if (state.cfg.topology === 'bank1p' && state.cfg.reportScope === 'separate') {
      const phases = ['A', 'B', 'C'].filter(ph => (state.cfg.reportPhases || []).includes(ph));
      if (!phases.length) { toast('Chọn ít nhất một pha cần xuất BBTN.', 'warn'); return; }
      const missing = phases.filter(ph => !String(state.cfg.ps[ph] || '').trim());
      if (missing.length) { toast(`Thiếu số chế tạo pha ${missing.join(', ')}.`, 'warn'); return; }
      const R = T().report, docs = [];
      for (const phase of phases) {
        const template = EMB.templates[phase];
        if (!template || !template.b64) { toast(`Không tìm thấy template BBTN pha ${phase}.`, true); return; }
        const cfg = JSON.parse(JSON.stringify(state.cfg));
        cfg.template = phase; cfg.topology = 'bank1p'; cfg.reportScope = 'combined';
        const phaseSchema = T().buildSchema(cfg);
        const phaseState = R.phaseState(state, schema, phaseSchema, phase);
        const serial = phaseState.v['meta.serial'];
        const phaseFX = state.cfg.noFactory ? null : (FXS.find(entry => entry.api.has(serial)) || {}).api || null;
        const phaseRes = T().evaluate(phaseState, phaseFX, phaseSchema, evalOpts());
        const phaseApp = Object.assign({}, App, { state: phaseState, res: phaseRes, schema: phaseSchema, FX: phaseFX });
        const assets = Object.assign(
          TU().reportAssets ? await TU().reportAssets(phaseApp) : {},
          await AppendixUI.reportAssets(phaseApp),
        );
        const tpl = await DocxTemplate.load(template.b64);
        if (tpl.tables.length < (phaseSchema.tables || R.stdTables) - 1) toast(`Cảnh báo: template pha ${phase} có ${tpl.tables.length} bảng — kiểm tra vị trí điền.`, 'warn');
        const { cells, miss } = R.fill(tpl, { state: phaseState, res: phaseRes, schema: phaseSchema, assets });
        // BBTN pha luôn có mục 11 (TI chân sứ của máy đó) → kèm phụ lục PDF của máy đó (phaseState đã lọc theo máy), kể cả khi
        // BBTN chung xuất BCT rời
        const pdfAppx = window.PdfAppendixUI ? await PdfAppendixUI.blocks(phaseApp) : [];
        if (pdfAppx.length) tpl.appendBlocks(pdfAppx);
        const blob = await tpl.toBlob();
        const name = `BBTN_${R.filePrefix}_${safeName(serial)}_${safeName(phaseState.v['meta.date'])}_Pha_${phase}.docx`;
        docs.push({ blob, name, serial, cells, miss });
      }
      if (docs.length === 1) download(docs[0].blob, docs[0].name);
      else {
        await Libs.need('JSZip');
        const zip = new JSZip();
        docs.forEach(doc => zip.file(doc.name, doc.blob));
        const zipName = `BBTN_${R.filePrefix}_Tach_pha_${safeName(state.v['meta.date'])}.zip`;
        download(await zip.generateAsync({ type: 'blob' }), zipName);
      }
      docs.forEach(doc => {
        toast(`Đã xuất ${doc.name} (${doc.cells} ô số liệu)${doc.miss.length ? ` — không định vị được: ${doc.miss.slice(0, 4).join(', ')}${doc.miss.length > 4 ? '…' : ''}` : ''}`, doc.miss.length > 0 ? 'warn' : '');
      });
      if (state.db && state.db.sessionId && DB.user && DB.canEdit()) {
        // BBTN từng pha gắn vào máy của pha đó (danh mục đã tải, tìm theo số chế tạo); không thấy thì gắn máy chính của lần thí nghiệm
        const up = x => String(x || '').trim().toUpperCase();
        const eqOf = sn => ((window.Catalog && Catalog.data && Catalog.data.eqs) || []).find(e => !e.parent_id && up(e.serial_no) === up(sn));
        for (const doc of docs) {
          try {
            await DB.uploadDoc(state.db.sessionId, (eqOf(doc.serial) || {}).id || state.db.equipmentId || null, 'BBTN_DOCX', `${doc.serial}/${state.db.sessionId}/${doc.name}`, doc.name, doc.blob);
          } catch (err) { toast(`Đã tải ${doc.name} nhưng chưa lưu được vào CSDL: ${err.message}`, true); }
        }
      }
      return;
    }
    const built = await buildBbtn();
    if (!built) return;
    const { tpl, cells, miss, name } = built;
    const v = state.v;
    const blob = await tpl.toBlob();
    download(blob, name);
    toast(`Đã xuất ${name} (${cells} ô số liệu)${miss.length ? ` — không định vị được: ${miss.slice(0, 4).join(', ')}${miss.length > 4 ? '…' : ''}` : ''}`, miss.length > 0 ? 'warn' : '');
    // Biên bản đã lưu CSDL → lưu kèm file BBTN vào Storage
    if (state.db && state.db.sessionId && DB.user && DB.canEdit()) {
      try {
        await DB.uploadDoc(state.db.sessionId, state.db.equipmentId || null, 'BBTN_DOCX', `${v['meta.serial']}/${state.db.sessionId}/${name}`, name, blob);
        toast(`Đã xuất ${name} và lưu bản .docx vào CSDL`);
      } catch (err) { toast('Đã tải file nhưng chưa lưu được vào CSDL: ' + err.message, true); }
    }
  }

  // BBTN một tệp (MBA / tổ 3 pha chung) đã điền số liệu và phụ lục: dùng cho Xuất BBTN và báo cáo hiện trường. null = đã báo lỗi.
  async function buildBbtn() {
    if (state.cfg.topology === 'bank1p' && schema.layout !== Schema.LAYOUT_3P) {
      toast('Cấu hình tổ 3 MBA một pha cần mẫu chung 3P trước khi xuất BBTN.', 'warn'); return null;
    }
    if (state.cfg.topology === 'bank1p' && ['A', 'B', 'C'].some(ph => !String(state.cfg.ps[ph] || '').trim())) {
      toast('BBTN chung cho tổ 3 MBA cần nhập đủ số chế tạo pha A, B và C.', 'warn'); return null;
    }
    if (state.cfg.topology !== 'bank1p' && !String(state.v['meta.serial'] || '').trim()) {
      toast(isMbaType() ? 'Nhập số chế tạo MBA trước khi xuất BBTN.' : 'Nhập số chế tạo (bước Thiết bị) trước khi xuất BBTN.', 'warn'); return null;
    }
    await tagCustomLayout();
    const data = templateData();
    if (!data) {
      const need = !isMbaType() ? (T().report.templateLabel || 'đúng loại thiết bị') : schema.layout === Schema.LAYOUT_3P ? 'mẫu chung 3 pha' : schema.layout === Schema.LAYOUT_110 ? 'mẫu MBA 3 pha 110–220 kV' : 'mẫu theo pha';
      // mở thẳng trang Mẫu & cấu hình và làm nổi nút nạp template (trang này không có trên thanh bên)
      setupGo('config');
      const btn = document.querySelector('#main [data-act="loadDocx"]') || document.querySelector('[data-act="loadDocx"]');
      if (btn) {
        btn.scrollIntoView({ block: 'center', behavior: 'smooth' });
        btn.classList.add('m3d-target'); btn.focus({ preventScroll: true });
        setTimeout(() => btn.classList.remove('m3d-target'), 4000);
      }
      toast(`Chưa có template BBTN ${need} trên máy này. Đã mở trang “Mẫu & cấu hình”: bấm nút “Chọn file template…” (đang viền xanh) và chọn file .docx ${need}, rồi bấm “Xuất BBTN .docx” lại. Lần sau mở trang này bằng cách bấm thanh thông tin biên bản ở đầu trang (Máy biến áp · S/N …).`, 'warn');
      return null;
    }
    const tpl = await DocxTemplate.load(data), R = T().report;
    const std = schema.tables || R.stdTables; // mẫu chung 3 pha: 28 bảng
    const bad = R.check ? R.check(tpl) : [];
    if (bad.length) { toast(`Template ${templateName()} không đúng mẫu BBTN của loại thiết bị này — thiếu ${bad.slice(0, 3).join(', ')}${bad.length > 3 ? '…' : ''}. Nạp lại template ở bước Mẫu & cấu hình.`, 'warn'); return null; }
    if (tpl.tables.length < std - 1) toast(`Cảnh báo: template có ${tpl.tables.length} bảng (mẫu chuẩn ${std}) — vị trí điền có thể lệch`, 'warn');
    // Tài nguyên cần trình duyệt dựng (vd ảnh đồ thị chụp sóng cho phụ lục)
    const assets = Object.assign(TU().reportAssets ? await TU().reportAssets(App) : {}, await AppendixUI.reportAssets(App));
    const { cells, miss } = R.fill(tpl, { state, res, schema, assets });
    // phụ lục PDF đính kèm (vd báo cáo MRCT của TI): ảnh từng trang nối cuối BBTN
    const pdfAppx = window.PdfAppendixUI && !pdfAppxElsewhere() ? await PdfAppendixUI.blocks(App) : [];
    if (pdfAppx.length) tpl.appendBlocks(pdfAppx);
    const v = state.v;
    const name = `BBTN_${R.filePrefix}_${safeName(v['meta.serial'])}_${safeName(v['meta.date'])}.docx`;
    return { tpl, cells, miss, name };
  }


  async function exportXlsx() {
    await Libs.need('XLSX');
    recompute();
    const v = state.v;
    const secTitle = id => { const s = schema.sections.find(x => x.id === id); return s ? `${s.no}. ${s.title}` : id; };
    const head = ['Số chế tạo (máy chính)', 'Ngày TN', 'Lý do', 'Hạng mục', 'Nội dung', 'Vị trí / pha / nấc', 'Giá trị đo', 'Giá trị quy đổi', 'Tham chiếu (xuất xưởng / tiêu chuẩn)', 'Độ lệch', 'Giới hạn', 'Đánh giá', 'Điều/Bảng QĐ 1901', 'Ghi chú', 'Tiêu chuẩn QĐ 1901 dẫn chiếu'];
    const rows = [head].concat(res.findings.map(f => [v['meta.serial'], v['meta.date'], v['meta.reason'], secTitle(f.sec), f.item, f.loc || '', f.meas || '', f.conv || '', f.ref || '', f.dev || '', f.limit || '', ST_TEXT[f.status], f.basis || '', f.note || '', QD.stdOf(f)]));
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [12, 11, 11, 30, 34, 34, 20, 20, 34, 14, 34, 12, 26, 50, 34].map(w => ({ wch: w }));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: head.length - 1 } }) };
    const sum = [['STT', 'Hạng mục', 'Đánh giá', 'Đạt', 'Cần xem xét', 'Không đạt', 'Thiếu dữ liệu', 'Tham khảo']].concat(schema.sections.map(s => {
      const S = res.sec[s.id];
      return [s.no, s.title, S.text || 'Chưa nhập', S.counts.pass, S.counts.warn, S.counts.fail, S.counts.missing, S.counts.info];
    }));
    sum.push([], ['Kết luận gợi ý', T().autoConclusion(res, schema, state)], ['Thiết bị', `${v['meta.site'] || ''} — S/N ${v['meta.serial'] || ''}`], ['File xuất xưởng', fxOn() ? FX.data.fileName : (state.cfg.noFactory ? 'Chưa có số liệu xuất xưởng' : '')]);
    const ws2 = XLSX.utils.aoa_to_sheet(sum);
    ws2['!cols'] = [{ wch: 14 }, { wch: 46 }, { wch: 16 }, { wch: 8 }, { wch: 12 }, { wch: 10 }, { wch: 13 }, { wch: 10 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws2, 'Tổng hợp');
    XLSX.utils.book_append_sheet(wb, ws, 'So sánh chi tiết');
    const name = `SoSanh_${T().report.filePrefix}_${safeName(v['meta.serial'])}_${safeName(v['meta.date'])}.xlsx`;
    XLSX.writeFile(wb, name);
    toast('Đã xuất ' + name);
  }

  // ---------------------------------------------------------------- boot
  async function boot() {
    // ?preview=1: mở được loại thiết bị đang phát triển (EquipmentTypes preview) để thử trên máy phát triển
    if (/[?&]preview=1(&|$)/.test(location.search)) EquipmentTypes.enablePreview(true);
    Records.setRepo(DB);
    States.onRetry('page', () => { renderNav(); renderMain(); }); // nút Thử lại trên khung báo lỗi trang
    // file Excel nạp thêm (test report xuất xưởng, sứ) dùng ngay từ lần đánh giá đầu: chờ thư viện; máy không có file thì bỏ qua
    if (EMB.factory || factoryFiles().length || Object.values(window.TypeUI || {}).some(u => u.hasXlsx && u.hasXlsx(App))) {
      await Libs.need('XLSX').catch(e => console.warn(e.message));
    }
    loadFactoryDefault();
    await tagCustomLayout();
    Object.values(window.TypeUI || {}).forEach(u => { if (u.init) u.init(App); });
    AppendixUI.init(App);
    ImportReportUI.init(App);
    const saved = lsGet(LS_STATE);
    let restored = false;
    if (saved) {
      try { loadState(JSON.parse(saved)); restored = true; } catch (e) { console.warn('saved state invalid', e); }
    }
    if (!restored) { state = null; await newRecord(false, EquipmentTypes.DEFAULT); }
    recompute();
    // biên bản đang nhập dở có số chế tạo: mở thẳng hạng mục đầu; biên bản mới: trình khởi tạo bước ①
    if (restored && String(state.v['meta.serial'] || (state.cfg.ps && state.cfg.ps.A) || '').trim()) setupStep = 'test';
    current = 'home'; // trang chính Thí nghiệm hiện trường; biên bản đang nhập dở: nút Tiếp tục
    renderNav();
    renderMain();
    loadInlineTrend(); // lịch sử đo (bản lưu tạm khi mất mạng; tải lại khi đã đăng nhập)
    EquipProfileUI.boot(); // mở bằng mã QR trên tem (?tb=<id>): vào trang Hồ sơ thiết bị
    if (restored && !new URLSearchParams(location.search).has('code')) Notify.show({ type: 'info', msg: 'Đã mở lại biên bản đang nhập dở trên máy này.' });
    // Đăng nhập / đăng xuất / đổi kết nối → làm mới dữ liệu CSDL đang hiển thị
    document.addEventListener('auth:changed', () => {
      DbUI.reset(); Catalog.reset(); KConf.reset(); CriteriaUI.reset(); StandardsUI.reset(); renderNav(); renderMain();
      loadInlineTrend(); // đã đăng nhập: tải mới; chưa: dùng bản lưu tạm trên máy
      // bảng hệ số quy đổi sứ trong CSDL (admin cấu hình) → dựng lại lựa chọn ở mục 5
      if (DB.user) KConf.load(true);
      // bộ tiêu chí đơn vị (admin cấu hình) → đánh giá lại biên bản đang mở
      if (DB.user) CriteriaUI.load(true);
      if (DB.user) StandardsUI.load(true).then(() => App.render()).catch(e => {
        if (/library_docs|does not exist|schema cache/i.test(e.message || '')) Notify.show({ type: 'error', msg: 'Chưa chạy migration 20261114000700 trên Supabase' });
        else console.warn('Không tải được thư viện tiêu chuẩn:', e);
      });
    });
    DB.connect();
    // phiên đăng nhập có sẵn: quyền (admin…) chỉ biết sau khi tải xong → vẽ lại thanh bên (nhóm Quản trị: Người dùng & phân quyền)
    AuthUI.init().then(() => {
      EquipProfileUI.authReady(); // trang Hồ sơ thiết bị mở từ mã QR: đăng nhập có sẵn đã kiểm xong → tải
      if (!window.DB || !DB.user) return;
      renderNav();
      if (DB.role === 'admin') UsersUI.load(true); // số tài khoản chờ duyệt (load tự vẽ lại thanh bên)
      if (DB.role === 'admin') BackupUI.nag(); // lâu chưa có bản sao lưu thành công → nhắc
      // thư viện tài liệu (tiêu chuẩn, quy trình, mạch nội bộ) cho khung Tài liệu tham khảo của hạng mục:
      // lần mở trang có phiên sẵn không phát auth:changed → tải ở đây; load(false) bỏ qua nếu đã tải
      StandardsUI.load(false).then(() => App.render()).catch(e => console.warn('Không tải được thư viện tài liệu:', e));
    }).catch(e => console.warn(e));

    document.addEventListener('click', onClick);
    $('#main').addEventListener('pointerdown', onRefsPointerDown);
    $('#main').addEventListener('pointermove', onRefsPointerMove);
    $('#main').addEventListener('pointerup', onRefsPointerUp);
    $('#main').addEventListener('pointercancel', onRefsPointerUp);
    $('#main').addEventListener('keydown', onRefsKey);
    $('#main').addEventListener('dblclick', e => { if (e.target.classList && e.target.classList.contains('wf-split')) { refsUi.w = REFS_DEFAULT; applyRefs(); saveRefs(); } });
    $('#main').addEventListener('input', onInput);
    $('#main').addEventListener('change', onInput);
    $('#main').addEventListener('paste', onPaste);
    $('#main').addEventListener('keydown', onKey);
    $('#main').addEventListener('focusin', e => { const k = e.target.dataset && e.target.dataset.k; if (k) editStart = { k, v: state.v[k] }; });
    // Ctrl+S khi soát cạnh PDF: lưu chỉnh sửa vào CSDL (thay vì lưu trang của trình duyệt)
    document.addEventListener('keydown', e => {
      if (!activePdfReview || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 's') return;
      e.preventDefault();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); // ghi ô đang gõ (change) trước khi lưu
      const btn = $('[data-pdfsave]');
      if (btn && !btn.disabled) btn.click(); else toast('Đăng nhập bằng tài khoản có quyền nhập liệu để lưu vào CSDL', 'warn');
    });
    // Ctrl+Z ngoài ô nhập: hoàn tác bước gần nhất của hạng mục đang mở (trong ô nhập giữ hoàn tác gõ chữ của trình duyệt)
    document.addEventListener('keydown', e => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable], dialog[open]')) return;
      if (!schema.sections.some(s => s.id === current) || !EditHistory.count(current)) return;
      e.preventDefault(); undoSection(current);
    });
    $('#fileJson').addEventListener('change', e => readFile(e.target, async f => {
      const obj = JSON.parse(await f.text());
      if (!(await confirmReplace('Mở file ' + f.name, 'Mở file'))) return;
      if (window.FieldSyncUI) FieldSyncUI.capture();
      loadState(obj);
      clearPdfReview();
      // bản sao phiếu hiện trường: mở như biên bản thường, không gửi số cũ trong file đè lên số hiện trường
      if (state.db && state.db.field) { state.db = Object.assign({}, state.db); delete state.db.field; }
      if (obj.files) await AppendixUI.restoreFiles(obj.files);
      recompute(); current = 'general'; renderMain(); persist(); loadInlineTrend(); toast('Đã mở ' + f.name);
    }));
    $('#fileXlsx').addEventListener('change', e => {
      const purpose = xlsxPurpose; xlsxPurpose = null;
      return readFile(e.target, async f => {
        const entry = await addFactoryFile(f.name, await f.arrayBuffer());
        document.dispatchEvent(new CustomEvent('factory:added', { detail: { name: f.name, entry, purpose } }));
      });
    });
    $('#fileDocx').addEventListener('change', e => readFile(e.target, async f => {
      const buf = await f.arrayBuffer();
      const t = await DocxTemplate.load(buf);
      // loại thiết bị khác MBA: kiểm tra đúng mẫu của loại rồi lưu riêng theo loại
      if (!isMbaType()) {
        const bad = T().report.check ? T().report.check(t) : [];
        if (bad.length) { toast(`${f.name} không phải mẫu BBTN ${T().report.templateLabel || 'của loại thiết bị này'} — thiếu ${bad.slice(0, 3).join(', ')}${bad.length > 3 ? '…' : ''}`, true); return; }
        lsSet(tplKey(), JSON.stringify({ name: f.name, b64: abToB64(buf), layout: layoutKey() }));
        state.cfg.template = 'custom';
        recompute(); renderMain(); persist(); toast('Đã nạp template ' + f.name);
        return;
      }
      // template tùy chỉnh: nhận dạng bố cục theo số bảng (mẫu chung 3 pha 28 bảng, MBA 3 pha 110-220 71 bảng, mẫu theo pha 73 bảng)
      const layout = layoutOfTables(t.tables.length);
      const is3P = layout === '3P';
      const is110 = layout === '110';
      if (!is3P && !is110 && t.tables.length < T().report.minTables) toast(`Template có ${t.tables.length} bảng, khác mẫu chuẩn (${T().report.stdTables}) — kiểm tra kỹ file xuất`, 'warn');
      lsSet(LS_TPL, JSON.stringify({ name: f.name, b64: abToB64(buf), layout }));
      state.cfg.template = 'custom';
      state.cfg.layout = is3P || is110 ? layout : '1P';
      state.cfg.topology = Schema.topologyOf(layout);
      if (state.cfg.topology !== 'bank1p') state.cfg.reportScope = 'combined';
      applyFactoryDefaults(state.cfg);
      if (state.cfg.topology === 'bank1p') {
        state.cfg.ps.A = state.cfg.ps.A || state.v['meta.serial'] || '';
        state.v['meta.serial'] = state.cfg.ps.A;
      }
      schema = T().buildSchema(state.cfg); recompute(); renderNav();
      renderMain(); persist(); toast('Đã nạp template ' + f.name + (is3P ? ' (mẫu chung 3 pha)' : is110 ? ' (MBA 3 pha 110–220 kV)' : ''));
    }));
    window.addEventListener('beforeunload', () => lsSet(LS_STATE, JSON.stringify(state)));
  }

  // API cho các trang khác (js/ui/*.js) và phần giao diện riêng của loại thiết bị (TypeUI)
  const App = window.App = {
    get state() { return state; }, get res() { return res; }, get schema() { return schema; }, get FX() { return fxOn(); }, get FXfile() { return FX; }, get type() { return T(); }, EMB,
    get factories() { return FXS; }, addFactoryFile, addFactoryApi, factoryFileB64, factoryBlob, pickXlsx, removeFactory, localFactoryHTML,
    applyTemplate, applyHeadFills, cellLabel, setupGo, templateName, get hasTemplate() { return !!templateData(); }, pickFactory: quiet => pickFactory(quiet),
    useFactory(name) { const e = FXS.find(x => x.name === name); if (e) { setFactory(e); recompute(); renderNav(); renderMain(); persist(); } return e; },
    exportDocx, exportOltcAppendix, exportXlsx, buildBbtn, factoryAvail, toast, esc, download, safeName, persist, confirmReplace, recompute, renderMain, fieldHTML, cfgField, readFile, lsGet, lsSet, abToB64, track,
    loadTrend: () => loadInlineTrend(), stepText,
    // biên bản mới cho một thiết bị của danh mục (Hồ sơ thiết bị): chọn loại, điền sẵn trạm / ngăn / thiết bị ở bước Khởi tạo
    async newRecordFor(code, picks) { await chooseTypeDone(code); Object.assign(state.cfg, picks || {}); renderMain(); persist(); },
    rebuild(schemaChanged) { if (schemaChanged) schema = T().buildSchema(state.cfg); recompute(); renderNav(); renderMain(); persist(); },
    render() { renderNav(); renderMain(); },
    go(id) { current = id; renderNav(); renderMain(); window.scrollTo(0, 0); },
    currentSection() { return current; },
    // mở mục ở bước Nhập số liệu, cuộn tới ô và đặt con trỏ (dùng khi quay lại từ trang Xu hướng)
    focusCell(sec, key) {
      if (typeof Workflow !== 'undefined') Workflow.setStep(sec, 'data');
      App.go(sec);
      const el = document.querySelector(`[data-k="${CSS.escape(key)}"]`);
      if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
    },
    openState(st, db, pdfReview) {
      if (window.FieldSyncUI) FieldSyncUI.capture();
      clearPdfReview();
      loadState(st); state.db = db;
      if (db && db.sessionId) state.sig = FieldTrip.sig(state); else delete state.sig;
      if (pdfReview && pdfReview.blob) activePdfReview = {
        url: URL.createObjectURL(pdfReview.blob),
        fileName: pdfReview.fileName || pdfReview.blob.name || 'BBTN.pdf',
        returnTo: pdfReview.returnTo || 'general',
      };
      recompute(); current = 'general';
      // soát BBTN đã đủ số chế tạo, ngày: mở thẳng hạng mục đầu tiên có số liệu đo; thiếu thì ở Thông tin chung để bổ sung
      if (activePdfReview && String(state.v['meta.serial'] || '').trim() && Common.isoDate(state.v['meta.date'])) {
        const n = readCounts(), first = schema.sections.find(s => n[s.id] > 2);
        if (first) current = first.id;
      }
      renderMain(); persist(); loadInlineTrend();
    },
  };
  boot().catch(err => {
    States.report(err, 'Khởi động', { quiet: true });
    toast('Lỗi khởi động: ' + err.message, true);
    // chưa vẽ được trang nào: khung báo lỗi thay cho vùng trắng (Thử lại = tải lại trang; biên bản đang nhập vẫn lưu trên máy)
    const main = $('#main');
    if (main && !main.children.length) {
      States.onRetry('boot', () => location.reload());
      main.innerHTML = '<section class="panel"><div class="panel-head"><h2>Không khởi động được ứng dụng</h2></div>'
        + States.error('Ứng dụng gặp lỗi khi mở', err, { retry: 'boot', hint: 'Biên bản đang nhập vẫn lưu trên máy này. Bấm Thử lại để tải lại trang.' }) + '</section>';
    }
  });
})();
