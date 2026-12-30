// Trang từ kết quả OCR MinerU (MineruPages.toPages) → khối đoạn / bảng như .docx (ReportBlocks.blocksOf) hoặc dòng chữ có toạ độ,
// cho bộ đọc BBTN cũ của TI, TU, MC, DCL, CSV, KH, KK. MinerU đã tách sẵn ô bảng nên không dựng lại bảng từ toạ độ chữ.
//   is(pages)      trang lấy từ MinerU?
//   blocks(pages, title)  → [{ type: 'p', text } | { type: 'table', rows: [[ô]], page }]; phần trước "KẾT QUẢ THÍ NGHIỆM" gộp thành một bảng (trang 1)
//   lines(pages, title)   → [{ page, y, chunks: [{ t, x0, x1, cx }], text }]; ô gộp dọc đặt ở giữa ô
//   repair(s)      trả dấu tiếng Việt cho nhãn bảng / đề mục OCR sai dấu ("SẾT VAN" → "SÉT VAN"); không đổi chữ cái, chữ số
// Hàm thuần, không truy cập trình duyệt.
(function () {
  'use strict';

  const str = x => String(x ?? '').replace(/\s+/g, ' ').trim();

  // ---------------------------------------------------------------- dấu tiếng Việt
  // bỏ dấu từng ký tự, giữ nguyên độ dài chuỗi (vị trí trong chuỗi bỏ dấu = vị trí trong chuỗi gốc)
  const fold1 = c => { const b = c.normalize('NFD')[0]; return b === 'đ' || b === 'Đ' ? 'd' : b.toLowerCase().length === 1 ? b.toLowerCase() : c; };
  const fold = s => Array.from(s, fold1).join('');
  // nhãn mà các bộ đọc dò theo chữ có dấu (đề mục, tên hàng, tên cột, kết quả)
  const PHRASES = `biên bản kiểm định và thí nghiệm|biên bản thí nghiệm|kết quả kiểm định|kết quả thí nghiệm|kết quả|thí nghiệm|kiểm định|chống sét van|chống sét|dao cách ly|máy cắt|kháng khô|kháng dầu|biến dòng điện|biến dòng|biến điện áp|kiểu cảm ứng
tên dự án|tên trạm|vị trí lắp đặt|hãng sản xuất|số chế tạo|năm sản xuất|kiểu loại|kiểu truyền động|điện áp định mức|điện áp vận hành|dòng định mức|dòng phóng|dòng cắt ngắn mạch|công suất|tổ đấu dây|lý do kiểm định|lý do thí nghiệm|lý do|ngày kiểm định|ngày thí nghiệm|điều kiện môi trường|độ ẩm|các hạng mục|hạng mục|đánh giá|ghi chú|kết luận|không đạt|số biên bản|thiết bị thí nghiệm|người thực hiện|đội trưởng|tổ trưởng|giám đốc
kiểm tra bên ngoài|kiểm tra sơ bộ|kiểm tra sự hoạt động|cơ khí|đo điện trở cách điện|điện trở cách điện|điện trở một chiều|điện trở 1 chiều|điện trở tiếp xúc|đo điện trở|điện trở|đo trở kháng|trở kháng|điện cảm|điện dung|hệ số tổn hao điện môi|hệ số tổn hao|tổn hao công suất|tổn hao áp lực|trị số|các cuộn dây|cuộn dây|các sứ|quy đổi về|loại sứ
đo dòng rò tổng|dòng rò tổng|dòng rò|khởi đầu|thành phần điện trở|sóng hài|đồng hồ|bộ đếm|thiết bị đếm sét|trước khi|sau khi|đo điện áp|điện áp tham chiếu|dòng điện tham chiếu|dòng điện|cách đo|điện áp đặt khi đo|điện áp đo|điện áp thử|điện áp|thời gian thử|đo thời gian|thời gian|nhiệt độ điểm sương|nhiệt độ
phần đế|phần tử|toàn bộ|tầng dưới|tầng trên|cả chống|phần dẫn điện sơ cấp|sơ cấp|thứ cấp|mạch điều khiển|động cơ tích năng|động cơ|đối tượng đo|đối tượng|sơ đồ đo|sơ đồ|hàng kẹp|tiếp điểm chính|loại tiếp điểm phụ|tiếp điểm phụ|tiếp điểm áp lực khí cấp|tiếp điểm|dao tiếp địa|dao tiếp đất|lưỡi chính|liên động|thao tác đóng mở bằng tay|thao tác đóng bằng điện|thao tác cắt bằng điện|thao tác|bằng tay|bằng điện
giữa các tiếp điểm|giữa các pha|cuộn đóng|cuộn cắt|đo điện trở 1 chiều cuộn đóng|đo điện trở một chiều cuộn đóng|bộ truyền động chung|bộ truyền động|hai trụ|dòng tích năng|vận hành|độ không đồng thời|chu trình|ngừng tiếp xúc|tham gia của điện trở đóng trước|điện trở đóng trước|kiểm tra khí|áp lực khí|độ ẩm khí|độ tinh khiết|thành phần|đo điện dung tụ phân áp|tụ phân áp|điện áp xoay chiều tăng cao|xoay chiều|đặc tính áp lực|nạp áp lực|thủy lực|khí nén
đặc tính từ hoá|kiểm tra ký hiệu đầu cực|ký hiệu cực tính|ký hiệu|cực tính|tỷ số biến|tỷ số đo|tỷ số|sai số|điện thế xoay chiều|đầu phân dòng|đầu phân|thử nghiệm cách điện vòng dây|tiếp điểm/1 pha|có 1 tiếp|có 2 tiếp|có 4 tiếp
lõi từ|gông từ|hàm lượng ẩm|kiểm tra biến dòng chân sứ|cuộn nhị thứ|trung tính|định kỳ|sau lắp đặt|đột xuất|bình thường|nguồn thí nghiệm`
    .split(/[|\n]/).map(p => p.normalize('NFC').trim()).filter(Boolean).sort((a, b) => b.length - a.length).map(p => ({ p, f: fold(p) }));
  const BY = {};
  PHRASES.forEach(x => { (BY[x.f[0]] = BY[x.f[0]] || []).push(x); });
  const LETTER = /\p{L}/u;
  // nhãn một tiếng dễ trùng tên riêng ("Đồng Nai", "Võ"): chỉ sửa khi là toàn bộ nội dung ô
  const WHOLE = { dat: 'Đạt', dong: 'Đóng', cat: 'Cắt', mo: 'Mở' };

  function repair(s) {
    const src = Array.from(String(s ?? '').normalize('NFC').replace(/(^|[^\p{L}])(tg)[ôõöóòσ](?!\p{L})/giu, '$1$2δ'));
    const f = src.map(fold1), text = f.join('');
    if (text.length !== src.length) return src.join('');
    if (Object.prototype.hasOwnProperty.call(WHOLE, text)) return WHOLE[text];
    let i = 0;
    while (i < src.length) {
      const hit = (i === 0 || !LETTER.test(src[i - 1])) && (BY[f[i]] || []).find(x => text.startsWith(x.f, i) && !LETTER.test(src[i + x.f.length] || ''));
      if (!hit) { i++; continue; }
      Array.from(hit.p).forEach((c, k) => { const o = src[i + k]; src[i + k] = o !== o.toLowerCase() ? c.toUpperCase() : c; });
      i += hit.f.length;
    }
    return src.join('');
  }

  // ---------------------------------------------------------------- trang → phần tử theo thứ tự đọc
  const is = pages => !!(pages && pages.length && pages.every(p => p && p.mineru));
  const RESULTS = /^(?:KẾT\s+QUẢ\s+(?:KIỂM\s+ĐỊNH,?\s*)?(?:VÀ\s+)?THÍ\s+NGHIỆM|\(?TESTING\s+RESULTS)/i;
  const EDGE = 80; // 8 % chiều cao trang: vùng đầu / chân trang

  function items(pages) {
    const seen = {};
    pages.forEach(p => new Set(p.lines.map(l => str(l.text))).forEach(t => { seen[t] = (seen[t] || 0) + 1; }));
    const junk = (l, p) => {
      const t = str(l.text), edge = l.y0 < EDGE || l.y1 > p.pageHeight - EDGE;
      return !t || /^(Trang|Page)\s*\d+\s*(\/|of)\s*\d+$/i.test(t) || (edge && (seen[t] > 1 || /\/\s*BM\.?\s*\d+|^S[ốôó]\s*biên\s*b[ảáa]n/i.test(t)));
    };
    return pages.flatMap((p, page) => p.lines.filter(l => !junk(l, p)).map(l => ({ page, y0: l.y0, y1: l.y1, x0: l.x0, x1: l.x1, text: repair(str(l.text)) }))
      .concat(p.tables.map(t => ({ page, y0: t.y0, y1: t.y1, table: t })))
      .sort((a, b) => a.y0 - b.y0 || (a.x0 || 0) - (b.x0 || 0)));
  }

  // ô kết luận không kẻ đáy: MinerU đọc dính luôn hàng ký tên bên dưới → cắt từ "Khánh Hòa, ngày … tháng …" / "Người thực hiện"
  const SIGN = /(^|\(Conclusion\).*?)\s*(?:\p{Lu}\p{L}*(?:\s\p{Lu}\p{L}*){0,3},\s*ngày\s*\d{1,2}\s*tháng|Người thực hiện|\(Testers\)).*$/u;
  const cellOf = c => repair(str(c.text)).replace(SIGN, '$1');

  // hàng ô như bảng .docx: ô bị ô gộp dọc phía trên che là ô rỗng, ô gộp ngang là một ô
  function rowsOf(table) {
    const open = []; // ô gộp dọc còn hiệu lực { x0, y1 }
    return table.rows.map(row => {
      const y = row[0].y0, cells = row.map(c => ({ x0: c.x0, t: cellOf(c) }));
      open.filter(o => o.y1 > y + 0.01 && !cells.some(c => c.x0 === o.x0)).forEach(o => cells.push({ x0: o.x0, t: '' }));
      row.forEach(c => { if (c.rowspan > 1) open.push({ x0: c.x0, y1: c.y1 }); });
      return cells.sort((a, b) => a.x0 - b.x0).map(c => c.t);
    });
  }

  // MinerU có khi bỏ sót cả vùng tiêu đề + thông tin chung của trang 1: đặt lại tiêu đề của loại đang nhập để vẫn đọc được số liệu
  // (số chế tạo, ngày… thiếu thì bộ đọc nhắc nhập). Thấy tiêu đề biên bản khác thì giữ nguyên để bộ đọc từ chối.
  function withTitle(all, title) {
    const t = title && !all.some(x => x.page === 0 && /BIÊN\s+BẢN\s+(?:KIỂM|THÍ)|TEST\s+REPORT/i.test(x.table ? x.table.rows.flat().map(c => repair(str(c.text))).join(' ') : x.text));
    return t ? [{ page: 0, y0: 0, y1: 0, x0: 0, x1: 0, text: title }].concat(all) : all;
  }

  // bảng thông tin chung không kẻ cột: hai ô cạnh nhau dính thành một ("… (Site): X Số chế tạo (Serial No): Y") → tách tại nhãn sau
  const FIELD = /\s+=?\s*(?=(?:Vị trí lắp đặt|Hãng sản xuất|Số chế tạo|Năm sản xuất|Kiểu loại|Kiểu truyền động|Điện áp định mức|Điện áp vận hành|Dòng định mức|Dòng phóng|Công suất|Cấp chính xác|Tỷ số|Tổ đấu dây|Lý do|Ngày (?:kiểm định|thí nghiệm)|GHI CHÚ|KẾT LUẬN)[^():]{0,30}\([A-Z][^()]*\)\s*:)/;
  const splitFields = row => row.flatMap(t => t.split(FIELD));

  function blocks(pages, title) {
    const all = withTitle(items(pages), title);
    let k = all.findIndex(x => !x.table && RESULTS.test(x.text));
    if (k < 0) k = all.findIndex(x => x.page > 0);
    if (k < 0) k = all.length;
    // hàng trống ngăn ghi chú / kết luận cuối bảng nối với chữ ký bên dưới
    const head = all.slice(0, k).flatMap(x => (x.table ? rowsOf(x.table).map(splitFields).concat([['']]) : [splitFields([x.text])]));
    return [{ type: 'table', rows: head }].concat(all.slice(k).map(x => (x.table ? { type: 'table', rows: rowsOf(x.table), page: x.page } : { type: 'p', text: x.text.replace(/^\d+\.\s+/, '') })));
  }

  function lines(pages, title) {
    const out = [];
    withTitle(items(pages), title).forEach(x => {
      const H = pages[x.page].pageHeight;
      const add = (y, chunks) => out.push({ page: x.page, y: H - y, chunks, text: str(chunks.map(c => c.t).join(' ')) });
      if (!x.table) { add((x.y0 + x.y1) / 2, [{ t: x.text, x0: x.x0, x1: x.x1, cx: (x.x0 + x.x1) / 2 }]); return; }
      const by = new Map();
      x.table.rows.forEach(row => row.forEach(c => {
        const t = cellOf(c);
        if (!t) return;
        const y = Math.round((c.y0 + c.y1) * 5) / 10;
        if (!by.has(y)) by.set(y, []);
        by.get(y).push({ t, x0: c.x0 + 6, x1: c.x1 - 6, cx: (c.x0 + c.x1) / 2 });
      }));
      [...by.entries()].sort((a, b) => a[0] - b[0]).forEach(([y, ch]) => add(y, ch.sort((a, b) => a.x0 - b.x0)));
    });
    return out;
  }

  window.MineruBlocks = { is, blocks, lines, repair };
})();
