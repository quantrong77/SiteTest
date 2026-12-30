// Kháng điện khô (KK) — đọc ngược BBTN kháng khô cũ (.docx hoặc PDF, mẫu "BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ" của đơn vị) thành
// biên bản của app để soát và lưu CSDL làm lịch sử / giá trị tham chiếu.
// Mẫu Word đặt bảng cách điện và bảng R một chiều trong khung text box (mc:AlternateContent: Choice + Fallback trùng nhau):
// blocksOf đọc cả bảng trong text box, bỏ bản Fallback. Bảng nhận theo nội dung (không theo thứ tự):
//   "Điện áp đo" → cách điện; "Điện trở 1 chiều" → R một chiều; "Trở kháng" / "Điện cảm" → trở kháng.
// Kết cấu: đề mục cột T1, T1+T2… → kháng trung tính (số tầng theo số cột); Pha A, B, C → kháng hạn dòng. Đề mục cột khác nhãn
// gốc → ghi vào nhãn sửa được (cfg.hdr) để BBTN xuất lại giữ đúng chữ.
//   parse(blocks, fileName) → { state, layout: 'KK', count, warnings } — hàm thuần
(function () {
  'use strict';

  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const str = x => String(x ?? '').replace(/\s+/g, ' ').trim();
  const isNum = s => /^[-+>]?\s*\d+(?:[.,]\d+)?$/.test(str(s));
  const TITLE = /KHÁNG\s+KHÔ|Air\s+core\s+reactor/i;

  // ---------------------------------------------------------------- .docx → khối (kể cả bảng trong text box)
  function blocksOf(tpl) {
    const kids = (el, name) => Array.from(el.childNodes).filter(n => n.nodeType === 1 && n.localName === name);
    const under = (n, top, names) => { for (let x = n.parentNode; x && x !== top; x = x.parentNode) if (names.includes(x.localName)) return true; return false; };
    const textOf = el => Array.from(el.getElementsByTagNameNS(W, 't')).filter(t => !under(t, el, ['txbxContent', 'Fallback'])).map(t => t.textContent).join('');
    const tableOf = tbl => ({ type: 'table', rows: kids(tbl, 'tr').map(tr => kids(tr, 'tc').map(tc => kids(tc, 'p').map(textOf).join('\n'))) });
    const out = [];
    tpl.children.forEach(el => {
      if (el.localName === 'tbl') { out.push(tableOf(el)); return; }
      if (el.localName !== 'p') return;
      out.push({ type: 'p', text: textOf(el) });
      Array.from(el.getElementsByTagNameNS(W, 'tbl')).filter(t => !under(t, el, ['Fallback'])).forEach(t => out.push(tableOf(t)));
    });
    return out;
  }

  // ---------------------------------------------------------------- trang 1
  const NEXT = /\s+(Số chế tạo|Kiểu loại|Điện áp định mức|Trở kháng định mức|Ngày thí nghiệm|Độ ẩm|Năm sản xuất|Dòng định mức|Điện cảm định mức|Hãng sản xuất|Vị trí lắp đặt)\s*\(.*$/i;
  const HEAD = [
    ['meta.project', /\(Project\)\s*:\s*(.*)$/i], ['meta.site', /\(Site\)\s*:\s*(.*)$/i],
    ['meta.manuf', /\(Manufacturer\)\s*:\s*(.*)$/i], ['meta.serial', /\(Serial[^)]*\)\s*:\s*(.*)$/i],
    ['meta.year', /\(Year of manufacture\)\s*:\s*(.*)$/i], ['meta.type', /\(Type\)\s*:\s*(.*)$/i],
    ['meta.current', /\(Rated current\)\s*:\s*(.*)$/i], ['meta.voltage', /\(Rated voltage\)\s*:\s*(.*)$/i],
    ['meta.lr', /\(Rated inductance\)\s*:\s*(.*)$/i], ['meta.zr', /\(Rated impedance\)\s*:\s*(.*)$/i],
    ['meta.reason', /\(Purpose of test\)\s*:\s*(.*)$/i], ['meta.date', /\(Date\)\s*:\s*(.*)$/i],
    ['meta.remark', /\(Remark\)\s*:\s*(.*)$/i], ['meta.conclusion', /\(Conclusion\)\s*:\s*(.*)$/i],
  ];
  function normDate(s) {
    const t = String(s || '');
    let m = t.match(/(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})/);
    if (!m) m = t.match(/ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})/i);
    return m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : '';
  }
  function readHead(rows, v) {
    rows.forEach(row => row.forEach(cell => String(cell).split('\n').forEach(line => {
      const t = str(line);
      const take = s => HEAD.forEach(([k, re]) => { if (v[k]) return; const m = s.match(re); if (m) v[k] = str(m[1].replace(NEXT, '')); });
      take(t);
      const rest = t.match(NEXT);
      if (rest) take(str(rest[0]));
      const tm = t.match(/\(Temp\.?\)\s*=\s*(-?[\d.,]+)/i); if (tm) v['meta.ambT'] = tm[1];
      const hm = t.match(/\(Humidity\)\s*=\s*([\d.,]+)/i); if (hm) v['meta.hum'] = hm[1];
    })));
    // bảng hạng mục: "1. Kiểm tra bên ngoài … ✓ Đạt" → đánh giá bên ngoài
    rows.forEach(row => {
      if (!/^1\.\s*Kiểm tra bên ngoài/i.test(str(row[0]))) return;
      const e = row.slice(1).map(str).find(t => /^(Đạt|Không đạt)$/i.test(t));
      if (e) v['visual.eval'] = /^Không/i.test(e) ? 'Không đạt' : 'Đạt';
    });
    const cut = (k, re) => { if (v[k]) v[k] = str(v[k].replace(re, '')); };
    cut('meta.current', /\s*\(?\s*A\s*\)?\s*$/); cut('meta.voltage', /\s*\(?\s*kV\s*\)?\s*$/i);
    cut('meta.lr', /\s*\(?\s*mH\s*\)?\s*$/i); cut('meta.zr', /\s*\(?\s*(Ω|Ohm)\s*\)?\s*$/i);
    if (v['meta.date']) v['meta.date'] = normDate(v['meta.date']) || v['meta.date'];
    if (v['meta.reason']) v['meta.reason'] = Common.optionOf(v['meta.reason'], KkSchema.REASONS);
  }
  // "SN100-4/...-5/...-6;" → 3 số chế tạo; "..." lấy lại phần đầu của số thứ nhất
  function serials(s) {
    let sn = String(s || '').replace(/[;,.\s]+$/, '').split(/[,;]/).map(str).filter(Boolean);
    if (sn.length === 1) { const sl = sn[0].split('/').map(str).filter(Boolean); if (sl.length === 3) sn = sl; }
    const base = sn[0] && sn[0].includes('-') ? sn[0].slice(0, sn[0].lastIndexOf('-')) : '';
    return sn.map(x => (/^\.{2,}/.test(x) && base ? x.replace(/^\.{2,}\s*-?/, `${base}-`) : x));
  }

  // ---------------------------------------------------------------- đề mục kết quả
  const SECS = [['visual', /^Kiểm tra bên ngoài/i], ['ir', /^Đo điện trở cách điện/i], ['dcr', /^(Đo\s+)?Điện trở một chiều/i], ['imp', /^Đo trở kháng/i],
    ['end', /^THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing instruments/i]];
  const T_OF = /t\s*=\s*([-\d.,]+)\s*[o°º]?\s*C/i;
  const tapLabel = i => Array.from({ length: i + 1 }, (_, j) => `T${j + 1}`).join('+');
  const firstLine = s => str(String(s).split('\n')[0]);

  function parse(blocks, fileName) {
    const v = {}, warnings = [], hdr = {};
    let sec = null, visualNext = false, headDone = false;
    let kind = '', nTaps = 0;
    const put = (k, x) => { x = str(x); if (x && x !== '/' && x !== '-') v[k] = x; };
    const tables = [];
    // PDF: nhãn hàng dài (vd "Điện trở 1 chiều (mΩ)") có khi tách thành đoạn riêng ngay trước hàng số có ô nhãn trống
    const ROW_LBL = /^(Điện trở 1 chiều|Điện trở một chiều|DC resistance|Trở kháng|Impedance|Điện cảm|Inductance)/i;
    let pend = '';

    blocks.forEach(b => {
      if (b.type === 'table') {
        if (!headDone && b.rows.some(r => r.some(c => TITLE.test(c)))) { readHead(b.rows, v); headDone = true; return; }
        tables.push(Object.assign({}, b, { pend }));
        pend = '';
        return;
      }
      const t = str(b.text);
      if (!t) return;
      const hit = SECS.find(([, re]) => re.test(t));
      if (hit) {
        sec = hit[0];
        visualNext = sec === 'visual';
        const tm = t.match(T_OF);
        if (sec === 'ir' && tm) v['ir.t'] = tm[1];
        if (sec === 'dcr' && tm) v['dcr.t'] = tm[1];
        return;
      }
      if (ROW_LBL.test(t)) { pend = t; return; }
      // BBTN do app xuất: nhiệt độ đo ghi ở dòng riêng "Đo ở nhiệt độ: t = 28 oC." ngay sau đề mục
      const tm = /nhiệt độ/i.test(t) && t.match(T_OF);
      if (tm && (sec === 'ir' || sec === 'dcr') && v[`${sec}.t`] === undefined) { v[`${sec}.t`] = tm[1]; return; }
      if (visualNext && sec === 'visual') { v['visual.text'] = t; visualNext = false; }
    });

    // kết cấu theo đề mục cột của bảng R một chiều / trở kháng: "Đối tượng đo | T1 | T1+T2 …" hoặc "| Pha A | Pha B | Pha C"
    const headRow = tb => tb.rows.find(r => /Đối tượng|Tested/i.test(r[0] || ''));
    const isDcr = tb => tb.rows.some(r => /Điện trở 1 chiều|Điện trở một chiều|DC resistance/i.test(r[0] || ''));
    const isImp = tb => tb.rows.some(r => /Trở kháng|Impedance|Điện cảm|Inductance/i.test(r[0] || '')) && !isDcr(tb);
    const isIr = tb => tb.rows.some(r => r.some(c => /Điện áp đo|Test voltage/i.test(c)));
    const ref = tables.find(tb => (isDcr(tb) || isImp(tb)) && headRow(tb));
    const labels = ref ? headRow(ref).slice(1).map(firstLine).filter(Boolean) : [];
    if (labels.length && labels.every(l => /^Pha\s*[ABC]$|^Phase\s*[ABC]$/i.test(l))) kind = 'ki';
    else if (labels.length && labels.some(l => /^T\s*\d/i.test(l))) { kind = 'kt'; nTaps = Math.min(6, labels.length); }
    else kind = /\bKT\s*\d|trung tính/i.test(`${v['meta.site'] || ''} ${fileName || ''}`) ? 'kt' : 'ki';
    if (kind === 'kt' && !nTaps) nTaps = 3;
    const cols = kind === 'ki' ? ['A', 'B', 'C'] : Array.from({ length: nTaps }, (_, i) => `t${i + 1}`);
    if (kind === 'kt') labels.slice(0, nTaps).forEach((l, i) => { if (l.replace(/\s+/g, '') !== tapLabel(i)) hdr[`kk.col.t${i + 1}`] = l; });
    const nums = r => r.slice(1).map(str);

    tables.forEach(tb => {
      if (isIr(tb)) {
        const data = tb.rows.find(r => isNum(r[0]));
        if (!data) return;
        put('kk.ir.main.u', data[0]);
        const vals = data.slice(1).map(str);
        if (kind === 'ki') {
          const filled = vals.filter(Boolean);
          if (filled.length === 3) ['A', 'B', 'C'].forEach((p, i) => put(`kk.ir.main.${p}`, filled[i]));
          else vals.slice(0, 3).forEach((x, i) => put(`kk.ir.main.${['A', 'B', 'C'][i]}`, x));
        } else put('kk.ir.main.r', vals.find(Boolean));
        return;
      }
      let pendUsed = false;
      tb.rows.forEach(r => {
        let lbl = str(r[0]);
        if (!lbl && tb.pend && !pendUsed && r.slice(1).some(isNum)) { lbl = tb.pend; pendUsed = true; }
        const row = /Điện trở 1 chiều|Điện trở một chiều|DC resistance/i.test(lbl) ? 'kk.dcr.r' : /Trở kháng|Impedance/i.test(lbl) ? 'kk.imp.z' : /Điện cảm|Inductance/i.test(lbl) ? 'kk.imp.l' : '';
        if (!row) return;
        nums(r).slice(0, cols.length).forEach((x, i) => put(`${row}.${cols[i]}`, x));
      });
    });

    // số chế tạo: kháng hạn dòng 3 pha ghi chung một ô
    if (kind === 'ki') {
      const sn = serials(v['meta.serial']);
      delete v['meta.serial'];
      ['meta.serial', 'meta.serialB', 'meta.serialC'].forEach((k, i) => { if (sn[i]) v[k] = sn[i]; });
    } else if (v['meta.serial']) v['meta.serial'] = str(v['meta.serial']).replace(/[;,]+$/, '');

    const cfg = { variant: kind, taps: nTaps || 3, hdr };
    const T = EquipmentTypes.get('KK');
    const count = Object.keys(v).filter(k => /^kk\./.test(k) && !/\.u$/.test(k)).length;
    if (!str(v['meta.serial'])) warnings.push('Không đọc được số chế tạo — nhập tay trước khi lưu CSDL');
    if (!Common.isoDate(v['meta.date'])) warnings.push(`Không đọc được ngày thí nghiệm${v['meta.date'] ? ` (“${v['meta.date']}”)` : ''} — cần dạng dd/mm/yyyy`);
    if (!headDone) warnings.push('Không thấy bảng thông tin chung "BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ" — kiểm tra file có đúng BBTN kháng khô không');
    if (count < 3) warnings.push(`Chỉ đọc được ${count} ô số liệu — kiểm tra file có đúng mẫu BBTN kháng khô không`);
    if (!labels.length) warnings.push(`Không thấy đề mục cột bảng số liệu — đã coi là ${KkSchema.KINDS[kind]}; soát lại kết cấu ở bước Mẫu & cấu hình.`);
    if (v['dcr.t'] === undefined && Object.keys(v).some(k => k.startsWith('kk.dcr.r.'))) warnings.push('Không đọc được nhiệt độ đo R một chiều — nhập để app quy đổi về 20 °C.');
    const state = {
      type: 'KK', v, cfg: T.normalizeCfg(cfg), sum: { tick: {}, ev: {} }, att: {}, created: new Date().toISOString(),
      imported: { file: fileName, layout: 'KK', at: new Date().toISOString() },
    };
    return { state, layout: 'KK', count, warnings };
  }

  function read(tpl, fileName) {
    const blocks = blocksOf(tpl);
    if (!blocks.some(b => b.type === 'table' && b.rows.some(r => r.some(c => TITLE.test(c)))))
      throw new Error(`${fileName}: không phải BBTN kháng khô (không thấy "BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ")`);
    return parse(blocks, fileName);
  }

  // PDF (trang = mảng { str, x, y, w } từ PdfText): dựng khối theo toạ độ chữ rồi đọc như .docx
  function readPdf(pages, fileName, opts) {
    const blocks = ReportBlocks.blocksOfPdf(pages, { hdr: /Đối tượng|Tested|T1|Insulation/, title: 'BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ' });
    if (!blocks.some(b => (b.type === 'table' && b.rows.some(r => r.some(c => TITLE.test(c)))) || (b.type === 'p' && TITLE.test(b.text))))
      throw new Error(`${fileName}: không phải BBTN kháng khô (không thấy "BIÊN BẢN THÍ NGHIỆM KHÁNG KHÔ")`);
    const out = parse(blocks, fileName);
    if (opts && opts.ocr) out.warnings.push('PDF scan: số liệu đọc qua OCR có thể sai chữ số hoặc lệch cột — soát kỹ từng bảng.');
    return out;
  }

  window.KkImportReport = { read, readPdf, parse, blocksOf, serials, normDate };
})();
