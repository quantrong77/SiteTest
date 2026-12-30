// Đọc BBTN MBA cũ dạng scan (mẫu NPTS3-CA, Trung tâm Dịch vụ kỹ thuật 3, 2019–2021) sau OCR theo ô bảng:
// mỗi trang có lines [{ text, y0 }] (chữ ngoài bảng) và tables [{ y0, rows: [[{ x0, x1, text, rowspan }]] }] (PdfText.extractWithOcr).
// Đi theo thứ tự trên trang: dòng đề mục xác định hạng mục / phía / nhiệt độ đo; bảng nhận theo tiêu đề cột rồi ghi vào khóa
// ô của biểu mẫu MBA 110–220 kV. Chỉ nhập trị số đo gốc (bảng quy đổi về 20 °C bỏ qua — app tự tính lại).
(function () {
  'use strict';

  const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/\s+/g, ' ').trim();
  const compact = s => fold(s).replace(/[^a-z0-9]+/g, '');

  // số trong ô → chuỗi số dấu chấm ('' khi không phải số)
  function num(value) {
    const s = String(value || '').replace(/\s/g, '').replace(/[^\d,.-]/g, '').replace(/^[.,]+|[.,]+$/g, '');
    if (!s) return '';
    const n = s.includes(',') && s.includes('.')
      ? (s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''))
      : s.replace(',', '.');
    return /^-?\d+(\.\d+)?$/.test(n) ? n : '';
  }

  // OCR hay làm mất dấu thập phân nhỏ ("227,3" → "2273"): trong một cột, nếu đa số số có cùng dạng "ddd,d"
  // thì số chỉ có chữ số và dài đúng (phần nguyên + phần thập phân) được chèn lại dấu → mảng chuỗi đã sửa
  function fixDecimals(values) {
    const parts = values.map(v => String(v || '').replace(/\s/g, '').match(/^(\d+)[.,](\d+)$/));
    const withSep = parts.filter(Boolean);
    if (withSep.length < 2) return values.slice();
    const mode = a => { const m = new Map(); a.forEach(x => m.set(x, (m.get(x) || 0) + 1)); return [...m.entries()].sort((p, q) => q[1] - p[1])[0]; };
    const [ki, ni] = mode(withSep.map(p => p[1].length)), [kf, nf] = mode(withSep.map(p => p[2].length));
    if (ni < withSep.length * 0.6 || nf < withSep.length * 0.6) return values.slice();
    return values.map(v => {
      const t = String(v || '').replace(/\s/g, '');
      if (/^\d+$/.test(t) && t.length === ki + kf) return `${t.slice(0, ki)},${t.slice(ki)}`;
      // "3" giữa các số "5,45", "5 TẢ" giữa các số "231,1": OCR mất chữ số → bỏ, để người soát nhập
      const digits = t.replace(/[^\d.,]/g, '');
      if (/^\d+$/.test(digits) && digits.length < ki) return '';
      return v;
    });
  }

  // nhiệt độ trong dòng đề mục: "30°C", "t = 28 °C", "t = 23⁰C" (số 0 viết trên), OCR đọc "°" thành "9" / "0" ("t=239C" = 23 °C)
  function temperature(text) {
    const f = String(text || '').replace(/\s+/g, ' ');
    const m = f.match(/(?:t\s*=\s*|nhi[eệ]t\s*đ[oộ][^0-9]{0,90}?)(\d{1,3}(?:[.,]\d)?)\s*[°º˚⁰ᵒo0-9]?\s*[cC]\b/i) || f.match(/\b(\d{2,3})\s*[°º˚⁰ᵒ]\s*[cC]\b/);
    if (!m) return '';
    let t = m[1].replace(',', '.');
    if (/^\d{3}$/.test(t) && Number(t) > 60 && /[90]$/.test(t)) t = t.slice(0, 2);
    const n = Number(t);
    return n >= -10 && n <= 60 ? String(n) : '';
  }

  // đối tượng đo cách điện / tgδ cuộn dây: "Cao+trung - Hạ+vỏ", "Hạ/Cao+trung+Vỏ", "(HMV- LV+E)" → hàng r0…r5; lõi, gông → r6…r8
  // auto: máy tự ngẫu (vd YNa0d11) — cuộn cao và trung nối chung về điện nên "Cao/Hạ,Vỏ", "Hạ/Cao,Vỏ" là "Cao+Trung …" (chủ dự án duyệt)
  function terminalRow(label, auto) {
    const s = fold(label);
    const vi = s.split('(')[0];
    if (/core|clamp|loi tu|gong tu/.test(s)) {
      const c = compact(s);
      if (c.includes('coreclamp') || c.includes('loitugongtu')) return 'r8';
      if (c.includes('clampearth') || c.includes('kepgong')) return 'r7';
      if (c.includes('coreearth') || c.includes('loituvo') || c.includes('gongtuvo')) return 'r6';
      return '';
    }
    const groups = side => {
      const g = new Set();
      if (/cao|\bh\b|hv|hmv/.test(side)) g.add('cao');
      if (/trung|mv|hmv/.test(side)) g.add('trung');
      if (/\bha\b|lv/.test(side)) g.add('ha');
      if (/vo\b|\be\b|earth/.test(side)) g.add('vo');
      return g;
    };
    const split = t => { const m = t.match(/^(.*?)(?:\s+-\s+|\s*[\/~]\s*|\s*-\s*(?=[a-z]))(.*)$/); return m ? [m[1], m[2]] : null; };
    let p = split(vi.replace(/\+/g, ' + '));
    if (!p) { const en = (s.match(/\(([^)]*)\)/) || [])[1]; if (en) p = split(en.replace(/\+/g, ' + ')); }
    if (!p) return '';
    const a = groups(p[0]), b = groups(p[1]);
    const is = (g, keys) => keys.every(k => g.has(k)) && g.size === keys.length;
    if (is(a, ['cao', 'trung']) && is(b, ['ha', 'vo'])) return 'r0';
    if (is(a, ['ha']) && is(b, ['cao', 'trung', 'vo'])) return 'r1';
    if (is(a, ['cao', 'trung', 'ha']) && is(b, ['vo'])) return 'r2';
    if ((is(a, ['ha']) && is(b, ['cao', 'trung'])) || (is(a, ['cao', 'trung']) && is(b, ['ha']))) return 'r3';
    if (is(a, ['cao', 'trung']) && is(b, ['vo'])) return 'r4';
    if (is(a, ['ha']) && is(b, ['vo'])) return 'r5';
    if (is(a, ['cao']) && is(b, ['ha', 'vo'])) return auto ? 'r0' : '?';
    if (is(a, ['ha']) && is(b, ['cao', 'vo'])) return auto ? 'r1' : '?';
    return '';
  }

  // đề mục → { sec, side, temp }
  function heading(text, volts) {
    const f = fold(text), out = {};
    if (/khong tai|no load/.test(f)) out.sec = 'noload';
    else if (/quy doi ve 20|corrected to 20/.test(f)) out.sec = 'ir20';
    else if (/dien tro cach dien|insulation resistance/.test(f) && !/bien dong|current trans/.test(f)) out.sec = 'ir';
    else if (/to dau day|vector group/.test(f)) out.sec = 'vector';
    else if (/(su dau vao|of bushings)/.test(f)) out.sec = 'bush';
    else if (/cac cuon day|of windings/.test(f) && /tg/.test(f)) out.sec = 'wtgd';
    else if (/dien tro mot chieu|winding (d\.?\s?c\.? )?resistance/.test(f)) out.sec = 'dcr';
    else if (/cuon day (cao|trung|ha) the|\b[hml]\.?\s?v\.?\s*winding/.test(f) && !/tg/.test(f)) out.sec = 'dcr';
    else if (/ty so bien|voltage ratio/.test(f)) out.sec = 'ratio';
    else if (/bien dong chan su|bushing type current/.test(f)) out.sec = 'bct';
    else if (/dieu ap duoi tai|on.?load tap/.test(f)) out.sec = 'oltc';
    else if (/quet dap ung|sfra|ham luong am|dirana|thiet bi phu tro|thiet bi thi nghiem|testing instrument/.test(f)) out.sec = 'other';
    const kv = (f.match(/(?:su phia|phia|cuon day [a-z ]*?the|\bsu[rx]?\s*xuyen)\s*(\d{2,3})\s*k?v/) || [])[1];
    if (kv) out.side = sideOfKv(Number(kv), volts);
    else if (/\bsu[rx]?\s*xuyen trung tinh|neutral bushing/.test(f)) out.side = 'mv'; // cột N nằm ở biểu mẫu phía trung áp
    if (/cao the|h\.?\s?v\.? winding/.test(f)) out.side = 'hv';
    else if (/trung the|m\.?\s?v\.? winding/.test(f)) out.side = 'mv';
    else if (/ha the|l\.?\s?v\.? winding/.test(f)) out.side = 'lv';
    const t = temperature(text);
    if (t && (out.sec || /nhiet do|t\s*=/.test(f))) out.temp = t;
    return out;
  }
  // điện áp định mức "225/115/23" → phía của một cấp điện áp
  function sideOfKv(kv, volts) {
    const v = (volts || []).slice().sort((a, b) => b - a);
    if (!v.length) return kv >= 150 ? 'hv' : kv >= 60 ? 'mv' : 'lv';
    const near = v.reduce((best, x) => (Math.abs(x - kv) < Math.abs(best - kv) ? x : best), v[0]);
    const i = v.indexOf(near);
    return v.length === 2 ? (i === 0 ? 'hv' : 'lv') : i === 0 ? 'hv' : i === 1 ? 'mv' : 'lv';
  }

  const PH = ['A', 'B', 'C'];
  const cellText = c => String(c && c.text || '').trim();
  const overlap = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  // cột tiêu đề chứa tâm ô dữ liệu
  const colOf = (cols, c) => cols.findIndex(h => (c.x0 + c.x1) / 2 > h.x0 && (c.x0 + c.x1) / 2 < h.x1);

  // sơ đồ đo tgδ: UST / GST / GSTg, cách ghi của Doble GAR / GND — chữ khác (ô gạch xóa, OCR lỗi) bỏ qua
  const diagram = t => { const m = String(t || '').toUpperCase().replace(/\s/g, '').match(/^(UST|GSTG|GST|GAR|GND)/); return m ? (m[1] === 'GSTG' ? 'GSTg' : m[1]) : ''; };
  function put(v, key, value, isText) {
    const s = isText ? String(value || '').replace(/\s+/g, ' ').trim() : num(value);
    if (!s || s === '/' || String(v[key] || '').trim()) return false;
    v[key] = s; return true;
  }

  // ---------- bảng từng hạng mục ----------
  function readCover(table, v, out) {
    const cells = table.rows.flat().map(cellText).filter(Boolean);
    // "(Serial N°): 123" hoặc "(Serial N°)/ 123": trị số đứng sau dấu ":" hay "/" liền sau ngoặc tiếng Anh
    const after = t => (t.match(/^.*?\)\s*[:：/]\s*(.*)$/) || t.match(/[:：]\s*(.*)$/) || [])[1] || '';
    const KEYS = [
      ['meta.project', /\(\s*project\s*\)/], ['meta.site', /\(\s*site\s*\)/], ['meta.manuf', /\(\s*manufacturer\s*\)/],
      ['meta.serial', /\(\s*serial/], ['meta.year', /year of manufacture/], ['meta.type', /\(\s*type\s*\)/],
      ['meta.voltage', /rated volta/], ['meta.power', /rated power/], ['meta.current', /rated current/],
      ['meta.vector', /vector group/], ['meta.reason', /purpose of test/], ['meta.date', /\(\s*da[tr]e\s*\)/],
      ['meta.remark', /\(\s*remark\s*\)/], ['meta.conclusion', /\(\s*conclusion\s*\)/],
    ];
    cells.forEach(t => {
      const f = fold(t);
      KEYS.forEach(([k, re]) => { if (re.test(f) && !v[k]) put(v, k, after(t), true); });
      if (/ambient|moi truong/.test(f)) {
        const tm = t.match(/temp[^)]*\)\s*[:=/]?\s*(\d{1,2}(?:[.,]\d)?)/i) || t.match(/(\d{1,2})\s*[°º]\s*c/i);
        const hm = t.match(/humidity\)?\s*[:=/]?\s*(\d{1,3})/i);
        if (tm) put(v, 'meta.ambT', tm[1]);
        if (hm) put(v, 'meta.hum', hm[1]);
      }
    });
    // hạng mục 1 "Kiểm tra bên ngoài … Đạt"
    const vis = table.rows.find(r => /kiem tra ben ngoai|visual inspection/.test(fold(r.map(cellText).join(' '))));
    if (vis && /dat|pass/.test(fold(vis.map(cellText).slice(1).join(' ')))) out.visual = 'Đạt';
    if (v['meta.date']) v['meta.date'] = (v['meta.date'].match(/(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{4})/) || []).slice(1, 4).map((x, i) => (i < 2 ? x.padStart(2, '0') : x)).join('/') || v['meta.date'];
    // điện áp, công suất: giữ số và đơn vị như biên bản ("225/115/23" kV, "250/250/50" MVA)
    // "(225±8x1,25%)/115": bỏ dải nấc, giữ điện áp
    if (v['meta.voltage']) v['meta.voltage'] = v['meta.voltage'].replace(/\s*[±+][^)/]*/g, '');
    if (v['meta.voltage'] && !/kv/i.test(v['meta.voltage'])) v['meta.voltage'] = v['meta.voltage'].replace(/[^\d/.,]/g, '') + ' kV';
    if (v['meta.power'] && !/mva/i.test(v['meta.power'])) v['meta.power'] = v['meta.power'].replace(/[^\d/.,]/g, '') + ' MVA';
    if (v['meta.current'] && !/\bA\b/.test(v['meta.current'])) v['meta.current'] = v['meta.current'].replace(/[^\d/.,]/g, '') + ' A';
    if (v['meta.vector']) v['meta.vector'] = v['meta.vector'].replace(/\s+/g, '').replace(/1\]$|l$|I$/, '1').replace(/\]$/, '1');
  }
  function reasonOf(text) {
    const f = fold(text);
    if (/sau\s*1\s*nam|1\s*nam\s*(sau|van hanh)/.test(f)) return '1 năm sau lắp đặt';
    if (/sau sua chua|dai tu/.test(f)) return 'Sau sửa chữa/đại tu';
    if (/lap dat|lap moi|nghiem thu|dua vao van hanh|truoc (khi )?dong dien/.test(f)) return 'Sau lắp đặt';
    if (/dot xuat|bat thuong|su co/.test(f)) return 'Đột xuất';
    if (/dinh ky/.test(f)) return 'Định kỳ 1 năm';
    return String(text || '').trim();
  }

  // bảng có tiêu đề cột ở hàng đầu: { head: [{ x0, x1, key }], body: rows } — key theo hàm phân loại tiêu đề
  function columns(table, classify) {
    const head = table.rows[0].map(c => ({ x0: c.x0, x1: c.x1, key: classify(fold(cellText(c)), c) }));
    return { head, body: table.rows.slice(1) };
  }
  // sửa dấu thập phân theo từng cột của bảng (cột nhận theo tiêu đề)
  function fixColumns(head, body) {
    head.forEach((h, i) => {
      const cs = body.map(r => r.find(c => colOf([h], c) === 0)).filter(Boolean);
      const fixed = fixDecimals(cs.map(cellText));
      cs.forEach((c, j) => { c.text = fixed[j]; });
    });
  }

  // Tiêu đề "Uo (V)" mà số đo là "10,000": 10 V hay 10 kV? Tổn hao không thể lớn hơn U·I: đọc là V mà P > U·I thì đơn vị thật là kV.
  // Đo trên cuộn cao áp mà ghi "10,000 V" và dòng từ 1 A trở lên: thật ra là 10 kV và mA (chủ dự án xác nhận 30/12/2026).
  // Còn lại không kết luận được từ biên bản → giữ theo tiêu đề và nhắc soát.
  function checkNoLoad(v, key, uKv, iMa, ctx) {
    const [u, i, p] = ['u', 'i', 'p'].map(k => Number(v[`${key}.${k}`]));
    if (uKv || !(u > 0 && u < 0.1 && i > 0 && p > 0)) return;
    if (/^nl\.hv\./.test(key) && !iMa && i >= 1) {
      v[`${key}.u`] = String(+(u * 1000).toFixed(4));
      v[`${key}.i`] = String(+(i / 1000).toPrecision(6));
      ctx.once('Không tải: tiêu đề in Uo (V), Io (A) nhưng số đo là kV và mA — đã nhập theo kV và mA.');
    } else if (p > u * 1000 * i) {
      v[`${key}.u`] = String(+(u * 1000).toFixed(4));
      ctx.once('Không tải: tiêu đề ghi Uo (V) nhưng tổn hao lớn hơn U·I nếu hiểu là V — đã nhập U theo kV, đối chiếu PDF.');
    } else if (!iMa) ctx.once('Không tải: tiêu đề cột ghi Uo (V), Io (A), đã nhập đúng theo tiêu đề. Nếu thực tế đo bằng kV và mA thì sửa lại trong biểu mẫu.');
  }
  function readNoLoad(table, v, ctx) {
    const { head, body } = columns(table, f => (/^u|dien ap/.test(f) ? 'u' : /^i|lo\b|\(ma\)|\(a\)/.test(f) && !/terminal|doi tuong/.test(f) ? 'i'
      : /noi tat|short/.test(f) ? 's' : /nac|tap/.test(f) ? 'tap' : /doi tuong|terminal/.test(f) ? 'obj' : /^p|ton hao|loss/.test(f) ? 'p' : ''));
    const headTxt = table.rows[0].map(c => fold(cellText(c)));
    const uKv = !headTxt.some(t => /\(v\)/.test(t)), iMa = headTxt.some(t => /ma\)/.test(t));
    fixColumns(head, body);
    body.forEach(r => {
      const lab = fold(cellText(r[0])).replace(/\s/g, '');
      // "a-(b+c)" / "A-N": hạ áp (chữ thường, đo ở điện áp thấp) hoặc cao áp
      const lv = /^[abc]-/.test(lab) && cellText(r[0]).trim()[0] === cellText(r[0]).trim()[0].toLowerCase();
      const grid = lv ? 'nl.lv' : 'nl.hv', rows = lv ? ['ab', 'bc', 'ca'] : ['AB', 'BC', 'CA'];
      // "A-C" là cặp pha C-A
      const ph = /^a-?c$/.test(lab) ? 2 : { a: 0, b: 1, c: 2 }[lab[0]];
      if (ph === undefined) return;
      const key = `${grid}.${rows[ph]}`;
      r.forEach(c => {
        const k = (head[colOf(head, c)] || {}).key, t = cellText(c);
        if (k === 'u') { const n = num(t); if (n) put(v, `${key}.u`, uKv ? n : String(+n / 1000)); }
        if (k === 'i') { const n = num(t); if (n) put(v, `${key}.i`, iMa ? String(+(+n / 1000).toPrecision(6)) : n); }
        if (k === 'p') put(v, `${key}.p`, t);
        if (k === 's') put(v, `${key}.s`, t.replace(/\s/g, '').replace(/^([abcABC])[t4]([abcABC])$/, '$1+$2'), true);
      });
      checkNoLoad(v, key, uKv, iMa, ctx);
    });
  }

  // hàng "Cao/Hạ,Vỏ" của máy không phải tự ngẫu: không biết cuộn trung áp nối vào đâu → không ghi, liệt kê để người soát nhập
  const noMv = label => terminalRow(label, false) === '?';
  function unknownRow(row, name, ctx) {
    const vals = row.slice(1).map(cellText).filter(Boolean).join(' | ');
    ctx.notes.push(`${name}: dòng "${cellText(row[0])}" (${vals}) không nêu cuộn trung áp — chưa nhập, ghi vào hàng đúng trong biểu mẫu.`);
  }
  function readIR(table, v, ctx) {
    let r = 0;
    const { head, body } = columns(table, f => {
      if (/doi tuong|terminal/.test(f)) return 'obj';
      if (/kht|dar/.test(f)) return 'kht';
      if (/kpi|\(pi\)|kp/.test(f)) return 'pi';
      if (/dien ap|voltage/.test(f)) return 'u';
      return ['r15', 'r60', 'r600'][r++] || '';
    });
    fixColumns(head, body);
    body.forEach(row => {
      const rk = terminalRow(cellText(row[0]), ctx.auto);
      if (rk === '?') { unknownRow(row, 'Cách điện cuộn dây', ctx); return; }
      if (noMv(cellText(row[0]))) ctx.mapped = true;
      if (!rk) return;
      row.slice(1).forEach(c => {
        const k = (head[colOf(head, c)] || {}).key;
        // Kht, PI app tự tính từ R15, R60, R600
        if (k && !['obj', 'kht', 'pi'].includes(k)) put(v, `ir.meas.${rk}.${k}`, cellText(c));
      });
    });
  }

  // bảng sứ: cột là pha, hàng là đại lượng; head: tiêu đề cột của bảng (có thể từ trang trước nếu bảng nối trang)
  function readBushing(table, v, side, prevHead, ctx) {
    const first = fold(table.rows[0].map(cellText).join(' '));
    let head = prevHead, rows = table.rows;
    if (/pha|phase/.test(first)) {
      const cols = side === 'lv' ? ['a', 'b', 'c'] : ['A', 'B', 'C', 'N'];
      let p = 0;
      head = table.rows[0].map((c, i) => {
        const f = fold(cellText(c));
        const key = i === 0 ? 'lab' : /dien ap|voltage/.test(f) ? 'u' : /so do|diagram/.test(f) ? 'd' : /^n$/.test(f) ? 'N' : (cols[p++] || '');
        return { x0: c.x0, x1: c.x1, key };
      });
      rows = table.rows.slice(1);
    } else if (/so che tao|serial/.test(first) && /dien ap do|test voltage|so do|diagram/.test(first)) {
      // mẫu không có hàng "Pha A | Pha B | Pha C": hàng số chế tạo mang luôn tiêu đề cột điện áp đo, sơ đồ đo;
      // các cột lần lượt là pha A, B, C từ trái sang phải (chủ dự án xác nhận 30/12/2026)
      const cols = side === 'lv' ? ['a', 'b', 'c'] : ['A', 'B', 'C', 'N'];
      let p = 0;
      head = table.rows[0].map((c, i) => {
        const f = fold(cellText(c));
        return { x0: c.x0, x1: c.x1, key: i === 0 ? 'lab' : /dien ap|voltage/.test(f) ? 'u' : /so do|diagram/.test(f) ? 'd' : (cols[p++] || '') };
      });
    }
    if (!head) { ctx.once('Bảng sứ không nhận ra tiêu đề cột — chưa nhập, nhập tay theo PDF.'); return null; }
    let group = 1;
    rows.forEach(row => {
      const labels = row.filter(c => { const k = (head[colOf(head, c)] || {}).key; return !k || k === 'lab'; }).map(cellText).join(' ');
      const f = fold(labels);
      if (/giua loi|core.?test|loi - ty/.test(f)) group = 1;
      if (/ty su - vo|ty su-vo|test tap.?earth|tap-earth/.test(f)) group = 2;
      let rk = '';
      if (/kieu loai|type/.test(f)) rk = 'type';
      else if (/so che tao|serial/.test(f)) rk = 'serial';
      else if (/ma hieu|code/.test(f)) rk = 'code';
      else if (/dien ap dinh muc|rated volt/.test(f)) rk = 'ur'; // chọn nhóm dung sai của sứ; thiếu thì app lấy mặc định theo phía
      else if (/pf\)|\(pf/.test(f) || /\bc[iuz12]\b/.test(f)) rk = /\bc\s*2\b|\bcz\b/.test(f) ? 'c2' : /\bc\s*1\b|\bci\b|\bcu\b/.test(f) ? 'c1' : `c${group}`;
      else if (/tg|%/.test(f)) rk = /2\s*\(|d2\b|δ2/.test(f) ? 'tgd2' : /1\s*\(|d1\b|oi\b|δ1/.test(f) ? 'tgd1' : `tgd${group}`;
      if (!rk || rk === 'code') return;
      if (rk === 'tgd2' || rk === 'c2') group = 2;
      row.forEach(c => {
        const k = (head[colOf(head, c)] || {}).key, t = cellText(c);
        if (!k || k === 'lab') return;
        const key = `b.${side}.meas.${rk}.${k}`;
        if (k === 'u') { if (/tgd|c1|c2/.test(rk)) put(v, key, t); return; }
        if (k === 'd') { const d = diagram(t); if (d && /tgd|c1|c2/.test(rk)) put(v, key, d, true); return; }
        if (rk === 'type' || rk === 'serial') put(v, key, t.replace(/\s*-\s*/g, '-').replace(/(\D)\s+(\d)/g, '$1$2'), true);
        else put(v, key, t);
      });
      // u, d của ô gộp hai hàng (tgδ1 + C1) → ghi cho cả hàng C
      if (rk.startsWith('tgd')) ['u', 'd'].forEach(k => { const s = v[`b.${side}.meas.${rk}.${k}`]; if (s) put(v, `b.${side}.meas.c${rk.slice(-1)}.${k}`, s, k === 'd'); });
    });
    return head;
  }

  function readWindingTgd(table, v, ctx) {
    const { head, body } = columns(table, f => (/doi tuong|terminal/.test(f) ? 'obj' : /tg|%df/.test(f) ? 'tgd' : /\(pf\)|capacitance/.test(f) ? 'c'
      : /dien ap|voltage/.test(f) ? 'u' : /so do|diagram/.test(f) ? 'd' : ''));
    fixColumns(head, body);
    // tiêu đề OCR lệch: cột "tgδ" chứa số lớn (pF), cột "C" chứa số nhỏ (%) → đổi lại
    const colVals = key => body.map(r => r.find(c => (head[colOf(head, c)] || {}).key === key)).map(c => Number(num(cellText(c)))).filter(Number.isFinite);
    const med = a => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);
    const swap = med(colVals('tgd')) > 50 && med(colVals('c')) < 10;
    body.forEach(row => {
      const rk = terminalRow(cellText(row[0]), ctx.auto);
      if (rk === '?') { unknownRow(row, 'tgδ cuộn dây', ctx); return; }
      if (noMv(cellText(row[0]))) ctx.mapped = true;
      if (!rk || /r[678]/.test(rk)) return;
      row.slice(1).forEach(c => {
        let k = (head[colOf(head, c)] || {}).key; const t = cellText(c);
        if (swap && (k === 'tgd' || k === 'c')) k = k === 'tgd' ? 'c' : 'tgd';
        if (k === 'd') { const d = diagram(t); if (d) put(v, `wtgd.meas.${rk}.d`, d, true); }
        else if (k && k !== 'obj') put(v, `wtgd.meas.${rk}.${k}`, t);
      });
    });
  }

  // nhãn cột R một chiều → phía + pha: "A-N" (cao), "Am-N" (trung), "a-b" / "a-c" (hạ, theo cặp pha)
  function dcrCol(text) {
    const c = compact(text);
    let m = c.match(/^([abc])m[n0o]$/); if (m) return { side: 'mv', ph: m[1].toUpperCase() };
    m = c.match(/^([abc])[n0o]$/); if (m) return { side: 'hv', ph: m[1].toUpperCase() };
    m = c.match(/^([abc])([abc])$/);
    if (m && m[1] !== m[2]) { const set = [m[1], m[2]].sort().join(''); return { side: 'lv', ph: { ab: 'A', bc: 'B', ac: 'C' }[set] }; }
    return null;
  }
  // R một chiều, tỷ số biến: gom hàng số liệu theo bảng của biểu mẫu (bank['dcr.hv'] = [{ tap, A, B, C }]), ghi vào ô sau khi đọc
  // hết biên bản (writeBank) — lúc đó mới biết OLTC ở cuộn nào, tức bảng nào có nhiều nấc
  function collect(bank, key, head, body, hasTap, keep) {
    fixColumns(head, body);
    const list = bank[key] = bank[key] || [];
    body.forEach(row => {
      const o = {};
      row.forEach(c => {
        const k = (head[colOf(head, c)] || {}).key;
        if (k === 'tap' && hasTap) o.tap = cellText(c).replace(/\s/g, '').toUpperCase();
        else if (['A', 'B', 'C'].includes(k)) { const n = num(cellText(c)); if (n && keep(+n)) o[k] = n; }
      });
      if (PH.some(p => o[p])) list.push(o);
    });
  }
  // head: tiêu đề của bảng trước khi bảng này nối tiếp (không có hàng tiêu đề)
  function readDcr(table, bank, side, prevHead) {
    const first = table.rows[0];
    const labels = first.map(c => dcrCol(cellText(c)));
    let head, body;
    if (labels.filter(Boolean).length >= 2) {
      // cột đầu là nấc, trừ khi chính nó mang nhãn pha (cuộn không có bộ điều áp: "AO | BO | CO")
      head = first.map((c, i) => ({ x0: c.x0, x1: c.x1, key: labels[i] ? labels[i].ph : i === 0 ? 'tap' : '', side: labels[i] && labels[i].side }));
      // nhãn pha OCR lỗi ("C-N" → "oN"): ô tiêu đề ngắn trong 3 cột pha đầu nhận pha còn thiếu
      const missing = PH.filter(p => !head.some(h => h.key === p));
      const from = head[0].key === 'tap' ? 1 : 0;
      head.slice(from, from + 3).forEach(h => {
        const t = cellText(first[head.indexOf(h)]);
        if (!h.key && missing.length && t.replace(/\s/g, '').length <= 4 && !/average|rmax|quy|xuat/i.test(fold(t))) h.key = missing.shift();
      });
      body = table.rows.slice(1);
    } else if (prevHead) { head = prevHead; body = table.rows; }
    else {
      // bảng không tiêu đề: nấc | A | B | C (| cột phụ)
      head = first.map((c, i) => ({ x0: c.x0, x1: c.x1, key: i === 0 ? 'tap' : PH[i - 1] || '' }));
      body = table.rows;
    }
    const s = side || (head.find(h => h.side) || {}).side || 'hv';
    collect(bank, `dcr.${s}`, head, body, head.some(h => h.key === 'tap'), n => n > 0 && n < 5000);
    return head;
  }
  // bảng nấc liên tiếp không tiêu đề, trị số cỡ mΩ (vd phần sau của bảng R một chiều cao áp khi trang trước bị thiếu)
  function looksDcrContinuation(table) {
    const rows = table.rows.filter(r => r.length >= 4);
    if (rows.length < 3 || rows.length < table.rows.length * 0.8) return false;
    const taps = rows.map(r => parseInt(cellText(r[0]), 10));
    const consecutive = taps.every((t, i) => Number.isFinite(t) && (i === 0 || t === taps[i - 1] + 1));
    const vals = rows.flatMap(r => r.slice(1, 4).map(c => Number(num(cellText(c))))).filter(Number.isFinite);
    return consecutive && vals.length >= rows.length * 2 && vals.every(x => x > 20 && x < 5000);
  }

  // tiêu đề cột tỷ số biến → bảng + pha: "UAB/UAmBm", "UAO/UAmO" (cao / trung), "UAB/Uab", "UAO/Uac" (cao / hạ), "UAmBm/Uab", "UAmO/Uac" (trung / hạ).
  // Tử số có "m" là trung áp, không thì cao áp; mẫu số có "m" là trung áp, không thì hạ áp. Pha theo chữ đầu của tử số.
  function ratioCol(text) {
    const m = compact(text).match(/^u?([abc])(m?)[abcno0](m?)u?[abc](m?)[abcno0](m?)$/);
    if (!m) return null;
    const mvTop = !!(m[2] || m[3]), mvBottom = !!(m[4] || m[5]);
    if (mvTop && mvBottom) return null;
    return { grid: mvTop ? 'ratio.ml' : mvBottom ? 'ratio.hm' : 'ratio.hl', ph: m[1].toUpperCase() };
  }
  // Một bảng có thể chứa nhiều phần (hàng tiêu đề mới ở giữa); phần đầu không tiêu đề nối tiếp bảng trước (prev).
  // Tiêu đề không nhận ra → cảnh báo, không đoán bảng.
  function readRatio(table, bank, prev, ctx) {
    let cur = prev, body = [];
    const flush = () => {
      if (body.length && cur) collect(bank, cur.grid, cur.head, body, cur.head.some(h => h.key === 'tap'), n => n > 0);
      else if (body.length) ctx.notes.push(`Tỷ số biến: không nhận ra tiêu đề bảng (${body[0].map(cellText).filter(Boolean).slice(0, 5).join(' | ')}) — ${body.length} hàng chưa nhập, nhập tay theo PDF.`);
      body = [];
    };
    table.rows.forEach(row => {
      if (!row.some(c => cellText(c))) return;
      const labels = row.map(c => ratioCol(cellText(c))), known = labels.filter(Boolean);
      if (known.length >= 2) {
        flush();
        const grid = known[0].grid;
        // một cột pha OCR lỗi ("UAN/UMnN"): ô có dấu "/" nhận pha còn thiếu
        const lost = PH.filter(p => !known.some(x => x.ph === p)), odd = labels.map((x, i) => (!x && /\/.*n/i.test(cellText(row[i])) && !/tap/i.test(cellText(row[i])) ? i : -1)).filter(i => i >= 0);
        if (known.length === 2 && lost.length === 1 && odd.length === 1) { labels[odd[0]] = { grid, ph: lost[0] }; known.push(labels[odd[0]]); }
        cur = known.every(x => x.grid === grid)
          ? { grid, head: row.map((c, i) => ({ x0: c.x0, x1: c.x1, key: labels[i] ? labels[i].ph : i === 0 ? 'tap' : '' })) } : null;
        if (!cur) body.push(row);
        return;
      }
      // hàng tiêu đề lạ ("Nấc | …" toàn chữ): phần sau không còn thuộc bảng trước
      if (/^n.c\b|\btap\b/.test(fold(cellText(row[0])))) { flush(); cur = null; }
      body.push(row);
    });
    flush();
    return cur;
  }

  // ---------- ghi R một chiều, tỷ số biến vào biểu mẫu ----------
  // Lệch giữa ba pha cùng nấc vượt mức này → nhắc soát (dấu hiệu đọc sai / in sai). Chỉ nhắc khi nhập: không đổi số,
  // không đổi kết quả đánh giá. Chủ dự án duyệt 30/12/2026: tỷ số 0,5 %, R một chiều 2 %.
  const PHASE_WARN = { ratio: 0.5, dcr: 2 };
  const GRID_NAME = { 'dcr.hv': 'R một chiều cao áp', 'dcr.mv': 'R một chiều trung áp', 'dcr.lv': 'R một chiều hạ áp',
    'ratio.hm': 'Tỷ số cao / trung', 'ratio.hl': 'Tỷ số cao / hạ', 'ratio.ml': 'Tỷ số trung / hạ' };
  const comma = x => String(x).replace('.', ',');
  const rowText = o => `${o.tap ? `nấc ${o.tap}: ` : ''}${PH.map(p => comma(o[p] || '–')).join(' / ')}`;
  function phaseOutlier(o, limit) {
    const x = PH.map(p => Number(o[p]));
    if (!x.every(n => n > 0)) return null;
    const avg = (x[0] + x[1] + x[2]) / 3, spread = (Math.max(...x) - Math.min(...x)) / avg * 100;
    if (spread <= limit) return null;
    // pha xa trung bình hai pha còn lại nhất
    const far = x.map((n, i) => Math.abs(n - (x[(i + 1) % 3] + x[(i + 2) % 3]) / 2));
    return { ph: PH[far.indexOf(Math.max(...far))], spread };
  }
  function writeBank(bank, v, schema, notes) {
    Object.entries(bank).forEach(([key, list]) => {
      const g = Common.findGrid(schema, key), name = GRID_NAME[key];
      if (!g || !list.length) return;
      const left = [];
      const write = (rk, o) => PH.forEach(p => { if (o[p]) put(v, `${key}.${rk}.${p}`, o[p]); });
      if (g.rows.length === 1) {
        if (list.length === 1) write(g.rows[0].k, list[0]);
        else left.push(...list);
      } else if (list.length === 1 && !/^\d/.test(list[0].tap || '')) {
        left.push(list[0]); // một giá trị không ghi nấc: không biết đo ở nấc nào
      } else {
        const used = new Set();
        let prev = 0;
        list.forEach(o => {
          // nấc đọc lỗi ("ló" = 16): lấy nấc kế tiếp
          const tap = /^\d+[ABC]?$/.test(o.tap || '') ? o.tap : String(prev + 1);
          prev = parseInt(tap, 10);
          const row = g.rows.find(r => String(r.tap || r.label || '').toUpperCase() === tap);
          if (!row || used.has(row.k)) { left.push(Object.assign({}, o, { tap })); return; }
          used.add(row.k); write(row.k, o);
        });
      }
      if (left.length) notes.push(`${name}: biểu mẫu không có chỗ cho ${left.length} hàng, chưa nhập — ${left.slice(0, 20).map(rowText).join('; ')}${left.length > 20 ? '; …' : ''}.`);
      const kind = key.split('.')[0];
      list.forEach(o => {
        const w = phaseOutlier(o, PHASE_WARN[kind]);
        if (w) notes.push(`${name}, ${rowText(o)}: pha ${w.ph} lệch bất thường (ba pha lệch ${comma(w.spread.toFixed(1))} %) — giữ nguyên số trên biên bản, đối chiếu PDF.`);
      });
    });
  }

  // Đề mục "… ở nhiệt độ t = 35 °C, qui đổi về 75 °C": số trong bảng là R ở 75 °C, biểu mẫu giữ số đo rồi tự quy đổi →
  // đổi ngược về nhiệt độ đo (cùng cách với BBTN Word, xem dcrFrom75 ở import-report.js). Giữ thêm hai số lẻ để quy đổi lại ra đúng số in.
  function dcrToMeasured(v, cfg, ctx) {
    if (!(ctx.dcrRef > 0)) return;
    let t0 = '';
    Object.keys(v).filter(k => /^dcr\.(?:hv|mv|lv)\.\w+\.[ABC]$/.test(k)).forEach(k => {
      const t = Number(v[`${k.split('.').slice(0, 2).join('.')}.t`] || NaN);
      if (!Number.isFinite(t) || t === ctx.dcrRef) return;
      const dec = (v[k].split('.')[1] || '').length;
      v[k] = QD.convDCR(Number(v[k]), ctx.dcrRef, t).toFixed(dec + 2);
      t0 = t;
    });
    if (t0 === '') return;
    cfg.dcrRefT = String(ctx.dcrRef);
    ctx.notes.push(`R một chiều trên biên bản đã quy đổi về ${ctx.dcrRef} °C: biểu mẫu ghi số đo ở ${comma(t0)} °C, cột "@${ctx.dcrRef} °C" khớp số trên PDF.`);
  }

  // ---------- biến dòng chân sứ ----------
  // "1S1-1S2" (OCR: "1SI-1S2", "251-252", "2581-254", "3S1-383") → { w: 1, s: 2 }
  function ctTerminal(text) {
    const t = String(text || '').replace(/\s/g, '').toUpperCase().replace(/[IL|]/g, '1').replace(/\$/g, 'S');
    const m = t.match(/^(\d)[S5]\d*1-\d?[S58](\d)$/) || t.match(/^(\d)\S{1,4}-\S{0,3}?(\d)$/);
    if (!m) return null;
    const w = +m[1], s2 = +m[2];
    return w >= 1 && w <= 5 && s2 >= 2 && s2 <= 5 ? { w, s: s2 } : null;
  }
  const ctPhase = (text, side) => {
    const m = fold(text).match(/pha\s*([abcn])m?\b/);
    if (!m) return '';
    return m[1] === 'n' ? 'N' : side === 'lv' ? m[1] : m[1].toUpperCase();
  };
  // N (trung tính) nằm ở biểu mẫu phía trung áp
  const ctSide = (side, ph) => (ph === 'N' ? 'mv' : side);

  // Bảng nối sang trang sau không có hàng tiêu đề: dùng tiêu đề (và phía) của bảng trước — prev, trả về cho bảng kế tiếp.
  const phaseHead = (row, side) => { const h = row.map(c => ({ x0: c.x0, x1: c.x1, key: ctPhase(cellText(c), side) })); return h.some(x => x.key) ? h : null; };
  // hàng "S1-S2" (cuộn không đánh số) không biết thuộc cuộn nào → liệt kê để nhập tay
  function unknownCt(row, name, ctx) {
    const vals = row.slice(1).map(cellText).filter(x => /\d/.test(x));
    if (vals.length && /s\d?\s*-\s*\d?s/i.test(cellText(row[0]))) ctx.notes.push(`${name} biến dòng chân sứ: đầu "${cellText(row[0])}" (${vals.join(' | ')}) không rõ cuộn thứ cấp — chưa nhập.`);
  }
  function readBctIr(table, v, side0, volts, cores, prev) {
    const own = phaseHead(table.rows[0], side0);
    if (!own && !prev) return null;
    let side = own ? side0 : side0 || prev.side;
    const head = own || prev.head;
    (own ? table.rows.slice(1) : table.rows).forEach(row => {
      const lab = cellText(row[0]), f = fold(lab);
      const kv = (f.match(/phia\s*(\d{2,3})\s*k?v/) || [])[1];
      if (kv) { side = sideOfKv(Number(kv), volts); return; }
      const w = (f.match(/thu c[ao]p\s*(\d)/) || [])[1];
      if (!w || !side) return;
      row.slice(1).forEach(c => {
        let ph = (head[colOf(head, c)] || {}).key;
        if (!ph) return;
        if (side === 'lv') ph = ph.toLowerCase();
        const t = cellText(c).replace(/\s/g, ''), m = t.match(/^(>)?=?(\d+(?:[.,]\d+)?)/);
        if (!m) return;
        const sd = ctSide(side, ph);
        if (put(v, `bct.${sd}.ir.w${w}.${ph}`, (m[1] ? '>' : '') + num(m[2]), true)) cores[sd] = Math.max(cores[sd] || 0, +w);
      });
    });
    return { head, side };
  }
  // tỷ số: hàng tiêu đề 1 "Pha A | Pha B …", hàng 2 "Tỷ số đo | Sai số (%)" từng pha; ô "600/1,000" → 600 / 1,000 = 600
  // Mẫu ghi theo số hiệu CT: "CT1,CT2,CT3 | S1-S2 | …" — mỗi nhóm CT (một CT cho mỗi pha) là một cuộn thứ cấp, đánh số theo
  // thứ tự trong bảng, giống bảng cách điện "Thứ cấp 1, 2, 3". Bảng trung tính xếp hai nhóm cạnh nhau trên một hàng.
  const ctGroup = t => /^(?:C\s*T\s*\d+(?:\s*[,;.]\s*C\s*T\s*\d+)*|N\d)$/i.test(String(t || '').trim());
  const ctShort = t => { const m = String(t || '').replace(/\s/g, '').toUpperCase().replace(/[IL|]/g, '1').match(/^[S5$](\d)-\d?[S58$](\d)$/); return m ? { from: +m[1], s: +m[2] } : null; };
  const isCtTable = (table, prev) => !!(prev && prev.ct) || table.rows.some(r => r.some(c => ctGroup(cellText(c))));
  function readCtTable(kind, table, v, side, cores, prev, ctx) {
    const own = phaseHead(table.rows[0], side);
    if (!own && !(prev && prev.ct)) return null;
    let st = prev;
    if (own) {
      const phases = own.filter(h => h.key);
      const heads = kind === 'dcr' ? phases.map(h => ({ x0: h.x0, x1: h.x1, ph: h.key, kind: 'm' })) : (table.rows[1] || []).map(c => {
        const ph = phases.find(h => overlap(h, c) > 0.5 * (c.x1 - c.x0)), f = fold(cellText(c));
        return { x0: c.x0, x1: c.x1, ph: ph && ph.key, kind: /sai so|error/.test(f) ? 'e' : /ty so|meas/.test(f) ? 'm' : '' };
      }).filter(h => h.ph && h.kind);
      const parts = table.rows[0].filter(c => /cuon\s*day|winding/.test(fold(cellText(c)))).map(c => ({ x0: c.x0, w: 0 }));
      st = { ct: true, side, heads, parts: parts.length ? parts : [{ x0: -Infinity, w: 0 }], n: 0, last: {} };
      st.parts[0].x0 = -Infinity;
    }
    const mid = c => (c.x0 + c.x1) / 2, name = kind === 'dcr' ? 'R một chiều' : 'Tỷ số', left = [];
    (own ? table.rows.slice(kind === 'dcr' ? 1 : 2) : table.rows).forEach(row => st.parts.forEach((part, i) => {
      const end = i + 1 < st.parts.length ? st.parts[i + 1].x0 : Infinity;
      const cells = row.filter(c => mid(c) > part.x0 && mid(c) < end);
      const g = cells.find(c => ctGroup(cellText(c)));
      if (g) {
        part.w = ++st.n; part.name = cellText(g).replace(/\s/g, '');
        ctx.ct.add(`${part.name} → cuộn ${part.w}`);
      }
      const tc = cells.find(c => ctShort(cellText(c))), term = tc && ctShort(cellText(tc));
      const vals = cells.filter(c => c !== g && c !== tc && num(cellText(c)));
      if (!vals.length) return;
      const text = `${part.name || '?'} ${tc ? cellText(tc) : '?'}: ${vals.map(cellText).join(' | ')}`;
      if (!term || !part.w || term.from !== 1 || term.s < 2 || term.s > 5) { left.push(text); return; }
      vals.forEach(c => {
        const h = st.heads.find(x => mid(c) > x.x0 && mid(c) < x.x1);
        if (!h) return;
        const sd = ctSide(st.side, h.ph), key = `bct.${sd}.${kind}.w${part.w}s${term.s}.${h.ph}`, t = cellText(c).replace(/\s/g, '');
        if (h.kind === 'e') { const e = Number(num(t)); if (Math.abs(e) <= 10) put(v, `${key}e`, t); return; }
        const n = kind === 'dcr' ? Number(num(t)) : ctRatio(t);
        if (!(n > 0 && n < (kind === 'dcr' ? 200 : 100000))) return;
        // cả đoạn S1-Sn phải lớn hơn đoạn ngắn hơn của cùng cuộn (R và tỷ số đều tăng theo n)
        const lk = `${part.w}.${h.ph}`, before = st.last[lk];
        if (before && term.s > before.s && n <= before.n) { ctx.once(`${name} biến dòng chân sứ ${text}: nhỏ hơn đoạn S1-S${before.s} của cùng cuộn, có thể biên bản ghi nhầm đầu dây — chưa nhập, đối chiếu PDF.`); return; }
        st.last[lk] = { s: term.s, n };
        if (put(v, key, kind === 'dcr' ? t : String(+n.toFixed(3)))) cores[sd] = Math.max(cores[sd] || 0, part.w);
      });
    }));
    if (left.length) ctx.notes.push(`${name} biến dòng chân sứ: biểu mẫu chỉ có các đoạn từ S1 — chưa nhập ${left.join('; ')}.`);
    return st;
  }
  // "800/0,9990" → 800,801; mất dấu thập phân "800/10000" → 800/1,0000
  function ctRatio(t) {
    const m = String(t).match(/^(\d+(?:[.,]\d+)?)\/(\d+(?:[.,]\d+)?)$/);
    if (!m) return NaN;
    const den = /^\d{4,}$/.test(m[2]) ? Number(m[2]) / 10 ** (m[2].length - 1) : Number(num(m[2]));
    return Number(num(m[1])) / den;
  }
  function readBctRatio(table, v, side, cores, prev, ctx) {
    if (isCtTable(table, prev)) return readCtTable('ratio', table, v, side, cores, prev, ctx);
    const own = table.rows.length > 2 && phaseHead(table.rows[0], side);
    if (!own && !prev) return null;
    const phases = (own || []).filter(h => h.key);
    const sub = !own ? prev.head : table.rows[1].map(c => {
      const ph = phases.find(h => overlap(h, c) > 0.5 * (c.x1 - c.x0));
      const f = fold(cellText(c));
      return { x0: c.x0, x1: c.x1, ph: ph && ph.key, kind: /sai so|error/.test(f) ? 'e' : /ty so|meas/.test(f) ? 'm' : '' };
    }).filter(h => h.ph && h.kind);
    (own ? table.rows.slice(2) : table.rows).forEach(row => {
      const term = ctTerminal(cellText(row[0]));
      if (!term) { unknownCt(row, 'Tỷ số', ctx); return; }
      row.slice(1).forEach(c => {
        const h = sub.find(x => (c.x0 + c.x1) / 2 > x.x0 && (c.x0 + c.x1) / 2 < x.x1);
        if (!h) return;
        const sd = ctSide(side, h.ph), key = `bct.${sd}.ratio.w${term.w}s${term.s}.${h.ph}`, t = cellText(c).replace(/\s/g, '');
        if (h.kind === 'm') {
          const m = t.match(/^(\d+(?:[.,]\d+)?)\/(\d+(?:[.,]\d+)?)$/);
          let den = m ? Number(num(m[2])) : NaN;
          if (den >= 100 && den < 10000) den /= 1000;
          const r = m ? Number(num(m[1])) / den : NaN;
          if (Number.isFinite(r) && r > 0 && r < 100000) { if (put(v, key, String(+r.toFixed(3)))) cores[sd] = Math.max(cores[sd] || 0, term.w); }
        } else { const e = Number(num(t)); if (Number.isFinite(e) && Math.abs(e) <= 10) put(v, `${key}e`, t); }
      });
    });
    return { head: sub };
  }
  function readBctDcr(table, v, side, cores, prev, ctx) {
    if (isCtTable(table, prev)) return readCtTable('dcr', table, v, side, cores, prev, ctx);
    const own = phaseHead(table.rows[0], side);
    if (!own && !prev) return null;
    const head = own || prev.head, body = own ? table.rows.slice(1) : table.rows;
    fixColumns(head, body);
    body.forEach(row => {
      const term = ctTerminal(cellText(row[0]));
      if (!term) { unknownCt(row, 'R một chiều', ctx); return; }
      row.slice(1).forEach(c => {
        const ph = (head[colOf(head, c)] || {}).key;
        if (!ph) return;
        const sd = ctSide(side, ph);
        const n = num(cellText(c));
        if (n && +n > 0 && +n < 200 && put(v, `bct.${sd}.dcr.w${term.w}s${term.s}.${ph}`, n)) cores[sd] = Math.max(cores[sd] || 0, term.w);
      });
    });
    return { head };
  }

  function readOltcCells(texts, v) {
    texts.forEach(t => {
      const f = fold(t);
      const val = (t.match(/[:：]\s*(.*)$/) || [])[1] || '';
      if (/kieu|type/.test(f) && !/so che tao|serial/.test(f.split(':')[0])) put(v, 'oltc.type', val.split(/[–—]\s*h[aã]ng/i)[0].trim(), true);
      if (/so che tao|serial/.test(f)) put(v, 'oltc.serial', (val.match(/[A-Z0-9-]{4,}/i) || [''])[0], true);
      if (/hang (san xuat|sx)|manufacturer/.test(f)) {
        const m = t.match(/(?:h[aã]ng\s*(?:s[aả]n\s*xu[aấ]t|sx)[^:]*|manufacturer\)?)\s*[:：]\s*(.+)$/i);
        if (m) put(v, 'oltc.manuf', m[1].split(/\s+n[aă]m\s/i)[0].replace(/\s*[–—]\s*/g, ' - ').trim(), true);
      }
      if (/nam (san xuat|sx)|year/.test(f)) put(v, 'oltc.year', (t.match(/(?:n[aă]m\s*(?:s[aả]n\s*xu[aấ]t|sx)|year)[^:]*[:：]\s*(\d{4})/i) || [])[1] || '', true);
    });
  }

  function measurementCount(v) {
    // ô trị số đo (không tính nhiệt độ, điện áp đo, sơ đồ đo, kiểu loại, số chế tạo)
    const re = /^(?:ir\.meas\.\w+\.r\d+$|b\.(?:hv|mv|lv)\.meas\.(?:tgd[12]|c[12])\.\w+$|wtgd\.meas\.\w+\.(?:tgd|c)$|nl\.(?:lv|hv|rated)\.\w+\.[ip]$|dcr\.(?:hv|mv|lv)\.\w+\.[ABC]$|ratio\.\w+\.\w+\.[ABC]$|bct\.\w+\.(?:ir|ratio|dcr)\.\w+\.[A-Za-z]$)/;
    return Object.keys(v).filter(k => re.test(k) && num(String(v[k]).replace(/^>/, '')) !== '').length;
  }

  // Nhận dạng mẫu: trang có bảng (đã OCR theo ô) và có dấu hiệu BBTN MBA (bìa "Power transformer test report" / "TESTING RESULTS")
  function detect(pages) {
    if (!Array.isArray(pages) || !pages.some(p => p && Array.isArray(p.tables) && p.tables.length)) return false;
    const txt = fold(pages.slice(0, 3).map(p => (p.lines || []).map(l => l.text).concat((p.tables || []).flatMap(t => t.rows.flat().map(cellText))).join(' ')).join(' '));
    return /transformer test report|testing results|ket qua thi nghiem|bien ban thi nghiem may bien ap/.test(txt);
  }

  // Số biên bản viết tay lặp lại ở đầu mọi trang, mỗi trang OCR một kiểu ("56.78", "5648", "56/78"): lấy số có trong tên file,
  // không có thì số đọc được ở nhiều trang nhất → { no, sure }
  function reportNoOf(lines, fileName) {
    const votes = new Map();
    lines.forEach(t => {
      const m = fold(t).match(/bien ban\s*[:：]\s*(\d[\d./ ]{0,8}?)\s*\/?\s*npts/), n = m ? m[1].replace(/\D/g, '') : '';
      if (n && n.length <= 5) votes.set(n, (votes.get(n) || 0) + 1);
    });
    const named = (String(fileName || '').match(/(?:^|[^\d])(\d{1,5})[\s_-]*NPTS/i) || [])[1];
    if (named && votes.has(named)) return { no: named, sure: true };
    const top = [...votes.entries()].sort((a, b) => b[1] - a[1])[0];
    return { no: top ? top[0] : '', sure: votes.size < 2, all: [...votes.keys()] };
  }

  function read(pages, fileName) {
    if (!detect(pages)) throw new Error(fileName + ': không nhận dạng được BBTN MBA dạng bảng sau OCR.');
    const v = {}, notes = [], out = {};
    const cfg = EquipmentTypes.get('MBA').defaultCfg();
    cfg.template = '110'; cfg.layout = '110'; cfg.topology = 'threePhase'; cfg.reportScope = 'combined';
    // khối theo thứ tự trên trang: dòng chữ và bảng
    const blocks = [];
    pages.forEach((p, pi) => {
      (p.lines || []).forEach(l => blocks.push({ pi, y: l.y0, line: l.text }));
      (p.tables || []).forEach(t => blocks.push({ pi, y: t.y0, table: t }));
    });
    blocks.sort((a, b) => a.pi - b.pi || a.y - b.y);
    // số biên bản (viết tay, OCR không chắc): chỉ lấy khi là số
    const rn = reportNoOf(blocks.map(b => b.line || ''), fileName);
    const reportNo = rn.no ? `${rn.no}/NPTS3-CA` : '';
    // bìa: bảng đầu tiên của trang 1
    const cover = blocks.find(b => b.pi === 0 && b.table);
    if (cover) readCover(cover.table, v, out);
    if (v['meta.reason']) v['meta.reason'] = reasonOf(v['meta.reason']);
    const volts = (String(v['meta.voltage'] || '').match(/\d+(?:[.,]\d+)?/g) || []).map(x => Number(x.replace(',', '.'))).filter(n => n > 0);
    let sec = '', side = '', temp = '', bushHead = null, bushSide = '', bctSub = '', bctPrev = null, dcrHead = null;
    // R một chiều, tỷ số biến gom lại, ghi sau khi biết OLTC ở cuộn nào; máy tự ngẫu: ký hiệu tổ đấu dây "YNa0…"
    const bank = {}, cores = {};
    let ratioPrev = null;
    const allText = blocks.map(b => (b.line != null ? b.line : b.table.rows.flat().map(cellText).join(' '))).join(' ');
    const ctx = { notes, ct: new Set(), dcrRef: 0, auto: /\b[YV]N\s*a\s*[0oO]?\s*d/i.test(allText),
      once: n => { if (!notes.includes(n)) notes.push(n); } };
    const oltcText = [];
    blocks.forEach(b => {
      if (b.line != null) {
        const h = heading(b.line, volts);
        const fl = fold(b.line);
        // trong mục biến dòng chân sứ: "b. Đo điện trở cách điện", "e. Tỷ số biến", "f. Điện trở một chiều" là mục con
        if (sec === 'bct' && ['ir', 'ratio', 'dcr'].includes(h.sec)) { bctSub = h.sec; side = ''; bctPrev = null; h.sec = ''; }
        if (sec === 'bct' && /dac tinh tu hoa|excitation curve/.test(fl)) { bctSub = 'ex'; side = ''; bctPrev = null; }
        if (h.sec) { sec = h.sec; side = ''; bushHead = null; bctSub = ''; dcrHead = bctPrev = null; ratioPrev = null; }
        if (h.side) { if (h.side !== side) dcrHead = bctPrev = null; side = h.side; }
        if (sec === 'bct') {
          const after = (b.line.match(/[:：]\s*(.+)$/) || [])[1] || '';
          if (/kiem tra ben ngoai|general inspection/.test(fl) && after) put(v, 'bct.visual', after, true);
          if (/cuc tinh|terminal marking/.test(fl) && after) put(v, 'bct.polarity', after, true);
          if (h.temp && bctSub === 'ir') put(v, 'bct.t_ir', h.temp);
          // R của BCT ghi ở 75 °C (nhiệt độ quy đổi), ngoài khoảng nhiệt độ môi trường của temperature()
          if (bctSub === 'dcr') put(v, 'bct.t_dcr', h.temp || (fl.match(/\bt\s*=\s*(75)\b/) || [])[1] || '');
          return;
        }
        if (h.temp) {
          temp = h.temp;
          if (sec === 'ir') put(v, 'ir.t', temp);
          if (sec === 'bush') ['hv', 'mv', 'lv'].forEach(s => put(v, `b.${s}.t`, temp));
          if (sec === 'wtgd') put(v, 'wtgd.t', temp);
          if (sec === 'dcr') ['hv', 'mv', 'lv'].forEach(s => put(v, `dcr.${s}.t`, temp));
        }
        if (sec === 'dcr') ctx.dcrRef = ctx.dcrRef || Number((fl.match(/qu[iy] doi ve\s*(\d{2,3})/) || [])[1] || 0);
        const f = fold(b.line);
        if (/kiem tra ben ngoai|visual inspection/.test(f)) { const m = b.line.match(/\)\s*[:：]\s*(.+)$/); if (m) put(v, 'visual.text', m[1], true); }
        // "Đúng như nhãn máy YNa0d11" → ghi ký hiệu tổ đấu dây (app so với nhãn máy); OCR đọc "Y" thành "V"
        if (sec === 'vector') {
          const m = b.line.match(/[:：]\s*(.+)$/);
          const code = m && m[1].replace(/\bVN(a?\d)/, 'YN$1').match(/\b([YDZ]N?[a-z]*\d+(?:[a-z]+\d+)*)\b/i);
          if (m) put(v, 'vector.result', code ? code[1] : m[1], true);
        }
        if (sec === 'oltc') oltcText.push(b.line);
        return;
      }
      const t = b.table;
      if (b === cover || !t.rows.length) return;
      // trang trước bị thiếu: bảng nấc liên tiếp không tiêu đề → phần sau của bảng R một chiều cao áp
      if (sec !== 'dcr' && sec !== 'ratio' && looksDcrContinuation(t)) {
        readDcr(t, bank, 'hv', null);
        notes.push('Có bảng R một chiều cao áp không kèm đề mục (trang trước có thể bị thiếu trong file scan) — đã đọc theo cột nấc | A-N | B-N | C-N, kiểm tra lại.');
        return;
      }
      if (sec !== 'dcr' && sec !== 'bct' && t.rows[0].filter(c => dcrCol(cellText(c))).length >= 2) { readDcr(t, bank, '', null); return; }
      if (sec === 'noload') readNoLoad(t, v, ctx);
      else if (sec === 'ir') readIR(t, v, ctx);
      else if (sec === 'bush') {
        if (side && side !== bushSide) { bushHead = null; bushSide = side; }
        const s = bushSide || side || 'hv';
        bushHead = readBushing(t, v, s, bushHead, ctx);
      } else if (sec === 'wtgd') readWindingTgd(t, v, ctx);
      else if (sec === 'dcr') dcrHead = readDcr(t, bank, side, dcrHead);
      else if (sec === 'bct') {
        if (bctSub === 'ir') bctPrev = readBctIr(t, v, side, volts, cores, bctPrev);
        else if (bctSub === 'ratio') bctPrev = readBctRatio(t, v, side, cores, bctPrev, ctx);
        else if (bctSub === 'dcr') bctPrev = readBctDcr(t, v, side, cores, bctPrev, ctx);
        else if (bctSub === 'ex') ctx.once('Đặc tính từ hóa biến dòng chân sứ (điểm gối Vknee, Iknee): biểu mẫu ghi theo ba điểm đo — chưa nhập, xem PDF.');
      }
      else if (sec === 'ratio') ratioPrev = readRatio(t, bank, ratioPrev, ctx);
      else if (sec === 'oltc') t.rows.forEach(r => r.forEach(c => oltcText.push(cellText(c))));
    });
    readOltcCells(oltcText, v);
    // bìa ghi "1. Kiểm tra bên ngoài … Đạt" → kết luận mục 1
    if (out.visual) put(v, 'visual.eval', out.visual, true);
    // số cuộn thứ cấp biến dòng chân sứ theo số liệu đọc được
    Object.entries(cores).forEach(([sd, n]) => { if ((Schema.BCT_SIDES[sd] || { cores: [] }).cores.includes(n)) cfg.bctCores[sd] = n; });
    if (v['meta.vector']) v['meta.vector'] = v['meta.vector'].replace(/^VN/i, 'YN');
    // cuộn có OLTC: bảng R một chiều nhiều nấc → dựng biểu mẫu đúng cuộn rồi mới ghi số
    const taps = sd => (bank[`dcr.${sd}`] || []).length;
    if (taps('mv') > 2 && taps('mv') > taps('hv')) cfg.oltcWinding = 'MV';
    writeBank(bank, v, EquipmentTypes.get('MBA').buildSchema(cfg), notes);
    dcrToMeasured(v, cfg, ctx);
    if (ctx.ct.size) notes.push(`Biến dòng chân sứ ghi theo số hiệu CT, đã nhập theo thứ tự: ${[...ctx.ct].join('; ')}.`);
    if (ctx.auto && ctx.mapped) notes.push('Biên bản ghi "Cao/Hạ,Vỏ", "Hạ/Cao,Vỏ": máy tự ngẫu nên đã nhập vào hàng "Cao, Trung ~ Hạ, Vỏ" và "Hạ ~ Cao, Trung, Vỏ" — kiểm tra lại sơ đồ đo.');
    const count = measurementCount(v);
    const warnings = ['BBTN scan (mẫu NPTS3-CA) đọc bằng OCR theo ô bảng — đối chiếu từng số liệu với PDF gốc trước khi lưu.'];
    if (!String(v['meta.serial'] || '').trim()) warnings.push('Chưa đọc được số chế tạo — nhập lại trong biểu mẫu.');
    if (!Common.isoDate(v['meta.date'])) warnings.push('Chưa đọc được ngày thí nghiệm — nhập lại trong biểu mẫu.');
    if (!reportNo) warnings.push('Chưa đọc được số biên bản (viết tay) — nhập lại nếu cần.');
    else if (!rn.sure) warnings.push(`Số biên bản viết tay, các trang đọc khác nhau (${rn.all.join(', ')}) — đã lấy ${rn.no}, đối chiếu PDF.`);
    warnings.push(count ? `Đã tự nhận dạng ${count} ô số liệu đo.` : 'Chưa lấy được số liệu đo; nhập / soát trong biểu mẫu.');
    notes.forEach(n => warnings.push(n));
    const state = {
      type: 'MBA', v, cfg, sum: { tick: {}, ev: out.visual ? { visual: out.visual } : {} }, att: {}, created: new Date().toISOString(),
      imported: { file: fileName, format: 'pdf', layout: '110', templateVersion: 'NPTS3-CA (scan)', reportNo, at: new Date().toISOString() },
    };
    return { state, layout: '110', count, warnings, reportNo, pages: pages.length };
  }

  window.MbaScanReport = { read, detect, fixDecimals, temperature, terminalRow, ratioCol, reportNoOf, phaseOutlier, heading, reasonOf, num };
})();
