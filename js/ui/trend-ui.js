// Trang Xu hướng (X46): chọn thiết bị, hạng mục, pha, khung thời gian; bảng đánh giá xu hướng từng chuỗi (TrendEval);
// đồ thị từng chuỗi đã chọn (giá trị hoặc % so với khởi đầu), bật/tắt dự báo; xuất bảng .xlsx và ảnh .png từng đồ thị.
// Phần vẽ đồ thị chuyển từ db-ui.js. Hành động dbTrendOf / dbTrendBack (DbUI) gọi sang đây.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => App.esc(s);
  const fmt = (x, d) => (x === null || x === undefined || x === '' || !Number.isFinite(Number(x)) ? '' : Common.fmt(Number(x), d));
  const vn = d => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
  const ST = { pass: 'Đạt', warn: 'Cần xem xét', fail: 'Không đạt', missing: 'Thiếu dữ liệu', info: 'Tham khảo' };
  const CUR_LABEL = 'Biên bản đang nhập';
  const MAX_CHARTS = 12;
  let clipSeq = 0;

  // ------------------------------------------------------------------ màu, ký hiệu (token CSS css/app/01-tokens.css)
  const PHASES = ['A', 'B', 'C', 'N'], N_SERIES = 6;
  function token(name) {
    return typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement).getPropertyValue(name).trim() : '';
  }
  function phaseColor(ph) {
    const k = String(ph || '').trim().toUpperCase();
    return PHASES.includes(k) ? token(`--ph-${k.toLowerCase()}`) || 'currentColor' : '';
  }
  const seriesColor = j => token(`--series-${j % N_SERIES + 1}`) || 'currentColor';
  // Ký hiệu điểm: pha A tròn, B vuông, C tam giác (không phân biệt chỉ bằng màu, WCAG 1.4.1 / 1.4.11); xuất xưởng rỗng; đang nhập hình thoi.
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
  function marker(shape, cx, cy, r, attrs, inner = '') {
    const p = pts => `<polygon points="${pts.map(([x, y]) => `${(cx + x).toFixed(1)},${(cy + y).toFixed(1)}`).join(' ')}" ${attrs}>${inner}</polygon>`;
    if (shape === 'square') { const s = r * 0.9; return p([[-s, -s], [s, -s], [s, s], [-s, s]]); }
    if (shape === 'triangle') { const s = r * 1.25; return p([[0, -s], [s, s * 0.75], [-s, s * 0.75]]); }
    if (shape === 'tri-down') { const s = r * 1.25; return p([[0, s], [s, -s * 0.75], [-s, -s * 0.75]]); }
    return `<circle cx="${cx}" cy="${cy}" r="${r}" ${attrs}>${inner}</circle>`;
  }
  const legendMark = (shape, col, hollow) => `<svg class="lg-mark" viewBox="0 0 14 14" aria-hidden="true" focusable="false">${marker(shape, 7, 7, 4.2,
    hollow ? `class="tc-hollow"${col ? ` stroke="${col}"` : ''} stroke-width="1.8"` : `fill="${col}" class="tc-mark"`)}</svg>`;
  function lineColors(lines, names) {
    const used = new Set(), out = {};
    let j = 0;
    names.forEach(n => {
      const pc = phaseColor(lines[n][0] && lines[n][0].phase);
      if (pc && !used.has(pc)) { out[n] = pc; used.add(pc); } else out[n] = seriesColor(j++);
    });
    return out;
  }
  function spread(items, gap, lo, hi) {
    items.sort((a, b) => a.y - b.y);
    items.forEach((it, i) => { it.y = Math.max(it.y, lo, i ? items[i - 1].y + gap : lo); });
    for (let i = items.length - 1; i >= 0; i--) items[i].y = Math.min(items[i].y, i < items.length - 1 ? items[i + 1].y - gap : hi);
    return items;
  }

  // ------------------------------------------------------------------ trạng thái
  const WINDOWS = [['base', 'Từ mốc khởi đầu'], ['all', 'Tất cả các lần đo'], ['y3', '3 năm gần nhất'], ['y6', '6 năm gần nhất'], ['y10', '10 năm gần nhất'], ['custom', 'Tự chọn từ – đến']];
  const LVL_FILTER = [['', 'Tất cả mức'], ['attn', 'Cần chú ý (vượt, xem xét, dự báo, xu hướng)'], ['exceeded', 'Đã vượt ngưỡng'], ['review', 'Cần xem xét'], ['predicted', 'Dự báo chạm ngưỡng'],
    ['trend', 'Có xu hướng'], ['stable', 'Ổn định'], ['ref', 'Tham khảo (chưa có ngưỡng xu hướng)'], ['insufficient', 'Chưa đủ số liệu'], ['phase', 'Lệch giữa các pha vượt tiêu chí']];
  const T = {
    equipment: null, eqErr: null, eqId: '', eqQ: '', sub: '', bay: '', withChildren: true, data: null, dataErr: null, loadedFor: '',
    win: 'base', from: '', to: '', fcOn: true, fcYears: 'cycle', axis: 'value', items: null, phases: null, lvl: '',
    picked: [], autoPick: true, pending: null, back: null, current: null, ctx: null,
  };
  // Số năm dự báo: theo chu kỳ thí nghiệm định kỳ của hạng mục (mặc định) hoặc chọn 1 / 3 / 6 năm cho mọi chuỗi
  const FC_YEARS = [['cycle', 'Theo chu kỳ QĐ 1901'], [1, '1 năm'], [3, '3 năm'], [6, '6 năm']];
  const E = () => window.TrendEval;

  // ------------------------------------------------------------------ dựng trang
  function render() {
    let h = `<div class="panel-head ph"><span class="secno">↗</span><div class="ph-title"><h2>Xu hướng số liệu thí nghiệm</h2><span class="en">FAT → sau lắp đặt → định kỳ</span></div>`
      + (T.back ? `<span class="spacer"></span><button type="button" class="btn small" data-act="dbTrendBack">${Icons.svg('arrow-left')}Về ô vừa xem (${esc(T.back.label)})</button>` : '') + '</div>';
    if (!DB.user) return `<section class="panel">${h}${States.empty('Đăng nhập CSDL để xem xu hướng.', { label: 'Đăng nhập CSDL', nav: 'db' })}</section>`;
    h += '<div class="tr-loc">'
      + `<div class="field"><label for="trEqQ">Tìm</label><input type="search" id="trEqQ" placeholder="Số chế tạo, trạm, ngăn…" value="${esc(T.eqQ)}"></div>`
      + `<div class="field"><label for="trSub">Trạm</label><select id="trSub">${subOptions()}</select></div>`
      + `<div class="field"><label for="trBay">Ngăn</label><select id="trBay">${bayOptions()}</select></div>`
      + `<div class="field tr-eqf"><label for="trEq">Thiết bị</label><select id="trEq">${eqOptions()}</select>${kidsHTML()}</div>`
      + `<div class="field" id="trPhF" ${phaseList().length > 1 ? '' : 'hidden'}><label for="trPh">Pha</label><select id="trPh">${phOptions()}</select></div>`
      + '</div>';
    h += '<div class="fields tr-ctl">';
    h += `<div class="field"><label for="trWin">Khung thời gian</label><select id="trWin">${WINDOWS.map(([v, t]) => `<option value="${v}" ${v === T.win ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
    h += `<div class="field tr-dates" ${T.win === 'custom' ? '' : 'hidden'}><label for="trFrom">Từ ngày – đến ngày</label><div class="tr-eq"><input type="date" id="trFrom" value="${esc(T.from)}" aria-label="Từ ngày"><input type="date" id="trTo" value="${esc(T.to)}" aria-label="Đến ngày"></div></div>`;
    h += `<div class="field"><div class="tr-lblrow"><label for="trYears">Dự báo</label><label class="tr-check"><input type="checkbox" id="trFc" ${T.fcOn ? 'checked' : ''}> Bật</label></div>`
      + `<select id="trYears" ${T.fcOn ? '' : 'disabled'} aria-label="Số năm dự báo">${FC_YEARS.map(([v, t]) => `<option value="${v}" ${String(v) === String(T.fcYears) ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`;
    h += `<div class="field"><label for="trAxis">Trục giá trị</label><select id="trAxis"><option value="value" ${T.axis === 'value' ? 'selected' : ''}>Giá trị đo (quy đổi)</option><option value="pct" ${T.axis === 'pct' ? 'selected' : ''}>% so với giá trị khởi đầu</option></select></div>`;
    h += '</div>';
    h += '<div class="callout">So sánh theo giá trị quy đổi chuẩn khi có (R cách điện, tgδ @20 °C; R một chiều @75 °C). % thay đổi tính so với giá trị khởi đầu: '
      + 'lần sau sửa chữa được lấy làm khởi đầu mới → xuất xưởng → sau lắp đặt → lần đo xa nhất (cột “So với” ghi rõ đang so với lần nào). Ngưỡng xu hướng chỉ có ở các hạng mục QĐ 1901 quy định so với giá trị khởi đầu; '
      + 'hạng mục chưa có quy định ghi “Tham khảo” (vẫn hiện hướng tăng / giảm) và chờ bổ sung ngưỡng. Cột “Giữa các pha” so các pha cùng lần đo theo tiêu chí QĐ 1901 nếu có. '
      + 'Đánh giá cuối cùng vẫn phải xét tổng thể theo Điều 3 QĐ 1901.</div>';
    return `<section class="panel tr">${h}<div id="trBody">${bodyHTML()}</div></section>`;
  }
  function eqLabel(e) { return `${e.class_code || ''} · ${e.serial_no || ''}${e.name ? ' — ' + e.name : ''}`; }
  function eqGroup(e) { return e.bay_code ? `${e.substation_name || ''} · ${e.bay_code}` : 'Chưa gắn ngăn lộ'; }
  // Trạm → ngăn → thiết bị: mỗi ô chỉ hiện lựa chọn khớp ô tìm và các ô phía trước
  const NO_SUB = '(Chưa gắn trạm)', NO_BAY = '(Chưa gắn ngăn)';
  const subOf = e => e.substation_name || NO_SUB, bayOf = e => e.bay_code || NO_BAY;
  const fold = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
  const byVi = (a, b) => String(a).localeCompare(String(b), 'vi', { numeric: true });
  function mains(level) {
    const q = fold(T.eqQ);
    return (T.equipment || []).filter(e => !e.parent_id)
      .filter(e => !q || fold(`${eqLabel(e)} ${subOf(e)} ${bayOf(e)} ${e.bay_name || ''}`).includes(q))
      .filter(e => level < 1 || !T.sub || subOf(e) === T.sub)
      .filter(e => level < 2 || !T.bay || bayOf(e) === T.bay);
  }
  const uniq = a => [...new Set(a)].sort(byVi);
  function subOptions() {
    if (!T.equipment) return '<option>Đang tải…</option>';
    const subs = uniq(mains(0).map(subOf).concat(T.sub ? [T.sub] : []));
    return `<option value="">Tất cả trạm (${subs.length})</option>` + subs.map(v => `<option value="${esc(v)}" ${v === T.sub ? 'selected' : ''}>${esc(v)}</option>`).join('');
  }
  function bayOptions() {
    if (!T.equipment) return '<option>Đang tải…</option>';
    const bays = uniq(mains(1).map(bayOf).concat(T.bay ? [T.bay] : []));
    const name = {}; (T.equipment || []).forEach(e => { if (e.bay_code && e.bay_name) name[e.bay_code] = e.bay_name; });
    return `<option value="">Tất cả ngăn (${bays.length})</option>` + bays.map(v => `<option value="${esc(v)}" ${v === T.bay ? 'selected' : ''}>${esc(v)}${name[v] && name[v] !== v ? ' — ' + esc(name[v]) : ''}</option>`).join('');
  }
  function eqOptions() {
    if (T.eqErr) return '<option value="">Không tải được danh sách thiết bị</option>';
    if (!T.equipment) return '<option>Đang tải…</option>';
    const list = mains(2).sort((a, b) => byVi(subOf(a), subOf(b)) || byVi(bayOf(a), bayOf(b)) || byVi(eqLabel(a), eqLabel(b)));
    const cur = (T.equipment || []).find(e => e.id === T.eqId);
    const keep = cur && !list.includes(cur) ? `<option value="${cur.id}" selected>${esc(eqLabel(cur))} (đang xem)</option>` : '';
    if (!list.length) return keep + '<option value="" disabled>Không có thiết bị khớp</option>';
    const groups = {};
    list.forEach(e => { const g = T.bay ? '' : T.sub ? bayOf(e) : `${subOf(e)} · ${bayOf(e)}`; (groups[g] = groups[g] || []).push(e); });
    const opt = e => `<option value="${e.id}" ${e.id === T.eqId ? 'selected' : ''}>${esc(eqLabel(e))}</option>`;
    return (keep || (cur ? '' : '<option value="">— Chọn thiết bị —</option>'))
      + Object.keys(groups).map(g => (g ? `<optgroup label="${esc(g)}">${groups[g].map(opt).join('')}</optgroup>` : groups[g].map(opt).join(''))).join('');
  }
  // Thiết bị phụ thuộc (sứ, OLTC, TI chân sứ…) của thiết bị đang chọn; không có → ẩn ô chọn
  const KID_NAMES = { SU: 'sứ', OLTC: 'OLTC', BCT: 'TI chân sứ' };
  const kidsOf = id => (T.equipment || []).filter(e => id && e.parent_id === id);
  function kidsHTML() {
    const kids = kidsOf(T.eqId);
    if (!kids.length) return '';
    const names = uniq(kids.map(e => KID_NAMES[e.class_code] || String(e.class_name || e.class_code || 'thiết bị').toLowerCase()));
    return `<label class="tr-check tr-kids"><input type="checkbox" id="trKids" ${T.withChildren ? 'checked' : ''}> Gồm ${esc(names.join(', '))} đi kèm (${kids.length})</label>`;
  }
  const phaseList = () => (T.ctx && T.ctx.phasesAll) || [];
  function phOptions() {
    const cur = T.phases && T.phases.size === 1 ? [...T.phases][0] : null;
    return `<option value="*" ${cur === null ? 'selected' : ''}>Tất cả pha</option>`
      + phaseList().map(p => `<option value="${esc(p)}" ${p === cur ? 'selected' : ''}>${p ? `Pha ${esc(p)}` : 'Không gắn pha'}</option>`).join('');
  }
  // vẽ lại các ô chọn (phần điều khiển nằm ngoài #trBody)
  function syncLoc() {
    const set = (id, html) => { const el = $('#' + id); if (el) el.innerHTML = html; };
    set('trSub', subOptions()); set('trBay', bayOptions()); set('trEq', eqOptions());
    const f = $('.tr-eqf');
    if (f) { const old = f.querySelector('.tr-kids'); if (old) old.remove(); f.insertAdjacentHTML('beforeend', kidsHTML()); }
    syncPhase();
  }
  function syncPhase() {
    const f = $('#trPhF'); if (!f) return;
    f.hidden = phaseList().length <= 1;
    const sel = $('#trPh'); if (sel) sel.innerHTML = phOptions();
  }
  // đặt ô trạm / ngăn theo thiết bị được mở từ trang khác
  function locate(id) {
    const e = (T.equipment || []).find(x => x.id === id);
    if (!e) return;
    T.eqQ = ''; T.sub = subOf(e); T.bay = bayOf(e);
    const q = $('#trEqQ'); if (q) q.value = '';
  }
  // sau khi đổi ô tìm / trạm / ngăn: thiết bị đang chọn không còn khớp → chọn thiết bị đầu tiên khớp
  function relocate() {
    const list = mains(2);
    syncLoc();
    if (!list.some(e => e.id === T.eqId)) {
      const first = list.sort((a, b) => byVi(bayOf(a), bayOf(b)) || byVi(eqLabel(a), eqLabel(b)))[0];
      if (first && (T.sub || T.bay)) { eqChanged(first.id); syncLoc(); }
    }
  }

  // Điểm của biên bản đang nhập: thay dòng CSDL cùng lần thí nghiệm, mốc khởi đầu theo các lần đã lưu của cùng máy · pha
  function withCurrent(rows) {
    const c = T.current;
    if (!c) return rows;
    const eq = (T.equipment || []).find(e => e.id === T.eqId);
    if (!eq || String(eq.serial_no || '').trim() !== String(c.serial_no || '').trim()) return rows;
    const key = E().seriesKey(c);
    const rest = rows.filter(r => !(c.session_id && r.session_id === c.session_id && E().seriesKey(r) === key));
    const same = rest.filter(r => E().seriesKey(r) === key && r.serial_no === c.serial_no && (r.phase || '') === (c.phase || '')).sort((a, b) => a.test_date.localeCompare(b.test_date));
    const last = same[same.length - 1] || {};
    const base = Number(last.base_value), v = Number(c.value_cmp);
    return rest.concat([Object.assign({}, c, {
      value_cmp: v, value: Number(c.value), base_value: Number.isFinite(base) ? base : null, base_date: last.base_date || null, base_kind: last.base_kind,
      change_pct: Number.isFinite(base) && base !== 0 ? (v - base) / Math.abs(base) * 100 : null, status: null, cmp_basis: c.cmp_basis || last.cmp_basis,
      value_norm: c.cmp_basis === 'norm' ? v : null, norm_temp_c: c.cmp_basis === 'norm' ? c.norm_temp_c : null, temp_c: c.temp_c ?? null,
    })]);
  }

  // Tính một lần cho mỗi lần vẽ: hạng mục, chuỗi, khung, đánh giá từng chuỗi
  function compute() {
    const num = r => r.value_cmp !== null && r.value_cmp !== undefined && Number.isFinite(Number(r.value_cmp));
    const rows = withCurrent(T.data.filter(num));
    const phasesAll = [...new Set(rows.map(r => r.phase || ''))].sort();
    const rowsPh = T.phases ? rows.filter(r => T.phases.has(r.phase || '')) : rows;
    const cat = E().catalog(rowsPh);
    const lastDate = rowsPh.reduce((m, r) => (r.test_date > m ? r.test_date : m), '');
    const spec = T.win === 'custom' ? { kind: 'custom', from: T.from, to: T.to } : /^y\d+$/.test(T.win) ? { kind: 'years', years: Number(T.win.slice(1)) } : { kind: T.win };
    const range = E().range(spec, lastDate);
    const L = window.Criteria ? Criteria.limits() : null, years = T.fcOn ? T.fcYears : 0;
    const yearsOf = item => (!years ? 0 : years === 'cycle' ? E().cycleYears(item).years : Number(years) || 3);
    const bySeries = {};
    rowsPh.forEach(r => { (bySeries[E().seriesKey(r)] = bySeries[E().seriesKey(r)] || []).push(r); });
    const shown = cat.filter(it => !T.items || T.items.has(it.item));
    const evals = {}, picked = [];
    shown.forEach(it => it.series.forEach(s => {
      evals[s.key] = E().evaluate(bySeries[s.key], { range, fcYears: yearsOf(it.item), limits: L });
      picked.push({ item: it.item, label: it.label, series: s });
    }));
    const table = E().table(picked, evals);
    const seriesOf = {};
    cat.forEach(it => it.series.forEach(s => { seriesOf[s.key] = { item: it.item, label: it.label, series: s }; }));
    const fcText = !years ? 'Tắt' : years === 'cycle' ? 'Theo chu kỳ thí nghiệm định kỳ của từng hạng mục (QĐ 1901)' : `${years} năm`;
    return { rows: rowsPh, phasesAll, cat, range, years, yearsOf, fcText, bySeries, evals, table, seriesOf };
  }

  function bodyHTML() {
    if (T.eqErr) return States.error('Không tải được danh sách thiết bị', T.eqErr, { retry: 'trendEq' });
    if (T.dataErr) return States.error('Không tải được số liệu xu hướng', T.dataErr, { retry: 'trend' });
    if (!T.data) return T.eqId || !T.equipment ? States.loading('Đang tải số liệu xu hướng…') : States.empty('Chọn thiết bị ở trên để xem xu hướng.');
    if (!window.TrendEval || !window.TrendForecast) return '<div class="empty">Thiếu mô-đun đánh giá xu hướng.</div>';
    const ctx = T.ctx = compute();
    if (!ctx.cat.length && !T.phases) return States.empty('Thiết bị này chưa có số liệu đo dạng số trong CSDL.');
    // tự chọn đồ thị đầu tiên: chuỗi cần chú ý nhất (hoặc chuỗi mở từ ô biên bản)
    T.picked = T.picked.filter(k => ctx.seriesOf[k]);
    if (!T.picked.length && T.autoPick && ctx.table.length) T.picked = [ctx.table[0].key];
    T.autoPick = false;
    return filtersHTML(ctx) + evalHTML(ctx) + chartsHTML(ctx);
  }

  function chip(act, val, on, text, extra = '') {
    return `<button type="button" class="tr-chip" data-tr="${act}" data-v="${esc(val)}" aria-pressed="${on}"${extra}>${text}</button>`;
  }
  function filtersHTML(ctx) {
    let h = '<div class="tr-filter"><span class="tr-flbl" id="trItemsLbl">Hạng mục</span><div class="tr-chips" role="group" aria-labelledby="trItemsLbl">';
    h += chip('items-all', '', !T.items, 'Tất cả');
    h += ctx.cat.map(it => chip('item', it.item, !!(T.items && T.items.has(it.item)), `${esc(it.label)} <small>${it.n}</small>`, ` title="${esc(it.item)} · ${it.series.length} chuỗi · ${it.n} lần đo"`)).join('');
    h += '</div></div>';
    return h;
  }

  function levelBadge(level) {
    const L = E().LEVELS[level];
    return `<span class="badge st-${L.tone}">${esc(L.text)}</span>`;
  }
  function crossText(e) {
    if (!e.limited) return '<span class="muted">Chưa có ngưỡng xu hướng</span>';
    if (!e.fc || !e.fc.ok) return '';
    // cảnh báo dự báo: hiện đúng phương pháp đã sinh cảnh báo (Sen hoặc hồi quy tuyến tính)
    if (e.warn && e.warn.status === 'predicted') return `${esc(vn(e.warn.date))} (~${esc(fmt(e.warn.yearsFromLast, 1))} năm)${e.warn.method === 'ols' ? ' <span class="muted">— theo hồi quy tuyến tính</span>' : ''}`;
    const sen = e.fc.methods.sen, ols = e.fc.methods.ols, c = (sen && sen.crossing) || (ols && ols.crossing);
    if (!c) return '<span class="muted">Không có ngưỡng</span>';
    if (c.status === 'already_exceeded') return c.limit && c.limit.soft ? `<b>Quá ${esc(fmt(c.limit.pct, 0))} %</b> <span class="muted">(cần xem xét)</span>` : '<b>Đã vượt</b>';
    if (c.status === 'not_toward') return 'Không đi về phía ngưỡng';
    const when = c.yearsFromLast > 50 ? 'Sau hơn 50 năm' : `${esc(vn(c.date))} (~${esc(fmt(c.yearsFromLast, 1))} năm)`;
    return `${when}${c.significant ? '' : ' <span class="muted">— chưa có ý nghĩa</span>'}`;
  }
  const pct = x => (x === null || x === undefined ? '' : `${x > 0 ? '+' : ''}${fmt(x, 2)} %`);
  const phaseBad = e => !!(e.phaseCmp && e.phaseCmp.status === 'fail');
  function phaseHTML(e) {
    const c = e.phaseCmp;
    if (!c) return '<span class="muted">—</span>';
    const vals = c.vals.map(v => `${v.phase} ${fmt(v.v)}`).join(' · ');
    const badge = c.status === 'fail' ? ` <span class="badge st-fail">&gt; ${esc(fmt(c.limit, 0))} %</span>` : c.status === 'pass' ? ` <span class="badge st-pass">≤ ${esc(fmt(c.limit, 0))} %</span>` : ' <span class="muted">(tham khảo)</span>';
    return `<b>${esc(fmt(c.spread, 2))} %</b>${badge}<br><span class="muted" title="${esc(c.howText)}${c.src ? ' · QĐ 1901 ' + esc(c.src) : ''}">${esc(vals)}</span>`;
  }
  function evalHTML(ctx) {
    const LV = E().LEVELS;
    const count = {};
    ctx.table.forEach(r => { count[r.e.level] = (count[r.e.level] || 0) + 1; });
    const want = r => !T.lvl || (T.lvl === 'attn' ? LV[r.e.level].rank >= E().ATTN_RANK || phaseBad(r.e) : T.lvl === 'phase' ? phaseBad(r.e) : r.e.level === T.lvl);
    const nPhase = ctx.table.filter(r => phaseBad(r.e)).length;
    const rows = ctx.table.filter(want);
    let h = `<h3 class="tr-h3">Đánh giá xu hướng · ${esc(ctx.range.label.toLowerCase())}${!ctx.years ? ' · không dự báo' : ctx.years === 'cycle' ? ' · dự báo theo chu kỳ thí nghiệm' : ` · dự báo ${ctx.years} năm`}</h3>`;
    h += `<div class="tr-sum">${Object.keys(LV).filter(k => count[k]).map(k => `${levelBadge(k)} <b>${count[k]}</b>`).join('<span class="tr-sep"></span>')}`
      + `${nPhase ? `<span class="tr-sep"></span><span class="badge st-fail">Lệch giữa các pha vượt tiêu chí</span> <b>${nPhase}</b>` : ''}</div>`;
    h += `<div class="tr-bar"><div class="field"><label for="trLvl">Hiện</label><select id="trLvl">${LVL_FILTER.map(([v, t]) => `<option value="${v}" ${v === T.lvl ? 'selected' : ''}>${t}</option>`).join('')}</select></div>`
      + `<span class="tr-n">${rows.length} / ${ctx.table.length} dòng</span><span class="spacer"></span>`
      + `<button type="button" class="btn small" data-tr="xlsx" ${ctx.table.length ? '' : 'disabled'}>Xuất bảng .xlsx</button></div>`;
    if (!rows.length) return h + '<div class="empty">Không có dòng nào ở mức đã chọn.</div>';
    // 10 cột: căn cứ QĐ 1901 ghi dưới tên chuỗi, tốc độ / năm cùng ô xu hướng, chạm ngưỡng dưới nhãn mức;
    // cột tên chuỗi dính trái, cột Đồ thị dính phải (bảng rộng cuộn ngang vẫn thấy tên và nút Xem)
    h += '<div class="table-scroll tr-eval"><table class="ftable"><thead><tr><th class="tr-c-item">Hạng mục · chuỗi</th><th>Thiết bị / pha</th><th>Số lần đo</th><th>Lần gần nhất</th>'
      + '<th>So với giá trị khởi đầu</th><th>So lần trước</th><th>Giữa các pha (lần gần nhất)</th><th>Xu hướng (Mann–Kendall) · tốc độ / năm</th><th>Mức · chạm ngưỡng QĐ 1901</th><th class="tr-c-pick">Đồ thị</th></tr></thead><tbody>';
    rows.forEach(r => {
      const e = r.e, on = T.picked.includes(r.key);
      h += `<tr><td class="tr-c-item">${esc(r.itemLabel)} · ${esc(r.series)}${e.source ? `<div class="muted tr-src">${esc(e.source)}</div>` : ''}</td><td>${esc(e.line)}</td>`
        + `<td class="num">${e.n}${e.nOut ? ` <span class="muted">(+${e.nOut} ngoài khung)</span>` : ''}</td>`
        + `<td class="num">${e.last ? `${esc(fmt(e.last.value_cmp))} ${esc(r.unit)} <span class="muted">${esc(vn(e.last.test_date))}</span>` : ''}</td>`
        + `<td class="tr-base">${e.changeBase !== null ? `<b>${esc(pct(e.changeBase))}</b> ` : ''}<span class="muted">${esc(e.baseInfo ? e.baseInfo.text : '')}</span></td>`
        + `<td class="num">${esc(pct(e.changePrev))}</td><td class="tr-ph">${phaseHTML(e)}</td>`
        + `<td>${esc(E().dirText(e.dir))}${e.p !== null ? ` <span class="muted">p = ${esc(fmt(e.p, 3))}</span>` : ''}${e.ratePerYear !== null ? `<div class="num">${esc(fmt(e.ratePerYear))} ${esc(r.unit)}/năm</div>` : ''}</td>`
        + `<td class="tr-lvl">${levelBadge(e.level)}<div>${crossText(e)}${ctx.years === 'cycle' && !(e.warn && e.warn.status === 'exceeded') ? ` <span class="muted">(dự báo ${ctx.yearsOf(r.item)} năm)</span>` : ''}</div></td>`
        + `<td class="tr-c-pick"><button type="button" class="btn small" data-tr="pick" data-v="${esc(r.key)}" aria-pressed="${on}">${on ? 'Đang xem' : 'Xem'}</button></td></tr>`;
    });
    return h + '</tbody></table></div>';
  }

  function chartsHTML(ctx) {
    let h = '<h3 class="tr-h3">Đồ thị</h3>';
    if (!T.picked.length) return h + '<div class="empty">Bấm “Xem” ở bảng đánh giá để vẽ đồ thị của chuỗi đó.</div>';
    h += '<div id="trCharts">';
    T.picked.forEach((k, i) => {
      const s = ctx.seriesOf[k];
      const pts = E().windowRows(ctx.bySeries[k] || [], ctx.range);
      const yrs = ctx.yearsOf(s.item);
      const evals = ctx.evals[k] || E().evaluate(ctx.bySeries[k], { range: ctx.range, fcYears: yrs, limits: window.Criteria ? Criteria.limits() : null });
      const lvl = E().worstLevel(evals);
      h += `<figure class="tr-fig" data-key="${esc(k)}" id="trFig${i}"><figcaption class="tr-figh"><span class="tr-figt">${esc(s.label)} · ${esc(s.series.label)}${s.series.unit ? ` (${esc(s.series.unit)})` : ''}</span>${levelBadge(lvl)}`
        + `<span class="tr-src">${s.series.limited ? `Ngưỡng xu hướng: QĐ 1901 ${esc(s.series.source)}` : 'Chưa có ngưỡng xu hướng — tham khảo'}</span>`
        + `<span class="spacer"></span><button type="button" class="btn small" data-tr="png" data-v="${i}">Tải ảnh .png</button><button type="button" class="btn small" data-tr="unpick" data-v="${esc(k)}" aria-label="Bỏ đồ thị ${esc(s.series.label)}">Bỏ</button></figcaption>`
        + chartHTML(pts, evals, ctx, yrs) + '</figure>';
    });
    return h + '</div>';
  }

  // Một đồ thị: các đường (máy · pha), dự báo Sen + dải 95% OLS (khi bật), ngưỡng QĐ 1901, mốc khởi đầu sau sửa chữa; bảng dự báo, bảng số liệu
  function chartHTML(pts, evals, ctx, years) {
    if (!pts.length) return '<div class="empty">Không có lần đo nào trong khung thời gian này.</div>';
    const lines = {};
    pts.forEach(r => { const k = E().lineKey(r); (lines[k] = lines[k] || []).push(r); });
    const names = Object.keys(lines).sort();
    const evOf = {}; evals.forEach(e => { evOf[e.line] = e; });
    const colOf = lineColors(lines, names), shapeOf = lineShapes(lines, names);
    const tagOf = n => (lines[n][0] && lines[n][0].phase ? `pha ${lines[n][0].phase}` : n);
    const unit0 = pts[0].unit || '';
    // trục % so với khởi đầu: mỗi đường theo giá trị khởi đầu của chính nó
    const pctMode = T.axis === 'pct' && names.every(n => evOf[n] && Number.isFinite(evOf[n].base) && evOf[n].base !== 0);
    const yv = (n, v) => (pctMode ? (Number(v) - evOf[n].base) / Math.abs(evOf[n].base) * 100 : Number(v));
    const unit = pctMode ? '% so với khởi đầu' : unit0;
    const t = s => new Date(s + 'T00:00:00').getTime();
    const showFc = years > 0;
    const xs = pts.map(r => t(r.test_date)), ys = pts.map(r => yv(E().lineKey(r), r.value_cmp));
    names.forEach(n => {
      const f = evOf[n] && evOf[n].fc;
      if (!f || !f.ok) return;
      if (showFc) {
        xs.push(t(f.methods.ols ? f.methods.ols.forecastDate : f.lastDate));
        const m = f.methods.ols; if (m && m.interval) ys.push(yv(n, m.interval.lower), yv(n, m.interval.upper));
        if (f.methods.sen) ys.push(yv(n, f.methods.sen.forecastValue));
      }
      if (names.length <= 3) (f.limits || []).forEach(l => ys.push(yv(n, l.value)));
    });
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x0 === x1) { x0 -= 86400e3 * 30; x1 += 86400e3 * 30; }
    const pad = (y1 - y0) * 0.15 || Math.abs(y1) * 0.02 || 1; y0 -= pad; y1 += pad;
    // đại lượng luôn dương (R, tgδ, C…): dải / đường dự báo kéo xuống dưới 0 thì cắt ở 0 (trục %: −100 %)
    const positive = pts.every(r => Number(r.value_cmp) > 0);
    if (positive) y0 = Math.max(y0, pctMode ? -100 : 0);
    const W = 920, H = 334, L = 64, R = 44, Tp = 14, B = 56;
    const clip = `trc${++clipSeq}`;
    const sx = x => L + (x - x0) / (x1 - x0) * (W - L - R), sy = y => Tp + (1 - (y - y0) / (y1 - y0)) * (H - Tp - B);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ xu hướng" class="trend-svg"><defs><clipPath id="${clip}"><rect x="${L}" y="${Tp}" width="${W - L - R}" height="${H - Tp - B}"/></clipPath></defs>`;
    for (let i = 0; i <= 4; i++) {
      const y = y0 + (y1 - y0) * i / 4, py = sy(y);
      svg += `<line x1="${L}" x2="${W - R}" y1="${py}" y2="${py}" class="tc-grid"/><text x="${L - 8}" y="${py + 4}" text-anchor="end" font-size="11" class="tc-ink">${esc(fmt(y))}</text>`;
    }
    const lastX = [-Infinity, -Infinity], LBL = 66;
    [...new Set(pts.map(r => r.test_date))].sort().forEach(d => {
      const px = sx(t(d)), txt = esc(vn(d));
      const row = px - lastX[0] >= LBL ? 0 : px - lastX[1] >= LBL ? 1 : -1;
      svg += `<line x1="${px}" x2="${px}" y1="${Tp}" y2="${H - B + (row === 1 ? 16 : 4)}" class="${row < 0 ? 'tc-gx' : 'tc-gx2'}"><title>${txt}</title></line>`;
      if (row >= 0) { lastX[row] = px; svg += `<text x="${px}" y="${H - B + 16 + row * 15}" text-anchor="middle" font-size="11" class="tc-ink">${txt}</text>`; }
    });
    svg += `<text x="12" y="${Tp + 4}" font-size="11" class="tc-ink" transform="rotate(-90 12 ${Tp + 4})" text-anchor="end">${esc(unit)}</text>`;
    const day = 86400e3, limLabels = [];
    names.forEach(n => {
      const e = evOf[n], col = colOf[n], f = e && e.fc;
      if (!f || !f.ok) return;
      const t0 = t(f.firstDate), tl = t(f.lastDate), m = f.methods.sen || f.methods.ols, o = f.methods.ols;
      if (showFc && o && o.reg && o.reg.s !== null) {
        const xsBand = Array.from({ length: 13 }, (_, k) => tl + (t(o.forecastDate) - tl) * k / 12);
        const band = xsBand.map(x => [x, TrendForecast.olsPredictionInterval(o.reg, (x - t0) / day)]).filter(([, pi]) => pi);
        if (band.length) svg += `<polygon clip-path="url(#${clip})" fill="${col}" fill-opacity="0.10" stroke="none" points="${band.map(([x, pi]) => `${sx(x)},${sy(yv(n, pi.upper))}`).concat(band.slice().reverse().map(([x, pi]) => `${sx(x)},${sy(yv(n, pi.lower))}`)).join(' ')}"><title>Khoảng dự báo 95% (hồi quy tuyến tính)</title></polygon>`;
      }
      if (m) {
        const yAt = x => m.intercept + m.slopePerDay * (x - t0) / day;
        svg += `<line x1="${sx(t0)}" y1="${sy(yv(n, yAt(t0)))}" x2="${sx(tl)}" y2="${sy(yv(n, yAt(tl)))}" stroke="${col}" stroke-width="1" stroke-opacity="0.6"/>`;
        if (showFc) svg += `<line clip-path="url(#${clip})" x1="${sx(tl)}" y1="${sy(yv(n, yAt(tl)))}" x2="${sx(t(m.forecastDate))}" y2="${sy(yv(n, m.forecastValue))}" stroke="${col}" stroke-width="2" stroke-dasharray="6 4"><title>${esc(m.label)}: ${esc(fmt(m.ratePerYear))} ${esc(unit0)}/năm</title></line>`;
      }
      if (names.length <= 3) (f.limits || []).forEach(l => {
        const lc = names.length > 1 ? col : '', ly = sy(yv(n, l.value));
        svg += `<line x1="${L}" x2="${W - R}" y1="${ly}" y2="${ly}" ${lc ? `stroke="${lc}"` : 'class="tc-limit"'} stroke-width="1.2" stroke-dasharray="3 3"><title>Ngưỡng QĐ 1901: ${esc(fmt(l.value))} ${esc(unit0)} (${esc(n)})</title></line>`;
        limLabels.push({ y: ly - 4, col: lc, text: `${l.pct > 0 ? '+' : ''}${fmt(l.pct, 0)}% khởi đầu${l.soft ? ' (xem xét)' : ''}${names.length > 1 ? ` (${tagOf(n)})` : ''}` });
      });
      if (e.reset && t(e.reset) >= x0) svg += `<line x1="${sx(t(e.reset))}" x2="${sx(t(e.reset))}" y1="${Tp}" y2="${H - B}" class="tc-reset" stroke-dasharray="4 3"><title>Giá trị khởi đầu sau sửa chữa ${esc(vn(e.reset))}</title></line>`;
    });
    const tip = (n, r) => `${esc(n)} — ${esc(vn(r.test_date))} (${r.kind === 'CUR' ? `${CUR_LABEL}, chưa lưu CSDL` : esc(Common.KIND_LABEL[r.kind] || r.kind)})\n${esc(fmt(r.value_cmp))} ${esc(unit0)}${r.change_pct !== null && r.change_pct !== undefined ? `\nThay đổi so với khởi đầu: ${esc(fmt(r.change_pct, 2))} %` : ''}`;
    names.forEach(n => {
      const col = colOf[n];
      const s = lines[n].sort((a, b) => a.test_date.localeCompare(b.test_date));
      svg += `<polyline fill="none" stroke="${col}" stroke-width="2" points="${s.map(r => `${sx(t(r.test_date))},${sy(yv(n, r.value_cmp))}`).join(' ')}"/>`;
      s.forEach(r => {
        const cx = sx(t(r.test_date)), cy = sy(yv(n, r.value_cmp));
        if (r.kind === 'CUR') {
          const d = 7;
          svg += `<polygon points="${cx},${cy - d} ${cx + d},${cy} ${cx},${cy + d} ${cx - d},${cy}" class="tc-hollow" stroke="${col}" stroke-width="3"><title>${tip(n, r)}</title></polygon>`;
          return;
        }
        const fat = r.kind === 'FAT';
        svg += marker(shapeOf[n], cx, cy, fat ? 5 : 4.5, fat ? `class="tc-hollow" stroke="${col}" stroke-width="2"` : `fill="${col}" class="tc-mark"`, `<title>${tip(n, r)}</title>`);
      });
    });
    spread(limLabels, 13, Tp + 10, H - B - 4).forEach(l => {
      svg += `<text x="${W - R - 4}" y="${l.y}" text-anchor="end" font-size="10.5" font-weight="600" ${l.col ? `fill="${l.col}" class="tc-halo"` : 'class="tc-halo tc-limit-ink"'} stroke-width="3" paint-order="stroke">${esc(l.text)}</text>`;
    });
    svg += '</svg>';
    const hasLim = names.some(n => evOf[n] && evOf[n].fc && evOf[n].fc.ok && (evOf[n].fc.limits || []).length) && names.length <= 3;
    const legend = `<div class="legend">${names.map(n => `<span>${legendMark(shapeOf[n], colOf[n])}${esc(n)}</span>`).join('')}<span>${legendMark(names.length > 1 ? 'circle' : shapeOf[names[0]], '', true)}Xuất xưởng (FAT)</span>${pts.some(r => r.kind === 'CUR') ? `<span><i class="diamond"></i>${CUR_LABEL}</span>` : ''}`
      + (showFc ? '<span>— — dự báo (độ dốc Sen) · vùng mờ: khoảng dự báo 95%</span>' : '')
      + (hasLim ? `<span class="tc-limit-key">- - ngưỡng QĐ 1901${names.length > 1 ? ' (màu theo pha)' : ''}</span>` : '')
      + (T.axis === 'pct' && !pctMode ? '<span>Chưa có giá trị khởi đầu cho mọi đường — đang hiện giá trị đo.</span>' : '') + '</div>';
    return svg + legend + (showFc ? forecastTableHTML(names, evOf, unit0, years, positive, ctx.years === 'cycle' ? E().cycleYears(evals[0] && evals[0].last ? evals[0].last.item : '').src : '') : '') + dataTableHTML(pts);
  }
  function forecastTableHTML(names, evOf, unit, years, positive, why) {
    const fv = v => (positive && Number(v) <= 0 ? '≤ 0' : fmt(v));
    const rows = names.filter(n => evOf[n]).map(n => {
      const e = evOf[n], fc = e.fc;
      if (!fc || !fc.ok) return `<tr><td>${esc(n)}</td><td colspan="5" class="muted">Chưa đủ số liệu trong khung (cần ≥ 2 lần đo khác ngày; kiểm định xu hướng cần ≥ 4).</td></tr>`;
      const sen = fc.methods.sen, ols = fc.methods.ols;
      return `<tr><td>${esc(n)}</td><td class="num">${fc.n}</td>`
        + `<td class="num">${sen ? `${esc(fmt(sen.ratePerYear))}${sen.interval ? ` <span class="muted">[${esc(fmt(sen.interval.lower))}; ${esc(fmt(sen.interval.upper))}]</span>` : ''}` : ''}${fc.rateChange === 'faster' ? ' <span class="badge st-warn">gần đây nhanh hơn</span>' : ''}</td>`
        + `<td class="num">${ols ? `${esc(fv(ols.forecastValue))}${ols.interval ? ` <span class="muted">[${esc(fv(ols.interval.lower))}; ${esc(fv(ols.interval.upper))}]</span>` : ''}` : ''}</td>`
        + `<td>${crossText(e)}</td><td>${levelBadge(e.level)}</td></tr>`;
    }).join('');
    return `<div class="table-scroll"><table class="ftable"><thead><tr><th>Thiết bị / pha</th><th>Số lần đo</th><th>Tốc độ Sen (${esc(unit)}/năm) [KTC 95%]</th>`
      + `<th>Dự báo sau ${years} năm${why ? ` <span class="muted">(${esc(why)})</span>` : ''} [khoảng 95%]</th><th>Chạm ngưỡng QĐ 1901</th><th>Mức</th></tr></thead><tbody>${rows}</tbody></table></div>`
      + '<div class="hint-text">Chỉ cảnh báo “dự báo chạm ngưỡng” khi xu hướng có ý nghĩa thống kê (p &lt; 0,05) và mốc chạm nằm trong số năm dự báo. '
      + 'Dự báo giả định tốc độ thay đổi không đổi, chỉ để <b>tham khảo</b>.</div>';
  }
  function dataTableHTML(pts) {
    let tbl = `<details class="tr-data"><summary>Số liệu (${pts.length} giá trị)</summary><div class="table-scroll"><table class="ftable"><thead><tr><th>Ngày</th><th>Lần TN</th><th>Thiết bị / pha</th><th>Giá trị đo</th><th>Nhiệt độ</th><th>Giá trị so sánh</th><th>Khởi đầu</th><th>% thay đổi</th><th>Đánh giá lúc đo</th></tr></thead><tbody>`;
    pts.slice().sort((a, b) => a.test_date.localeCompare(b.test_date) || String(a.serial_no).localeCompare(String(b.serial_no))).forEach(r => {
      tbl += `<tr${r.kind === 'CUR' ? ' class="tr-current"' : ''}><td class="num">${esc(vn(r.test_date))}</td><td>${r.kind === 'CUR' ? `<b>${CUR_LABEL}</b>` : esc(Common.KIND_LABEL[r.kind] || r.kind)}</td><td>${esc(r.serial_no)}${r.phase ? ' · ' + esc(r.phase) : ''}</td>
        <td class="num">${esc(fmt(r.value))} ${esc(r.unit || '')}</td><td class="num">${r.temp_c !== null && r.temp_c !== undefined ? esc(fmt(r.temp_c, 1)) + ' °C' : ''}</td>
        <td class="num">${esc(fmt(r.value_cmp))}${r.norm_temp_c !== null && r.norm_temp_c !== undefined && r.value_norm !== null && r.value_norm !== undefined ? ` @${esc(fmt(r.norm_temp_c, 0))} °C` : ''}</td>
        <td class="num">${esc(fmt(r.base_value))}</td><td class="num">${r.change_pct !== null && r.change_pct !== undefined ? esc(fmt(r.change_pct, 2)) + ' %' : ''}</td>
        <td>${r.status ? `<span class="badge st-${r.status}">${ST[r.status] || esc(r.status)}</span>` : ''}</td></tr>`;
    });
    return tbl + '</tbody></table></div></details>';
  }

  // ------------------------------------------------------------------ tải dữ liệu, vẽ lại
  async function loadTrend() {
    if (!T.eqId) { refresh(); return; }
    const ids = [T.eqId].concat(T.withChildren ? T.equipment.filter(e => e.parent_id === T.eqId).map(e => e.id) : []);
    const key = ids.join(',');
    if (T.loadedFor !== key) {
      T.data = null; T.dataErr = null; T.loadedFor = ''; refresh();
      try {
        T.loadingFor = key;
        const rows = (await DB.trend(ids)).map(r => Object.assign(r, { test_date: String(r.test_date).slice(0, 10) }));
        if (T.loadingFor !== key) return; // đã chọn thiết bị khác trong lúc chờ: không vẽ số máy này dưới tên máy kia
        T.data = rows; T.loadedFor = key;
      } catch (e) { if (T.loadingFor !== key) return; T.data = null; T.loadedFor = ''; T.dataErr = e; }
    }
    refresh();
  }
  function refresh() {
    const b = $('#trBody'); if (!b) return;
    const y = window.scrollY;
    b.innerHTML = bodyHTML();
    syncPhase();
    if (window.scrollY !== y) window.scrollTo(0, y);
  }
  function eqChanged(id) {
    T.eqId = id; T.picked = []; T.autoPick = true; T.items = null; T.phases = null; T.ctx = null;
    loadTrend();
  }

  async function afterRender(page) {
    if (page !== 'trend') { T.current = null; T.back = null; return; }
    if (!DB.user) return;
    if (!T.equipment) {
      T.eqErr = null;
      try { T.equipment = await DB.listEquipment(); } catch (e) { T.equipment = []; T.eqErr = e; refresh(); }
      const main = T.equipment.find(e => !e.parent_id && e.serial_no === App.state.v['meta.serial']);
      if (!T.eqId) T.eqId = main ? main.id : ((T.equipment.find(e => !e.parent_id) || {}).id || '');
      locate(T.eqId);
      syncLoc();
    }
    // mở từ icon xu hướng của một ô: chọn máy theo số chế tạo của cột pha và chuỗi số liệu của ô đó
    if (T.pending) {
      const p = T.pending; T.pending = null;
      const eq = T.equipment.find(e => !e.parent_id && String(e.serial_no || '').trim() === String(p.serial_no || '').trim());
      if (eq) {
        T.eqId = eq.id; T.picked = [p.series]; T.autoPick = false; T.items = null; T.phases = null; T.lvl = '';
        locate(eq.id); syncLoc();
      } else App.toast(`Chưa có thiết bị số chế tạo ${p.serial_no} trong CSDL`, 'warn');
    }
    if (!$('#trEq')) return; // đã chuyển trang trong lúc tải danh sách thiết bị
    loadTrend();
  }

  // điều khiển (một bộ lắng nghe cho cả trang; phần tử vẽ lại không mất sự kiện)
  document.addEventListener('change', e => {
    const id = e.target && e.target.id;
    if (!id || !/^tr/.test(id) || !$('#trBody')) return;
    if (id === 'trEq') { eqChanged(e.target.value); syncLoc(); }
    else if (id === 'trSub') { T.sub = e.target.value; T.bay = ''; relocate(); }
    else if (id === 'trBay') { T.bay = e.target.value; relocate(); }
    else if (id === 'trPh') { T.phases = e.target.value === '*' ? null : new Set([e.target.value]); refresh(); }
    else if (id === 'trKids') { T.withChildren = e.target.checked; loadTrend(); }
    else if (id === 'trWin') { T.win = e.target.value; const d = $('.tr-dates'); if (d) d.hidden = T.win !== 'custom'; refresh(); }
    else if (id === 'trFrom' || id === 'trTo') { T[id === 'trFrom' ? 'from' : 'to'] = e.target.value; if (T.win === 'custom') refresh(); }
    else if (id === 'trFc') { T.fcOn = e.target.checked; const y = $('#trYears'); if (y) y.disabled = !T.fcOn; refresh(); }
    else if (id === 'trYears') { T.fcYears = e.target.value === 'cycle' ? 'cycle' : Number(e.target.value) || 3; refresh(); }
    else if (id === 'trAxis') { T.axis = e.target.value; refresh(); }
    else if (id === 'trLvl') { T.lvl = e.target.value; refresh(); }
  });
  document.addEventListener('input', e => {
    if (!e.target || e.target.id !== 'trEqQ') return;
    T.eqQ = e.target.value;
    syncLoc();
  });
  function toggle(set, v, all) {
    const s = set ? new Set(set) : new Set();
    if (!set) s.add(v); else if (s.has(v)) s.delete(v); else s.add(v);
    return s.size && s.size < all ? s : null;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-tr]');
    if (!b || !$('#trBody') || !$('#trBody').contains(b)) return;
    const act = b.dataset.tr, v = b.dataset.v;
    const ctx = T.ctx;
    if (act === 'items-all') T.items = null;
    else if (act === 'item') T.items = toggle(T.items, v, ctx ? ctx.cat.length : Infinity);
    else if (act === 'phases-all') T.phases = null;
    else if (act === 'phase') T.phases = toggle(T.phases, v, ctx ? ctx.phasesAll.length : Infinity);
    else if (act === 'pick') return pick(v, !T.picked.includes(v));
    else if (act === 'unpick') return pick(v, false);
    else if (act === 'png') return exportPng(Number(v));
    else if (act === 'xlsx') return exportXlsx();
    else return;
    refresh();
  });
  /** Thêm / bỏ đồ thị của một chuỗi; thêm thì cuộn tới đồ thị */
  function pick(key, on) {
    T.picked = T.picked.filter(k => k !== key);
    if (on) {
      T.picked.unshift(key);
      if (T.picked.length > MAX_CHARTS) { T.picked.length = MAX_CHARTS; App.toast(`Hiện tối đa ${MAX_CHARTS} đồ thị; đã bỏ đồ thị cũ nhất.`); }
    }
    refresh();
    if (on) { const f = $('#trFig0'); if (f && f.scrollIntoView) f.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  }

  // ------------------------------------------------------------------ xuất file
  const eqOf = () => (T.equipment || []).find(e => e.id === T.eqId) || {};
  const stamp = () => new Date().toISOString().slice(0, 10);
  const safe = s => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || 'thiet-bi';
  function exportXlsx() {
    const ctx = T.ctx;
    if (!ctx || !window.XLSX) { App.toast('Chưa xuất được .xlsx (thiếu thư viện bảng tính).', true); return; }
    const eq = eqOf(), LV = E().LEVELS;
    const round = (x, d = 4) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? '' : Number(Number(x).toFixed(d)));
    const head = [['Đánh giá xu hướng số liệu thí nghiệm (tham khảo, không thay đánh giá tổng hợp theo Điều 3 QĐ 1901)'],
      ['Thiết bị', eqLabel(eq)], ['Trạm · ngăn', eqGroup(eq)], ['Khung thời gian', ctx.range.label], ['Dự báo', ctx.fcText], ['Ngày xuất', vn(stamp())], []];
    const cols = ['Hạng mục', 'Chuỗi', 'Đơn vị', 'Thiết bị / pha', 'Số lần đo trong khung', 'Ngày gần nhất', 'Giá trị gần nhất', 'Giá trị khởi đầu', 'Ngày khởi đầu',
      'So khởi đầu (%)', 'So với', 'So lần trước (%)', 'Lệch giữa các pha (%)', 'Cách tính lệch pha', 'Tiêu chí lệch pha (%)', 'Đánh giá lệch pha',
      'Xu hướng', 'p (Mann–Kendall)', 'Tốc độ Sen / năm', 'Số năm dự báo', 'Chạm ngưỡng QĐ 1901', 'Mức', 'Căn cứ QĐ 1901'];
    const plain = h => String(h || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const body = ctx.table.map(r => {
      const e = r.e, pc = e.phaseCmp;
      return [r.itemLabel, r.series, r.unit, e.line, e.n, e.last ? vn(e.last.test_date) : '', e.last ? round(e.last.value_cmp) : '', round(e.base), vn(e.baseDate),
        round(e.changeBase, 2), e.baseInfo ? e.baseInfo.text : '', round(e.changePrev, 2),
        pc ? round(pc.spread, 2) : '', pc ? pc.howText : '', pc && pc.limit !== null ? pc.limit : '', pc ? ({ pass: 'Đạt', fail: 'Vượt', info: 'Tham khảo' })[pc.status] : '',
        E().dirText(e.dir), round(e.p, 4), round(e.ratePerYear), ctx.years ? ctx.yearsOf(r.item) : '', plain(crossText(e)), LV[e.level].text, e.source ? `QĐ 1901 ${e.source}` : 'Chưa có ngưỡng xu hướng'];
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(head.concat([cols], body));
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: head.length, c: 0 }, e: { r: head.length + body.length, c: cols.length - 1 } }) };
    ws['!cols'] = cols.map((c, i) => ({ wch: i < 2 || i === 10 ? 28 : i === 3 ? 22 : 14 }));
    XLSX.utils.book_append_sheet(wb, ws, 'Danh gia');
    const dcols = ['Hạng mục', 'Chuỗi', 'Thiết bị', 'Pha', 'Ngày', 'Lần thí nghiệm', 'Giá trị đo', 'Đơn vị', 'Nhiệt độ (°C)', 'Giá trị so sánh', 'Giá trị khởi đầu', '% thay đổi'];
    const drows = [];
    ctx.table.map(r => r.key).filter((k, i, a) => a.indexOf(k) === i).forEach(k => {
      const s = ctx.seriesOf[k];
      E().windowRows(ctx.bySeries[k] || [], ctx.range).sort((a, b) => a.test_date.localeCompare(b.test_date)).forEach(r => drows.push([
        s.label, s.series.label, r.serial_no || '', r.phase || '', vn(r.test_date), r.kind === 'CUR' ? CUR_LABEL : (Common.KIND_LABEL[r.kind] || r.kind || ''),
        round(r.value), r.unit || '', round(r.temp_c, 1), round(r.value_cmp), round(r.base_value), round(r.change_pct, 2)]));
    });
    const ws2 = XLSX.utils.aoa_to_sheet([dcols].concat(drows));
    ws2['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: drows.length, c: dcols.length - 1 } }) };
    XLSX.utils.book_append_sheet(wb, ws2, 'So lieu');
    XLSX.writeFile(wb, `XuHuong_${safe(eq.serial_no)}_${stamp()}.xlsx`);
  }

  // Ảnh .png của một đồ thị: chép SVG, gán màu / nét đang hiển thị thành thuộc tính (ảnh không có CSS của trang), thêm tiêu đề, vẽ lên canvas ×2
  const PROPS = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'fill-opacity', 'opacity', 'font-size', 'font-weight', 'paint-order'];
  function exportPng(i) {
    const fig = $(`#trFig${i}`), svg = fig && fig.querySelector('svg.trend-svg');
    if (!svg) return;
    const clone = svg.cloneNode(true), src = svg.querySelectorAll('*'), dst = clone.querySelectorAll('*');
    src.forEach((el, k) => {
      const cs = getComputedStyle(el);
      PROPS.forEach(p => { const v = cs.getPropertyValue(p); if (v && v !== 'normal' && !dst[k].getAttribute(p)) dst[k].setAttribute(p, v); });
      if (dst[k].tagName.toLowerCase() === 'title') dst[k].remove();
    });
    const font = getComputedStyle(svg).fontFamily || 'sans-serif';
    const vb = svg.viewBox.baseVal, TH = 40, W = vb.width, H = vb.height + TH;
    const title = fig.querySelector('.tr-figt').textContent, eq = eqOf();
    const wrap = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(font)}">`
      + `<rect width="${W}" height="${H}" fill="${token('--panel') || '#ffffff'}"/>`
      + `<text x="16" y="18" font-size="14" font-weight="700" fill="${token('--ink') || '#000'}">${esc(title)}</text>`
      + `<text x="16" y="34" font-size="11" fill="${token('--muted') || '#555'}">${esc(eqLabel(eq))} · ${esc(eqGroup(eq))} · ${esc(T.ctx ? T.ctx.range.label : '')} · xuất ${esc(vn(stamp()))}</text>`
      + `<g transform="translate(0 ${TH})">${new XMLSerializer().serializeToString(clone).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</g></svg>`;
    const img = new Image(), url = URL.createObjectURL(new Blob([wrap], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas'), s = 2;
      c.width = W * s; c.height = H * s;
      const g = c.getContext('2d'); g.scale(s, s); g.drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      c.toBlob(b => { if (b) App.download(b, `XuHuong_${safe(eq.serial_no)}_${safe(title).slice(0, 60)}.png`); else App.toast('Chưa tạo được ảnh .png', true); }, 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); App.toast('Chưa tạo được ảnh .png', true); };
    img.src = url;
  }

  // ------------------------------------------------------------------ giao tiếp với trang khác
  function reset() { T.equipment = null; T.eqErr = null; T.data = null; T.dataErr = null; T.loadedFor = ''; T.eqId = ''; T.picked = []; T.autoPick = true; T.ctx = null; }
  function invalidate(withEquipment) { T.loadedFor = ''; if (withEquipment) T.equipment = null; }
  /** Mở trang cho một thiết bị (nút "Xem xu hướng" ở Danh mục / Hồ sơ thiết bị / Biên bản đã lưu) */
  function openEquipment(id) {
    if (id !== T.eqId) { T.picked = []; T.autoPick = true; T.items = null; T.phases = null; }
    T.eqId = id; T.loadedFor = ''; locate(id); App.go('trend');
  }
  /** Mở chuỗi số liệu của một ô (icon xu hướng tại ô): target { item, param, config, tap, serial_no, phase } */
  function openSeries(target, back, current) {
    T.pending = { serial_no: target.serial_no, series: E().seriesKey(target) };
    T.back = back || null;
    T.current = current || null;
    App.go('trend');
  }
  function goBack() { const back = T.back; T.back = null; if (back) App.focusCell(back.sec, back.key); }
  States.onRetry('trend', () => { T.loadedFor = ''; T.dataErr = null; return loadTrend(); });
  States.onRetry('trendEq', () => { T.equipment = null; T.eqErr = null; App.render(); });

  window.TrendUI = { render, afterRender, reset, invalidate, openEquipment, openSeries, goBack, pick: (k, on = true) => pick(k, on), _state: T };
})();
