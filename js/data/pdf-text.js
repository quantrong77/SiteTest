// Đọc PDF trong trình duyệt bằng PDF.js — file không gửi đi đâu. PDF scan được render rồi OCR
// bằng Tesseract.js tải theo yêu cầu; PDF và ảnh từng trang không được gửi lên dịch vụ OCR.
(function () {
  'use strict';
  // thư viện tải khi dùng nằm cùng app (public/lib, ghim phiên bản trong tên thư mục): không phụ thuộc CDN ngoài
  const libUrl = p => new URL('lib/' + p, document.baseURI).href;
  const BASE = libUrl('pdfjs-dist@3.11.174/');
  const OCR_SCRIPT = libUrl('tesseract.js@7.0.0/tesseract.min.js');
  const OCR_PATHS = { workerPath: libUrl('tesseract.js@7.0.0/worker.min.js'), corePath: libUrl('tesseract.js-core@7.0.0') };
  let loading = null;
  let ocrLoading = null;

  function loadLib() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (!loading) {
      loading = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = BASE + 'pdf.min.js'; s.async = true;
        s.onload = () => {
          if (!window.pdfjsLib) { loading = null; reject(new Error('Thư viện đọc PDF không khởi động được')); return; }
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.js';
          resolve(window.pdfjsLib);
        };
        s.onerror = () => { loading = null; reject(new Error('Không tải được thư viện đọc PDF (cần kết nối mạng lần đầu)')); };
        document.head.appendChild(s);
      });
    }
    return loading;
  }

  function loadOcrLib() {
    if (window.Tesseract) return Promise.resolve(window.Tesseract);
    if (!ocrLoading) {
      ocrLoading = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = OCR_SCRIPT; s.async = true;
        s.onload = () => {
          if (window.Tesseract) resolve(window.Tesseract);
          else { ocrLoading = null; reject(new Error('Tesseract.js không khởi động được')); }
        };
        s.onerror = () => { ocrLoading = null; reject(new Error('Không tải được Tesseract.js (cần kết nối mạng lần đầu)')); };
        document.head.appendChild(s);
      });
    }
    return ocrLoading;
  }

  function withTimeout(promise, ms, message) {
    let timer;
    return Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); }),
    ]).finally(() => clearTimeout(timer));
  }

  async function readTextPages(file) {
    const lib = await loadLib();
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await lib.getDocument({ data, isEvalSupported: false }).promise;
    const pages = [];
    try {
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const viewport = page.getViewport({ scale: 1 });
        const tc = await page.getTextContent();
        const items = tc.items.filter(it => it.str && it.str.trim())
          .map(it => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width }));
        items.pageWidth = viewport.width;
        items.pageHeight = viewport.height;
        pages.push(items);
      }
    } finally { await pdf.destroy(); }
    return pages;
  }

  async function sha256(file) {
    if (!window.crypto || !window.crypto.subtle) throw new Error('trình duyệt không kiểm tra được mã băm (cần mở app qua https hoặc localhost).');
    const h = await window.crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, '0')).join('');
  }
  // Tệp <tên>.mineru.json (tools/ocr-mineru.ps1) đi kèm PDF → { pages, engine }; ném lỗi khi tệp hỏng hoặc của PDF khác
  async function readSidecar(pdf, file) {
    const d = window.MineruPages.open(await file.text());
    if (await sha256(pdf) !== d.sha256) throw new Error('kết quả OCR của một file PDF khác (mã băm không khớp). Chạy lại tools/ocr-mineru.ps1 cho PDF này.');
    return { pages: window.MineruPages.toPages(d.middle), engine: 'mineru-' + (d.tier || 'standard') };
  }

  // File PDF có lớp chữ → mảng trang, mỗi trang là mảng { str, x, y, w }.
  async function extract(file) {
    const pages = await readTextPages(file);
    if (!pages.some(p => p.length)) throw new Error(`${file.name}: PDF không có lớp chữ (có thể là ảnh quét)`);
    return pages;
  }

  // Lớp chữ do máy scan tự OCR bằng tiếng Anh: tiếng Việt mất dấu ("DiQn trd c6ch diQn") → không dùng được, OCR lại.
  // Trang có nhiều chữ cái mà gần như không có chữ có dấu tiếng Việt → lớp chữ hỏng (BBTN luôn có tiếng Việt có dấu).
  const VI_MARK = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/giu;
  function poorTextLayer(items) {
    const s = items.map(i => i.str).join(' ').normalize('NFC');
    const letters = (s.match(/\p{L}/gu) || []).length;
    if (letters < 150) return false;
    return (s.match(VI_MARK) || []).length / letters < 0.02;
  }

  // Chữ trong ô bảng sau OCR: bỏ vạch đứng / gạch còn sót của đường kẻ, gộp dòng
  const cleanCell = t => String(t || '').replace(/[|¦‖]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s_—–=~.:,'"`-]+|[\s_—–=~:'"`-]+$/g, '').trim();

  // Trang scan có bảng kẻ ô: tách lưới (OcrGrid), OCR từng ô (PSM 6) rồi OCR phần chữ ngoài bảng (che bảng, PSM 3).
  // → { words (như lớp chữ PDF, cho bộ đọc theo vị trí), tables: [{ x0, y0, x1, y1, rows: [[{ x0, x1, y0, y1, rowspan, text, conf }]] }],
  //     lines: [{ text, x0, y0, x1, y1 }] (y tính từ đỉnh trang), confidence } — null khi trang không có bảng
  async function ocrStructured(canvas, worker, digitWorker, onCell) {
    const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d', { willReadFrequently: true });
    const px = ctx.getImageData(0, 0, W, H).data, gray = new Uint8Array(W * H);
    for (let i = 0, j = 0; j < gray.length; i += 4, j++) gray[j] = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000 | 0;
    const tables = window.OcrGrid.detectTables(gray, W, H);
    if (!tables.length) return null;
    const cells = tables.flatMap(t => t.rows.flat());
    const cut = document.createElement('canvas'), cc = cut.getContext('2d', { willReadFrequently: true });
    const confs = [];
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    let n = 0;
    for (const c of cells) {
      n++;
      const ins = 6, sx = c.x0 + ins, sy = c.y0 + ins, w = c.x1 - c.x0 - 2 * ins, h = c.y1 - c.y0 - 2 * ins;
      c.text = '';
      if (w < 8 || h < 8) continue;
      // ô trống (không có mực) → không OCR
      let ink = 0;
      for (let y = sy; y < sy + h && ink < 25; y++) for (let x = sx; x < sx + w; x++) if (gray[y * W + x] < 128) ink++;
      if (ink < 25) continue;
      const k = h < 70 ? 2 : 1.4, pad = 18;
      cut.width = Math.round(w * k) + 2 * pad; cut.height = Math.round(h * k) + 2 * pad;
      cc.fillStyle = '#fff'; cc.fillRect(0, 0, cut.width, cut.height);
      cc.imageSmoothingQuality = 'high';
      cc.drawImage(canvas, sx, sy, w, h, pad, pad, Math.round(w * k), Math.round(h * k));
      const r = await worker.recognize(cut);
      c.text = cleanCell(r.data.text);
      c.conf = r.data.confidence;
      if (c.text && Number.isFinite(c.conf)) confs.push(c.conf);
      if (onCell) onCell(n / cells.length);
    }
    // ô số (trị số đo): đọc lại một dòng, chỉ chữ số và ",.-", ba kiểu ảnh (OCR tiếng Việt phóng 2×; tiếng Anh 1×;
    // tiếng Anh 2× đen trắng) rồi bỏ phiếu theo dãy chữ số — thử trên bảng R một chiều scan: 42/51 → 51/51 ô đúng
    // (kèm sửa dấu phẩy theo cột ở bộ đọc biên bản)
    // ô số chắc chắn: số thuần (cho phép một ký tự giống chữ số O, o, l, I do OCR nhầm); mã có chữ (9A, OT659-9) giữ nguyên
    const looksNumeric = t => {
      const x = t.replace(/[\s'’]/g, '');
      return /^[-+]?[\dOolI]*\d[\dOolI]*([.,][\dOolI]+)?$/.test(x) && (x.match(/[OolI]/g) || []).length <= 1 && x.replace(/\D/g, '').length <= 9;
    };
    // ô ngắn có dấu thập phân nhưng đọc ra chữ (vd "RA,"), không ở hàng tiêu đề, trong cột số (≥ 2 ô khác cùng cột là số)
    const sameCol = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.6 * Math.min(a.x1 - a.x0, b.x1 - b.x0);
    const numeric = [];
    tables.forEach(t => {
      const cs = t.rows.flat();
      t.rows.forEach((row, ri) => row.forEach(c => {
        if (!c.text) return;
        if (looksNumeric(c.text)) { numeric.push(c); return; }
        if (ri > 0 && /[.,]/.test(c.text) && c.text.replace(/\s/g, '').length <= 7
          && cs.filter(d => d !== c && d.text && looksNumeric(d.text) && sameCol(c, d)).length >= 2) numeric.push(c);
      }));
    });
    const crop = (c, k, bin) => {
      const ins = 6, sx = c.x0 + ins, sy = c.y0 + ins, w = c.x1 - c.x0 - 2 * ins, h = c.y1 - c.y0 - 2 * ins, pad = 18;
      cut.width = Math.round(w * k) + 2 * pad; cut.height = Math.round(h * k) + 2 * pad;
      cc.fillStyle = '#fff'; cc.fillRect(0, 0, cut.width, cut.height);
      cc.imageSmoothingQuality = 'high';
      cc.drawImage(canvas, sx, sy, w, h, pad, pad, Math.round(w * k), Math.round(h * k));
      if (bin) {
        const im = cc.getImageData(0, 0, cut.width, cut.height), d = im.data;
        for (let i = 0; i < d.length; i += 4) { const v = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 < bin ? 0 : 255; d[i] = d[i + 1] = d[i + 2] = v; }
        cc.putImageData(im, 0, 0);
      }
      return cut;
    };
    if (numeric.length) {
      const passes = [[worker, 2, 0], [digitWorker || worker, 1, 0], [digitWorker || worker, 2, 160]];
      const reads = new Map(numeric.map(c => [c, [{ text: c.text, conf: (c.conf || 0) / 2 }]]));
      for (const [wk, k, bin] of passes) {
        await wk.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789,.-' });
        for (const c of numeric) {
          const r = await wk.recognize(crop(c, k, bin));
          reads.get(c).push({ text: r.data.text, conf: r.data.confidence });
        }
      }
      await worker.setParameters({ tessedit_char_whitelist: '' });
      numeric.forEach(c => {
        const v = window.OcrGrid.voteNumber(reads.get(c));
        if (v) { c.alt = c.text; c.text = v; c.reads = reads.get(c).map(x => cleanCell(x.text)); }
      });
    }
    // chữ ngoài bảng (tiêu đề mục, nhiệt độ đo…): che vùng bảng rồi OCR cả trang
    await worker.setParameters({ tessedit_pageseg_mode: '3' });
    ctx.fillStyle = '#fff';
    tables.forEach(t => ctx.fillRect(t.x0 - 6, t.y0 - 6, t.x1 - t.x0 + 12, t.y1 - t.y0 + 12));
    const res = await worker.recognize(canvas, {}, { text: true, blocks: true });
    const lines = [];
    (res.data.blocks || []).forEach(b => (b.paragraphs || []).forEach(p => (p.lines || []).forEach(l => {
      const text = String(l.text || '').replace(/\s+/g, ' ').trim();
      if (text && l.bbox) lines.push({ text, x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1, conf: l.confidence });
    })));
    if (Number.isFinite(res.data.confidence)) confs.push(res.data.confidence);
    // từ có vị trí cho bộ đọc theo vị trí (y tính từ đáy trang như lớp chữ PDF)
    const words = [];
    lines.forEach(l => words.push({ str: l.text, x: l.x0, y: H - l.y1, w: l.x1 - l.x0 }));
    cells.forEach(c => { if (c.text) words.push({ str: c.text, x: c.x0 + 6, y: H - c.y1 + 6, w: c.x1 - c.x0 - 12 }); });
    const out = tables.map(t => ({ x0: t.x0, y0: t.y0, x1: t.x1, y1: t.y1,
      rows: t.rows.map(r => r.map(c => ({ x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1, rowspan: c.rowspan, text: c.text, conf: c.conf }))) }));
    return { words, tables: out, lines, confidence: confs.length ? confs.reduce((a, b) => a + b, 0) / confs.length : null };
  }

  // OCR từng trang chưa có lớp chữ (hoặc lớp chữ hỏng); PDF.js dựng ảnh, Tesseract.js nhận dạng ngay trên trình duyệt.
  // opts.force: OCR lại mọi trang, bỏ lớp chữ có sẵn; opts.tables = false: không tách lưới bảng
  // opts.only: chỉ OCR các trang này (số thứ tự từ 0)
  // opts.ready: { pages, engine } đã OCR sẵn ngoài app (readSidecar) — dùng thay Tesseract khi PDF có trang cần OCR
  async function extractWithOcr(file, onProgress, options) {
    const opts = options || {};
    const pages = await readTextPages(file);
    const missing = pages.map((page, index) => ((!opts.only || opts.only.includes(index)) && (!page.length || opts.force || poorTextLayer(page)) ? index : -1)).filter(index => index >= 0);
    const replaced = missing.filter(index => pages[index].length).length;
    if (!missing.length) return { pages, ocrPages: 0, replacedPages: 0, confidence: null };
    if (opts.ready) return { pages: opts.ready.pages, ocrPages: missing.length, replacedPages: replaced, confidence: null, engine: opts.ready.engine };

    if (onProgress) onProgress({ status: 'Đang tải OCR', page: 0, total: missing.length, progress: 0 });
    const lib = await withTimeout(loadOcrLib(), 60000, 'Không tải được thư viện OCR trong 60 giây; kiểm tra kết nối mạng rồi thử lại.');
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await window.pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
    let worker = null, digitWorker = null, completed = 0;
    const confidences = [];
    try {
      const workerPromise = lib.createWorker(['vie', 'eng'], 1, {
        ...OCR_PATHS,
        logger: m => {
          if (!onProgress) return;
          onProgress({ status: m.status || 'Đang nhận dạng', page: completed + 1, total: missing.length, progress: m.progress || 0 });
        },
      });
      try {
        worker = await withTimeout(workerPromise, 120000, 'Tải engine hoặc dữ liệu OCR quá 120 giây; kiểm tra kết nối rồi thử lại.');
      } catch (error) {
        workerPromise.then(lateWorker => lateWorker.terminate()).catch(() => {});
        throw error;
      }
      for (const index of missing) {
        const pageNo = index + 1;
        if (onProgress) onProgress({ status: 'Đang dựng ảnh trang', page: pageNo, total: missing.length, progress: 0 });
        const page = await pdf.getPage(pageNo);
        // trang có bảng kẻ ô: dựng ~200 dpi để tách lưới và OCR từng ô
        const structured = opts.tables !== false && !!window.OcrGrid;
        const viewport = page.getViewport({ scale: structured ? 200 / 72 : 2.2 });
        const canvas = document.createElement('canvas');
        try {
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext('2d', { willReadFrequently: true });
          if (!context) throw new Error('Trình duyệt không hỗ trợ dựng trang PDF để OCR.');
          await page.render({ canvasContext: context, viewport }).promise;
          if (structured && !digitWorker) {
            digitWorker = await withTimeout(lib.createWorker(['eng'], 1, OCR_PATHS), 120000, 'Tải dữ liệu OCR chữ số quá 120 giây; kiểm tra kết nối rồi thử lại.');
          }
          const st = structured ? await ocrStructured(canvas, worker, digitWorker, p => {
            if (onProgress) onProgress({ status: 'Đang đọc bảng', page: completed + 1, total: missing.length, progress: p });
          }) : null;
          if (st) {
            const words = st.words;
            words.pageWidth = canvas.width; words.pageHeight = canvas.height;
            words.tables = st.tables; words.lines = st.lines; words.scanned = true;
            pages[index] = words;
            if (Number.isFinite(st.confidence)) confidences.push(st.confidence);
            completed++;
            if (onProgress) onProgress({ status: 'Đã nhận dạng trang', page: pageNo, total: missing.length, progress: 1 });
            continue;
          }
          await worker.setParameters({ tessedit_pageseg_mode: '3' });
          // Tesseract.js 6+ chỉ trả text mặc định; yêu cầu blocks để lấy lại bbox của từng từ.
          const result = await worker.recognize(canvas, {}, { text: true, blocks: true });
          const words = (result.data.words || []).filter(word => word.text && word.text.trim() && word.bbox)
            .map(word => ({
              str: word.text, x: word.bbox.x0, y: viewport.height - word.bbox.y1,
              w: Math.max(0, word.bbox.x1 - word.bbox.x0),
            }));
          function addBox(box) {
            if (!box || !box.text || !box.text.trim() || !box.bbox) return;
            words.push({
              str: box.text, x: box.bbox.x0, y: viewport.height - box.bbox.y1,
              w: Math.max(0, box.bbox.x1 - box.bbox.x0),
            });
          }
          function visitBlock(node) {
            if (!node) return;
            if (Array.isArray(node)) { node.forEach(visitBlock); return; }
            if (Array.isArray(node.words) && node.words.length) { node.words.forEach(addBox); return; }
            if (Array.isArray(node.lines) && node.lines.length) { node.lines.forEach(visitBlock); return; }
            if (Array.isArray(node.paragraphs) && node.paragraphs.length) { node.paragraphs.forEach(visitBlock); return; }
            addBox(node);
          }
          if (!words.length) visitBlock(result.data.blocks || []);
          if (!words.length) {
            (result.data.lines || []).forEach(line => {
              if (!line.text || !line.text.trim() || !line.bbox) return;
              words.push({
                str: line.text, x: line.bbox.x0, y: viewport.height - line.bbox.y1,
                w: Math.max(0, line.bbox.x1 - line.bbox.x0),
              });
            });
          }
          if (!words.length && String(result.data.text || '').trim()) {
            String(result.data.text).split(/\r?\n/).map(x => x.trim()).filter(Boolean).forEach((line, row) => {
              words.push({ str: line, x: 0, y: viewport.height - (row + 1) * 18, w: viewport.width });
            });
          }
          words.pageWidth = viewport.width;
          words.pageHeight = viewport.height;
          pages[index] = words;
          if (Number.isFinite(result.data.confidence)) confidences.push(result.data.confidence);
        } finally {
          page.cleanup();
          canvas.width = 0; canvas.height = 0;
        }
        completed++;
        if (onProgress) onProgress({ status: 'Đã nhận dạng trang', page: pageNo, total: missing.length, progress: 1 });
      }
    } finally {
      try { if (worker) await worker.terminate(); if (digitWorker) await digitWorker.terminate(); }
      finally { await pdf.destroy(); }
    }
    const confidence = confidences.length ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length : null;
    return { pages, ocrPages: missing.length, replacedPages: replaced, confidence };
  }

  // Cắt vùng trang PDF thành ảnh PNG (hình hướng dẫn từ quy trình bản scan) — xử lý trong trình duyệt.
  // crops: [{ key, page (từ 1), rect: [x0, y0, x1, y1] theo tỉ lệ trang }] → { pages, out: [{ key, blob }] }
  async function cropRegions(file, crops, scale = 2.2) {
    const lib = await withTimeout(loadLib(), 30000, 'Không tải được thư viện đọc PDF trong 30 giây; kiểm tra kết nối mạng.');
    const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const out = [], cache = new Map();
    try {
      for (const c of crops) {
        if (c.page < 1 || c.page > pdf.numPages) continue;
        let canvas = cache.get(c.page);
        if (!canvas) {
          const page = await pdf.getPage(c.page);
          const viewport = page.getViewport({ scale });
          canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          cache.clear(); cache.set(c.page, canvas);
        }
        const [x0, y0, x1, y1] = c.rect;
        const sx = Math.round(x0 * canvas.width), sy = Math.round(y0 * canvas.height);
        const w = Math.round((x1 - x0) * canvas.width), h = Math.round((y1 - y0) * canvas.height);
        const cut = document.createElement('canvas');
        cut.width = w; cut.height = h;
        cut.getContext('2d').drawImage(canvas, sx, sy, w, h, 0, 0, w, h);
        const blob = await new Promise(res => cut.toBlob(res, 'image/png'));
        if (blob) out.push({ key: c.key, blob });
      }
      return { pages: pdf.numPages, out };
    } finally { pdf.destroy(); }
  }

  // Dựng từng trang PDF thành ảnh PNG (phụ lục đính kèm cuối BBTN) — xử lý trong trình duyệt.
  // bytes: ArrayBuffer của file PDF → [{ png: Uint8Array, w, h }]
  async function renderPages(bytes, scale = 1.6) {
    const lib = await withTimeout(loadLib(), 30000, 'Không tải được thư viện đọc PDF trong 30 giây; kiểm tra kết nối mạng.');
    const pdf = await lib.getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false }).promise;
    const out = [];
    try {
      for (let n = 1; n <= pdf.numPages; n++) {
        const page = await pdf.getPage(n);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
        if (blob) out.push({ png: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height });
        page.cleanup(); canvas.width = 0; canvas.height = 0; // trả bộ nhớ ngay (PDF nhiều trang trên điện thoại)
      }
      return out;
    } finally { pdf.destroy(); }
  }
  async function pageCount(bytes) {
    const lib = await withTimeout(loadLib(), 30000, 'Không tải được thư viện đọc PDF trong 30 giây; kiểm tra kết nối mạng.');
    const pdf = await lib.getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false }).promise;
    try { return pdf.numPages; } finally { pdf.destroy(); }
  }

  window.PdfText = { extract, extractWithOcr, readSidecar, cropRegions, renderPages, pageCount, poorTextLayer };
})();
