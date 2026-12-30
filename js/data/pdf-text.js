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

  // File PDF có lớp chữ → mảng trang, mỗi trang là mảng { str, x, y, w }.
  async function extract(file) {
    const pages = await readTextPages(file);
    if (!pages.some(p => p.length)) throw new Error(`${file.name}: PDF không có lớp chữ (có thể là ảnh quét)`);
    return pages;
  }

  // OCR từng trang chưa có lớp chữ; PDF.js dựng ảnh, Tesseract.js nhận dạng ngay trên trình duyệt.
  // opts.force: OCR lại mọi trang, bỏ lớp chữ có sẵn (bản scan đã OCR bằng phần mềm khác, mất dấu / sai ký tự)
  async function extractWithOcr(file, onProgress, opts) {
    const force = !!(opts && opts.force);
    const pages = await readTextPages(file);
    const missing = pages.map((page, index) => page.length && !force ? -1 : index).filter(index => index >= 0);
    if (!missing.length) return { pages, ocrPages: 0, confidence: null };

    if (onProgress) onProgress({ status: 'Đang tải OCR', page: 0, total: missing.length, progress: 0 });
    const lib = await withTimeout(loadOcrLib(), 60000, 'Không tải được thư viện OCR trong 60 giây; kiểm tra kết nối mạng rồi thử lại.');
    const data = new Uint8Array(await file.arrayBuffer());
    const pdf = await window.pdfjsLib.getDocument({ data, isEvalSupported: false }).promise;
    let worker = null, completed = 0;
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
        const viewport = page.getViewport({ scale: 2.2 });
        const canvas = document.createElement('canvas');
        try {
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          const context = canvas.getContext('2d', { willReadFrequently: true });
          if (!context) throw new Error('Trình duyệt không hỗ trợ dựng trang PDF để OCR.');
          await page.render({ canvasContext: context, viewport }).promise;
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
      try { if (worker) await worker.terminate(); }
      finally { await pdf.destroy(); }
    }
    const confidence = confidences.length ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length : null;
    return { pages, ocrPages: missing.length, confidence };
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

  window.PdfText = { extract, extractWithOcr, cropRegions, renderPages, pageCount };
})();
