// Biến điện áp (TU kiểu tụ, kiểu cảm ứng) — đọc ngược BBTN TU cũ (.docx hoặc PDF của đơn vị, BBTN app xuất) thành biên bản của app để soát và
// lưu CSDL làm lịch sử / giá trị tham chiếu (C107 GĐ 2.5).
// Đọc tuần tự thân văn bản theo đề mục, nhận dạng dòng theo nội dung (chữ pha, "Thứ cấp k", "C1 / C2 / Ctotal"), không theo số bảng:
// PDF dựng lại bảng từ toạ độ chữ (ReportBlocks) nên nhãn hai dòng, ô dính ("C1 3108"), chữ pha ở hàng giữa nhóm đều gặp.
//   parse(blocks, fileName) → { state, layout: 'TU', count, warnings } — hàm thuần, test bằng khối giả lập
(function () {
  'use strict';

  const PH = ['A', 'B', 'C'];
  const str = x => String(x ?? '').replace(/\s+/g, ' ').trim();
  // dòng không rỗng đầu tiên của ô (ô docx hay có đoạn trống trước số liệu)
  const first = cell => str(String(cell ?? '').split('\n').find(s => str(s)) || '');
  const isNum = s => /^[-+]?\d+(?:[.,]\d+)?$/.test(str(s));
  const TITLE = /BIẾN\s+ĐIỆN\s+ÁP/i;

  // ---------------------------------------------------------------- trang 1
  const HEAD = [
    ['meta.project', /\(Project\)\s*:\s*(.*)$/i],
    ['meta.site', /\(Site\)\s*:\s*(.*)$/i],
    ['meta.manuf', /\(Manufacturer\)\s*:\s*(.*)$/i],
    ['meta.serial', /\(Serial[^)]*\)\s*:\s*(.*)$/i],
    ['meta.year', /\(Year of manufacture\)\s*:\s*(.*)$/i],
    ['meta.type', /\(Type\)\s*:\s*(.*)$/i],
    ['meta.class', /\(Class\)\s*:\s*(.*)$/i],
    ['meta.burden', /\(Burden\)\s*:\s*(.*)$/i],
    ['meta.voltage', /\(Rated voltage\)\s*:\s*(.*)$/i],
    ['meta.cap', /\(Capacitance\)\s*:\s*(.*)$/i],
    ['meta.ratio', /\(Ratio\)\s*:\s*(.*)$/i],
    ['meta.reason', /\(Purpose of test\)\s*:\s*(.*)$/i],
    ['meta.date', /\(Date\)\s*:\s*(.*)$/i],
    ['meta.remark', /\(Remark\)\s*:\s*(.*)$/i],
    ['meta.conclusion', /\(Conclusion\)\s*:\s*(.*)$/i],
  ];
  // Bảng hạng mục trang 1: hàng "n. …" → cột cuối là đánh giá (chỉ lấy hạng mục có ô Đạt / Không đạt của người dùng)
  const SUM_SEC = { 1: 'visual', 4: 'pol', 6: 'ind' };
  const IND_TITLE = /KIỂU\s+CẢM\s+ỨNG|Inductive voltage/i;
  // tỷ số xuống dòng: "220000:√3/110…" hoặc "220000/√3/…" (không nhận "1234567/3" — số chế tạo xuống dòng)
  const RATIO_TEXT = /^\d[\d.,]*\s*(?::\s*(?:√|V3|\d)|\/\s*(?:√|V3))/;

  function readHead(rows, v, sumEval) {
    let serialOpen = false;   // "Số chế tạo" kết thúc bằng ";" / "," → dòng sau (PDF) là phần tiếp
    // TU kiểu cảm ứng (tiêu đề trang 1): '' = có, chờ đánh giá mục 6; undefined = TU kiểu tụ
    sumEval.ind = rows.some(r => r.some(c => IND_TITLE.test(str(c)))) ? '' : undefined;
    rows.forEach(row => row.forEach((cell, ci) => {
      const t = str(cell);
      if (serialOpen) {
        serialOpen = false;
        if (ci === 0 && row.length === 1 && t && !/[():]/.test(t)) { v['meta.serial'] = `${v['meta.serial']} ${t}`; serialOpen = /[;,]$/.test(t); return; }
      }
      if (/\(Serial[^)]*\)\s*:/i.test(t)) serialOpen = /[;,]\s*$/.test(t);
      HEAD.forEach(([k, re]) => { const m = t.match(re); if (m && !v[k]) v[k] = str(m[1]); });
      const tm = t.match(/\(Temp\.?\)\s*=\s*([-\d.,]+)/i); if (tm) v['meta.ambT'] = tm[1];
      const hm = t.match(/\(Humidity\)\s*=\s*([\d.,]+)/i); if (hm) v['meta.hum'] = hm[1];
      // PDF: tỷ số dài xuống dòng sau nhãn "Tỉ số biến (Ratio):"
      if (ci === 0 && !v['meta.ratio'] && RATIO_TEXT.test(t)) v['meta.ratio'] = t;
      const sm = ci === 0 && t.match(/^(\d)\.\s/);
      if (sm && SUM_SEC[sm[1]] && row.length >= 3 && (SUM_SEC[sm[1]] !== 'ind' || sumEval.ind !== undefined)) sumEval[SUM_SEC[sm[1]]] = first(row[row.length - 1]);
    }));
    const cut = (k, re) => { if (v[k]) v[k] = str(v[k].replace(re, '')); };
    cut('meta.burden', /\s*\(?\s*VA\s*\)?\s*$/i); cut('meta.voltage', /\s*\(?\s*kV\s*\)?\s*$/i); cut('meta.cap', /\s*\(?\s*pF\s*\)?\s*$/i);
    cut('meta.ratio', /\s*\(?\s*V\s*\/\s*V\s*\)?\s*$/i); cut('meta.class', /\s*;\s*$/);
    if (v['meta.date']) v['meta.date'] = normDate(v['meta.date']);
    if (v['meta.reason']) v['meta.reason'] = Common.optionOf(v['meta.reason'], TuSchema.REASONS);
    // "Số chế tạo": 3 pha cách nhau dấu phẩy / chấm phẩy; có BBTN dùng "/" (chỉ nhận khi tách được đúng 3 phần)
    let sn = String(v['meta.serial'] || '').replace(/[;,]\s*$/, '').split(/[,;]/).map(str).filter(Boolean);
    if (sn.length === 1) { const sl = sn[0].split('/').map(str).filter(Boolean); if (sl.length === 3) sn = sl; }
    delete v['meta.serial'];
    ['meta.serial', 'meta.serialB', 'meta.serialC'].forEach((k, i) => { if (sn[i]) v[k] = sn[i]; });
    return sn.length;
  }
  function normDate(s) {
    const t = String(s || '');
    let m = t.match(/(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})/);
    if (!m) m = t.match(/ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})/i);
    return m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : t;
  }

  // ---------------------------------------------------------------- đề mục kết quả
  const SECS = [
    ['visual', /^Kiểm tra bên ngoài/i], ['ir', /^Đo điện trở cách điện/i], ['dcr', /^Điện trở một chiều/i],
    ['pol', /^Kiểm tra ký hiệu đầu cực/i], ['ratio', /^Tỷ số biến/i], ['tgd', /^Hệ số tổn hao/i], ['ind', /^Thử nghiệm cách điện vòng dây/i],
    ['end', /^-?\s*THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing instruments/i],
  ];
  // "Đo ở nhiệt độ: t= 34 oC" / "Đo ở nhiệt độ: 34 oC" (PDF tách chữ "o" lên dòng trên → "34 C")
  const T_LINE = /nhiệt độ\s*:?\s*(?:t\s*=\s*)?([-\d.,]+)/i;
  // ô đối tượng đo: C1, C2, Ctổng (sơ đồ 2); C11, C12, C13 (sơ đồ 3, 4); tên tầng như trên máy (vd C1-4, C1-1+C2) → theo thứ tự
  const CAP = /^(C1[1-4]?|C2|Ctotal|Ctổng|Ct|C\d[-.]\d(?:\+C2)?)$/i;
  const capKey = t => { const s = t.toLowerCase(); return /^(c1[1-4]?|c2)$/.test(s) ? s : /^(ctotal|ctổng|ct)$/.test(s) ? 'ct' : ''; };

  function parse(blocks, fileName) {
    const v = {}, cfg = EquipmentTypes.get('TU').defaultCfg(), warnings = [], sumEval = {};
    let sec = null, headDone = false, nSerial = 0, maxW = 0, irPend = null, after = null;
    const groups = [];   // sơ đồ 2: nhóm hàng C1 → C2 → Ctổng của một pha { ph, rows }
    const terms = {};
    let termP = '';
    const put = (k, x) => { x = str(x); if (x && x !== '/' && x !== '-') v[k] = x; };

    blocks.forEach(b => {
      if (b.type === 'p') {
        const t = str(b.text).replace(/^\d+\.\d+\s+/, '');
        if (!t) return;
        const hit = SECS.find(([, re]) => re.test(t));
        if (hit) {
          sec = hit[0]; after = sec;
          // .docx: kết quả viết liền sau đề mục cùng đoạn ("…(Verification of terminal markings): Ký hiệu cực tính…")
          const rest = str((t.match(/\)\s*:(.*)$/) || [])[1]);
          if (rest && (sec === 'pol' || sec === 'ind' || sec === 'visual') && !v[`${sec}.text`]) v[`${sec}.text`] = rest;
          return;
        }
        if (/^Biến điện áp có \d cuộn/i.test(t) || /^Sơ đồ\s*\d/i.test(t)) return;
        const tl = t.match(T_LINE);
        if (tl && ['ir', 'dcr', 'tgd'].includes(sec)) { if (!v[`${sec}.t`]) v[`${sec}.t`] = tl[1]; return; }
        if (after === 'visual' && sec === 'visual' && !v['visual.text']) { v['visual.text'] = t; return; }
        if (sec === 'pol' && !v['pol.text']) { v['pol.text'] = t; return; }
        if (sec === 'ind' && !v['ind.text']) { v['ind.text'] = t; return; }
        return;
      }
      const rows = b.rows;
      if (!headDone && rows.some(r => r.some(c => /BIÊN BẢN THÍ NGHIỆM|test report/i.test(c)))) {
        nSerial = readHead(rows, v, sumEval); headDone = true; return;
      }
      // dòng nhiệt độ bị PDF dựng thành bảng một ô
      rows.forEach(r => { const tl = r.length === 1 && str(r[0]).match(T_LINE); if (tl && ['ir', 'dcr', 'tgd'].includes(sec) && !v[`${sec}.t`]) v[`${sec}.t`] = tl[1]; });

      // 2. Cách điện: nhãn "Sơ cấp - …" / "Thứ cấp k - …"; PDF: số liệu nằm ở dòng nhãn tiếng Anh ngay dưới → gán cho nhãn chờ
      if (sec === 'ir') rows.forEach(r => {
        const l = first(r[0]);
        const vals = PH.map((_, i) => first(r[1 + i]));
        const hasVal = vals.some(isNum);
        const km = /^Sơ cấp/i.test(l) ? 'p' : (l.match(/^Thứ cấp\s*(\d)/i) || [])[1] ? `w${l.match(/^Thứ cấp\s*(\d)/i)[1]}` : null;
        if (km) { irPend = hasVal ? null : km; if (km !== 'p') maxW = Math.max(maxW, +km.slice(1)); if (!hasVal) return; }
        const k = km || irPend;
        if (!k || !hasVal) return;
        if (!km) irPend = null;
        PH.forEach((ph, i) => put(`tu.ir.${k}.${ph}`, vals[i]));
      });
      // 3. R một chiều: "Thứ cấp k (kth Secondary): 1a1n"; TU cảm ứng thêm "Sơ cấp (Primary): A-N"
      if (sec === 'dcr') rows.forEach(r => {
        const l = str(r[0]);
        if (/^Sơ cấp/i.test(l) && r.length >= 2) {
          const tm = l.match(/:\s*([A-Za-z0-9-]+)\s*$/);
          if (tm) termP = tm[1];
          PH.forEach((ph, i) => put(`tu.dcr.p.${ph}`, first(r[1 + i])));
          return;
        }
        const m = l.match(/^Thứ cấp\s*(\d)/i);
        if (!m || r.length < 2) return;
        const w = +m[1];
        maxW = Math.max(maxW, w);
        const tm = l.match(/:\s*([A-Za-z0-9]+)\s*$/);
        if (tm) terms[w] = tm[1];
        PH.forEach((ph, i) => put(`tu.dcr.w${w}.${ph}`, first(r[1 + i])));
      });
      // 5. Tỷ số: hàng = pha; sau ô pha là từng cặp (tỷ số đo, sai số %)
      if (sec === 'ratio') rows.forEach(r => {
        const ph = first(r[0]).toUpperCase();
        if (!PH.includes(ph)) return;
        for (let w = 1; 2 * w <= r.length - 1; w++) {
          const m = first(r[2 * w - 1]), e = first(r[2 * w]);
          if (!isNum(m) && !isNum(e)) continue;
          maxW = Math.max(maxW, w);
          put(`tu.ratio.${ph}.w${w}`, m); put(`tu.ratio.${ph}.w${w}e`, e);
        }
      });
      // 6. tgδ / điện dung. Sơ đồ 1: [pha, tgδ, C NSX, C đo, sơ đồ]. Sơ đồ 2: [pha?, tgδ, đối tượng, C NSX, C đo, sơ đồ] —
      // đọc theo dãy chữ: số trước ô đối tượng là tgδ, hai số sau là C NSX và C đo (một số → C đo); pha theo nhóm C1 → C2 → Ctổng
      if (sec === 'tgd') rows.forEach(r => {
        const toks = r.flatMap(c => str(c).split(' ')).filter(Boolean);
        const ci = toks.findIndex(x => CAP.test(x));
        const phTok = PH.find(p => toks[0] && toks[0].toUpperCase() === p);
        if (ci >= 0) {
          const cap = capKey(toks[ci]);
          const cur = groups[groups.length - 1];
          if (cap === 'c1' || cap === 'c11' || !cur || (phTok && cur.ph && cur.ph !== phTok)) groups.push({ ph: null, rows: [] });
          const g = groups[groups.length - 1];
          if (phTok) g.ph = phTok;
          g.rows.push({ cap, name: toks[ci], toks, ci });
          return;
        }
        if (!phTok) return;
        const nums = toks.slice(1).filter(isNum);
        const d = toks.slice(1).find(x => /^(GND|GST|UST)/i.test(x)) || '';
        if (nums.length < 2) return;
        put(`tgd.s1.${phTok}.tgd`, nums[0]);
        if (nums.length >= 3) { put(`tgd.s1.${phTok}.cn`, nums[1]); put(`tgd.s1.${phTok}.c`, nums[2]); } else put(`tgd.s1.${phTok}.c`, nums[1]);
        put(`tgd.s1.${phTok}.d`, d);
      });
    });

    // sơ đồ 2, 3, 4: gán pha cho từng nhóm (chữ pha có thể ở hàng giữa nhóm; không ghi pha → theo thứ tự A, B, C).
    // Sơ đồ theo tên tầng (C14 → 5, C13 → 4, C11 / C12 → 3) hoặc số hàng của nhóm (4 hàng → 3, 5 → 4, 6 → 5); tên lạ xếp theo thứ tự hàng.
    const caps = groups.flatMap(g => g.rows.map(r => r.cap)), most = Math.max(0, ...groups.map(g => g.rows.length));
    const diag = caps.includes('c14') || most >= 6 ? 5 : caps.includes('c13') || most === 5 ? 4 : caps.some(c => c === 'c11' || c === 'c12') || most === 4 ? 3 : 2;
    const order = TuSchema.capsOf(diag).map(([c]) => c);
    const used = new Set(groups.map(g => g.ph).filter(Boolean));
    groups.forEach(g => {
      const ph = g.ph || PH.find(p => !used.has(p));
      if (!ph) return;
      used.add(ph);
      g.rows.forEach(({ cap: named, name, toks, ci }, i) => {
        const cap = order.includes(named) ? named : order[i];
        if (!cap) return;
        const pre = toks.slice(0, ci).filter(isNum), post = toks.slice(ci + 1).filter(isNum);
        const d = toks.slice(ci + 1).find(x => /^(GND|GST|UST|GAR)/i.test(x)) || '';
        const base = `tgd.s${diag}.${ph}${cap}`;
        if (diag >= 3 && !named) put(`${base}.o`, name);
        if (pre.length) put(`${base}.tgd`, pre[pre.length - 1]);
        if (post.length >= 2) { put(`${base}.cn`, post[0]); put(`${base}.c`, post[1]); } else if (post.length) put(`${base}.c`, post[0]);
        if (pre.length || post.length) put(`${base}.d`, d);
      });
    });

    // cấu hình theo số liệu đọc được; TU kiểu cảm ứng theo tiêu đề trang 1
    if (sumEval.ind !== undefined) {
      cfg.variant = 'ind';
      if (termP && termP !== 'A-N') cfg.termP = termP;
      if (/^Đạt$|^Không đạt$/i.test(sumEval.ind || '')) v['ind.eval'] = /^Không/i.test(sumEval.ind) ? 'Không đạt' : 'Đạt';
    }
    if (maxW) cfg.windings = TuSchema.clampWindings(maxW);
    cfg.tgdDiag = groups.length ? String(diag) : '1';
    Object.entries(terms).forEach(([w, t]) => { if (t !== TuSchema.defaultTerm(cfg.windings, +w)) cfg.term[`w${w}`] = t; });
    const dataKeys = Object.keys(v).filter(k => /^(tu\.|tgd\.s)/.test(k) && !/\.d$/.test(k));
    const phOf = k => { const m = k.match(/^tu\.(?:ir|dcr)\.\w+\.([ABC])$/) || k.match(/^tu\.ratio\.([ABC])\./) || k.match(/^tgd\.s\d\.([ABC])/); return m ? m[1] : ''; };
    const phases = new Set(dataKeys.map(phOf).filter(Boolean));
    if (phases.size === 1 && phases.has('A') && !v['meta.serialB']) cfg.onePhase = '1';
    ['visual', 'pol'].forEach(id => { const e = sumEval[id]; if (/^Đạt$|^Không đạt$/i.test(e || '')) v[`${id}.eval`] = /^Không/i.test(e) ? 'Không đạt' : 'Đạt'; });

    const count = dataKeys.length;
    if (v['dcr.t'] && Common.toNum(v['dcr.t']) === 75) warnings.push('R một chiều trong BBTN ghi ở 75 °C (đã quy đổi): giữ nhiệt độ 75 °C để đúng giá trị.');
    if (v['meta.serial'] && /^\.+|\/\.+/.test([v['meta.serial'], v['meta.serialB'], v['meta.serialC']].join('/'))) warnings.push('Số chế tạo trong BBTN viết tắt (dấu "…") — soát lại số chế tạo từng pha.');
    if (nSerial === 2) warnings.push('Chỉ đọc được 2 số chế tạo — bổ sung số chế tạo pha còn thiếu.');
    if (!String(v['meta.serial'] || '').trim()) warnings.push('Không đọc được số chế tạo — nhập tay trước khi lưu CSDL');
    if (!Common.isoDate(v['meta.date'])) warnings.push(`Không đọc được ngày thí nghiệm${v['meta.date'] ? ` (“${v['meta.date']}”)` : ''} — cần dạng dd/mm/yyyy`);
    if (!headDone) warnings.push('Không thấy bảng thông tin chung "BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP" — kiểm tra file có đúng BBTN TU không');
    if (count < 5) warnings.push(`Chỉ đọc được ${count} ô số liệu — kiểm tra file có đúng mẫu BBTN TU không`);
    if (!v['meta.ratio']) warnings.push('BBTN không ghi tỷ số biến — nhập tỷ số nameplate để app tính sai số tỷ số.');
    const state = {
      type: 'TU', v, cfg: EquipmentTypes.get('TU').normalizeCfg(cfg), sum: { tick: {}, ev: {} }, att: {}, created: new Date().toISOString(),
      imported: { file: fileName, layout: 'TU', at: new Date().toISOString() },
    };
    return { state, layout: 'TU', count, warnings };
  }

  const isTu = blocks => blocks.some(b => b.type === 'table' && b.rows.some(r => r.some(c => TITLE.test(c))));
  // Đọc thẳng DocxTemplate (trang Nhập BBTN cũ)
  function read(tpl, fileName) {
    const blocks = ReportBlocks.blocksOf(tpl);
    if (!isTu(blocks)) throw new Error(`${fileName}: không phải BBTN biến điện áp (không thấy "BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP")`);
    return parse(blocks, fileName);
  }
  // PDF (trang = mảng { str, x, y, w } từ PdfText): dựng khối rồi đọc như .docx
  function readPdf(pages, fileName, opts) {
    const blocks = ReportBlocks.blocksOfPdf(pages, { title: 'BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP' });
    if (!isTu(blocks)) throw new Error(`${fileName}: không phải BBTN biến điện áp (không thấy "BIÊN BẢN THÍ NGHIỆM BIẾN ĐIỆN ÁP")`);
    const out = parse(blocks, fileName);
    if (opts && opts.ocr) out.warnings.push('PDF scan: số liệu đọc qua OCR có thể sai chữ số hoặc lệch cột — soát kỹ từng bảng.');
    return out;
  }

  window.TuImportReport = { read, readPdf, parse, normDate };
})();
