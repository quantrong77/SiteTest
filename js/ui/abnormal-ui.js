// Trang "Thống kê bất thường" (thanh bên, dưới Danh mục thiết bị): thiết bị có hạng mục Không đạt / Cần xem xét theo trạm, loại,
// pha, hạng mục; đếm số thiết bị theo loại (MBA, KH, MC, TI, TU…); xuất Excel. Số liệu: DB.abnormalData, tính ở AbnormalStats.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => App.esc(s);
  const S = () => window.AbnormalStats;
  const PAGE = 300;

  let data = null, err = null, loading = false, title = null, shown = PAGE;
  const F = Object.assign({}, window.AbnormalStats ? AbnormalStats.DEFAULTS : {});

  const canRead = () => !!(window.DB && DB.user && DB.role && DB.role !== 'none');
  const result = () => S().build(data, F, title || (title = S().titler()));

  async function load(force) {
    if (loading || (data && !force) || !canRead()) return;
    loading = true; err = null;
    if (force) paint();
    try { data = await DB.abnormalData(); shown = PAGE; } catch (e) { err = e; data = null; }
    loading = false;
    paint();
  }

  // ---------------------------------------------------------------- vẽ
  function render() {
    const head = '<div class="panel-head ph"><span class="secno">BT</span><div class="ph-title"><h2>Thống kê bất thường</h2><span class="en">thiết bị có hạng mục Không đạt / Cần xem xét</span></div></div>';
    if (!window.DB || !DB.user) return `<section class="panel">${head}${States.empty('Đăng nhập CSDL để xem thống kê thiết bị có kết quả bất thường.')}</section>`;
    if (!canRead()) return `<section class="panel">${head}<div class="callout warn">Tài khoản đang chờ duyệt — chưa xem được số liệu CSDL.</div></section>`;
    return `<section class="panel abn-page">${head}<div id="abnBody">${bodyHTML()}</div></section>`;
  }
  function paint() { const el = $('#abnBody'); if (el) el.innerHTML = bodyHTML(); }

  function bodyHTML() {
    if (err) return States.error('Không tải được số liệu thống kê', err, { retry: 'abnormal' });
    if (!data) return States.loading('Đang tải thiết bị, biên bản và kết quả đánh giá…');
    const r = result();
    return filtersHTML() + `<div id="abnResult">${resultHTML(r)}</div>`;
  }

  function filtersHTML() {
    const ch = S().choices(data);
    const opt = (v, label, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label)}</option>`;
    const clsName = c => { const k = (data.classes || []).find(x => x.code === c); return k ? `${c} – ${k.name_vi}` : c; };
    return `<div class="fields db-filters abn-filters">
        <div class="field"><label for="abnSub">Trạm</label><select id="abnSub">${opt('', 'Tất cả trạm', F.sub)}${ch.subs.map(s => opt(s, s, F.sub)).join('')}</select></div>
        <div class="field"><label for="abnCls">Loại thiết bị</label><select id="abnCls">${opt('', 'Tất cả loại', F.cls)}${ch.classes.map(c => opt(c, clsName(c), F.cls)).join('')}</select></div>
        <div class="field"><label for="abnScope">Lần thí nghiệm</label><select id="abnScope">${opt('latest', 'Gần nhất của mỗi thiết bị', F.scope)}${opt('all', 'Mọi lần', F.scope)}</select></div>
        <div class="field"><label for="abnLevel">Mức</label><select id="abnLevel">${opt('all', 'Không đạt + Cần xem xét', F.level)}${opt('fail', 'Chỉ Không đạt', F.level)}</select></div>
        <div class="field"><label for="abnFrom">Từ ngày</label><input type="date" id="abnFrom" value="${esc(F.from)}"></div>
        <div class="field"><label for="abnTo">Đến ngày</label><input type="date" id="abnTo" value="${esc(F.to)}"></div>
        <div class="field abn-q"><label for="abnQ">Tìm nhanh</label><input type="search" id="abnQ" value="${esc(F.q)}" placeholder="số chế tạo, hạng mục, pha… (gõ không dấu được)"></div>
      </div>
      <div class="row-actions">
        <label class="chk"><input type="checkbox" id="abnFinal" ${F.finalOnly ? 'checked' : ''}> Chỉ biên bản đã chốt</label>
        <button class="btn small" data-act="abnReset">Bỏ lọc</button>
        <button class="btn small" data-act="abnRefresh">Tải lại số liệu</button>
        <button class="btn small primary" data-act="abnExport">Xuất Excel</button>
      </div>`;
  }

  function resultHTML(r) {
    const note = `<p class="hint-text">${esc(S().describe(r.opts))} · ${r.sessions} biên bản trong phạm vi · số liệu tải lúc ${esc(new Date(data.loadedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }))}</p>`;
    return note + classHTML(r) + subHTML(r) + detailHTML(r);
  }

  // Đếm thiết bị theo loại; bấm mã loại để lọc
  function classHTML(r) {
    if (!r.byClass.length) return States.empty('Chưa có thiết bị nào trong danh mục khớp bộ lọc.');
    const num = (n, cls) => `<td class="num">${n ? `<b class="${cls || ''}">${n}</b>` : '<span class="abn-zero">0</span>'}</td>`;
    const rows = r.byClass.map(c => `<tr>
        <td><button type="button" class="link" data-act="abnCls" data-cls="${esc(c.code)}" title="Chỉ xem loại ${esc(c.code)}">${esc(c.code)}</button></td>
        <td>${esc(c.name)}</td><td class="num">${c.total}</td><td class="num">${c.tested}</td>${num(c.fail, 'abn-fail')}${num(c.warn, 'abn-warn')}<td class="num">${c.findings}</td></tr>`).join('');
    const t = r.totals;
    return `<h3 class="abn-h">Số thiết bị theo loại</h3>
      <div class="table-scroll"><table class="ftable abn-cls"><thead><tr><th>Mã</th><th>Loại thiết bị</th><th>Số thiết bị</th><th>Đã thí nghiệm</th><th>Có Không đạt</th><th>Chỉ Cần xem xét</th><th>Dòng bất thường</th></tr></thead>
      <tbody>${rows}</tbody><tfoot><tr><th colspan="2">Tổng</th><td class="num">${t.total}</td><td class="num">${t.tested}</td>${num(t.fail, 'abn-fail')}${num(t.warn, 'abn-warn')}<td class="num">${t.findings}</td></tr></tfoot></table></div>`;
  }

  function subHTML(r) {
    if (!r.bySub.length) return '';
    return `<details class="abn-sub"><summary>Theo trạm (${r.bySub.length})</summary>
      <div class="table-scroll"><table class="ftable"><thead><tr><th>Trạm</th><th>Thiết bị bất thường</th><th>Dòng Không đạt</th><th>Dòng Cần xem xét</th></tr></thead>
      <tbody>${r.bySub.map(s => `<tr><td>${esc(s.sub)}</td><td class="num">${s.equipment}</td><td class="num">${s.fail}</td><td class="num">${s.warn}</td></tr>`).join('')}</tbody></table></div></details>`;
  }

  function detailHTML(r) {
    const head = `<h3 class="abn-h">Chi tiết bất thường (${r.rows.length} dòng)</h3>`;
    if (!r.rows.length) {
      return head + States.empty(r.sessions ? 'Không có hạng mục bất thường trong phạm vi đã chọn.' : 'Chưa có biên bản hiện trường nào trong phạm vi đã chọn.');
    }
    const st = s => `<span class="badge ${s === 'fail' ? 'st-fail' : 'st-warn'}">${esc(S().ST_TEXT[s])}</span>`;
    const list = r.rows.slice(0, shown);
    let prevEq = '', prevSess = '';
    const body = list.map(x => {
      // cùng thiết bị / cùng biên bản với dòng trên: không nhắc lại (dễ đọc theo nhóm)
      const sameEq = x.equipmentId === prevEq, sameSess = x.sessionId === prevSess;
      prevEq = x.equipmentId; prevSess = x.sessionId;
      const eq = sameEq ? '' : `<b>${esc(x.cls)} ${esc(x.serial)}</b>${x.name ? `<div class="note">${esc(x.name)}</div>` : ''}`;
      const where = sameEq ? '' : `${esc(x.sub || '—')}${x.bay ? `<div class="note">${esc(x.bay)}</div>` : ''}`;
      const label = `${x.cls} ${x.serial} ${S().vnDate(x.date)}`;
      const sess = sameSess ? '' : `${esc(S().vnDate(x.date))}${x.reportNo ? `<div class="note">${esc(x.reportNo)}</div>` : ''}${x.sessStatus === 'draft' ? ' <span class="badge st-missing">Nháp</span>' : ''}
        ${x.hasForm ? `<div><button class="btn small" data-act="sessOpen" data-id="${esc(x.sessionId)}" data-label="${esc(label)}">Mở biên bản</button></div>` : ''}`;
      // Đề xuất hướng xử lý: kiến nghị / kết luận của biên bản, chỉ ở dòng đầu mỗi biên bản
      const rec = sameSess ? '' : (x.recommend ? `<div class="abn-rec">${esc(x.recommend)}</div>` : '<span class="note">Biên bản chưa ghi kiến nghị</span>')
        + (!sameSess && x.conclusion ? `<details class="abn-concl"><summary>Kết luận biên bản</summary><div class="note">${esc(x.conclusion)}</div></details>` : '');
      return `<tr class="${sameEq ? 'abn-cont' : ''}"><td>${where}</td><td>${eq}</td><td class="num">${sess}</td><td class="num">${esc(x.phase || '—')}</td>
        <td>${esc(x.sectionTitle)}<div class="note">${esc(x.item)}</div></td><td>${esc(x.detail)}${x.loc ? `<div class="note">${esc(x.loc)}</div>` : ''}</td><td>${st(x.status)}</td><td>${rec}</td></tr>`;
    }).join('');
    const more = r.rows.length > shown
      ? `<div class="row-actions"><button class="btn small" data-act="abnMore">Hiện thêm (${Math.min(PAGE, r.rows.length - shown)} / còn ${r.rows.length - shown} dòng)</button><span class="note">File Excel luôn có đủ ${r.rows.length} dòng.</span></div>` : '';
    return `${head}<div class="table-scroll"><table class="ftable abn-detail"><thead><tr><th>Trạm / ngăn</th><th>Thiết bị</th><th>Ngày TN</th><th>Pha</th><th>Hạng mục</th><th>Chi tiết bất thường</th><th>Đánh giá</th><th>Đề xuất hướng xử lý</th></tr></thead>
      <tbody>${body}</tbody></table></div>${more}`;
  }

  // ---------------------------------------------------------------- xuất Excel
  async function exportXlsx() {
    if (!data) return;
    await Libs.need('XLSX');
    const r = result();
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const at = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const sh = S().sheets(r, { exportedAt: at });
    const wb = XLSX.utils.book_new();
    const add = (aoa, name, cols, filterFrom) => {
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = cols.map(w => ({ wch: w }));
      if (filterFrom != null && aoa.length > filterFrom + 1) {
        ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: filterFrom, c: 0 }, e: { r: aoa.length - 1, c: aoa[filterFrom].length - 1 } }) };
      }
      XLSX.utils.book_append_sheet(wb, ws, name);
    };
    add(sh.summary, 'Theo loại', [10, 34, 12, 16, 16, 16, 16]);
    add(sh.bySub, 'Theo trạm', [34, 20, 16, 18], 0);
    add(sh.detail, 'Chi tiết bất thường', [6, 24, 14, 8, 16, 24, 11, 14, 18, 10, 6, 34, 40, 34, 60, 12, 26, 50, 50], 0);
    const name = `ThongKeBatThuong_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.xlsx`;
    XLSX.writeFile(wb, name);
    App.toast(`Đã xuất ${name} (${r.rows.length} dòng bất thường)`);
  }

  // ---------------------------------------------------------------- thao tác
  async function action(act, btn) {
    if (act === 'abnRefresh') return load(true);
    if (act === 'abnExport') return exportXlsx();
    if (act === 'abnMore') { shown += PAGE; return paintResult(); }
    if (act === 'abnReset') { Object.assign(F, S().DEFAULTS); shown = PAGE; return paint(); }
    if (act === 'abnCls') { F.cls = F.cls === btn.dataset.cls ? '' : btn.dataset.cls; shown = PAGE; return paint(); }
    return undefined;
  }
  function paintResult() { const el = $('#abnResult'); if (el && data) el.innerHTML = resultHTML(result()); }

  const FIELDS = { abnSub: 'sub', abnCls: 'cls', abnScope: 'scope', abnLevel: 'level', abnFrom: 'from', abnTo: 'to' };
  document.addEventListener('change', e => {
    const id = e.target && e.target.id;
    if (FIELDS[id]) { F[FIELDS[id]] = e.target.value; shown = PAGE; paintResult(); }
    else if (id === 'abnFinal') { F.finalOnly = e.target.checked; shown = PAGE; paintResult(); }
  });
  // Tìm nhanh: chỉ vẽ lại phần kết quả (giữ con trỏ trong ô tìm)
  let qTimer = null;
  document.addEventListener('input', e => {
    if (!e.target || e.target.id !== 'abnQ') return;
    F.q = e.target.value; shown = PAGE;
    clearTimeout(qTimer); qTimer = setTimeout(paintResult, 200);
  });

  // nút Thử lại trên khung báo lỗi (States.error(..., { retry: 'abnormal' }))
  States.onRetry('abnormal', () => load(true));
  function afterRender() { load(false); }

  window.AbnormalUI = { render, afterRender, action, load, get data() { return data; } };
})();
