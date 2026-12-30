// Trang "Nhập hiện trường" (HT): nhập từng ô trên điện thoại / máy tính bảng — một ô lớn, nút Trước / Tiếp lớn,
// đọc số bằng giọng nói tự sang ô kế, bản đồ ô để nhảy nhanh, đánh giá ngay dưới ô. Ô nhập vẫn là [data-k] trong #main
// nên dùng chung xử lý nhập, hoàn tác, lưu, đánh giá của app (không có đường ghi riêng).
(function () {
  'use strict';
  const LS = 'bbtn-mba.field';
  const { ST_TEXT } = Common;
  let F = { sec: '', grid: '', order: {}, idx: 0 };
  F = Object.assign(F, LocalStore.getJSON(LS, {}));
  const save = () => LocalStore.setJSON(LS, F);
  const esc = s => App.esc(s);
  const val = k => String(App.state.v[k] ?? '').trim();
  const TU = () => (window.TypeUI || {})[EquipmentTypes.codeOf(App.state)] || {};
  const rowLabel = () => (TU().rowLabel ? (g, r) => TU().rowLabel(g, r, App) : null);

  // kiểu hiển thị: 'cell' một ô · 'pad' một ô, bàn phím số của app · 'row' cả hàng (3 pha) một lần — luôn đi theo hàng
  const style = () => ViewPrefs.get('field');
  let as = null; // tạm tính danh sách ô theo kiểu khác (lúc đổi kiểu, để giữ đúng ô đang đứng)
  const allCells = sec => FieldEntry.cells(App.schema, sec, (as || style()) === 'row' ? { defaultOrder: 'row', rowLabel: rowLabel() } : { order: F.order, rowLabel: rowLabel() });
  const sections = () => App.schema.sections.map(s => ({ s, n: allCells(s.id).length })).filter(x => x.n);
  function list() {
    const secs = sections();
    if (!secs.some(x => x.s.id === F.sec)) F.sec = secs.length ? secs[0].s.id : '';
    const all = F.sec ? allCells(F.sec) : [];
    const grids = [...new Map(all.map(c => [c.grid || '__f', c.grid ? `${c.group ? c.group + ' › ' : ''}${c.gridTitle || c.grid}` : 'Thông số đo (nhiệt độ…)'])).entries()];
    if (F.grid && !grids.some(([id]) => id === F.grid)) F.grid = '';
    const cells = F.grid ? all.filter(c => (c.grid || '__f') === F.grid) : all;
    F.idx = Math.max(0, Math.min(F.idx, cells.length - 1));
    return { secs, all, grids, cells };
  }
  const findingOf = key => {
    let best = null;
    (App.res.findings || []).forEach(f => { if ((f.keys || []).includes(key) && (!best || Common.RANK[f.status] > Common.RANK[best.status])) best = f; });
    return best;
  };

  const judged = key => !!findingOf(key);
  const isBad = key => Common.notNumber(val(key), () => judged(key));

  function statusHTML(c) {
    if (!c) return '';
    const f = findingOf(c.key), v = val(c.key);
    if (!v) return '<span class="badge st-none">Chưa nhập</span>';
    if (isBad(c.key)) return '<span class="badge st-warn">Không phải số</span><div class="fe-limit">Ô này không được tính và đánh giá. Ghi số với dấu phẩy thập phân, không kèm đơn vị.</div>';
    if (!f) return '<span class="badge st-info">Đã nhập</span>';
    return `<span class="badge st-${f.status}">${f.status === 'fail' ? Icons.svg('fail', 'ic-sm') : f.status === 'warn' ? Icons.svg('alert', 'ic-sm') : ''}${ST_TEXT[f.status] || ''}</span>`
      + `${f.conv ? ` <span class="fe-conv">${esc(f.conv)}</span>` : ''}${f.dev ? ` <span class="fe-conv">Lệch ${esc(devText(f.dev))}</span>` : ''}`
      + `${f.limit ? `<div class="fe-limit">${esc(f.limit)}</div>` : ''}`;
  }
  // độ lệch kèm đơn vị: dòng đánh giá ghi "+1,72" (hiểu là %) hoặc đã có đơn vị sẵn
  const devText = d => (/^[+-]?[\d.,]+$/.test(String(d).trim()) ? `${String(d).trim()} %` : d);
  // dòng ngắn dưới ô ở kiểu nhập cả hàng: đủ nghĩa mà không đẩy các ô xuống quá thấp
  function lineHTML(c) {
    const f = findingOf(c.key), v = val(c.key);
    if (!v) return '';
    if (isBad(c.key)) return '<b class="t-warn">Không phải số</b>, nhập lại';
    if (!f || f.status === 'info') return f && f.dev ? `Lệch ${esc(devText(f.dev))}` : 'Đã nhập';
    return `<b class="t-${f.status}">${ST_TEXT[f.status] || ''}</b>${f.dev ? ` · lệch ${esc(devText(f.dev))}` : ''}${f.limit && f.status !== 'pass' ? ` · ${esc(f.limit)}` : ''}`;
  }
  // đánh giá chung của cả hàng (vd lệch giữa các pha): dòng có khóa cùng hàng nhưng không phải ô nhập nào của hàng
  function rowSumHTML(row) {
    if (!row.prefix) return '';
    const own = new Set(row.cells.map(c => c.key));
    return (App.res.findings || []).filter(f => (f.keys || []).some(k => k.startsWith(row.prefix)) && !f.keys.some(k => own.has(k)))
      .map(f => `<div class="fe-rowsum"><span class="badge st-${f.status}">${ST_TEXT[f.status] || ''}</span> <span>${esc(f.item)}: <b>${esc(f.meas || f.dev || '')}</b>${f.limit ? `, giới hạn ${esc(f.limit)}` : ''}</span></div>`).join('');
  }
  function chipsHTML(cells) {
    let h = '', last = null;
    cells.forEach((c, i) => {
      const grp = c.grid ? `${c.group ? c.group + ' › ' : ''}${c.gridTitle || c.grid}` : 'Thông số đo';
      if (grp !== last) { h += `${last === null ? '' : '</div>'}<div class="fe-map-t">${esc(grp)}</div><div class="fe-map-g">`; last = grp; }
      const f = val(c.key) ? findingOf(c.key) : null, bad = isBad(c.key);
      h += `<button type="button" class="fe-chip${val(c.key) ? ' on' : ''}${bad ? ' st-warn' : f ? ' st-' + f.status : ''}${i === F.idx ? ' cur' : ''}" data-fe-go="${i}" title="${esc(c.label)}${val(c.key) ? ': ' + esc(val(c.key)) : ''}" aria-label="Ô ${i + 1}: ${esc(c.label)}${val(c.key) ? ', ' + esc(val(c.key)) : ', trống'}">${i + 1}</button>`;
    });
    return h + (last === null ? '' : '</div>');
  }

  // Dải nút hạng mục (thay ô chọn ẩn): mỗi nút ghi số ô đã nhập / tổng; hạng mục không có ô số (ngoại quan, tổ đấu dây,
  // OLTC, ngắn mạch…) vẫn hiện, mờ, bấm là mở trang đầy đủ của hạng mục đó
  function secBarHTML(secs) {
    const has = new Map(secs.map(x => [x.s.id, x]));
    const sk = id => App.res.sec && App.res.sec[id] && App.res.sec[id].skipped;
    const btns = App.schema.sections.map(s => {
      const x = has.get(s.id);
      if (!x) return `<button type="button" class="fe-sec off" data-nav="${s.id}" title="${esc(`${s.no}. ${s.title}`)} — không có ô số nhập từng ô, nhập ở trang đầy đủ">${esc(String(s.no))}. ${esc(s.title)} <span class="fe-sec-n">trang đầy đủ${Icons.svg('chevron-right')}</span></button>`;
      const done = FieldEntry.filled(allCells(s.id), App.state.v, judged);
      return `<button type="button" class="fe-sec${s.id === F.sec ? ' on' : ''}${done >= x.n ? ' full' : ''}${sk(s.id) ? ' skip' : ''}" data-fe-sec="${s.id}" aria-pressed="${s.id === F.sec}" title="${esc(`${s.no}. ${s.title}`)}${sk(s.id) ? ' (không thực hiện)' : ''}">${esc(String(s.no))}. ${esc(s.title)} <span class="fe-sec-n">${done}/${x.n}</span></button>`;
    }).join('');
    return `<div class="fe-secbar" role="group" aria-label="Hạng mục">${btns}</div>`;
  }
  function setSec(id) { F.sec = id; F.grid = ''; F.idx = 0; save(); App.renderMain(); }

  // bảng theo nấc ghi tên hàng chỉ có số ("5", "9a"): đọc rời khỏi bảng thì thêm chữ Nấc
  const rowName = c => (/nấc/i.test(c.gridTitle) && /^\d+[a-z]?$/i.test(c.rowLabel) ? `Nấc ${c.rowLabel}` : c.rowLabel);
  const nameOf = row => (row.grid ? rowName(row.cells[0]) : row.label);
  const labelHTML = c => (c.kind === 'cell' ? `<span class="fe-row">${esc(rowName(c))}</span><span class="fe-col">${esc(c.colLabel)}</span>` : `<span class="fe-col">${esc(c.label)}</span>`);
  function render() {
    const { secs, all, grids, cells } = list();
    if (!secs.length) return '<section class="panel"><div class="panel-head"><span class="secno">HT</span><h2>Nhập hiện trường</h2></div><div class="empty">Biên bản này không có ô số liệu để nhập theo từng ô.</div></section>';
    const c = cells[F.idx], sec = App.schema.sections.find(s => s.id === F.sec);
    const skipped = App.res.sec && App.res.sec[F.sec] && App.res.sec[F.sec].skipped;
    const n = cells.length, done = FieldEntry.filled(cells, App.state.v, judged);
    const voice = !!window.VoiceInput, on = voice && VoiceInput.active;
    let h = `<div class="panel-head ph"><span class="secno">HT</span><div class="ph-title"><h2>Nhập hiện trường</h2><span class="en">Field entry</span></div><span class="spacer"></span>${ViewPrefs.pickerHTML('field')}</div>`;
    if (style() !== 'cell') return bigHTML(h, { secs, all, grids, cells, c, sec, skipped, n, done, voice, on });
    h += secBarHTML(secs);
    h += `<div class="fe-top"><label class="field"><span>Bảng</span><select data-fe-sel="grid"><option value="">Tất cả bảng (${all.length} ô)</option>${grids.map(([id, t]) => `<option value="${esc(id)}" ${id === F.grid ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label></div>`;
    if (skipped) h += '<div class="callout warn">Hạng mục đang <b>không thực hiện</b> — số liệu nhập vẫn lưu nhưng không đánh giá. Tích “Thực hiện” ở trang đầy đủ của hạng mục.</div>';
    h += `<div class="fe-progress"><span><b>${done}/${n}</b> ô đã nhập</span><span class="wf-meter" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}" aria-label="${done}/${n} ô"><span data-sv="--pct:${n ? Math.round(done / n * 100) : 0}%"></span></span></div>`;
    h += `<div class="fe-card">
      <div class="fe-pos">Ô <b data-fe-pos>${F.idx + 1}</b>/${n}<span class="fe-crumb" data-fe-crumb>${esc(c.grid ? `${c.group ? c.group + ' › ' : ''}${c.gridTitle}` : (c.group || sec.title))}</span></div>
      <div class="fe-label" data-fe-label>${labelHTML(c)}</div>
      <input class="fe-input" data-k="${esc(c.key)}" data-fe="cell" value="${esc(val(c.key))}" inputmode="${on ? 'none' : 'decimal'}" enterkeyhint="next" autocomplete="off" aria-label="${esc(c.label)}" aria-describedby="feStatus">
      <div class="fe-status" id="feStatus" aria-live="polite" data-fe-status>${statusHTML(c)}</div>
      <div class="fe-heard" aria-live="polite" data-fe-heard></div>
    </div>`;
    h += `<div class="fe-nav"><button type="button" class="btn fe-big" data-fe-act="prev" aria-label="Ô trước">◀ Trước</button>`
      + (voice ? `<button type="button" class="btn fe-big${on ? ' primary' : ''}" data-voice="continuous" aria-pressed="${on}" title="Đọc số bằng giọng nói, tự sang ô kế">${VoiceInput.label(on)}</button>` : '')
      + `<button type="button" class="btn fe-big primary" data-fe-act="next" aria-label="Ô tiếp">Tiếp ▶</button></div>`;
    h += `<div class="fe-aux"><button type="button" class="btn small" data-fe-act="empty">Ô trống kế tiếp</button><button type="button" class="btn small" data-fe-act="clear">Xóa ô</button>`
      + (c.kind === 'cell' ? `<button type="button" class="btn small" data-fe-act="order" title="Đổi thứ tự đi ô của bảng này">Thứ tự: ${(F.order[c.grid] || 'auto') === 'auto' ? 'tự động' : F.order[c.grid] === 'row' ? 'theo hàng' : 'theo cột'}</button>` : '')
      + `<button type="button" class="btn small" data-nav="${F.sec}">Trang đầy đủ</button></div>`;
    h += voice ? `<div class="fe-voiceopt">${VoiceInput.readbackHTML()}</div>` : '';
    h += voice ? '<div class="hint-text" data-notip>Đọc số hoặc lệnh <b>bỏ qua</b>, <b>lùi</b>, <b>xóa</b>, <b>dừng</b>.' + Tip.icon('Đọc số như “bốn nghìn năm trăm”, “không phẩy ba lăm”, “2 phẩy 5”. Mỗi số nhận được: tiếng bíp, rung (Android), ô nháy xanh; không hiểu: hai tiếng bíp thấp. Cần mạng và cho phép micro; trang phải mở qua https.') + '</div>'
      : '<div class="hint-text">Trình duyệt này không hỗ trợ nhập bằng giọng nói (dùng Chrome / Edge / Safari).</div>';
    h += `<details class="fe-mapbox" ${n <= 60 ? 'open' : ''}><summary>Bản đồ ô — chạm để nhảy tới ô</summary><div class="fe-map">${chipsHTML(cells)}</div></details>`;
    return `<section class="panel fe" data-fe-page>${h}</section>`;
  }

  // ===== Hai kiểu ô lớn: 'pad' (bàn phím số của app, bấm được khi đeo găng) và 'row' (cả hàng một lần) =====
  const crumbOf = (c, sec) => (c.grid ? `${c.group ? c.group + ' › ' : ''}${c.gridTitle}` : (c.group || (sec && sec.title) || ''));
  const shortCol = c => c.colLabel.replace(/\s*\([^)]*\)\s*$/, '');
  const curRow = cells => { const rows = FieldEntry.rows(cells), i = Math.max(0, rows.findIndex(r => r.cells.includes(cells[F.idx]))); return { rows, i, row: rows[i] }; };
  const progressHTML = (done, n) => `<div class="fe-progress"><span><b>${done}/${n}</b> ô đã nhập</span><span class="wf-meter" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}" aria-label="${done}/${n} ô"><span data-sv="--pct:${n ? Math.round(done / n * 100) : 0}%"></span></span></div>`;
  const statusCls = key => { if (!val(key)) return ''; if (isBad(key)) return ' st-warn'; const f = findingOf(key); return f ? ` st-${f.status}` : ''; };
  // các ô cùng hàng (vd 3 pha của nấc): chạm để chuyển, thấy luôn số đã nhập
  function sibsHTML(cells) {
    const { row } = curRow(cells);
    if (!row || !row.grid || row.cells.length < 2 || row.cells.length > 6) return '';
    return row.cells.map(x => `<button type="button" class="fe-sib${statusCls(x.key)}" data-fe-key="${esc(x.key)}" aria-pressed="${x === cells[F.idx]}">${esc(shortCol(x))}<b>${esc(val(x.key)) || 'trống'}</b></button>`).join('');
  }
  function padHTML(m) {
    const { c, sec, voice, on } = m;
    const K = (k, t, cls, lbl) => `<button type="button" class="fe-key${cls ? ' ' + cls : ''}" data-fe-pad="${k}"${lbl ? ` aria-label="${lbl}"` : ''}>${t}</button>`;
    return `<div class="fe-card fe-padcard">
      <div class="fe-pos">Ô <b data-fe-pos>${F.idx + 1}</b>/${m.n}<span class="fe-crumb" data-fe-crumb>${esc(crumbOf(c, sec))}</span></div>
      <div class="fe-label" data-fe-label>${labelHTML(c)}</div>
      <div class="fe-sibs" role="group" aria-label="Các ô cùng hàng" data-fe-sibs>${sibsHTML(m.cells)}</div>
      <input class="fe-input" data-k="${esc(c.key)}" data-fe="cell" data-fe-nokb value="${esc(val(c.key))}" inputmode="none" enterkeyhint="next" autocomplete="off" aria-label="${esc(c.label)}" aria-describedby="feStatus">
      <div class="fe-status" id="feStatus" aria-live="polite" data-fe-status>${statusHTML(c)}</div>
      <div class="fe-heard" aria-live="polite" data-fe-heard></div>
    </div>
    <div class="fe-pad" role="group" aria-label="Bàn phím số">${K(7, 7)}${K(8, 8)}${K(9, 9)}${K('del', `${Icons.svg('undo-2')}Xóa`, 'fn', 'Xóa một ký tự')}
      ${K(4, 4)}${K(5, 5)}${K(6, 6)}${voice ? `<button type="button" class="fe-key fn${on ? ' primary' : ''}" data-voice="continuous" aria-pressed="${on}">${VoiceInput.label(on)}</button>` : '<button type="button" class="fe-key fn" data-fe-act="empty">Ô trống</button>'}
      ${K(1, 1)}${K(2, 2)}${K(3, 3)}<button type="button" class="fe-key go" data-fe-act="next">Tiếp</button>
      ${K(',', ',', '', 'Dấu phẩy')}${K(0, 0)}<button type="button" class="fe-key fn" data-fe-act="prev">Trước</button></div>
    <div class="fe-aux">${K('-', 'Dấu −', 'aux', 'Dấu âm')}${K('>', 'Dấu &gt;', 'aux', 'Dấu lớn hơn')}<button type="button" class="btn small" data-fe-act="clear">Xóa cả ô</button>${voice ? '<button type="button" class="btn small" data-fe-act="empty">Ô trống kế tiếp</button>' : ''}<button type="button" class="btn small" data-nav="${F.sec}">Trang đầy đủ</button></div>`;
  }
  const nextRowText = (rows, i) => (i < rows.length - 1 ? `Tiếp: ${esc(nameOf(rows[i + 1]))}` : 'Xong bảng này');
  function rowInputHTML(x, j, last, on) {
    const id = `feR${j}`;
    return `<div class="fe-rf"><label for="${id}" data-fe-rl="${j}">${esc(x.kind === 'cell' ? x.colLabel : x.label)}</label>`
      + `<input id="${id}" class="fe-input" data-k="${esc(x.key)}" data-fe="row" value="${esc(val(x.key))}" inputmode="${on ? 'none' : 'decimal'}" enterkeyhint="${last ? 'done' : 'next'}" autocomplete="off" aria-label="${esc(x.label)}" aria-describedby="${id}s">`
      + `<div class="fe-line" id="${id}s" data-fe-line="${j}">${lineHTML(x)}</div></div>`;
  }
  // bảng xem lại các hàng của cùng bảng số liệu: chạm tên hàng để mở
  function rowsTableHTML(rows, i) {
    const g = rows[i].grid, same = rows.filter(r => r.grid === g);
    if (!g || same.length < 2) return '';
    const cols = [...new Map(same.flatMap(r => r.cells).sort((a, b) => a.col - b.col).map(x => [x.col, shortCol(x)])).entries()];
    return `<div class="fe-rows"><table><thead><tr><th scope="col"><span class="sr-only">Hàng</span></th>${cols.map(([, t]) => `<th scope="col">${esc(t)}</th>`).join('')}</tr></thead><tbody>`
      + same.map(r => `<tr${r === rows[i] ? ' class="on" aria-current="true"' : ''}><th scope="row"><button type="button" data-fe-key="${esc(r.cells[0].key)}">${esc(r.label)}</button></th>`
        + cols.map(([k]) => { const x = r.cells.find(y => y.col === k); return x ? `<td class="${statusCls(x.key).trim()}">${esc(val(x.key)) || '<span class="fe-dot" aria-label="trống">·</span>'}</td>` : '<td></td>'; }).join('') + '</tr>').join('')
      + '</tbody></table></div>';
  }
  function rowHTML(m) {
    const { rows, i, row } = curRow(m.cells);
    return `<div class="fe-card fe-rowcard"><div class="fe-pos"><span class="fe-crumb" data-fe-crumb>${esc(crumbOf(m.c, m.sec))}</span></div>
      <div class="fe-rowhead"><button type="button" class="btn fe-big" data-fe-row="-1" aria-label="Hàng trước" ${i ? '' : 'disabled'}>${Icons.svg('chevron-left')}</button><h3 data-fe-rowname>${esc(nameOf(row))}</h3><button type="button" class="btn fe-big" data-fe-row="1" aria-label="Hàng sau" ${i < rows.length - 1 ? '' : 'disabled'}>${Icons.svg('chevron-right')}</button></div>
      <div class="fe-rfs">${row.cells.map((x, j) => rowInputHTML(x, j, j === row.cells.length - 1, m.on)).join('')}</div>
      <div data-fe-rowsum aria-live="polite">${rowSumHTML(row)}</div>
      <div class="fe-heard" aria-live="polite" data-fe-heard></div>
      <button type="button" class="btn fe-big primary fe-rownext" data-fe-row="1">${nextRowText(rows, i)}</button></div>
    <div class="fe-aux">${m.voice ? `<button type="button" class="btn small${m.on ? ' primary' : ''}" data-voice="continuous" aria-pressed="${m.on}">${VoiceInput.label(m.on)}</button>` : ''}<button type="button" class="btn small" data-fe-act="empty">Ô trống kế tiếp</button><button type="button" class="btn small" data-nav="${F.sec}">Trang đầy đủ</button></div>
    <div data-fe-rowtable>${rowsTableHTML(rows, i)}</div>`;
  }
  function bigHTML(head, m) {
    const { secs, all, grids } = m;
    let h = head + `<div class="fe-top fe-top2"><label class="field"><span>Hạng mục</span><select data-fe-sel="sec">${secs.map(x => `<option value="${esc(x.s.id)}" ${x.s.id === F.sec ? 'selected' : ''}>${esc(`${x.s.no}. ${x.s.title}`)} (${FieldEntry.filled(allCells(x.s.id), App.state.v, judged)}/${x.n})</option>`).join('')}</select></label>`
      + `<label class="field"><span>Bảng</span><select data-fe-sel="grid"><option value="">Tất cả bảng (${all.length} ô)</option>${grids.map(([id, t]) => `<option value="${esc(id)}" ${id === F.grid ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label></div>`;
    if (m.skipped) h += '<div class="callout warn">Hạng mục đang <b>không thực hiện</b>: số liệu nhập vẫn lưu nhưng không đánh giá.</div>';
    h += progressHTML(m.done, m.n);
    h += style() === 'pad' ? padHTML(m) : rowHTML(m);
    return `<section class="panel fe fes-${style()}" data-fe-page>${h}</section>`;
  }
  // ô nhập đang đứng
  function input() {
    if (style() !== 'row') return document.querySelector('#main input[data-fe="cell"]');
    const c = list().cells[F.idx];
    return c ? document.querySelector(`#main input[data-fe="row"][data-k="${CSS.escape(c.key)}"]`) : null;
  }
  // Bàn phím số của app ghi vào ô bằng sự kiện input như gõ tay; "change" (mốc hoàn tác) phát khi rời ô
  let fresh = true, dirty = false;
  function commit() {
    if (!dirty) return;
    dirty = false;
    const inp = input();
    if (inp) inp.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function padKey(k) {
    const inp = input();
    if (!inp) return;
    const v = FieldEntry.press(inp.value, k, fresh);
    fresh = false;
    if (v === inp.value) return;
    inp.value = v; dirty = true;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  }
  // Đổi hàng tại chỗ khi hai hàng có cùng số ô (giữ bàn phím trên điện thoại); khác số ô thì vẽ lại trang
  function paintRow(focus) {
    const { cells } = list(), { rows, i, row } = curRow(cells), inps = [...document.querySelectorAll('#main input[data-fe="row"]')];
    if (!row) return;
    save();
    if (!inps.some(x => x.dataset.k === cells[F.idx].key)) {
      if (inps.length !== row.cells.length) { App.renderMain(); const t = input(); if (focus && t) { t.focus({ preventScroll: true }); t.select?.(); } return; }
      const sec = App.schema.sections.find(s => s.id === F.sec), page = document.querySelector('[data-fe-page]');
      row.cells.forEach((x, j) => {
        const inp = inps[j];
        inp.dataset.k = x.key; inp.value = val(x.key); inp.setAttribute('aria-label', x.label);
        inp.classList.remove('st-pass', 'st-warn', 'st-fail', 'st-missing', 'st-info', 'inp-nan'); inp.removeAttribute('aria-invalid'); inp.title = '';
        ['pass', 'warn', 'fail', 'missing'].forEach(s => { if (statusCls(x.key) === ` st-${s}`) inp.classList.add(`st-${s}`); });
        page.querySelector(`[data-fe-rl="${j}"]`).textContent = x.kind === 'cell' ? x.colLabel : x.label;
      });
      page.querySelector('[data-fe-crumb]').textContent = crumbOf(cells[F.idx], sec);
      page.querySelector('[data-fe-rowname]').textContent = nameOf(row);
      page.querySelector('.fe-rownext').innerHTML = nextRowText(rows, i);
      page.querySelector('.fe-rowhead [data-fe-row="-1"]').disabled = !i;
      page.querySelector('.fe-rowhead [data-fe-row="1"]').disabled = i >= rows.length - 1;
    }
    refresh();
    const t = input();
    if (focus && t) { if (document.activeElement === t) t.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); t.focus({ preventScroll: true }); t.select?.(); }
  }
  function stepRow(d) {
    const { cells } = list(), { rows, i } = curRow(cells), t = rows[i + d];
    if (!t) { if (d > 0) { F.idx = cells.length - 1; step(1); } return; }
    F.idx = cells.indexOf(t.cells[0]);
    paintRow(true);
    const card = document.querySelector('.fe-rowcard');
    if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start' });
  }

  // Đổi ô tại chỗ (không vẽ lại trang) để giữ bàn phím trên điện thoại
  function paint(focus) {
    if (style() === 'row') { paintRow(focus); return; }
    fresh = true;
    const inp = document.querySelector('#main input[data-fe="cell"]');
    if (!inp) return;
    const { cells } = list(), c = cells[F.idx];
    if (!c) return;
    if (inp.dataset.k !== c.key) {
      inp.dataset.k = c.key; inp.value = val(c.key); inp.setAttribute('aria-label', c.label);
      inp.classList.remove('st-pass', 'st-warn', 'st-fail', 'st-missing', 'st-info'); inp.removeAttribute('aria-invalid'); inp.title = '';
      const sec = App.schema.sections.find(s => s.id === F.sec);
      document.querySelector('[data-fe-pos]').textContent = F.idx + 1;
      document.querySelector('[data-fe-crumb]').textContent = c.grid ? `${c.group ? c.group + ' › ' : ''}${c.gridTitle}` : (c.group || (sec && sec.title) || '');
      document.querySelector('[data-fe-label]').innerHTML = labelHTML(c);
      // ô mới: báo cho app (mốc hoàn tác của ô, trạng thái đánh giá)
      inp.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    }
    refresh();
    if (focus) { inp.focus({ preventScroll: true }); inp.select?.(); }
    save();
  }
  // Sau mỗi lần đánh giá lại (app gọi): cập nhật trạng thái, tiến độ, bản đồ ô
  function refresh() {
    const page = document.querySelector('[data-fe-page]');
    if (!page) return;
    const { cells } = list(), c = cells[F.idx];
    const st = page.querySelector('[data-fe-status]'); if (st) st.innerHTML = statusHTML(c);
    const sib = page.querySelector('[data-fe-sibs]'); if (sib) sib.innerHTML = sibsHTML(cells);
    if (style() === 'row' && c) {
      const { rows, i, row } = curRow(cells);
      row.cells.forEach((x, j) => { const el = page.querySelector(`[data-fe-line="${j}"]`); if (el) el.innerHTML = lineHTML(x); });
      page.querySelector('[data-fe-rowsum]').innerHTML = rowSumHTML(row);
      page.querySelector('[data-fe-rowtable]').innerHTML = rowsTableHTML(rows, i);
    }
    const n = cells.length, done = FieldEntry.filled(cells, App.state.v, judged);
    const pr = page.querySelector('.fe-progress');
    if (pr) { pr.querySelector('b').textContent = `${done}/${n}`; const m = pr.querySelector('.wf-meter'); m.setAttribute('aria-valuenow', done); m.firstElementChild.style.setProperty('--pct', `${n ? Math.round(done / n * 100) : 0}%`); }
    const map = page.querySelector('.fe-map'); if (map) map.innerHTML = chipsHTML(cells);
  }
  function step(d) {
    commit();
    const { cells } = list();
    if (d > 0 && F.idx >= cells.length - 1) {
      const e = FieldEntry.nextEmpty(cells, App.state.v, F.idx, judged);
      if (e >= 0) { App.toast(`Hết bảng — còn ô ${isBad(cells[e].key) ? 'chưa phải số' : 'trống'} (ô ${e + 1}). Bấm “Ô trống kế tiếp”.`); return; }
      // hết hạng mục (đã nhập đủ, đang xem tất cả bảng): sang hạng mục kế có ô số
      const { secs } = list(), i = secs.findIndex(x => x.s.id === F.sec), nx = !F.grid && i >= 0 ? secs[i + 1] : null;
      if (!nx) { App.toast(F.grid ? 'Đã nhập hết các ô của bảng này.' : 'Đã nhập hết các ô của hạng mục cuối.'); return; }
      App.toast(`Đã nhập hết — sang hạng mục ${nx.s.no}. ${nx.s.title}`);
      setSec(nx.s.id);
      return;
    }
    F.idx = Math.max(0, Math.min(cells.length - 1, F.idx + d));
    paint(true);
  }
  function go(i) { commit(); F.idx = i; paint(true); }
  // mở trang ở một hạng mục (nút trên trang đầy đủ)
  function open(secId) { if (secId) { F.sec = secId; F.grid = ''; F.idx = 0; } save(); App.go('field'); }

  function afterRender() {
    // điện thoại: dải hạng mục cuộn ngang một hàng — đưa hạng mục đang nhập vào tầm nhìn (chỉ cuộn dải, không cuộn trang)
    const on = document.querySelector('#main .fe-sec.on'), bar = on && on.parentElement;
    if (bar && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = Math.max(0, on.offsetLeft - bar.offsetLeft - 12);
    const inp = input();
    fresh = true; dirty = false;
    // bàn phím số của app không gọi bàn phím máy nên đưa con trỏ vào ô ngay cả trên màn cảm ứng
    if (inp && (style() === 'pad' || !matchMedia('(pointer: coarse)').matches)) { inp.focus({ preventScroll: true }); if (style() !== 'cell') inp.select?.(); }
    if (inp) inp.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    // điện thoại, kiểu bàn phím số: đưa ô và bàn phím vào cùng một màn (App.go cuộn về đầu trang ngay sau khi vẽ nên đợi một nhịp)
    const card = document.querySelector('.fe-padcard');
    if (card && matchMedia('(max-width: 700px)').matches) requestAnimationFrame(() => { if (card.isConnected) card.scrollIntoView({ block: 'start' }); });
  }

  // bấm phím số không làm ô mất con trỏ; bấm ra ngoài bàn phím số thì ghi mốc hoàn tác của ô trước
  document.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.fe-pad, .fe-aux [data-fe-pad]')) e.preventDefault(); });
  document.addEventListener('click', e => { if (dirty && !e.target.closest('[data-fe-pad]')) commit(); }, true);
  document.addEventListener('focusin', e => {
    if (!e.target.matches || !e.target.matches('#main input[data-fe="row"]')) return;
    const i = list().cells.findIndex(c => c.key === e.target.dataset.k);
    if (i >= 0 && i !== F.idx) { F.idx = i; save(); }
  });
  document.addEventListener('input', e => { if (e.isTrusted && e.target.matches && e.target.matches('#main input[data-fe-nokb]')) fresh = false; });
  // đổi kiểu hiển thị: giữ đúng ô đang đứng (mỗi kiểu có thứ tự đi ô riêng)
  document.addEventListener('view:change', e => {
    if (e.detail.screen !== 'field') return;
    as = e.detail.from; const c = list().cells[F.idx];
    as = null; if (c) F.idx = Math.max(0, list().cells.findIndex(x => x.key === c.key));
    save();
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-fe-act], [data-fe-go], [data-fe-open], [data-fe-sec], [data-fe-pad], [data-fe-key], [data-fe-row]');
    if (!b) return;
    if (b.dataset.fePad !== undefined) { padKey(b.dataset.fePad); return; }
    if (b.dataset.feKey !== undefined) { const i = list().cells.findIndex(c => c.key === b.dataset.feKey); if (i >= 0) go(i); return; }
    if (b.dataset.feRow !== undefined) { stepRow(+b.dataset.feRow); return; }
    if (b.dataset.feSec !== undefined) { setSec(b.dataset.feSec); return; }
    if (b.dataset.feOpen !== undefined) { open(b.dataset.feOpen); return; }
    if (b.dataset.feGo !== undefined) { go(+b.dataset.feGo); return; }
    const act = b.dataset.feAct;
    if (act === 'prev') step(-1);
    else if (act === 'next') step(1);
    else if (act === 'empty') { const { cells } = list(); const i = FieldEntry.nextEmpty(cells, App.state.v, F.idx, judged); if (i < 0) App.toast('Đã nhập hết các ô.'); else go(i); }
    else if (act === 'clear') { const inp = input(); if (inp) { inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); inp.focus(); } }
    else if (act === 'order') {
      const { cells } = list(), c = cells[F.idx], cur = F.order[c.grid] || 'auto';
      F.order[c.grid] = cur === 'auto' ? 'row' : cur === 'row' ? 'col' : 'auto';
      // giữ nguyên ô đang xem sau khi đổi thứ tự
      const after = list().cells; F.idx = Math.max(0, after.findIndex(x => x.key === c.key)); save(); App.renderMain();
    }
  });
  document.addEventListener('change', e => {
    const s = e.target.closest && e.target.closest('[data-fe-sel]');
    if (!s) return;
    if (s.dataset.feSel === 'sec') { F.sec = s.value; F.grid = ''; } else F.grid = s.value;
    F.idx = 0; save(); App.renderMain();
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.matches || !e.target.matches('#main input[data-fe]')) return;
    e.preventDefault();
    // Enter: ghi ô (change) rồi sang ô kế; Shift+Enter lùi
    dirty = false;
    e.target.dispatchEvent(new Event('change', { bubbles: true }));
    step(e.shiftKey ? -1 : 1);
  });
  document.addEventListener('voice:heard', e => {
    const box = document.querySelector('[data-fe-heard]');
    if (!box) return;
    const d = e.detail || {};
    box.textContent = d.error ? `Nghe: “${d.text}” — ${d.error}` : d.cmd ? `Lệnh: ${d.text}` : `Nghe: “${d.text}” → ${d.value}`;
    box.classList.toggle('bad', !!d.error);
  });
  document.addEventListener('voice:state', () => {
    if (!document.querySelector('[data-fe-page]')) return;
    document.querySelectorAll('[data-fe-page] [data-voice]').forEach(b => { b.classList.toggle('primary', VoiceInput.active); });
  });

  window.FieldUI = { render, afterRender, refresh, step, go, open, input };
})();
