// Bộ đọc file lưu trữ máy đo thời gian máy cắt Megger (Programma) TM1800: file .arc xuất từ máy (một trạm, nhiều lần thử).
// Cấu trúc file (tự giải, không có tài liệu hãng): đầu file mô tả trạm, sau đó là chuỗi bản ghi nối tiếp
//   [01 00 00 00 01 00][u32 tổng độ dài bản ghi][u32 độ dài sau giải nén][đường dẫn 80 byte][tên 14 byte][ngày DOS][giờ DOS][dữ liệu]
// dữ liệu nén PKWARE DCL "implode" (giải bằng blast bên dưới, chuyển từ zlib/contrib/blast của Mark Adler).
// Thư mục "test\<n>\" chứa test.id (mã lần thử, mô tả, ngày, người đo), breaker.id (số chế tạo, ngăn — nếu có) và
// breaker.spc (số chỗ cắt, số bộ truyền động…); "test\<n>\test\" chứa kết quả từng lần đo: <THAO TÁC>.P0k (tham số máy tính:
// thời gian đóng/cắt từng tiếp điểm, R cuộn dây, điện áp điều khiển), .o0k, .X0k / .D0k (sóng — không đọc).
// THAO TÁC: CLOSE, OPEN, CLS-OPN (CO), OPN-CLS (OC), O-C-O. Bản TM1800 cũ ghi đường dẫn, tên file chữ hoa, không ghi ngày.
(function () {
  'use strict';

  // ---------------------------------------------------------------- giải nén PKWARE DCL (blast)
  const LITLEN = [11, 124, 8, 7, 28, 7, 188, 13, 76, 4, 10, 8, 12, 10, 12, 10, 8, 23, 8, 9, 7, 6, 7, 8, 7, 6, 55, 8, 23, 24, 12, 11, 7, 9, 11, 12, 6, 7, 22, 5,
    7, 24, 6, 11, 9, 6, 7, 22, 7, 11, 38, 7, 9, 8, 11, 9, 12, 8, 12, 5, 38, 5, 38, 5, 11, 7, 5, 6, 21, 6, 10, 53, 8, 7, 24, 10, 27, 44, 253, 253, 253, 252, 252,
    252, 13, 12, 45, 12, 45, 12, 61, 12, 45, 44, 173];
  const LENLEN = [2, 35, 36, 53, 38, 23];
  const DISTLEN = [2, 20, 53, 230, 247, 151, 248];
  const BASE = [3, 2, 4, 5, 6, 7, 8, 9, 10, 12, 16, 24, 40, 72, 136, 264];
  const EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8];

  function huff(rep) {
    const length = [];
    rep.forEach(r => { for (let i = 0; i <= r >> 4; i++) length.push(r & 15); });
    const count = new Array(14).fill(0);
    length.forEach(l => { count[l]++; });
    const offs = new Array(14).fill(0);
    for (let i = 1; i < 13; i++) offs[i + 1] = offs[i] + count[i];
    const sym = new Array(length.length).fill(0);
    length.forEach((l, s) => { if (l) sym[offs[l]++] = s; });
    return { count, sym };
  }
  let TABLES = null;
  const tables = () => (TABLES = TABLES || { lit: huff(LITLEN), len: huff(LENLEN), dist: huff(DISTLEN) });

  // Giải một luồng nén bắt đầu tại pos; trả { out: Uint8Array, end }
  function blast(d, pos) {
    const T = tables();
    let p = pos, buf = 0, cnt = 0;
    const bits = n => {
      while (cnt < n) {
        if (p >= d.length) throw new Error('hết dữ liệu');
        buf |= d[p++] << cnt; cnt += 8;
      }
      const v = buf & ((1 << n) - 1);
      buf >>>= n; cnt -= n;
      return v;
    };
    const decode = h => {
      let code = 0, first = 0, index = 0;
      for (let len = 1; len < 14; len++) {
        code |= bits(1) ^ 1;
        const c = h.count[len];
        if (code < first + c) return h.sym[index + code - first];
        index += c; first += c; first <<= 1; code <<= 1;
      }
      throw new Error('mã nén sai');
    };
    const lit = bits(8), dict = bits(8);
    if (lit > 1 || dict < 4 || dict > 6) throw new Error('đầu luồng nén sai');
    let out = new Uint8Array(4096), n = 0;
    const put = b => {
      if (n === out.length) { const o = new Uint8Array(out.length * 2); o.set(out); out = o; }
      out[n++] = b;
    };
    for (;;) {
      if (bits(1)) {
        const s = decode(T.len);
        const len = BASE[s] + bits(EXTRA[s]);
        if (len === 519) break;
        const sh = len === 2 ? 2 : dict;
        const dist = (decode(T.dist) << sh) + bits(sh) + 1;
        if (dist > n) throw new Error('khoảng cách nén sai');
        for (let i = 0; i < len; i++) put(out[n - dist]);
      } else put(lit ? decode(T.lit) : bits(8));
    }
    return { out: out.subarray(0, n), end: p };
  }

  // ---------------------------------------------------------------- bản ghi
  const PRE = [1, 0, 0, 0, 1, 0];
  const WANT = /(^|[^a-z])(test\.id|breaker\.id|breaker\.spc)$|\.P\d+$/i;
  const latin1 = a => { let s = ''; for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return s; };
  const cstr = a => { const z = a.indexOf(0); return latin1(z < 0 ? a : a.subarray(0, z)); };
  const u32 = (d, i) => (d[i] | (d[i + 1] << 8) | (d[i + 2] << 16) | (d[i + 3] << 24)) >>> 0;
  const isPre = (d, i) => PRE.every((b, k) => d[i + k] === b);

  function records(d) {
    let r = -1;
    for (let i = 0; i + 112 <= d.length; i++) if (isPre(d, i)) { r = i; break; }
    if (r < 0) throw new Error('không thấy bản ghi nào');
    const out = [];
    let broken = false;
    while (r + 112 <= d.length) {
      if (!isPre(d, r)) { broken = true; break; }
      const total = u32(d, r + 6), usize = u32(d, r + 10);
      if (total < 112 || r + total > d.length) { broken = true; break; }
      const path = cstr(d.subarray(r + 14, r + 94)), name = cstr(d.subarray(r + 94, r + 108));
      let text = '';
      // chỉ giải nén file cần đọc (sóng .X0k chiếm gần hết dung lượng, giải nén chậm)
      if (usize > 0 && total > 112 && WANT.test(name)) {
        try { text = latin1(blast(d.subarray(0, r + total), r + 112).out); } catch (e) { text = null; }
      }
      out.push({ path, name, text });
      r += total;
    }
    return { recs: out, broken };
  }

  // ---------------------------------------------------------------- nội dung text
  // "KEY = "giá trị"" trong một khối
  const field = (t, k) => { const m = new RegExp(`^\\s*${k}\\s*=\\s*"?([^"\\r\\n]*)"?`, 'm').exec(t || ''); return m ? m[1].trim() : ''; };
  const num = s => { const x = parseFloat(String(s).replace(',', '.')); return Number.isFinite(x) ? x : NaN; };

  // Tham số kết quả (file .P0k / .o0k): [{ id, label, value, unit, obj, valid }]
  function params(t) {
    const out = [];
    const re = /PARAMETER BEGIN([\s\S]*?)PARAMETER END/g;
    let m;
    while ((m = re.exec(t || ''))) {
      const b = m[1];
      const raw = field(b, 'VALUE');
      out.push({ id: +field(b, 'ID'), label: field(b, 'LABEL'), value: num(raw), raw, unit: field(b, 'UNIT'), obj: field(b, 'OBJECTID'), valid: field(b, 'VALID') === '1' });
    }
    return out;
  }

  // Tên thao tác trong file → mã: CLOSE → C, OPEN → O, CLS-OPN → CO, OPN-CLS → OC, O-C-O → OCO
  function opOf(stem) {
    const s = String(stem || '').toUpperCase().replace(/[^A-Z]/g, '');
    return ({ CLOSE: 'C', CLS: 'C', C: 'C', OPEN: 'O', OPN: 'O', O: 'O', CLSOPN: 'CO', CO: 'CO', OPNCLS: 'OC', OC: 'OC', OCO: 'OCO', OPNCLSOPN: 'OCO' })[s] || '';
  }
  const pad2 = s => String(s || '').padStart(2, '0');

  /**
   * Đọc file .arc.
   * @param {ArrayBuffer|Uint8Array} buf
   * @returns {{ file, station, tests: [{ folder, id, desc, operator, date, time, serial, bay, spc: {breaks, resistors, mechs, poles}, recs: [{ op, stem, n, at, params }] }], warnings: string[] }}
   *   recs sắp theo thao tác rồi số thứ tự lần đo (P01, P02…); at = "hh:mm:ss" lúc ghi.
   */
  function parse(buf, fileName) {
    const d = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let res;
    try { res = records(d); } catch (e) { throw new Error(`${fileName}: không phải file lưu trữ TM1800 (.arc) — ${e.message}`); }
    const warnings = [];
    if (res.broken) warnings.push('File bị cắt cụt hoặc có đoạn không đọc được; chỉ lấy phần đọc được');
    if (res.recs.some(r => r.text === null)) warnings.push('Có bản ghi không giải nén được');
    const tests = new Map();
    const T = n => { if (!tests.has(n)) tests.set(n, { folder: n, id: '', desc: '', operator: '', date: '', time: '', serial: '', bay: '', spc: null, recs: [] }); return tests.get(n); };
    let station = '';
    res.recs.forEach(r => {
      const path = r.path.replace(/\//g, '\\');
      if (!path && r.name.toLowerCase() === 'breaker.id') station = field(r.text, 'STATION');
      let m = /^test\\(\d+)\\$/i.exec(path);
      if (m) {
        const t = T(+m[1]);
        if (/test\.id$/i.test(r.name) && r.text) {
          t.id = field(r.text, 'ID'); t.desc = field(r.text, 'DESCRIPTION'); t.operator = field(r.text, 'OPERATOR');
          const y = field(r.text, 'YEAR');
          t.date = y ? `${pad2(field(r.text, 'DAY'))}/${pad2(field(r.text, 'MONTH'))}/${y}` : '';
          t.time = field(r.text, 'TIME');
        }
        if (/breaker\.id$/i.test(r.name) && r.text) { t.serial = field(r.text, 'BREAKER') || field(r.text, 'SERIAL_NO'); t.bay = field(r.text, 'COMPARTMENT'); }
        if (/breaker\.spc$/i.test(r.name) && r.text) {
          t.spc = { breaks: +field(r.text, 'NR_OF_BREAKS') || 1, resistors: +field(r.text, 'NR_OF_RESISTORS') || 0,
            mechs: +field(r.text, 'NR_OF_OP_MECHS') || 0, poles: +field(r.text, 'NR_OF_POLES') || 3 };
        }
        return;
      }
      m = /^test\\(\d+)\\test\\$/i.exec(path);
      const f = m && /^(.+)\.P(\d+)$/i.exec(r.name);
      if (!f || !r.text) return;
      const op = opOf(f[1]);
      if (!op) return;
      T(+m[1]).recs.push({ op, stem: f[1], n: +f[2], at: field(r.text, 'RECORDING_TIME'), params: params(r.text) });
    });
    const ORDER = ['C', 'O', 'CO', 'OC', 'OCO'];
    const list = Array.from(tests.values()).sort((a, b) => a.folder - b.folder);
    list.forEach(t => t.recs.sort((a, b) => ORDER.indexOf(a.op) - ORDER.indexOf(b.op) || a.n - b.n));
    if (!list.some(t => t.recs.length)) warnings.push('File không có kết quả đo (chỉ có cấu hình lần thử)');
    return { file: fileName, station, tests: list, warnings };
  }

  window.Tm1800 = { parse, params, blast, opOf };
})();
