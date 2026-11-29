// MBA mẫu chung 3 pha: số liệu Phụ lục biến dòng chân sứ theo mẫu phụ lục .docx của đơn vị (vd "PL BCT MBA 3 pha rời chung BBTN").
// Mẫu gồm: a. điện trở cách điện, b. đặc tính từ hóa (theo pha), c. cực tính, d. tỷ số biến, e. điện trở một chiều; mỗi phần
// chia theo phía "BCT sứ xuyên <cấp> kV" / "trung tính", cột Pha A/B/C là máy A/B/C của tổ. Ở đây chỉ dựng nội dung (chuỗi đã
// định dạng) và nhận dạng đoạn văn của mẫu; ghi vào file .docx ở js/data/bct-docx.js.
(function () {
  'use strict';
  const SIDES = ['hv', 'mv', 'n', 'lv'];
  // cột Pha A/B/C của mẫu → cột của lưới BCT: trung tính là N của từng máy (bảng trung tính riêng), hạ áp a/b/c
  const colsOf = side => (side === 'n' ? ['NA', 'NB', 'NC'] : side === 'lv' ? ['a', 'b', 'c'] : ['A', 'B', 'C']);
  const gridSide = side => side;
  const str = x => String(x ?? '').trim();
  const range = n => Array.from({ length: n }, (_, i) => i + 1);

  // Nội dung phụ lục: { visual, tIr, tDcr, ir|ratio|dcr: { phía: hàng[] }, ex: { phía: [hàng pha A, B, C] } }
  function model(state, schema, res, out) {
    const v = state.v, cfg = state.cfg || {}, calc = (res && res.calc) || {};
    const fmt = out || (x => x);
    const val = k => { const x = str(v[k]) || str(calc[k]); return x ? fmt(x) : ''; };
    const grid = id => Common.findGrid(schema, id);
    const M = { visual: str(v['bct.visual']), tIr: str(v['bct.t_ir']), tDcr: str(v['bct.t_dcr']), ir: {}, ratio: {}, dcr: {}, ex: {} };
    SIDES.forEach(side => {
      const gs = gridSide(side), cols = colsOf(side);
      const list = String((cfg.ctNo || {})[side] || '').split(/[,; ]+/).filter(Boolean);
      const ct = w => list[w - 1] || String(w);
      // a. cách điện: "Cuộn k – (Cuộn còn lại + Vỏ)", số cuộn theo các cuộn có số liệu
      const ir = grid(`bct.${gs}.ir`);
      const irRows = ir ? ir.rows.map(r => ({ w: +r.k.slice(1), vals: cols.map(c => val(`${ir.id}.${r.k}.${c}`)) })).filter(r => r.vals.some(Boolean)) : [];
      const nW = Math.max(0, ...irRows.map(r => r.w));
      M.ir[side] = irRows.map(r => {
        const others = range(nW).filter(k => k !== r.w);
        return { label: `Cuộn ${r.w} – (${others.length ? `Cuộn ${others.join(', ')} + ` : ''}Vỏ)`, vals: r.vals };
      });
      // d. tỷ số (tỷ số đo, sai số từng pha), e. điện trở một chiều: hàng CT<mã lõi> / S1-Sk có số liệu
      ['ratio', 'dcr'].forEach(kind => {
        const g = grid(`bct.${gs}.${kind}`);
        M[kind][side] = g ? g.rows.map(r => ({
          ct: `CT${ct(r.w)}`, tap: `S1-S${r.s}`,
          vals: kind === 'ratio' ? cols.flatMap(c => [val(`${g.id}.${r.k}.${c}`), val(`${g.id}.${r.k}.${c}e`)]) : cols.map(c => val(`${g.id}.${r.k}.${c}`)),
        })).filter(r => r.vals.some(Boolean)) : [];
      });
      // b. đặc tính từ hóa theo pha: 3 mốc (25 / 50 / 75 %) U (V) và I (mA); đầu cuộn theo đầu thực đo (CPC 100 / MRCT)
      M.ex[side] = cols.map(c => {
        const g = grid(side === 'n' ? `bct.n.ex.${c}` : `bct.${side}.ex.${c}`);
        if (!g) return [];
        return range(g.rows.length / 2).map(w => {
          const u = [1, 2, 3].map(p => val(`${g.id}.w${w}u.p${p}`)), i = [1, 2, 3].map(p => val(`${g.id}.w${w}i.p${p}`));
          if (!u.concat(i).some(Boolean)) return null;
          const last = (g.rows.find(r => r.k === `w${w}u`).label.match(/S(\d+):/) || [])[1] || '2';
          const tap = str(v[`${g.id}.tap.w${w}`]).replace(/\s*\(.*\)\s*$/, '') || `${ct(w)}S1-${ct(w)}S${last}`;
          return { tap: tap.replace(/\s*-\s*/, ' - '), u, i };
        }).filter(Boolean);
      });
    });
    return M;
  }

  // ---------------------------------------------------------------- nhận dạng đoạn văn của mẫu
  const PARTS = [[/^\s*a\s*[.)]\s*Đo điện trở cách điện/i, 'ir'], [/^\s*b\s*[.)]\s*Đặc tính từ/i, 'ex'], [/^\s*c\s*[.)]/i, 'pol'],
    [/^\s*d\s*[.)]\s*Tỷ số/i, 'ratio'], [/^\s*e\s*[.)]\s*Điện trở một chiều/i, 'dcr'], [/THIẾT BỊ THÍ NGHIỆM|Testing instruments/i, 'inst']];
  const RE = {
    title: /^\s*(?<v>PH[ỤU]\s*L[ỤU]C.*?)\s*$/i,
    visual: /Kiểm tra bên ngoài[^:]*:\s*(?<v>.*?)\s*$/i,
    temp: /t\s*=\s*(?<v>[\d.,]*)\s*o\s*C/i,
  };
  // → { title } | { visual } | { part } | { side: 'n' } | { kv } | { phase: 0..2 } | null
  function classify(text) {
    const t = String(text || '');
    if (RE.title.test(t) && t.trim().length < 30) return { title: true };
    if (RE.visual.test(t)) return { visual: true };
    const part = PARTS.find(([re]) => re.test(t));
    if (part) return { part: part[1] };
    if (/BCT\s*sứ\s*xuyên/i.test(t)) {
      if (/trung\s*tính|neutral/i.test(t)) return { side: 'n' };
      const kv = t.match(/(\d+(?:[.,]\d+)?)\s*kV/i);
      return kv ? { kv: +kv[1].replace(',', '.') } : null;
    }
    const ph = t.match(/^\s*\+?\s*Pha\s+([ABCabc])\s*$/);
    if (ph) return { phase: 'ABC'.indexOf(ph[1].toUpperCase()) };
    return null;
  }
  // cấp điện áp các phía trong mẫu → phía: cao nhất HV, kế tiếp MV, thấp nhất LV (mẫu chỉ có hai cấp: HV, LV)
  function sideMap(kvs) {
    const u = [...new Set(kvs)].sort((a, b) => b - a);
    const names = u.length >= 3 ? ['hv', 'mv', 'lv'] : ['hv', 'lv'];
    return kv => names[Math.min(u.indexOf(kv), names.length - 1)] || null;
  }

  // ---------------------------------------------------------------- BBTN BCT rời (mẫu "BBTN BCT MBA 3 pha rời")
  // Phần đầu biên bản (bảng 0): khe giá trị trong các đoạn văn của ô; ghi cả khi trống để không giữ thông tin trạm khác của
  // mẫu. Các ô thông số riêng của TI (số chế tạo, kiểu, cấp chính xác, công suất, tỷ số) giữ như mẫu.
  const HEAD_RE = {
    project: /\(Project\)\s*:\s*(?<v>.*?)\s*$/i,
    site: /\(Site\)\s*:\s*(?<v>.*?)\s*$/i,
    manuf: /\(Manufacturer\)\s*:\s*(?<v>.*?)\s*$/i,
    year: /manufacture\)\s*:\s*(?<v>.*?)\s*$/i,
    reason: /Purpose\s+of\s+test\)\s*:\s*(?<v>.*?)\s*$/i,
    date: /\(Date\)\s*:\s*(?<v>.*?)\s*$/i,
    temp: /\(Temp,?\)\s*=\s*(?<v>[\d.,…\s]*?)\s*0\s*C/i,
    hum: /\(Humidity\)\s*=\s*(?<v>[\d.,…\s]*?)\s*%/i,
  };
  // Hàng hạng mục của bảng 0: số thứ tự đầu dòng → hạng mục
  const ITEMS = { 1: 'visual', 2: 'ir', 3: 'ex', 4: 'pol', 5: 'ratio', 6: 'dcr' };
  const ITEM_FINDING = { ir: 'R cách điện TI chân sứ', ex: 'Đặc tính từ hóa V-A', pol: 'Cực tính TI chân sứ', ratio: 'Tỷ số biến TI chân sứ', dcr: 'R một chiều TI chân sứ' };
  function header(state, res) {
    const v = state.v;
    const vals = { project: str(v['meta.project']), site: str(v['meta.site']), manuf: str(v['meta.manuf']), year: str(v['meta.year']),
      reason: str(v['meta.reason']), date: str(v['meta.date']), temp: str(v['meta.ambT']), hum: str(v['meta.hum']) };
    const fs = ((res && res.findings) || []).filter(f => f.sec === 'bct');
    // ✓ khi có số liệu; đánh giá: có dòng không đạt → Không đạt, có số liệu → Đạt
    const items = {};
    Object.values(ITEMS).forEach(id => {
      const mine = id === 'visual' ? [] : fs.filter(f => f.item === ITEM_FINDING[id]);
      const has = id === 'visual' ? !!str(v['bct.visual']) : mine.length > 0;
      items[id] = { tick: has ? '✓' : '', ev: !has ? '' : mine.some(f => f.status === 'fail') ? 'Không đạt/Fail' : 'Đạt/Pass' };
    });
    return { vals, items };
  }
  const itemOf = text => ITEMS[(String(text || '').match(/^\s*(\d)\s*\./) || [])[1]] || null;

  // ---------------------------------------------------------------- nhập số liệu từ BBTN / phụ lục BCT (.docx)
  // R = nội dung đọc từ file (js/data/bct-docx.js read): ir: { phía: [{ w, vals }] }, ratio|dcr: { phía: [{ ct, tap, vals }] },
  // ex: { phía: [[{ tap, u, i }] pha A, B, C] }. Mã lõi (CT14, đầu 14S1-14S2) → cuộn: theo danh sách mã lõi ở Cấu hình khi đủ,
  // không thì lấy các mã trong file theo thứ tự (và đặt lại danh sách mã lõi, số cuộn). Trả { values, ctNo, cores, skipped }.
  function toValues(R, cfg) {
    const values = {}, ctNo = {}, cores = {}, skipped = [];
    const put = (k, x) => { if (str(x)) values[k] = str(x); };
    if (R.visual) put('bct.visual', R.visual);
    if (R.tIr) put('bct.t_ir', R.tIr);
    if (R.tDcr) put('bct.t_dcr', R.tDcr);
    const codeOf = tap => (String(tap || '').match(/^\s*(\d+)\s*S\s*\d+/i) || [])[1];
    const lastOf = tap => (String(tap || '').match(/S\s*(\d+)\s*$/i) || [])[1];
    SIDES.forEach(side => {
      const cols = colsOf(side);
      const codes = [];
      const add = c => { if (c && !codes.includes(c)) codes.push(c); };
      (R.ratio[side] || []).concat(R.dcr[side] || []).forEach(r => add(String(r.ct).replace(/^CT\s*/i, '')));
      (R.ex[side] || []).forEach(rows => rows.forEach(r => add(codeOf(r.tap))));
      const cfgList = String((cfg.ctNo || {})[side] || '').split(/[,; ]+/).filter(Boolean);
      const list = codes.every(c => cfgList.includes(c)) ? cfgList : codes;
      if (list !== cfgList) ctNo[side] = codes.join(',');
      const wOf = c => list.indexOf(String(c)) + 1;
      const irW = Math.max(0, ...(R.ir[side] || []).map(r => r.w));
      const n = Math.max(irW, ...codes.map(wOf));
      const max = side === 'n' ? Schema.BCT_N_CORES : Math.max(...Schema.BCT_SIDES[side].cores);
      const min = side === 'n' ? Schema.BCT_N_CORES : Math.min(...Schema.BCT_SIDES[side].cores);
      const nCores = Math.min(Math.max(n, min), max);
      if (side !== 'n' && n) cores[side] = nCores;
      (R.ir[side] || []).forEach(r => {
        if (r.w > nCores) { skipped.push(`${side} cuộn ${r.w} (cách điện)`); return; }
        cols.forEach((c, i) => put(`bct.${side}.ir.w${r.w}.${c}`, r.vals[i]));
      });
      ['ratio', 'dcr'].forEach(kind => (R[kind][side] || []).forEach(r => {
        const w = wOf(String(r.ct).replace(/^CT\s*/i, '')), s = +lastOf(r.tap);
        const okRow = w >= 1 && w <= nCores && (w < nCores ? s >= 2 && s <= 5 : s === 2);
        if (!okRow) { skipped.push(`${side} ${r.ct} ${r.tap}`); return; }
        cols.forEach((c, i) => {
          if (kind === 'ratio') { put(`bct.${side}.ratio.w${w}s${s}.${c}`, r.vals[2 * i]); put(`bct.${side}.ratio.w${w}s${s}.${c}e`, r.vals[2 * i + 1]); }
          else put(`bct.${side}.dcr.w${w}s${s}.${c}`, r.vals[i]);
        });
      }));
      (R.ex[side] || []).forEach((rows, i) => rows.forEach(r => {
        const w = wOf(codeOf(r.tap));
        if (w < 1 || w > nCores || !cols[i]) { skipped.push(`${side} ${r.tap} (từ hóa)`); return; }
        const g = `bct.${side}.ex.${cols[i]}`;
        [0, 1, 2].forEach(p => { put(`${g}.w${w}u.p${p + 1}`, r.u[p]); put(`${g}.w${w}i.p${p + 1}`, r.i[p]); });
        put(`${g}.tap.w${w}`, String(r.tap).replace(/\s+/g, ''));
      }));
    });
    return { values, ctNo, cores, skipped };
  }

  window.BctAppendix = { model, classify, sideMap, RE, colsOf, header, HEAD_RE, itemOf, toValues };
})();
