// Mã QR thiết bị: đường dẫn ?tb=<id thiết bị> (id CSDL, không đổi khi sửa tên / số chế tạo / chuyển ngăn), tem 3 × 3 cm,
// tóm tắt tình trạng kỹ thuật theo lần thí nghiệm gần nhất. Hàm thuần (vẽ QR dùng thư viện js/vendor/qrcode.js).
(function () {
  'use strict';
  const PARAM = 'tb';
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  /** Đường dẫn ghi vào mã QR: địa chỉ trang đang mở (bỏ tham số, #) + ?tb=<id>
   * @param {string} base vd location.origin + location.pathname @param {string} id */
  function urlFor(base, id) {
    const b = String(base || '').replace(/[?#].*$/, '');
    return `${b}?${PARAM}=${encodeURIComponent(String(id))}`;
  }

  /** Id thiết bị trong chuỗi tham số (location.search); không hợp lệ → '' @param {string} search */
  function parseId(search) {
    const m = new RegExp(`[?&]${PARAM}=([^&#]*)`).exec(String(search || ''));
    const id = m ? decodeURIComponent(m[1]).trim() : '';
    return UUID.test(id) ? id.toLowerCase() : '';
  }

  /** Mã ngắn in trên tem (8 ký tự đầu của id) — tra tay khi tem mờ @param {string} id */
  const shortCode = id => String(id || '').slice(0, 8).toUpperCase();

  const isTemp = s => /^TAM-/i.test(String(s || '').trim());
  /** Dòng chữ trên tem: tên thiết bị, trạm · ngăn (where; tem chia dòng sub / bay), số chế tạo (bỏ số tạm), mã ngắn
   * @param {{ id: string, name?: string, class_code?: string, serial_no?: string, phase?: string, substation_name?: string, bay_code?: string }} e */
  function labelLines(e) {
    const name = String(e.name || '').trim() || [e.class_code, e.bay_code].filter(Boolean).join(' ');
    const ph = e.phase && !new RegExp(`pha\\s*${e.phase}`, 'i').test(name) ? ` · pha ${e.phase}` : '';
    return {
      name: name + ph,
      where: [e.substation_name, e.bay_code && `ngăn ${e.bay_code}`].filter(Boolean).join(' · '),
      sub: String(e.substation_name || '').trim(),
      bay: e.bay_code ? `ngăn ${e.bay_code}` : '',
      serial: isTemp(e.serial_no) ? '' : String(e.serial_no || '').trim(),
      code: shortCode(e.id),
    };
  }

  /** Thiết bị cần in tem: thiết bị chính (không phải sứ / BCT phụ thuộc), chưa tháo, sắp theo trạm → ngăn → tên
   * @template {{ parent_id?: string|null, removed_on?: string|null, substation_name?: string, bay_code?: string, name?: string, serial_no?: string }} T @param {T[]} eqs @returns {T[]} */
  function labelTargets(eqs) {
    const k = e => [e.substation_name || '', e.bay_code || '', e.name || '', e.serial_no || ''].join('\u0001');
    return (eqs || []).filter(e => !e.parent_id && !e.removed_on).slice().sort((a, b) => k(a).localeCompare(k(b), 'vi', { numeric: true }));
  }

  /** Tình trạng kỹ thuật hiện tại theo lần thí nghiệm gần nhất (bỏ xuất xưởng, bản bị thay thế)
   * @param {{ id: string, test_date: string, kind: string, status: string, reason?: string }[]} sessions
   * @param {{ status: string }[]|null} findings kết luận của lần gần nhất (null: chưa tải)
   * @returns {{ tone: 'pass'|'warn'|'fail'|'none', text: string, session: any, counts: { fail: number, warn: number } }} */
  function statusOf(sessions, findings) {
    const list = (sessions || []).filter(s => s.kind !== 'FAT' && s.status !== 'superseded')
      .slice().sort((a, b) => String(b.test_date).localeCompare(String(a.test_date)));
    const last = list[0] || null;
    const counts = { fail: 0, warn: 0 };
    (findings || []).forEach(f => { if (f.status === 'fail') counts.fail++; else if (f.status === 'warn') counts.warn++; });
    if (!last) return { tone: 'none', text: 'Chưa có lần thí nghiệm nào trong CSDL', session: null, counts };
    if (!findings || !findings.length) return { tone: 'none', text: 'Chưa có kết quả đánh giá', session: last, counts };
    if (counts.fail) return { tone: 'fail', text: `Không đạt — ${counts.fail} hạng mục`, session: last, counts };
    if (counts.warn) return { tone: 'warn', text: `Cần xem xét — ${counts.warn} hạng mục`, session: last, counts };
    return { tone: 'pass', text: 'Đạt', session: last, counts };
  }

  /** Mã QR dạng SVG (vuông, ô đen trên nền trắng, viền 2 ô) — mức sửa lỗi M
   * @param {string} text @param {{ ecc?: 'L'|'M'|'Q'|'H', label?: string }} [o] */
  function qrSvg(text, o = {}) {
    const lib = /** @type {any} */ (window).qrcode;
    if (!lib) throw new Error('Thiếu thư viện tạo mã QR (js/vendor/qrcode.js)');
    const q = lib(0, o.ecc || 'M');
    q.addData(String(text), 'Byte');
    q.make();
    const n = q.getModuleCount(), pad = 2, size = n + pad * 2;
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + pad} ${r + pad}h1v1h-1z`;
    }
    const lbl = o.label ? ` role="img" aria-label="${String(o.label).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]))}"` : ' aria-hidden="true"';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"${lbl}><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }

  /** Bố cục tờ A4 dán tem 3 × 3 cm: lề 13,5 mm (trên dưới) / 15 mm (trái phải) → 6 cột × 9 hàng = 54 tem */
  const SHEET = { cols: 6, rows: 9, cellMm: 30, marginXmm: 15, marginYmm: 13.5 };
  /** Chia danh sách tem thành các tờ A4 @template T @param {T[]} items @returns {T[][]} */
  function pages(items) {
    const per = SHEET.cols * SHEET.rows, out = [];
    for (let i = 0; i < (items || []).length; i += per) out.push(items.slice(i, i + per));
    return out;
  }

  window.EquipLabel = { PARAM, urlFor, parseId, shortCode, labelLines, labelTargets, statusOf, qrSvg, SHEET, pages };
})();
