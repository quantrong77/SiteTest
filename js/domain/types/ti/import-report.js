// Biến dòng điện (TI) — đọc ngược BBTN TI cũ (.docx hoặc PDF của đơn vị, BBTN app xuất) thành biên bản của app để soát và lưu
// CSDL làm lịch sử / giá trị tham chiếu (C107 GĐ 1.6).
// BBTN TI không cố định số bảng: số cuộn khác nhau, bảng bị ngắt trang thành bảng nối tiếp không tiêu đề, hai sơ đồ tgδ có khi
// chung một bảng. Vì vậy đọc tuần tự thân văn bản theo đề mục và nhận dạng từng dòng theo nội dung (ô "kS1-kSx", chữ pha…),
// không theo số thứ tự bảng. Hai bước:
//   blocksOf(tpl)          DocxTemplate → [{ type: 'p', text } | { type: 'table', rows: [[ô]] }] (ô: các đoạn nối "\n")
//   parse(blocks, fileName) → { state, layout: 'TI', count, warnings } — hàm thuần, test bằng khối giả lập
(function () {
  'use strict';

  const PH = ['A', 'B', 'C'];
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const str = x => String(x ?? '').replace(/\s+/g, ' ').trim();
  const first = cell => str(String(cell ?? '').split('\n')[0]);
  const isNum = s => /^[-+]?\d+(?:[.,]\d+)?$/.test(str(s));
  const toN = s => { const n = parseFloat(str(s).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };

  // ---------------------------------------------------------------- DocxTemplate → khối
  function blocksOf(tpl) {
    const kids = (el, name) => Array.from(el.childNodes).filter(n => n.nodeType === 1 && n.localName === name);
    const textOf = el => Array.from(el.getElementsByTagNameNS(W, 't')).map(t => t.textContent).join('');
    return tpl.children.map(el => {
      if (el.localName === 'p') return { type: 'p', text: textOf(el) };
      if (el.localName === 'tbl') return { type: 'table', rows: kids(el, 'tr').map(tr => kids(tr, 'tc').map(tc => kids(tc, 'p').map(textOf).join('\n'))) };
      return null;
    }).filter(Boolean);
  }

  // ---------------------------------------------------------------- PDF → khối
  // BBTN TI cũ thường lưu PDF (in từ Word, hoặc scan → OCR). PDF không có cấu trúc bảng: dựng lại từ toạ độ chữ.
  //  · gom chữ cùng dòng (lệch y ≤ 2), nối các mẩu sát nhau (khe < 8) thành "ô";
  //  · phần trước "KẾT QUẢ THÍ NGHIỆM" = bảng trang 1 (mỗi dòng một hàng, mỗi ô một cột);
  //  · phần kết quả: dòng sát lề trái chỉ một ô hoặc đánh số "n." → đoạn văn (đề mục, "+ Pha A", nhiệt độ…);
  //    các dòng còn lại thuộc bảng: cột lấy theo dòng tiêu đề bảng (Pha, Cuộn dây, Tỷ số đo…), không có tiêu đề
  //    (bảng từ hoá) thì gom theo vị trí ô; dòng chỉ có số mà ô nhãn trống (nhãn hai dòng) → ghép vào hàng nhãn ngay trên.
  // Dòng lặp lại ở nhiều trang (mã biểu mẫu, số biên bản) và "Trang n/m" bị bỏ.
  // (không dùng \b: chữ có dấu như "Điện" không phải ký tự từ ASCII nên \b không khớp ở đầu chuỗi)
  const HDR = /(Pha|Phase|Cuộn dây|Winding|Điện áp|voltage|Tgδ|DF\)|Điện dung|Capacitance|Sơ đồ|diag|Tỷ số đo|Meas|Sai số|error|Đầu phân|Teminal|Terminal|Thời gian|time|phút|minutes|Kết quả|Result|Conclu)/i;

  function pdfLines(page) {
    const its = page.filter(it => str(it.str)).map(it => ({ s: String(it.str), x: +it.x || 0, y: +it.y || 0, w: +it.w || 0 }))
      .sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    its.forEach(it => {
      const l = lines[lines.length - 1];
      if (l && Math.abs(l.y - it.y) <= 2) l.items.push(it); else lines.push({ y: it.y, items: [it] });
    });
    lines.forEach(l => {
      l.items.sort((a, b) => a.x - b.x);
      const ch = [];
      l.items.forEach(it => {
        const c = ch[ch.length - 1];
        if (c && it.x - c.x1 < 8) { c.t += (it.x - c.x1 > 1 ? ' ' : '') + it.s; c.x1 = Math.max(c.x1, it.x + it.w); }
        else ch.push({ t: it.s, x0: it.x, x1: it.x + it.w });
      });
      ch.forEach(c => { c.t = str(c.t); c.cx = (c.x0 + c.x1) / 2; });
      l.chunks = ch.filter(c => c.t);
      l.text = str(l.chunks.map(c => c.t).join(' '));
    });
    return lines.filter(l => l.chunks.length);
  }

  // tâm cột từ các dòng tiêu đề: bỏ ô tiêu đề trùm nhiều cột (vd "Pha A (Phase A)" trên "Tỷ số đo | Sai số"), gộp tâm gần nhau
  function headerCols(hdrLines) {
    const ch = hdrLines.flatMap(l => l.chunks);
    // trùm = phủ tâm của ≥ 2 cột khác nhau (các tầng chữ của cùng một cột như "(Testing time)" / "(minutes)" chỉ tính một)
    const narrow = ch.filter(c => clusterCols(ch.filter(o => o !== c && o.cx > c.x0 && o.cx < c.x1), 20).length < 2);
    return clusterCols(narrow, 20);
  }
  function clusterCols(chunks, gap) {
    const cols = [];
    [...chunks].sort((a, b) => a.cx - b.cx).forEach(c => {
      const k = cols[cols.length - 1];
      if (k && c.cx - k.last <= gap) { k.sum += c.cx; k.n++; k.last = c.cx; k.texts.push(c.t); }
      else cols.push({ sum: c.cx, n: 1, last: c.cx, texts: [c.t] });
    });
    return cols.map(k => ({ cx: k.sum / k.n, text: k.texts.join(' ') }));
  }
  const nearest = (cols, cx) => cols.reduce((bi, c, i) => Math.abs(c.cx - cx) < Math.abs(cols[bi].cx - cx) ? i : bi, 0);

  function blocksOfPdf(pages) {
    const linesByPage = (pages || []).map(pdfLines);
    // đầu / chân trang: dòng nằm trong 3 dòng đầu hoặc 2 dòng cuối trang và lặp ở ≥ 2 trang (tên hàng bảng như "1S1-1S2"
    // lặp giữa bảng tỷ số và bảng R một chiều nên chỉ xét mép trang)
    const edge = ls => ls.filter((l, k) => k < 3 || k >= ls.length - 2);
    const seen = {};
    linesByPage.forEach(ls => new Set(edge(ls).map(l => l.text)).forEach(t => { seen[t] = (seen[t] || 0) + 1; }));
    const junk = (l, k, ls) => /^(Trang|Page)\s*\d+\s*\/\s*\d+$/i.test(l.text)
      || (linesByPage.length > 1 && seen[l.text] > 1 && (k < 3 || k >= ls.length - 2));
    const all = linesByPage.flatMap((ls, pg) => ls.filter((l, k) => !junk(l, k, ls)).map(l => Object.assign(l, { page: pg })));
    const blocks = [];
    let i = all.findIndex(l => /KẾT\s+QUẢ\s+THÍ\s+NGHIỆM|TESTING\s+RESULTS/i.test(l.text));
    if (i < 0) i = all.findIndex(l => l.page > 0);   // không có dòng "KẾT QUẢ": trang 1 là thông tin chung
    if (i < 0) i = all.length;
    blocks.push({ type: 'table', rows: all.slice(0, i).map(l => l.chunks.map(c => c.t)) });
    const body = all.slice(i);
    const margin = Math.min(...body.map(l => l.chunks[0].x0), Infinity);
    let tbl = null;                  // { hdr: [dòng tiêu đề], cols, lines: [dòng số liệu] }
    const flush = () => {
      if (!tbl) return;
      let cols = tbl.cols;
      if (!cols) cols = clusterCols(tbl.lines.flatMap(l => l.chunks), 40);
      const rows = [];
      if (tbl.cols) rows.push(cols.map(c => c.text));
      let prev = null;
      tbl.lines.forEach(l => {
        const cells = cols.map(() => []);
        l.chunks.forEach(c => cells[nearest(cols, c.cx)].push(c.t));
        const row = cells.map(c => c.join(' '));
        const hasVal = row.some((c, k) => k > 0 && isNum(c));
        // nhãn hai dòng: dòng số liệu (ô đầu trống) ghép vào hàng nhãn ngay trên, nếu hai hàng không chồng ô
        if (prev && hasVal && !row[0] && !prev.hasVal && prev.y - l.y <= 14 && prev.page === l.page
          && row.every((c, k) => !c || !prev.row[k])) {
          row.forEach((c, k) => { if (c) prev.row[k] = c; });
          prev.hasVal = true; prev.y = l.y;
          return;
        }
        prev = { row, hasVal, y: l.y, page: l.page };
        rows.push(row);
      });
      blocks.push({ type: 'table', rows });
      tbl = null;
    };
    body.forEach(l => {
      const left = l.chunks[0].x0 <= margin + 15;
      // đề mục đánh số "n." luôn là đoạn; dòng một ô sát lề là đoạn trừ khi là tiêu đề bảng sát lề ("Cuộn dây Đầu phân dòng")
      const hdrWords = (l.text.match(new RegExp(HDR.source, 'gi')) || []).length;
      if (left && (/^\d+\.\s/.test(l.text) || (l.chunks.length === 1 && hdrWords < 2))) {
        flush();
        blocks.push({ type: 'p', text: l.text.replace(/^\d+\.\s+/, '') });
        return;
      }
      // dòng tiêu đề: ≥ 2 ô, phần lớn ô là chữ tiêu đề (dòng tiếng Anh dưới nhãn "(1st Sec. Winding – 2nd…)" chỉ một ô khớp)
      const nHdr = l.chunks.filter(c => HDR.test(c.t)).length;
      const hdrLike = nHdr >= 1 && nHdr * 2 >= l.chunks.length && l.chunks.every(c => !isNum(c.t));
      // tiêu đề nhiều tầng so le ("Thời gian thử (phút)" / "(Testing time)" / "(minutes)", mỗi dòng một ô): đang ở phần tiêu đề
      // (chưa có hàng số liệu) thì nhận cả dòng một ô; dòng lẻ trước tiêu đề đầu tiên chỉ giữ nếu giống tiêu đề và sát trên
      if (hdrLike && (nHdr >= 2 || (tbl && tbl.hdr.length && !tbl.lines.length))) {
        if (tbl && tbl.hdr.length && tbl.lines.length) flush();   // tiêu đề sau số liệu → bảng mới
        if (!tbl) tbl = { lines: [], hdr: [] };
        if (!tbl.hdr.length) tbl.hdr = tbl.lines.filter(x => x.hdrLike && x.page === l.page && x.y - l.y <= 20);
        tbl.lines = [];                                          // dòng lẻ khác trước tiêu đề (chữ "o" của °C…) bỏ
        tbl.hdr.push(l); tbl.cols = headerCols(tbl.hdr);
        return;
      }
      l.hdrLike = hdrLike;
      if (!tbl) tbl = { lines: [], hdr: [] };
      tbl.lines.push(l);
    });
    flush();
    return blocks;
  }

  // ---------------------------------------------------------------- trang 1
  const HEAD = [
    ['meta.project', /\(Project\)\s*:\s*(.*)$/i],
    ['meta.site', /\(Site\)\s*:\s*(.*)$/i],
    ['meta.manuf', /\(Manufacturer\)\s*:\s*(.*)$/i],
    ['meta.serial', /\(Serial[^)]*\)\s*:\s*(.*)$/i],
    ['meta.year', /\(Year of manufacture\)\s*:\s*(.*)$/i],
    ['meta.type', /\(Type\)\s*:\s*(.*)$/i],
    ['meta.burden', /\(Burden\)\s*:\s*(.*)$/i],
    ['meta.voltage', /\(Rated voltage\)\s*:\s*(.*)$/i],
    ['meta.current', /\(Rated current\)\s*:\s*(.*)$/i],
    ['meta.class', /\(Class\)\s*:\s*(.*)$/i],
    ['meta.ratio', /\(Ratio\)\s*:\s*(.*)$/i],
    ['meta.reason', /\(Purpose of test\)\s*:\s*(.*)$/i],
    ['meta.date', /\(Date\)\s*:\s*(.*)$/i],
    ['meta.remark', /\(Remark\)\s*:\s*(.*)$/i],
    ['meta.conclusion', /\(Conclusion\)\s*:\s*(.*)$/i],
  ];
  // Bảng hạng mục trang 1: hàng có "n. …" → cột cuối là đánh giá
  const SUM_SEC = { 1: 'visual', 5: 'pol' };

  function normDate(s) {
    const t = String(s || '');
    let m = t.match(/(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})/);
    if (!m) m = t.match(/ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})/i);
    return m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : '';
  }

  function readHead(rows, v, sumEval) {
    rows.forEach(row => row.forEach((cell, ci) => {
      const t = str(cell);
      HEAD.forEach(([k, re]) => { const m = t.match(re); if (m && !v[k]) v[k] = str(m[1]); });
      const tm = t.match(/\(Temp\.?\)\s*=\s*([-\d.,]+)/i); if (tm) v['meta.ambT'] = tm[1];
      const hm = t.match(/\(Humidity\)\s*=\s*([\d.,]+)/i); if (hm) v['meta.hum'] = hm[1];
      const sm = ci === 0 && t.match(/^(\d)\.\s/);
      if (sm && SUM_SEC[sm[1]] && row.length >= 3) sumEval[SUM_SEC[sm[1]]] = first(row[row.length - 1]);
    }));
    // đơn vị ghi kèm trong ô → bỏ (app tự thêm khi xuất)
    const cut = (k, re) => { if (v[k]) v[k] = str(v[k].replace(re, '')); };
    cut('meta.burden', /\s*VA\s*$/i); cut('meta.voltage', /\s*kV\s*$/i); cut('meta.current', /\s*A\s*$/); cut('meta.ratio', /\s*\(?\s*A\s*\/\s*A\s*\)?\s*$/i);
    if (v['meta.date']) v['meta.date'] = normDate(v['meta.date']) || v['meta.date'];
    if (v['meta.reason']) v['meta.reason'] = Common.optionOf(v['meta.reason'], TiSchema.REASONS);
    // "Số chế tạo": 3 pha cách nhau dấu phẩy / chấm phẩy → A, B, C; có BBTN dùng "/" (chỉ nhận khi tách được đúng 3 số)
    let sn = String(v['meta.serial'] || '').split(/[,;]/).map(str).filter(Boolean);
    if (sn.length === 1) { const sl = sn[0].split('/').map(str).filter(Boolean); if (sl.length === 3) sn = sl; }
    delete v['meta.serial'];
    ['meta.serial', 'meta.serialB', 'meta.serialC'].forEach((k, i) => { if (sn[i]) v[k] = sn[i]; });
    return sn.length;
  }

  // ---------------------------------------------------------------- đề mục kết quả
  const SECS = [
    ['visual', /^Kiểm tra bên ngoài/i], ['ir', /^Đo điện trở cách điện/i], ['tgd', /^Hệ số tổn hao điện môi/i], ['ex', /^Đặc tính từ ho[áa]/i],
    ['pol', /^Kiểm tra ký hiệu đầu cực/i], ['ratio', /^Tỷ số biến/i], ['dcr', /^Điện trở một chiều/i], ['hv', /^Thí nghiệm điện thế xoay chiều/i],
    ['end', /^THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing instruments/i],
  ];
  const T_OF = /t\s*=\s*([-\d.,]+)\s*o?\s*C/i;

  function parse(blocks, fileName) {
    const v = {}, cfg = EquipmentTypes.get('TI').defaultCfg(), warnings = [], sumEval = {};
    let sec = null, headDone = false, nSerial = 0, exPhase = null, exPend = null, exNoPhase = false, nominals = 0, dcrNote = '';
    const taps = {}, lbl = {};
    let maxW = 0;
    const seeW = (w, s) => { maxW = Math.max(maxW, w); if (s) (taps[w] = taps[w] || new Set()).add(s); };
    const put = (k, x) => { x = str(x); if (x && x !== '/' && x !== '-') v[k] = x; };
    const tgdSeen = { 'tgd.s1': new Set(), 'tgd.s2': new Set() };
    let visualNext = false;

    blocks.forEach(b => {
      if (b.type === 'p') {
        const t = str(b.text);
        if (!t) return;
        const hit = SECS.find(([, re]) => re.test(t));
        if (hit) {
          sec = hit[0];
          visualNext = sec === 'visual';
          const tm = t.match(T_OF);
          if (sec === 'ir' && tm) v['ir.t'] = tm[1];
          if (sec === 'tgd' && tm) v['tgd.t'] = tm[1];
          if (sec === 'dcr') {
            // bảng R một chiều ghi giá trị đã quy về nhiệt độ quy đổi (mẫu đơn vị "t = 75 oC"; app xuất "t = 30 oC, quy đổi về 75 oC")
            const ref = t.match(/quy\s*đổi\s*về\s*([\d.,]+)/i);
            const at = ref ? ref[1] : tm ? tm[1] : '';
            if (at) v['dcr.t'] = at;
            if (ref && tm) dcrNote = `R một chiều trong BBTN đã quy về ${ref[1]} °C (đo ở ${tm[1]} °C): ghi nhiệt độ đo ${ref[1]} °C để giữ đúng giá trị.`;
          }
          if (sec === 'pol') { const m = t.match(/markings\)\s*:\s*(.*)$/i); if (m && str(m[1])) v['pol.text'] = str(m[1]); }
          return;
        }
        if (visualNext && sec === 'visual') { v['visual.text'] = t; visualNext = false; return; }
        // nhiệt độ đo ghi dòng riêng dưới đề mục ("Đo ở nhiệt độ t = 32 oC"; PDF tách chữ "o" lên dòng trên → "t = 32 C")
        const tl = /nhiệt độ|temp/i.test(t) && t.match(/t\s*=\s*([-\d.,]+)/i);
        if (tl && (sec === 'ir' || sec === 'tgd') && !v[`${sec}.t`]) { v[`${sec}.t`] = tl[1]; return; }
        if (tl && sec === 'dcr' && !v['dcr.t']) {
          const ref = t.match(/quy\s*đổi\s*về\s*([\d.,]+)/i);
          v['dcr.t'] = ref ? ref[1] : tl[1];
          if (ref) dcrNote = `R một chiều trong BBTN đã quy về ${ref[1]} °C (đo ở ${tl[1]} °C): ghi nhiệt độ đo ${ref[1]} °C để giữ đúng giá trị.`;
          return;
        }
        if (sec === 'pol' && !v['pol.text'] && /cực tính|P1|S1/i.test(t)) { v['pol.text'] = t; return; }
        const pm = sec === 'ex' && t.match(/^\+?\s*Pha\s+([ABC])\b/i);
        if (pm) { exPhase = pm[1].toUpperCase(); exPend = null; }
        return;
      }
      const rows = b.rows;
      if (!headDone && rows.some(r => r.some(c => /BIÊN BẢN THÍ NGHIỆM|test report/i.test(c)))) {
        nSerial = readHead(rows, v, sumEval); headDone = true; return;
      }
      if (sec === 'ir') rows.forEach(r => {
        const l = first(r[0]);
        const k = /^Sơ cấp/i.test(l) ? 'p' : (l.match(/^Thứ cấp\s*(\d)/i) || [])[1] ? `w${l.match(/^Thứ cấp\s*(\d)/i)[1]}` : null;
        if (!k || r.length < 4) return;
        if (k !== 'p') seeW(+k.slice(1));
        lbl[k] = l;
        PH.forEach((ph, i) => put(`ti.ir.${k}.${ph}`, first(r[1 + i])));
      });
      if (sec === 'tgd') rows.forEach(r => {
        const ph = first(r[0]).toUpperCase();
        if (!PH.includes(ph) || r.length < 4) return;
        const d = first(r[4]);
        let g = /UST/i.test(d) ? 'tgd.s2' : 'tgd.s1';
        if (tgdSeen[g].has(ph)) g = g === 'tgd.s1' ? 'tgd.s2' : 'tgd.s1';
        tgdSeen[g].add(ph);
        put(`${g}.${ph}.u`, first(r[1])); put(`${g}.${ph}.tgd`, first(r[2])); put(`${g}.${ph}.c`, first(r[3])); put(`${g}.${ph}.d`, d);
      });
      if (sec === 'ex') {
        // BBTN không ghi "+ Pha X" trước bảng từ hóa: coi là pha A (bảng nối tiếp ngắt trang giữ pha đang đọc)
        if (!exPhase) { exPhase = 'A'; exNoPhase = true; }
        rows.forEach(r => {
          const l = first(r[0]);
          if (/U\s*\(V\)/i.test(l)) { exPend = r.slice(1); return; }
          const m = str(r[0]).replace(/\s+/g, '').match(/^(\d)S1[-–](\d)?S(\d)$/i);
          if (!m || !exPhase) return;
          const w = +m[1];
          seeW(w);
          (exPend || []).forEach((x, i) => { if (i < 4) put(`ti.ex.${exPhase}.w${w}u.p${i + 1}`, first(x)); });
          r.slice(1).forEach((x, i) => { if (i < 4) put(`ti.ex.${exPhase}.w${w}i.p${i + 1}`, first(x)); });
          exPend = null;
        });
      }
      if (sec === 'ratio' || sec === 'dcr') rows.forEach(r => {
        const m = r.length >= 5 && str(r[1]).replace(/\s+/g, '').match(/^(\d)S1[-–](\d)?S(\d)$/i);
        if (!m) return;
        const w = +m[1], s = +m[3], k = `w${w}s${s}`;
        // đầu phân dòng chỉ tính khi hàng có số liệu (mẫu in sẵn đủ S2…S6, hàng không dùng để trống)
        const vals = sec === 'dcr' ? [2, 3, 4] : [2, 4, 6];
        seeW(w, vals.some(i => isNum(first(r[i]))) ? s : 0);
        if (sec === 'dcr') { PH.forEach((ph, i) => put(`ti.dcr.${k}.${ph}`, first(r[2 + i]))); return; }
        PH.forEach((ph, i) => put(`ti.ratio.${k}.${ph}`, first(r[2 + 2 * i])));
        // tỷ số định mức (BBTN cũ không ghi): suy từ tỷ số đo và sai số % của các pha, làm tròn số nguyên
        if (v[`ti.ratio.${k}.n`]) return;
        const est = PH.map((ph, i) => { const m2 = toN(r[2 + 2 * i]), e = toN(r[3 + 2 * i]); return Number.isFinite(m2) && Number.isFinite(e) ? m2 / (1 + e / 100) : NaN; })
          .filter(Number.isFinite);
        if (!est.length) return;
        const n = Math.round(est.reduce((a, x) => a + x, 0) / est.length);
        if (n > 0 && est.every(x => Math.abs(x - n) / n < 0.002)) { v[`ti.ratio.${k}.n`] = String(n); nominals++; }
      });
      if (sec === 'hv') {
        const head = rows[0] || [];
        const col = re => head.findIndex(c => re.test(str(c)));
        const cU = col(/Điện áp|voltage/i), cT = col(/Thời gian|time/i), cR = col(/Kết quả|Conclu|Result/i);
        const minutes = cT >= 0 && /phút|min/i.test(str(head[cT]));
        rows.slice(1).forEach(r => {
          const ph = first(r[0]).toUpperCase();
          if (!PH.includes(ph)) return;
          if (cU >= 0) put(`hv.meas.${ph}.u`, first(r[cU]));
          if (cT >= 0 && isNum(first(r[cT]))) put(`hv.meas.${ph}.t`, String(minutes ? toN(first(r[cT])) * 60 : toN(first(r[cT]))));
          if (cR >= 0) put(`hv.meas.${ph}.res`, first(r[cR]));
        });
      }
    });

    // cấu hình cuộn theo số liệu đọc được
    if (maxW) cfg.cores = TiSchema.clampCores(maxW);
    Object.entries(taps).forEach(([w, set]) => {
      const list = [...set].sort((a, b) => a - b).join(',');
      if (list !== TiSchema.DEFAULT_TAPS) cfg.taps[`w${w}`] = list;
    });
    // nhãn hàng cách điện theo BBTN (vd "Thứ cấp 1 – (TC 2, 3, 4 + Vỏ)")
    const lblIr = {};
    Object.entries(lbl).forEach(([k, l]) => { lblIr[k] = l; });
    if (Object.keys(lblIr).length) cfg.lbl_ir = lblIr;
    ['visual', 'pol'].forEach(id => { const e = sumEval[id]; if (/^Đạt$|^Không đạt$/i.test(e || '')) v[`${id}.eval`] = /^Không/i.test(e) ? 'Không đạt' : 'Đạt'; });

    const count = Object.keys(v).filter(k => /^(ti\.|tgd\.s|hv\.meas)/.test(k) && !/\.d$|\.n$/.test(k)).length;
    if (dcrNote) warnings.push(dcrNote);
    if (exNoPhase) warnings.push('Bảng từ hóa không ghi "+ Pha X" — đã đọc là pha A, soát lại.');
    if (nominals) warnings.push(`Tỷ số định mức ${nominals} hàng suy từ tỷ số đo và sai số trong BBTN — soát lại theo nameplate.`);
    if (nSerial > 0 && nSerial < 3) warnings.push(`Chỉ đọc được ${nSerial} số chế tạo — bổ sung số chế tạo pha còn thiếu.`);
    if (!String(v['meta.serial'] || '').trim()) warnings.push('Không đọc được số chế tạo — nhập tay trước khi lưu CSDL');
    if (!Common.isoDate(v['meta.date'])) warnings.push(`Không đọc được ngày thí nghiệm${v['meta.date'] ? ` (“${v['meta.date']}”)` : ''} — cần dạng dd/mm/yyyy`);
    if (!headDone) warnings.push('Không thấy bảng thông tin chung "BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN" — kiểm tra file có đúng BBTN TI không');
    if (count < 5) warnings.push(`Chỉ đọc được ${count} ô số liệu — kiểm tra file có đúng mẫu BBTN TI không`);
    const state = {
      type: 'TI', v, cfg: EquipmentTypes.get('TI').normalizeCfg(cfg), sum: { tick: {}, ev: {} }, att: {}, created: new Date().toISOString(),
      imported: { file: fileName, layout: 'TI', at: new Date().toISOString() },
    };
    return { state, layout: 'TI', count, warnings };
  }

  // Đọc thẳng DocxTemplate (dùng ở trang Nhập BBTN cũ)
  function read(tpl, fileName) {
    const blocks = blocksOf(tpl);
    if (!blocks.some(b => b.type === 'table' && b.rows.some(r => r.some(c => /BIẾN\s+DÒNG/i.test(c)))))
      throw new Error(`${fileName}: không phải BBTN biến dòng điện (không thấy "BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN")`);
    return parse(blocks, fileName);
  }

  // PDF (trang = mảng { str, x, y, w } từ PdfText): dựng khối rồi đọc như .docx
  function readPdf(pages, fileName, opts) {
    const blocks = blocksOfPdf(pages);
    if (!blocks.some(b => b.type === 'table' && b.rows.some(r => r.some(c => /BIẾN\s+DÒNG/i.test(c)))))
      throw new Error(`${fileName}: không phải BBTN biến dòng điện (không thấy "BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN")`);
    const out = parse(blocks, fileName);
    out.layout = 'TI';
    if (opts && opts.ocr) out.warnings.push('PDF scan: số liệu đọc qua OCR có thể sai chữ số hoặc lệch cột — soát kỹ từng bảng.');
    return out;
  }

  window.TiImportReport = { read, readPdf, parse, blocksOf, blocksOfPdf, normDate };
})();
