// Thống kê thiết bị có kết quả bất thường (trang "Thống kê bất thường", js/ui/abnormal-ui.js).
// Đầu vào là dữ liệu CSDL đã đọc (DB.abnormalData): thiết bị, lần thí nghiệm hiện trường, dòng đánh giá Không đạt / Cần xem xét.
// Không tự đánh giá lại: chỉ gom các dòng test_findings mà app đã ghi khi lưu biên bản.
(function () {
  'use strict';

  const ST_TEXT = { fail: 'Không đạt', warn: 'Cần xem xét' };
  const SESS_TEXT = { draft: 'Nháp', final: 'Đã chốt' };
  // Loại thiết bị con (sứ, OLTC, biến dòng chân sứ): đánh giá nằm trong biên bản của máy chính → không đếm riêng
  const COMPONENT = ['SU', 'OLTC', 'BCT'];

  const str = x => (x == null ? '' : String(x).trim());
  const fold = x => str(x).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const vnDate = d => (/^\d{4}-\d{2}-\d{2}/.test(str(d)) ? str(d).slice(0, 10).split('-').reverse().join('/') : str(d));

  // Pha / vị trí đọc từ cột "location" của dòng đánh giá ("pha A – …", "cao áp (HV) – A [S-hv-A]", "Sứ a"); không rõ → ''
  function phaseOf(loc) {
    const s = str(loc);
    if (!s) return '';
    let m = s.match(/\bpha\s+([A-Ca-c]|N)(?![\p{L}\d])/iu);
    if (m) return m[1] === 'n' ? 'N' : m[1]; // giữ chữ thường a/b/c (phía hạ áp)
    m = s.match(/\[S-[a-z]+-([A-Ca-c]|N)\]/);
    if (m) return m[1];
    m = s.match(/–\s*([A-C]m?|[a-c]|N)\s*(?:\[|$)/);
    if (m) return m[1];
    m = s.match(/^Sứ\s+([A-Ca-c]|N)$/u);
    if (m) return m[1];
    return '';
  }

  // Nội dung bất thường gộp một ô: giá trị đo, quy đổi, tham chiếu, độ lệch, giới hạn, ghi chú
  function detailOf(f) {
    const parts = [];
    if (str(f.measured)) parts.push('Đo: ' + str(f.measured));
    if (str(f.converted)) parts.push('quy đổi: ' + str(f.converted));
    if (str(f.reference)) parts.push('tham chiếu: ' + str(f.reference));
    if (str(f.deviation)) parts.push('độ lệch: ' + str(f.deviation));
    if (str(f.limit_text)) parts.push('giới hạn: ' + str(f.limit_text));
    let s = parts.join('; ');
    if (str(f.note)) s += (s ? ' — ' : '') + str(f.note);
    return s;
  }

  // Lần thí nghiệm sau hơn: ngày, lần trong ngày, thời điểm sửa
  const later = (a, b) => (str(a.test_date) !== str(b.test_date) ? str(a.test_date) > str(b.test_date)
    : (a.day_seq || 1) !== (b.day_seq || 1) ? (a.day_seq || 1) > (b.day_seq || 1) : str(a.updated_at) > str(b.updated_at));

  const DEFAULTS = { scope: 'latest', level: 'all', sub: '', cls: '', from: '', to: '', finalOnly: false, q: '' };

  /**
   * data: { equipment: v_equipment[], sessions: v_session_list[], findings: test_findings[], classes?: equipment_classes[] }
   * opts: scope 'latest' (lần TN gần nhất của mỗi thiết bị) | 'all'; level 'fail' | 'all' (Không đạt + Cần xem xét);
   *       sub (tên trạm), cls (mã loại), from / to (YYYY-MM-DD), finalOnly, q (tìm nhanh, không dấu)
   * sectionTitle(classCode, sectionId) → tên hạng mục hiển thị (không truyền: giữ mã)
   */
  function build(data, options, sectionTitle) {
    const o = Object.assign({}, DEFAULTS, options || {});
    const title = (c, s) => (sectionTitle && sectionTitle(c, s)) || str(s);
    const classes = data.classes || [];
    const isComp = c => { const k = classes.find(x => x.code === c); return k ? !!k.is_component : COMPONENT.includes(c); };
    const className = c => { const k = classes.find(x => x.code === c); return k ? k.name_vi : c; };
    const eqById = new Map((data.equipment || []).map(e => [e.id, e]));
    const subOf = s => str(s.substation_name) || str((eqById.get(s.equipment_id) || {}).substation_name);
    const clsOf = s => str(s.class_code) || str((eqById.get(s.equipment_id) || {}).class_code);

    // lần thí nghiệm hiện trường trong phạm vi lọc (bỏ FAT, bản đã thay thế)
    let sess = (data.sessions || []).filter(s => s.kind !== 'FAT' && s.status !== 'superseded'
      && (!o.finalOnly || s.status === 'final')
      && (!o.from || str(s.test_date) >= o.from) && (!o.to || str(s.test_date) <= o.to)
      && (!o.sub || subOf(s) === o.sub) && (!o.cls || clsOf(s) === o.cls));
    if (o.scope === 'latest') {
      const best = new Map();
      sess.forEach(s => { const b = best.get(s.equipment_id); if (!b || later(s, b)) best.set(s.equipment_id, s); });
      sess = [...best.values()];
    }
    const sessById = new Map(sess.map(s => [s.id, s]));
    const levels = o.level === 'fail' ? ['fail'] : ['fail', 'warn'];

    let rows = (data.findings || []).filter(f => sessById.has(f.session_id) && levels.includes(f.status)).map(f => {
      const s = sessById.get(f.session_id), e = eqById.get(s.equipment_id) || {};
      const cls = clsOf(s);
      return {
        sessionId: s.id, equipmentId: s.equipment_id, hasForm: s.has_form !== false,
        sub: subOf(s), bay: str(s.bay_code) || str(e.bay_code), cls, clsName: className(cls),
        serial: str(s.serial_no) || str(e.serial_no), name: str(s.equipment_name) || str(e.name),
        date: str(s.test_date), reportNo: str(s.report_no), reason: str(s.reason), sessStatus: s.status,
        phase: phaseOf(f.location), section: str(f.section), sectionTitle: title(cls, f.section),
        item: str(f.item), loc: str(f.location), detail: detailOf(f), status: f.status, basis: str(f.basis),
        // Đề xuất hướng xử lý: lấy nguyên văn từ biên bản (kỹ sư ghi), app không tự đề xuất
        recommend: str(s.recommend), conclusion: str(s.conclusion),
      };
    });
    if (str(o.q)) {
      // cả cụm như ô tìm của trang Biên bản đã lưu ("ty so" khớp "tỷ số", không khớp từng chữ rời rạc)
      const q = fold(o.q).replace(/\s+/g, ' ');
      rows = rows.filter(r => fold([r.sub, r.bay, r.cls, r.clsName, r.serial, r.name, r.date, vnDate(r.date), r.reportNo, r.phase,
        r.sectionTitle, r.item, r.loc, r.detail, ST_TEXT[r.status], r.recommend].join(' | ')).replace(/\s+/g, ' ').includes(q));
    }
    const cmp = (a, b) => a.sub.localeCompare(b.sub, 'vi') || a.bay.localeCompare(b.bay, 'vi') || a.cls.localeCompare(b.cls)
      || a.serial.localeCompare(b.serial, 'vi') || b.date.localeCompare(a.date) || (a.status === b.status ? 0 : a.status === 'fail' ? -1 : 1)
      || a.sectionTitle.localeCompare(b.sectionTitle, 'vi', { numeric: true }) || a.phase.localeCompare(b.phase);
    rows.sort(cmp);

    // Đếm theo loại: thiết bị đang lắp (không tính thiết bị con), đã thí nghiệm trong phạm vi, có Không đạt, chỉ Cần xem xét
    const eqs = (data.equipment || []).filter(e => !isComp(e.class_code) && e.is_installed !== false
      && (!o.sub || str(e.substation_name) === o.sub) && (!o.cls || e.class_code === o.cls));
    const tested = new Set(sess.map(s => s.equipment_id));
    const failEq = new Set(rows.filter(r => r.status === 'fail').map(r => r.equipmentId));
    const warnEq = new Set(rows.filter(r => r.status === 'warn' && !failEq.has(r.equipmentId)).map(r => r.equipmentId));
    const codes = [...new Set(eqs.map(e => e.class_code).concat(rows.map(r => r.cls)))].filter(Boolean);
    const order = c => { const i = classes.findIndex(x => x.code === c); return i < 0 ? 999 : i; };
    codes.sort((a, b) => order(a) - order(b) || a.localeCompare(b));
    const byClass = codes.map(c => {
      const ids = new Set(eqs.filter(e => e.class_code === c).map(e => e.id));
      rows.filter(r => r.cls === c).forEach(r => ids.add(r.equipmentId)); // thiết bị đã tháo nhưng còn biên bản trong phạm vi
      const n = set => [...ids].filter(id => set.has(id)).length;
      return { code: c, name: className(c), total: ids.size, tested: n(tested), fail: n(failEq), warn: n(warnEq), findings: rows.filter(r => r.cls === c).length };
    });
    const sum = k => byClass.reduce((a, x) => a + x[k], 0);
    const totals = { total: sum('total'), tested: sum('tested'), fail: sum('fail'), warn: sum('warn'), findings: rows.length };

    // Đếm theo trạm: số thiết bị bất thường, số dòng
    const subs = new Map();
    rows.forEach(r => {
      const k = r.sub || '(chưa gắn trạm)';
      const x = subs.get(k) || { sub: k, eq: new Set(), fail: 0, warn: 0 };
      x.eq.add(r.equipmentId); x[r.status] += 1; subs.set(k, x);
    });
    const bySub = [...subs.values()].map(x => ({ sub: x.sub, equipment: x.eq.size, fail: x.fail, warn: x.warn }))
      .sort((a, b) => b.equipment - a.equipment || a.sub.localeCompare(b.sub, 'vi'));

    return { opts: o, rows, byClass, bySub, totals, sessions: sess.length };
  }

  // Lựa chọn bộ lọc: trạm, loại có trong dữ liệu
  function choices(data) {
    const subs = new Set(), cls = new Set();
    (data.equipment || []).forEach(e => { if (str(e.substation_name)) subs.add(str(e.substation_name)); });
    (data.sessions || []).forEach(s => { if (str(s.substation_name)) subs.add(str(s.substation_name)); if (s.kind !== 'FAT' && str(s.class_code)) cls.add(str(s.class_code)); });
    (data.equipment || []).forEach(e => { if (e.class_code && !COMPONENT.includes(e.class_code)) cls.add(e.class_code); });
    return { subs: [...subs].sort((a, b) => a.localeCompare(b, 'vi')), classes: [...cls].sort() };
  }

  // Mô tả bộ lọc (dòng đầu file Excel, chú thích trên trang)
  function describe(o, subLabel) {
    const parts = [o.scope === 'latest' ? 'Lần thí nghiệm gần nhất của mỗi thiết bị' : 'Mọi lần thí nghiệm',
      o.level === 'fail' ? 'chỉ Không đạt' : 'Không đạt và Cần xem xét'];
    if (o.finalOnly) parts.push('chỉ biên bản đã chốt');
    if (o.sub) parts.push('trạm ' + (subLabel || o.sub));
    if (o.cls) parts.push('loại ' + o.cls);
    if (o.from || o.to) parts.push(`ngày ${o.from ? vnDate(o.from) : '…'} – ${o.to ? vnDate(o.to) : '…'}`);
    if (str(o.q)) parts.push(`tìm "${str(o.q)}"`);
    return parts.join('; ');
  }

  // Bảng cho file Excel: Tổng hợp theo loại, Theo trạm, Chi tiết bất thường (mảng hàng — SheetJS aoa_to_sheet)
  function sheets(r, meta = {}) {
    const head = [['THỐNG KÊ THIẾT BỊ CÓ KẾT QUẢ BẤT THƯỜNG'], ['Phạm vi: ' + describe(r.opts)], ['Ngày xuất: ' + (meta.exportedAt || '')], []];
    const summary = head.concat([['Mã loại', 'Loại thiết bị', 'Số thiết bị', 'Đã thí nghiệm (trong phạm vi)', 'Có hạng mục Không đạt', 'Chỉ Cần xem xét', 'Số dòng bất thường']],
      r.byClass.map(c => [c.code, c.name, c.total, c.tested, c.fail, c.warn, c.findings]),
      [['', 'Tổng', r.totals.total, r.totals.tested, r.totals.fail, r.totals.warn, r.totals.findings]]);
    const bySub = [['Trạm', 'Số thiết bị bất thường', 'Dòng Không đạt', 'Dòng Cần xem xét']].concat(r.bySub.map(s => [s.sub, s.equipment, s.fail, s.warn]));
    const detail = [['STT', 'Trạm', 'Ngăn lộ', 'Loại', 'Số chế tạo', 'Tên thiết bị', 'Ngày TN', 'Số BB', 'Lý do TN', 'Biên bản', 'Pha', 'Hạng mục', 'Nội dung', 'Vị trí', 'Chi tiết bất thường', 'Đánh giá', 'Căn cứ', 'Đề xuất hướng xử lý (kiến nghị trong biên bản)', 'Kết luận biên bản']]
      .concat(r.rows.map((x, i) => [i + 1, x.sub, x.bay, x.cls, x.serial, x.name, vnDate(x.date), x.reportNo, x.reason, SESS_TEXT[x.sessStatus] || x.sessStatus,
        x.phase, x.sectionTitle, x.item, x.loc, x.detail, ST_TEXT[x.status] || x.status, x.basis, x.recommend, x.conclusion]));
    return { summary, bySub, detail };
  }

  // Tên hạng mục theo loại thiết bị: "6. Tgδ và điện dung cuộn dây" từ schema mặc định của gói (mã hạng mục không đổi theo cấu hình)
  function titler() {
    const map = {};
    const T = window.EquipmentTypes;
    (T ? T.list() : []).forEach(t => {
      try {
        const sc = t.buildSchema(t.normalizeCfg(t.defaultCfg()));
        const m = map[t.classCode] || (map[t.classCode] = {});
        sc.sections.forEach(s => { if (!m[s.id]) m[s.id] = `${s.no}. ${s.title}`; });
      } catch (_) { /* gói lỗi dựng schema: giữ mã hạng mục */ }
    });
    return (cls, id) => (map[cls] && map[cls][id]) || '';
  }

  window.AbnormalStats = { build, choices, describe, sheets, titler, phaseOf, detailOf, vnDate, ST_TEXT, SESS_TEXT, DEFAULTS };
})();
