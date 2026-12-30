// Chống sét van (CSV) — đọc ngược BBTN chống sét van cũ (.docx hoặc PDF, mẫu "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN"
// của đơn vị, kể cả BBTN do app xuất) thành biên bản của app để soát và lưu CSDL làm lịch sử.
// Bảng nhận theo đề mục đứng trước, hàng theo nhãn (ImportCommon.assignRows). Số phần tử mỗi pha suy từ hàng "phần tử k"
// có nhãn trong bảng cách điện, hoặc số phần tử lớn nhất có số liệu trong bảng tổn hao.
// Bảng tổn hao: ô "Pha" gộp dọc (PDF đặt chữ pha ở hàng giữa nhóm) → pha đổi khi số phần tử quay về 1.
//   parse(blocks, fileName) → { state, layout: 'CSV', count, warnings } — hàm thuần
(function () {
  'use strict';

  const { str, isVal, readHead, splitSerials, sumEval, assignRows } = ImportCommon;
  const TITLE = /CHỐNG\s+SÉT\s+VAN|Surge\s+arrester/i;
  const NEXT = /\s+(Số chế tạo|Kiểu loại|Điện áp định mức|Điện áp vận hành|Dòng phóng|Ngày kiểm định|Năm sản xuất|Hãng sản xuất|Độ ẩm)\s*[(,].*$/i;
  const HEAD = [
    ['meta.project', /\(Project\)\s*:\s*(.*)$/i], ['meta.site', /\(Site\)\s*:\s*(.*)$/i],
    ['meta.manuf', /\(Manufacturer\)\s*:\s*(.*)$/i], ['meta.type', /\(Type\)\s*:\s*(.*)$/i],
    ['meta.year', /\(Year of manufacture\)\s*:\s*(.*)$/i], ['meta.voltage', /\(Rated voltage\)\s*:\s*(.*)$/i],
    ['meta.idn', /\(Nominal discharge current\)\s*:\s*(.*)$/i], ['meta.uc', /\(Continuous operating voltage\)\s*:\s*(.*)$/i],
    ['meta.serial', /\(Serial[^)]*\)\s*:\s*(.*)$/i], ['meta.counter', /\(Counter[^)]*\)\s*:\s*(.*)$/i],
    ['meta.reason', /Lý do[^:]*:\s*(.*)$/i], ['meta.date', /\(Date\)\s*:\s*(.*)$/i],
    ['meta.remark', /\(Remark\)\s*:\s*(.*)$/i], ['meta.conclusion', /\(Conclusion\)\s*:\s*(.*)$/i],
  ];
  const SECS = [
    ['visual', /^Kiểm tra bên ngoài/i], ['ir', /^Đo điện trở cách điện/i], ['leak', /^Đo dòng rò tổng/i], ['ref', /^Đo điện áp AC\s*\/\s*DC/i],
    ['counter', /^Kiểm tra thiết bị đếm sét/i], ['loss', /^Đo tổn hao công suất/i], ['end', /^THI[ẾE]T\s+B[ỊI]\s+TH[ÍI]\s+NGHI[ỆE]M|Testing instruments/i],
  ];
  const PH = ['A', 'B', 'C'];
  const IR = [['base', /Phần đế|base/i], ['all', /Toàn bộ|whole|complete/i], ['e1', /phần tử 1\b|Element 1\b/i], ['e2', /phần tử 2\b|Element 2\b/i],
    ['e3', /phần tử 3\b|Element 3\b/i], ['e4', /phần tử 4\b|Element 4\b/i], ['e1', /Tầng dưới/i], ['e2', /Tầng trên/i], ['e1', /Cả chống sét van/i]];
  const LEAK = [['i0', /Irò\s*\*|Initial total/i], ['ir0', /khởi đầu|Initial resistive/i], ['ir', /Thành phần điện trở|Resistive/i],
    ['im', /đồng hồ|meter reading/i], ['i3', /hài|harmonic/i], ['it', /Dòng rò tổng|Total leakage/i]];
  const REF = [['iref', /Dòng điện tham chiếu|Reference current/i], ['uref', /Điện áp tham chiếu|Reference voltage/i]];
  const CNT = [['before', /trước khi|before/i], ['after', /sau khi|after/i], ['meter', /đồng hồ|leakage device/i], ['cnt', /bộ đếm|Counter device/i]];
  const THERM = [['t', /Nhiệt độ|Hot spot/i]];
  const first3 = r => r.slice(1, 4);

  function parse(blocks, fileName) {
    const v = {}, warnings = [], sums = {};
    let sec = null, headDone = false, visualNext = false;
    const tables = { visual: [], ir: [], leak: [], ref: [], counter: [], loss: [] };
    const put = (k, x) => { x = str(x); if (x && x !== '/' && x !== '-') v[k] = x; };

    blocks.forEach(b => {
      if (b.type === 'table') {
        if (!headDone && b.rows.some(r => r.some(c => TITLE.test(c)))) { readHead(b.rows, v, HEAD, NEXT); Object.assign(sums, sumEval(b.rows)); headDone = true; return; }
        if (tables[sec]) tables[sec].push(...b.rows);
        return;
      }
      const t = str(b.text);
      if (!t) return;
      const hit = SECS.find(([, re]) => re.test(t));
      if (hit) { sec = hit[0]; visualNext = sec === 'visual'; return; }
      if (sec === 'visual' && visualNext) { v['visual.text'] = t; visualNext = false; return; }
      const tm = /nhiệt độ/i.test(t) && sec === 'ir' && t.match(/t\s*=\s*([-\d.,]+)/i); if (tm) { v['ir.t'] = tm[1]; return; }
      if (sec === 'leak') {
        const u = t.match(/Điện áp đặt khi đo\s*:?\s*([\d.,]+)\s*kV/i); if (u) v['leak.u'] = u[1];
        const m = t.match(/Cách đo\s*:\s*(.*?)\.?$/i); if (m) v['leak.online'] = Common.optionOf(m[1], ['Online (CSV mang điện áp lưới)', 'Nguồn thí nghiệm']);
      }
      if (sec === 'ref') { const k = t.match(/^Điện áp\s+(AC|DC)\b/i); if (k) v['ref.kind'] = /AC/i.test(k[1]) ? 'AC (giá trị đỉnh/√2)' : 'DC'; }
    });

    // 1. nhiệt độ 3 pha; 2. cách điện: nhãn | A | B | C | "Đo ở 5000 VDC"
    Object.entries(assignRows(tables.visual, THERM, first3)).forEach(([k, xs]) => PH.forEach((ph, i) => put(`csv.therm.${k}.${ph}`, xs[i])));
    let elems = 0;
    tables.ir.forEach(r => { const m = r.map(str).join(' ').match(/phần tử\s*(\d)|Element\s*(\d)/i); if (m) elems = Math.max(elems, +(m[1] || m[2])); });
    const ir = assignRows(tables.ir, IR, r => r.slice(1));
    Object.entries(ir).forEach(([k, xs]) => {
      PH.forEach((ph, i) => put(`csv.ir.${k}.${ph}`, xs[i]));
      const u = String(xs[3] || '').match(/(\d+)\s*V/i); if (u) v[`csv.ir.${k}.u`] = u[1];
    });
    [['leak', LEAK], ['ref', REF]].forEach(([id, M]) => Object.entries(assignRows(tables[id], M, first3)).forEach(([k, xs]) => PH.forEach((ph, i) => put(`csv.${id}.${k}.${ph}`, xs[i]))));
    Object.entries(assignRows(tables.counter, CNT, first3)).forEach(([k, xs]) => PH.forEach((ph, i) => {
      const x = str(xs[i]);
      if (k === 'meter' || k === 'cnt') { if (/^(Đạt|Không đạt)$/i.test(x)) put(`csv.cntok.${k}.${ph}`, /^Không/i.test(x) ? 'Không đạt' : 'Đạt'); }
      else put(`csv.cnt.${k}.${ph}`, x);
    }));
    // 6. tổn hao: Pha | Phần tử | I | P | C | U | Sơ đồ
    let pi = -1, lastE = 99, lossMax = 0;
    tables.loss.forEach(r => {
      const c = r.map(str);
      if (c.some(x => /^\(\(.*\)\)$/.test(x)) || c.length < 7) return;
      const e = +c[c.length - 6];
      if (!Number.isInteger(e) || e < 1) return;
      if (e <= lastE) pi++;
      lastE = e;
      const ph = PH[Math.min(2, Math.max(0, pi))];
      const [i, p, cc, u, mode] = c.slice(-5);
      if (![i, p, cc, u].some(isVal)) return;
      lossMax = Math.max(lossMax, e);
      put(`csv.loss.${ph}${e}.i`, i); put(`csv.loss.${ph}${e}.p`, p); put(`csv.loss.${ph}${e}.c`, cc); put(`csv.loss.${ph}${e}.u`, u);
      if (/^(UST|GST|GAR)$/i.test(mode)) v[`csv.loss.${ph}${e}.mode`] = mode.toUpperCase();
    });
    elems = Math.max(elems, lossMax) || 2;
    // phần tử đơn (1 phần tử): hàng "Cả chống sét van" là e1
    if (sums[1]) v['visual.eval'] = sums[1];

    const cut = (k, re) => { if (v[k]) v[k] = str(v[k].replace(re, '')); };
    cut('meta.voltage', /\s*\(?\s*kV\s*\)?\s*$/i); cut('meta.uc', /\s*\(?\s*kV\s*\)?\s*$/i); cut('meta.idn', /\s*\(?\s*kA\s*\)?\s*$/i);
    if (v['meta.reason']) v['meta.reason'] = Common.optionOf(v['meta.reason'], CsvSchema.REASONS);
    const nSerial = splitSerials(v);

    const T = EquipmentTypes.get('CSV');
    const count = Object.keys(v).filter(k => /^csv\./.test(k) && !/\.(u|mode)$/.test(k)).length;
    if (!str(v['meta.serial'])) warnings.push('Không đọc được số chế tạo — nhập tay trước khi lưu CSDL');
    else if (nSerial > 1 && nSerial < 3) warnings.push(`Chỉ đọc được ${nSerial} số chế tạo — bổ sung số chế tạo pha còn thiếu.`);
    if (!Common.isoDate(v['meta.date'])) warnings.push(`Không đọc được ngày thí nghiệm${v['meta.date'] ? ` (“${v['meta.date']}”)` : ''} — cần dạng dd/mm/yyyy`);
    if (!headDone) warnings.push('Không thấy bảng thông tin chung "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN" — kiểm tra file có đúng BBTN chống sét van không');
    if (count < 3) warnings.push(`Chỉ đọc được ${count} ô số liệu — kiểm tra file có đúng mẫu BBTN chống sét van không`);
    warnings.push(`Số phần tử mỗi pha suy từ số liệu: ${elems} — soát lại ở bước Mẫu & cấu hình.`);
    const state = {
      type: 'CSV', v, cfg: T.normalizeCfg({ elems }), sum: { tick: {}, ev: {} }, att: {}, created: new Date().toISOString(),
      imported: { file: fileName, layout: 'CSV', at: new Date().toISOString() },
    };
    return { state, layout: 'CSV', count, warnings };
  }

  const HDR = /Phần tử|Elements|Hạng mục|Test items|Sơ đồ|I \(µA\)|P \(mW\)|C \(pF\)/;
  const isMine = blocks => blocks.some(b => (b.type === 'table' && b.rows.some(r => r.some(c => TITLE.test(c)))) || (b.type === 'p' && TITLE.test(b.text)));
  function read(tpl, fileName) {
    const blocks = ReportBlocks.blocksOf(tpl);
    if (!isMine(blocks)) throw new Error(`${fileName}: không phải BBTN chống sét van (không thấy "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN")`);
    return parse(blocks, fileName);
  }
  function readPdf(pages, fileName, opts) {
    const blocks = ReportBlocks.blocksOfPdf(pages, { hdr: HDR, title: 'BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN' });
    if (!isMine(blocks)) throw new Error(`${fileName}: không phải BBTN chống sét van (không thấy "BIÊN BẢN KIỂM ĐỊNH VÀ THÍ NGHIỆM CHỐNG SÉT VAN")`);
    const out = parse(blocks, fileName);
    if (opts && opts.ocr) out.warnings.push('PDF scan: số liệu đọc qua OCR có thể sai chữ số hoặc lệch cột — soát kỹ từng bảng.');
    return out;
  }

  window.CsvImportReport = { read, readPdf, parse };
})();
