// Trạng thái chung của trang (GĐ 5, docs/KE_HOACH_PRODUCTION.md): đang tải / rỗng / lỗi theo một mẫu — nói rõ việc gì
// xảy ra và bấm gì tiếp. Lỗi tải dữ liệu không được hiện như danh sách rỗng ("Chưa có…"): dùng States.error có nút Thử lại.
// Bắt lỗi chưa xử lý (window error / unhandledrejection) → thông báo + ghi vào States.errors, không để trắng trang.
// Nạp trước các module giao diện khác để bắt được lỗi của chúng; Notify (auth-ui.js) chỉ dùng lúc chạy.
(function () {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const MAX_LOG = 30;
  const errors = []; // { at, where, msg, stack }
  const retries = new Map(); // khóa → hàm chạy lại khi bấm "Thử lại"

  // Lỗi → câu người dùng hiểu được và việc nên làm. Giữ nguyên thông điệp gốc để báo lỗi khi cần.
  function explain(err) {
    const raw = String((err && (err.message || err.error_description)) || err || '').trim();
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (offline || /failed to fetch|networkerror|load failed|network request failed|err_internet|err_network/i.test(raw)) {
      return { title: 'Mất kết nối mạng', hint: 'Số liệu đã nhập vẫn lưu trên máy này. Kiểm tra mạng rồi bấm Thử lại.', act: 'Kiểm tra mạng rồi làm lại thao tác.', raw };
    }
    if (/timeout|timed out|quá thời gian|trong \d+ giây/i.test(raw)) {
      return { title: 'Máy chủ phản hồi quá lâu', hint: 'Mạng có thể đang chậm. Bấm Thử lại sau ít phút.', act: 'Làm lại thao tác sau ít phút.', raw };
    }
    if (/jwt|token.*expired|invalid refresh token|not authenticated|401/i.test(raw)) {
      return { title: 'Phiên đăng nhập đã hết hạn', hint: 'Đăng nhập lại ở trang CSDL rồi bấm Thử lại.', act: 'Đăng nhập lại ở trang CSDL.', raw, nav: { page: 'db', label: 'Đăng nhập CSDL' } };
    }
    if (/permission denied|row-level security|42501|403/i.test(raw)) {
      return { title: 'Tài khoản chưa có quyền', hint: 'Nhờ quản trị cấp quyền cho tài khoản này.', act: 'Nhờ quản trị cấp quyền cho tài khoản này.', raw };
    }
    if (/relation .* does not exist|schema cache|could not find the (table|function)|42P01|PGRST20\d/i.test(raw)) {
      return { title: 'CSDL chưa được cập nhật', hint: 'Quản trị cần chạy migration mới nhất trên Supabase.', act: 'Quản trị cần chạy migration mới nhất trên Supabase.', raw };
    }
    return { title: '', hint: 'Bấm Thử lại. Nếu vẫn lỗi, gửi nội dung lỗi cho quản trị.', act: 'Nếu thao tác chưa xong, làm lại.', raw };
  }

  // ---------------------------------------------------------------- mẫu HTML
  // action: { label, nav } (sang trang) | { label, attrs: 'data-act="…" data-id="…"' } (nút có sẵn trình xử lý)
  function actionHTML(a, cls = 'btn small') {
    if (!a) return '';
    const attrs = a.nav ? `data-nav="${esc(a.nav)}"` : (a.attrs || '');
    return `<button type="button" class="${cls}" ${attrs}>${esc(a.label)}${a.nav && window.Icons ? Icons.svg('chevron-right') : ''}</button>`;
  }
  function loading(text) {
    return `<div class="empty state-loading" role="status" aria-live="polite"><span class="spin" aria-hidden="true"></span><span>${esc(text || 'Đang tải…')}</span></div>`;
  }
  // text: việc gì (đã escape sẵn nếu html: true); action: bước tiếp theo
  function empty(text, action, opts = {}) {
    const body = opts.html ? text : esc(text);
    return `<div class="empty state-empty"><span>${body}</span>${action ? ' ' + actionHTML(action) : ''}</div>`;
  }
  // what: việc không làm được ("Không tải được danh sách biên bản"); err: lỗi gốc; retry: khóa đã đăng ký bằng onRetry;
  // note: câu thêm trước gợi ý theo loại lỗi (vd "File trên máy vẫn xem được"); hint: thay hẳn gợi ý
  function error(what, err, opts = {}) {
    const ex = explain(err);
    const retry = opts.retry && retries.has(opts.retry)
      ? `<button type="button" class="btn small primary" data-state-retry="${esc(opts.retry)}">Thử lại</button>` : '';
    const nav = ex.nav ? actionHTML({ label: ex.nav.label, nav: ex.nav.page }) : '';
    const extra = opts.action ? actionHTML(opts.action) : '';
    const detail = ex.raw && ex.raw !== ex.title ? `<details class="state-detail"><summary>Chi tiết lỗi</summary><code>${esc(ex.raw)}</code></details>` : '';
    return `<div class="callout warn state-error" role="alert"><div class="state-msg"><b>${esc(what)}${ex.title ? `: ${esc(ex.title.toLocaleLowerCase('vi'))}` : ''}.</b> `
      + `<span>${opts.note ? esc(opts.note) + ' ' : ''}${esc(opts.hint || ex.hint)}</span></div>`
      + (retry || nav || extra ? `<div class="row-actions">${retry}${nav}${extra}</div>` : '') + detail + '</div>';
  }
  function onRetry(key, fn) { retries.set(key, fn); }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-state-retry]');
    if (!b) return;
    const fn = retries.get(b.dataset.stateRetry);
    if (!fn) return;
    b.disabled = true; b.textContent = 'Đang thử lại…';
    Promise.resolve().then(fn).catch(err => report(err, 'Thử lại')).finally(() => { if (b.isConnected) { b.disabled = false; b.textContent = 'Thử lại'; } });
  });

  // ---------------------------------------------------------------- lỗi chưa xử lý
  // where: nơi xảy ra (vd "Vẽ trang summary"); quiet: chỉ ghi, không hiện thông báo
  function report(err, where, opts = {}) {
    const msg = String((err && err.message) || err || 'Lỗi không rõ');
    errors.push({ at: new Date().toISOString(), where: where || '', msg, stack: String((err && err.stack) || '').split('\n').slice(0, 6).join('\n') });
    while (errors.length > MAX_LOG) errors.shift();
    console.error(where ? `[${where}]` : '[lỗi]', err);
    if (opts.quiet || !window.Notify) return;
    const ex = explain(err);
    // cùng một lỗi lặp lại chỉ một thông báo (id theo nội dung)
    Notify.show({ id: 'err-' + msg.slice(0, 60).replace(/[^\w]+/g, '-'), type: 'error', title: ex.title || 'Có lỗi xảy ra',
      msg: `${ex.title ? '' : msg.replace(/[.\s]+$/, '') + '. '}Số liệu đã nhập không bị mất. ${ex.act}` });
  }
  // Lỗi vô hại của trình duyệt / script ngoài không đọc được nội dung
  const IGNORE = /ResizeObserver loop|^Script error\.?$|AbortError|The user aborted a request|The operation was aborted/i;
  // test (vm) không có window.addEventListener: chỉ mẫu HTML và report
  const onWin = (type, fn) => { if (typeof window.addEventListener === 'function') window.addEventListener(type, fn); };
  onWin('error', e => {
    if (e.target && e.target !== window) return; // lỗi tải ảnh / script (đã có onerror riêng)
    const msg = (e.error && e.error.message) || e.message || '';
    if (IGNORE.test(msg)) return;
    report(e.error || msg, 'Lỗi trong trang');
  });
  onWin('unhandledrejection', e => {
    const r = e.reason, msg = String((r && r.message) || r || '');
    if (IGNORE.test(msg) || (r && r.name === 'AbortError')) return;
    report(r, 'Thao tác chưa xong');
  });

  // Nội dung trang khi trình vẽ trang lỗi: báo rõ, cho thử lại hoặc về trang chính; không trắng trang
  function pageError(title, err) {
    return `<section class="panel"><div class="panel-head"><h2>${esc(title || 'Không hiển thị được trang')}</h2></div>`
      + error('Trang này gặp lỗi khi hiển thị', err, { retry: 'page', hint: 'Số liệu đã nhập không bị ảnh hưởng. Bấm Thử lại hoặc về trang chính.', action: { label: 'Về trang chính', nav: 'home' } })
      + '</section>';
  }

  window.States = { loading, empty, error, pageError, onRetry, report, explain, errors };
})();
