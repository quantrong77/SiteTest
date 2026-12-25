// Trang "Bộ tiêu chí": các ngưỡng đánh giá theo QĐ 1901 và ngưỡng đơn vị đã chỉnh. Mọi người xem; chỉ admin chỉnh.
// Giá trị gốc QĐ 1901 luôn hiện cạnh giá trị đang áp dụng; ngưỡng đã chỉnh được ghi vào kết luận tự động của BBTN.
(function () {
  'use strict';
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => App.esc(s);
  const C = { loading: false, loaded: false };
  const typeCode = () => EquipmentTypes.codeOf(App.state);
  const isAdmin = () => typeof DB !== 'undefined' && DB.role === 'admin';
  const fmtV = v => String(v).replace('.', ',');
  const num = v => { const s = String(v ?? '').trim().replace(',', '.'); return s === '' ? '' : Number(s); };

  async function load(force) {
    if (C.loading || (C.loaded && !force)) return;
    C.loading = true;
    try {
      const a = await CriteriaRepo.load();
      let b = false;
      try { b = await MakerCriteriaRepo.load(); } catch (e) { App.toast('Lỗi tải tiêu chuẩn theo hãng: ' + e.message, true); }
      if (a || b) App.rebuild(false);
      C.loaded = true;
    } catch (e) { App.toast('Lỗi tải bộ tiêu chí: ' + e.message, true); }
    finally { C.loading = false; }
  }

  function render() {
    const ed = isAdmin(), schema = App.schema;
    const secIdx = id => { const i = schema.sections.findIndex(x => x.id === id); return i < 0 ? 99 : i; };
    const type = typeCode();
    const list = Criteria.list(type).map((c, i) => Object.assign(c, { i })).sort((a, b) => secIdx(a.sec) - secIdx(b.sec) || a.i - b.i);
    const secTitle = id => { const s = schema.sections.find(x => x.id === id); return s ? `${s.no}. ${s.title}` : id; };
    const src = { db: 'CSDL', cache: 'bản sao lưu trên máy (lần tải gần nhất từ CSDL)', default: 'giá trị QĐ 1901 có sẵn trong app' }[Criteria.source];
    let h = '<div class="panel-head ph"><span class="secno">TC</span><div class="ph-title"><h2>Bộ tiêu chí đánh giá</h2><span class="en">Assessment criteria</span></div></div>';
    h += `<div class="callout">Ngưỡng dùng để đánh giá Đạt / Không đạt. Mặc định theo <b>QĐ 1901/QĐ-EVNNPT</b>; Admin chỉnh được khi đơn vị áp dụng ngưỡng khác
      (hướng dẫn NSX, văn bản của đơn vị). Ngưỡng đã chỉnh được tô màu và <b>ghi vào kết luận tự động của BBTN</b> kèm giá trị QĐ 1901. Đang dùng: ${esc(src)}.
      Các bảng tra (K1, K2, Bảng 5, PI, độ ẩm) giữ nguyên theo QĐ 1901.</div>`;
    if (!DB.user) h += '<div class="callout warn">Chưa đăng nhập: chỉ xem. Đăng nhập tài khoản Admin để chỉnh ngưỡng.</div>';
    else if (!ed) h += '<div class="callout warn">Tài khoản của bạn chỉ được xem. Chỉnh ngưỡng cần quyền Admin.</div>';
    h += `<div class="grid-wrap"><table class="ftable crit-tbl"><thead><tr><th>Hạng mục</th><th>Tiêu chí</th><th>QĐ 1901</th><th>Đang áp dụng</th><th>Căn cứ</th><th>Ghi chú của đơn vị</th></tr></thead><tbody>`;
    let lastSec = '';
    list.forEach(c => {
      const sec = c.sec !== lastSec ? secTitle(c.sec) : '';
      lastSec = c.sec;
      h += `<tr class="${c.changed ? 'crit-changed' : ''}"><td>${esc(sec)}</td><td>${esc(c.label)}</td><td class="num">${fmtV(c.qd)}${c.unit ? ' ' + esc(c.unit) : ''}</td>
        <td class="num">${ed ? `<input class="crit-in" data-crit="${c.key}" value="${fmtV(c.value)}" inputmode="decimal" aria-label="${esc(c.label)} — giá trị áp dụng">` : `<b>${fmtV(c.value)}</b>`}${c.unit ? ' ' + esc(c.unit) : ''}${c.changed ? '<br><span class="badge st-warn">khác QĐ 1901</span>' : ''}</td>
        <td>${esc(c.source)}</td><td>${ed ? `<input class="crit-note" data-critnote="${c.key}" value="${esc(c.note)}" placeholder="vd HD NSX, văn bản số…">` : esc(c.note)}</td></tr>`;
    });
    h += '</tbody></table></div>';
    if (ed) h += '<div class="row-actions"><button class="btn" data-crit-act="reset">Khôi phục toàn bộ theo QĐ 1901</button><button class="btn primary" data-crit-act="save">Lưu bộ tiêu chí</button></div>';
    return `<section class="panel">${h}</section>${makerHTML(type, ed)}${standardsHTML()}`;
  }

  // Tiêu chuẩn theo hãng (bảng maker_criteria): giới hạn của NSX theo hãng / kiểu / cấp điện áp; dùng khi thiết bị không có
  // giới hạn nhập riêng, không khớp dòng nào thì dùng ngưỡng QĐ 1901 ở bảng trên
  const mkKey = k => MakerCriteria.KEYS[k] || { label: k, unit: '' };
  const mkInp = (f, v, ph, w) => `<input data-mkf="${f}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" aria-label="${esc(w)}"${f === 'value' || f === 'voltage_kv' ? ' inputmode="decimal"' : ''}>`;
  // Ô tiêu chí: loại có một khóa (TI, TU) → chữ; nhiều khóa (MC) → ô chọn
  const mkKeySel = key => {
    const keys = MakerCriteria.keysFor(typeCode());
    if (keys.length < 2) return esc(mkKey(key).label);
    return `<select data-mkf="key" aria-label="Tiêu chí">${keys.map(k => `<option value="${esc(k)}"${k === key ? ' selected' : ''}>${esc(MakerCriteria.KEYS[k].label)} (${esc(MakerCriteria.KEYS[k].unit)})</option>`).join('')}</select>`;
  };
  // Một dòng của bảng (ed: ô nhập cho Admin)
  function mkRowHTML(r, i, ed) {
    const k = mkKey(r.key), kv = r.voltage_kv === null || r.voltage_kv === undefined ? '' : fmtV(r.voltage_kv), val = r.value === '' ? '' : fmtV(r.value);
    return ed
      ? `<tr data-mkrow="${i}" data-id="${esc(r.id || '')}" data-key="${esc(r.key)}"><td>${mkInp('maker', r.maker, 'vd ABB, Hitachi', 'Hãng')}</td><td>${mkInp('model_pattern', r.model_pattern, 'mọi kiểu', 'Kiểu')}</td>
        <td>${mkInp('voltage_kv', kv, 'mọi cấp', 'Cấp điện áp')}</td><td>${mkKeySel(r.key)}</td><td class="num">${mkInp('value', val, '', 'Giới hạn')} ${esc(k.unit)}</td>
        <td>${mkInp('note', r.note, '', 'Ghi chú')}</td><td><input type="checkbox" data-mkf="drop" aria-label="Bỏ dòng này khi lưu"></td></tr>`
      : `<tr><td>${esc(r.maker)}</td><td>${esc(r.model_pattern || 'mọi kiểu')}</td><td>${kv || 'mọi cấp'}</td><td>${esc(k.label)}</td><td class="num"><b>${val}</b> ${esc(k.unit)}</td><td>${esc(r.note || '')}</td></tr>`;
  }
  // Thêm dòng trống vào bảng đang mở (giữ các ô đã sửa, chưa lưu)
  function addMakerRow() {
    const tb = document.querySelector('.mk-tbl tbody');
    if (!tb) return;
    const key = MakerCriteria.keysFor(typeCode())[0];
    tb.insertAdjacentHTML('beforeend', mkRowHTML({ id: '', maker: '', model_pattern: '', voltage_kv: null, key, value: '', note: '' }, tb.children.length, true));
    const f = tb.lastElementChild.querySelector('[data-mkf="maker"]');
    if (f) f.focus();
  }

  function makerHTML(type, ed) {
    const keys = MakerCriteria.keysFor(type);
    if (!keys.length) return '';
    const src = MakerCriteriaRepo.missingTable ? 'bảng mặc định trong app (CSDL chưa có bảng maker_criteria)'
      : { db: 'CSDL', cache: 'bản sao lưu trên máy (lần tải gần nhất từ CSDL)', default: 'bảng mặc định trong app' }[MakerCriteria.source];
    let h = '<div class="panel-head ph"><span class="secno">TC</span><div class="ph-title"><h2>Tiêu chuẩn theo hãng</h2><span class="en">Manufacturer limits</span></div></div>';
    h += `<div class="callout">Giới hạn do nhà sản xuất quy định. App tra theo thứ tự: <b>giới hạn nhập riêng cho thiết bị</b> (bước Mẫu &amp; cấu hình) →
      <b>dòng khớp ở bảng này</b> (theo hãng, kiểu, cấp điện áp; dòng có kiểu được ưu tiên) → <b>ngưỡng QĐ 1901</b> ở bảng trên. Hãng: nhiều tên cách nhau dấu phẩy;
      Kiểu: các tiền tố kiểu máy cách nhau dấu phẩy, để trống = mọi kiểu của hãng. Đang dùng: ${esc(src)}.</div>`;
    if (MakerCriteriaRepo.missingTable) h += '<div class="callout warn">CSDL chưa có bảng <code>maker_criteria</code>: chủ dự án chạy migration <code>20261208000200_maker_criteria.sql</code> để lưu được bảng này.</div>';
    h += `<div class="grid-wrap"><table class="ftable crit-tbl mk-tbl"><thead><tr><th>Hãng</th><th>Kiểu (tiền tố)</th><th>Cấp điện áp (kV)</th><th>Tiêu chí</th><th>Giới hạn</th><th>Ghi chú</th>${ed ? '<th>Bỏ dòng</th>' : ''}</tr></thead><tbody>`;
    h += MakerCriteria.list(type).map((r, i) => mkRowHTML(r, i, ed)).join('');
    h += '</tbody></table></div>';
    if (ed) h += '<div class="row-actions"><button class="btn" data-crit-act="mkAdd">Thêm dòng</button><button class="btn primary" data-crit-act="mkSave">Lưu tiêu chuẩn theo hãng</button></div>';
    return `<section class="panel">${h}</section>`;
  }

  async function saveMaker() {
    const keep = [], dropIds = [], bad = [];
    $$('[data-mkrow]').forEach(tr => {
      const f = name => ((tr.querySelector(`[data-mkf="${name}"]`) || {}).value || '').trim();
      const id = tr.dataset.id, drop = (tr.querySelector('[data-mkf="drop"]') || {}).checked;
      if (drop) { if (id) dropIds.push(id); return; }
      const maker = f('maker'), value = num(f('value')), kv = num(f('voltage_kv'));
      if (!id && !maker && value === '') return; // dòng mới để trống
      if (!maker || value === '' || !Number.isFinite(value) || value < 0 || (kv !== '' && (!Number.isFinite(kv) || kv <= 0))) { bad.push(maker || `dòng ${+tr.dataset.mkrow + 1}`); return; }
      keep.push({ id: id || undefined, class_code: typeCode(), maker, model_pattern: f('model_pattern') || null, voltage_kv: kv === '' ? null : kv, key: f('key') || tr.dataset.key, value, note: f('note') || null });
    });
    if (bad.length) throw new Error('Dòng chưa hợp lệ (cần tên hãng, giới hạn là số ≥ 0, cấp điện áp là số > 0 hoặc để trống): ' + bad.join('; '));
    if (dropIds.length && !(await AppDialog.confirm(`Bỏ ${dropIds.length} dòng tiêu chuẩn theo hãng khỏi CSDL? Không khôi phục được.`, { ok: 'Bỏ dòng và lưu', danger: true }))) return;
    const r = await MakerCriteriaRepo.save(keep, dropIds);
    App.rebuild(false);
    App.toast(`Đã lưu tiêu chuẩn theo hãng: ${r.updated + r.inserted} dòng${dropIds.length ? `, bỏ ${dropIds.length} dòng` : ''}`);
  }

  // Bảng tra hạng mục → điều khoản QĐ 1901 → tiêu chuẩn IEC/IEEE QĐ 1901 dẫn chiếu (chỉ tra cứu, không thêm ngưỡng)
  function standardsHTML() {
    const cell = list => list.map(s => `<div><b>${esc(s.code)}</b> — ${esc(s.scope)}<br><span class="muted">${s.ok ? `Dẫn chiếu tại ${esc(s.where)}` : `<span class="badge st-warn">cần xác nhận</span> chỉ có trong ${esc(s.where)}`}</span></div>`).join('');
    const rows = Object.keys(QD.STANDARDS).map(k => [QD.STANDARDS_LABEL[k] || k, QD.REF[k] || '', QD.STANDARDS[k].length ? cell(QD.STANDARDS[k]) : `<span class="muted">${esc(QD.STANDARDS_NOTE[k] || '—')}</span>`])
      .concat(QD.STANDARDS_EXTRA.map(x => [`${x.item} (chưa có trong BBTN)`, x.ref, cell(x.std)]));
    let h = '<div class="panel-head ph"><span class="secno">TC</span><div class="ph-title"><h2>Bảng tra tiêu chuẩn</h2><span class="en">Referenced standards</span></div></div>';
    h += '<div class="callout">Hạng mục → điều khoản QĐ 1901 → tiêu chuẩn IEC/IEEE mà QĐ 1901 dẫn chiếu. Chỉ để tra cứu: ngưỡng đánh giá vẫn theo QĐ 1901 và bộ tiêu chí ở trên, '
      + 'app <b>không</b> lấy ngưỡng từ các tiêu chuẩn này. Dòng <span class="badge st-warn">cần xác nhận</span>: tiêu chuẩn chỉ nằm trong danh mục tài liệu áp dụng của QĐ 1901, điều khoản của hạng mục không nêu — cần người có chuyên môn xác nhận trước khi viện dẫn.</div>';
    h += '<div class="grid-wrap"><table class="ftable std-tbl"><thead><tr><th>Hạng mục</th><th>Điều khoản QĐ 1901</th><th>Tiêu chuẩn dẫn chiếu</th></tr></thead><tbody>'
      + rows.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${r[2]}</td></tr>`).join('') + '</tbody></table></div>';
    h += `<details class="std-cited"><summary>Danh mục tiêu chuẩn QĐ 1901 liệt kê (Phụ lục — III. Các tài liệu liên quan áp dụng)</summary><ul>`
      + QD.CITED.map(c => `<li><b>Mục ${c.no}:</b> ${esc(c.list.join('; '))}</li>`).join('') + '</ul></details>';
    return `<section class="panel">${h}</section>`;
  }

  async function afterRender() {
    if (DB.user && !C.loaded) { await load(false); App.renderMain(); }
  }

  async function onClick(e) {
    const b = e.target.closest('[data-crit-act]');
    if (!b) return;
    try {
      if (!isAdmin()) throw new Error('Cần quyền Admin');
      if (b.dataset.critAct === 'mkAdd') { addMakerRow(); return; }
      if (b.dataset.critAct === 'mkSave') { await saveMaker(); return; }
      if (b.dataset.critAct === 'reset') {
        if (!(await AppDialog.confirm('Khôi phục mọi ngưỡng về giá trị QĐ 1901? Các ghi chú của đơn vị cũng bị xóa.', { ok: 'Khôi phục QĐ 1901', danger: true }))) return;
        const r = await CriteriaRepo.save(Criteria.list(typeCode()).map(c => ({ key: c.key, value: '' })));
        App.rebuild(false); App.toast(`Đã khôi phục ${r.reset} ngưỡng theo QĐ 1901`);
        return;
      }
      const changes = [], bad = [];
      $$('[data-crit]').forEach(inp => {
        const key = inp.dataset.crit, v = num(inp.value), note = ($$(`[data-critnote="${key}"]`)[0] || {}).value || '';
        if (v !== '' && (!Number.isFinite(v) || v < 0)) bad.push(key);
        changes.push({ key, value: v === '' ? '' : v, note: note.trim() });
      });
      if (bad.length) throw new Error('Giá trị không hợp lệ (phải là số ≥ 0): ' + bad.map(k => (Criteria.list(typeCode()).find(c => c.key === k) || {}).label).join('; '));
      const r = await CriteriaRepo.save(changes);
      App.rebuild(false);
      App.toast(r.saved ? `Đã lưu bộ tiêu chí: ${r.saved} ngưỡng khác QĐ 1901` : 'Đã lưu: toàn bộ theo QĐ 1901');
    } catch (err) { App.toast(err.message, true); }
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-crit-act]')) onClick(e); });

  window.CriteriaUI = { render, afterRender, load, reset() { C.loaded = false; } };
})();
