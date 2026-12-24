// Tải BBTN từ QLTN (X45, admin, trang ẩn): cấu hình (trạm chọn từ danh mục, loại biên bản), cách nhận trạm từ chuỗi thiết bị
// trên lưới QLTN (mã dấu trang chạy trong tab QLTN: js/ui/qltn-bbtn-page.js). Xếp thư mục, đọc PDF, Excel:
// public/bbtn/bbtn.py trên máy người dùng (cùng cách nhận trạm — test/qltn-bbtn.test.js kiểm hai bên khớp nhau).
(function () {
  'use strict';
  const VIEW = 'Xem biên bản thí nghiệm';
  const MARK = 'SITETEST-BBTN';
  /** Loại biên bản: mã, tên, mẫu nhận theo cột "Danh mục" của lưới (chuỗi RegExp, cờ) — thứ tự quan trọng (lấy mẫu đầu tiên khớp) */
  const CATS = [
    { c: 'MBA', label: 'Máy biến áp lực', re: 'máy biến áp lực' },
    { c: 'MBA tự dùng', label: 'Máy biến áp tự dùng', re: 'máy biến áp tự dùng' },
    { c: 'MC', label: 'Máy cắt', re: 'máy cắt (SF6|chân không)' },
    { c: 'TU', label: 'Máy biến điện áp', re: 'biến điện áp' },
    { c: 'TI', label: 'Máy biến dòng điện', re: 'biến dòng điện' },
    { c: 'CSV', label: 'Chống sét van', re: 'chống sét van' },
    { c: 'DCL', label: 'Dao cách ly', re: 'dao cách ly' },
    { c: 'TBD', label: 'Tụ điện', re: 'thí nghiệm tụ điện', f: 'i' },
    { c: 'KH', label: 'Kháng dầu', re: 'kháng dầu(?! *\\/)' },
    { c: 'KK', label: 'Kháng khô', re: 'kháng khô' },
    { c: 'RT', label: 'Điện trở nối đất trung tính', re: 'điện trở nối đất trung tính' },
    { c: 'DAU', label: 'Dầu cách điện, khí hòa tan', re: 'dầu cách điện' },
    { c: 'PD', label: 'Phóng điện cục bộ', re: 'phóng điện cục bộ' },
    { c: 'FRA', label: 'Đáp ứng tần số quét', re: 'tần số quét' },
    { c: 'SUX', label: 'Sứ xuyên', re: 'sứ xuyên' },
    { c: 'SF6', label: 'Khí SF6', re: 'khí SF6' },
  ];

  /** Chữ thường, bỏ dấu, đ → d, gộp khoảng trắng (so khớp tên trạm gõ NFC / NFD đều được) */
  function plain(s) {
    return String(s || '').normalize('NFC').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ').trim();
  }
  /** Tên ngắn của trạm (bỏ "Trạm / TBA / Trạm biến áp / NMTĐ / Nhà máy điện" và cấp điện áp), vd "Trạm 220kV Gia Lâm" → "Gia Lâm" */
  function shortName(name) {
    return String(name || '').normalize('NFC').replace(/^\s*(trạm biến áp|trạm|tba|nmtđ|nmnđ|nmđ|nhà máy (thủy |nhiệt )?điện)\s*/i, '').replace(/^\d+\s*kv\s*/i, '')
      .replace(/\s*\d+\s*kv\s*$/i, '').replace(/\s+/g, ' ').trim();
  }
  /** Cấp điện áp trong tên trạm hoặc cột voltage_kv */
  function kvOf(name, kv) {
    const m = /(\d{2,3})\s*kv/i.exec(String(name || ''));
    return m ? m[1] : kv ? String(Math.round(Number(kv))) : '';
  }

  /** Danh sách trạm cho cấu hình: tên (thư mục), tên ngắn, từ khóa không dấu, cấp điện áp, đơn vị quản lý.
   * needKv: có trạm khác cùng từ khóa (vd 220kV và 500kV cùng tên) → phải khớp cả cấp điện áp.
   * @param {{ name: string, voltage_kv?: number|null, owner_unit?: string|null }[]} subs */
  function stationKeys(subs) {
    const list = (subs || []).filter(s => s && s.name).map(s => ({ name: String(s.name).normalize('NFC').trim(), short: shortName(s.name), kw: plain(shortName(s.name)),
      kv: kvOf(s.name, s.voltage_kv), org: String(s.owner_unit || '').normalize('NFC').trim(), needKv: false }));
    list.forEach(a => { a.needKv = list.some(b => b !== a && b.kw === a.kw); });
    return list.filter(a => a.kw.length >= 2);
  }
  /** Trạm khớp với một đoạn chuỗi (phần trạm hoặc phần ngăn lộ của cột thiết bị). Từ khóa dài khớp trước (tránh "Hòa Bình" ăn "Hòa Bình Mới").
   * @param {string} s @param {ReturnType<typeof stationKeys>} keys */
  function match1(s, keys) {
    const p = ' ' + plain(s).replace(/[^a-z0-9]+/g, ' ') + ' ';
    const hit = keys.filter(k => p.includes(' ' + k.kw.replace(/[^a-z0-9]+/g, ' ') + ' ')).sort((a, b) => b.kw.length - a.kw.length);
    if (!hit.length) return null;
    const top = hit.filter(k => k.kw === hit[0].kw);
    if (top.length === 1 && !top[0].needKv) return top[0];
    const byKv = top.filter(k => k.kv && new RegExp('(^|\\D)' + k.kv + '\\s*kv', 'i').test(p));
    return byKv.length === 1 ? byKv[0] : null;
  }
  /** Trạm của dòng lưới: cột thiết bị dạng "<thiết bị>#<trạm>#<ngăn lộ>" — xét phần trạm trước, rồi cả chuỗi */
  function stationOf(tb, keys) {
    const s = String(tb || '');
    const i = s.indexOf('#');
    const src = i < 0 ? '' : s.slice(i + 1);
    if (!src) return null;
    return match1(src.split('#')[0], keys) || match1(src, keys);
  }
  /** Loại biên bản theo cột Danh mục (null: ngoài phạm vi: rơ le, đồng hồ, mạch so lệch…) */
  function catOf(dm) {
    const d = String(dm || '').normalize('NFC');
    if (/so lệch|mạch/i.test(d) && !/máy cắt (SF6|chân)/.test(d)) return null;
    const c = CATS.find(x => new RegExp(x.re, x.f || '').test(d));
    return c ? c.c : null;
  }

  /** Cấu hình chép sang dấu trang và lưu cạnh bbtn.py
   * @param {{ subs: any[], picked: string[], cats: string[], out?: string, deleted?: boolean }} o */
  function config(o) {
    const all = stationKeys(o.subs);
    const pick = new Set((o.picked || []).map(n => String(n).normalize('NFC').trim()));
    const stations = all.filter(k => pick.has(k.name));
    const others = all.filter(k => !pick.has(k.name)).map(k => k.short);
    return { mark: MARK, v: 1, stations, others, cats: CATS.filter(c => (o.cats || []).includes(c.c)).map(c => c.c), deleted: o.deleted !== false, out: o.out || '' };
  }

  window.QltnBbtn = { VIEW, MARK, CATS, plain, shortName, kvOf, stationKeys, match1, stationOf, catOf, config };
})();
