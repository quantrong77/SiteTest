// Phụ lục PDF đính kèm cuối BBTN (vd báo cáo "CT TEST REPORT" in từ PowerDB / Megger MRCT của TI): file PDF giữ trong kho file
// của trình duyệt (FileStore), danh sách ở state.att.pdfAppx = [{ id, name, size, pages, title, use }]. Khi xuất BBTN mỗi trang
// được dựng thành ảnh (PdfText.renderPages) và nối sau phần số liệu; file đi kèm .json khi lưu và lên Storage khi lưu CSDL
// (AppendixUI.filesFor / afterDbSave / ensureFiles).
(function () {
  'use strict';
  const items = st => ((st && st.att && st.att.pdfAppx) || []);
  const kb = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} kB`);
  const titleOf = name => String(name || '').replace(/\.pdf$/i, '').trim();
  let input = null, app = null;

  function picker() {
    if (!input) {
      input = document.createElement('input');
      input.type = 'file'; input.accept = '.pdf,application/pdf'; input.multiple = true; input.hidden = true; input.id = 'filePdfAppx';
      input.addEventListener('change', async e => {
        const fl = Array.from(e.target.files || []); e.target.value = '';
        if (fl.length && app) await add(fl, app).catch(err => app.toast('Lỗi đính kèm phụ lục PDF: ' + err.message, true));
      });
      document.body.appendChild(input);
    }
    return input;
  }

  // files: File[] (PDF). Trùng tên và dung lượng với file đã đính kèm → bỏ qua. → số file đã thêm
  async function add(files, A, quiet) {
    const st = A.state;
    st.att = st.att || {};
    st.att.pdfAppx = st.att.pdfAppx || [];
    let n = 0;
    for (const f of files) {
      if (!/\.pdf$/i.test(f.name)) { if (!quiet) A.toast(`${f.name}: chỉ đính kèm file PDF`, true); continue; }
      if (st.att.pdfAppx.some(x => x.name === f.name && x.size === f.size)) continue;
      const bytes = await f.arrayBuffer();
      let pages = null;
      try { pages = await PdfText.pageCount(bytes); } catch (err) { if (!quiet) A.toast(`${f.name}: ${err.message}`, true); continue; }
      const id = `pdfappx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      await FileStore.put(id, { name: f.name, type: 'application/pdf', bytes });
      st.att.pdfAppx.push({ id, name: f.name, size: f.size, pages, title: titleOf(f.name), use: true, added: new Date().toISOString() });
      n++;
    }
    if (n) {
      A.persist(); A.render();
      if (!quiet) A.toast(`Đã đính kèm ${n} file PDF làm phụ lục cuối BBTN`);
    }
    return n;
  }

  // opts.where: biên bản nhận phụ lục (mặc định "BBTN"; MBA xuất BCT rời: "BBTN BCT rời")
  function html(A, opts = {}) {
    app = A;
    const list = items(A.state), esc = A.esc, where = opts.where || 'BBTN';
    let h = `<div class="bct-tools pdf-appx"><div class="fields"><div class="field wide"><label>Phụ lục PDF cuối ${esc(where)}</label><div class="row-actions">`
      + '<button class="btn" data-act="pdfAppxAdd">Đính kèm phụ lục PDF…</button></div></div></div>';
    if (list.length) {
      h += '<div class="grid-wrap"><table class="ftable"><thead><tr><th>Dùng</th><th>Tiêu đề phụ lục</th><th>File</th><th>Trang</th><th></th></tr></thead><tbody>'
        + list.map((x, i) => `<tr><td><input type="checkbox" data-pdfappx-use="${esc(x.id)}" ${x.use !== false ? 'checked' : ''} aria-label="Kèm phụ lục ${i + 1} vào BBTN"></td>`
          + `<td><input data-pdfappx-title="${esc(x.id)}" value="${esc(x.title || '')}" placeholder="${esc(titleOf(x.name))}" aria-label="Tiêu đề phụ lục ${i + 1}" autocomplete="off"></td>`
          + `<td>${esc(x.name)} <span class="note">(${kb(x.size || 0)})</span> <span class="badge st-none" data-pdfappx-state="${esc(x.id)}"></span></td><td class="num">${x.pages || '?'}</td>`
          + `<td><button class="btn small danger" data-act="pdfAppxDel" data-id="${esc(x.id)}" aria-label="Bỏ phụ lục ${esc(x.name)}">×</button></td></tr>`).join('')
        + '</tbody></table></div>';
    }
    h += '<div class="hint-text">Mỗi trang PDF (vd báo cáo “CT TEST REPORT” của MRCT: bảng sai số theo % dòng định mức, đường cong từ hóa, đánh giá nameplate) '
      + `được chèn thành ảnh sau phần số liệu của ${esc(where)}, theo thứ tự trong danh sách. File giữ trên máy này, đi kèm file .json và lưu lên CSDL cùng biên bản.</div></div>`;
    return h;
  }

  // sau khi vẽ: báo file có / thiếu trên máy này
  async function afterRender(A) {
    for (const x of items(A.state)) {
      const el = document.querySelector(`[data-pdfappx-state="${CSS.escape(x.id)}"]`);
      if (!el) continue;
      const rec = await FileStore.get(x.id).catch(() => null);
      el.className = `badge ${rec ? 'st-pass' : 'st-warn'}`;
      el.textContent = rec ? 'có trên máy' : 'thiếu file trên máy này — đính kèm lại';
    }
  }

  // khối phụ lục cho DocxTemplate.appendBlocks: tiêu đề + ảnh từng trang
  async function blocks(A) {
    const used = items(A.state).filter(x => x.use !== false);
    const out = [];
    let k = 0;
    for (const x of used) {
      const rec = await FileStore.get(x.id).catch(() => null);
      if (!rec) { A.toast(`Thiếu file phụ lục “${x.name}” trên máy này — BBTN xuất không có phụ lục này. Đính kèm lại.`, true); continue; }
      const pages = await PdfText.renderPages(rec.bytes);
      if (!pages.length) continue;
      k++;
      out.push({ type: 'page' }, { type: 'p', text: `PHỤ LỤC${used.length > 1 ? ` ${k}` : ''}: ${String(x.title || titleOf(x.name)).toUpperCase()}`, bold: true, align: 'center', size: 13 },
        { type: 'images', items: pages.map(p => ({ png: p.png, w: p.w, h: p.h })), perRow: 1, widthCm: 17 });
    }
    return out;
  }

  const actions = {
    pdfAppxAdd: () => { picker().click(); },
    pdfAppxDel: async (btn, A) => {
      const st = A.state, id = btn.dataset.id, x = items(st).find(i => i.id === id);
      if (!x || !confirm(`Bỏ phụ lục “${x.name}” khỏi BBTN?`)) return;
      st.att.pdfAppx = items(st).filter(i => i.id !== id);
      FileStore.del(id).catch(() => {});
      A.persist(); A.render();
    },
  };

  document.addEventListener('change', e => {
    const el = e.target;
    if (!app || !el.dataset) return;
    const id = el.dataset.pdfappxUse || el.dataset.pdfappxTitle;
    if (!id) return;
    const x = items(app.state).find(i => i.id === id);
    if (!x) return;
    if (el.dataset.pdfappxUse) x.use = el.checked;
    else x.title = el.value.trim() || titleOf(x.name);
    app.persist();
  });

  window.PdfAppendixUI = { html, afterRender, add, blocks, items, actions };
})();
