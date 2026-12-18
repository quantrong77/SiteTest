// Hộp thoại xác nhận / nhập theo giao diện app, thay confirm() / prompt() của trình duyệt.
//   if (!(await AppDialog.confirm('Xóa …?', { ok: 'Xóa thiết bị', danger: true }))) return;
//   const s = await AppDialog.prompt('Nhập ngày …', { title, placeholder, ok });   // null khi hủy
// Nhãn nút OK nêu đúng việc sẽ làm. danger: nút đỏ, tiêu điểm đặt sẵn ở nút Hủy (Enter không xóa nhầm).
// Mở nhiều hộp liền nhau thì xếp hàng; đè lên hộp thoại máy đo đang mở được (lớp trên cùng của <dialog>).
(function () {
  'use strict';
  let queue = Promise.resolve();
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // mỗi lần mở một thẻ <dialog> mới, gỡ khi đóng: sự kiện close đến trễ của hộp trước không chạm hộp sau
  function host(danger) {
    const d = document.createElement('dialog');
    d.id = 'appDialog';
    d.className = 'auth-dialog app-dialog' + (danger ? ' danger' : '');
    d.setAttribute('aria-labelledby', 'appDlgTitle');
    d.setAttribute('aria-describedby', 'appDlgMsg');
    document.body.appendChild(d);
    return d;
  }

  function show(kind, message, o) {
    return new Promise(resolve => {
      const danger = !!o.danger, d = host(danger);
      d.innerHTML = `<div class="ad-band"><span id="appDlgTitle">${esc(o.title || (kind === 'prompt' ? 'Nhập thông tin' : 'Xác nhận'))}</span>`
        + '<button type="button" class="ad-x" data-dlg="cancel" aria-label="Đóng">×</button></div>'
        + `<form method="dialog" class="ad-body app-dlg-body"><p id="appDlgMsg" class="app-dlg-msg">${esc(message)}</p>`
        + (kind === 'prompt' ? `<input class="app-dlg-input" name="v" value="${esc(o.value)}" placeholder="${esc(o.placeholder)}" aria-labelledby="appDlgMsg" autocomplete="off">` : '')
        + `<div class="row-actions end flush"><button type="button" class="btn" data-dlg="cancel">${esc(o.cancel || 'Hủy')}</button>`
        + `<button type="submit" class="btn primary${danger ? ' danger' : ''}">${esc(o.ok || 'Đồng ý')}</button></div></form>`;
      const input = d.querySelector('.app-dlg-input');
      let done = false;
      const onClose = () => finish(false); // Esc
      function finish(ok) {
        if (done) return;
        done = true;
        d.removeEventListener('close', onClose);
        if (d.open) d.close();
        d.remove();
        resolve(kind === 'prompt' ? (ok ? input.value : null) : ok);
      }
      d.addEventListener('close', onClose);
      d.querySelectorAll('[data-dlg="cancel"]').forEach(b => b.addEventListener('click', () => finish(false)));
      d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); finish(true); });
      d.showModal();
      const first = input || d.querySelector(danger ? '.row-actions [data-dlg="cancel"]' : '.btn.primary');
      first.focus();
      if (input) input.select();
    });
  }

  function enqueue(kind, message, opts) {
    const run = () => show(kind, message, opts || {});
    const p = queue.then(run, run);
    queue = p.catch(() => {});
    return p;
  }

  // nút × của các hộp thoại tĩnh trong index.html (thay onclick nội dòng)
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-dlg-close]');
    const d = b && b.closest('dialog');
    if (d) d.close();
  });

  window.AppDialog = {
    confirm: (message, opts) => enqueue('confirm', message, opts),
    prompt: (message, opts) => enqueue('prompt', message, opts),
  };
})();
