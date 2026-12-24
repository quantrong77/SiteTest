// Trang ẩn "Tải BBTN từ QLTN" (X45, chỉ admin): bấm 3 lần vào tiêu đề trang Sao lưu dữ liệu để mở.
// Chọn trạm (danh mục trạm trong CSDL) và loại biên bản → chép cấu hình, kéo dấu trang "Tải BBTN từ SiteTest", tải bbtn.py + cấu hình.
// Trên QLTN, dấu trang chỉ đọc lưới và tải bản xem biên bản (js/domain/qltn-bbtn.js); bbtn.py xếp thư mục, đọc PDF, lập Excel trên máy.
// App không kết nối tới QLTN.
(function () {
  'use strict';
  const esc = s => App.esc(s);
  const Q = () => window.QltnBbtn;
  /** subs: danh mục trạm (undefined: chưa tải); picked: tên trạm đã chọn; q: ô tìm */
  const S = { subs: /** @type {any[]|undefined} */ (undefined), err: '', picked: new Set(), cats: new Set(window.QltnBbtn ? QltnBbtn.CATS.map(c => c.c) : []), q: '', out: '', deleted: true };
  const isAdmin = () => !!(window.DB && DB.user && DB.role === 'admin');
  const HEAD = '<div class="panel-head"><span class="secno">SL</span><h2>Tải BBTN từ QLTN</h2><span class="en">QLTN download</span></div>';

  async function load() {
    try { S.subs = await DB.listSubstations(); S.err = ''; } catch (err) { S.subs = []; S.err = err.message; }
    if (App.currentSection() === 'qltnBbtn') App.renderMain();
  }
  const shown = () => (S.subs || []).filter(s => !S.q || Q().plain(s.name + ' ' + (s.owner_unit || '')).includes(Q().plain(S.q)));
  const cfg = () => Q().config({ subs: S.subs || [], picked: [...S.picked], cats: [...S.cats], out: S.out.trim(), deleted: S.deleted });

  function render() {
    if (!isAdmin()) return `<section class="panel">${HEAD}<div class="callout warn" role="alert">Chỉ Quản trị dùng được trang này.</div></section>`;
    let h = `<section class="panel qb">${HEAD}`
      + '<p class="note">Tải hàng loạt biên bản thí nghiệm từ trang QLTN về máy, xếp thư mục Trạm / Ngăn lộ / Thiết bị / Pha và lập Excel thống kê. '
      + 'SiteTest không kết nối tới QLTN: dấu trang chạy trong tab QLTN bạn đã đăng nhập, <b>chỉ đọc lưới và tải bản xem biên bản</b>, '
      + 'không thêm, sửa, xóa hay ký gì trên QLTN.</p>';
    if (S.subs === undefined) return h + States.loading('Đang tải danh mục trạm…') + '</section>';
    if (S.err) h += `<div class="callout warn" role="alert">Không tải được danh mục trạm: ${esc(S.err)}</div>`;
    const list = shown(), n = S.picked.size, total = (S.subs || []).length;
    h += '<h3>1. Chọn trạm</h3><label class="qb-lbl" for="qbQ">Tìm trạm</label><div class="qb-bar">'
      + `<div class="field qb-q"><input type="search" id="qbQ" value="${esc(S.q)}" placeholder="Tên trạm hoặc đơn vị"></div>`
      + `<button type="button" class="btn" data-qb="all">${S.q ? 'Chọn các trạm đang hiện' : 'Chọn tất cả'}</button><button type="button" class="btn" data-qb="none">Bỏ chọn</button>`
      + `<span class="qb-n" role="status">Đã chọn <b>${n}</b>/${total} trạm</span></div>`;
    h += list.length ? '<ul class="qb-list">' + list.map(s => {
      const on = S.picked.has(String(s.name).normalize('NFC').trim());
      return `<li><label class="qb-row${on ? ' on' : ''}"><input type="checkbox" data-qb-sub="${esc(s.name)}"${on ? ' checked' : ''}>`
        + `<span class="qb-name">${esc(s.name)}</span>${s.owner_unit ? `<span class="qb-unit" title="${esc(s.owner_unit)}">${esc(s.owner_unit)}</span>` : ''}</label></li>`;
    }).join('') + '</ul>' : `<p class="note">${total ? 'Không có trạm khớp ô tìm.' : 'Danh mục chưa có trạm (Danh mục thiết bị → thêm trạm).'}</p>`;
    h += '<h3>2. Loại biên bản</h3><div class="qb-cats">' + Q().CATS.map(c =>
      `<label class="qb-sub"><input type="checkbox" data-qb-cat="${esc(c.c)}"${S.cats.has(c.c) ? ' checked' : ''}><span>${esc(c.label)}</span></label>`).join('') + '</div>'
      + `<label class="qb-sub"><input type="checkbox" id="qbDel"${S.deleted ? ' checked' : ''}><span>Gồm phiếu của thiết bị đã xóa trên QLTN (“#Không tìm thấy”, kho) — bbtn.py đọc tên trạm trong PDF</span></label>`;
    h += '<h3>3. Thư mục lưu trên máy</h3>'
      + `<label class="field qb-out"><span>Thư mục đích (bbtn.py ghi vào đây)</span><input type="text" id="qbOut" value="${esc(S.out)}" placeholder="Để trống: Documents\\Sao_luu_BBTN"></label>`;
    const ready = n > 0 && S.cats.size > 0;
    h += '<h3>4. Lấy công cụ</h3><div class="row-actions">'
      + `<button type="button" class="btn primary" data-qb="copy"${ready ? '' : ' disabled'}>Chép cấu hình</button>`
      + `<button type="button" class="btn" data-qb="cfgfile"${ready ? '' : ' disabled'}>Tải bbtn_config.json</button>`
      + '<button type="button" class="btn" data-qb="py">Tải bbtn.py</button>'
      + `<a class="btn" data-qb="bm" href="${esc(QltnBbtnPage.bookmarklet())}">Tải BBTN từ SiteTest</a>`
      + '<button type="button" class="btn" data-qb="copybm">Chép mã dấu trang</button></div>'
      + (ready ? '' : '<p class="note">Chọn ít nhất một trạm và một loại biên bản.</p>');
    h += `<h3>5. Các bước</h3><ol class="steps-list qb-steps">
      <li>Lần đầu: kéo nút <b>Tải BBTN từ SiteTest</b> ở trên lên thanh dấu trang của Chrome (Ctrl+Shift+B để hiện thanh). Tải <b>bbtn.py</b> và <b>bbtn_config.json</b> vào cùng một thư mục.
        Máy cần Python 3, <code>pip install openpyxl</code> và <code>pdftotext</code> (Poppler for Windows) trong PATH.</li>
      <li>Mở trang QLTN <b>Tìm kiếm biên bản</b>, tự đăng nhập. Đặt <b>Từ ngày</b> = 01/01/2000, bấm <b>Tìm kiếm</b>. Bấm dấu trang, dán cấu hình (đã bấm Chép cấu hình).</li>
      <li>Với từng đơn vị ở cây bên trái: bấm đơn vị, chờ lưới tải xong, bấm <b>Đọc đơn vị này</b>. Chỉ sang đơn vị khác khi khung báo đủ n/n dòng. Xem bảng số phiếu theo trạm: trạm bằng 0 là dấu hiệu chọn sai.</li>
      <li>Bấm <b>Lưu danh sách</b> (tệp <code>QLTNPACK_manifest_*.json</code> về thư mục Tải về). Trên máy chạy <code>python -I bbtn.py todo</code>: lệnh in số phiếu cần tải và tối đa 800 khóa.</li>
      <li>Dán các khóa vào khung trên QLTN, bấm <b>Tải</b> (lần đầu có thể để trống để tải hết; nên thử một trạm nhỏ trước). Chrome hỏi cho phép tải nhiều tệp thì bấm Cho phép. Giữ tab QLTN mở tới khi xong.</li>
      <li>Trong lúc các gói <code>QLTNPACK_*.zip</code> về dần, chạy <code>python -I bbtn.py place</code> nhiều lần (mỗi lần dưới 3 phút, chạy lại không trùng) tới khi báo <code>con 0</code>. Tải còn thiếu: chạy lại <code>todo</code> rồi bước 5.</li>
      <li>Chạy <code>python -I bbtn.py excel</code>: tạo <code>Thong_ke_BBTN.xlsx</code> (Tổng hợp, Danh sách BBTN, Phiếu chưa có file) và báo đối chiếu. Xong khi <code>chua tai 0</code>, <code>mat file/sai kich thuoc 0</code>, <code>trung duong dan 0</code>.</li>
      <li>Lần sau chỉ tải phiếu mới: làm lại bước 2–7 (giữ thư mục <code>_he_thong</code> trong thư mục đích).</li></ol>`;
    return h + '</section>';
  }

  async function copy(text, ok) {
    try { await navigator.clipboard.writeText(text); App.toast(ok); } catch (e) { App.toast('Trình duyệt không cho chép — thử lại.', true); }
  }
  function saveFile(blob, name) {
    const a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  }
  async function action(act) {
    if (act === 'all') shown().forEach(s => S.picked.add(String(s.name).normalize('NFC').trim()));
    else if (act === 'none') { if (S.q) shown().forEach(s => S.picked.delete(String(s.name).normalize('NFC').trim())); else S.picked.clear(); }
    else if (act === 'copy') { const c = cfg(); await copy(JSON.stringify(c), `Đã chép cấu hình ${c.stations.length} trạm — trên QLTN bấm dấu trang rồi dán.`); return; }
    else if (act === 'cfgfile') { saveFile(new Blob([JSON.stringify(cfg(), null, 1)], { type: 'application/json' }), 'bbtn_config.json'); return; }
    else if (act === 'py') {
      try {
        const r = await fetch('bbtn/bbtn.py', { cache: 'no-cache' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        saveFile(new Blob([await r.text()], { type: 'text/x-python' }), 'bbtn.py');
      } catch (err) { App.toast('Không tải được bbtn.py: ' + err.message, true); }
      return;
    } else if (act === 'copybm') { await copy(QltnBbtnPage.bookmarklet(), 'Đã chép mã dấu trang — tạo dấu trang mới, dán vào ô URL.'); return; }
    else return;
    App.renderMain();
  }

  document.addEventListener('click', e => {
    const t = e.target instanceof Element ? e.target : null;
    // Vùng ẩn: bấm 3 lần vào tiêu đề trang Sao lưu dữ liệu (chỉ admin)
    if (t && e.detail === 3 && App.currentSection() === 'backup' && t.closest('.panel-head h2') && isAdmin()) { App.go('qltnBbtn'); return; }
    const b = t && t.closest('[data-qb]');
    if (!b || App.currentSection() !== 'qltnBbtn') return;
    const act = /** @type {HTMLElement} */ (b).dataset.qb || '';
    if (act === 'bm') { e.preventDefault(); App.toast('Kéo nút này lên thanh dấu trang (không bấm ở đây), rồi dùng trên trang QLTN.'); return; }
    action(act).catch(err => App.toast('Lỗi: ' + err.message, true));
  });
  document.addEventListener('change', e => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (!t || App.currentSection() !== 'qltnBbtn') return;
    if (t.dataset.qbSub) { const k = String(t.dataset.qbSub).normalize('NFC').trim(); if (t.checked) S.picked.add(k); else S.picked.delete(k); }
    else if (t.dataset.qbCat) { if (t.checked) S.cats.add(t.dataset.qbCat); else S.cats.delete(t.dataset.qbCat); }
    else if (t.id === 'qbDel') S.deleted = t.checked;
    else if (t.id === 'qbOut') { S.out = t.value; return; }
    else return;
    App.renderMain();
  });
  document.addEventListener('input', e => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (!t || App.currentSection() !== 'qltnBbtn') return;
    if (t.id === 'qbOut') S.out = t.value;
    if (t.id === 'qbQ') {
      S.q = t.value; const pos = t.selectionStart;
      App.renderMain();
      const n = /** @type {HTMLInputElement|null} */ (document.getElementById('qbQ'));
      if (n) { n.focus(); n.setSelectionRange(pos, pos); }
    }
  });
  function afterRender() { if (S.subs === undefined && isAdmin()) load(); }
  function reset() { S.subs = undefined; S.picked.clear(); S.err = ''; }
  document.addEventListener('auth:changed', reset);

  window.QltnBbtnUI = { render, afterRender, reset, _state: S };
})();
