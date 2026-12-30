// Dao cách ly (DCL) — đọc ngược BBTN dao cách ly cũ (.docx hoặc PDF, mẫu "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY" của đơn
// vị, kể cả BBTN do app xuất) thành biên bản của app để soát và lưu CSDL làm lịch sử.
// Bảng nhận theo đề mục đứng trước; hàng nhận theo nhãn (ImportCommon.assignRows — PDF tách nhãn hàng thành nhiều dòng).
// Cấu hình suy từ số liệu: 3 bộ truyền động khi mạch điều khiển / tiếp điểm phụ có số theo pha B, C; số dao tiếp địa = số hàng
// "Dao tiếp địa k" trong bảng; có động cơ khi bảng động cơ có số; số dòng tiếp điểm phụ = số hàng nhiều nhất của một pha.
//   parse(blocks, fileName) → { state, layout: 'DCL', count, warnings } — hàm thuần
(function () {
  'use strict';

  const { str, isVal, readHead, splitSerials, sumEval, assignRows } = ImportCommon;
  const TITLE = /DAO\s+CÁCH\s+LY|Disconnector/i;
  const NEXT = /\s+(Số chế tạo|Kiểu loại|Điện áp định mức|Dòng định mức|Ngày kiểm định|Năm sản xuất|Hãng sản xuất|Độ ẩm)\s*[(,].*$/i;
  const HEAD = [
    ['meta.project', /\(Project\)\s*:\s*(.*)$/i], ['meta.site', /\(Site\)\s*:\s*(.*)$/i],
    ['meta.manuf', /\(Manufacturer\)\s*:\s*(.*)$/i], ['meta.serial', /\(Serial[^)]*\)\s*:\s*(.*)$/i],
    ['meta.year', /\(Year of manufacture\)\s*:\s*(.*)$/i], ['meta.type', /\(Type\)\s*:\s*(.*)$/i],
    ['meta.voltage', /\(Rated voltage\)\s*:\s*(.*)$/i], ['meta.current', /\(Rated current\)\s*:\s*(.*)$/i],
    ['meta.reason', /Lý do[^:]*:\s*(.*)$/i], ['meta.date', /\(Date\)\s*:\s*(.*)$/i],
    ['meta.remark', /\(Remark\)\s*:\s*(.*)$/i], ['meta.conclusion', /\(Conclusion\)\s*:\s*(.*)$/i],
  ];
  const SECS = [
    ['visual', /^Kiểm tra bên ngoài/i], ['op', /^Kiểm tra sự hoạt động cơ khí/i], ['ir', /^Đo điện trở cách điện/i],
    ['aux', /^Đo điện trở tiếp xúc tiếp điểm phụ/i], ['rc', /^Đo điện trở tiếp xúc/i], ['motor', /^Thí nghiệm động cơ/i],
    ['hv', /^Thí nghiệm điện áp xoay chiều/i], ['end', /^THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing instruments/i],
  ];
  const OP = [['close', /^\s*Đóng\b|\(Close\)/], ['open', /^\s*Mở\b|\(Open\)/], ['man', /bằng tay|manual/i], ['rem', /từ xa|remote/i],
    ['lock', /liên động|interlock|dao tiếp đất/i], ['auxw', /tiếp điểm phụ|auxiliary/i]];
  const IR = [['main', /sơ cấp|Main circuit/i], ['ctrl', /điều khiển|Control/i]];
  const RC = [['es1', /tiếp địa 1|switch 1/i], ['es2', /tiếp địa 2|switch 2/i], ['i', /Dòng đo|Injected/i], ['main', /Tiếp điểm chính|Main contact/i]];
  const MOT = [['r', /một chiều|Winding resistance/i], ['ir', /cách điện|Insulation/i]];
  const PH = ['A', 'B', 'C'];
  const last = n => r => (r.length > n ? r.slice(-n) : null);

  const AUX_HDR = /Hàng kẹp|Clamps/i;

  function parse(blocks, fileName) {
    const v = {}, warnings = [];
    let sec = null, headDone = false, visualNext = false, auxPh = '', auxHead = {};
    const tables = { op: [], ir: [], rc: [], motor: [], aux: [] };
    const hvText = [], sums = {};
    const put = (k, x) => { x = str(x); if (x && x !== '/' && x !== '-') v[k] = x; };

    blocks.forEach(b => {
      if (b.type === 'table') {
        if (!headDone && b.rows.some(r => r.some(c => TITLE.test(c)))) {
          readHead(b.rows, v, HEAD, NEXT); Object.assign(sums, sumEval(b.rows)); headDone = true;
          // BBTN PDF: phần kết quả có thể dính vào cuối bảng trang 1
          return;
        }
        if (sec === 'aux') {
          // OCR MinerU có khi bỏ sót dòng "- Pha B" giữa hai bảng: bảng có tiêu đề thứ hai trên cùng trang là của pha kế tiếp
          const headed = b.page !== undefined && b.rows.some(r => r.some(c => AUX_HDR.test(c)));
          if (headed && auxPh && auxPh !== 'C' && auxHead.ph === auxPh && auxHead.page === b.page) {
            auxPh = PH[PH.indexOf(auxPh) + 1];
            warnings.push(`OCR không đọc được nhãn pha của một bảng tiếp điểm phụ — đã đọc là pha ${auxPh}, soát lại.`);
          }
          if (headed) auxHead = { ph: auxPh, page: b.page };
          tables.aux.push({ ph: auxPh, rows: b.rows });
        }
        else if (tables[sec]) tables[sec].push(...b.rows);
        return;
      }
      const t = str(b.text);
      if (!t) return;
      const hit = SECS.find(([, re]) => re.test(t));
      if (hit) {
        sec = hit[0]; visualNext = sec === 'visual';
        const tm = sec === 'ir' && t.match(/t\s*=\s*([-\d.,]+)\s*[o°º]?\s*C/i); if (tm) v['ir.t'] = tm[1];
        return;
      }
      if (sec === 'visual' && visualNext) { v['visual.text'] = t; visualNext = false; return; }
      if (sec === 'ir' && /nhiệt độ/i.test(t)) { const m = t.match(/t\s*=\s*([-\d.,]+)/i); if (m) v['ir.t'] = m[1]; return; }
      if (sec === 'aux') {
        const m = t.match(/^[-–+]?\s*Pha\s*([ABC])\b/i); if (m) { auxPh = m[1].toUpperCase(); return; }
        const ty = t.match(/Loại tiếp điểm phụ\s*:\s*(.*?)\.?$/i); if (ty) v['aux.type'] = ty[1];
        return;
      }
      if (sec === 'hv' && !/Dao cách ly 3 pha/i.test(t)) hvText.push(t);
    });

    // 2. Cơ khí (3 cột pha ở cuối hàng)
    const op = assignRows(tables.op, OP, last(3));
    Object.entries(op).forEach(([k, xs]) => PH.forEach((ph, i) => {
      const x = xs[i];
      if (k === 'close' || k === 'open') put(`dcl.time.${k}.${ph}`, x);
      else if (/^(Đạt|Không đạt)$/i.test(str(x))) put(`dcl.op.${k}.${ph}`, /^Không/i.test(x) ? 'Không đạt' : 'Đạt');
    }));
    // 3. Cách điện: … | U đo | A | B | C
    const ir = assignRows(tables.ir, IR, last(4));
    Object.entries(ir).forEach(([k, xs]) => { put(`dcl.ir.${k}.u`, xs[0]); PH.forEach((ph, i) => put(`dcl.ir.${k}.${ph}`, xs[i + 1])); });
    // 4. Tiếp xúc: nhãn | A | B | C
    const rcHas = { es1: false, es2: false };
    tables.rc.forEach(r => RC.slice(0, 2).forEach(([k, re]) => { if (re.test(r.map(str).join(' '))) rcHas[k] = true; }));
    const rc = assignRows(tables.rc, RC, r => r.slice(1, 4));
    Object.entries(rc).forEach(([k, xs]) => PH.forEach((ph, i) => put(`dcl.rc.${k}.${ph}`, xs[i])));
    // 5. Động cơ: nhãn | A | B | C | ghi chú — hoặc nhãn | chung | ghi chú (1 bộ truyền động)
    const mot = assignRows(tables.motor, MOT, r => r.slice(1));
    // 7. Tiếp điểm phụ: Hàng kẹp | Tiếp điểm | Điện trở; bảng nối trang (không tiêu đề) thuộc pha đang đọc
    const aux = { '': [], A: [], B: [], C: [] };
    tables.aux.forEach(tb => tb.rows.forEach(r => {
      if (r.some(c => AUX_HDR.test(c))) return;
      const cells = r.map(str);
      // dấu trang của PDF ("((END))"), hàng trống: bỏ
      if (cells.length < 3 || cells.some(c => /^\(\(.*\)\)$/.test(c)) || !cells.slice(-3).some(Boolean)) return;
      aux[tb.ph].push(cells.slice(-3));
    }));
    const ctrl3 = ['B', 'C'].some(ph => v[`dcl.ir.ctrl.${ph}`]);
    const aux3 = PH.some(ph => aux[ph].length);
    const motVals = Object.values(mot);
    const motCols = motVals.reduce((n, xs) => Math.max(n, xs.filter(isVal).length), 0);
    const drives = ctrl3 || aux3 || motCols >= 2 ? '3' : (Object.keys(ir).length || aux[''].length || motVals.length) ? '1' : '3';
    Object.entries(mot).forEach(([k, xs]) => {
      if (drives === '1') { put(`dcl.motor.${k}.ABC`, xs[0]); put(`dcl.motor.${k}.note`, xs[1]); return; }
      PH.forEach((ph, i) => put(`dcl.motor.${k}.${ph}`, xs[i])); put(`dcl.motor.${k}.note`, xs[3]);
    });
    let auxRows = 1;
    if (drives === '1') {
      const rs = aux[''].concat(...PH.map(ph => aux[ph]));
      rs.forEach((c, i) => { put(`dcl.aux.r${i + 1}.clamp`, c[0]); put(`dcl.aux.r${i + 1}.ab`, c[1]); put(`dcl.aux.r${i + 1}.r`, c[2]); });
      auxRows = rs.length;
    } else {
      if (aux[''].length && !aux3) aux.A = aux[''];
      PH.forEach(ph => aux[ph].forEach((c, i) => { put(`dcl.aux.${ph}${i + 1}.clamp`, c[0]); put(`dcl.aux.${ph}${i + 1}.ab`, c[1]); put(`dcl.aux.${ph}${i + 1}.r`, c[2]); }));
      auxRows = Math.max(...PH.map(ph => aux[ph].length));
    }
    // 6. Cao áp: "Điện áp thử: 38 kV, thời gian 60 s. … Đánh giá: Đạt."
    const hv = hvText.join(' ');
    const hu = hv.match(/Điện áp thử\s*:?\s*([\d.,]+)\s*kV/i); if (hu) v['hv.u'] = hu[1];
    const ht = hv.match(/thời gian\s*:?\s*([\d.,]+)\s*s/i); if (ht) v['hv.time'] = ht[1];
    const he = hv.match(/Đánh giá\s*:?\s*(Đạt|Không đạt)/i);
    const rest = str(hv.replace(/Điện áp thử[^.]*\.\s*/i, '').replace(/Đánh giá\s*:?\s*(Đạt|Không đạt)\.?/i, ''));
    if (rest) v['hv.text'] = rest;
    if (he) v['hv.eval'] = /^Không/i.test(he[1]) ? 'Không đạt' : 'Đạt';
    else if (hv && sums[6]) v['hv.eval'] = sums[6];
    if (sums[1]) v['visual.eval'] = sums[1];

    const cut = (k, re) => { if (v[k]) v[k] = str(v[k].replace(re, '')); };
    cut('meta.voltage', /\s*\(?\s*kV\s*\)?\s*$/i); cut('meta.current', /\s*\(?\s*A\s*\)?\s*$/);
    if (v['meta.reason']) v['meta.reason'] = Common.optionOf(v['meta.reason'], DclSchema.REASONS);
    const nSerial = splitSerials(v);

    const T = EquipmentTypes.get('DCL');
    const cfg = { drives, es: rcHas.es2 ? 2 : rcHas.es1 ? 1 : 0, motor: motVals.length ? '1' : '', auxRows: Math.max(1, auxRows) };
    const count = Object.keys(v).filter(k => /^dcl\./.test(k) && !/\.(u|clamp|ab|note)$/.test(k)).length;
    if (!str(v['meta.serial'])) warnings.push('Không đọc được số chế tạo — nhập tay trước khi lưu CSDL');
    else if (nSerial > 1 && nSerial < 3) warnings.push(`Chỉ đọc được ${nSerial} số chế tạo — bổ sung số chế tạo pha còn thiếu.`);
    if (!Common.isoDate(v['meta.date'])) warnings.push(`Không đọc được ngày thí nghiệm${v['meta.date'] ? ` (“${v['meta.date']}”)` : ''} — cần dạng dd/mm/yyyy`);
    if (!headDone) warnings.push('Không thấy bảng thông tin chung "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY" — kiểm tra file có đúng BBTN dao cách ly không');
    if (count < 5) warnings.push(`Chỉ đọc được ${count} ô số liệu — kiểm tra file có đúng mẫu BBTN dao cách ly không`);
    warnings.push(`Kết cấu suy từ số liệu: ${DclSchema.DRIVES[drives]}, ${cfg.es} dao tiếp địa${cfg.motor ? ', có động cơ' : ''} — soát lại ở bước Mẫu & cấu hình.`);
    const state = {
      type: 'DCL', v, cfg: T.normalizeCfg(cfg), sum: { tick: {}, ev: {} }, att: {}, created: new Date().toISOString(),
      imported: { file: fileName, layout: 'DCL', at: new Date().toISOString() },
    };
    return { state, layout: 'DCL', count, warnings };
  }

  const HDR = /Đối tượng|Test object|Hạng mục|Test items|Hàng kẹp|Clamps|Tiếp điểm|Contact/;
  const isMine = blocks => blocks.some(b => (b.type === 'table' && b.rows.some(r => r.some(c => TITLE.test(c)))) || (b.type === 'p' && TITLE.test(b.text)));

  function read(tpl, fileName) {
    const blocks = ReportBlocks.blocksOf(tpl);
    if (!isMine(blocks)) throw new Error(`${fileName}: không phải BBTN dao cách ly (không thấy "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY")`);
    return parse(blocks, fileName);
  }
  function readPdf(pages, fileName, opts) {
    const blocks = ReportBlocks.blocksOfPdf(pages, { hdr: HDR, title: 'BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY' });
    if (!isMine(blocks)) throw new Error(`${fileName}: không phải BBTN dao cách ly (không thấy "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM DAO CÁCH LY")`);
    const out = parse(blocks, fileName);
    if (opts && opts.ocr) out.warnings.push('PDF scan: số liệu đọc qua OCR có thể sai chữ số hoặc lệch cột — soát kỹ từng bảng.');
    return out;
  }

  window.DclImportReport = { read, readPdf, parse };
})();
