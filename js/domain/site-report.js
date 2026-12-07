// @ts-check
// Báo cáo đánh giá tại hiện trường (C105, bước 8): dựng nội dung báo cáo thành danh sách khối (đoạn, bảng, khung ký) dùng chung
// cho xem trước trên trang và xuất .docx (DocxTemplate.prependSection). Hàm thuần: không tự đánh giá lại — trạng thái lấy từ kết quả
// đánh giá (res.sec, res.findings); tách dòng theo tiêu chuẩn / xu hướng như bước 6 và 7 (FindingKind).
// Bố cục: 1 Thiết bị & lần thí nghiệm · 2 Điều kiện so sánh · 3 Theo tiêu chuẩn · 4 Xu hướng · 5 Kết luận & kiến nghị ·
// 6 Tài liệu đính kèm · khung ký (người duyệt bên trái, người lập bên phải). BBTN nối sau làm phụ lục.
(function () {
  'use strict';

  /**
   * @typedef {{ sec?: string, item?: string, loc?: string, meas?: string, conv?: string, ref?: string, dev?: string, limit?: string,
   *   status?: string, basis?: string, note?: string, trend?: boolean, trendFail?: boolean }} Finding
   * @typedef {{ id: string, no: string | number, title: string, status?: string | null, text?: string, skipped?: boolean }} Section
   * @typedef {{ date?: string, kind?: string }} PastSession
   * @typedef {Object} SiteReportInput
   * @property {string} device                tên loại thiết bị (vd Máy biến áp)
   * @property {Record<string, string>} meta  site, project, serial, type, manuf, year, power, voltage, vector, date, reason, ambT, hum
   * @property {Section[]} sections
   * @property {Finding[]} findings
   * @property {{ noFactory: boolean, factoryAvail: boolean, factoryName?: string, sessions: PastSession[] }} conditions
   * @property {string} conclusion
   * @property {string} [recommend]
   * @property {string} [preparer]
   * @property {string} [approver]
   * @property {string} [bbtnName]            tên file BBTN đính kèm
   * @property {string[]} [attachments]       tài liệu khác đính kèm (vd báo cáo SFRA, phụ lục chụp sóng)
   * @property {string} [criteriaNote]        bộ tiêu chí đơn vị khác QĐ 1901
   * @typedef {{ type: 'p', text: string, bold?: boolean, italic?: boolean, size?: number, align?: string, after?: number, keepNext?: boolean }
   *   | { type: 'table', head: string[], rows: string[][], widths: number[], size?: number, left?: number[] }
   *   | { type: 'sign', left: { title: string, name: string }, right: { title: string, name: string, place?: string } }} Block
   */

  const ST = /** @type {Record<string, string>} */ ({ pass: 'Đạt', warn: 'Cần xem xét', fail: 'Không đạt', missing: 'Thiếu dữ liệu', info: 'Tham khảo' });
  const KIND = /** @type {Record<string, string>} */ ({ FAT: 'Xuất xưởng', SAT: 'Sau lắp đặt', PERIODIC: 'Định kỳ', AFTER_REPAIR: 'Sau sửa chữa', ABNORMAL: 'Bất thường', SPARE: 'Dự phòng' });
  const RANK = /** @type {Record<string, number>} */ ({ fail: 0, warn: 1, missing: 2, pass: 3, info: 4 });
  const W = 9600; // bề rộng bảng (twip, ~17 cm)
  const s = (/** @type {unknown} */ x) => String(x ?? '').trim();
  const vn = (/** @type {string} */ d) => { const m = s(d).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : s(d); };
  const isTrend = (/** @type {Finding} */ f) => !!f.trend;
  const h = (/** @type {string} */ text) => /** @type {Block} */ ({ type: 'p', text, bold: true, size: 12, keepNext: true, after: 60 });
  const p = (/** @type {string} */ text, o = {}) => /** @type {Block} */ (Object.assign({ type: 'p', text }, o));

  /** Ngày ký "…, ngày dd tháng mm năm yyyy" từ ngày thí nghiệm (dd/mm/yyyy hoặc yyyy-mm-dd) */
  function signDate(/** @type {string} */ date) {
    const d = vn(date).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return d ? `ngày ${d[1].padStart(2, '0')} tháng ${d[2].padStart(2, '0')} năm ${d[3]}` : 'ngày … tháng … năm …';
  }

  /** Câu điều kiện so sánh (mục 2) @param {SiteReportInput['conditions']} c @returns {string[]} */
  function conditionLines(c) {
    const out = [];
    if (c.noFactory) out.push(c.factoryAvail ? 'Số liệu xuất xưởng: có nhưng biên bản chọn “Chưa có số liệu xuất xưởng” — không so sánh với xuất xưởng.' : 'Số liệu xuất xưởng: chưa có — giá trị khởi đầu lấy theo lần sau lắp đặt / lần sớm nhất trong CSDL.');
    else out.push(c.factoryAvail ? `Số liệu xuất xưởng: có${c.factoryName ? ` (${c.factoryName})` : ''} — so sánh với số liệu xuất xưởng.` : 'Số liệu xuất xưởng: chưa có của thiết bị này.');
    const ss = c.sessions || [];
    if (!ss.length) out.push('Lịch sử thí nghiệm: chưa có lần thí nghiệm trước trong CSDL — xu hướng chỉ so được với xuất xưởng (nếu có).');
    else {
      out.push(`Lịch sử thí nghiệm: ${ss.length} lần trước — ${ss.map(x => `${KIND[s(x.kind)] || 'Lần đo'} ${vn(s(x.date))}`).join('; ')}.`);
      out.push('Mốc khởi đầu: lần sau sửa chữa được chọn → xuất xưởng → sau lắp đặt → lần sớm nhất. Giá trị so sánh quy đổi như khi lưu CSDL (R cách điện, tgδ về 20 °C; R một chiều về 75 °C).');
    }
    return out;
  }

  /** @param {SiteReportInput} x @returns {{ title: string, blocks: Block[] }} */
  function build(x) {
    const m = x.meta || {};
    const secs = x.sections || [];
    const secTitle = (/** @type {string | undefined} */ id) => { const t = secs.find(q => q.id === id); return t ? `${t.no}. ${t.title}` : s(id); };
    const std = (x.findings || []).filter(f => !isTrend(f));
    const trend = (x.findings || []).filter(isTrend);
    const byRank = (/** @type {Finding} */ a, /** @type {Finding} */ b) => (RANK[s(a.status)] ?? 9) - (RANK[s(b.status)] ?? 9);
    const title = 'BÁO CÁO ĐÁNH GIÁ KẾT QUẢ THÍ NGHIỆM TẠI HIỆN TRƯỜNG';
    /** @type {Block[]} */
    const b = [];
    b.push(p(title, { bold: true, size: 14, align: 'center', after: 40 }));
    b.push(p(`${x.device || 'Thiết bị'}${m.serial ? ` · S/N ${s(m.serial)}` : ''}${m.site ? ` · ${s(m.site)}` : ''}`, { align: 'center', italic: true, after: 200 }));

    // 1. Thiết bị và lần thí nghiệm
    b.push(h('1. Thông tin thiết bị và lần thí nghiệm'));
    const info = [['Trạm / ngăn lộ', m.site], ['Công trình', m.project], ['Số chế tạo', m.serial], ['Kiểu / nhà chế tạo', [m.type, m.manuf].map(s).filter(Boolean).join(' · ')],
      ['Năm sản xuất', m.year], ['Công suất', m.power], ['Điện áp', m.voltage], ['Tổ đấu dây', m.vector], ['Lý do thí nghiệm', m.reason], ['Ngày thí nghiệm', vn(s(m.date))],
      ['Nhiệt độ / độ ẩm môi trường', [s(m.ambT) && `${s(m.ambT)} °C`, s(m.hum) && `${s(m.hum)} %`].filter(Boolean).join(' · ')]]
      .filter(r => s(r[1])).map(r => [String(r[0]), s(r[1])]);
    b.push({ type: 'table', head: ['Thông tin', 'Nội dung'], rows: info, widths: [3200, W - 3200], left: [0, 1] });

    // 2. Điều kiện so sánh
    b.push(h('2. Điều kiện so sánh'));
    conditionLines(x.conditions || { noFactory: false, factoryAvail: false, sessions: [] }).forEach(t => b.push(p(`– ${t}`)));
    if (s(x.criteriaNote)) b.push(p(`– ${s(x.criteriaNote)}`));

    // 3. Theo tiêu chuẩn
    b.push(h('3. Đánh giá theo tiêu chuẩn'));
    b.push({ type: 'table', head: ['STT', 'Hạng mục', 'Kết quả hạng mục', 'Đạt / xem xét / không đạt / thiếu'], widths: [700, 4700, 1900, W - 7300], left: [1],
      rows: secs.map(q => {
        const c = { pass: 0, warn: 0, fail: 0, missing: 0 };
        std.filter(f => f.sec === q.id).forEach(f => { const k = /** @type {keyof c} */ (s(f.status)); if (k in c) c[k]++; });
        return [s(q.no), s(q.title), q.skipped ? 'Không thực hiện' : (s(q.text) || (q.status ? ST[q.status] || '' : 'Chưa thí nghiệm')), q.skipped ? '—' : `${c.pass} / ${c.warn} / ${c.fail} / ${c.missing}`];
      }) });
    const bad = std.filter(f => f.status === 'fail' || f.status === 'warn').sort(byRank);
    if (bad.length) {
      b.push(p(`Các chỉ tiêu không đạt / cần xem xét (${bad.length}):`, { bold: true, keepNext: true }));
      b.push({ type: 'table', head: ['Hạng mục', 'Nội dung · vị trí', 'Giá trị đo', 'Giới hạn', 'Đánh giá', 'Căn cứ'], widths: [1700, 2500, 1300, 1500, 1100, W - 8100], left: [0, 1, 5], size: 9,
        rows: bad.map(f => [secTitle(f.sec), [f.item, f.loc].map(s).filter(Boolean).join(' · '), s(f.conv) || s(f.meas), s(f.limit), ST[s(f.status)] || s(f.status), s(f.basis)]) });
    } else b.push(p(std.length ? 'Không có chỉ tiêu không đạt hoặc cần xem xét theo tiêu chuẩn.' : 'Chưa có số liệu đánh giá theo tiêu chuẩn.', { italic: true }));

    // 4. Xu hướng
    b.push(h('4. Đánh giá xu hướng'));
    if (trend.length) {
      const nb = trend.filter(f => f.trendFail).length;
      b.push(p(`${trend.length} chỉ tiêu so với giá trị khởi đầu / lần trước; ${nb ? `${nb} vượt ngưỡng xu hướng` : 'không có chỉ tiêu vượt ngưỡng'}.`, { keepNext: true }));
      b.push({ type: 'table', head: ['Nội dung · vị trí', 'Lần này', 'Mốc so sánh', 'Thay đổi', 'Ngưỡng', 'Đánh giá'], widths: [3000, 1300, 1500, 1200, 1500, W - 8500], left: [0], size: 9,
        rows: trend.slice().sort(byRank).map(f => [[f.item, f.loc].map(s).filter(Boolean).join(' · '), s(f.conv) || s(f.meas), s(f.ref), s(f.dev), s(f.limit), ST[s(f.status)] || s(f.status)]) });
    } else b.push(p('Chưa có chỉ tiêu xu hướng (cần lịch sử thí nghiệm của thiết bị trong CSDL).', { italic: true }));

    // 5. Kết luận và kiến nghị
    b.push(h('5. Kết luận và kiến nghị'));
    b.push(p(s(x.conclusion) || '(chưa có kết luận)'));
    if (s(x.recommend)) b.push(p(`Kiến nghị: ${s(x.recommend)}`));
    b.push(p('Kết luận trên tổng hợp kết quả so sánh với tiêu chuẩn và số liệu trước; quyết định đóng điện thuộc người có thẩm quyền (QĐ 1901/QĐ-EVNNPT Điều 3, Điều 9 mục 4).', { italic: true, size: 10 }));

    // 6. Tài liệu đính kèm
    b.push(h('6. Tài liệu đính kèm'));
    const att = [`Phụ lục: Biên bản thí nghiệm${s(x.bbtnName) ? ` (${s(x.bbtnName)})` : ''} — các trang tiếp theo của tài liệu này.`].concat((x.attachments || []).map(s).filter(Boolean));
    att.forEach((t, i) => b.push(p(`${i + 1}. ${t}`)));

    b.push({ type: 'sign', left: { title: 'NGƯỜI DUYỆT', name: s(x.approver) }, right: { title: 'NGƯỜI LẬP', name: s(x.preparer), place: `${s(m.site).split(/[–—,-]/)[0].trim() || '…'}, ${signDate(s(m.date))}` } });
    return { title, blocks: b };
  }

  window.SiteReport = { build, conditionLines, signDate };
})();
