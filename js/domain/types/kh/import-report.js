// Kháng điện dầu (KH) — đọc ngược BBTN kháng cũ dạng PDF (mẫu BBTN kháng dầu 500 kV của đơn vị, 3 pha chung hoặc từng máy
// của tổ 3 pha rời) thành biên bản của app để soát và lưu CSDL làm lịch sử / giá trị tham chiếu (C107 GĐ 3.6).
// Bảng kháng có ô gộp nhiều tầng (sứ: kiểu loại 3 dòng, U đo / sơ đồ đo gộp 2 hàng) nên không dựng bảng chung (ReportBlocks)
// mà đọc thẳng toạ độ chữ: mỗi bảng lấy tâm cột từ dòng tiêu đề (A B C N, R15 R60…, AN BN CN, Pha A…, Tỷ số đo / Sai số),
// số liệu gán vào cột gần nhất; hàng theo nhãn bên trái (gần nhất theo chiều dọc) hoặc nhãn đang chờ ("Thứ cấp k", "Lõi từ - Vỏ").
// Bảng "quy đổi về 20 °C" app tự tính nên bỏ qua.
//   parseLines(lines, fileName) → { state, layout: 'KH', count, warnings } — hàm thuần; dòng = { page, y, chunks: [{ t, x0, x1, cx }] }
(function () {
  'use strict';

  const COLS4 = ['A', 'B', 'C', 'N'];
  const str = x => String(x ?? '').replace(/\s+/g, ' ').trim();
  const isNum = s => /^[-+]?\d+(?:[.,]\d+)?$/.test(str(s));
  const numOf = s => { const m = str(s).match(/-?\d+(?:[.,]\d+)?/); return m ? m[0] : ''; };
  const textOf = l => l.text || str(l.chunks.map(c => c.t).join(' '));
  const nearest = (cols, cx) => cols.reduce((bi, c, i) => (Math.abs(c.cx - cx) < Math.abs(cols[bi].cx - cx) ? i : bi), 0);
  const TITLE = /BIÊN\s+BẢN\s+THÍ\s+NGHIỆM\s+KHÁNG/i;

  // ---------------------------------------------------------------- trang 1
  // nhãn tiếng Việt của ô kế tiếp trên cùng dòng (PDF gộp "Hãng sản xuất (…): X Số chế tạo (…): Y" thành một mẩu)
  const NEXT = /\s+(Số chế tạo|Kiểu loại|Điện áp định mức|Tổ đấu dây|Ngày thí nghiệm|Độ ẩm|Năm sản xuất|Công suất|Dòng định mức|Hãng sản xuất|Vị trí lắp đặt)\s*\(.*$/i;
  const HEAD = [
    ['meta.project', /\(Project\)\s*:\s*(.*)$/i], ['meta.site', /\(Site\)\s*:\s*(.*)$/i],
    ['meta.manuf', /\(Manufacturer\)\s*:\s*(.*)$/i], ['meta.serial', /\(Serial[^)]*\)\s*:\s*(.*)$/i],
    ['meta.year', /\(Year of manufacture\)\s*:\s*(.*)$/i], ['meta.type', /\(Type\)\s*:\s*(.*)$/i],
    ['meta.power', /\(Rated power\)\s*:\s*(.*)$/i], ['meta.voltage', /\(Rated voltage\)\s*:\s*(.*)$/i],
    ['meta.current', /\(Rated current\)\s*:\s*(.*)$/i], ['meta.vector', /\(Vector group\)\s*:\s*(.*)$/i],
    ['meta.reason', /\(Purpose of test\)\s*:\s*(.*)$/i], ['meta.date', /\(Date\)\s*:\s*(.*)$/i],
    ['meta.remark', /\(Remark\)\s*:\s*(.*)$/i], ['meta.conclusion', /\(Conclusion\)\s*:\s*(.*)$/i],
  ];
  function normDate(s) {
    const t = String(s || '');
    let m = t.match(/(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})/);
    if (!m) m = t.match(/ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})/i);
    return m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : t;
  }
  function readHead(lines, v) {
    lines.forEach(l => {
      l.chunks.forEach(c => {
        const t = str(c.t);
        HEAD.forEach(([k, re]) => {
          if (v[k]) return;
          const m = t.match(re);
          if (m) v[k] = str(m[1].replace(NEXT, ''));
        });
        // chữ ô kế tiếp còn trong cùng mẩu: đọc tiếp phần sau
        const rest = t.match(NEXT);
        if (rest) HEAD.forEach(([k, re]) => { const m = rest[0].match(re); if (m && !v[k]) v[k] = str(m[1].replace(NEXT, '')); });
        const tm = t.match(/\(Temp\.?\)\s*=\s*(-?[\d.,]+)/i); if (tm) v['meta.ambT'] = tm[1];
        const hm = t.match(/\(Humidity\)\s*=\s*([\d.,]+)/i); if (hm) v['meta.hum'] = hm[1];
      });
      // bảng hạng mục: "1. Kiểm tra bên ngoài … ✓ Đạt"
      if (/^1\.\s*Kiểm tra bên ngoài/i.test(textOf(l))) {
        const e = l.chunks.map(c => str(c.t)).find(t => /^(Đạt|Không đạt)$/i.test(t));
        if (e) v['visual.eval'] = /^Không/i.test(e) ? 'Không đạt' : 'Đạt';
      }
    });
    const cut = (k, re) => { if (v[k]) v[k] = str(v[k].replace(re, '')); };
    cut('meta.power', /\s*\(?\s*MVA[Rr]?\s*\)?\s*$/); cut('meta.voltage', /\s*\(?\s*kV\s*\)?\s*$/i); cut('meta.current', /\s*\(?\s*A\s*\)?\s*$/);
    if (v['meta.date']) v['meta.date'] = normDate(v['meta.date']);
    if (v['meta.reason']) v['meta.reason'] = Common.optionOf(v['meta.reason'], KhSchema.REASONS);
    Object.keys(v).forEach(k => { if (/^meta\./.test(k) && !v[k]) delete v[k]; });
  }

  // ---------------------------------------------------------------- đề mục kết quả (số thứ tự có thể không có: BBTN app xuất)
  const SECS = [
    ['visual', /^(?:\d+\.\s*)?Kiểm tra bên ngoài\s*\(Visual/i], ['ir', /^(?:\d+\.\s*)?Đo điện trở cách điện\s*\(Measurement of insulation/i],
    ['bushing', /^(?:\d+\.\s*)?(?:Trị số tgδ các sứ|Trị số(?!.*(?:quy đổi|corrected)).*\(\s*tgδ of (?:the )?bushings)/i], ['wtgd', /^(?:\d+\.\s*)?(?:Trị số tgδ các cuộn dây|Trị số(?!.*(?:quy đổi|corrected)).*\(\s*tgδ of (?:the )?windings)/i],
    ['dcr', /^(?:\d+\.\s*)?Điện trở một chiều các cuộn dây/i], ['imp', /^(?:\d+\.\s*)?Đo trở kháng/i],
    ['moisture', /^(?:\d+\.\s*)?Đo hàm lượng ẩm/i], ['bct', /^(?:\d+\.\s*)?Kiểm tra biến dòng chân sứ/i],
    ['end', /THIẾT\s+BỊ\s+THÍ\s+NGHIỆM|Testing instruments|^\(\(END\)\)$/i],
  ];
  const BCT_SUB = /^([a-f])\.\s/;                 // a. … f.
  const BCT_N = /có\s+(\d)\s+cuộn/i;               // "b.2 Biến dòng có 5 cuộn nhị thứ"
  const T_LINE = /nhiệt độ\s*:?\s*(?:t\s*=\s*)?(-?\d+(?:[.,]\d+)?)/i;
  const CORR = /quy đổi về 20/i;

  // ---------------------------------------------------------------- bảng
  // 2. Cách điện: cột R15 R60 R600 Kht PI U; hàng theo nhãn đang chờ (cuộn dây / lõi / gông / lõi–gông)
  function irTable(lines, v) {
    let cols = null, uCx = null, row = 'w';
    lines.forEach(l => {
      const t = textOf(l);
      const u = l.chunks.find(c => /^Điện áp đo/i.test(c.t)); if (u) uCx = u.cx;
      const rs = l.chunks.filter(c => c.t === 'R');
      if (rs.length >= 3) {
        const k = l.chunks.find(c => c.t === 'K'), pi = l.chunks.find(c => c.t === 'PI');
        cols = [{ k: 'r15', cx: rs[0].cx }, { k: 'r60', cx: rs[1].cx }, { k: 'r600', cx: rs[2].cx }];
        if (k) cols.push({ k: 'kht', cx: k.cx }); if (pi) cols.push({ k: 'pi', cx: pi.cx });
        if (uCx) cols.push({ k: 'u', cx: uCx });
        return;
      }
      // OCR MinerU: tiêu đề liền chỉ số trong một ô (R15", R60", R600", Kht)
      const rx = l.chunks.map(c => ({ m: str(c.t).match(/^(R\s*(15|60|600)|K\s*ht|PI)\b/i), cx: c.cx })).filter(x => x.m);
      if (rx.filter(x => x.m[2]).length >= 2) {
        cols = rx.map(x => ({ k: x.m[2] ? `r${x.m[2]}` : /^K/i.test(x.m[1]) ? 'kht' : 'pi', cx: x.cx }));
        if (uCx) cols.push({ k: 'u', cx: uCx });
        return;
      }
      // chỉ số dưới của tiêu đề (R₁₅ R₆₀ R₆₀₀ Kₕₜ) là dòng riêng: "15 60 600 ht"
      if (l.chunks.some(c => c.t === 'ht') || (l.chunks.length && l.chunks.every(c => /^(15|60|600|ht|'')$/.test(str(c.t))))) return;
      if (/^Lõi từ\s*-\s*Gông từ/i.test(t)) row = 'cc';
      else if (/^Lõi từ\s*-\s*Vỏ/i.test(t)) row = 'core';
      else if (/^Gông từ\s*-\s*Vỏ/i.test(t)) row = 'clamp';
      else if (/^\([A-Z,\s]+\)\s*[–-]\s*Vỏ/.test(t)) row = 'w';
      if (!cols) return;
      l.chunks.filter(c => isNum(c.t)).forEach(c => {
        const k = cols[nearest(cols, c.cx)].k;
        if (k === 'kht' || k === 'pi') return;                    // app tự tính
        if (row === 'w') v[`kh.ir.w.${k}`] = c.t;
        else if (k === 'r60' || k === 'u') v[`kh.core.${row}.${k}`] = c.t;
      });
    });
  }

  // 3. Sứ: cột A B C N + U đo + sơ đồ đo; hàng theo nhãn trái gần nhất. U / sơ đồ gộp 2 hàng (tgδ + C) → theo nhóm lõi–ty sứ / ty sứ–vỏ
  const B_LABEL = [['type', /^Kiểu loại/i], ['manuf', /^Hãng sản xuất/i], ['serial', /^Số chế tạo/i], ['tgd', /^tgδ/i], ['c1', /^C1\b/i], ['c2', /^C2\b/i], ['r', /^Rc[đd]/i]];
  function bushingTable(lines, v) {
    const hdr = lines.find(l => l.chunks.filter(c => COLS4.includes(c.t)).length >= 2);
    if (!hdr) return;
    const cols = hdr.chunks.filter(c => COLS4.includes(c.t)).map(c => ({ k: c.t, cx: c.cx }));
    const kv = lines.flatMap(l => l.chunks).find(c => /^\(kV\)$/i.test(c.t)) || lines.flatMap(l => l.chunks).find(c => /^Điện áp đo/i.test(c.t));
    const sd = lines.flatMap(l => l.chunks).find(c => /^Sơ đồ đo/i.test(c.t));
    if (kv) cols.push({ k: 'u', cx: kv.cx });
    if (sd) cols.push({ k: 'd', cx: sd.cx });
    const left = Math.min(...cols.map(c => c.cx)) - 25;
    const body = lines.filter(l => l.page > hdr.page || (l.page === hdr.page && l.y < hdr.y));
    // nhãn hàng: lần thứ hai của "tgδ" / "Rcđ" thuộc nhóm ty sứ – vỏ
    const labels = [], seen = {};
    body.forEach(l => l.chunks.forEach(c => {
      if (c.cx >= left) return;
      const hit = B_LABEL.find(([, re]) => re.test(str(c.t)));
      if (!hit) return;
      let k = hit[0];
      if (k === 'tgd' || k === 'r') { seen[k] = (seen[k] || 0) + 1; k = `${k}${seen[k] > 1 ? 2 : 1}`; }
      labels.push({ k, page: l.page, y: l.y });
    }));
    const tgd2 = labels.find(x => x.k === 'tgd2');
    const group = l => (!tgd2 || l.page < tgd2.page || (l.page === tgd2.page && l.y > tgd2.y + 6) ? 1 : 2);
    const texts = {};
    body.forEach(l => l.chunks.forEach(c => {
      const t = str(c.t);
      if (c.cx < left || !t || t === '/' || /^\((Phase|Test)|^voltage\)$/i.test(t)) return;
      const k = cols[nearest(cols, c.cx)].k;
      if (k === 'u' || k === 'd') {
        const g = group(l);
        const onR = labels.some(x => /^r\d$/.test(x.k) && x.page === l.page && Math.abs(x.y - l.y) <= 4);
        if (k === 'd') { if (/^(UST|GAR|GST|GND)/i.test(t)) v[`kh.b.tgd${g}.d`] = t.toUpperCase(); return; }
        if (isNum(t)) v[`kh.b.${onR ? 'r' : 'tgd'}${g}.u`] = t;
        return;
      }
      const same = labels.filter(x => x.page === l.page);
      if (!same.length) return;
      const lab = same.reduce((b, x) => (Math.abs(x.y - l.y) < Math.abs(b.y - l.y) ? x : b));
      if (['type', 'manuf', 'serial'].includes(lab.k)) (texts[`${lab.k}.${k}`] = texts[`${lab.k}.${k}`] || []).push({ y: l.y, page: l.page, t });
      else if (isNum(t) && !v[`kh.b.${lab.k}.${k}`]) v[`kh.b.${lab.k}.${k}`] = t;
    }));
    Object.entries(texts).forEach(([key, arr]) => {
      const [r, c] = key.split('.');
      v[`kh.b.${r}.${c}`] = arr.sort((a, b) => a.page - b.page || b.y - a.y).map(x => x.t).join(' ').replace(/-\s+(?=\d)/g, '-');
    });
  }

  // 4. tgδ cuộn dây: cột tgδ, C, U, sơ đồ
  function wtgdTable(lines, v) {
    let cols = null;
    lines.forEach(l => {
      const ch = l.chunks;
      const tg = ch.find(c => /^tgδ/i.test(c.t)), cp = ch.find(c => /^C \(pF\)|^\(Capacitance\)/i.test(c.t));
      if (tg && cp) {
        cols = [{ k: 'tgd', cx: tg.cx }, { k: 'c', cx: cp.cx }];
        const u = ch.find(c => /Điện áp đo/i.test(c.t)), d = ch.find(c => /^Sơ đồ/i.test(c.t));
        if (u) cols.push({ k: 'u', cx: u.cx }); if (d) cols.push({ k: 'd', cx: d.cx });
        return;
      }
      if (!cols) return;
      ch.forEach(c => {
        const t = str(c.t), k = cols[nearest(cols, c.cx)].k;
        if (k === 'd' && /^(GND|UST|GST)/i.test(t)) v['kh.wtgd.w.d'] = t.toUpperCase();
        else if (k !== 'd' && isNum(t) && !v[`kh.wtgd.w.${k}`]) v[`kh.wtgd.w.${k}`] = t;
      });
    });
  }

  // 5. R một chiều: tiêu đề có AN, BN, CN hai lần (cột số đo bên trái, cột ∆R bên phải) và (A,B,C)
  function dcrTable(lines, v) {
    const heads = lines.flatMap(l => l.chunks).filter(c => /^[ABC]N$|\(A,B,C\)/.test(str(c.t)));
    if (!heads.length) return;
    const cols = [];
    ['A', 'B', 'C'].forEach(p => {
      const hs = heads.filter(c => str(c.t) === `${p}N`).sort((a, b) => a.cx - b.cx);
      hs.forEach((c, i) => cols.push({ k: i === 0 ? p : '', cx: c.cx }));
    });
    heads.filter(c => /\(A,B,C\)/.test(c.t)).forEach(c => cols.push({ k: '', cx: c.cx }));
    if (!cols.some(c => c.k)) return;
    const hdrY = Math.min(...lines.filter(l => l.chunks.some(c => heads.includes(c))).map(l => l.y));
    lines.forEach(l => {
      if (l.y >= hdrY && l.page === lines[0].page) return;
      l.chunks.filter(c => isNum(c.t)).forEach(c => { const k = cols[nearest(cols, c.cx)].k; if (k && !v[`kh.dcr.m.${k}`]) v[`kh.dcr.m.${k}`] = c.t; });
    });
  }

  // 6. Trở kháng: cột AN, BN, CN
  function impTable(lines, v) {
    const cols = lines.flatMap(l => l.chunks).filter(c => /^[ABC]N$/.test(str(c.t))).map(c => ({ k: c.t[0], cx: c.cx }));
    if (!cols.length) return;
    lines.forEach(l => l.chunks.filter(c => isNum(c.t)).forEach(c => { const k = cols[nearest(cols, c.cx)].k; if (!v[`kh.imp.z.${k}`]) v[`kh.imp.z.${k}`] = c.t; }));
  }

  // 8b / 8f: cột "Pha A … Pha N"
  const phaseCols = l => l.chunks.map(c => ({ m: str(c.t).match(/^Pha\s*([ABCN])\b/i), cx: c.cx })).filter(x => x.m).map(x => ({ k: x.m[1].toUpperCase(), cx: x.cx }));

  // ---------------------------------------------------------------- đọc
  function parseLines(lines, fileName) {
    const T = EquipmentTypes.get('KH');
    const v = {}, cfg = T.defaultCfg(), warnings = [];
    const start = lines.findIndex(l => /KẾT\s+QUẢ\s+THÍ\s+NGHIỆM|TESTING\s+RESULTS/i.test(textOf(l)));
    const headLines = start < 0 ? lines.filter(l => l.page === 0) : lines.slice(0, start);
    const headOk = headLines.some(l => TITLE.test(textOf(l)));
    readHead(headLines, v);

    // tách thân thành đề mục; BCT tách tiếp theo a. … f. và số cuộn
    const sec = {}, bct = [];
    let cur = null, sub = null, nCur = 0;
    (start < 0 ? [] : lines.slice(start + 1)).forEach(l => {
      const t = textOf(l);
      const hit = SECS.find(([, re]) => re.test(t));
      if (hit) { cur = hit[0]; sub = null; nCur = 0; if (cur !== 'end') sec[cur] = sec[cur] || []; return; }
      if (!cur || cur === 'end') return;
      if (cur === 'bct') {
        const sm = t.match(BCT_SUB);
        if (sm) { sub = sm[1]; nCur = 0; bct.push({ sub, n: 0, head: t, lines: [] }); return; }
        const nm = t.match(/^[b-f]\.\d\s/) && t.match(BCT_N);
        if (nm) { nCur = +nm[1]; bct.push({ sub, n: nCur, head: t, lines: [] }); return; }
        if (bct.length) bct[bct.length - 1].lines.push(l);
        return;
      }
      sec[cur].push(l);
    });
    // phần đo (trước dòng "quy đổi về 20 °C"); nhiệt độ đo; dòng chữ
    const measured = (id, onCorr) => {
      const ls = sec[id] || [];
      const k = ls.findIndex(l => CORR.test(textOf(l)));
      if (k >= 0 && onCorr) onCorr(textOf(ls[k]));
      return k < 0 ? ls : ls.slice(0, k);
    };
    const tempOf = (ls, key) => { const l = ls.find(x => T_LINE.test(textOf(x))); if (l) v[key] = textOf(l).match(T_LINE)[1]; };
    const plain = ls => ls.map(textOf).filter(t => t && !/^o$/i.test(t) && !T_LINE.test(t)).join(' ');

    if (sec.visual) { const t = plain(sec.visual); if (t) v['visual.text'] = t; }
    if (sec.ir) { const ls = measured('ir'); tempOf(ls, 'ir.t'); irTable(ls, v); }
    if (sec.bushing) {
      const ls = measured('bushing', t => { const m = t.match(/loại\s+s\S+\s*:\s*([A-Za-z]+)/i); if (m && KhSchema.BTYPES.includes(m[1].toUpperCase())) v['b.btype'] = m[1].toUpperCase(); });
      tempOf(ls, 'b.t'); bushingTable(ls, v);
    }
    if (sec.wtgd) { const ls = measured('wtgd'); tempOf(ls, 'wtgd.t'); wtgdTable(ls, v); }
    if (sec.dcr) { const ls = sec.dcr; tempOf(ls, 'dcr.t'); dcrTable(ls.filter(l => !T_LINE.test(textOf(l))), v); }
    if (sec.imp) impTable(sec.imp, v);
    if (sec.moisture) { const t = plain(sec.moisture); if (numOf(t)) v['moist.val'] = numOf(t); }

    // 8. BCT
    const nUsed = new Set(), ratio = [], dcr = [];
    let exData = false;
    bct.forEach(b => {
      if (!b.n) {
        if (b.sub === 'a') { const t = plain(b.lines); if (t) v['bct.visual'] = t; }
        if (b.sub === 'b') { const m = b.head.match(/t\s*=\s*(-?\d+(?:[.,]\d+)?)/i); if (m) v['bct.t_ir'] = m[1]; }
        if (b.sub === 'd') { const t = plain(b.lines); if (t) v['bct.polarity'] = t; }
        if (b.sub === 'f') { const l = b.lines.find(x => T_LINE.test(textOf(x))); if (l) v['bct.t_dcr'] = textOf(l).match(T_LINE)[1]; }
        return;
      }
      const hdr = b.lines.find(l => phaseCols(l).length >= 2);
      if (b.sub === 'c') { if (b.lines.some(l => l.chunks.some(c => isNum(c.t)))) exData = true; return; }
      if (!hdr) return;
      const ph = phaseCols(hdr), minX = Math.min(...ph.map(p => p.cx)) - 35;
      if (b.sub === 'b') {
        let w = 0;
        b.lines.forEach(l => {
          const m = textOf(l).match(/Thứ cấp\s*(\d)/i); if (m) w = +m[1];
          if (!w) return;
          l.chunks.filter(c => isNum(c.t) && c.cx > minX).forEach(c => { v[`bct.ir.w${w}.${ph[nearest(ph, c.cx)].k}`] = c.t; nUsed.add(b.n); });
        });
      }
      if (b.sub === 'e') {
        const all = b.lines.flatMap(l => l.chunks);
        const tap = all.find(c => /^Đầu phân/i.test(c.t));
        const rs = all.filter(c => /^Tỷ số đo/i.test(c.t)).sort((a, c) => a.cx - c.cx), es = all.filter(c => /^Sai số/i.test(c.t)).sort((a, c) => a.cx - c.cx);
        const phs = ph.slice().sort((a, c) => a.cx - c.cx);
        const cols = rs.map((c, i) => ({ k: phs[i] && phs[i].k, cx: c.cx, e: false })).concat(es.map((c, i) => ({ k: phs[i] && phs[i].k, cx: c.cx, e: true }))).filter(c => c.k);
        if (!tap || !cols.length) return;
        const groups = [];
        let lastK = 99;
        b.lines.forEach(l => {
          const tc = l.chunks.find(c => /^S1\s*-\s*S\d$/i.test(str(c.t)));
          const wc = l.chunks.find(c => /^\d$/.test(str(c.t)) && c.cx < tap.cx - 15);
          if (tc) {
            const k = +str(tc.t).slice(-1);
            const g = groups[groups.length - 1];
            if (!g || k <= lastK || (wc && g.w)) groups.push({ w: 0, rows: [] });
            lastK = k;
            const cur = groups[groups.length - 1];
            if (wc) cur.w = +wc.t;
            l.chunks.filter(c => isNum(c.t) && c.cx > tap.cx + 15).forEach(c => { const col = cols[nearest(cols, c.cx)]; cur.rows.push({ k, ph: col.k, e: col.e, val: c.t }); });
          } else if (wc && groups.length && !groups[groups.length - 1].w) groups[groups.length - 1].w = +wc.t;
        });
        groups.forEach((g, i) => g.rows.forEach(r => { ratio.push({ n: b.n, w: g.w || i + 1, k: r.k, ph: r.ph, e: r.e, val: r.val }); }));
      }
      if (b.sub === 'f') {
        const tap = b.lines.flatMap(l => l.chunks).find(c => /^Đầu phân/i.test(c.t));
        if (!tap) return;
        b.lines.forEach(l => {
          const tc = l.chunks.map(c => str(c.t).match(/^(\d)S1\s*-\s*\d?S(\d)$/i)).find(Boolean);
          if (!tc) return;
          l.chunks.filter(c => isNum(c.t) && c.cx > tap.x1 + 5).forEach(c => dcr.push({ n: b.n, w: +tc[1], k: +tc[2], ph: ph[nearest(ph, c.cx)].k, val: c.t }));
        });
      }
    });
    ratio.concat(dcr).forEach(r => nUsed.add(r.n));
    const n = nUsed.size ? Math.max(...nUsed) : 0;
    if (nUsed.size > 1) warnings.push(`BBTN có số liệu BCT ở bảng ${[...nUsed].sort().join(', ')} cuộn — app lấy bảng ${n} cuộn.`);
    if (n) cfg.bctCores = String(n);
    const taps = KhSchema.tapsOf(KhSchema.clampCores(n || cfg.bctCores));
    const moved = new Set();
    const tapKey = (w, k) => {
      const ok = taps(w);
      if (ok.includes(k)) return `w${w}s${k}`;
      if (ok.length === 1) { moved.add(`cuộn ${w} S1-S${k}`); return `w${w}s${ok[0]}`; }
      return '';
    };
    ratio.filter(r => r.n === n).forEach(r => { const t = tapKey(r.w, r.k); if (t) v[`bct.ratio.${t}.${r.ph}${r.e ? 'e' : ''}`] = r.val; });
    dcr.filter(r => r.n === n).forEach(r => { const t = tapKey(r.w, r.k); if (t) v[`bct.dcr.${t}.${r.ph}`] = r.val; });
    if (moved.size) warnings.push(`Cuộn cuối của BCT chỉ có một hàng đầu phân dòng trong biểu mẫu: số liệu ${[...moved].join(', ')} đưa vào hàng đó — soát lại.`);
    if (exData) warnings.push('Bảng đặc tính từ hóa BCT chưa đọc được từ PDF — nhập tay nếu cần.');

    // cấu hình theo số liệu: máy 3 pha rời khi chỉ một pha A / B / C có số liệu
    const phOf = k => (k.match(/^kh\.(?:dcr\.m|imp\.z)\.([ABC])$/) || k.match(/^kh\.b\.(?:tgd1|c1)\.([ABC])$/) || k.match(/^bct\.(?:ir|ratio|dcr)\.\w+\.([ABC])e?$/) || [])[1];
    const phs = new Set(Object.keys(v).map(phOf).filter(Boolean));
    if (phs.size === 1) {
      cfg.unit = [...phs][0];
      // cột sứ / BCT của pha khác (kiểu, hãng ghi sẵn trên mẫu) không thuộc máy này
      Object.keys(v).forEach(k => { const m = k.match(/^(?:kh\.b|bct\.(?:ir|ratio|dcr))\.\w+\.([ABC])e?$/); if (m && m[1] !== cfg.unit) delete v[k]; });
    }
    if (['core', 'clamp', 'cc'].some(r => v[`kh.core.${r}.r60`])) cfg.coreGround = '1';

    const dataKeys = Object.keys(v).filter(k => /^(kh\.|bct\.(ir|ratio|dcr))/.test(k) && !/\.(u|d)$/.test(k) && !/\.(type|manuf|serial)\./.test(k));
    const count = dataKeys.length;
    if (!String(v['meta.serial'] || '').trim()) warnings.push('Không đọc được số chế tạo — nhập tay trước khi lưu CSDL');
    if (!Common.isoDate(v['meta.date'])) warnings.push(`Không đọc được ngày thí nghiệm${v['meta.date'] ? ` (“${v['meta.date']}”)` : ''} — cần dạng dd/mm/yyyy`);
    if (!headOk) warnings.push('Không thấy tiêu đề "BIÊN BẢN THÍ NGHIỆM KHÁNG DẦU" — kiểm tra file có đúng BBTN kháng không');
    if (count < 5) warnings.push(`Chỉ đọc được ${count} ô số liệu — kiểm tra file có đúng mẫu BBTN kháng không`);
    if (v['dcr.t'] && Common.toNum(v['dcr.t']) === 75) warnings.push('R một chiều trong BBTN ghi ở 75 °C (đã quy đổi): giữ nhiệt độ 75 °C để đúng giá trị.');
    if (!v['meta.imp']) warnings.push('BBTN không ghi trở kháng định mức — nhập ở Thông số kỹ thuật để đánh giá trở kháng ±5 %.');
    const state = {
      type: 'KH', v, cfg: T.normalizeCfg(cfg), sum: { tick: {}, ev: {} }, att: {}, created: new Date().toISOString(),
      imported: { file: fileName, layout: 'KH', at: new Date().toISOString() },
    };
    return { state, layout: 'KH', count, warnings };
  }

  // PDF (trang = mảng { str, x, y, w } từ PdfText): dòng theo toạ độ, bỏ đầu / chân trang lặp lại
  function linesOf(pages) {
    if (window.MineruBlocks && MineruBlocks.is(pages)) return MineruBlocks.lines(pages, 'BIÊN BẢN THÍ NGHIỆM KHÁNG DẦU');
    const byPage = (pages || []).map(p => ReportBlocks.pdfLines(p));
    const edge = ls => ls.filter((l, k) => k < 3 || k >= ls.length - 2);
    const seen = {};
    byPage.forEach(ls => new Set(edge(ls).map(l => l.text)).forEach(t => { seen[t] = (seen[t] || 0) + 1; }));
    const junk = (l, k, ls) => /^(Trang|Page)\s*\d+\s*\/\s*\d+$/i.test(l.text) || (byPage.length > 1 && seen[l.text] > 1 && (k < 3 || k >= ls.length - 2));
    return byPage.flatMap((ls, pg) => ls.filter((l, k) => !junk(l, k, ls)).map(l => Object.assign(l, { page: pg })));
  }
  function readPdf(pages, fileName, opts) {
    const lines = linesOf(pages);
    if (!lines.some(l => TITLE.test(l.text))) throw new Error(`${fileName}: không phải BBTN kháng dầu (không thấy "BIÊN BẢN THÍ NGHIỆM KHÁNG DẦU")`);
    const out = parseLines(lines, fileName);
    if (opts && opts.ocr) out.warnings.push('PDF scan: số liệu đọc qua OCR có thể sai chữ số hoặc lệch cột — soát kỹ từng bảng.');
    return out;
  }
  // .docx: chưa hỗ trợ (BBTN kháng cũ của đơn vị lưu PDF)
  function read(tpl, fileName) {
    throw new Error(`${fileName}: kháng dầu hiện chỉ đọc BBTN dạng PDF — lưu file sang PDF rồi chọn lại`);
  }

  window.KhImportReport = { read, readPdf, parseLines, linesOf, normDate };
})();
