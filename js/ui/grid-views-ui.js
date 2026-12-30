// Hai kiểu hiển thị bảng số liệu ở bước Nhập số liệu (mẫu B1, B2, chủ dự án duyệt 30/12/2026):
//   compact — bảng gọn: ẩn cột tính, chọn xem thêm từng nhóm; chạm một ô thì khung chi tiết ghi đủ các dòng đánh giá của ô đó
//   inline  — kết quả (quy đổi, độ lệch) ngay dưới ô nhập; cột cuối vẽ độ lệch so với giới hạn; lọc hàng cần xử lý
// Chỉ thêm phần hiển thị quanh ô [data-k] do app dựng; số lấy từ kết quả đánh giá đã có, không tính lại.
(function () {
  'use strict';
  const { ST_TEXT } = Common;
  const show = {}, only = {}; // theo mã bảng: nhóm cột đang xem thêm / chỉ hàng cần xử lý (không lưu)
  const ICON = { fail: 'fail', warn: 'alert', pass: 'ok', missing: 'todo' };
  let cur = '', byAll = new Map(), last = null;
  const esc = s => App.esc(s);
  const val = k => String(App.state.v[k] ?? '').trim();
  const kind = () => ViewPrefs.get('grid');
  const badge = (st, text) => `<span class="badge st-${st} gv-b">${ICON[st] ? Icons.svg(ICON[st], 'ic-sm') : ''}<span>${text || ST_TEXT[st] || ''}</span></span>`;

  // ===== Phần thêm vào HTML của bảng (App.gridHTML gọi) =====
  function plan(g) {
    const k = kind();
    if (k === 'full' || g.readonly) return null;
    const X = GridView.extras(g), has = id => Object.values(X.kind).includes(id);
    return { k, X, conv: has('conv'), dev: has('dev') };
  }
  const colAttr = (p, c) => (p && p.X.kind[c.k] ? ` data-gvx="${p.X.kind[c.k]}"` : '');
  function blockAttr(p, g) {
    return p ? ` data-gv="${p.k}" data-gvid="${esc(g.id)}" data-gvshow="${esc(show[g.id] || '')}"${only[g.id] ? ' data-gvonly' : ''}` : '';
  }
  function toolsHTML(p, g) {
    if (!p) return '';
    if (p.k === 'inline') {
      return g.rows.length < 4 ? '' : `<button type="button" class="btn small gv-tool" data-gvact="only" data-gvfor="${esc(g.id)}" aria-pressed="${!!only[g.id]}">Chỉ hàng cần xử lý</button>`;
    }
    const opts = [['', 'Chỉ số đo'], p.conv && ['conv', `Quy ${p.X.convLabel || 'đổi'}`], p.dev && ['dev', 'Độ lệch'], p.conv && p.dev && ['conv dev', 'Tất cả']].filter(Boolean);
    return opts.length < 2 ? '' : `<span class="gv-seg gv-tool" role="group" aria-label="Cột xem thêm">${opts.map(([id, t]) => `<button type="button" data-gvact="show" data-gvfor="${esc(g.id)}" data-gvset="${id}" aria-pressed="${(show[g.id] || '') === id}">${t}</button>`).join('')}</span>`;
  }
  const headCell = p => (p ? `<th class="gv-ev">${p.k === 'inline' ? 'So giới hạn' : 'Đánh giá'}</th>` : '');
  const rowCell = p => (p ? '<td class="gv-ev" data-gvrow></td>' : '');
  const footHTML = p => (p ? '<div class="gv-foot" data-gvfoot></div>' : '');
  function subHTML(p, g, r, c, key) {
    if (!p || p.k !== 'inline') return '';
    const base = `${g.id}.${r.k}.`, at = (a, m) => (m[c.k] ? ` ${a}="${esc(base + m[c.k])}"` : '');
    return `<span class="gv-sub" data-gvsub="${esc(key)}"${at('data-gvconv', p.X.conv)}${at('data-gvdev', p.X.dev)}></span>`;
  }
  // khung bao các bảng của hạng mục + khung chi tiết (kiểu bảng gọn)
  function wrap(html, hasGrid) {
    if (kind() !== 'compact' || !hasGrid) return html;
    return `<div class="gv-sec"><div class="gv-main">${html}</div><aside class="gv-det" data-gvdet aria-label="Chi tiết ô đang chọn"></aside></div>`;
  }

  // ===== Vẽ lại sau mỗi lần đánh giá =====
  const numShort = s => String(s || '').split('@')[0].replace(/\s*(mΩ|µΩ|Ω|MΩ|%)\s*$/, '').trim();
  function paintSub(el, nan) {
    const k = el.dataset.gvsub, f = GridView.worst(byAll.get(k) || []), res = last.res;
    if (nan.has(k)) { el.innerHTML = '<b class="t-warn">Không phải số</b>'; return; }
    if (!val(k)) { el.textContent = ''; return; }
    const get = x => (x ? res.calc[x] || val(x) : '');
    const conv = get(el.dataset.gvconv) || (f && f.conv ? numShort(f.conv) : '');
    const unit = /@\s*([\d.,]+ °C)/.exec((f && f.conv) || '');
    const dev = get(el.dataset.gvdev) || (f && f.dev ? String(f.dev).split(' (')[0] : '');
    const cls = f && f.status !== 'info' ? ` class="t-${f.status}"` : '';
    el.innerHTML = (conv ? `<span title="Giá trị quy đổi">${unit ? `<i>${esc(unit[1])}: </i>` : ''}${esc(conv)}</span>` : '') + (dev ? `<b${cls}>${esc(GridView.devText(dev))}</b>` : '');
  }
  function barHTML(list) {
    const t = GridView.tightest(list);
    if (!t) return '';
    const n = x => String(Math.round(x * 100) / 100).replace('.', ',');
    // vạch giới hạn ở giữa thanh; dài quá hai lần giới hạn thì đầy thanh
    return `<span class="gv-bar${t.f.status === 'fail' ? ' bad' : ''}" role="img" aria-label="Lệch ${n(t.val)} %, giới hạn ${n(t.lim)} %"><i data-sv="--pct:${Math.min(100, t.val / t.lim * 50).toFixed(1)}%"></i></span><span class="gv-barv">${n(t.val)} / ${n(t.lim)} %</span>`;
  }
  function paintBlock(b, nan) {
    const c = { fail: [], warn: [], missing: [], pass: 0 };
    let filled = 0;
    b.querySelectorAll('td[data-gvrow]').forEach(td => {
      const tr = td.parentElement, inputs = [...tr.querySelectorAll('td [data-k]')];
      const keys = inputs.map(x => x.dataset.k).concat([...tr.querySelectorAll('[data-c]')].map(x => x.dataset.c));
      const list = [...new Set(keys.flatMap(k => byAll.get(k) || []))], w = GridView.worst(list);
      const some = inputs.some(x => val(x.dataset.k)), bad = keys.some(k => nan.has(k));
      let st = w ? w.status : '';
      if (bad && st !== 'fail') st = 'warn';
      if (some) filled++;
      const need = st === 'fail' || st === 'warn' || st === 'missing';
      tr.classList.toggle('gv-need', need);
      const lbl = tr.querySelector('th input') ? tr.querySelector('th input').value : (tr.querySelector('th') || {}).textContent || '';
      if (need) c[st].push(lbl.trim()); else if (st === 'pass') c.pass++;
      td.innerHTML = (b.dataset.gv === 'inline' ? barHTML(list) : '') + (st ? badge(st, bad && st === 'warn' && (!w || w.status !== 'warn') ? 'Không phải số' : '') : some ? '' : '<span class="gv-none">Chưa nhập</span>');
    });
    // bảng không có dòng đánh giá nào (vd số liệu tham khảo): bỏ cột Đánh giá
    b.toggleAttribute('data-gvnoev', filled > 0 && !c.pass && !c.fail.length && !c.warn.length && !c.missing.length);
    const foot = b.querySelector('[data-gvfoot]');
    if (!foot) return;
    const part = (st, l) => (l.length ? `<span class="t-${st}">${ST_TEXT[st]}: hàng ${esc(l.slice(0, 8).join(', '))}${l.length > 8 ? ` và ${l.length - 8} hàng khác` : ''}</span>` : '');
    const need = c.fail.length + c.warn.length + c.missing.length;
    foot.innerHTML = need ? part('fail', c.fail) + part('warn', c.warn) + part('missing', c.missing)
      : b.hasAttribute('data-gvonly') ? 'Không có hàng nào cần xử lý. Bấm “Chỉ hàng cần xử lý” lần nữa để xem cả bảng.' : c.pass ? `${c.pass} hàng đạt` : '';
  }
  const dl = (t, v) => (v ? `<dt>${t}</dt><dd>${esc(v)}</dd>` : '');
  function paintDetail(main) {
    const box = main.querySelector('[data-gvdet]');
    if (!box) return;
    const inp = cur && main.querySelector(`[data-gv] [data-k="${CSS.escape(cur)}"]`);
    if (!inp) { box.innerHTML = '<p class="gv-none">Chạm vào một ô để xem giá trị quy đổi, tham chiếu và giới hạn.</p>'; return; }
    const list = (byAll.get(cur) || []).slice().sort((a, b) => Common.RANK[b.status] - Common.RANK[a.status]);
    const name = inp.getAttribute('aria-label') || '', v = val(cur), xx = last.res.xx && last.res.xx[cur];
    box.innerHTML = `<h3>${esc(name)}</h3><p class="gv-now">${v ? `Số đo <b>${esc(v)}</b>` : 'Chưa nhập'}</p>`
      + (last.nan.has(cur) ? '<p class="t-warn">Ô này không phải số nên không được tính và đánh giá. Ghi số với dấu phẩy thập phân, không kèm đơn vị.</p>' : '')
      + list.map(f => `<div class="gv-f">${badge(f.status)} <span class="gv-item">${esc(f.item)}</span><dl>${dl('Quy đổi', f.conv)}${dl('Tham chiếu', f.ref)}${dl('Độ lệch', GridView.devText(f.dev))}${dl('Giới hạn', f.limit)}${dl('Căn cứ', f.basis)}</dl></div>`).join('')
      + (v && !list.length && !last.nan.has(cur) ? '<p class="gv-none">Ô này chưa có dòng đánh giá.</p>' : '')
      + (xx ? `<p class="gv-xx">${esc(xx)}</p>` : '');
  }
  // khung hẹp: khung chi tiết nằm ngay dưới bảng đang nhập; khung rộng: cột bên phải, dính theo trang
  function place(main) {
    const sec = main.querySelector('.gv-sec'), box = main.querySelector('[data-gvdet]');
    if (!sec || !box) return;
    const wide = sec.clientWidth >= 860;
    sec.classList.toggle('gv-wide', wide);
    if (wide) { if (box.parentElement !== sec) sec.appendChild(box); return; }
    const inp = cur && main.querySelector(`[data-gv] [data-k="${CSS.escape(cur)}"]`), w = inp && inp.closest('.grid-wrap');
    if (w && w.nextElementSibling !== box) w.insertAdjacentElement('afterend', box);
  }
  function paint(main, res, nan) {
    if (kind() === 'full' || !main.querySelector('[data-gv]')) return;
    byAll = new Map();
    res.findings.forEach(f => (f.keys || []).forEach(k => { if (!byAll.has(k)) byAll.set(k, []); byAll.get(k).push(f); }));
    last = { res, nan };
    main.querySelectorAll('[data-gv]').forEach(b => paintBlock(b, nan));
    main.querySelectorAll('[data-gvsub]').forEach(el => paintSub(el, nan));
    place(main); paintDetail(main);
  }

  document.addEventListener('focusin', e => {
    const el = e.target.closest && e.target.closest('#main [data-gv="compact"] td [data-k]');
    if (!el || !last || cur === el.dataset.k) return;
    cur = el.dataset.k;
    const main = document.querySelector('#main');
    place(main); paintDetail(main);
  });
  window.addEventListener('resize', () => { const m = document.querySelector('#main'); if (m && last) place(m); });
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-gvact]');
    if (!b) return;
    const id = b.dataset.gvfor, block = b.closest('[data-gv]');
    if (b.dataset.gvact === 'only') {
      only[id] = !only[id];
      b.setAttribute('aria-pressed', String(!!only[id])); block.toggleAttribute('data-gvonly', !!only[id]);
      if (last) paintBlock(block, last.nan);
      return;
    }
    show[id] = b.dataset.gvset; block.dataset.gvshow = show[id];
    b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  });
  window.GridViewsUI = { plan, colAttr, blockAttr, toolsHTML, headCell, rowCell, footHTML, subHTML, wrap, paint };
})();
