// Trang hướng dẫn trong ứng dụng; bộ chuyển đổi Markdown nhỏ chỉ nhận cú pháp trong tài liệu dự án.
(function () {
  'use strict';
  const GITHUB = 'https://github.com/quantrong77/SiteTest/blob/main/docs/HUONG_DAN_SU_DUNG.md';
  const CONTEXT = {
    general: 'Mục 0', visual: 'Mục 1', noload: 'Mục 2', ir: 'Mục 3', vector: 'Mục 4', bushing: 'Mục 5',
    wtgd: 'Mục 6', dcr: 'Mục 7', ratio: 'Mục 8', oltc: 'Mục 9', moisture: 'Mục 10', bct: 'Mục 11', shortCircuit: 'Thí nghiệm ngắn mạch MBA',
    summary: 'Tổng hợp', appendix: 'Phụ lục BBTN', db: 'CSDL', trend: 'Xu hướng', history: 'Các lần thí nghiệm trước', compare: 'Bảng đối chiếu',
    siteReport: 'Báo cáo hiện trường', qltn: 'Gửi sang QLTN', oltcAppx: 'Phụ lục chụp sóng OLTC', importReport: 'Nhập BBTN cũ',
    standards: 'Thư viện', schematics: 'Mạch nội bộ thiết bị', criteria: 'Bộ tiêu chí', kconf: 'hệ số quy đổi sứ', guidecfg: 'Cấu hình hướng dẫn đo',
    field: 'Nhập hiện trường', model3d: 'Mô hình 3D', home: 'Trang chính',
    fieldSheet: 'Phiếu hiện trường', fieldTrip: 'Nhập hiện trường trực tiếp trên app'
  };
  // Loại thiết bị khác MBA: hạng mục và khởi tạo trỏ vào phần riêng của loại (vd "TI · Mục 6"); trang chung giữ như trên
  const TYPE_CONTEXT = { TI: 'TI', TU: 'TU' };
  const NAV_CONTEXT = {
    factory: 'Số liệu xuất xưởng', catalog: 'Danh mục thiết bị', users: 'Người dùng & phân quyền'
  };
  const slug = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function inline(text) {
    let s = esc(text);
    s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, raw) => {
      const href = raw.trim();
      const app = /^#app:([\w]+)(?:\/(prep|guide|data|eval))?$/.exec(href);
      if (app) return `<button type="button" class="btn small help-go" data-help-go="${app[1]}${app[2] ? '/' + app[2] : ''}">${label}</button>`;
      if (/^#[\w-]+$/.test(href)) return `<a href="${href}">${label}</a>`;
      if (/^https?:\/\//i.test(href) || /^(?:\.\.\/|\.\/|\/)?[\w.-]+(?:\/[\w.-]+)*(?:#[\w-]+)?$/i.test(href) && !/\.md(?:$|#)/i.test(href)) {
        return `<a href="${esc(href)}"${/^https?:/i.test(href) ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
      }
      return label;
    });
    return s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![*\w])/g, '$1<em>$2</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  // opts.image(alt, src) → HTML: dòng chỉ có ![alt](src) thành hình (Hướng dẫn đo); không có opts thì giữ dạng chữ
  function mdToHtml(markdown, opts) {
    const lines = String(markdown || '').replace(/\r/g, '').split('\n');
    const out = []; let para = [], list = '', table = false, headingCount = {};
    const flushPara = () => { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } };
    const closeList = () => { if (list) { out.push(`</${list}>`); list = ''; } };
    const closeTable = () => { if (table) { out.push('</tbody></table></div>'); table = false; } };
    const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim());
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*\|.*\|\s*$/.test(line)) {
        flushPara(); closeList();
        const row = cells(line);
        if (row.every(x => /^:?-{3,}:?$/.test(x))) continue;
        if (!table) {
          const next = lines[i + 1] || '';
          const isHeader = /^\s*\|.*\|\s*$/.test(next) && cells(next).every(x => /^:?-{3,}:?$/.test(x));
          out.push('<div class="help-table-wrap"><table class="ftable">');
          if (isHeader) { out.push('<thead><tr>' + row.map(x => `<th>${inline(x)}</th>`).join('') + '</tr></thead><tbody>'); i++; }
          else out.push('<tbody>');
          table = true;
        } else out.push('<tr>' + row.map(x => `<td>${inline(x)}</td>`).join('') + '</tr>');
        continue;
      }
      closeTable();
      const quote = /^\s*>\s?(.*)$/.exec(line);
      if (quote) {
        flushPara(); closeList();
        const q = [quote[1]];
        while (i + 1 < lines.length && /^\s*>\s?/.test(lines[i + 1])) q.push(lines[++i].replace(/^\s*>\s?/, ''));
        out.push(`<div class="callout help-note">${inline(q.join(' '))}</div>`);
        continue;
      }
      const img = opts && opts.image ? /^\s*!\[([^\]]*)\]\(([^)\s]+)\)\s*$/.exec(line) : null;
      if (img) { flushPara(); closeList(); out.push(opts.image(img[1], img[2])); continue; }
      const h = /^(#{1,3})\s+(.+?)\s*$/.exec(line);
      if (h) {
        flushPara(); closeList();
        const title = h[2], base = slug(title) || 'muc', n = (headingCount[base] || 0) + 1; headingCount[base] = n;
        out.push(`<h${h[1].length} id="${base}${n > 1 ? '-' + n : ''}">${inline(title)}</h${h[1].length}>`);
        continue;
      }
      const ol = /^\s*\d+\.\s+(.+)$/.exec(line), ul = /^\s*[-*]\s+(.+)$/.exec(line);
      if (ol || ul) {
        flushPara(); const nextList = ol ? 'ol' : 'ul';
        if (list && list !== nextList) closeList();
        if (!list) { list = nextList; out.push(`<${list}>`); }
        out.push(`<li>${inline((ol || ul)[1])}</li>`); continue;
      }
      closeList();
      if (!line.trim()) flushPara(); else para.push(line.trim());
    }
    flushPara(); closeList(); closeTable();
    return out.join('\n');
  }
  // Ảnh minh họa của Hướng dẫn sử dụng: chỉ nhận ảnh trong docs/img (bấm để xem cỡ đầy đủ)
  function helpImage(alt, src) {
    if (!/^img\/[\w.-]+\.(?:webp|png|jpe?g)$/i.test(src)) return `<p>${esc(alt)}</p>`;
    const url = 'docs/' + src;
    return `<figure class="help-fig"><a href="${esc(url)}" target="_blank" rel="noopener" title="Xem ảnh cỡ đầy đủ"><img src="${esc(url)}" alt="${esc(alt)}" loading="lazy"></a><figcaption>${esc(alt)}</figcaption></figure>`;
  }
  const titleText = el => (el && el.textContent || '').trim();
  function findHeading(title) {
    const wanted = title.toLocaleLowerCase('vi');
    return Array.from(document.querySelectorAll('#helpContent h1,#helpContent h2,#helpContent h3'))
      .find(h => titleText(h).toLocaleLowerCase('vi').includes(wanted));
  }
  function contextFor(app, id) {
    id = id || (app && app.currentSection ? app.currentSection() : '');
    const section = app && app.schema && app.schema.sections.find(x => x.id === id);
    const pre = TYPE_CONTEXT[app && app.state && app.state.type];
    if (pre && section) return `${pre} · Mục ${section.no}`;
    if (pre && id === 'general') return `${pre} · Khởi tạo`;
    // theo id trước: số mục khác nhau giữa các mẫu (vd mẫu 3P: tgδ cuộn dây là mục 7)
    return CONTEXT[id] || (section ? `Mục ${section.no}` : '') || NAV_CONTEXT[id] || '';
  }
  // Tên trang để quay lại: tiêu đề hạng mục của biểu mẫu hoặc tên trang chung
  const PAGE = { general: 'Thông tin chung', summary: 'Tổng hợp', appendix: 'Phụ lục BBTN', factory: 'Số liệu xuất xưởng', db: 'CSDL',
    catalog: 'Danh mục thiết bị', trend: 'Xu hướng', kconf: 'Hệ số quy đổi sứ', criteria: 'Bộ tiêu chí', standards: 'Thư viện tài liệu',
    importReport: 'Nhập BBTN cũ', home: 'Trang chính' };
  function pageName(app, id) {
    const s = app && app.schema && app.schema.sections.find(x => x.id === id);
    return s ? `mục ${s.no} – ${s.title}` : (PAGE[id] || 'trang trước');
  }
  function open(app) {
    if (!document.getElementById('helpPanel')) {
      const main = document.getElementById('main');
      if (!main) return;
      const prior = main.innerHTML;
      main.dataset.helpPrior = prior;
      main.dataset.helpReturnId = app && app.currentSection ? app.currentSection() : '';
      main.innerHTML = `<section id="helpPanel" class="panel help-panel"><div class="panel-head"><h2>Hướng dẫn sử dụng</h2><span class="spacer"></span><button class="btn help-back" data-help-back>Quay lại ${esc(pageName(app, app && app.currentSection ? app.currentSection() : ''))}</button></div><div class="help-search" role="search"><label for="helpSearch">Tìm trong hướng dẫn</label><div class="help-search-box"><svg class="help-search-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7"/><path d="m20 20-4.2-4.2"/></svg><input id="helpSearch" type="search" placeholder="Nhập từ cần tìm (gõ không dấu cũng được)" autocomplete="off" aria-controls="helpResults" aria-describedby="helpCount"><span id="helpCount" class="help-count" aria-live="polite"></span><button type="button" class="btn small" data-help-step="-1" title="Kết quả trước (Shift+Enter)" aria-label="Kết quả trước" disabled>▲</button><button type="button" class="btn small" data-help-step="1" title="Kết quả tiếp (Enter)" aria-label="Kết quả tiếp" disabled>▼</button></div><div id="helpResults" class="help-results" hidden></div></div><div id="helpStatus" class="callout" aria-live="polite">Đang tải hướng dẫn…</div><div class="help-layout"><nav id="helpToc" class="help-toc" aria-label="Mục lục hướng dẫn"></nav><article id="helpContent" class="help-content"></article></div></section>`;
      HelpUI.returnSection = main.dataset.helpReturnId;
    }
    const main = document.getElementById('main');
    HelpUI.target = contextFor(app, main && main.dataset.helpReturnId);
    load().then(() => { render(); jump(HelpUI.target); }).catch(() => renderError());
  }
  let markdownPromise;
  function render() {
    const content = document.getElementById('helpContent'); if (!content) return;
    content.innerHTML = mdToHtml(HelpUI.markdown || '', { image: helpImage });
    const headings = Array.from(content.querySelectorAll('h2'));
    document.getElementById('helpToc').innerHTML = headings.map(h => `<a href="#${esc(h.id)}">${esc(titleText(h))}</a>`).join('');
    const status = document.getElementById('helpStatus'); if (status) status.hidden = true;
    const search = document.getElementById('helpSearch');
    let timer = null;
    search.oninput = () => { clearTimeout(timer); timer = setTimeout(() => runSearch(search.value), 150); };
    search.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (S.q !== norm(search.value).text) runSearch(search.value); else step(e.shiftKey ? -1 : 1); } };
    if (search.value.trim()) runSearch(search.value);
    search.onfocus = () => { const list = document.getElementById('helpResults'); if (list && S.q) list.hidden = false; };
  }

  // ---------------------------------------------------------------- tìm kiếm
  // Chuẩn hóa: chữ thường, gộp khoảng trắng; từ khóa gõ không dấu (vd "dau trang") → so không dấu (đ = d)
  const strip = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  function norm(q) {
    const text = String(q || '').normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' ').trim();
    return { text, plain: !!text && strip(text) === text };
  }
  const hay = (t, plain) => { t = String(t || '').normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/g, ' '); return plain ? strip(t) : t; };
  // Các khối khớp từ khóa (theo thứ tự trong tài liệu), bỏ khối nằm trong khối khớp khác (vd <p> trong <li>)
  function matchBlocks(content, q) {
    const n = norm(q);
    if (!n.text) return [];
    const els = Array.from(content.querySelectorAll('h2,h3,p,li,td,th,figcaption,blockquote'))
      .filter(el => hay(el.textContent, n.plain).includes(n.text));
    return els.filter(el => !els.some(o => o !== el && o.contains(el) && !/^H[23]$/.test(o.tagName)));
  }
  // Mục (h2 / h3 gần nhất phía trước) chứa khối
  function sectionOf(el, content) {
    const hs = Array.from(content.querySelectorAll('h2,h3'));
    let cur = null;
    for (const h of hs) { if (h === el || (h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)) cur = h; else break; }
    return cur ? titleText(cur) : '';
  }
  // Đoạn trích quanh từ khóa, tô <mark> (so theo bản không dấu nếu cần, vị trí ký tự giữ nguyên vì strip không đổi độ dài)
  function snippet(text, q) {
    const n = norm(q), t = String(text || '').normalize('NFC').replace(/\s+/g, ' ').trim();
    const i = hay(t, n.plain).indexOf(n.text);
    if (i < 0) return esc(t.slice(0, 90));
    const a = Math.max(0, i - 40), b = Math.min(t.length, i + n.text.length + 50);
    return (a ? '…' : '') + esc(t.slice(a, i)) + '<mark>' + esc(t.slice(i, i + n.text.length)) + '</mark>' + esc(t.slice(i + n.text.length, b)) + (b < t.length ? '…' : '');
  }
  const S = { q: '', hits: [], cur: -1 };
  const MAX_LIST = 40;
  function runSearch(raw) {
    const content = document.getElementById('helpContent'), list = document.getElementById('helpResults');
    if (!content || !list) return;
    content.querySelectorAll('.help-result, .help-current').forEach(el => el.classList.remove('help-result', 'help-current'));
    S.q = norm(raw).text; S.hits = matchBlocks(content, raw); S.cur = -1;
    S.hits.forEach(el => el.classList.add('help-result'));
    if (!S.q) { list.hidden = true; list.innerHTML = ''; }
    else if (!S.hits.length) { list.hidden = false; list.innerHTML = '<div class="help-noresult">Không tìm thấy. Thử từ khác hoặc gõ không dấu.</div>'; }
    else {
      list.hidden = false;
      list.innerHTML = S.hits.slice(0, MAX_LIST).map((el, i) => `<button type="button" class="help-hit" data-help-hit="${i}"><small>${esc(sectionOf(el, content) || 'Đầu tài liệu')}</small><span>${snippet(el.textContent, raw)}</span></button>`).join('')
        + (S.hits.length > MAX_LIST ? `<div class="help-noresult">… còn ${S.hits.length - MAX_LIST} kết quả — dùng ▼ để xem tiếp, hoặc gõ thêm từ.</div>` : '');
    }
    updateCount();
  }
  function updateCount() {
    const c = document.getElementById('helpCount');
    if (c) c.textContent = !S.q ? '' : S.hits.length ? `${S.cur >= 0 ? S.cur + 1 : 0}/${S.hits.length}` : '0 kết quả';
    document.querySelectorAll('[data-help-step]').forEach(b => { b.disabled = !S.hits.length; });
    document.querySelectorAll('.help-hit').forEach(b => b.classList.toggle('on', +b.dataset.helpHit === S.cur));
  }
  function goHit(i) {
    if (!S.hits.length) return;
    S.cur = (i + S.hits.length) % S.hits.length;
    S.hits.forEach(el => el.classList.remove('help-current'));
    const el = S.hits[S.cur];
    el.classList.add('help-current');
    // thu danh sách kết quả để không che nội dung (ô tìm dính trên cùng); chạm lại ô tìm để mở
    const list = document.getElementById('helpResults'); if (list) list.hidden = true;
    // điện thoại: ẩn bàn phím trước khi cuộn (ô tìm còn tiêu điểm thì trình duyệt kéo trang về lại ô tìm)
    const mobile = window.MobileUI && MobileUI.isMobile();
    if (mobile && document.activeElement && document.activeElement.id === 'helpSearch') document.activeElement.blur();
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    // ảnh minh họa tải dần (lazy) khi trang cuộn qua làm nội dung dịch xuống → chỉnh lại nếu kết quả trôi khỏi màn hình
    const fix = () => { if (S.hits[S.cur] !== el) return; const r = el.getBoundingClientRect(); if (r.top < 40 || r.bottom > innerHeight - 40) el.scrollIntoView({ block: 'center' }); };
    clearTimeout(S.fixT); clearTimeout(S.fixT2);
    S.fixT = setTimeout(fix, 700); S.fixT2 = setTimeout(fix, 1500);
    updateCount();
  }
  const step = d => goHit(S.cur < 0 ? (d > 0 ? 0 : S.hits.length - 1) : S.cur + d);
  function load() {
    if (!markdownPromise) markdownPromise = fetch('docs/HUONG_DAN_SU_DUNG.md').then(r => { if (!r.ok) throw new Error('Không tải được tài liệu'); return r.text(); }).then(md => { HelpUI.markdown = md; return md; });
    return markdownPromise;
  }
  function jump(title) {
    if (!title) return;
    const h = findHeading(title); if (h) h.scrollIntoView({ block: 'start' });
  }
  function renderError() {
    const status = document.getElementById('helpStatus');
    if (status) { status.hidden = false; status.innerHTML = `Không tải được hướng dẫn. Hãy mở ứng dụng qua HTTP/HTTPS và kiểm tra kết nối mạng. <a href="${GITHUB}" target="_blank" rel="noopener noreferrer">Xem hướng dẫn trên GitHub</a>.`; }
  }
  function close(app) {
    const main = document.getElementById('main'); if (!main || !main.dataset.helpPrior) return;
    const prior = main.dataset.helpPrior, section = HelpUI.returnSection;
    delete main.dataset.helpPrior; delete main.dataset.helpReturnId;
    if (app && app.go && section) app.go(section);
    else main.innerHTML = prior;
    HelpUI.returnSection = '';
  }
  const HelpUI = { mdToHtml, helpImage, open, close, CONTEXT, TYPE_CONTEXT, contextFor, norm, matchBlocks, snippet, markdown: '', returnSection: '', target: '' };
  // Nút "Mở trang →" trong hướng dẫn: đóng hướng dẫn, mở trang (và bước của hạng mục) trong app
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-help-go]');
    if (!b || !window.App) return;
    const [id, step] = b.dataset.helpGo.split('/');
    const main = document.getElementById('main');
    if (main) { delete main.dataset.helpPrior; delete main.dataset.helpReturnId; }
    HelpUI.returnSection = '';
    if (step && window.Workflow) Workflow.setStep(id, step);
    App.go(id);
  });
  window.HelpUI = HelpUI;
  document.addEventListener('click', e => {
    if (e.target.closest('[data-help-back]')) { close(window.App); return; }
    const hit = e.target.closest('[data-help-hit]'); if (hit) { goHit(+hit.dataset.helpHit); return; }
    const st = e.target.closest('[data-help-step]'); if (st) { step(+st.dataset.helpStep); return; }
    const a = e.target.closest('#helpToc a'); if (a) { e.preventDefault(); const h = document.getElementById(decodeURIComponent(a.hash.slice(1))); if (h) h.scrollIntoView({ block: 'start' }); }
  });
  document.addEventListener('keydown', e => {
    const t = e.target, typing = t && (t.matches('input,textarea,select,[contenteditable="true"]') || t.closest('input,textarea,select,[contenteditable="true"]'));
    if (e.key === 'Escape' && document.querySelector('.help-panel')) { e.preventDefault(); close(window.App); return; }
    // F1 mở được cả khi đang ở ô nhập (không gõ ra ký tự); phím ? chỉ khi không gõ
    if (e.key === 'F1' || (!typing && e.shiftKey && e.key === '?')) { e.preventDefault(); open(window.App); }
  });
})();
