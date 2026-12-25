// Hỏi người dùng khi lưu biên bản gặp bản đã có (CSDL save_session trả mã) — giao diện cho SessionSave.run.
//   const r = await SaveConflictUI.save(saveFn, { serial, asNew, existing, reportNo });   // null khi hủy
(function () {
  'use strict';

  function ask(serial) {
    return {
      confirmFinal: info => AppDialog.confirm(SessionSave.describe(info, serial), { ok: 'Cập nhật bản đã chốt', title: 'Cập nhật bản đã chốt?' }),
      async conflict(info, o) {
        o = o || {};
        const choices = [];
        if (!o.asNew) choices.push({ value: 'update', label: 'Là cùng biên bản – cập nhật', hint: 'Ghi vào bản đã có (sửa số BB theo biên bản đang mở)' });
        choices.push({ value: 'same_day_new', label: 'Lần thí nghiệm khác trong ngày', hint: 'Lưu thành lần thứ 2 trong ngày — bắt buộc ghi lý do', needReason: true });
        choices.push({ value: 'supersede', label: 'Thay thế bản cũ', hint: 'Bản cũ chuyển sang “đã thay thế”, không xóa, không còn trong xu hướng' });
        const msg = SessionSave.describe(info, serial)
          + (o.asNew ? '\nĐã có biên bản cùng ngày — chọn lưu thành lần khác trong ngày hoặc thay thế bản cũ.' : '');
        const c = await AppDialog.choose(msg, choices, { title: 'Đã có biên bản cùng ngày', reasonLabel: 'Lý do (bắt buộc với lần khác trong ngày)' });
        return c ? { choice: c.value, reason: c.reason } : null;
      },
    };
  }

  // Lưu có hỏi: saveFn(opts) gọi Records.saveField(…, opts); ctx.asNew + ctx.existing: "Lưu thành biên bản mới" khi đã có bản cùng ngày
  function save(saveFn, ctx) {
    ctx = ctx || {};
    return SessionSave.run(saveFn, ask(ctx.serial), ctx);
  }

  // Câu báo thành công theo kết quả lưu
  function doneText(r) {
    if (!r) return '';
    if (r.action === 'updated') return `Đã cập nhật biên bản trong CSDL${r.status === 'final' ? ' (đã chốt)' : ''}`;
    if (r.action === 'superseded') return 'Đã lưu bản mới và chuyển bản cũ sang “đã thay thế”';
    return `Đã lưu biên bản mới vào CSDL${r.daySeq > 1 ? ` (lần ${r.daySeq} trong ngày)` : ''}`;
  }

  // Đọc lại PDF & so sánh: bảng ô khác nhau, mặc định chỉ tích ô bản đã lưu đang trống. Trả danh sách khóa được chọn | null (hủy)
  const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function compare(diffs, o) {
    o = o || {};
    return new Promise(resolve => {
      const d = document.createElement('dialog');
      d.className = 'auth-dialog app-dialog cmp-dialog';
      d.setAttribute('aria-labelledby', 'cmpDlgTitle');
      const nFill = diffs.filter(x => x.fill).length;
      d.innerHTML = `<div class="ad-band"><span id="cmpDlgTitle">Đọc lại &amp; so sánh${o.file ? ` — ${esc(o.file)}` : ''}</span>`
        + '<button type="button" class="ad-x" data-cmp="cancel" aria-label="Đóng">' + Icons.svg('x') + '</button></div>'
        + '<div class="ad-body app-dlg-body">'
        + `<p class="app-dlg-msg">${diffs.length} ô đọc từ file khác bản đã lưu${o.status === 'final' ? ' (bản đã chốt)' : ''}. `
        + `Đã tích sẵn ${nFill} ô bản đã lưu đang trống; tích thêm ô muốn ghi đè. Ô không tích giữ nguyên số đã lưu.</p>`
        + '<div class="row-actions flush"><button type="button" class="btn small" data-cmp="fill">Chỉ ô trống</button>'
        + '<button type="button" class="btn small" data-cmp="all">Chọn tất cả</button><button type="button" class="btn small" data-cmp="none">Bỏ chọn</button></div>'
        + '<div class="cmp-scroll"><table class="ftable cmp-table"><thead><tr><th scope="col"><span class="sr-only">Ghi</span></th><th scope="col">Ô</th>'
        + '<th scope="col">Bản đã lưu</th><th scope="col">Đọc từ file</th></tr></thead><tbody>'
        + diffs.map((x, i) => `<tr><td><input type="checkbox" data-i="${i}"${x.fill ? ' checked' : ''} aria-label="Ghi ô ${esc(x.label)}"></td>`
          + `<td>${esc(x.label)}<div class="note">${esc(x.key)}</div></td><td class="num">${x.fill ? '<span class="muted">trống</span>' : esc(x.saved)}</td>`
          + `<td class="num">${esc(x.fresh)}</td></tr>`).join('')
        + '</tbody></table></div>'
        + '<div class="row-actions end flush"><button type="button" class="btn" data-cmp="cancel">Hủy</button>'
        + '<button type="button" class="btn primary" data-cmp="ok">Ghi vào bản đã lưu</button></div></div>';
      document.body.appendChild(d);
      const boxes = [...d.querySelectorAll('input[data-i]')], okBtn = d.querySelector('[data-cmp="ok"]');
      const sync = () => { const n = boxes.filter(b => b.checked).length; okBtn.textContent = `Ghi ${n} ô vào bản đã lưu`; okBtn.disabled = !n; };
      let done = false;
      const finish = v => { if (done) return; done = true; if (d.open) d.close(); d.remove(); resolve(v); };
      d.addEventListener('close', () => finish(null));
      d.addEventListener('change', sync);
      d.addEventListener('click', e => {
        const b = e.target.closest('[data-cmp]');
        if (!b) return;
        const k = b.dataset.cmp;
        if (k === 'cancel') finish(null);
        else if (k === 'ok') finish(boxes.filter(x => x.checked).map(x => diffs[Number(x.dataset.i)].key));
        else { boxes.forEach((x, i) => { x.checked = k === 'all' || (k === 'fill' && diffs[i].fill); }); sync(); }
      });
      sync();
      d.showModal();
      okBtn.focus();
    });
  }

  window.SaveConflictUI = { save, ask, doneText, compare };
})();
