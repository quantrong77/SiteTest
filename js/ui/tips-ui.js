// Gọn mắt: đoạn giải thích dài (hint-text, khung ghi chú thông tin) chỉ hiện câu đầu + nút ⓘ; bấm ⓘ mở bong bóng
// chứa phần còn lại (bấm ra ngoài / Esc để đóng). Tự áp cho mọi trang vẽ vào #main (theo dõi thay đổi DOM).
// Không thu gọn: cảnh báo (callout warn / bad), khối có data-notip, nội dung hướng dẫn sử dụng. Khối có nút / ô nhập / bảng:
// chỉ thu phần chữ đứng trước chúng; nút, bảng giữ nguyên chỗ (phải thấy, thao tác được ngay).
(function () {
  'use strict';
  const MIN_LEN = 150;          // ngắn hơn: giữ nguyên
  const SUM_MIN = 30, SUM_MAX = 170; // câu đầu làm tóm tắt nằm trong khoảng này (ký tự)
  const REST_MIN = 60;          // phần thu vào bong bóng ngắn hơn: không đáng thu, giữ nguyên
  const SEL = '.hint-text, .callout';
  const SKIP = '.warn, .bad, .fail, [data-notip], .help-panel *, .help-panel, .tip-more, .tip-more *';
  const INTERACTIVE = 'button, input, select, textarea, table, details, [contenteditable="true"]';

  // Vị trí cắt tóm tắt trong chuỗi chữ: hết câu đầu (". " / "; " / "! " / "? " trước chữ hoa, số, ngoặc); không có → ngắt ở dấu cách
  // (không cắt ở dấu hai chấm: câu tóm tắt kết thúc bằng ":" đọc như bị cụt)
  function cutAt(text) {
    const re = /[.;!?](?=\s+[A-ZÀ-ỸĐ0-9“"(«])/g;
    let m;
    while ((m = re.exec(text))) {
      const i = m.index + 1;
      if (i >= SUM_MIN && i <= SUM_MAX) return { at: i, ellipsis: false };
      if (i > SUM_MAX) break;
    }
    const sp = text.lastIndexOf(' ', SUM_MAX - 20);
    return sp > SUM_MIN ? { at: sp, ellipsis: true } : null;
  }

  // Nút con trực tiếp đầu tiên chứa nút / ô nhập / bảng (null: không có) và số ký tự chữ đứng trước nó
  function firstBlock(el) {
    let len = 0;
    for (const c of el.childNodes) {
      if (c.nodeType === 1 && (c.matches(INTERACTIVE) || c.querySelector(INTERACTIVE))) return { node: c, before: len };
      len += c.textContent.length;
    }
    return { node: null, before: len };
  }
  // Tách phần chữ từ vị trí ký tự `at` của textContent tới trước nút `stop` (null: tới hết) → fragment (giữ in đậm, liên kết)
  function split(el, at, stop) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n, pos = 0;
    while ((n = walker.nextNode())) {
      const len = n.nodeValue.length;
      if (pos + len >= at) {
        const range = document.createRange();
        range.setStart(n, at - pos);
        if (stop) range.setEndBefore(stop); else range.setEnd(el, el.childNodes.length);
        return range.extractContents();
      }
      pos += len;
    }
    return null;
  }

  let seq = 0;
  function enhance(el) {
    if (el.dataset.tip) return;
    el.dataset.tip = '1';
    if (el.matches(SKIP) || el.closest('[data-notip], .help-panel')) return;
    const blk = firstBlock(el);
    // chỉ xét phần chữ trước khối nút / bảng
    const text = el.textContent.slice(0, blk.before).replace(/\s/g, ' ');
    if (text.trim().length < MIN_LEN) return;
    const cut = cutAt(text);
    if (!cut || text.slice(cut.at).trim().length < REST_MIN) return;
    const rest = split(el, cut.at, blk.node);
    if (!rest || !rest.textContent.trim()) return;
    const id = `tip${++seq}`;
    const more = document.createElement('span');
    more.className = 'tip-more';
    more.id = id;
    more.hidden = true;
    more.setAttribute('role', 'note');
    more.appendChild(rest);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tip-btn';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', id);
    btn.setAttribute('aria-label', 'Xem giải thích đầy đủ');
    btn.title = 'Xem giải thích đầy đủ';
    if (window.Icons) btn.innerHTML = Icons.svg('info'); else btn.textContent = 'i';
    const at = blk.node; // chèn trước khối nút / bảng (null: cuối khối)
    if (cut.ellipsis) el.insertBefore(document.createTextNode('…'), at);
    el.insertBefore(btn, at);
    el.insertBefore(more, at);
    el.classList.add('tip-host');
  }

  function closeAll(except) {
    document.querySelectorAll('.tip-btn[aria-expanded="true"]').forEach(b => {
      if (b === except) return;
      b.setAttribute('aria-expanded', 'false');
      const m = document.getElementById(b.getAttribute('aria-controls'));
      if (m) m.hidden = true;
    });
  }
  function toggle(btn) {
    const m = document.getElementById(btn.getAttribute('aria-controls'));
    if (!m) return;
    const open = btn.getAttribute('aria-expanded') !== 'true';
    closeAll(btn);
    btn.setAttribute('aria-expanded', String(open));
    m.hidden = !open;
    if (open) {
      // giữ bong bóng trong màn hình: dịch ngang (biến CSS --tip-dx, ghi qua CSSOM — CSP cho phép)
      m.style.removeProperty('--tip-dx');
      const r = m.getBoundingClientRect(), pad = 8;
      let dx = 0;
      if (r.right > window.innerWidth - pad) dx = window.innerWidth - pad - r.right;
      if (r.left + dx < pad) dx = pad - r.left;
      if (dx) m.style.setProperty('--tip-dx', `${Math.round(dx)}px`);
    }
  }

  function scan(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll(SEL).forEach(enhance);
  }
  let timer = null;
  function schedule() { clearTimeout(timer); timer = setTimeout(() => scan(document.getElementById('main')), 40); }

  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.tip-btn');
    if (b) { e.preventDefault(); e.stopPropagation(); toggle(b); return; }
    if (!(e.target.closest && e.target.closest('.tip-more'))) closeAll();
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const open = document.querySelector('.tip-btn[aria-expanded="true"]');
    if (open) { e.stopPropagation(); closeAll(); open.focus(); }
  }, true);

  function start() {
    const main = document.getElementById('main');
    if (!main) { setTimeout(start, 200); return; }
    new MutationObserver(schedule).observe(main, { childList: true, subtree: true });
    schedule();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.TipsUI = { cutAt, enhance, scan, MIN_LEN, REST_MIN };
})();
