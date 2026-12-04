// Tách bảng kẻ ô trên ảnh trang scan (BBTN cũ): tìm đường kẻ ngang / dọc, dựng lưới ô (kể cả ô gộp hàng / cột)
// để OCR từng ô riêng — Tesseract đọc số trong ô chính xác hơn nhiều so với đọc cả trang có lưới kẻ.
// Hàm thuần trên mảng điểm ảnh xám (0 = đen … 255 = trắng); không dùng DOM, chạy được trong Node để test.
(function () {
  'use strict';

  // Ngưỡng Otsu trên lược đồ xám → mảng 1 (mực) / 0 (nền)
  function binarize(gray, w, h) {
    const hist = new Float64Array(256);
    for (let i = 0; i < w * h; i++) hist[gray[i]]++;
    const n = w * h;
    let sum = 0; for (let t = 0; t < 256; t++) sum += t * hist[t];
    let sB = 0, wB = 0, best = 0, thr = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t]; if (!wB) continue;
      const wF = n - wB; if (!wF) break;
      sB += t * hist[t];
      const mB = sB / wB, mF = (sum - sB) / wF, between = wB * wF * (mB - mF) * (mB - mF);
      if (between > best) { best = between; thr = t; }
    }
    const bin = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) bin[i] = gray[i] <= thr ? 1 : 0;
    return { bin, thr };
  }

  // Đoạn mực dài trên từng hàng điểm ảnh (cho phép hở nhỏ do scan) → gom các hàng liền nhau thành đường kẻ ngang
  function horizontalLines(bin, w, h, minLen, thick = 12, gap = 3) {
    const segs = [];
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let x = 0;
      while (x < w) {
        while (x < w && !bin[row + x]) x++;
        const s = x; let last = x, miss = 0;
        while (x < w && miss <= gap) { if (bin[row + x]) { last = x; miss = 0; } else miss++; x++; }
        if (last - s + 1 >= minLen) segs.push({ y, x0: s, x1: last });
      }
    }
    // gom đoạn của các hàng liền nhau, chồng lấn theo x
    const lines = [];
    segs.forEach(sg => {
      const l = lines.find(L => sg.y - L.y1 <= 2 && sg.x0 <= L.x1 && sg.x1 >= L.x0);
      if (l) { l.y1 = sg.y; l.x0 = Math.min(l.x0, sg.x0); l.x1 = Math.max(l.x1, sg.x1); }
      else lines.push({ y0: sg.y, y1: sg.y, x0: sg.x0, x1: sg.x1 });
    });
    return lines.filter(l => l.y1 - l.y0 <= thick).map(l => Object.assign(l, { y: (l.y0 + l.y1) / 2 }));
  }

  // Tỉ lệ điểm mực trên đoạn thẳng đứng x ∈ [x-r, x+r] (lấy cột đậm nhất) giữa y0..y1
  function vCover(bin, w, x, y0, y1, r = 2) {
    let best = 0;
    for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx; if (xx < 0 || xx >= w) continue;
      let c = 0;
      for (let y = y0; y <= y1; y++) if (bin[y * w + xx]) c++;
      best = Math.max(best, c / Math.max(1, y1 - y0 + 1));
    }
    return best;
  }
  // Tỉ lệ điểm mực trên đoạn nằm ngang y ∈ [y-r, y+r] (lấy hàng đậm nhất) giữa x0..x1
  function hCover(bin, w, y, x0, x1, r = 3) {
    let best = 0;
    for (let dy = -r; dy <= r; dy++) {
      const row = (y + dy) * w; let c = 0;
      for (let x = x0; x <= x1; x++) if (bin[row + x]) c++;
      best = Math.max(best, c / Math.max(1, x1 - x0 + 1));
    }
    return best;
  }

  // Ảnh trang → [{ x0, y0, x1, y1, rows: [[{ x0, x1, y0, y1, rowspan, colspan? }]] }]
  // opts: minLineFrac (đường kẻ ngang tối thiểu so với bề rộng trang), maxRowGap (khoảng cách tối đa giữa 2 đường kẻ của cùng bảng)
  function detectTables(gray, w, h, opts = {}) {
    const { bin } = binarize(gray, w, h);
    const minLen = Math.round((opts.minLineFrac || 0.12) * w);
    const maxRowGap = opts.maxRowGap || Math.round(0.09 * h);
    // dung sai theo khổ ảnh (≈ 6 điểm ảnh ở 200 dpi): độ nghiêng trang scan, độ dày đường kẻ
    const skew = Math.max(6, Math.round(0.0036 * w)), thick = Math.max(12, Math.round(0.0075 * w));
    const hl = horizontalLines(bin, w, h, minLen, thick).sort((a, b) => a.y - b.y);
    // gom đường kẻ ngang thành bảng: liên tiếp theo y, chồng lấn theo x
    const groups = [];
    hl.forEach(l => {
      // cùng mép trái, hoặc nằm gọn trong bề ngang bảng (đường kẻ thiếu ở cột đầu do ô gộp hàng)
      const g = groups.find(G => l.y - G.lines[G.lines.length - 1].y <= maxRowGap && l.x0 < G.x1 && l.x1 > G.x0
        && (Math.abs(l.x0 - G.x0) < 0.25 * w || (l.x0 >= G.x0 - 10 && l.x1 <= G.x1 + 10)));
      if (g) { g.lines.push(l); g.x0 = Math.min(g.x0, l.x0); g.x1 = Math.max(g.x1, l.x1); }
      else groups.push({ lines: [l], x0: l.x0, x1: l.x1 });
    });
    const tables = [];
    groups.filter(g => g.lines.length >= 2).forEach(g => {
      const ys = g.lines.map(l => Math.round(l.y));

      // ứng viên đường kẻ dọc: cột có mực phủ gần hết ít nhất một dải hàng
      const bands = ys.slice(0, -1).map((y, i) => ({ y0: y + 3, y1: ys[i + 1] - 3 })).filter(b => b.y1 - b.y0 >= 6);
      if (!bands.length) return;
      const cand = [];
      for (let x = g.x0 - 4; x <= g.x1 + 4; x++) {
        if (x < 0 || x >= w) continue;
        if (bands.some(b => vCover(bin, w, x, b.y0, b.y1, 0) >= 0.9)) cand.push(x);
      }
      const seps = [];
      cand.forEach(x => { const s = seps[seps.length - 1]; if (s && x - s.x1 <= 3) s.x1 = x; else seps.push({ x0: x, x1: x }); });
      const sx = seps.map(s => Math.round((s.x0 + s.x1) / 2));
      if (sx.length < 2) return;
      // từng dải: đường kẻ dọc có mặt trong dải → ô
      const rows = bands.map(b => {
        // trang scan hơi nghiêng: đường kẻ dọc lệch vài điểm ảnh giữa đầu và cuối bảng → dò quanh ±6
        const here = sx.filter(x => vCover(bin, w, x, b.y0, b.y1, skew) >= 0.8);
        const cells = [];
        for (let i = 0; i + 1 < here.length; i++) {
          if (here[i + 1] - here[i] < 8) continue;
          cells.push({ x0: here[i], x1: here[i + 1], y0: b.y0 - 3, y1: b.y1 + 3, rowspan: 1 });
        }
        return cells;
      });
      // ô gộp hàng: không có đường kẻ ngang ở đáy ô → nối xuống ô cùng khoảng x ở dải dưới
      for (let r = 0; r < rows.length - 1; r++) {
        rows[r].forEach(c => {
          if (c.merged) return;
          let rr = r, cur = c;
          while (rr + 1 < rows.length) {
            const yLine = ys[rr + 1], inner0 = cur.x0 + 6, inner1 = cur.x1 - 6;
            if (inner1 <= inner0 || hCover(bin, w, yLine, inner0, inner1) >= 0.6) break;
            const below = rows[rr + 1].find(d => !d.merged && Math.abs(d.x0 - c.x0) <= 8 && Math.abs(d.x1 - c.x1) <= 8);
            if (!below) break;
            below.merged = true; c.y1 = below.y1; c.rowspan++; rr++; cur = below;
          }
        });
      }
      const clean = rows.map(cells => cells.filter(c => !c.merged));
      // dải không có đường kẻ dọc (khoảng chữ giữa hai bảng liền nhau) → tách thành bảng riêng
      let cur = [];
      const flush = () => {
        const cells = cur.flat();
        if (cells.length >= 2) tables.push({ x0: Math.min(...cells.map(c => c.x0)), x1: Math.max(...cells.map(c => c.x1)),
          y0: Math.min(...cells.map(c => c.y0)), y1: Math.max(...cells.map(c => c.y1)), rows: cur });
        cur = [];
      };
      clean.forEach((cells, r) => { if (!cells.length && !rows[r].length) flush(); else if (cells.length) cur.push(cells); else cur.push([]); });
      flush();
    });
    // hàng rỗng do ô gộp đã nối lên trên → bỏ
    tables.forEach(t => { t.rows = t.rows.filter(r => r.length); });
    // lưới đồ thị (chụp sóng, đặc tính…): rất nhiều cột hoặc ô rất hẹp → không phải bảng số liệu
    const median = a => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const isChart = t => median(t.rows.map(r => r.length)) > 14 || median(t.rows.flat().map(c => c.x1 - c.x0)) < 0.03 * w;
    return tables.filter(t => !isChart(t)).sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  }

  // Bỏ phiếu giữa nhiều lần đọc một ô số: [{ text, conf }] → chuỗi số. Chọn dãy chữ số nhiều phiếu nhất (hòa → tổng độ tin cậy);
  // dấu thập phân lấy theo lần đọc có dấu (OCR hay làm mất dấu phẩy nhỏ). Không có lần đọc nào ra số → ''.
  function voteNumber(cands) {
    const norm = t => String(t || '').replace(/\s+/g, '').replace(/[^\d,.\-]/g, '').replace(/\./g, ',').replace(/^,+|,+$/g, '');
    const list = (cands || []).map(c => ({ t: norm(c.text), conf: Number(c.conf) || 0 })).filter(c => /\d/.test(c.t));
    if (!list.length) return '';
    const key = t => t.replace(/[^\d-]/g, '');
    const score = new Map();
    list.forEach(c => { const k = key(c.t), s = score.get(k) || { n: 0, conf: 0 }; s.n++; s.conf += c.conf; score.set(k, s); });
    const best = [...score.entries()].sort((a, b) => b[1].n - a[1].n || b[1].conf - a[1].conf)[0][0];
    const same = list.filter(c => key(c.t) === best);
    const withSep = same.filter(c => c.t.includes(','));
    if (!withSep.length) return best;
    const fmt = new Map();
    withSep.forEach(c => fmt.set(c.t, (fmt.get(c.t) || 0) + 1 + c.conf / 1000));
    return [...fmt.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  const api = { binarize, horizontalLines, detectTables, voteNumber };
  if (typeof window !== 'undefined') window.OcrGrid = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
