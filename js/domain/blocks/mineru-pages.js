// Kết quả OCR của MinerU (tệp <tên>.mineru.json do tools/ocr-mineru.ps1 tạo) → trang như PdfText.extractWithOcr trả về:
// mỗi trang là mảng { str, x, y, w } kèm lines [{ text, x0, y0, x1, y1 }], tables [{ x0, y0, x1, y1, rows: [[{ x0, x1, y0, y1, rowspan, text }]] }].
// MinerU trả bảng dạng HTML, không có tọa độ ô: x0 / x1 dựng theo lưới cột, cột cuối của mọi bảng trùng nhau.
(function () {
  'use strict';

  const H = 1000, COL = 100, MIN_COLS = 10;
  // chữ trong con dấu, số trang, chân trang của phần mềm quét, hình: không phải nội dung biên bản
  const SKIP = new Set(['image', 'aside_text', 'page_number', 'footer']);

  const ENT = { lt: '<', gt: '>', nbsp: ' ', quot: '"', apos: "'", amp: '&' };
  const decode = s => s.replace(/&(?:#(\d+)|#x([\da-f]+)|([a-z]+));/gi, (m, d, x, n) => {
    if (n) return Object.prototype.hasOwnProperty.call(ENT, n.toLowerCase()) ? ENT[n.toLowerCase()] : m;
    const c = d ? parseInt(d, 10) : parseInt(x, 16);
    return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : m;
  });

  // công thức LaTeX ngắn của biên bản → chữ thường: "30^{\circ}C" → "30°C", "\Omega" → "Ω", "U_{AO}/U_{ac}" → "UAO/Uac"
  const SYMBOL = { circ: '°', degree: '°', Omega: 'Ω', omega: 'ω', delta: 'δ', Delta: 'Δ', mu: 'µ', sim: '~', times: '×', leq: '≤', geq: '≥', le: '≤', ge: '≥', pm: '±', max: 'max', min: 'min' };
  function plainMath(src) {
    let s = String(src || '');
    // "U _ { \mathrm { B m O } }": MinerU đôi khi tách từng chữ cái
    s = s.replace(/\\(?:mathrm|mathbf|mathit|text|textrm|operatorname)\s*\{([^{}]*)\}/g, (m, t) => (/^\s*\S(\s+\S)*\s*$/.test(t) ? t.replace(/\s+/g, '') : t));
    // dấu độ viết thành số mũ: "30^{0}C", "^{\circ}", "^o"
    s = s.replace(/\^\s*(?:\{\s*(?:\\circ|0|o)\s*\}|\\circ|[0o](?=\s*C\b))/g, '°');
    // căn bậc hai của tỷ số TU: "110:\sqrt{3}", "\sqrt 3" → "√3"
    s = s.replace(/\\sqrt\s*(?:\{([^{}]*)\})?/g, (m, t) => '√' + (t || '').trim()).replace(/√\s+/g, '√');
    s = s.replace(/\\([A-Za-z]+)/g, (m, n) => (SYMBOL[n] !== undefined ? SYMBOL[n] : '')).replace(/\\([%#&_$])/g, '$1').replace(/\\[,;:! ]?/g, ' ');
    return s.replace(/\s*[_^]\s*(?:\{\s*)?/g, '').replace(/\s*\}/g, '').replace(/[{$]/g, '').replace(/\s*\/\s*/g, '/').replace(/(\d)\s*,\s+(\d)/g, '$1,$2').replace(/\s*°\s*(?=C\b)/g, '°').replace(/\s+/g, ' ').trim();
  }
  // số mũ 0 đứng riêng giữa số và chữ C ("30" + "^{0}" + "C") cũng là dấu độ
  const inlineMath = s => (/^\s*\^\s*\{?\s*(0|o|\\circ)\s*\}?\s*$/.test(s) ? '°' : plainMath(s));

  const cellText = html => decode(String(html || '')
    .replace(/<eq>([\s\S]*?)<\/eq>/gi, (m, t) => plainMath(decode(t)).replace(/&/g, '&amp;').replace(/</g, '&lt;'))
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

  const span = (attrs, name) => { const m = attrs.match(new RegExp(name + '\\s*=\\s*["\']?\\s*(\\d+)', 'i')); return Math.min(200, Math.max(1, m ? +m[1] : 1)); };

  // bảng HTML → hàng ô có cột bắt đầu / kết thúc theo lưới (tính đủ rowspan, colspan)
  function parseTable(html) {
    const busy = [], rows = [];
    let cols = 0, r = 0;
    for (const tr of String(html || '').matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<\/tr>|<tr\b|$)/gi)) {
      const row = [], line = busy[r] = busy[r] || [];
      let c = 0;
      for (const td of tr[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|$)/gi)) {
        while (line[c]) c++;
        const rs = span(td[1], 'rowspan'), cs = span(td[1], 'colspan');
        for (let i = 0; i < rs; i++) { const b = busy[r + i] = busy[r + i] || []; for (let j = 0; j < cs; j++) b[c + j] = true; }
        row.push({ c0: c, c1: c + cs, r, rowspan: rs, text: cellText(td[2]) });
        c += cs;
        cols = Math.max(cols, c);
      }
      // hàng trống phía trên tiêu đề ("<tr><td colspan=5></td></tr>") không mang nội dung
      if (row.some(x => x.text)) rows.push(row);
      r++;
    }
    return { cols, rows, count: r };
  }

  const box = b => (Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) ? b : null);
  const spanText = list => (Array.isArray(list) ? list : []).map(x => {
    const t = x && typeof x.content === 'string' ? x.content : '';
    return x && /^equation/.test(x.type || '') ? inlineMath(t) : t;
  }).join('').replace(/(\d)\s*°\s*C/g, '$1°C');

  function check(middle) {
    const m = middle || {};
    if (m.schema !== 'docvortex.middle' || !/^2\./.test(String(m.schema_version || ''))) {
      throw new Error(`Kết quả MinerU không đúng phiên bản app đọc được (cần docvortex.middle 2.x, tệp ghi ${m.schema || 'không rõ'} ${m.schema_version || ''}). Chạy lại tools/ocr-mineru.ps1 với MinerU 4.5.7.`);
    }
    if (!Array.isArray(m.pages) || !m.pages.length) throw new Error('Kết quả MinerU không có trang nào. Chạy lại tools/ocr-mineru.ps1.');
    return m;
  }

  function toPages(middle) {
    const src = check(middle).pages;
    const parsed = src.map(p => {
      const lines = [], tables = [];
      const addLine = (text, b) => {
        // một khối nhiều dòng → từng dòng, chia đều chiều cao khối
        const parts = String(text || '').split(/\r?\n/).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
        const h = (b[3] - b[1]) / (parts.length || 1);
        parts.forEach((t, i) => lines.push({ text: t, b: [b[0], b[1] + h * i, b[2], b[1] + h * (i + 1)] }));
      };
      (Array.isArray(p && p.blocks) ? p.blocks : []).forEach(blk => {
        const b = box(blk && blk.bbox);
        if (!b || SKIP.has(blk.type)) return;
        if (blk.type !== 'table') { addLine(spanText(blk.content), b); return; }
        const parts = Array.isArray(blk.content) ? blk.content : [];
        const body = parts.find(k => k.type === 'table_body');
        const bb = box(body && body.bbox) || b;
        parts.forEach(k => {
          if (k.type === 'table_body') {
            const kb = box(k.bbox) || b, t = parseTable(k.content);
            if (t.rows.length) tables.push(Object.assign(t, { b: kb }));
            return;
          }
          const kb = (box(k.bbox) || b).slice();
          // tiêu đề bảng (mang đề mục, nhiệt độ đo) đứng trước bảng, chú thích đứng sau; "tiêu đề" nằm hẳn dưới bảng
          // là đề mục của phần kế tiếp (MinerU gán nhầm) → giữ nguyên chỗ
          if (k.type === 'table_caption' && kb[1] >= bb[1] && kb[1] < bb[3] - 0.005) kb[1] = bb[1] - 0.001;
          if (k.type === 'table_footnote' && kb[1] <= bb[1]) kb[1] = bb[3];
          addLine(spanText(k.content), kb);
        });
      });
      return { lines, tables };
    });
    // căn cột từ bên phải: bảng sứ nối sang trang sau có thêm cột nhãn ở bên trái, căn trái làm lệch mọi cột số liệu
    const maxCols = parsed.reduce((n, p) => p.tables.reduce((m, t) => Math.max(m, t.cols), n), MIN_COLS);
    const W = maxCols * COL;
    return parsed.map(p => {
      const words = [];
      const lines = p.lines.map(l => ({ text: l.text, x0: l.b[0] * W, y0: l.b[1] * H, x1: l.b[2] * W, y1: l.b[3] * H }));
      const tables = p.tables.map(t => {
        const y0 = t.b[1] * H, y1 = t.b[3] * H, rh = (y1 - y0) / t.count, dx = (maxCols - t.cols) * COL;
        return { x0: dx, y0, x1: W, y1,
          rows: t.rows.map(r => r.map(c => ({ x0: c.c0 * COL + dx, x1: c.c1 * COL + dx, y0: y0 + c.r * rh, y1: y0 + Math.min(t.count, c.r + c.rowspan) * rh, rowspan: c.rowspan, text: c.text }))) };
      });
      // y của mảng chữ tính từ đáy trang (như lớp chữ PDF), y của lines / tables tính từ đỉnh trang
      lines.forEach(l => words.push({ str: l.text, x: l.x0, y: H - l.y1, w: l.x1 - l.x0 }));
      tables.forEach(t => t.rows.forEach(r => r.forEach(c => { if (c.text) words.push({ str: c.text, x: c.x0 + 6, y: H - c.y1, w: c.x1 - c.x0 - 12 }); })));
      return Object.assign(words, { lines, tables, pageWidth: W, pageHeight: H, scanned: true, mineru: true });
    });
  }

  // ---------- tệp đi kèm PDF ----------
  const SUFFIX = /\.mineru\.json$/i;
  const isSidecar = name => SUFFIX.test(String(name || ''));
  // khóa ghép "thư mục/tên" của PDF và tệp kèm: cùng thư mục, cùng tên (không phân biệt hoa thường, dạng dấu tiếng Việt)
  const pairKey = path => String(path || '').replace(/\\/g, '/').replace(SUFFIX, '').replace(/\.pdf$/i, '').normalize('NFC').toLowerCase();
  // tệp đã chọn → { of: Map(PDF → tệp kèm), alone: [tệp kèm không có PDF] }
  const pathOf = f => f.webkitRelativePath || f.name;
  function pair(files) {
    const all = Array.from(files || []), side = new Map(), of = new Map();
    all.filter(f => isSidecar(f.name)).forEach(f => side.set(pairKey(pathOf(f)), f));
    all.filter(f => /\.pdf$/i.test(f.name)).forEach(f => { const s = side.get(pairKey(pathOf(f))); if (s) of.set(f, s); });
    const used = new Set(of.values());
    return { of, alone: [...side.values()].filter(f => !used.has(f)) };
  }
  // nội dung tệp → { name, sha256, middle, tier }; sai định dạng thì báo lỗi rõ ràng
  function open(text) {
    let d;
    try { d = JSON.parse(String(text || '').replace(/^\uFEFF/, '')); } catch (e) { throw new Error('tệp .mineru.json hỏng (không phải JSON).'); }
    if (!d || d.format !== 'sitetest.mineru' || d.version !== 1) throw new Error('tệp .mineru.json không phải do tools/ocr-mineru.ps1 tạo.');
    const sha = String(d.source && d.source.sha256 || '').toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(sha)) throw new Error('tệp .mineru.json thiếu mã băm của PDF.');
    check(d.middle);
    const ext = d.middle.extensions && d.middle.extensions.mineru;
    return { name: String(d.source.name || ''), sha256: sha, middle: d.middle, tier: String(ext && ext.tier || '') };
  }

  window.MineruPages = { toPages, open, isSidecar, pairKey, pair, plainMath };
})();
