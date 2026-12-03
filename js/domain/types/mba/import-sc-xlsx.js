// Thí nghiệm ngắn mạch: đọc sheet "Ngắn mạch" của file Excel đơn vị (vd "Rcđ, Po, Un% MBA … .xlsx").
// Mỗi hàng: Pha | Số chế tạo | Đối tượng đo | S | Udm | Zbase | Nguồn (Lần đo / Xuất xưởng / sai số…) | Nhiệt độ |
// Vị trí nấc | Iđm | UN measured (V) | Imeasured (A) | Zmeas | Uk(%) | PN measured (kW).
// Hàng "Xuất xưởng" ghép với hàng "Lần đo" theo pha + nấc + Iđm (nhãn cặp cuộn của hàng xuất xưởng trong file có thể ghi nhầm).
// Đầu vào: mảng sheet, mỗi sheet là mảng hàng như XLSX.utils.sheet_to_json(..., { header: 1 }).
// → { tables: [{ ti, phase, serial, pair, title, mA: false, cols: [{ c, tap, u, i, z, zk, un, in }] }], ukRef: { "pha|cặp|nấc": Uk xx }, factory: [...] }
(function () {
  'use strict';
  const num = x => {
    if (typeof x === 'number') return Number.isFinite(x) ? x : NaN;
    const t = String(x ?? '').trim().replace(/\s/g, '').replace(',', '.');
    return t && /^-?\d*\.?\d+(e-?\d+)?$/i.test(t) ? Number(t) : NaN;
  };
  const low = s => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  const PAIRS = ['HV-MV', 'HV-LV', 'MV-LV'];
  const pairOf = s => {
    const t = String(s ?? '').toUpperCase().replace(/[–—−_]/g, '-').replace(/\s+/g, '');
    return PAIRS.includes(t) ? t : null;
  };
  // nấc "1", "9A", "17"; MV-LV không có nấc ("", "--") → ""
  const tapOf = s => { const t = String(s ?? '').trim(); return /^[-–—/]*$/.test(t) ? '' : t.toUpperCase(); };
  const ukKey = (phase, pair, tap) => `${phase || '-'}|${pair}|${tap || '-'}`;

  // Cột theo tiêu đề (không cứng vị trí)
  const COLS = [
    ['phase', h => /^pha$/.test(h)], ['serial', h => /số chế tạo|serial/.test(h)], ['pair', h => /đối tượng/.test(h)],
    ['src', h => /^nguồn/.test(h)], ['temp', h => /nhiệt độ/.test(h)], ['tap', h => /vị trí nấc|^nấc|tap/.test(h)],
    ['un', h => /^u\s*d[mđ]|^uđm/.test(h)], ['in', h => /^i\s*[đd]m/.test(h)], ['u', h => /^un\s*measured|^u\s*measured/.test(h)],
    ['i', h => /^i\s*measured/.test(h)], ['z', h => /^z\s*meas/.test(h)], ['uk', h => /^uk/.test(h)], ['pk', h => /^pn|^pk/.test(h)],
  ];
  function headerMap(row) {
    const m = {};
    (row || []).forEach((cell, j) => { const h = low(cell); const hit = COLS.find(([k, f]) => m[k] === undefined && f(h)); if (hit) m[hit[0]] = j; });
    return ['phase', 'src', 'u', 'i', 'uk'].every(k => m[k] !== undefined) ? m : null;
  }

  function parse(sheets) {
    const tests = [], factory = [];
    (sheets || []).forEach(rows => {
      let m = null;
      (rows || []).forEach(r => {
        const h = headerMap(r);
        if (h) { m = h; return; }
        if (!m) return;
        const phase = String(r[m.phase] ?? '').trim().toUpperCase();
        if (!['A', 'B', 'C'].includes(phase)) return;
        const src = low(r[m.src]);
        const x = { phase, serial: String(r[m.serial] ?? '').trim(), pair: pairOf(r[m.pair]), tap: tapOf(r[m.tap]),
          in: num(r[m.in]), un: num(r[m.un]), tempC: num(r[m.temp]), u: num(r[m.u]), i: num(r[m.i]), z: num(r[m.z]), uk: num(r[m.uk]), pk: num(r[m.pk]) };
        if (/^lần (đo|tn)|^lan do/.test(src)) { if (x.pair && Number.isFinite(x.uk)) tests.push(x); }
        else if (/xuất xưởng|xuat xuong|factory/.test(src) && !/sai số/.test(src)) { if (Number.isFinite(x.uk)) factory.push(x); }
      });
    });
    // ghép xuất xưởng ↔ lần đo: cùng pha + nấc + Iđm; không khớp thì theo nhãn cặp cuộn của hàng xuất xưởng
    const sameIn = (a, b) => Number.isFinite(a.in) && Number.isFinite(b.in) && Math.abs(a.in - b.in) <= 0.01 * Math.max(a.in, b.in);
    factory.forEach(f => {
      const t = tests.find(t => t.phase === f.phase && t.tap === f.tap && sameIn(t, f));
      f.pairFile = f.pair; if (t) f.pair = t.pair;
    });
    const tables = [], ukRef = {};
    ['A', 'B', 'C'].forEach(phase => PAIRS.forEach(pair => {
      const list = tests.filter(t => t.phase === phase && t.pair === pair);
      if (!list.length) return;
      tables.push({ ti: tables.length, phase, serial: list[0].serial, pair, title: pair, mA: false,
        cols: list.map((t, c) => ({ c, tap: t.tap, u: t.u, i: t.i, z: t.z, zk: t.uk, un: t.un, in: t.in, tempC: t.tempC })) });
    }));
    factory.forEach(f => { if (f.pair) ukRef[ukKey(f.phase, f.pair, f.tap)] = f.uk; });
    const relabeled = factory.filter(f => f.pairFile && f.pair && f.pairFile !== f.pair).length;
    return { tables, ukRef, factory, relabeled, phases: [...new Set(tests.map(t => t.phase))],
      serials: Object.fromEntries(tests.map(t => [t.phase, t.serial])) };
  }

  // Thẻ "Phép đo" của mục ngắn mạch từ số liệu đã đọc: mỗi hàng "Lần đo" một thẻ (pha, cặp cuộn, nấc, Uđm, Iđm, U, I,
  // Uk thí nghiệm, Uk xuất xưởng cùng pha · cặp · nấc). Nấc chính: nấc giữa các nấc đo của cặp cuộn (không có nấc → nấc chính).
  // opts: { testCase, freqHz } — tần số không ghi trong file: dùng tần số lưới (mặc định 50 Hz) cho cả f đo và f định mức.
  function cards(p, opts = {}) {
    const fx = opts.freqHz || 50, out = [];
    (p.tables || []).forEach(t => {
      const taps = t.cols.map(c => c.tap).filter(Boolean);
      const mid = taps.length ? taps[Math.floor((taps.length - 1) / 2)] : '';
      t.cols.forEach(c => {
        const ref = p.ukRef ? p.ukRef[ukKey(t.phase, t.pair, c.tap)] : undefined;
        // số hiển thị trên thẻ: dấu phẩy thập phân, làm tròn hợp lý (Uk 3 chữ số, U / I 4 chữ số)
        const s = (x, n = 4) => (Number.isFinite(x) ? String(+x.toFixed(n)).replace('.', ',') : '');
        out.push({ src: 'xls', pair: t.pair, tap: c.tap || '', phase: t.phase, testCase: opts.testCase || 'new',
          tapRole: !c.tap || c.tap === mid ? 'main' : 'other', tempC: s(t.tempC != null ? t.tempC : c.tempC),
          frequencyHz: String(fx), ratedFrequencyHz: String(fx), ratedVoltageKV: s(c.un), ratedCurrentA: s(c.in),
          testVoltage: s(c.u), testVoltageUnit: 'V', testCurrentA: s(c.i), ukPct: s(c.zk, 3),
          factoryUkPct: ref != null ? s(+ref, 3) : '', factoryUkFile: ref != null ? s(+ref, 3) : '' });
      });
    });
    return out;
  }

  window.MbaScXlsx = { parse, ukKey, cards };
})();
