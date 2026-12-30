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
  const str = x => String(x ?? '').replace(/\s+/g, ' ').trim();
  const first = cell => str(String(cell ?? '').split('\n')[0]);
  const isNum = s => /^[-+]?\d+(?:[.,]\d+)?$/.test(str(s));
  const toN = s => { const n = parseFloat(str(s).replace(',', '.')); return Number.isFinite(n) ? n : NaN; };

  // Dựng khối từ .docx / PDF: khối dùng chung js/domain/blocks/report-blocks.js (TI, TU)
  const blocksOf = tpl => ReportBlocks.blocksOf(tpl);
  const blocksOfPdf = pages => ReportBlocks.blocksOfPdf(pages, { title: 'BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN' });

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
  const T_OF = /t\s*=\s*([-\d.,]+)\s*[o°º]?\s*C/i;

  function parse(blocks, fileName) {
    const v = {}, cfg = EquipmentTypes.get('TI').defaultCfg(), warnings = [], sumEval = {};
    let sec = null, headDone = false, nSerial = 0, exPhase = null, exPend = null, exNoPhase = false, nominals = 0, dcrNote = '';
    const taps = {}, lbl = {};
    let maxW = 0;
    const seeW = (w, s) => { maxW = Math.max(maxW, w); if (s) (taps[w] = taps[w] || new Set()).add(s); };
    const put = (k, x) => { x = str(x); if (x && x !== '/' && x !== '-') v[k] = x; };
    const tgdSeen = { 'tgd.s1': new Set(), 'tgd.s2': new Set() };
    let visualNext = false;
    const exSeen = new Set();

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
        lbl[k] = l.replace(/\)\s*\((?:Pri|\d\s*(?:st|nd|rd|th)).*$/i, ')'); // OCR nối liền nhãn tiếng Anh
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
          // OCR MinerU có khi bỏ sót dòng "+ Pha B": cuộn đã đọc xuất hiện lại là bảng của pha kế tiếp, không ghi đè pha trước
          if (b.page !== undefined && exSeen.has(exPhase + w)) {
            if (exPhase === 'C') return;
            exPhase = PH[PH.indexOf(exPhase) + 1];
            warnings.push(`OCR không đọc được nhãn pha của một bảng từ hóa — đã đọc là pha ${exPhase}, soát lại.`);
          }
          exSeen.add(exPhase + w);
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
