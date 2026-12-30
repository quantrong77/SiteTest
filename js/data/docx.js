// Đọc/ghi template BBTN (.docx) bằng JSZip + DOM XML: điền ô theo (bảng, hàng, cột lưới) và
// chèn giá trị vào "khe" trong đoạn văn (regex có nhóm (?<v>…)) mà vẫn giữ định dạng run gốc.
(function () {
  'use strict';
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const XML_NS = 'http://www.w3.org/XML/1998/namespace';

  const kids = (el, name) => Array.from(el.childNodes).filter(n => n.nodeType === 1 && n.localName === name);
  const desc = (el, name) => Array.from(el.getElementsByTagNameNS(W, name));
  const wAttr = (el, name) => el && el.getAttributeNS(W, name);

  // Khai báo không gian tên cho đoạn XML phụ lục (đoạn văn, bảng, ảnh)
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const NS_DECL = `xmlns:w="${W}" xmlns:r="${R_NS}" `
    + 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
    + 'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  // Bảng / hàng do app thêm vào thân biên bản (mục ngắn mạch, BCT trong mục 13, hàng hạng mục trang 1): đánh dấu để khi
  // mở lại BBTN đã xuất (nhập BBTN cũ, đọc giá trị mặc định) chỉ số bảng và hàng của template không bị lệch
  const ADD_MARK = '_BBTN_ADD';
  const isAddedTbl = tbl => desc(tbl, 'tblDescription').some(d => wAttr(d, 'val') === ADD_MARK);
  const isAddedRow = tr => desc(tr, 'bookmarkStart').some(b => wAttr(b, 'name') === ADD_MARK + '_ROW');
  const SR_END = '_SITE_REPORT_END';
  // Phần tử con của sectPr đứng sau pgNumType (thứ tự theo lược đồ)
  const SECT_AFTER_PGNUM = ['cols', 'formProt', 'vAlign', 'noEndnote', 'titlePg', 'textDirection', 'bidi', 'rtlGutter', 'docGrid', 'printerSettings', 'sectPrChange'];
  const xesc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Đoạn văn: o = { bold, italic, size (pt), align, after (twip), keepNext }; xuống dòng bằng \n
  function paraXml(text, o = {}) {
    const rPr = `${o.bold ? '<w:b/>' : ''}${o.italic ? '<w:i/>' : ''}${o.size ? `<w:sz w:val="${o.size * 2}"/><w:szCs w:val="${o.size * 2}"/>` : ''}`;
    const runs = String(text ?? '').split('\n').map((line, i) => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${xesc(line)}</w:t></w:r>`).join('');
    return `<w:p><w:pPr>${o.keepNext ? '<w:keepNext/>' : ''}<w:spacing w:before="0" w:after="${o.after ?? 80}"/>${o.align ? `<w:jc w:val="${o.align}"/>` : ''}${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}</w:pPr>${runs}</w:p>`;
  }

  class DocxTemplate {
    static async load(data) {
      const t = new DocxTemplate();
      await Libs.need('JSZip');
      t.zip = await JSZip.loadAsync(data, typeof data === 'string' ? { base64: true } : undefined);
      const xml = await t.zip.file('word/document.xml').async('string');
      t.doc = new DOMParser().parseFromString(xml, 'application/xml');
      t.body = t.doc.getElementsByTagNameNS(W, 'body')[0];
      t.stripSiteReport();
      t.children = Array.from(t.body.childNodes).filter(n => n.nodeType === 1);
      t.tables = t.children.filter(n => n.localName === 'tbl' && !isAddedTbl(n));
      return t;
    }

    // Báo cáo hiện trường (C105) xuất kèm BBTN: phần báo cáo nằm trước dấu _SITE_REPORT_END. Mở lại file (nhập BBTN cũ, đọc giá trị
    // mặc định) chỉ lấy phần BBTN để chỉ số bảng / đoạn của template không lệch
    stripSiteReport() {
      const mark = Array.from(this.body.getElementsByTagNameNS(W, 'bookmarkStart')).find(b => b.getAttributeNS(W, 'name') === SR_END);
      if (!mark) return;
      let p = mark;
      while (p && p.parentNode !== this.body) p = p.parentNode;
      if (!p) return;
      while (this.body.firstChild && this.body.firstChild !== p) this.body.removeChild(this.body.firstChild);
      this.body.removeChild(p);
    }

    // Số bảng của phần biên bản: BBTN xuất từ app có dấu _BBTN_END ở cuối biên bản (phụ lục nằm sau) → chỉ đếm bảng trước dấu;
    // file không có dấu (BBTN làm tay) → mọi bảng
    bodyTableCount() {
      const end = Array.from(this.body.getElementsByTagNameNS(W, 'bookmarkStart')).find(b => b.getAttributeNS(W, 'name') === '_BBTN_END');
      if (!end) return this.tables.length;
      let p = end;
      while (p && p.parentNode !== this.body) p = p.parentNode;
      const at = this.children.indexOf(p);
      return at < 0 ? this.tables.length : this.children.slice(0, at).filter(n => n.localName === 'tbl' && !isAddedTbl(n)).length;
    }

    // Hàng của nhiều bảng ghép liên tiếp (bảng bị ngắt trang)
    rows(tables) { return tables.flatMap(i => (this.tables[i] ? kids(this.tables[i], 'tr').filter(tr => !isAddedRow(tr)) : [])); }

    cellAt(tr, gridCol) {
      const trPr = kids(tr, 'trPr')[0];
      const gb = trPr && kids(trPr, 'gridBefore')[0];
      let g = gb ? +wAttr(gb, 'val') : 0;
      for (const tc of kids(tr, 'tc')) {
        const pr = kids(tc, 'tcPr')[0];
        const gs = pr && kids(pr, 'gridSpan')[0];
        const span = gs ? +wAttr(gs, 'val') : 1;
        if (gridCol >= g && gridCol < g + span) return tc;
        g += span;
      }
      return null;
    }

    cell(tables, row, col) {
      const tr = this.rows(tables)[row];
      return tr ? this.cellAt(tr, col) : null;
    }

    makeRun(rPrSrc, text) {
      const r = this.doc.createElementNS(W, 'w:r');
      if (rPrSrc) {
        const rPr = this.doc.createElementNS(W, 'w:rPr');
        Array.from(rPrSrc.childNodes).forEach(n => rPr.appendChild(n.cloneNode(true)));
        r.appendChild(rPr);
      }
      String(text).split('\n').forEach((line, i) => {
        if (i) r.appendChild(this.doc.createElementNS(W, 'w:br'));
        const t = this.doc.createElementNS(W, 'w:t');
        t.setAttributeNS(XML_NS, 'xml:space', 'preserve');
        t.textContent = line;
        r.appendChild(t);
      });
      return r;
    }

    // Ghi đè toàn bộ nội dung ô, giữ định dạng run/đoạn đầu tiên
    setCellText(tc, text) {
      if (!tc) return false;
      const ps = kids(tc, 'p');
      const p = ps[0];
      const firstRun = desc(tc, 'r')[0];
      const pPr = kids(p, 'pPr')[0];
      const rPrSrc = (firstRun && kids(firstRun, 'rPr')[0]) || (pPr && kids(pPr, 'rPr')[0]) || null;
      ps.slice(1).forEach(x => tc.removeChild(x));
      Array.from(p.childNodes).forEach(n => { if (!(n.nodeType === 1 && n.localName === 'pPr')) p.removeChild(n); });
      p.appendChild(this.makeRun(rPrSrc, text));
      if (String(text ?? '').trim()) this.centerCell(tc, p);
      return true;
    }

    // Số liệu điền vào ô: canh giữa theo chiều dọc (template để mặc định canh trên, ô có nhãn hai dòng thì số nằm
    // sát mép trên); số, dấu "/", "✓", "Đạt" mà đoạn chưa canh lề thì canh giữa ngang. Ô template đã canh lề giữ nguyên.
    centerCell(tc, p) {
      let tcPr = kids(tc, 'tcPr')[0];
      if (!tcPr) { tcPr = this.doc.createElementNS(W, 'w:tcPr'); tc.insertBefore(tcPr, tc.firstChild); }
      if (!kids(tcPr, 'vAlign').length) {
        const va = this.doc.createElementNS(W, 'w:vAlign');
        va.setAttributeNS(W, 'w:val', 'center');
        // thứ tự phần tử trong tcPr: vAlign đứng trước hideMark, headers, cellIns/Del/Merge, tcPrChange
        const after = Array.from(tcPr.childNodes).find(n => n.nodeType === 1 && /^(hideMark|headers|cellIns|cellDel|cellMerge|tcPrChange)$/.test(n.localName));
        tcPr.insertBefore(va, after || null);
      }
      const txt = this.paraText(p).trim();
      if (!/^([-+−–]?[\d.,]+\s*%?|\/|✓|Đạt|Không đạt|[-—–])$/i.test(txt)) return;
      let pPr = kids(p, 'pPr')[0];
      if (pPr && kids(pPr, 'jc').length) return;
      if (!pPr) { pPr = this.doc.createElementNS(W, 'w:pPr'); p.insertBefore(pPr, p.firstChild); }
      const jc = this.doc.createElementNS(W, 'w:jc');
      jc.setAttributeNS(W, 'w:val', 'center');
      // jc đứng sau spacing/ind/contextualSpacing…, trước textDirection, textAlignment, outlineLvl, rPr, sectPr, pPrChange
      const before = Array.from(pPr.childNodes).find(n => n.nodeType === 1 && /^(textDirection|textAlignment|textboxTightWrap|outlineLvl|divId|cnfStyle|rPr|sectPr|pPrChange)$/.test(n.localName));
      pPr.insertBefore(jc, before || null);
    }

    // Thêm cột vào các bảng số liệu đơn giản (giữ độ rộng tổng: cột đầu giữ nguyên, các cột còn lại chia đều)
    ensureColumns(tables, n) {
      tables.forEach(i => {
        const tbl = this.tables[i];
        const grid = tbl && kids(tbl, 'tblGrid')[0];
        if (!grid) return;
        const cols = kids(grid, 'gridCol');
        if (cols.length >= n) return;
        const ws = cols.map(c => +wAttr(c, 'w') || 0);
        const first = ws[0], each = Math.floor(ws.slice(1).reduce((a, b) => a + b, 0) / (n - 1));
        while (kids(grid, 'gridCol').length < n) grid.appendChild(cols[cols.length - 1].cloneNode(true));
        kids(grid, 'gridCol').forEach((c, k) => c.setAttributeNS(W, 'w:w', String(k === 0 ? first : each)));
        kids(tbl, 'tr').forEach(tr => {
          let tcs = kids(tr, 'tc');
          while (tcs.length < n) {
            const clone = tcs[tcs.length - 1].cloneNode(true);
            desc(clone, 't').forEach(t => { t.textContent = ''; });
            tr.appendChild(clone);
            tcs = kids(tr, 'tc');
          }
          tcs.forEach((tc, k) => {
            const pr = kids(tc, 'tcPr')[0], tw = pr && kids(pr, 'tcW')[0];
            if (tw) { tw.setAttributeNS(W, 'w:w', String(k === 0 ? first : each)); tw.setAttributeNS(W, 'w:type', 'dxa'); }
          });
        });
      });
    }

    // Tách ô gộp ngang (gridSpan n) thành n ô đơn cùng định dạng, chia đều độ rộng; trả về danh sách ô mới
    splitSpan(tc) {
      const pr = tc && kids(tc, 'tcPr')[0], gs = pr && kids(pr, 'gridSpan')[0];
      const n = gs ? +wAttr(gs, 'val') : 1;
      if (n <= 1) return tc ? [tc] : [];
      pr.removeChild(gs);
      const tw = kids(pr, 'tcW')[0], w = tw ? Math.floor((+wAttr(tw, 'w') || 0) / n) : 0;
      if (tw && w) { tw.setAttributeNS(W, 'w:w', String(w)); tw.setAttributeNS(W, 'w:type', 'dxa'); }
      const out = [tc];
      for (let i = 1; i < n; i++) {
        const c = tc.cloneNode(true);
        this.setCellText(c, '');
        out[out.length - 1].parentNode.insertBefore(c, out[out.length - 1].nextSibling);
        out.push(c);
      }
      return out;
    }

    // Thêm n hàng cuối bảng (sao định dạng hàng cuối, xóa nội dung)
    appendRows(tblIdx, n) {
      const tbl = this.tables[tblIdx];
      const trs = tbl ? kids(tbl, 'tr') : [];
      const last = trs[trs.length - 1];
      if (!last) return;
      for (let i = 0; i < n; i++) {
        const tr = last.cloneNode(true);
        kids(tr, 'tc').forEach(tc => this.setCellText(tc, ''));
        tbl.appendChild(tr);
      }
    }

    // Chèn một hàng sau hàng thứ `after` của bảng (sao định dạng hàng đó, xóa số liệu, giữ ô "/"), ô đầu ghi nhãn
    // opts.mark: hàng app thêm vào biên bản (không thuộc template) — bỏ qua khi mở lại BBTN đã xuất
    insertRowAfter(tblIdx, after, label, opts) {
      const tbl = this.tables[tblIdx];
      const ref = tbl && kids(tbl, 'tr')[after];
      if (!ref) return false;
      const tr = ref.cloneNode(true);
      kids(tr, 'tc').forEach((tc, k) => {
        if (k === 0) this.setCellText(tc, label);
        else if (tc.textContent.trim() !== '/') this.setCellText(tc, '');
      });
      if (opts && opts.mark) {
        const p = desc(tr, 'p')[0], bs = this.doc.createElementNS(W, 'w:bookmarkStart'), be = this.doc.createElementNS(W, 'w:bookmarkEnd');
        bs.setAttributeNS(W, 'w:id', '90002'); bs.setAttributeNS(W, 'w:name', ADD_MARK + '_ROW'); be.setAttributeNS(W, 'w:id', '90002');
        if (p) { p.appendChild(bs); p.appendChild(be); }
      }
      tbl.insertBefore(tr, ref.nextSibling);
      return tr;
    }

    // Chèn hàng tiêu đề (sao định dạng hàng đầu tiên) lên đầu bảng
    insertHeaderRow(tblIdx, labels) {
      const tbl = this.tables[tblIdx];
      const first = tbl && kids(tbl, 'tr')[0];
      if (!first) return;
      const tr = first.cloneNode(true);
      kids(tr, 'tc').forEach((tc, k) => this.setCellText(tc, labels[k] || ''));
      let trPr = kids(tr, 'trPr')[0];
      if (!trPr) { trPr = this.doc.createElementNS(W, 'w:trPr'); tr.insertBefore(trPr, tr.firstChild); }
      if (!kids(trPr, 'tblHeader').length) trPr.appendChild(this.doc.createElementNS(W, 'w:tblHeader'));
      tbl.insertBefore(tr, first);
    }

    paraText(p) { return desc(p, 't').map(t => t.textContent).join(''); }

    // Thay nhóm (?<v>…) của regex trong đoạn p bằng value, tác động trực tiếp lên các w:t
    setSlot(p, re, value) {
      const nodes = desc(p, 't');
      let pos = 0;
      const map = nodes.map(n => { const s = pos; pos += n.textContent.length; return { n, s, e: pos }; });
      const full = map.map(x => x.n.textContent).join('');
      const rx = new RegExp(re.source, re.flags.replace('d', '') + 'd');
      const m = rx.exec(full);
      if (!m || !m.indices.groups || !m.indices.groups.v) return false;
      const [s, e] = m.indices.groups.v;
      // tự thêm khoảng trắng ngăn cách với nhãn/đơn vị liền kề (vd "t=" … "oC")
      value = String(value).trim();
      if (value) {
        if (s > 0 && !/\s/.test(full[s - 1])) value = ' ' + value;
        if (e < full.length && !/\s/.test(full[e])) value += ' ';
      }
      // Ghi vào run chứa ký tự ngay trước khe (run nhãn) để giữ định dạng chữ thường của nhãn
      let host = (s > 0 && map.find(x => x.s < s && s <= x.e)) || map.find(x => s >= x.s && s < x.e) || map[map.length - 1];
      if (!host) return false;
      for (const x of map) {
        const a = Math.max(s, x.s), b = Math.min(e, x.e);
        const txt = x.n.textContent;
        if (x === host) {
          x.n.textContent = txt.slice(0, s - x.s) + value + txt.slice(Math.max(b, s) - x.s);
          x.n.setAttributeNS(XML_NS, 'xml:space', 'preserve');
        } else if (b > a) {
          x.n.textContent = txt.slice(0, a - x.s) + txt.slice(b - x.s);
        }
      }
      return true;
    }

    getSlot(p, re) {
      const m = re.exec(this.paraText(p));
      return m && m.groups ? m.groups.v.trim() : null;
    }

    // Đoạn văn gần nhất phía trước bảng tblIdx khớp regex
    paraBefore(tblIdx, re) {
      const tbl = this.tables[tblIdx];
      let i = this.children.indexOf(tbl) - 1;
      for (; i >= 0; i--) {
        const el = this.children[i];
        if (el.localName === 'tbl') break;
        if (el.localName === 'p' && re.test(this.paraText(el))) return el;
      }
      return null;
    }

    paraInCell(spec) {
      const tc = this.cell([spec.t], spec.r, spec.c);
      if (!tc) return null;
      return kids(tc, 'p').find(p => spec.re.test(this.paraText(p))) || null;
    }

    locate(spec) { return spec.before !== undefined ? this.paraBefore(spec.before, spec.re) : this.paraInCell(spec); }

    readField(spec) {
      const p = this.locate(spec);
      if (!p) return null;
      let v = this.getSlot(p, spec.re);
      if (spec.joinNext) {
        let n = p.nextSibling;
        while (n && !(n.nodeType === 1 && n.localName === 'p')) n = n.nextSibling;
        if (n) v = [v, this.paraText(n).trim()].filter(Boolean).join(' ');
      }
      return v;
    }

    writeField(spec, value) {
      const p = this.locate(spec);
      if (!p) return false;
      const okSet = this.setSlot(p, spec.re, value);
      if (okSet && spec.joinNext) {
        const tc = p.parentNode;
        kids(tc, 'p').filter(x => x !== p && tc.contains(x) && Array.prototype.indexOf.call(tc.childNodes, x) > Array.prototype.indexOf.call(tc.childNodes, p))
          .forEach(x => desc(x, 't').forEach(t => { t.textContent = ''; }));
      }
      return okSet;
    }

    // ---------------------------------------------------------------- phụ lục nối cuối văn bản
    // Ảnh PNG (bytes) → mã quan hệ dùng trong khối { type: 'images' }; file ảnh ghi vào zip khi toBlob()
    addImage(bytes) {
      this.media = this.media || [];
      const n = this.media.length + 1;
      const m = { id: `rIdAppx${n}`, name: `appx_${n}.png`, bytes };
      this.media.push(m);
      return m.id;
    }

    // blocks: { type: 'page' } | { type: 'p', text, bold, size (pt), align, italic } |
    //         { type: 'table', head: [..], rows: [[..]], widths: [twip], size } | { type: 'images', items: [{ png, w, h, caption }], perRow, widthCm }
    // Chèn trước sectPr cuối để giữ khổ giấy, lề của template.
    appendBlocks(blocks) {
      const sect = kids(this.body, 'sectPr')[0] || null;
      this.blockNodes(blocks).forEach(n => this.body.insertBefore(n, sect));
    }

    blockNodes(blocks) {
      const xml = blocks.map(b => this.blockXml(b)).join('');
      const frag = new DOMParser().parseFromString(`<w:body ${NS_DECL}>${xml}</w:body>`, 'application/xml');
      return Array.from(frag.documentElement.childNodes).map(n => {
        const node = this.doc.importNode(n, true);
        // bảng do app dựng: đánh dấu (tblDescription là phần tử cuối của tblPr)
        const pr = node.localName === 'tbl' && kids(node, 'tblPr')[0];
        if (pr) { const d = this.doc.createElementNS(W, 'w:tblDescription'); d.setAttributeNS(W, 'w:val', ADD_MARK); pr.appendChild(d); }
        return node;
      });
    }

    // Đoạn văn cấp thân văn bản đầu tiên khớp regex (vd đề mục "13. Kiểm tra biến dòng chân sứ")
    bodyPara(re) { return this.children.find(n => n.localName === 'p' && re.test(this.paraText(n))) || null; }

    // Chèn khối (đoạn, bảng) ngay sau một phần tử cấp thân văn bản. Chỉ số bảng của template (this.tables) giữ nguyên
    // nên gọi sau khi đã điền mọi bảng.
    insertBlocksAfter(el, blocks) {
      const ref = el.nextSibling;
      this.blockNodes(blocks).forEach(n => this.body.insertBefore(n, ref));
      this.children = Array.from(this.body.childNodes).filter(n => n.nodeType === 1);
    }

    // Chèn khối ngay trước một phần tử cấp thân văn bản (vd mục ngắn mạch trước "THIẾT BỊ THÍ NGHIỆM")
    insertBlocksBefore(el, blocks) {
      this.blockNodes(blocks).forEach(n => this.body.insertBefore(n, el));
      this.children = Array.from(this.body.childNodes).filter(n => n.nodeType === 1);
    }

    // Phụ lục trong section riêng: phần biên bản giữ nguyên chân trang của template (vd "Trang x/20" ghi cứng tổng số trang),
    // phụ lục bắt đầu trang mới, đánh số lại từ 1, chân trang sao từ template với tổng số trang của section
    appendSection(blocks) {
      const last = kids(this.body, 'sectPr')[0];
      if (!last) { this.appendBlocks(blocks); return; }
      const p = this.doc.createElementNS(W, 'w:p'), pPr = this.doc.createElementNS(W, 'w:pPr');
      pPr.appendChild(last.cloneNode(true)); p.appendChild(pPr);
      this.body.insertBefore(p, last); // đóng section biên bản
      ['titlePg', 'type', 'pgNumType'].forEach(name => kids(last, name).forEach(n => last.removeChild(n)));
      const pg = this.doc.createElementNS(W, 'w:pgNumType');
      pg.setAttributeNS(W, 'w:start', '1');
      const after = ['cols', 'formProt', 'vAlign', 'noEndnote', 'textDirection', 'bidi', 'rtlGutter', 'docGrid', 'printerSettings'];
      last.insertBefore(pg, Array.from(last.childNodes).find(n => n.nodeType === 1 && after.includes(n.localName)) || null);
      // chân trang mặc định: của section cuối, không khai thì kế thừa từ section gần nhất phía trước có khai
      const defOf = s => kids(s, 'footerReference').find(f => wAttr(f, 'type') === 'default');
      const owner = desc(this.body, 'sectPr').reverse().find(defOf);
      // template không có chân trang mặc định: vẫn đánh dấu trang cuối biên bản (báo cáo hiện trường đặt trước BBTN cần dấu này
      // để đổi NUMPAGES ở đầu trang); phụ lục thứ hai trở đi đã có dấu
      if (!owner && !this.hasBookmark('_BBTN_END')) {
        const bs = this.doc.createElementNS(W, 'w:bookmarkStart');
        bs.setAttributeNS(W, 'w:id', '90001'); bs.setAttributeNS(W, 'w:name', '_BBTN_END');
        const be = this.doc.createElementNS(W, 'w:bookmarkEnd');
        be.setAttributeNS(W, 'w:id', '90001');
        p.appendChild(bs); p.appendChild(be);
      }
      // phụ lục thứ hai trở đi: section cuối đã trỏ chân trang phụ lục, chỉ cần đánh số trang lại
      if (owner && !this.appxFooter) {
        // đánh dấu trang cuối biên bản: chân trang biên bản dùng NUMPAGES (vd mẫu chung 3 pha) đổi thành PAGEREF tới dấu này
        // để tổng số trang không tính trang phụ lục (biên bản có thể gồm nhiều section, đánh số liên tục)
        const bs = this.doc.createElementNS(W, 'w:bookmarkStart');
        bs.setAttributeNS(W, 'w:id', '90001'); bs.setAttributeNS(W, 'w:name', '_BBTN_END');
        const be = this.doc.createElementNS(W, 'w:bookmarkEnd');
        be.setAttributeNS(W, 'w:id', '90001');
        p.appendChild(bs); p.appendChild(be);
        this.appxFooter = { from: defOf(owner).getAttributeNS(R_NS, 'id') };
        kids(last, 'footerReference').forEach(f => last.removeChild(f));
        const ref = this.doc.createElementNS(W, 'w:footerReference');
        ref.setAttributeNS(W, 'w:type', 'default');
        ref.setAttributeNS(R_NS, 'r:id', 'rIdAppxFtr');
        const hdrs = kids(last, 'headerReference');
        last.insertBefore(ref, hdrs.length ? hdrs[hdrs.length - 1].nextSibling : last.firstChild);
      }
      this.appendBlocks(blocks[0] && blocks[0].type === 'page' ? blocks.slice(1) : blocks);
    }

    hasBookmark(name) { return Array.from(this.body.getElementsByTagNameNS(W, 'bookmarkStart')).some(b => b.getAttributeNS(W, 'name') === name); }

    // Đánh số trang của section lại từ 1
    restartPages(sect) {
      const had = kids(sect, 'pgNumType')[0];
      if (had) { had.setAttributeNS(W, 'w:start', '1'); return; } // giữ định dạng số trang của template (fmt, chapStyle)
      const pg = this.doc.createElementNS(W, 'w:pgNumType');
      pg.setAttributeNS(W, 'w:start', '1');
      sect.insertBefore(pg, Array.from(sect.childNodes).find(n => n.nodeType === 1 && SECT_AFTER_PGNUM.includes(n.localName)) || null);
    }

    // Báo cáo hiện trường (C105) đặt trước BBTN trong cùng một tệp: section riêng (khổ giấy, lề như section đầu của BBTN; không đầu /
    // chân trang của BBTN). BBTN bắt đầu trang mới, đánh số lại từ 1; trường tổng số trang (NUMPAGES) của BBTN đổi sang trang cuối
    // biên bản khi ghi tệp (toBlob). Gọi sau khi đã điền BBTN và nối phụ lục.
    prependSection(blocks) {
      const first = desc(this.body, 'sectPr')[0] || null;
      const ref = this.body.firstChild;
      this.blockNodes(blocks).forEach(n => this.body.insertBefore(n, ref));
      const p = this.doc.createElementNS(W, 'w:p');
      if (first) {
        const pPr = this.doc.createElementNS(W, 'w:pPr'), sp = first.cloneNode(true);
        ['headerReference', 'footerReference', 'titlePg', 'pgNumType', 'type', 'sectPrChange'].forEach(name => kids(sp, name).forEach(n => sp.removeChild(n)));
        pPr.appendChild(sp); p.appendChild(pPr);
        kids(first, 'type').forEach(n => first.removeChild(n)); // BBTN sang trang mới
        this.restartPages(first);
      } else {
        const r = this.doc.createElementNS(W, 'w:r'), br = this.doc.createElementNS(W, 'w:br');
        br.setAttributeNS(W, 'w:type', 'page'); r.appendChild(br); p.appendChild(r);
      }
      const bs = this.doc.createElementNS(W, 'w:bookmarkStart');
      bs.setAttributeNS(W, 'w:id', '90003'); bs.setAttributeNS(W, 'w:name', SR_END);
      const be = this.doc.createElementNS(W, 'w:bookmarkEnd');
      be.setAttributeNS(W, 'w:id', '90003');
      p.appendChild(bs); p.appendChild(be);
      this.body.insertBefore(p, ref);
      this.children = Array.from(this.body.childNodes).filter(n => n.nodeType === 1);
      this.siteReport = true;
    }

    // Có báo cáo đặt trước: tổng số trang trong đầu / chân trang BBTN (NUMPAGES) → số trang của dấu cuối biên bản (_BBTN_END)
    async fixPrefixPageCount() {
      if (!this.siteReport) return;
      if (!this.hasBookmark('_BBTN_END')) {
        const sect = kids(this.body, 'sectPr')[0] || null;
        const p = this.doc.createElementNS(W, 'w:p');
        const bs = this.doc.createElementNS(W, 'w:bookmarkStart');
        bs.setAttributeNS(W, 'w:id', '90001'); bs.setAttributeNS(W, 'w:name', '_BBTN_END');
        const be = this.doc.createElementNS(W, 'w:bookmarkEnd');
        be.setAttributeNS(W, 'w:id', '90001');
        // đặt vào đoạn cuối thân văn bản (không thêm đoạn trống tạo trang thừa)
        let last = sect ? sect.previousSibling : this.body.lastChild;
        while (last && !(last.nodeType === 1 && last.localName === 'p')) last = last.previousSibling;
        const host = last || p;
        host.appendChild(bs); host.appendChild(be);
        if (!last) this.body.insertBefore(p, sect);
      }
      const parts = Object.keys(this.zip.files).filter(n => /^word\/(header|footer)\d*\.xml$/.test(n));
      for (const n of parts) {
        const xml = await this.zip.file(n).async('string');
        if (/NUMPAGES/.test(xml)) this.zip.file(n, xml.replace(/NUMPAGES(\s*\\\*\s*\w+)?/g, 'PAGEREF _BBTN_END'));
      }
      this.siteReport = false;
    }

    // Tệp chỉ có phụ lục (vd phụ lục chụp sóng OLTC đính kèm riêng lên trang QLTN): bỏ toàn bộ thân biên bản, giữ khổ giấy,
    // lề, đầu trang của template; chân trang như chân trang phụ lục ("Trang x/y" đếm theo tệp này)
    appendixOnly(blocks) {
      const last = kids(this.body, 'sectPr')[0] || null;
      const defOf = s => kids(s, 'footerReference').find(f => wAttr(f, 'type') === 'default');
      const hdrOf = s => kids(s, 'headerReference').find(f => wAttr(f, 'type') === 'default');
      const all = desc(this.body, 'sectPr').reverse();
      const fOwner = all.find(defOf), hOwner = all.find(hdrOf);
      Array.from(this.body.childNodes).forEach(n => { if (n !== last) this.body.removeChild(n); });
      this.children = []; this.tables = [];
      if (!last) { this.appendBlocks(blocks); return; }
      ['titlePg', 'type', 'pgNumType'].forEach(name => kids(last, name).forEach(n => last.removeChild(n)));
      // đầu trang mặc định kế thừa từ section đã bỏ → gắn vào section còn lại
      kids(last, 'headerReference').filter(h => wAttr(h, 'type') !== 'default').forEach(h => last.removeChild(h));
      if (hOwner && hOwner !== last) last.insertBefore(hdrOf(hOwner).cloneNode(true), last.firstChild);
      kids(last, 'footerReference').forEach(f => last.removeChild(f));
      if (fOwner) {
        this.appxFooter = { from: defOf(fOwner).getAttributeNS(R_NS, 'id') };
        const ref = this.doc.createElementNS(W, 'w:footerReference');
        ref.setAttributeNS(W, 'w:type', 'default');
        ref.setAttributeNS(R_NS, 'r:id', 'rIdAppxFtr');
        const hdrs = kids(last, 'headerReference');
        last.insertBefore(ref, hdrs.length ? hdrs[hdrs.length - 1].nextSibling : last.firstChild);
      }
      this.appendBlocks(blocks[0] && blocks[0].type === 'page' ? blocks.slice(1) : blocks);
    }

    // Mọi đoạn văn theo thứ tự trong văn bản, kể cả trong ô bảng: { style, text } (vd BBTN dầu của app DGA đặt
    // tiêu đề, số chế tạo, kết luận trong bảng)
    lines() {
      return desc(this.body, 'p').map(p => {
        const pPr = kids(p, 'pPr')[0], ps = pPr && kids(pPr, 'pStyle')[0];
        return { style: ps ? wAttr(ps, 'val') : '', text: this.paraText(p).trim() };
      }).filter(x => x.text);
    }

    // Khối cấp thân văn bản theo thứ tự: { type: 'p', text } hoặc { type: 'table', rows: [[chữ từng ô]] }
    // (vd phụ lục ngắn mạch: đoạn "PHA A …" rồi các bảng số liệu của máy đó)
    blocks() {
      return this.children.map(n => {
        if (n.localName === 'p') return { type: 'p', text: this.paraText(n).trim() };
        if (n.localName !== 'tbl') return null;
        const rows = kids(n, 'tr').map(tr => kids(tr, 'tc').map(tc => kids(tc, 'p').map(p => this.paraText(p)).join(' ').replace(/\s+/g, ' ').trim()));
        return { type: 'table', rows };
      }).filter(b => b && (b.type === 'table' || b.text));
    }

    // Các đoạn văn cấp thân văn bản: { style, text } (để tóm tắt file trước khi nối)
    outline() {
      return this.children.filter(n => n.localName === 'p').map(p => {
        const pPr = kids(p, 'pPr')[0], ps = pPr && kids(pPr, 'pStyle')[0];
        return { style: ps ? wAttr(ps, 'val') : '', text: this.paraText(p).trim() };
      }).filter(x => x.text);
    }

    // Nối thân văn bản của một file .docx khác (vd báo cáo SFRA Analyzer) vào cuối, trước sectPr cuối. Mã quan hệ (ảnh,
    // liên kết) và mã kiểu đoạn được đổi sang mã riêng để không trùng template; file ảnh và định nghĩa kiểu ghi khi toBlob().
    // Bỏ phần không mang theo được: section, đánh số danh sách, chú thích, đánh dấu.
    importBody(src) {
      this.imports = this.imports || [];
      const tag = `Imp${this.imports.length + 1}`;
      const rels = new Map(), styles = new Set();
      const DROP = ['sectPr', 'numPr', 'bookmarkStart', 'bookmarkEnd', 'commentRangeStart', 'commentRangeEnd', 'commentReference', 'footnoteReference', 'endnoteReference'];
      const sect = kids(this.body, 'sectPr')[0] || null;
      src.children.filter(n => n.localName !== 'sectPr').forEach(n => {
        const c = this.doc.importNode(n, true), drop = [];
        [c].concat(Array.from(c.getElementsByTagName('*'))).forEach(el => {
          if (el.namespaceURI === W && DROP.includes(el.localName)) { drop.push(el); return; }
          Array.from(el.attributes).forEach(a => {
            if (a.namespaceURI !== R_NS) return;
            if (!rels.has(a.value)) rels.set(a.value, `rId${tag}_${rels.size + 1}`);
            el.setAttributeNS(R_NS, a.name, rels.get(a.value));
          });
          if (el.namespaceURI === W && ['pStyle', 'rStyle', 'tblStyle'].includes(el.localName) && wAttr(el, 'val')) {
            styles.add(wAttr(el, 'val'));
            el.setAttributeNS(W, 'w:val', tag + wAttr(el, 'val'));
          }
          if (el.localName === 'docPr') { this.picId = (this.picId || 5000) + 1; el.setAttribute('id', String(this.picId)); }
        });
        drop.forEach(e => e.parentNode && e.parentNode.removeChild(e));
        this.body.insertBefore(c, sect);
      });
      this.imports.push({ src, tag, rels, styles });
    }

    async writeImports() {
      const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff', emf: 'image/x-emf', wmf: 'image/x-wmf', svg: 'image/svg+xml' };
      for (const im of this.imports || []) {
        const srel = new DOMParser().parseFromString(await im.src.zip.file('word/_rels/document.xml.rels').async('string'), 'application/xml');
        const byId = {};
        Array.from(srel.getElementsByTagName('Relationship')).forEach(r => { byId[r.getAttribute('Id')] = r; });
        let add = '';
        const exts = new Set();
        for (const [old, nid] of im.rels) {
          const r = byId[old];
          if (!r) continue;
          const type = r.getAttribute('Type'), target = r.getAttribute('Target');
          if (r.getAttribute('TargetMode') === 'External') { add += `<Relationship Id="${nid}" Type="${xesc(type)}" Target="${xesc(target)}" TargetMode="External"/>`; continue; }
          const f = im.src.zip.file('word/' + target.replace(/^\/?word\//, ''));
          if (!f) continue;
          const name = `media/${im.tag}_${target.split('/').pop()}`;
          this.zip.file('word/' + name, await f.async('uint8array'));
          exts.add(name.split('.').pop().toLowerCase());
          add += `<Relationship Id="${nid}" Type="${xesc(type)}" Target="${xesc(name)}"/>`;
        }
        const relPath = 'word/_rels/document.xml.rels';
        this.zip.file(relPath, (await this.zip.file(relPath).async('string')).replace('</Relationships>', add + '</Relationships>'));
        let ct = await this.zip.file('[Content_Types].xml').async('string');
        exts.forEach(e => { if (!new RegExp(`Extension="${e}"`, 'i').test(ct) && MIME[e]) ct = ct.replace(/(<Types[^>]*>)/, `$1<Default Extension="${e}" ContentType="${MIME[e]}"/>`); });
        this.zip.file('[Content_Types].xml', ct);
        await this.importStyles(im);
      }
      this.imports = [];
    }

    // Kiểu đoạn của file nguồn (kèm chuỗi basedOn) chép sang template dưới mã mới; kiểu gốc nhất nhận phông/cỡ chữ mặc định
    // của file nguồn để giữ đúng hình thức báo cáo
    async importStyles(im) {
      const sf = im.src.zip.file('word/styles.xml'), tf = this.zip.file('word/styles.xml');
      if (!sf || !tf || !im.styles.size) return;
      const S = new DOMParser().parseFromString(await sf.async('string'), 'application/xml');
      const Tg = new DOMParser().parseFromString(await tf.async('string'), 'application/xml');
      const byId = {};
      desc(S, 'style').forEach(s => { byId[wAttr(s, 'styleId')] = s; });
      const need = new Set();
      const walk = id => { if (!id || need.has(id) || !byId[id]) return; need.add(id); const b = kids(byId[id], 'basedOn')[0]; walk(b && wAttr(b, 'val')); };
      im.styles.forEach(walk);
      const defR = desc(S, 'rPrDefault').map(d => kids(d, 'rPr')[0]).find(Boolean);
      const root = Tg.documentElement;
      need.forEach(id => {
        const st = Tg.importNode(byId[id], true);
        st.setAttributeNS(W, 'w:styleId', im.tag + id);
        st.removeAttributeNS(W, 'default');
        const nm = kids(st, 'name')[0];
        if (nm) nm.setAttributeNS(W, 'w:val', `${wAttr(nm, 'val')} (${im.tag})`);
        ['basedOn', 'next', 'link'].forEach(k => kids(st, k).forEach(e => {
          if (need.has(wAttr(e, 'val'))) e.setAttributeNS(W, 'w:val', im.tag + wAttr(e, 'val')); else st.removeChild(e);
        }));
        if (!kids(st, 'basedOn').length && defR) {
          let rPr = kids(st, 'rPr')[0];
          if (!rPr) { rPr = Tg.createElementNS(W, 'w:rPr'); st.appendChild(rPr); }
          // giữ thuộc tính kiểu đã có, thêm phông / cỡ chữ mặc định còn thiếu, đúng thứ tự phần tử của rPr
          const ORDER = ['rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps', 'smallCaps', 'strike', 'dstrike', 'outline', 'shadow', 'emboss', 'imprint', 'noProof', 'snapToGrid',
            'vanish', 'webHidden', 'color', 'spacing', 'w', 'kern', 'position', 'sz', 'szCs', 'highlight', 'u', 'effect', 'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang'];
          ['rFonts', 'sz', 'szCs'].forEach(name => {
            const n = kids(defR, name)[0];
            if (!n || kids(rPr, name).length) return;
            const later = Array.from(rPr.childNodes).find(x => x.nodeType === 1 && ORDER.indexOf(x.localName) > ORDER.indexOf(name));
            rPr.insertBefore(Tg.importNode(n, true), later || null);
          });
        }
        root.appendChild(st);
      });
      this.zip.file('word/styles.xml', new XMLSerializer().serializeToString(Tg));
    }

    // Chân trang phụ lục: sao chân trang mặc định của template, "/20" ghi cứng → tổng số trang của section
    async writeAppendixFooter() {
      const F = this.appxFooter;
      if (!F) return;
      this.appxFooter = null;
      const relPath = 'word/_rels/document.xml.rels';
      const rels = await this.zip.file(relPath).async('string');
      const m = rels.match(new RegExp(`<Relationship[^>]*Id="${F.from}"[^>]*>`));
      const target = m && (m[0].match(/Target="([^"]+)"/) || [])[1];
      const src = target && this.zip.file('word/' + target.replace(/^\/?word\//, ''));
      if (!src) return;
      const srcXml = await src.async('string');
      // chân trang dùng trường tổng số trang (NUMPAGES): biên bản đếm tới trang cuối biên bản, phụ lục đếm theo section
      const numPages = /NUMPAGES/.test(srcXml);
      if (numPages) this.zip.file(src.name, srcXml.replace(/NUMPAGES(\s*\\\*\s*\w+)?/g, 'PAGEREF _BBTN_END'));
      const fd = new DOMParser().parseFromString(numPages ? srcXml.replace(/NUMPAGES/g, 'SECTIONPAGES') : srcXml, 'application/xml');
      const mk = (rPr, inner) => {
        const r = fd.createElementNS(W, 'w:r');
        if (rPr) r.appendChild(rPr.cloneNode(true));
        r.appendChild(inner);
        return r;
      };
      const fld = (type) => { const e = fd.createElementNS(W, 'w:fldChar'); e.setAttributeNS(W, 'w:fldCharType', type); return e; };
      desc(fd, 't').forEach(t => {
        const run = t.parentNode, rPr = kids(run, 'rPr')[0];
        if (!/^\s*\/\s*\d+\s*$/.test(t.textContent)) return;
        t.textContent = '/';
        const instr = fd.createElementNS(W, 'w:instrText'); instr.setAttributeNS(XML_NS, 'xml:space', 'preserve'); instr.textContent = ' SECTIONPAGES ';
        const val = fd.createElementNS(W, 'w:t'); val.textContent = '1';
        let ref = run.nextSibling;
        [mk(rPr, fld('begin')), mk(rPr, instr), mk(rPr, fld('separate')), mk(rPr, val), mk(rPr, fld('end'))].forEach(r => run.parentNode.insertBefore(r, ref));
      });
      this.zip.file('word/footerAppx.xml', new XMLSerializer().serializeToString(fd));
      const fr = this.zip.file(`word/_rels/${target.split('/').pop()}.rels`);
      if (fr) this.zip.file('word/_rels/footerAppx.xml.rels', await fr.async('string'));
      this.zip.file(relPath, (await this.zip.file(relPath).async('string')).replace('</Relationships>',
        '<Relationship Id="rIdAppxFtr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footerAppx.xml"/></Relationships>'));
      const ct = await this.zip.file('[Content_Types].xml').async('string');
      this.zip.file('[Content_Types].xml', ct.replace('</Types>', '<Override PartName="/word/footerAppx.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>'));
    }

    blockXml(b) {
      if (b.type === 'page') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      if (b.type === 'p') return paraXml(b.text, b);
      if (b.type === 'table') {
        const widths = b.widths, sz = (b.size || 10) * 2;
        // b.left: chỉ số cột căn trái ở hàng dữ liệu (mặc định căn giữa)
        const cellXml = (t, w, bold, span = 1, vMerge = '', left = false) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${vMerge ? `<w:vMerge w:val="${vMerge}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>${paraXml(t, { align: left ? 'left' : 'center', bold, size: sz / 2, after: 0 })}</w:tc>`;
        const rowXml = (cells, head, rowIndex = 0) => `<w:tr>${head ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${cells.map((t, k) => {
          if (head && b.mergeHead && rowIndex === 0) { const m = b.mergeHead.find(x => x[0] === k); if (m) return cellXml(t, widths.slice(k, k + m[1]).reduce((a, x) => a + x, 0), true, m[1]); }
          if (head && rowIndex === 0 && b.mergeHead && b.mergeHead.some(x => k > x[0] && k < x[0] + x[1])) return '';
          if (head && b.head2 && rowIndex === 0 && !b.mergeHead?.some(x => x[0] === k)) return cellXml(t, widths[k], true, 1, 'restart');
          if (head && b.head2 && rowIndex === 1 && !b.mergeHead?.some(x => k >= x[0] && k < x[0] + x[1])) return cellXml(t, widths[k], true, 1, 'continue');
          // ô dữ liệu gộp ngang: { t, span } — các ô bị gộp sau nó ghi { skip: true }
          if (!head && t && typeof t === 'object') {
            if (t.skip) return '';
            return cellXml(t.t, widths.slice(k, k + (t.span || 1)).reduce((a, x) => a + x, 0), !!t.bold, t.span || 1, '', !!t.left);
          }
          if (b.mergeFirstColumnPairs && !head && k === 0 && rowIndex % 2 === 0) return cellXml(t, widths[k], false, 1, 'restart');
          if (b.mergeFirstColumnPairs && !head && k === 0 && rowIndex % 2 === 1) return cellXml('', widths[k], false, 1, 'continue');
          return cellXml(t, widths[k], head, 1, '', !head && !!b.left && b.left.includes(k));
        }).join('')}</w:tr>`;
        const border = s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`;
        return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, c) => a + c, 0)}" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="40" w:type="dxa"/><w:right w:w="40" w:type="dxa"/></w:tblCellMar></w:tblPr>`
          + `<w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rowXml(b.head, true, 0)}${b.head2 ? rowXml(b.head2, true, 1) : ''}${b.rows.map((r, i) => rowXml(r, false, i)).join('')}</w:tbl>${paraXml('', { after: 0 })}`;
      }
      // Khung ký hai cột không viền: { left: { title, name }, right: { title, name, place } }
      if (b.type === 'sign') {
        const col = 4800;
        const cell = (x, place) => `<w:tc><w:tcPr><w:tcW w:w="${col}" w:type="dxa"/></w:tcPr>${paraXml(place || '', { align: 'center', italic: true, after: 60, keepNext: true })}${paraXml(x.title, { align: 'center', bold: true, after: 0, keepNext: true })}${paraXml('(Ký, ghi rõ họ tên)', { align: 'center', italic: true, size: 10, after: 0, keepNext: true })}${'<w:p><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="240"/></w:pPr></w:p>'.repeat(3)}${paraXml(x.name || '', { align: 'center', bold: true, after: 0 })}</w:tc>`;
        return `${paraXml('', { after: 120, keepNext: true })}<w:tbl><w:tblPr><w:tblW w:w="${col * 2}" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(e => `<w:${e} w:val="nil"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>`
          + `<w:tblGrid><w:gridCol w:w="${col}"/><w:gridCol w:w="${col}"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${cell(b.left, '')}${cell(b.right, b.right.place)}</w:tr></w:tbl>${paraXml('', { after: 0 })}`;
      }
      if (b.type === 'images') {
        const per = b.perRow || 1, wCm = b.widthCm || 16, colTw = Math.round(wCm / 2.54 * 1440);
        let out = `<w:tbl><w:tblPr><w:tblW w:w="${colTw * per}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${('<w:gridCol w:w="' + colTw + '"/>').repeat(per)}</w:tblGrid>`;
        for (let k = 0; k < b.items.length; k += per) {
          const row = b.items.slice(k, k + per);
          while (row.length < per) row.push(null);
          out += `<w:tr><w:trPr><w:cantSplit/></w:trPr>${row.map(it => `<w:tc><w:tcPr><w:tcW w:w="${colTw}" w:type="dxa"/></w:tcPr>${it ? this.imageXml(it, wCm - 0.2) + paraXml(it.caption || '', { align: 'center', size: 10, italic: true, after: 120 }) : paraXml('', {})}</w:tc>`).join('')}</w:tr>`;
        }
        return out + `</w:tbl>${paraXml('', { after: 0 })}`;
      }
      return '';
    }

    imageXml(it, wCm) {
      const rid = this.addImage(it.png);
      this.picId = (this.picId || 5000) + 1;
      const cx = Math.round(wCm * 360000), cy = Math.round(cx * it.h / it.w);
      return `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="60" w:after="0"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${this.picId}" name="Phụ lục ${this.picId}"/>`
        + '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
        + `<pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="appx.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
        + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    }

    // Ghi ảnh phụ lục: file media, quan hệ, kiểu nội dung png
    async writeMedia() {
      if (!this.media || !this.media.length) return;
      const relPath = 'word/_rels/document.xml.rels';
      const rels = await this.zip.file(relPath).async('string');
      const add = this.media.map(m => `<Relationship Id="${m.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.name}"/>`).join('');
      this.zip.file(relPath, rels.replace('</Relationships>', add + '</Relationships>'));
      this.media.forEach(m => this.zip.file(`word/media/${m.name}`, m.bytes));
      let ct = await this.zip.file('[Content_Types].xml').async('string');
      if (!/Extension="png"/i.test(ct)) ct = ct.replace(/(<Types[^>]*>)/, '$1<Default Extension="png" ContentType="image/png"/>');
      this.zip.file('[Content_Types].xml', ct);
      this.media = [];
    }

    async toBlob() {
      await this.writeMedia();
      await this.writeAppendixFooter();
      await this.fixPrefixPageCount();
      await this.writeImports();
      const xml = new XMLSerializer().serializeToString(this.doc);
      this.zip.file('word/document.xml', xml);
      return this.zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 }, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    }
  }

  window.DocxTemplate = DocxTemplate;
})();
