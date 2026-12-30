// Trang quản lý thư viện tài liệu; giao tiếp CSDL chỉ qua DB.
(function () {
  'use strict';
  const KEY = 'bbtn-mba.library', esc = s => App.esc(s);
  const S = { docs: [], loaded: false, offline: false, edit: null, sch: false,
    filter: { kind: '', equipment_group: '', status: '', q: '' }, schFilter: { cls: '', maker: '', kv: '', q: '' } };
  const kindName = { standard: 'Tiêu chuẩn', procedure: 'Quy trình của đơn vị', manual: 'Hướng dẫn máy đo', schematic: 'Mạch nội bộ thiết bị' };
  // Mạch nội bộ: Editor được thêm / sửa / tải tệp (migration 20261210000100); xóa vẫn chỉ Admin
  const canWrite = d => DB.role === 'admin' || (!!d && d.kind === 'schematic' && DB.canEdit());
  const KV_LEVELS = [6, 10, 15, 22, 35, 110, 220, 500];
  const MIGRATION_SCH = 'Mạch nội bộ: chưa chạy migration 20261210000100 trên Supabase (loại tài liệu schematic, cột hãng / kiểu / cấp điện áp).';
  const kvText = v => (v == null || v === '' ? '' : `${String(v).replace('.', ',')} kV`);
  const schDesc = d => [(d.class_codes || []).join(', '), d.manufacturer, d.model, kvText(d.voltage_kv)].filter(Boolean).join(' · ');
  const statusName = { have: 'Đã có', old: 'Đã có bản cũ', searching: 'Đang tìm', missing: 'Còn thiếu' };
  const cache = () => LocalStore.setJSON(KEY, S.docs);
  States.onRetry('library', () => load(true).then(() => App.render()));
  async function load(force) {
    if (!DB.user) return;
    if (!force && S.loaded) return;
    try { S.docs = await DB.listLibrary(); S.loaded = true; S.offline = false; cache(); }
    catch (e) {
      // mất mạng / chưa chạy migration: xem bản lưu tạm (chỉ đọc), báo rõ
      S.docs = LocalStore.getJSON(KEY, []);
      S.offline = true; S.loaded = true;
      const noTable = /library_docs|relation|schema cache/i.test(e.message || '');
      App.toast(noTable ? 'Thư viện tài liệu: chưa chạy migration 20261114000700 trên Supabase.'
        : `Không tải được thư viện tài liệu (${e.message})${S.docs.length ? ' — đang xem bản lưu tạm trên máy này' : ''}.`, true);
    }
  }
  const val = (d, k) => esc(d[k] || '');
  const size = n => (n == null || !isFinite(n) ? '' : n >= 1048576 ? ` · ${(n / 1048576).toFixed(1)} MB` : ` · ${Math.max(1, Math.round(n / 1024))} kB`);
  // Một tài liệu có thể gồm nhiều file: mỗi file một nút Mở (nhiều file thì ghi tên file)
  const fileBtns = d => { const fs = Library.filesOf(d); return fs.map(f => `<button class="btn small" data-lib-act="open" data-id="${esc(d.id)}" data-path="${esc(f.path)}" title="${esc(f.name)}" aria-label="Mở file ${esc(f.name)}">${fs.length > 1 ? `Mở ${esc(f.name.length > 24 ? f.name.slice(0, 21) + '…' : f.name)}` : 'Mở file'}</button>`).join(''); };
  function filtered() {
    const f = S.filter, q = f.q.toLocaleLowerCase('vi');
    return S.docs.filter(d => (!f.kind || d.kind === f.kind) && (!f.equipment_group || d.equipment_group === f.equipment_group) && (!f.status || d.status === f.status)
      && (!q || [d.code, d.edition, d.title, d.scope, d.tcvn, d.manufacturer, d.model].some(x => String(x || '').toLocaleLowerCase('vi').includes(q))));
  }
  function schFiltered() {
    const f = S.schFilter, q = f.q.toLocaleLowerCase('vi');
    return S.docs.filter(d => d.kind === 'schematic' && (!f.cls || (d.class_codes || []).includes(f.cls))
      && (!f.maker || Library.makerHit(d.manufacturer, f.maker)) && (!f.kv || Library.kvClass(Number(d.voltage_kv)) === Library.kvClass(Number(f.kv)))
      && (!q || [d.title, d.code, d.edition, d.manufacturer, d.model, d.note].some(x => String(x || '').toLocaleLowerCase('vi').includes(q))))
      .sort((a, b) => String(a.manufacturer || '').localeCompare(String(b.manufacturer || ''), 'vi') || (Number(a.voltage_kv) || 0) - (Number(b.voltage_kv) || 0)
        || String(a.model || '').localeCompare(String(b.model || ''), 'vi'));
  }
  // Trang tra cứu mạch nội bộ: lọc theo loại thiết bị, hãng, cấp điện áp; Editor / Admin thêm bản vẽ (PDF) và tải tệp
  function renderSchematics() {
    const head = '<div class="panel-head ph"><span class="secno">MN</span><div class="ph-title"><h2>Mạch nội bộ thiết bị</h2><span class="en">Internal circuit diagrams</span></div></div>';
    if (!DB.client) return `<section class="panel">${head}<div class="callout warn">Chưa cấu hình CSDL.</div></section>`;
    if (!DB.user || DB.role === 'none') return `<section class="panel">${head}<div class="callout warn">Cần đăng nhập tài khoản đã được cấp quyền xem tài liệu.</div></section>`;
    const f = S.schFilter, fc = Library.schematicFacets(S.docs);
    const classes = [...new Set(S.docs.filter(d => d.kind === 'schematic').flatMap(d => d.class_codes || []))].sort();
    const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(label)}</option>`;
    let h = head + '<p class="hint-text">Sơ đồ mạch nội bộ (mạch điều khiển, nhị thứ) theo hãng, kiểu và cấp điện áp. Tệp PDF lưu trong kho riêng của đơn vị; '
      + 'trong khung Tài liệu tham khảo của biên bản, bản vẽ khớp hãng / kiểu / cấp điện áp của thiết bị đang mở được gợi ý sẵn.</p>';
    h += `<div class="lib-filters"><label class="field"><span>Loại thiết bị</span><select data-sch-filter="cls"><option value="">Tất cả</option>${classes.map(c => opt(c, c, f.cls)).join('')}</select></label>`
      + `<label class="field"><span>Hãng</span><select data-sch-filter="maker"><option value="">Tất cả</option>${fc.makers.map(m => opt(m, m, f.maker)).join('')}</select></label>`
      + `<label class="field"><span>Cấp điện áp</span><select data-sch-filter="kv"><option value="">Tất cả</option>${fc.kvs.map(k => opt(k, kvText(k), f.kv)).join('')}</select></label>`
      + `<label class="field"><span>Tìm</span><input data-sch-filter="q" value="${esc(f.q)}" placeholder="Kiểu máy, tên bản vẽ, số hiệu…"></label></div>`;
    if (S.offline) h += '<div class="callout warn">Đang xem bản lưu tạm trên máy này (không tải được từ CSDL). Thêm, sửa tạm khóa cho đến khi kết nối lại.'
      + ' <button type="button" class="btn small" data-state-retry="library">Thử lại</button></div>';
    if (DB.canEdit() && !S.offline) h += '<div class="row-actions"><button class="btn primary" data-lib-act="newsch">Thêm mạch nội bộ (PDF)</button></div>';
    const rows = schFiltered();
    h += '<div class="grid-wrap"><table class="ftable"><thead><tr><th>Loại TB</th><th>Hãng</th><th>Kiểu</th><th>Cấp điện áp</th><th>Tên bản vẽ / số hiệu</th><th></th></tr></thead><tbody>';
    h += rows.map(d => `<tr><td>${esc((d.class_codes || []).join(', '))}</td><td>${val(d, 'manufacturer')}</td><td>${val(d, 'model')}</td><td>${esc(kvText(d.voltage_kv))}</td>`
      + `<td>${val(d, 'title')}${d.code || d.edition ? `<br><span class="muted">${esc([d.code, d.edition].filter(Boolean).join(' · '))}</span>` : ''}${d.note ? `<br><span class="muted">${val(d, 'note')}</span>` : ''}</td>`
      + `<td class="row-actions">${fileBtns(d) || '<span class="muted">Chưa có tệp</span>'}${canWrite(d) ? `<button class="btn small" data-lib-act="edit" data-id="${esc(d.id)}" aria-label="Sửa ${esc(d.title)}">Sửa</button>` : ''}`
      + `${DB.role === 'admin' ? `<button class="btn small danger" data-lib-act="delete" data-id="${esc(d.id)}" aria-label="Xóa ${esc(d.title)}">Xóa</button>` : ''}</td></tr>`).join('')
      || `<tr><td colspan="6">${S.docs.some(d => d.kind === 'schematic') ? 'Không có bản vẽ phù hợp bộ lọc.' : 'Chưa có mạch nội bộ nào. Bấm “Thêm mạch nội bộ (PDF)” để nạp bản vẽ.'}</td></tr>`;
    return `<section class="panel">${h}</tbody></table></div>${S.edit ? formHTML() : ''}</section>`;
  }
  function render(opts) {
    const sch = !!(opts && opts.schematic);
    if (sch !== S.sch) { S.sch = sch; S.edit = null; }
    if (sch) return renderSchematics();
    if (!DB.client) return '<section class="panel"><div class="panel-head"><span class="secno">TV</span><h2>Thư viện tài liệu</h2></div><div class="callout warn">Chưa cấu hình CSDL: cần cấu hình URL Supabase và anon key trong triển khai ứng dụng trước khi sử dụng thư viện.</div></section>';
    if (!DB.user || DB.role === 'none') return '<section class="panel"><div class="panel-head"><span class="secno">TV</span><h2>Thư viện tài liệu</h2></div><div class="callout warn">Cần đăng nhập tài khoản đã được cấp quyền xem tài liệu.</div></section>';
    const groups = [...new Set(S.docs.map(d => d.equipment_group).filter(Boolean))];
    let h = '<div class="panel-head ph"><span class="secno">TV</span><div class="ph-title"><h2>Thư viện tài liệu</h2><span class="en">Tài liệu đơn vị</span></div></div>';
    h += `<div class="lib-filters"><label class="field"><span>Loại tài liệu</span><select data-lib-filter="kind"><option value="">Tất cả</option>${Object.entries(kindName).map(([k,v]) => `<option value="${k}" ${S.filter.kind===k?'selected':''}>${v}</option>`).join('')}</select></label><label class="field"><span>Nhóm thiết bị</span><select data-lib-filter="equipment_group"><option value="">Tất cả</option>${groups.map(x => `<option ${S.filter.equipment_group===x?'selected':''}>${esc(x)}</option>`).join('')}</select></label><label class="field"><span>Trạng thái</span><select data-lib-filter="status"><option value="">Tất cả</option>${Object.entries(statusName).map(([k,v]) => `<option value="${k}" ${S.filter.status===k?'selected':''}>${v}</option>`).join('')}</select></label><label class="field"><span>Tìm tài liệu</span><input data-lib-filter="q" value="${esc(S.filter.q)}" placeholder="Số hiệu, tên, nội dung…"></label></div>`;
    if (S.offline) h += '<div class="callout warn">Đang xem bản lưu tạm trên máy này (không tải được từ CSDL). Thêm, sửa, xóa tạm khóa cho đến khi kết nối lại.'
      + ' <button type="button" class="btn small" data-state-retry="library">Thử lại</button></div>';
    if (DB.role === 'admin' && !S.offline) h += '<div class="row-actions"><button class="btn primary" data-lib-act="new">Thêm tài liệu</button><button class="btn" data-lib-act="excel">Nhập danh mục từ Excel…</button><input type="file" accept=".xlsx,.xlsm" data-lib-excel hidden></div>';
    h += '<div class="grid-wrap"><table class="ftable"><thead><tr><th>Số hiệu / phiên bản</th><th>Tên tài liệu</th><th>Hạng mục</th><th>Trạng thái</th><th></th></tr></thead><tbody>';
        h += filtered().map(d => {
      const sectionNames = (d.sections || []).map(id => { const x = (App.schema.sections || []).find(s => s.id === id); return x ? `${x.no}. ${x.title}` : ''; }).filter(Boolean).join(', ') || (d.kind === 'schematic' ? schDesc(d) : '') || d.equipment_group || 'Chung';
      return `<tr><td>${val(d, 'code')}<br>${val(d, 'edition')}</td><td>${val(d, 'title')}${d.summary_md ? ` <button class="btn small" data-lib-act="summary" data-id="${esc(d.id)}" aria-label="Xem tóm tắt ${esc(d.title)}">Tóm tắt</button>` : ''}</td><td>${esc(sectionNames)}</td><td><span class="badge st-${d.status === 'have' ? 'pass' : d.status === 'old' ? 'warn' : 'missing'}">${statusName[d.status] || ''}</span></td><td class="row-actions">${fileBtns(d)}${DB.role === 'admin' ? `<button class="btn small" data-lib-act="edit" data-id="${esc(d.id)}" aria-label="Sửa ${esc(d.title)}">Sửa</button><button class="btn small danger" data-lib-act="delete" data-id="${esc(d.id)}" aria-label="Xóa ${esc(d.title)}">Xóa</button>` : ''}</td></tr>`;
    }).join('') || '<tr><td colspan="5">Chưa có tài liệu phù hợp.</td></tr>';    return `<section class="panel">${h}</tbody></table></div>${S.edit ? formHTML() : ''}</section>`;
  }
  function formHTML() {
    const d = S.edit, sections = App.schema.sections || [];
    const field = (k, label, type = 'text') => `<label class="field"><span>${label}</span><input data-lib-field="${k}" type="${type}" value="${val(d, k)}"></label>`;
    if (d.kind === 'schematic') return schFormHTML(d, field);
    const kinds = Object.entries(kindName).map(([k, v]) => `<option value="${k}" ${d.kind === k ? 'selected' : ''}>${v}</option>`).join('');
    const sectionChecks = sections.map(x => `<label><input type="checkbox" data-lib-section="${esc(x.id)}" ${(d.sections || []).includes(x.id) ? 'checked' : ''}> ${esc(x.no)}. ${esc(x.title)}</label>`).join('');
    const codes = EquipmentTypes.catalog().map(t => t.classCode).map(x => `<label><input type="checkbox" data-lib-class="${x}" ${(d.class_codes || []).includes(x) ? 'checked' : ''}> ${x}</label>`).join('');
    return `<div class="lib-form"><h3>${d.id ? 'Sửa tài liệu' : 'Thêm tài liệu'}</h3><div class="lib-fields">
      <label class="field"><span>Loại</span><select data-lib-field="kind">${kinds}</select></label>
      <label class="field"><span>Trạng thái</span><select data-lib-field="status">${Object.entries(statusName).map(([k, v]) => `<option value="${k}" ${d.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      ${field('code', 'Số hiệu')}${field('edition', 'Phiên bản / năm')}${field('title', 'Tên tài liệu')}${field('equipment_group', 'Nhóm thiết bị')}${field('priority', 'Ưu tiên', 'number')}${field('tcvn', 'TCVN tương đương')}
      <label class="field"><span>Nội dung chính</span><input data-lib-field="scope" value="${val(d, 'scope')}"></label>
      <label class="field"><span>Tóm tắt Markdown</span><textarea data-lib-field="summary_md">${val(d, 'summary_md')}</textarea></label>
      <label class="field"><span>Ghi chú</span><input data-lib-field="note" value="${val(d, 'note')}"></label></div>
      <fieldset><legend>Loại thiết bị áp dụng</legend>${codes}</fieldset><fieldset><legend>Hạng mục</legend>${sectionChecks}</fieldset>
      ${filesHTML(d)}
      <label class="field"><span>${Library.filesOf(d).length ? 'Thêm tệp tài liệu' : 'Tệp tài liệu'} (chọn được nhiều tệp)</span><input type="file" data-lib-file multiple accept=".pdf,.doc,.docx,.xlsx,.xls"></label>
      <div class="hint-text">Tệp mới được thêm vào danh sách, không thay tệp đã có; tệp trùng tên thì ghi đè đúng tệp đó.</div>
      <div class="row-actions"><button class="btn primary" data-lib-act="save">Lưu tài liệu</button><button class="btn" data-lib-act="cancel">Hủy</button></div></div>`;
  }
  function schFormHTML(d, field) {
    const fc = Library.schematicFacets(S.docs);
    const codes = EquipmentTypes.catalog().map(t => t.classCode).map(x => `<label><input type="checkbox" data-lib-class="${x}" ${(d.class_codes || []).includes(x) ? 'checked' : ''}> ${x}</label>`).join('');
    const kinds = DB.role === 'admin' && !S.sch ? `<label class="field"><span>Loại</span><select data-lib-field="kind">${Object.entries(kindName).map(([k, v]) => `<option value="${k}" ${d.kind === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` : '';
    return `<div class="lib-form"><h3>${d.id ? 'Sửa mạch nội bộ' : 'Thêm mạch nội bộ'}</h3><div class="lib-fields">${kinds}
      ${field('title', 'Tên bản vẽ (vd Sơ đồ mạch điều khiển)')}
      <label class="field"><span>Hãng</span><input data-lib-field="manufacturer" list="schMakers" value="${val(d, 'manufacturer')}" placeholder="vd ABB, Siemens, Alstom"></label>
      <datalist id="schMakers">${fc.makers.map(m => `<option value="${esc(m)}">`).join('')}</datalist>
      ${field('model', 'Kiểu (vd 3AP1 FI, LTB 245)')}
      <label class="field"><span>Cấp điện áp (kV)</span><input data-lib-field="voltage_kv" type="number" min="0" step="any" list="schKv" value="${val(d, 'voltage_kv')}" placeholder="Để trống: mọi cấp"></label>
      <datalist id="schKv">${KV_LEVELS.map(k => `<option value="${k}">`).join('')}</datalist>
      ${field('code', 'Số hiệu bản vẽ')}${field('edition', 'Phiên bản / năm')}
      <label class="field"><span>Ghi chú</span><input data-lib-field="note" value="${val(d, 'note')}"></label></div>
      <fieldset><legend>Loại thiết bị áp dụng</legend>${codes}</fieldset>
      ${filesHTML(d)}
      <label class="field"><span>${Library.filesOf(d).length ? 'Thêm tệp bản vẽ' : 'Tệp bản vẽ'} (PDF, chọn được nhiều tệp)</span><input type="file" data-lib-file multiple accept=".pdf,application/pdf"></label>
      <div class="hint-text">Kiểu để trống: dùng cho mọi kiểu của hãng; cấp điện áp để trống: mọi cấp. Tệp trùng tên thì ghi đè đúng tệp đó.</div>
      <div class="row-actions"><button class="btn primary" data-lib-act="save">Lưu mạch nội bộ</button><button class="btn" data-lib-act="cancel">Hủy</button></div></div>`;
  }
  // giữ giá trị đang nhập khi vẽ lại form (đổi loại tài liệu)
  function captureForm() {
    if (!S.edit) return;
    document.querySelectorAll('[data-lib-field]').forEach(x => { S.edit[x.dataset.libField] = x.value.trim(); });
    const cls = document.querySelectorAll('[data-lib-class]');
    if (cls.length) S.edit.class_codes = Array.from(cls).filter(x => x.checked).map(x => x.dataset.libClass);
  }
  function filesHTML(d) {
    const fs = Library.filesOf(d);
    if (!fs.length) return '';
    return `<div class="field lib-files"><span>Tệp đã tải lên (${fs.length})</span><ul>${fs.map(f => `<li><span>${esc(f.name)}${esc(size(f.size))}</span>`
      + `<button class="btn small" data-lib-act="open" data-id="${esc(d.id)}" data-path="${esc(f.path)}" aria-label="Mở ${esc(f.name)}">Mở</button>`
      + `${DB.role !== 'admin' ? '' : `<button class="btn small danger" data-lib-act="rmfile" data-id="${esc(d.id)}" data-path="${esc(f.path)}" aria-label="Xóa tệp ${esc(f.name)}">Xóa tệp</button>`}</li>`).join('')}</ul></div>`;
  }
  async function afterRender() { if (!S.loaded && DB.user) { await load(false); App.renderMain(); } }
  async function openDoc(d, path) { const popup=window.open('', '_blank'); if(!popup) throw new Error('Trình duyệt đã chặn cửa sổ mở tài liệu.'); await Workflow.openLibraryFile(d,popup,path); }
  async function action(e) {
    const b=e.target.closest('[data-lib-act]'); if(!b)return; const act=b.dataset.libAct, d=S.docs.find(x=>x.id===b.dataset.id);
    try {
      if(act==='new') S.edit={kind:'standard',status:'missing',priority:1,sections:[],class_codes:[App.type ? App.type.classCode : EquipmentTypes.classOf()]};
      else if(act==='newsch') S.edit={kind:'schematic',status:'missing',priority:1,sections:[],class_codes:[S.schFilter.cls || 'MC'],manufacturer:'',model:'',voltage_kv:''};
      else if(act==='cancel') S.edit=null;
      else if(act==='edit') S.edit=JSON.parse(JSON.stringify(d));
      else if(act==='summary') { const box=document.createElement('div'); box.className='lib-summary'; box.textContent=d.summary_md; b.after(box); b.disabled=true; }
      else if(act==='open') await openDoc(d, b.dataset.path);
      else if(act==='rmfile') {
        const f=Library.filesOf(d).find(x=>x.path===b.dataset.path); if(!f||!(await AppDialog.confirm(`Xóa tệp “${f.name}” khỏi tài liệu “${d.title}”? Tệp bị xóa khỏi kho file, không khôi phục được.`, { ok: 'Xóa tệp', danger: true })))return;
        const saved=await DB.removeLibraryFile(d.id,f.path); S.docs=S.docs.map(x=>x.id===d.id?saved:x); cache();
        if(S.edit&&S.edit.id===d.id) Object.assign(S.edit,{files:saved.files,file_path:saved.file_path,file_name:saved.file_name,size_bytes:saved.size_bytes});
        App.toast(`Đã xóa tệp ${f.name}`);
      }
      else if(act==='excel') { document.querySelector('[data-lib-excel]').click(); return; }
      else if(act==='delete') { if(!(await AppDialog.confirm(`Xóa “${d.title}” và file đã tải lên?`, { ok: 'Xóa tài liệu', danger: true })))return; await DB.deleteLibraryDoc(d.id); S.docs=S.docs.filter(x=>x.id!==d.id); cache(); }
      else if(act==='save') {
        const row=Object.assign({},S.edit); document.querySelectorAll('[data-lib-field]').forEach(x=>row[x.dataset.libField]=x.value.trim());
        if(!canWrite(row))throw new Error(row.kind==='schematic'?'Cần quyền nhập liệu (Editor) hoặc Admin để lưu mạch nội bộ.':'Cần quyền Admin để lưu tài liệu.'); if(S.offline)throw new Error('Đang xem bản lưu tạm — kết nối lại CSDL rồi lưu.');
        row.priority=Number(row.priority)||1; row.sections=Array.from(document.querySelectorAll('[data-lib-section]:checked')).map(x=>x.dataset.libSection); row.class_codes=Array.from(document.querySelectorAll('[data-lib-class]:checked')).map(x=>x.dataset.libClass);
        const files=Array.from(document.querySelector('[data-lib-file]').files||[]);
        if(row.kind==='schematic'){
          if(!row.manufacturer)throw new Error('Nhập hãng của thiết bị trước khi lưu mạch nội bộ.');
          if(!row.class_codes.length)throw new Error('Chọn loại thiết bị áp dụng.');
          if(!row.title)row.title=['Mạch nội bộ',row.class_codes.join(', '),row.manufacturer,row.model,kvText(row.voltage_kv)].filter(Boolean).join(' ');
          const kv=String(row.voltage_kv||'').replace(',','.'); row.voltage_kv=kv===''?null:Number(kv); if(row.voltage_kv!==null&&!(row.voltage_kv>0))throw new Error('Cấp điện áp không hợp lệ.');
          ['model','code','edition','note'].forEach(k=>{ if(row[k]==='') row[k]=null; });
          row.status=(Library.filesOf(row).length||files.length)?'have':'missing';
          if(files.some(f=>!/\.pdf$/i.test(f.name)))throw new Error('Mạch nội bộ chỉ nhận tệp PDF.');
        } else {
          // tài liệu khác loại: không ghi cột mạch nội bộ (bản CSDL chưa chạy migration chưa có các cột này)
          ['manufacturer','model','voltage_kv'].forEach(k=>{ if(row[k]===''||row[k]==null) delete row[k]; });
        }
        if(!row.title)throw new Error('Nhập tên tài liệu trước khi lưu.');
        const saved=await DB.saveLibraryDoc(row);
        // nhiều tệp: tải lần lượt, mỗi tệp thêm vào danh sách của tài liệu
        for(const file of files) await DB.uploadLibraryFile(saved.id,file);
        if(files.length) App.toast(`Đã lưu tài liệu và tải lên ${files.length} tệp`);
        S.edit=null; S.loaded=false; await load(true);
      }
      App.renderMain();
    } catch(err){
      const m=err.message||'';
      if(/library_docs_kind_check|manufacturer|voltage_kv|'model' column/i.test(m)) App.toast(MIGRATION_SCH,true);
      else App.toast((S.sch?'Mạch nội bộ: ':'Thư viện tài liệu: ')+m,true);
    }
  }
  document.addEventListener('click', action);
  document.addEventListener('change', async event => {
    const target = event.target;
    if (target.matches('[data-sch-filter]')) {
      S.schFilter[target.dataset.schFilter] = target.value;
      App.renderMain();
      return;
    }
    if (target.matches('[data-lib-field="kind"]') && S.edit) {
      const was = S.edit.kind; captureForm();
      if ((was === 'schematic') !== (S.edit.kind === 'schematic')) App.renderMain();
      return;
    }
    if (target.matches('[data-lib-filter]')) {
      S.filter[target.dataset.libFilter] = target.value;
      App.renderMain();
      return;
    }
    if (!target.matches('[data-lib-excel]') || !target.files[0]) return;
    try {
      await Libs.need('XLSX');
      const workbook = XLSX.read(await target.files[0].arrayBuffer());
      const sheet = workbook.Sheets['Danh muc'];
      if (!sheet) throw new Error('Không tìm thấy sheet “Danh muc”.');
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      const incoming = Library.parseCatalog(rows);
      const result = Library.mergeImport(S.docs, incoming, App.schema.sections || []);
      if (!(await AppDialog.confirm(`Xem trước ${result.rows.length} dòng: ${result.added} thêm mới, ${result.updated} cập nhật, ${result.unchanged} không đổi${result.duplicates ? `, ${result.duplicates} dòng trùng số hiệu (lấy dòng sau)` : ''}. Chỉ ghi các dòng có thay đổi. Tiếp tục?`, { ok: 'Ghi vào thư viện' }))) return;
      const changed = result.rows.filter(row => !S.docs.some(old => old.id === row.id && JSON.stringify(old) === JSON.stringify(row)));
      for (const row of changed) await DB.saveLibraryDoc(row);
      S.loaded = false;
      await load(true);
      App.renderMain();
    } catch (err) {
      App.toast('Không nhập được danh mục: ' + err.message, true);
    }
  });

  window.StandardsUI = {
    render,
    afterRender,
    load,
    reset() { S.loaded = false; },
    get docs() { return S.docs; },
  };
})();