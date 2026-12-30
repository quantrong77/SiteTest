// Dựng lại BBTN (.docx hoặc PDF) thành dãy khối đoạn / bảng để bộ đọc BBTN cũ của từng loại thiết bị nhận dạng theo nội dung
// (TI, TU). Hàm thuần, không truy cập trình duyệt (DocxTemplate truyền vào; PDF là mảng { str, x, y, w } từ PdfText).
//   blocksOf(tpl)               → [{ type: 'p', text } | { type: 'table', rows: [[ô]] }] (ô: các đoạn nối bằng xuống dòng)
//   blocksOfPdf(pages, { hdr, title }) → như trên, dựng từ toạ độ chữ (title: tiêu đề biên bản của loại, dùng khi OCR MinerU sót trang 1)
(function () {
  'use strict';

  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const str = x => String(x ?? '').replace(/\s+/g, ' ').trim();
  const isNum = s => /^[-+]?\d+(?:[.,]\d+)?$/.test(str(s));

  // ---------------------------------------------------------------- DocxTemplate → khối
  function blocksOf(tpl) {
    const kids = (el, name) => Array.from(el.childNodes).filter(n => n.nodeType === 1 && n.localName === name);
    const textOf = el => Array.from(el.getElementsByTagNameNS(W, 't')).map(t => t.textContent).join('');
    return tpl.children.map(el => {
      if (el.localName === 'p') return { type: 'p', text: textOf(el) };
      if (el.localName === 'tbl') return { type: 'table', rows: kids(el, 'tr').map(tr => kids(tr, 'tc').map(tc => kids(tc, 'p').map(textOf).join('\n'))) };
      return null;
    }).filter(Boolean);
  }

  // ---------------------------------------------------------------- PDF → khối
  // BBTN TI cũ thường lưu PDF (in từ Word, hoặc scan → OCR). PDF không có cấu trúc bảng: dựng lại từ toạ độ chữ.
  //  · gom chữ cùng dòng (lệch y ≤ 2), nối các mẩu sát nhau (khe < 8) thành "ô";
  //  · phần trước "KẾT QUẢ THÍ NGHIỆM" = bảng trang 1 (mỗi dòng một hàng, mỗi ô một cột);
  //  · phần kết quả: dòng sát lề trái chỉ một ô hoặc đánh số "n." → đoạn văn (đề mục, "+ Pha A", nhiệt độ…);
  //    các dòng còn lại thuộc bảng: cột lấy theo dòng tiêu đề bảng (Pha, Cuộn dây, Tỷ số đo…), không có tiêu đề
  //    (bảng từ hoá) thì gom theo vị trí ô; dòng chỉ có số mà ô nhãn trống (nhãn hai dòng) → ghép vào hàng nhãn ngay trên.
  // Dòng lặp lại ở nhiều trang (mã biểu mẫu, số biên bản) và "Trang n/m" bị bỏ.
  // (không dùng \b: chữ có dấu như "Điện" không phải ký tự từ ASCII nên \b không khớp ở đầu chuỗi)
  const HDR_BASE = /(Pha|Phase|Cuộn dây|Winding|Điện áp|voltage|Tgδ|DF\)|Điện dung|Capacitance|Sơ đồ|diag|Tỷ số đo|Meas|Sai số|error|Đầu phân|Teminal|Terminal|Thời gian|time|phút|minutes|Kết quả|Result|Conclu)/i;

  function pdfLines(page) {
    const its = page.filter(it => str(it.str)).map(it => ({ s: String(it.str), x: +it.x || 0, y: +it.y || 0, w: +it.w || 0 }))
      .sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    its.forEach(it => {
      const l = lines[lines.length - 1];
      if (l && Math.abs(l.y - it.y) <= 2) l.items.push(it); else lines.push({ y: it.y, items: [it] });
    });
    lines.forEach(l => {
      l.items.sort((a, b) => a.x - b.x);
      const ch = [];
      l.items.forEach(it => {
        const c = ch[ch.length - 1];
        if (c && it.x - c.x1 < 8) { c.t += (it.x - c.x1 > 1 ? ' ' : '') + it.s; c.x1 = Math.max(c.x1, it.x + it.w); }
        else ch.push({ t: it.s, x0: it.x, x1: it.x + it.w });
      });
      ch.forEach(c => { c.t = str(c.t); c.cx = (c.x0 + c.x1) / 2; });
      l.chunks = ch.filter(c => c.t);
      l.text = str(l.chunks.map(c => c.t).join(' '));
    });
    return lines.filter(l => l.chunks.length);
  }

  // tâm cột từ các dòng tiêu đề: bỏ ô tiêu đề trùm nhiều cột (vd "Pha A (Phase A)" trên "Tỷ số đo | Sai số"), gộp tâm gần nhau
  function headerCols(hdrLines) {
    const ch = hdrLines.flatMap(l => l.chunks);
    // trùm = phủ tâm của ≥ 2 cột khác nhau (các tầng chữ của cùng một cột như "(Testing time)" / "(minutes)" chỉ tính một)
    const narrow = ch.filter(c => clusterCols(ch.filter(o => o !== c && o.cx > c.x0 && o.cx < c.x1), 20).length < 2);
    return clusterCols(narrow, 20);
  }
  function clusterCols(chunks, gap) {
    const cols = [];
    [...chunks].sort((a, b) => a.cx - b.cx).forEach(c => {
      const k = cols[cols.length - 1];
      if (k && c.cx - k.last <= gap) { k.sum += c.cx; k.n++; k.last = c.cx; k.texts.push(c.t); }
      else cols.push({ sum: c.cx, n: 1, last: c.cx, texts: [c.t] });
    });
    return cols.map(k => ({ cx: k.sum / k.n, text: k.texts.join(' ') }));
  }
  const nearest = (cols, cx) => cols.reduce((bi, c, i) => Math.abs(c.cx - cx) < Math.abs(cols[bi].cx - cx) ? i : bi, 0);

  // opts.hdr: chữ tiêu đề bảng riêng của loại thiết bị (thêm vào HDR_BASE), vd TU "Usơ cấp", "Nhà chế tạo"
  function blocksOfPdf(pages, opts) {
    if (window.MineruBlocks && MineruBlocks.is(pages)) return MineruBlocks.blocks(pages, opts && opts.title); // OCR MinerU đã tách sẵn ô bảng
    const HDR = opts && opts.hdr ? new RegExp(`${HDR_BASE.source.slice(0, -1)}|${opts.hdr.source})`, 'i') : HDR_BASE;
    const linesByPage = (pages || []).map(pdfLines);
    // đầu / chân trang: dòng nằm trong 3 dòng đầu hoặc 2 dòng cuối trang và lặp ở ≥ 2 trang (tên hàng bảng như "1S1-1S2"
    // lặp giữa bảng tỷ số và bảng R một chiều nên chỉ xét mép trang)
    const edge = ls => ls.filter((l, k) => k < 3 || k >= ls.length - 2);
    const seen = {};
    linesByPage.forEach(ls => new Set(edge(ls).map(l => l.text)).forEach(t => { seen[t] = (seen[t] || 0) + 1; }));
    const junk = (l, k, ls) => /^(Trang|Page)\s*\d+\s*\/\s*\d+$/i.test(l.text)
      || (linesByPage.length > 1 && seen[l.text] > 1 && (k < 3 || k >= ls.length - 2));
    const all = linesByPage.flatMap((ls, pg) => ls.filter((l, k) => !junk(l, k, ls)).map(l => Object.assign(l, { page: pg })));
    const blocks = [];
    let i = all.findIndex(l => /KẾT\s+QUẢ\s+THÍ\s+NGHIỆM|TESTING\s+RESULTS/i.test(l.text));
    if (i < 0) i = all.findIndex(l => l.page > 0);   // không có dòng "KẾT QUẢ": trang 1 là thông tin chung
    if (i < 0) i = all.length;
    blocks.push({ type: 'table', rows: all.slice(0, i).map(l => l.chunks.map(c => c.t)) });
    const body = all.slice(i);
    const margin = Math.min(...body.map(l => l.chunks[0].x0), Infinity);
    let tbl = null;                  // { hdr: [dòng tiêu đề], cols, lines: [dòng số liệu] }
    const flush = () => {
      if (!tbl) return;
      let cols = tbl.cols;
      if (!cols) cols = clusterCols(tbl.lines.flatMap(l => l.chunks), 40);
      const rows = [];
      if (tbl.cols) rows.push(cols.map(c => c.text));
      let prev = null;
      tbl.lines.forEach(l => {
        const cells = cols.map(() => []);
        l.chunks.forEach(c => cells[nearest(cols, c.cx)].push(c.t));
        const row = cells.map(c => c.join(' '));
        const hasVal = row.some((c, k) => k > 0 && isNum(c));
        // nhãn hai dòng: dòng số liệu (ô đầu trống) ghép vào hàng nhãn ngay trên, nếu hai hàng không chồng ô
        if (prev && hasVal && !row[0] && !prev.hasVal && prev.y - l.y <= 14 && prev.page === l.page
          && row.every((c, k) => !c || !prev.row[k])) {
          row.forEach((c, k) => { if (c) prev.row[k] = c; });
          prev.hasVal = true; prev.y = l.y;
          return;
        }
        prev = { row, hasVal, y: l.y, page: l.page };
        rows.push(row);
      });
      blocks.push({ type: 'table', rows });
      tbl = null;
    };
    body.forEach(l => {
      const left = l.chunks[0].x0 <= margin + 15;
      // đề mục đánh số "n." luôn là đoạn; dòng một ô sát lề là đoạn trừ khi là tiêu đề bảng sát lề ("Cuộn dây Đầu phân dòng")
      const hdrWords = (l.text.match(new RegExp(HDR.source, 'gi')) || []).length;
      if (left && (/^\d+\.\s/.test(l.text) || (l.chunks.length === 1 && hdrWords < 2))) {
        flush();
        blocks.push({ type: 'p', text: l.text.replace(/^\d+\.\s+/, '') });
        return;
      }
      // dòng tiêu đề: ≥ 2 ô, phần lớn ô là chữ tiêu đề (dòng tiếng Anh dưới nhãn "(1st Sec. Winding – 2nd…)" chỉ một ô khớp)
      const nHdr = l.chunks.filter(c => HDR.test(c.t)).length;
      const hdrLike = nHdr >= 1 && nHdr * 2 >= l.chunks.length && l.chunks.every(c => !isNum(c.t));
      // tiêu đề nhiều tầng so le ("Thời gian thử (phút)" / "(Testing time)" / "(minutes)", mỗi dòng một ô): đang ở phần tiêu đề
      // (chưa có hàng số liệu) thì nhận cả dòng một ô; dòng lẻ trước tiêu đề đầu tiên chỉ giữ nếu giống tiêu đề và sát trên
      if (hdrLike && (nHdr >= 2 || (tbl && tbl.hdr.length && !tbl.lines.length))) {
        if (tbl && tbl.hdr.length && tbl.lines.length) flush();   // tiêu đề sau số liệu → bảng mới
        if (!tbl) tbl = { lines: [], hdr: [] };
        if (!tbl.hdr.length) tbl.hdr = tbl.lines.filter(x => x.hdrLike && x.page === l.page && x.y - l.y <= 20);
        tbl.lines = [];                                          // dòng lẻ khác trước tiêu đề (chữ "o" của °C…) bỏ
        tbl.hdr.push(l); tbl.cols = headerCols(tbl.hdr);
        return;
      }
      l.hdrLike = hdrLike;
      if (!tbl) tbl = { lines: [], hdr: [] };
      tbl.lines.push(l);
    });
    flush();
    return blocks;
  }

  window.ReportBlocks = { blocksOf, blocksOfPdf, pdfLines };
})();
