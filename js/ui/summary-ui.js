// Hai kiểu hiển thị trang Tổng hợp & kết luận (mẫu C1, C2, chủ dự án duyệt 30/12/2026):
//   list — danh sách hạng mục đúng thứ tự, mở sẵn các dòng Không đạt / Cần xem xét kèm nút tới đúng ô
//   page — trình bày như bảng hạng mục trang 1 của BBTN, bên cạnh là danh sách cần xử lý
// Ô chọn đánh giá, lý do, kết luận dùng chung thuộc tính data-sum* với kiểu bảng nên lưu và kiểm tra như cũ.
(function () {
  'use strict';
  const { ST_TEXT } = Common;
  const esc = s => App.esc(s);
  const MAX = 4; // số dòng hiện sẵn mỗi hạng mục; còn lại xem ở bước Đánh giá

  function itemsOf(m) {
    const review = FinalCheck.review(m.state, m.res, m.schema);
    return m.schema.sections.map(s => {
      const S = m.res.sec[s.id];
      const bad = S.skipped ? [] : m.res.findings.filter(f => f.sec === s.id && (f.status === 'fail' || f.status === 'warn'))
        .sort((a, b) => Common.RANK[b.status] - Common.RANK[a.status]);
      const nan = review.notNumber.filter(x => x.sec.id === s.id);
      const miss = S.skipped ? 0 : m.res.findings.filter(f => f.sec === s.id && f.status === 'missing').length;
      return { s, S, bad, nan, miss, need: !S.skipped && (bad.length > 0 || nan.length > 0) };
    });
  }
  const badge = S => `<span class="badge ${S.status ? 'st-' + S.status : 'st-none'}">${esc(S.text || 'Chưa nhập')}</span>`;
  const goBtn = (sec, keys, name) => `<button type="button" class="btn small" data-sumgo="${esc(sec)}" data-sumkeys="${esc((keys || []).join('|'))}" aria-label="Mở ô này: ${esc(name)}">Mở ô này</button>`;
  function issuesHTML(x) {
    const rows = x.nan.map(n => `<li class="su-i st-warn"><div><b>${esc(n.label)}</b><span>Không phải số, chưa được đánh giá</span></div>${goBtn(x.s.id, [n.key], n.label)}</li>`)
      .concat(x.bad.map(f => {
        const name = [f.item, f.loc].filter(Boolean).join(', ');
        return `<li class="su-i st-${f.status}"><div><b>${esc(name)}</b><span>${[f.meas && `Đo ${esc(f.meas)}`, f.dev && `lệch ${esc(GridView.devText(f.dev))}`, f.limit && `giới hạn ${esc(f.limit)}`].filter(Boolean).join(', ')}</span></div>${goBtn(x.s.id, f.keys, name)}</li>`;
      }));
    return `<ul class="su-is">${rows.slice(0, MAX).join('')}</ul>`
      + (rows.length > MAX ? `<button type="button" class="btn small su-more" data-sumgo="${esc(x.s.id)}" data-sumstep="eval">Còn ${rows.length - MAX} dòng, xem ở bước Đánh giá</button>` : '');
  }
  const missHTML = x => (x.miss ? `<span class="su-miss">${x.miss} dòng thiếu dữ liệu so sánh</span>` : '');
  function countsHTML(items) {
    const n = {}; items.forEach(x => { const k = x.S.skipped ? 'skip' : x.S.status || 'none'; n[k] = (n[k] || 0) + 1; });
    return `<div class="su-counts">${[['fail', ST_TEXT.fail], ['warn', ST_TEXT.warn], ['missing', ST_TEXT.missing], ['pass', ST_TEXT.pass], ['info', ST_TEXT.info], ['none', 'Chưa nhập'], ['skip', 'Không thực hiện']]
      .filter(([k]) => n[k]).map(([k, t]) => `<span class="badge st-${k === 'skip' ? 'none' : k}">${n[k]} ${esc(String(t).toLowerCase())}</span>`).join('')}</div>`;
  }
  const doneHTML = (m, x) => `<label class="su-tick">${m.tickHTML(x.s)}<span>Đã thí nghiệm</span></label>`;

  function listHTML(m, items) {
    return `<ol class="su-list">${items.map(x => `<li class="su-item${x.S.skipped ? ' is-skip' : ''}${x.need ? ` is-need st-${x.S.status}` : ''}">
      <div class="su-row"><span class="su-no">${esc(String(x.s.no))}</span><span class="su-name">${esc(x.s.title)}${missHTML(x)}${doneHTML(m, x)}</span>${badge(x.S)}<div class="su-sel">${m.selectHTML(x.s, true)}</div></div>
      ${x.need ? issuesHTML(x) : ''}</li>`).join('')}</ol>`;
  }
  function paperHTML(m, items) {
    const v = m.state.v, line = (t, x) => `<div><dt>${t}</dt><dd>${esc(x || 'chưa có')}</dd></div>`;
    return `<article class="su-paper"><h3>Biên bản thí nghiệm ${esc(String(m.typeLabel || '').toLowerCase())}</h3>
      <dl class="su-inf">${line('Trạm', v['meta.project'])}${line('Số chế tạo', v['meta.serial'])}${line('Ngày thí nghiệm', v['meta.date'])}${line('Loại thí nghiệm', v['meta.reason'])}</dl>
      <table class="su-tbl"><thead><tr><th>STT</th><th>Hạng mục</th><th>Thực hiện</th><th>Đánh giá</th></tr></thead><tbody>${items.map(x => `<tr class="${x.S.skipped ? 'is-skip' : x.need ? `st-${x.S.status}` : ''}">
        <td>${esc(String(x.s.no))}</td><td>${esc(x.s.title)}</td><td>${m.tickHTML(x.s)}</td><td>${m.selectHTML(x.s, true)}</td></tr>`).join('')}</tbody></table>
      ${m.tailHTML}</article>`;
  }
  function todoHTML(items) {
    const need = items.filter(x => x.need), empty = items.filter(x => !x.S.skipped && !x.S.status);
    if (empty.length === items.filter(x => !x.S.skipped).length) return '<h3>Chưa có số liệu</h3><p>Nhập ít nhất một hạng mục, app sẽ đánh giá và điền vào trang bên cạnh.</p>';
    return `<h3>${need.length ? 'Cần xử lý trước khi chốt' : 'Không còn mục phải xử lý'}</h3>`
      + need.map(x => `<section class="su-todo"><h4>${esc(`${x.s.no}. ${x.s.title}`)} ${badge(x.S)}</h4>${issuesHTML(x)}</section>`).join('')
      + (empty.length ? `<p><b>Chưa nhập:</b> ${empty.map(x => esc(`${x.s.no}. ${x.s.title}`)).join('; ')}</p>` : '');
  }
  function render(kind, m) {
    const items = itemsOf(m);
    const detail = `<details class="su-detail"><summary>Bảng đánh giá chi tiết theo tiêu chuẩn</summary>${m.findingsHTML}</details>`;
    if (kind === 'page') return `<div class="su-wrap su-page"><aside class="su-side">${countsHTML(items)}${todoHTML(items)}${m.actionsHTML}</aside><div class="su-desk">${paperHTML(m, items)}</div></div>${detail}`;
    return `${countsHTML(items)}<div class="su-wrap su-lst">${listHTML(m, items)}<aside class="su-side"><h3>Kết luận ghi vào BBTN</h3>${m.tailHTML}${m.actionsHTML}</aside></div>${detail}`;
  }

  // Mở đúng ô: về bước Nhập số liệu của hạng mục, đưa con trỏ vào ô đầu tiên của dòng đánh giá
  // (dòng chung của hàng như lệch giữa các pha không có ô nhập riêng → ô đầu tiên của hàng đó)
  const seen = el => el && el.getClientRects().length > 0;
  function openCell(sec, keys, step) {
    Workflow.setStep(sec, step || 'data');
    App.go(sec);
    if (step) return;
    const main = document.querySelector('#main');
    let el = null;
    for (const k of keys) {
      const q = CSS.escape(k), a = main.querySelector(`[data-k="${q}"]`), c = main.querySelector(`[data-c="${q}"]`);
      el = seen(a) ? a : null;
      const tr = !el && (a || c) && (a || c).closest('tr');
      if (tr) el = [...tr.querySelectorAll('td [data-k]')].find(seen) || null;
      if (el) break;
    }
    if (!el) return;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    el.focus({ preventScroll: true });
    if (el.tagName === 'INPUT' && el.select) el.select();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-sumgo]');
    if (b) openCell(b.dataset.sumgo, (b.dataset.sumkeys || '').split('|').filter(Boolean), b.dataset.sumstep);
  });
  window.SummaryUI = { render, openCell };
})();
