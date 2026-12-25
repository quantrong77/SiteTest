// Danh mục Trạm → Ngăn lộ → Thiết bị: cây xổ / thu gọn (thiết bị phụ thuộc xổ dưới máy chính), khung lọc (tìm không dấu, loại,
// trạng thái — js/domain/catalog-tree.js), thêm/sửa/xóa theo vai trò.
// Ô nhập có danh sách gợi ý (giá trị mặc định + giá trị đã có trong CSDL), vẫn gõ tự do được.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => App.esc(s);

  const C = { subs: null, bays: null, eqs: null, classes: null, selSub: '', selBay: '', selEq: '', form: null, loading: false,
    filter: { q: '', cls: '', status: '' }, exp: {} }; // exp: khóa nút → true (xổ) / false (thu gọn) do người dùng bấm

  // Quyền trên danh mục theo vai trò tài khoản (app_users.role): mọi tài khoản đã đăng nhập xem (R);
  // Nhập liệu (editor): thêm (C) và sửa (U); Quản trị (admin): thêm, sửa, xóa (D). Chờ duyệt / Chỉ xem: chỉ xem.
  // CSDL vẫn tự kiểm quyền (RLS) — đây là lớp giao diện.
  const ROLE_TXT = { none: 'Chờ duyệt', viewer: 'Chỉ xem', field: 'Hiện trường', editor: 'Nhập liệu', admin: 'Quản trị' };
  function perm(role = window.DB ? DB.role : 'none', user = !!(window.DB && DB.user)) {
    const edit = user && (role === 'editor' || role === 'admin');
    return { r: user, c: edit, u: edit, d: user && role === 'admin' };
  }
  function permText(P) {
    const can = [P.r && 'xem', P.c && 'thêm', P.u && 'sửa', P.d && 'xóa'].filter(Boolean);
    return `Vai trò ${ROLE_TXT[DB.role] || DB.role}: ${can.join(', ')}`
      + (P.d ? '' : P.c ? ' (xóa cần vai trò Quản trị)' : ' (thêm / sửa cần vai trò Nhập liệu; xóa cần Quản trị)');
  }
  const uniq = arr => [...new Set(arr.filter(x => x !== null && x !== undefined && String(x).trim() !== '').map(String))];
  const from = (list, k) => () => (list() || []).map(r => r[k]);
  const STATUS_EQ = [['in_service', 'Đang vận hành'], ['spare', 'Dự phòng'], ['retired', 'Đã thanh lý']];
  const STATUS_BAY = [['in_service', 'Đang vận hành'], ['construction', 'Đang xây dựng'], ['retired', 'Ngừng sử dụng']];

  // type: text | number | date | textarea | select ; list: gợi ý mặc định ; dyn: gợi ý từ dữ liệu đã có
  const FORMS = {
    substations: {
      title: 'Trạm biến áp', fields: [
        { k: 'name', label: 'Tên trạm *', req: true, dyn: from(() => C.subs, 'name'), list: ['TBA 500kV ', 'TBA 220kV '] },
        { k: 'code', label: 'Mã trạm', dyn: from(() => C.subs, 'code') },
        { k: 'voltage_kv', label: 'Cấp điện áp cao nhất (kV)', type: 'number', list: [500, 220, 110] },
        { k: 'owner_unit', label: 'Đơn vị quản lý', list: ['Công ty Truyền tải điện 1', 'Công ty Truyền tải điện 2', 'Công ty Truyền tải điện 3', 'Công ty Truyền tải điện 4'], dyn: from(() => C.subs, 'owner_unit') },
        { k: 'region', label: 'Truyền tải điện khu vực', dyn: from(() => C.subs, 'region') },
        { k: 'address', label: 'Địa chỉ', dyn: from(() => C.subs, 'address') },
        { k: 'commissioned_on', label: 'Ngày đóng điện', type: 'date' },
        { k: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    },
    bays: {
      title: 'Ngăn lộ', fields: [
        { k: 'substation_id', label: 'Thuộc trạm *', type: 'select', req: true, options: () => (C.subs || []).map(s => [s.id, s.name]) },
        { k: 'code', label: 'Tên/mã vận hành *', req: true, list: ['AT1', 'AT2', 'T1', 'T2', 'KH1', 'TBK1'], dyn: from(() => C.bays, 'code') },
        { k: 'name', label: 'Tên đầy đủ', dyn: from(() => C.bays, 'name') },
        { k: 'bay_type', label: 'Loại ngăn', list: ['MBA', 'Đường dây', 'Kháng điện', 'Tụ bù dọc', 'Tụ bù ngang', 'Phân đoạn thanh cái', 'Liên lạc thanh cái', 'Máy cắt vòng', 'Tự dùng', 'TU thanh cái'], dyn: from(() => C.bays, 'bay_type') },
        { k: 'voltage_kv', label: 'Cấp điện áp (kV)', type: 'number', list: [500, 220, 110, 35, 22] },
        { k: 'status', label: 'Trạng thái', type: 'select', options: () => STATUS_BAY },
        { k: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    },
    equipment: {
      title: 'Thiết bị', fields: [
        { k: 'bay_id', label: 'Thuộc ngăn lộ *', type: 'select', req: true, options: () => (C.bays || []).map(b => [b.id, `${b.substation_name} · ${b.code}${b.name ? ' – ' + b.name : ''}`]) },
        { k: 'class_code', label: 'Loại thiết bị *', type: 'select', req: true, options: () => (C.classes || []).map(c => [c.code, `${c.code} – ${c.name_vi}`]) },
        { k: 'parent_id', label: 'Thiết bị phụ thuộc (sứ, OLTC, BCT…)', type: 'select', options: () => [['', '— thiết bị chính —']].concat(eqOfBay(C.form && C.form.data.bay_id).filter(e => !e.parent_id && e.id !== (C.form && C.form.id)).map(e => [e.id, `${e.class_code} · ${e.serial_no}${e.name ? ' – ' + e.name : ''}`])) },
        { k: 'serial_no', label: 'Số chế tạo *', req: true },
        { k: 'name', label: 'Tên / ký hiệu vận hành', dyn: () => bayNameHints().concat(formBayEqs().map(r => r.name)) },
        { k: 'phase', label: 'Pha', list: ['A', 'B', 'C', 'ABC', 'N'] },
        { k: 'position', label: 'Vị trí lắp đặt / đầu sứ', list: ['1.1', '2.1', '2', '3.1', '3.2'], dyn: () => formBayEqs().map(r => r.position) },
        { k: 'manufacturer', label: 'Hãng sản xuất', list: ['ABB', 'Hitachi Energy', 'Siemens Energy', 'GE Vernova', 'Changzhou Dongzhi Transformer', 'TBEA', 'Hyosung', 'HICO', 'EEMC – Đông Anh', 'Toshiba'], dyn: from(() => C.eqs, 'manufacturer') },
        { k: 'model', label: 'Kiểu loại', dyn: from(() => C.eqs, 'model') },
        { k: 'voltage_kv', label: 'Điện áp định mức (kV)', type: 'number', list: [500, 220, 110, 35, 22] },
        { k: 'year_made', label: 'Năm sản xuất', type: 'number' },
        { k: 'commissioned_on', label: 'Ngày đóng điện', type: 'date' },
        { k: 'status', label: 'Trạng thái', type: 'select', options: () => STATUS_EQ },
        { k: 'notes', label: 'Ghi chú', type: 'textarea' },
      ],
    },
  };

  const eqOfBay = bayId => (C.eqs || []).filter(e => e.bay_id === bayId);
  // form thiết bị: gợi ý tên / vị trí chỉ theo thiết bị của ngăn đang chọn (không lẫn thiết bị trạm, ngăn khác)
  const formBay = () => (C.bays || []).find(b => b.id === (C.form && C.form.data.bay_id)) || null;
  const formBayEqs = () => { const b = formBay(); return b ? eqOfBay(b.id) : []; };
  const bayNameHints = () => { const b = formBay(); return b && b.code ? ['A', 'B', 'C'].map(p => `${b.code} pha ${p}`) : []; };

  async function load(force) {
    if (C.loading || (!force && C.subs)) return;
    C.loading = true; C.error = null;
    try {
      [C.subs, C.bays, C.eqs, C.classes, C.groups] = await Promise.all([DB.listSubstations(), DB.listBays(), DB.listEquipment(), DB.listClasses(),
        DB.listGroups ? DB.listGroups().catch(() => []) : []]);
      if (C.selSub && !C.subs.some(s => s.id === C.selSub)) C.selSub = '';
      if (!C.selSub && C.subs.length) C.selSub = C.subs[0].id;
      if (C.selBay && !C.bays.some(b => b.id === C.selBay)) C.selBay = '';
    } catch (e) {
      // đã có danh mục (tải lại lỗi): giữ bản đang xem, báo bằng thông báo; chưa có: trang hiện lỗi + Thử lại (không hiện “Chưa có trạm”)
      if (C.subs) App.toast('Lỗi tải lại danh mục: ' + e.message, true);
      else { C.error = e; C.subs = []; C.bays = C.bays || []; C.eqs = C.eqs || []; C.classes = C.classes || []; }
    }
    finally { C.loading = false; }
  }

  // ------------------------------------------------------------------ render
  function render() {
    let h = `<div class="panel-head ph"><span class="secno">≡</span><div class="ph-title"><h2>Danh mục Trạm – Ngăn lộ – Thiết bị</h2><span class="en">Substation · Bay · Equipment</span></div></div>`;
    if (!DB.user) return `<section class="panel">${h}${States.empty('Đăng nhập CSDL để quản lý danh mục.', { label: 'Đăng nhập CSDL', nav: 'db' })}</section>`;
    h += `<div class="hint-text cat-perm" data-cat-perm>${esc(permText(perm()))}</div>`;
    if (window.FieldSheetUI) h += FieldSheetUI.catalogButtonHTML(); // danh mục cho phiếu hiện trường (Google Sheet)
    const w = treeW();
    h += `<div class="cat-wrap"${w ? ` data-sv="--cat-tree-w:${w}px"` : ''}><div class="cat-tree-box">${filterHTML()}<div id="catCols">${colsHTML()}</div></div>`
      + `<div class="cat-split" role="separator" aria-orientation="vertical" aria-label="Kéo để chỉnh bề rộng cột danh mục (nhấp đúp: về mặc định)" title="Kéo để chỉnh bề rộng · nhấp đúp: về mặc định" tabindex="0" aria-valuemin="${W_MIN}"${w ? ` aria-valuenow="${w}"` : ''}></div>`
      + `<div id="catForm" class="cat-form">${formHTML()}</div></div>`;
    return `<section class="panel">${h}</section>`;
  }

  // Khung lọc: ô tìm kiếm (không dấu; nhiều từ — mọi từ phải có trong trạm › ngăn › thiết bị), loại thiết bị, trạng thái
  function filterHTML() {
    const F = C.filter, P = perm();
    const stOpts = STATUS_EQ.map(([v, t]) => `<option value="${v}" ${v === F.status ? 'selected' : ''}>${t}</option>`).join('');
    return `<div class="cat-filter" role="search">
      <input type="search" id="catQ" data-catf="q" value="${esc(F.q)}" placeholder="Tìm trạm, ngăn lộ, thiết bị, số chế tạo… (không cần dấu)" aria-label="Tìm trong danh mục" autocomplete="off">
      <select data-catf="cls" id="catCls" aria-label="Lọc theo loại thiết bị">${clsOptsHTML()}</select>
      <select data-catf="status" aria-label="Lọc theo trạng thái thiết bị"><option value="">Mọi trạng thái</option>${stOpts}</select>
      <div class="cat-filter-acts"><button type="button" class="btn small cat-togall" data-cat="togAll" id="catTogAll" aria-label="Mở hết" title="Mở hết">${TOGALL_SVG}</button>
      <button type="button" class="btn small cat-icbtn" data-cat="clearF" id="catClear" aria-label="Bỏ lọc" title="Bỏ lọc" ${F.q || F.cls || F.status ? '' : 'hidden'}>${CLEAR_SVG}</button>
      ${P.c ? '<button type="button" class="btn small primary" data-cat="add" data-type="substations">+ Trạm</button>' : ''}</div>
      <div class="cat-count" id="catCount" aria-live="polite"></div></div>`;
  }

  // Danh sách loại thiết bị để lọc: loại trong CSDL (equipment_classes) + loại đang có ở thiết bị mà bảng loại thiếu;
  // chia nhóm thiết bị chính / thiết bị phụ thuộc, kèm số thiết bị mỗi loại; loại chưa có thiết bị xếp sau, vẫn chọn được
  function clsOptsHTML() {
    const cur = C.filter.cls, n = {};
    (C.eqs || []).forEach(e => { n[e.class_code] = (n[e.class_code] || 0) + 1; });
    const list = (C.classes || []).map(c => ({ code: c.code, name: c.name_vi || '', comp: !!c.is_component }));
    Object.keys(n).filter(code => !list.some(c => c.code === code)).forEach(code => {
      const e = (C.eqs || []).find(x => x.class_code === code);
      list.push({ code, name: (e && e.class_name) || '', comp: !!(e && e.parent_id) });
    });
    const opt = c => `<option value="${esc(c.code)}" ${c.code === cur ? 'selected' : ''}>${esc(c.code)}${c.name ? ` – ${esc(c.name)}` : ''} (${n[c.code] || 0})</option>`;
    const sort = arr => arr.sort((a, b) => (n[b.code] ? 1 : 0) - (n[a.code] ? 1 : 0) || a.code.localeCompare(b.code));
    const grp = (lbl, arr) => (arr.length ? `<optgroup label="${lbl}">${sort(arr).map(opt).join('')}</optgroup>` : '');
    if (!list.length) return `<option value="">${C.subs ? 'Mọi loại thiết bị' : 'Đang tải loại thiết bị…'}</option>`;
    return '<option value="">Mọi loại thiết bị</option>' + grp('Thiết bị chính', list.filter(c => !c.comp)) + grp('Thiết bị phụ thuộc (sứ, OLTC, BCT…)', list.filter(c => c.comp));
  }
  // bỏ lọc: biểu tượng phễu gạch chéo
  const CLEAR_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3h11l-4.2 5v4.5l-2.6 1.3V8z"/><path d="M11 10.5l3 3M14 10.5l-3 3"/></svg>';
  // một nút biểu tượng: còn nhánh đang thu → mở hết (mũi tên tỏa ra); đã mở hết → thu gọn hết (mũi tên chụm vào)
  const TOGALL_SVG = '<svg viewBox="0 0 16 16" aria-hidden="true"><g class="ic-exp"><path d="M4.5 6 8 2.5 11.5 6M4.5 10 8 13.5 11.5 10"/></g>'
    + '<g class="ic-col"><path d="M4.5 2.5 8 6 11.5 2.5M4.5 13.5 8 10 11.5 13.5"/></g></svg>';
  function syncTogAll() {
    const bt = $('#catTogAll');
    if (!bt) return;
    const keys = allKeys(), open = keys.length > 0 && keys.every(isOpen), lbl = open ? 'Thu gọn hết' : 'Mở hết';
    bt.classList.toggle('is-open', open); bt.disabled = !keys.length;
    bt.setAttribute('aria-label', lbl); bt.title = lbl;
  }
  let tree = null;
  // nút đang mở: người dùng bấm (C.exp) → ưu tiên; không thì mở theo bộ lọc (nhánh có kết quả) và theo mục đang chọn
  function isOpen(k) {
    if (k in C.exp) return C.exp[k];
    if (tree && tree.auto.has(k)) return true;
    const sel = new Set([C.selSub && `sub:${C.selSub}`, C.selBay && `bay:${C.selBay}`]);
    const eq = C.selEq && (C.eqs || []).find(e => e.id === C.selEq);
    if (eq && eq.parent_id) sel.add(`eq:${eq.parent_id}`);
    return sel.has(k);
  }
  function colsHTML() {
    if (!C.subs) return States.loading('Đang tải danh mục…');
    if (C.error) return States.error('Không tải được danh mục thiết bị', C.error, { retry: 'catalog' });
    const P = perm();
    tree = CatalogTree.build({ subs: C.subs, bays: C.bays, eqs: C.eqs }, C.filter);
    const cnt = tree.counts;
    setTimeout(() => {
      syncTogAll();
      const cs = $('#catCls'), html = clsOptsHTML();
      if (cs && cs.dataset.html !== html) { cs.innerHTML = html; cs.dataset.html = html; cs.value = C.filter.cls; } const cl = $('#catClear'); if (cl) cl.hidden = !tree.active; const el = $('#catCount'); if (el) el.textContent = `${tree.active ? 'Kết quả lọc: ' : ''}${cnt.subs} trạm · ${cnt.bays} ngăn lộ · ${cnt.eqs} thiết bị`; });
    if (!tree.nodes.length) {
      return tree.active ? States.empty('Không có mục nào khớp bộ lọc.', { label: 'Bỏ lọc', attrs: 'data-cat="clearF"' })
        : P.c ? States.empty('Chưa có trạm nào trong danh mục.', { label: '+ Trạm', attrs: 'data-cat="add" data-type="substations"' })
          : States.empty('Chưa có trạm nào trong danh mục. Nhờ người có quyền Nhập liệu thêm trạm.');
    }
    const typeOf = { sub: 'substations', bay: 'bays', eq: 'equipment' };
    const row = (n, depth) => {
      const r = n.row, kids = n.kids || [], open = kids.length > 0 && isOpen(n.key);
      const active = (n.type === 'sub' && C.selSub === r.id && !C.selBay && C.form && C.form.type === 'substations')
        || (n.type === 'bay' && C.selBay === r.id && C.form && C.form.type === 'bays') || (n.type === 'eq' && C.selEq === r.id);
      let title, sub, acts = '';
      if (n.type === 'sub') {
        title = r.name; sub = n.virtual ? `${kids.length} thiết bị` : `${r.voltage_kv ? r.voltage_kv + ' kV · ' : ''}${r.n_bays ?? kids.length} ngăn`;
        if (P.c && !n.virtual) acts = `<button type="button" class="btn small" data-cat="add" data-type="bays" data-sub="${esc(r.id)}" title="Thêm ngăn lộ vào trạm ${esc(r.name)}">+ Ngăn</button>`;
        // in tem mã QR cho mọi thiết bị của trạm (mọi tài khoản xem được danh mục)
        if (!n.virtual) acts += `<button type="button" class="btn small" data-eqp="labels" data-sub="${esc(r.id)}" title="In tem mã QR cho thiết bị của trạm ${esc(title)}">Tem QR</button>`;
      } else if (n.type === 'bay') {
        title = r.code + (r.name ? ' – ' + r.name : ''); sub = [r.bay_type, r.voltage_kv && `${r.voltage_kv} kV`, `${r.n_equipment ?? kids.length} TB`].filter(Boolean).join(' · ');
        if (P.c) acts = `<button type="button" class="btn small" data-cat="add" data-type="equipment" data-bay="${esc(r.id)}">+ Thiết bị</button>`
          + `<button type="button" class="btn small" data-cat="bayset" data-bay="${esc(r.id)}" title="Tạo nhiều thiết bị của ngăn một lần theo cấu trúc gợi ý (vd ngăn kháng KH505: KH505, MC K505, DCL K505-6, CSKH505, KT505)">+ Bộ thiết bị</button>`;
        // in tem mã QR cho mọi thiết bị của ngăn (mọi tài khoản xem được danh mục)
        if (!n.virtual) acts += `<button type="button" class="btn small" data-eqp="labels" data-bay="${esc(r.id)}" title="In tem mã QR cho thiết bị của ngăn ${esc(title)}">Tem QR</button>`;
      } else {
        title = `${r.class_code} · ${r.serial_no}`;
        sub = [r.name, r.position, r.phase && 'pha ' + r.phase, r.n_sessions ? r.n_sessions + ' lần TN' : (r.parent_id ? '' : '0 lần TN'), kids.length && `${kids.length} thiết bị phụ thuộc`].filter(Boolean).join(' · ');
      }
      const tog = kids.length
        ? `<button type="button" class="cat-tog" data-cat="tog" data-key="${esc(n.key)}" aria-expanded="${open}" aria-label="${open ? 'Thu gọn' : 'Xổ'} ${esc(title)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`
        : '<span class="cat-tog-sp" aria-hidden="true"></span>';
      const sel = n.virtual ? `<span class="cat-node-lbl"><span class="t">${esc(title)}</span><span class="s">${esc(sub)}</span></span>`
        : `<button type="button" class="cat-node-lbl" data-cat="select" data-type="${typeOf[n.type]}" data-id="${esc(r.id)}"><span class="t">${esc(title)}</span><span class="s">${esc(sub)}</span></button>`;
      let h = `<li role="treeitem" aria-level="${depth + 1}"${kids.length ? ` aria-expanded="${open}"` : ''}><div class="cat-node cat-${n.type}${active ? ' active' : ''}${n.hit ? ' hit' : ''}" data-sv="--d:${depth}">${tog}${sel}${acts ? `<span class="cat-node-acts">${acts}</span>` : ''}</div>`;
      if (open) h += `<ul role="group">${kids.map(k => row(k, depth + 1)).join('')}</ul>`;
      return h + '</li>';
    };
    return `<ul class="cat-tree" role="tree" aria-label="Danh mục trạm, ngăn lộ, thiết bị">${tree.nodes.map(n => row(n, 0)).join('')}</ul>`;
  }
  function allKeys() {
    const out = [];
    const walk = ns => ns.forEach(n => { if (n.kids && n.kids.length) { out.push(n.key); walk(n.kids); } });
    walk((tree || CatalogTree.build({ subs: C.subs, bays: C.bays, eqs: C.eqs }, C.filter)).nodes);
    return out;
  }

  // ---- Bộ thiết bị của ngăn: nhiều dòng (loại, tên vận hành, pha, số chế tạo, hãng, kiểu) tạo một lần
  const BS_COLS = [['name', 'Tên vận hành'], ['phase', 'Pha'], ['serial_no', 'Số chế tạo *'], ['manufacturer', 'Hãng sản xuất'], ['model', 'Kiểu loại']];
  const classOpts = cur => (C.classes || []).filter(c => !c.is_component).map(c => `<option value="${esc(c.code)}" ${c.code === cur ? 'selected' : ''}>${esc(c.code)} – ${esc(c.name_vi)}</option>`).join('');
  function baysetHTML(F) {
    const bay = (C.bays || []).find(b => b.id === F.bayId) || {};
    const have = eqOfBay(F.bayId).filter(e => !e.parent_id);
    let h = `<h3>Bộ thiết bị của ngăn ${esc(bay.code || '')}${bay.name ? ` – ${esc(bay.name)}` : ''}</h3>`
      + '<p class="hint-text">Gợi ý theo loại ngăn và tên vận hành — sửa, thêm, bỏ dòng tùy thực tế. Nhập số chế tạo cho từng máy; dòng để trống số chế tạo sẽ bỏ qua. '
      + 'Thiết bị 1 pha rời (kháng, chống sét, TI, TU…): bấm <b>×3 pha</b> để tách thành 3 máy A, B, C.</p>';
    if (have.length) h += `<div class="hint-text">Ngăn đã có: ${have.map(e => `${esc(e.class_code)} ${esc(e.name || '')} (${esc(e.serial_no)}${e.phase ? ` · pha ${esc(e.phase)}` : ''})`).join('; ')}.</div>`;
    h += '<div class="grid-wrap"><table class="ftable bs-table"><thead><tr><th>Loại thiết bị</th>' + BS_COLS.map(([, t]) => `<th>${t}</th>`).join('') + '<th></th></tr></thead><tbody>';
    h += F.rows.map((r, i) => `<tr><td><select data-bs="${i}.class_code" aria-label="Loại thiết bị dòng ${i + 1}">${classOpts(r.class_code)}</select>${r.note ? `<div class="note">${esc(r.note)}</div>` : ''}</td>`
      + BS_COLS.map(([k, t]) => `<td><input data-bs="${i}.${k}" value="${esc(r[k] || '')}" aria-label="${esc(t.replace(' *', ''))} dòng ${i + 1}" autocomplete="off"${k === 'phase' ? ' list="dl_bsPhase" class="bs-phase"' : ''}></td>`).join('')
      + `<td><div class="row-actions flush">${r.phase ? '' : `<button type="button" class="btn small" data-cat="bsSplit" data-i="${i}" title="Tách thành 3 máy 1 pha A, B, C">×3 pha</button>`}`
      + `<button type="button" class="btn small" data-cat="bsDel" data-i="${i}" aria-label="Bỏ dòng ${i + 1}">${Icons.svg('x')}</button></div></td></tr>`).join('');
    h += '</tbody></table></div><datalist id="dl_bsPhase"><option value="A"><option value="B"><option value="C"><option value="ABC"><option value="N"></datalist>';
    h += `<div class="row-actions"><button type="button" class="btn small" data-cat="bsAdd">+ Dòng</button></div>`
      + `<div class="row-actions"><button class="btn primary" data-cat="bsSave">Tạo các thiết bị</button><button class="btn" data-cat="cancel">Hủy</button></div>`;
    return h;
  }
  // đọc ô nhập của bảng bộ thiết bị vào C.form.rows (trước mọi thao tác thêm / tách / bỏ dòng)
  function readBayset() {
    document.querySelectorAll('[data-bs]').forEach(el => {
      const [i, k] = el.dataset.bs.split('.');
      if (C.form.rows[+i]) C.form.rows[+i][k] = el.value.trim();
    });
  }
  async function saveBayset() {
    readBayset();
    const F = C.form, bay = (C.bays || []).find(b => b.id === F.bayId);
    if (!bay) throw new Error('Không tìm thấy ngăn lộ');
    const rows = F.rows.filter(r => r.serial_no);
    if (!rows.length) throw new Error('Chưa nhập số chế tạo cho thiết bị nào');
    rows.forEach((r, i) => {
      if (!r.class_code) throw new Error(`Dòng ${r.name || i + 1}: chưa chọn loại thiết bị`);
      const dup = (C.eqs || []).find(x => x.class_code === r.class_code && Common.sameSerial(x.serial_no, r.serial_no));
      if (dup) throw new Error(`Số chế tạo “${r.serial_no}” (${r.class_code} ${r.name || ''}) trùng thiết bị đã có${dup.bay_code ? ` ở ngăn ${dup.bay_code}` : ' (chưa gắn ngăn)'} — sửa lại hoặc bỏ dòng.`);
      const twin = rows.find((x, j) => j < i && x.class_code === r.class_code && Common.sameSerial(x.serial_no, r.serial_no));
      if (twin) throw new Error(`Số chế tạo “${r.serial_no}” nhập trùng ở hai dòng (${r.class_code})`);
    });
    let n = 0;
    for (const r of rows) {
      const payload = { bay_id: bay.id, class_code: r.class_code, serial_no: r.serial_no, status: 'in_service' };
      ['name', 'phase', 'manufacturer', 'model'].forEach(k => { if (r[k]) payload[k] = r[k]; });
      if (bay.voltage_kv) payload.voltage_kv = bay.voltage_kv;
      await DB.crud('insert', 'equipment', payload);
      n++;
    }
    const skipped = F.rows.length - rows.length;
    App.toast(`Đã tạo ${n} thiết bị trong ngăn ${bay.code}${skipped ? ` · bỏ qua ${skipped} dòng chưa có số chế tạo` : ''}`);
    C.form = null;
    await load(true);
  }

  function formHTML() {
    const F = C.form;
    if (!F) return '<div class="hint-text">Chọn một mục để xem/sửa, hoặc bấm “+” để thêm mới.</div>';
    if (F.type === 'bayset') return baysetHTML(F);
    const P = perm(), def = FORMS[F.type], edit = F.id ? P.u : P.c;
    let h = `<h3>${F.id ? 'Sửa' : 'Thêm'} ${def.title.toLowerCase()}</h3><form id="catFormEl" class="fields" autocomplete="off">`;
    def.fields.forEach(f => {
      const v = F.data[f.k] ?? '';
      const id = `cf_${f.k}`;
      let ctrl;
      if (f.type === 'select') {
        ctrl = `<select id="${id}" name="${f.k}" ${edit ? '' : 'disabled'}>${(() => { const o = f.options(); return f.req || o.some(x => x[0] === '') ? o : [['', '']].concat(o); })().filter((o, i, a) => a.findIndex(x => x[0] === o[0]) === i)
          .map(([val, t]) => `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
      } else if (f.type === 'textarea') {
        ctrl = `<textarea id="${id}" name="${f.k}" ${edit ? '' : 'readonly'}>${esc(v)}</textarea>`;
      } else {
        const opts = uniq((f.list || []).concat(f.dyn ? f.dyn() : []));
        const dl = opts.length ? `<datalist id="dl_${id}">${opts.map(o => `<option value="${esc(o)}">`).join('')}</datalist>` : '';
        ctrl = `<input id="${id}" name="${f.k}" type="${f.type === 'date' ? 'date' : 'text'}" ${f.type === 'number' ? 'inputmode="decimal"' : ''} value="${esc(v)}"
          ${opts.length ? `list="dl_${id}"` : ''} ${edit ? '' : 'readonly'} ${f.req ? 'required' : ''}>${dl}`;
      }
      h += `<div class="field ${f.type === 'textarea' ? 'wide' : ''}"><label for="${id}">${esc(f.label)}</label>${ctrl}</div>`;
    });
    h += '</form>';
    if (F.type === 'equipment' && F.id) {
      const e = (C.eqs || []).find(x => x.id === F.id);
      if (e) h += `<div class="callout">${esc(e.class_name || '')} · ${e.n_sessions} lần thí nghiệm trong CSDL${Object.keys(e.rated || {}).length ? ` · Thông số: ${esc(Object.entries(e.rated).filter(([, x]) => x !== null && x !== '').map(([k, x]) => `${k}=${x}`).join('; '))}` : ''}
        <div class="row-actions"><button class="btn small" data-act="dbTrendOf" data-eq="${e.parent_id || e.id}">Xem xu hướng</button>`
        + `<button type="button" class="btn small" data-eqp="open" data-id="${esc(e.parent_id || e.id)}">Hồ sơ thiết bị</button>`
        + `<button type="button" class="btn small" data-eqp="labels" data-eq="${esc(e.parent_id || e.id)}" data-bay="${esc(e.bay_id || '')}" data-sub="${esc(e.substation_id || '')}">In tem QR</button></div></div>`;
      // thiết bị tạo trước, chưa có số chế tạo: chọn lại kết cấu 3 pha chung / tổ 3 máy một pha
      const pl = e && EquipmentSpecs.tempPhasePlan(e, C.eqs);
      if (pl && edit) {
        const merge = pl.kind === 'merge';
        h += `<div class="callout">Kết cấu: <b>${merge ? 'tổ 3 máy một pha (A, B, C)' : 'một máy 3 pha chung'}</b> — thiết bị tạo trước, chưa có số chế tạo.`
          + (pl.blocked ? ` ${esc(pl.blocked)}`
            : merge && !P.d ? ' Gộp thành một máy 3 pha chung cần vai trò Quản trị (xóa máy pha B, C).'
              : `<div class="row-actions"><button class="btn small" data-cat="${merge ? 'phMerge' : 'phSplit'}">${merge ? 'Gộp thành một máy 3 pha chung' : 'Tách thành tổ 3 máy một pha'}</button></div>`)
          + '</div>';
      }
    }
    if (edit || (F.id && P.d)) {
      h += `<div class="row-actions">${edit ? `<button class="btn primary" data-cat="save">${F.id ? 'Lưu thay đổi' : 'Thêm mới'}</button>
        <button class="btn" data-cat="cancel">Hủy</button>` : ''}${F.id && P.d ? '<button class="btn danger" data-cat="delete">Xóa</button>' : ''}</div>`;
    }
    return h;
  }

  function refresh() {
    const c = $('#catCols'); if (c) c.innerHTML = colsHTML();
    const f = $('#catForm'); if (f) f.innerHTML = formHTML();
  }

  function readForm() {
    const def = FORMS[C.form.type], out = {};
    for (const f of def.fields) {
      let v = $(`#cf_${f.k}`).value.trim();
      if (f.req && !v) throw new Error(`Chưa nhập “${f.label.replace(' *', '')}”`);
      if (f.type === 'number') {
        if (v === '') v = null;
        else { const n = Number(v.replace(',', '.')); if (!Number.isFinite(n)) throw new Error(`“${f.label}” phải là số`); v = n; }
      } else if (v === '') v = null;
      out[f.k] = v;
    }
    return out;
  }

  // ------------------------------------------------------------------ hành động
  async function onClick(e) {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    const act = b.dataset.cat, type = b.dataset.type;
    // chặn thao tác ngoài quyền (nút đã ẩn; phòng trường hợp vai trò đổi khi trang đang mở)
    const P = perm();
    const need = { add: 'c', bayset: 'c', bsSave: 'c', delete: 'd', phMerge: 'd', phSplit: 'c', save: C.form && C.form.id ? 'u' : 'c' }[act];
    if (need && !P[need]) { App.toast(`Vai trò ${ROLE_TXT[DB.role] || DB.role} không được ${{ c: 'thêm', u: 'sửa', d: 'xóa' }[need]} mục trong danh mục.`, 'warn'); return; }
    try {
      if (act === 'select') {
        const list = type === 'substations' ? C.subs : type === 'bays' ? C.bays : C.eqs;
        const row = list.find(x => x.id === b.dataset.id);
        if (type === 'substations') { C.selSub = row.id; C.selBay = ''; C.selEq = ''; }
        if (type === 'bays') { C.selSub = row.substation_id; C.selBay = row.id; C.selEq = ''; }
        if (type === 'equipment') { C.selEq = row.id; if (row.bay_id) { C.selBay = row.bay_id; C.selSub = row.substation_id || ((C.bays || []).find(x => x.id === row.bay_id) || {}).substation_id || C.selSub; } }
        C.form = { type, id: row.id, data: Object.assign({}, row) };
      } else if (act === 'tog') {
        const k = b.dataset.key; C.exp[k] = !isOpen(k);
        const c = $('#catCols'); if (c) c.innerHTML = colsHTML();
        const nb = c && c.querySelector(`[data-cat="tog"][data-key="${CSS.escape(k)}"]`); if (nb) nb.focus();
        return;
      } else if (act === 'togAll') {
        const keys = allKeys(), open = !(keys.length && keys.every(isOpen));
        keys.forEach(k => { C.exp[k] = open; });
        const c = $('#catCols'); if (c) c.innerHTML = colsHTML();
        return;
      } else if (act === 'clearF') {
        C.filter = { q: '', cls: '', status: '' }; C.exp = {};
        App.renderMain();
        return;
      } else if (act === 'add') {
        if (b.dataset.sub) { C.selSub = b.dataset.sub; C.selBay = ''; C.exp[`sub:${b.dataset.sub}`] = true; }
        if (b.dataset.bay) { const bay = (C.bays || []).find(x => x.id === b.dataset.bay); C.selBay = b.dataset.bay; if (bay) C.selSub = bay.substation_id; C.exp[`bay:${b.dataset.bay}`] = true; }
        const data = type === 'bays' ? { substation_id: C.selSub, status: 'in_service' }
          : type === 'equipment' ? { bay_id: C.selBay, class_code: App.type ? App.type.classCode : EquipmentTypes.classOf(), status: 'in_service' } : {};
        C.form = { type, id: null, data };
      } else if (act === 'bayset') {
        if (b.dataset.bay) { C.selBay = b.dataset.bay; const x = (C.bays || []).find(y => y.id === C.selBay); if (x) C.selSub = x.substation_id; }
        const bay = (C.bays || []).find(x => x.id === C.selBay);
        C.form = { type: 'bayset', bayId: C.selBay, rows: EquipmentSpecs.bayTemplate(bay, eqOfBay(C.selBay)) };
      } else if (act === 'bsAdd' || act === 'bsDel' || act === 'bsSplit') {
        readBayset();
        const i = +b.dataset.i, rows = C.form.rows;
        if (act === 'bsAdd') rows.push({ class_code: (rows[rows.length - 1] || {}).class_code || 'MC', name: '', note: '', phase: '', serial_no: '', manufacturer: '', model: '' });
        if (act === 'bsDel') rows.splice(i, 1);
        if (act === 'bsSplit') rows.splice(i, 1, ...EquipmentSpecs.splitPhases(rows[i]));
      } else if (act === 'bsSave') {
        await saveBayset();
      } else if (act === 'cancel') {
        C.form = null;
      } else if (act === 'save') {
        const data = readForm();
        if (C.form.type === 'equipment' && C.form.id && data.parent_id === C.form.id) throw new Error('Thiết bị không thể thuộc chính nó');
        if (C.form.type === 'equipment') {
          // trùng số chế tạo cùng loại (không phân biệt khoảng trắng / hoa thường): không cho tạo / đổi
          if (typeof data.serial_no === 'string') data.serial_no = data.serial_no.trim();
          const dup = (C.eqs || []).find(x => x.id !== C.form.id && x.class_code === data.class_code && Common.sameSerial(x.serial_no, data.serial_no));
          if (dup) {
            const where = dup.bay_code ? `${dup.substation_name || ''} · ngăn ${dup.bay_code}` : 'chưa gắn ngăn';
            throw new Error(`Số chế tạo “${data.serial_no}” trùng thiết bị ${dup.class_code} · ${dup.serial_no} đã có (${where}). Chọn thiết bị đó để sửa hoặc gán ngăn, không tạo mới.`);
          }
        }
        const saved = C.form.id ? (await DB.crud('update', C.form.type, data, C.form.id))[0] : await DB.crud('insert', C.form.type, data);
        App.toast(C.form.id ? 'Đã lưu thay đổi' : 'Đã thêm mới');
        await load(true);
        if (C.form.type === 'substations') C.selSub = saved.id;
        if (C.form.type === 'bays') { C.selSub = saved.substation_id; C.selBay = saved.id; }
        if (C.form.type === 'equipment') { const r = C.eqs.find(x => x.id === saved.id); if (r) { C.selSub = r.substation_id; C.selBay = r.bay_id; C.selEq = r.id; } }
        const list = C.form.type === 'substations' ? C.subs : C.form.type === 'bays' ? C.bays : C.eqs;
        const row = list.find(x => x.id === saved.id);
        C.form = row ? { type: C.form.type, id: row.id, data: Object.assign({}, row) } : null;
      } else if (act === 'phMerge' || act === 'phSplit') {
        const eq = (C.eqs || []).find(x => x.id === C.form.id);
        const pl = eq && EquipmentSpecs.tempPhasePlan(eq, C.eqs);
        if (!pl || pl.blocked) throw new Error(pl ? pl.blocked : 'Thiết bị này không đổi kết cấu được');
        const merge = act === 'phMerge';
        const msg = merge ? `Gộp tổ 3 máy một pha thành một máy 3 pha chung? Máy pha B, C (chưa có số chế tạo, chưa có lần thí nghiệm) sẽ bị xóa.`
          : 'Tách thành tổ 3 máy một pha? Máy này thành pha A, thêm máy pha B, C (chưa có số chế tạo).';
        if (!(await AppDialog.confirm(msg, { ok: merge ? 'Gộp' : 'Tách', danger: merge }))) return;
        let keep = C.form.id;
        if (merge) {
          for (const id of pl.drop) await DB.crud('delete', 'equipment', null, id);
          await DB.crud('update', 'equipment', pl.update, pl.keep);
          keep = pl.keep;
        } else {
          await DB.crud('update', 'equipment', pl.update, C.form.id);
          for (const row of pl.inserts) await DB.crud('insert', 'equipment', row);
        }
        App.toast(merge ? 'Đã gộp thành một máy 3 pha chung' : 'Đã tách thành tổ 3 máy một pha');
        await load(true);
        const row = (C.eqs || []).find(x => x.id === keep);
        C.selEq = row ? row.id : ''; C.form = row ? { type: 'equipment', id: row.id, data: Object.assign({}, row) } : null;
      } else if (act === 'delete') {
        const def = FORMS[C.form.type];
        if (!(await AppDialog.confirm(`Xóa ${def.title.toLowerCase()} này? Chỉ xóa được khi không còn dữ liệu phụ thuộc.`, { ok: `Xóa ${def.title.toLowerCase()}`, danger: true }))) return;
        await DB.crud('delete', C.form.type, null, C.form.id);
        App.toast('Đã xóa');
        if (C.form.type === 'substations') C.selSub = '';
        if (C.form.type === 'bays') C.selBay = '';
        C.selEq = ''; C.form = null;
        await load(true);
      }
      refresh();
      if (act === 'select' || act === 'add' || act === 'bayset') { const f = $('#catForm'); if (f) f.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    } catch (err) { App.toast(err.message, true); }
  }

  // Đổi ngăn trong form thiết bị → cập nhật danh sách thiết bị cha
  // khung lọc: gõ tìm → vẽ lại riêng cây (giữ con trỏ trong ô tìm); đổi loại / trạng thái → vẽ lại cây
  let qTimer = null;
  function onFilter(e) {
    const el = e.target, k = el.dataset && el.dataset.catf;
    if (!k) return;
    if (k === 'q' && e.type === 'change') return;
    C.filter[k] = el.value; C.exp = {};
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { const c = $('#catCols'); if (c) c.innerHTML = colsHTML(); }, k === 'q' ? 150 : 0);
  }
  function onChange(e) {
    if (e.target.dataset && e.target.dataset.catf) return onFilter(e);
    if (e.target.id === 'cf_bay_id' && C.form) {
      C.form.data = Object.assign(C.form.data, readFormLoose(), { bay_id: e.target.value, parent_id: '' });
      const f = $('#catForm'); if (f) f.innerHTML = formHTML();
    }
  }
  function readFormLoose() {
    const out = {};
    FORMS[C.form.type].fields.forEach(f => { const el = $(`#cf_${f.k}`); if (el) out[f.k] = el.value; });
    return out;
  }

  async function afterRender() {
    if (!DB.user) return;
    syncSplit();
    await load(false);
    refresh();
  }

  // Chọn trạm/ngăn để gắn thiết bị khi lưu biên bản hoặc nhập Test report
  function bayPickerHTML() {
    if (!C.subs) return States.loading('Đang tải danh mục…');
    if (C.error) return States.error('Không tải được danh mục trạm / ngăn', C.error, { retry: 'catalog' });
    const cur = App.state.cfg.bayId || '';
    const bay = (C.bays || []).find(b => b.id === cur);
    const sub = bay ? bay.substation_id : (App.state.cfg.pickSub || C.selSub || '');
    return `<div class="fields"><div class="field"><label for="pkSub">Trạm</label><select id="pkSub"><option value=""></option>${(C.subs || []).map(s => `<option value="${s.id}" ${s.id === sub ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="pkBay">Ngăn lộ</label><select id="pkBay"><option value=""></option>${(C.bays || []).filter(b => b.substation_id === sub).map(b => `<option value="${b.id}" ${b.id === cur ? 'selected' : ''}>${esc(b.code)}${b.name ? ' – ' + esc(b.name) : ''}</option>`).join('')}</select></div>
      <div class="field"><label>&nbsp;</label><button class="btn" data-act="dbGoCatalog">Quản lý danh mục…</button></div></div>`;
  }
  function bindBayPicker() {
    const s = $('#pkSub'), b = $('#pkBay');
    if (!s) return;
    s.onchange = () => { App.state.cfg.pickSub = s.value; App.state.cfg.bayId = ''; App.persist(); const w = $('#bayPicker'); if (w) { w.innerHTML = bayPickerHTML(); bindBayPicker(); } };
    b.onchange = () => { App.state.cfg.bayId = b.value; App.persist(); };
  }

  // ------------------------------------------------------------------ kéo chỉnh bề rộng cột cây (lưu trên máy này)
  const W_KEY = 'catTreeW', W_MIN = 260, FORM_MIN = 320, W_STEP = 24;
  function treeW() { const v = parseInt(LocalStore.get(W_KEY), 10); return v >= W_MIN ? v : 0; }
  function clampW(wrap, px) {
    const max = Math.max(W_MIN, wrap.getBoundingClientRect().width - FORM_MIN - 14);
    return Math.round(Math.min(max, Math.max(W_MIN, px)));
  }
  // thanh kéo (role="separator" có tiêu điểm) cần aria-valuenow: bề rộng cột danh mục đang hiển thị (px), cả khi đang ở bề rộng mặc định
  function syncSplit(wrap = $('.cat-wrap')) {
    const sp = wrap && wrap.querySelector('.cat-split'), box = wrap && wrap.querySelector('.cat-tree-box');
    if (sp && box) sp.setAttribute('aria-valuenow', Math.round(box.getBoundingClientRect().width));
  }
  function setW(wrap, px, save) {
    const sp = wrap.querySelector('.cat-split');
    if (px == null) { wrap.style.removeProperty('--cat-tree-w'); syncSplit(wrap); }
    else { wrap.style.setProperty('--cat-tree-w', px + 'px'); if (sp) sp.setAttribute('aria-valuenow', px); }
    if (save) LocalStore.set(W_KEY, px == null ? null : px);
  }
  document.addEventListener('pointerdown', e => {
    const sp = e.target.closest && e.target.closest('.cat-split');
    if (!sp || e.button !== 0) return;
    const wrap = sp.parentElement, box = wrap.querySelector('.cat-tree-box');
    const x0 = e.clientX, w0 = box.getBoundingClientRect().width;
    let last = null;
    e.preventDefault(); sp.setPointerCapture(e.pointerId); wrap.classList.add('is-resizing');
    const move = ev => { last = clampW(wrap, w0 + ev.clientX - x0); setW(wrap, last, false); };
    const up = () => {
      sp.removeEventListener('pointermove', move); sp.removeEventListener('pointerup', up); sp.removeEventListener('pointercancel', up);
      wrap.classList.remove('is-resizing'); if (last != null) setW(wrap, last, true);
    };
    sp.addEventListener('pointermove', move); sp.addEventListener('pointerup', up); sp.addEventListener('pointercancel', up);
  });
  document.addEventListener('dblclick', e => { const sp = e.target.closest && e.target.closest('.cat-split'); if (sp) setW(sp.parentElement, null, true); });
  document.addEventListener('keydown', e => {
    const sp = e.target.closest && e.target.closest('.cat-split');
    if (!sp || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const wrap = sp.parentElement, cur = wrap.querySelector('.cat-tree-box').getBoundingClientRect().width;
    const px = e.key === 'Home' ? W_MIN : e.key === 'End' ? Infinity : cur + (e.key === 'ArrowRight' ? W_STEP : -W_STEP);
    setW(wrap, clampW(wrap, px), true);
  });

  document.addEventListener('click', e => { if (e.target.closest('[data-cat]')) onClick(e); });
  document.addEventListener('change', onChange);
  document.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.catf === 'q') onFilter(e); });

  window.Catalog = { perm, render, afterRender, load, bayPickerHTML, bindBayPicker, get data() { return C; }, reset() { C.subs = null; C.error = null; C.form = null; } };
  States.onRetry('catalog', () => { C.subs = null; C.error = null; App.render(); return load(true).then(() => App.render()); });
})();
