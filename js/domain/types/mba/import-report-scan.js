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

  // nhiệt độ trong dòng đề mục: "30°C", "t = 28 °C", OCR đọc "°" thành "9" / "0" ("t=239C" = 23 °C)
  function temperature(text) {
    const f = String(text || '').replace(/\s+/g, ' ');
    const m = f.match(/(?:t\s*=\s*|nhi[eệ]t\s*đ[oộ][^0-9]{0,90}?)(\d{1,3}(?:[.,]\d)?)\s*[°º˚o0-9]?\s*[cC]\b/i) || f.match(/\b(\d{2,3})\s*[°º˚]\s*[cC]\b/);
    if (!m) return '';
    let t = m[1].replace(',', '.');
    if (/^\d{3}$/.test(t) && Number(t) > 60 && /[90]$/.test(t)) t = t.slice(0, 2);
    const n = Number(t);
    return n >= -10 && n <= 60 ? String(n) : '';
  }

  // đối tượng đo cách điện / tgδ cuộn dây: "Cao+trung - Hạ+vỏ", "Hạ/Cao+trung+Vỏ", "(HMV- LV+E)" → hàng r0…r5; lõi, gông → r6…r8
  function terminalRow(label) {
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
    else if (/dien tro mot chieu|winding resistance/.test(f)) out.sec = 'dcr';
    else if (/cuon day (cao|trung|ha) the|\b[hml]\.?\s?v\.?\s*winding/.test(f) && !/tg/.test(f)) out.sec = 'dcr';
    else if (/ty so bien|voltage ratio/.test(f)) out.sec = 'ratio';
    else if (/bien dong chan su|bushing type current/.test(f)) out.sec = 'bct';
    else if (/dieu ap duoi tai|on.?load tap/.test(f)) out.sec = 'oltc';
    else if (/quet dap ung|sfra|ham luong am|dirana|thiet bi phu tro|thiet bi thi nghiem|testing instrument/.test(f)) out.sec = 'other';
    const kv = (f.match(/(?:su phia|phia|cuon day [a-z ]*?the)\s*(\d{2,3})\s*k?v/) || [])[1];
    if (kv) out.side = sideOfKv(Number(kv), volts);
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
    return v.length === 2 ? (i === 0 ? 'hv' : 'lv') : i === 0 ? 'hv' : i === v.length - 1 ? 'lv' : 'mv';
  }

  const cellText = c => String(c && c.text || '').trim();
  const overlap = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  // cột tiêu đề chứa tâm ô dữ liệu
  const colOf = (cols, c) => cols.findIndex(h => (c.x0 + c.x1) / 2 > h.x0 && (c.x0 + c.x1) / 2 < h.x1);

  // sơ đồ đo tgδ: UST / GST / GSTg — chữ khác (ô gạch xóa, OCR lỗi) bỏ qua
  const diagram = t => { const m = String(t || '').toUpperCase().replace(/\s/g, '').match(/^(UST|GSTG|GST)/); return m ? (m[1] === 'GSTG' ? 'GSTg' : m[1]) : ''; };
  function put(v, key, value, isText) {
    const s = isText ? String(value || '').replace(/\s+/g, ' ').trim() : num(value);
    if (!s || s === '/' || String(v[key] || '').trim()) return false;
    v[key] = s; return true;
  }

  // ---------- bảng từng hạng mục ----------
  function readCover(table, v, out) {
    const cells = table.rows.flat().map(cellText).filter(Boolean);
    const after = t => (t.match(/[:：]\s*(.*)$/) || [])[1] || '';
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
        const tm = t.match(/temp[^)]*\)\s*[:=]?\s*(\d{1,2}(?:[.,]\d)?)/i) || t.match(/(\d{1,2})\s*[°º]\s*c/i);
        const hm = t.match(/humidity\)?\s*[:=]?\s*(\d{1,3})/i);
        if (tm) put(v, 'meta.ambT', tm[1]);
        if (hm) put(v, 'meta.hum', hm[1]);
      }
    });
    // hạng mục 1 "Kiểm tra bên ngoài … Đạt"
    const vis = table.rows.find(r => /kiem tra ben ngoai|visual inspection/.test(fold(r.map(cellText).join(' '))));
    if (vis && /dat|pass/.test(fold(vis.map(cellText).slice(1).join(' ')))) out.visual = 'Đạt';
    if (v['meta.date']) v['meta.date'] = (v['meta.date'].match(/(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{4})/) || []).slice(1, 4).map((x, i) => (i < 2 ? x.padStart(2, '0') : x)).join('/') || v['meta.date'];
    // điện áp, công suất: giữ số và đơn vị như biên bản ("225/115/23" kV, "250/250/50" MVA)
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

  function readNoLoad(table, v) {
    const { head, body } = columns(table, f => (/^u|dien ap/.test(f) ? 'u' : /^i|lo\b|\(ma\)|\(a\)/.test(f) && !/terminal|doi tuong/.test(f) ? 'i'
      : /noi tat|short/.test(f) ? 's' : /nac|tap/.test(f) ? 'tap' : /doi tuong|terminal/.test(f) ? 'obj' : /^p|ton hao|loss/.test(f) ? 'p' : ''));
    const headTxt = table.rows[0].map(c => fold(cellText(c)));
    const uKv = !headTxt.some(t => /\(v\)/.test(t)), iMa = headTxt.some(t => /ma\)/.test(t));
    fixColumns(head, body);
    body.forEach((r, i) => {
      const lab = fold(cellText(r[0])).replace(/\s/g, '');
      // "a-(b+c)" / "A-N": hạ áp (chữ thường, đo ở điện áp thấp) hoặc cao áp
      const lv = /^[abc]-/.test(lab) && cellText(r[0]).trim()[0] === cellText(r[0]).trim()[0].toLowerCase();
      const grid = lv ? 'nl.lv' : 'nl.hv', rows = lv ? ['ab', 'bc', 'ca'] : ['AB', 'BC', 'CA'];
      const ph = { a: 0, b: 1, c: 2 }[lab[0]];
      if (ph === undefined) return;
      const key = `${grid}.${rows[ph]}`;
      r.forEach(c => {
        const k = (head[colOf(head, c)] || {}).key, t = cellText(c);
        if (k === 'u') { const n = num(t); if (n) put(v, `${key}.u`, uKv ? n : String(+n / 1000)); }
        if (k === 'i') { const n = num(t); if (n) put(v, `${key}.i`, iMa ? String(+(+n / 1000).toPrecision(6)) : n); }
        if (k === 'p') put(v, `${key}.p`, t);
        if (k === 's') put(v, `${key}.s`, t.replace(/\s/g, '').replace(/^([abcABC])[t4]([abcABC])$/, '$1+$2'), true);
      });
      void i;
    });
  }

  function readIR(table, v) {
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
      const lab = cellText(row[0]), rk = terminalRow(lab);
      if (!rk) return;
      row.slice(1).forEach(c => {
        const k = (head[colOf(head, c)] || {}).key;
        // Kht, PI app tự tính từ R15, R60, R600
        if (k && !['obj', 'kht', 'pi'].includes(k)) put(v, `ir.meas.${rk}.${k}`, cellText(c));
      });
    });
  }

  // bảng sứ: cột là pha, hàng là đại lượng; head: tiêu đề cột của bảng (có thể từ trang trước nếu bảng nối trang)
  function readBushing(table, v, side, prevHead) {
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
    }
    if (!head) return null;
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

  function readWindingTgd(table, v) {
    const { head, body } = columns(table, f => (/doi tuong|terminal/.test(f) ? 'obj' : /tg|%df/.test(f) ? 'tgd' : /\(pf\)|capacitance/.test(f) ? 'c'
      : /dien ap|voltage/.test(f) ? 'u' : /so do|diagram/.test(f) ? 'd' : ''));
    fixColumns(head, body);
    // tiêu đề OCR lệch: cột "tgδ" chứa số lớn (pF), cột "C" chứa số nhỏ (%) → đổi lại
    const colVals = key => body.map(r => r.find(c => (head[colOf(head, c)] || {}).key === key)).map(c => Number(num(cellText(c)))).filter(Number.isFinite);
    const med = a => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : NaN);
    const swap = med(colVals('tgd')) > 50 && med(colVals('c')) < 10;
    body.forEach(row => {
      const rk = terminalRow(cellText(row[0]));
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
  function tapRows(grid, body, onRow) {
    let prev = 0;
    body.forEach(row => {
      let rk;
      if (grid.rows.length === 1) rk = grid.rows[0].k;
      else {
        const raw = cellText(row[0]).replace(/\s/g, '');
        // nấc đọc lỗi ("ló" = 16): lấy nấc kế tiếp
        const tap = /^\d+[abc]?$/i.test(raw) ? raw.toUpperCase() : String(prev + 1);
        prev = parseInt(tap, 10) || prev + 1;
        const g = grid.rows.find(r => String(r.tap || r.label || '').toUpperCase() === tap)
          || grid.rows.find(r => String(r.k).replace(/\D/g, '') === tap.replace(/\D/g, '') && !/[ABC]$/.test(tap));
        rk = g && g.k;
      }
      if (rk) onRow(rk, row);
    });
  }
  // head: tiêu đề của bảng trước khi bảng này nối tiếp (không có hàng tiêu đề)
  function readDcr(table, v, side, schema, prevHead) {
    const first = table.rows[0];
    const labelled = first.slice(1).map(c => dcrCol(cellText(c))).filter(Boolean);
    let head, body;
    if (labelled.length >= 2) {
      head = first.map((c, i) => { const d = i ? dcrCol(cellText(c)) : null; return { x0: c.x0, x1: c.x1, key: i === 0 ? 'tap' : d ? d.ph : '', side: d && d.side }; });
      // nhãn pha OCR lỗi ("C-N" → "oN"): ô tiêu đề ngắn trong 3 cột pha đầu nhận pha còn thiếu
      const missing = ['A', 'B', 'C'].filter(p => !head.some(h => h.key === p));
      head.slice(1, 4).forEach(h => {
        const t = cellText(first[head.indexOf(h)]);
        if (!h.key && missing.length && t.replace(/\s/g, '').length <= 4 && !/average|rmax|quy|xuat/i.test(fold(t))) h.key = missing.shift();
      });
      body = table.rows.slice(1);
    } else if (prevHead) { head = prevHead; body = table.rows; }
    else {
      // bảng không tiêu đề: nấc | A | B | C (| cột phụ)
      head = first.map((c, i) => ({ x0: c.x0, x1: c.x1, key: i === 0 ? 'tap' : ['A', 'B', 'C'][i - 1] || '' }));
      body = table.rows;
    }
    const s = side || (head.find(h => h.side) || {}).side || 'hv';
    fixColumns(head, body);
    const grid = Common.findGrid(schema, `dcr.${s}`);
    if (!grid) return null;
    tapRows(grid, body, (rk, row) => row.forEach(c => {
      const k = (head[colOf(head, c)] || {}).key;
      if (['A', 'B', 'C'].includes(k)) { const n = num(cellText(c)); if (n && +n > 0 && +n < 5000) put(v, `dcr.${s}.${rk}.${k}`, n); }
    }));
    return { side: s, rows: body.length, head };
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

  // tỷ số biến: "Nấc | UAB/UAmBm | UBC/UBmCm | UCA/UCmAm" (cao / trung), "UAB/Uab" (cao / hạ), "UAmBm/Uab" (trung / hạ)
  function readRatio(table, v, schema) {
    const hdr = compact(table.rows[0].map(cellText).join(' '));
    const grid = /uamb?m?\/?uab|ambm\w*ab|ambmab/.test(hdr) && !/uab\/?uambm|abambm/.test(hdr) ? 'ratio.ml'
      : /uab\/?uab|abab(?!m)/.test(hdr) && !/ambm/.test(hdr) ? 'ratio.hl' : 'ratio.hm';
    let p = 0;
    const { head, body } = columns(table, (f, c) => (c === table.rows[0][0] ? 'tap' : /sai so|delta|%/.test(f) ? '' : ['A', 'B', 'C'][p++] || ''));
    fixColumns(head, body);
    const g = Common.findGrid(schema, grid);
    if (!g) return;
    let prev = 0;
    body.forEach(row => {
      let rk;
      if (g.rows.length === 1) rk = g.rows[0].k;
      else {
        const raw = cellText(row[0]).replace(/\s/g, '');
        const tap = /^\d+[abc]?$/i.test(raw) ? raw.toUpperCase() : String(prev + 1);
        prev = parseInt(tap, 10) || prev + 1;
        const r = g.rows.find(x => String(x.tap || x.label || '').toUpperCase() === tap) || g.rows.find(x => String(x.k).replace(/\D/g, '') === tap.replace(/\D/g, ''));
        rk = r && r.k;
      }
      if (!rk) return;
      row.forEach(c => { const k = (head[colOf(head, c)] || {}).key; if (['A', 'B', 'C'].includes(k)) put(v, `${grid}.${rk}.${k}`, cellText(c)); });
    });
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

  function readBctIr(table, v, side0, volts, cores) {
    let side = side0;
    const head = table.rows[0].map(c => ({ x0: c.x0, x1: c.x1, key: ctPhase(cellText(c), side) }));
    table.rows.slice(1).forEach(row => {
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
  }
  // tỷ số: hàng tiêu đề 1 "Pha A | Pha B …", hàng 2 "Tỷ số đo | Sai số (%)" từng pha; ô "600/1,000" → 600 / 1,000 = 600
  function readBctRatio(table, v, side, cores) {
    if (table.rows.length < 3) return;
    const phases = table.rows[0].map(c => ({ x0: c.x0, x1: c.x1, key: ctPhase(cellText(c), side) })).filter(h => h.key);
    const sub = table.rows[1].map(c => {
      const ph = phases.find(h => overlap(h, c) > 0.5 * (c.x1 - c.x0));
      const f = fold(cellText(c));
      return { x0: c.x0, x1: c.x1, ph: ph && ph.key, kind: /sai so|error/.test(f) ? 'e' : /ty so|meas/.test(f) ? 'm' : '' };
    }).filter(h => h.ph && h.kind);
    table.rows.slice(2).forEach(row => {
      const term = ctTerminal(cellText(row[0]));
      if (!term) return;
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
  }
  function readBctDcr(table, v, side, cores) {
    const head = table.rows[0].map(c => ({ x0: c.x0, x1: c.x1, key: ctPhase(cellText(c), side) }));
    const body = table.rows.slice(1);
    fixColumns(head, body);
    body.forEach(row => {
      const term = ctTerminal(cellText(row[0]));
      if (!term) return;
      row.slice(1).forEach(c => {
        const ph = (head[colOf(head, c)] || {}).key;
        if (!ph) return;
        const sd = ctSide(side, ph);
        const n = num(cellText(c));
        if (n && +n > 0 && +n < 200 && put(v, `bct.${sd}.dcr.w${term.w}s${term.s}.${ph}`, n)) cores[sd] = Math.max(cores[sd] || 0, term.w);
      });
    });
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

  function read(pages, fileName) {
    if (!detect(pages)) throw new Error(fileName + ': không nhận dạng được BBTN MBA dạng bảng sau OCR.');
    const v = {}, notes = [], out = {};
    const cfg = EquipmentTypes.get('MBA').defaultCfg();
    cfg.template = '110'; cfg.layout = '110'; cfg.topology = 'threePhase'; cfg.reportScope = 'combined';
    const schema = EquipmentTypes.get('MBA').buildSchema(cfg);
    // khối theo thứ tự trên trang: dòng chữ và bảng
    const blocks = [];
    pages.forEach((p, pi) => {
      (p.lines || []).forEach(l => blocks.push({ pi, y: l.y0, line: l.text }));
      (p.tables || []).forEach(t => blocks.push({ pi, y: t.y0, table: t }));
    });
    blocks.sort((a, b) => a.pi - b.pi || a.y - b.y);
    // số biên bản (viết tay, OCR không chắc): chỉ lấy khi là số
    const rn = blocks.map(b => b.line || '').map(t => fold(t).match(/bien ban\s*[:：]\s*(\d{1,5})\s*\/?\s*npts/)).find(Boolean);
    const reportNo = rn ? `${rn[1]}/NPTS3-CA` : '';
    // bìa: bảng đầu tiên của trang 1
    const cover = blocks.find(b => b.pi === 0 && b.table);
    if (cover) readCover(cover.table, v, out);
    if (v['meta.reason']) v['meta.reason'] = reasonOf(v['meta.reason']);
    const volts = (String(v['meta.voltage'] || '').match(/\d+(?:[.,]\d+)?/g) || []).map(x => Number(x.replace(',', '.'))).filter(n => n > 0);
    let sec = '', side = '', temp = '', bushHead = null, bushSide = '', bctSub = '', dcrHead = null;
    const dcrSides = {}, cores = {};
    const oltcText = [];
    blocks.forEach(b => {
      if (b.line != null) {
        const h = heading(b.line, volts);
        const fl = fold(b.line);
        // trong mục biến dòng chân sứ: "b. Đo điện trở cách điện", "e. Tỷ số biến", "f. Điện trở một chiều" là mục con
        if (sec === 'bct' && ['ir', 'ratio', 'dcr'].includes(h.sec)) { bctSub = h.sec; side = ''; h.sec = ''; }
        if (h.sec) { sec = h.sec; side = ''; bushHead = null; bctSub = ''; dcrHead = null; }
        if (h.side) side = h.side;
        if (sec === 'bct') {
          const after = (b.line.match(/[:：]\s*(.+)$/) || [])[1] || '';
          if (/kiem tra ben ngoai|general inspection/.test(fl) && after) put(v, 'bct.visual', after, true);
          if (/cuc tinh|terminal marking/.test(fl) && after) put(v, 'bct.polarity', after, true);
          if (h.temp && bctSub === 'ir') put(v, 'bct.t_ir', h.temp);
          if (h.temp && bctSub === 'dcr') put(v, 'bct.t_dcr', h.temp);
          return;
        }
        if (h.temp) {
          temp = h.temp;
          if (sec === 'ir') put(v, 'ir.t', temp);
          if (sec === 'bush') ['hv', 'mv', 'lv'].forEach(s => put(v, `b.${s}.t`, temp));
          if (sec === 'wtgd') put(v, 'wtgd.t', temp);
          if (sec === 'dcr') ['hv', 'mv', 'lv'].forEach(s => put(v, `dcr.${s}.t`, temp));
        }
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
        const r = readDcr(t, v, 'hv', schema, null);
        if (r) { dcrSides.hv = (dcrSides.hv || 0) + r.rows; notes.push('Có bảng R một chiều cao áp không kèm đề mục (trang trước có thể bị thiếu trong file scan) — đã đọc theo cột nấc | A-N | B-N | C-N, kiểm tra lại.'); }
        return;
      }
      if (sec !== 'dcr' && sec !== 'bct' && t.rows[0].slice(1).filter(c => dcrCol(cellText(c))).length >= 2) {
        const r = readDcr(t, v, '', schema, null);
        if (r) dcrSides[r.side] = (dcrSides[r.side] || 0) + r.rows;
        return;
      }
      if (sec === 'noload') readNoLoad(t, v);
      else if (sec === 'ir') readIR(t, v);
      else if (sec === 'bush') {
        if (side && side !== bushSide) { bushHead = null; bushSide = side; }
        const s = bushSide || side || 'hv';
        bushHead = readBushing(t, v, s, bushHead);
      } else if (sec === 'wtgd') readWindingTgd(t, v);
      else if (sec === 'dcr') {
        const r = readDcr(t, v, side, schema, dcrHead);
        if (r) { dcrSides[r.side] = (dcrSides[r.side] || 0) + r.rows; dcrHead = r.head; }
      } else if (sec === 'bct') {
        if (bctSub === 'ir') readBctIr(t, v, side, volts, cores);
        else if (bctSub === 'ratio') readBctRatio(t, v, side, cores);
        else if (bctSub === 'dcr') readBctDcr(t, v, side, cores);
      }
      else if (sec === 'ratio') readRatio(t, v, schema);
      else if (sec === 'oltc') t.rows.forEach(r => r.forEach(c => oltcText.push(cellText(c))));
    });
    readOltcCells(oltcText, v);
    // bìa ghi "1. Kiểm tra bên ngoài … Đạt" → kết luận mục 1
    if (out.visual) put(v, 'visual.eval', out.visual, true);
    // số cuộn thứ cấp biến dòng chân sứ theo số liệu đọc được
    Object.entries(cores).forEach(([sd, n]) => { if ((Schema.BCT_SIDES[sd] || { cores: [] }).cores.includes(n)) cfg.bctCores[sd] = n; });
    if (v['meta.vector']) v['meta.vector'] = v['meta.vector'].replace(/^VN/i, 'YN');
    // cuộn có OLTC: bảng R một chiều nhiều nấc
    const ol = Object.entries(dcrSides).sort((a, b) => b[1] - a[1])[0];
    if (ol && ol[1] > 2) cfg.oltcWinding = ol[0];
    const count = measurementCount(v);
    const warnings = ['BBTN scan (mẫu NPTS3-CA) đọc bằng OCR theo ô bảng — đối chiếu từng số liệu với PDF gốc trước khi lưu.'];
    if (!String(v['meta.serial'] || '').trim()) warnings.push('Chưa đọc được số chế tạo — nhập lại trong biểu mẫu.');
    if (!Common.isoDate(v['meta.date'])) warnings.push('Chưa đọc được ngày thí nghiệm — nhập lại trong biểu mẫu.');
    if (!reportNo) warnings.push('Chưa đọc được số biên bản (viết tay) — nhập lại nếu cần.');
    warnings.push(count ? `Đã tự nhận dạng ${count} ô số liệu đo.` : 'Chưa lấy được số liệu đo; nhập / soát trong biểu mẫu.');
    notes.forEach(n => warnings.push(n));
    const state = {
      type: 'MBA', v, cfg, sum: { tick: {}, ev: out.visual ? { visual: out.visual } : {} }, att: {}, created: new Date().toISOString(),
      imported: { file: fileName, format: 'pdf', layout: '110', templateVersion: 'NPTS3-CA (scan)', reportNo, at: new Date().toISOString() },
    };
    return { state, layout: '110', count, warnings, reportNo, pages: pages.length };
  }

  window.MbaScanReport = { read, detect, fixDecimals, temperature, terminalRow, heading, reasonOf, num };
})();
