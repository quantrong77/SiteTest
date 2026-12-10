// Xử lý danh mục tài liệu tham khảo; chỉ chứa hàm thuần, không truy cập trình duyệt hay CSDL.
(function () {
  'use strict';
  const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const clean = s => String(s == null ? '' : s).trim();
  // Nhóm tài liệu (cột "Nhóm" của file Excel) → mã loại thiết bị trong CSDL (equipment_classes.code)
  const GROUP_CLASS = [
    [/^(may bien ap|dau cach dien)$/, 'MBA'],
    [/^(may )?bien dong( dien)?$/, 'TI'],
    [/^(may )?bien dien ap$/, 'TU'],
    [/^khang( dien)?( dau)?$/, 'KH'],
    [/^may cat$/, 'MC'],
    [/^dao cach ly|^dao tiep dia$/, 'DCL'],
    [/^chong set( van)?$/, 'CSV'],
  ];
  function classCodesOf(group) {
    const g = norm(group);
    return GROUP_CLASS.filter(([re]) => re.test(g)).map(([, code]) => code);
  }
  const keyPart = value => clean(value).replace(/\s+/g, '').toLocaleLowerCase('vi');
  function mergeImport(existing, incoming, sections) {
    const key = d => JSON.stringify([keyPart(d.kind), keyPart(d.code), keyPart(d.edition)]);
    const byKey = new Map((existing || []).map(d => [key(d), d]));
    const rows = [];
    // dòng trùng khóa trong file Excel: dòng sau thay dòng trước, chỉ tính một lần
    const uniq = new Map();
    (incoming || []).forEach(s => uniq.set(key(s), s));
    const duplicates = (incoming || []).length - uniq.size;
    let added = 0, updated = 0, unchanged = 0;
    uniq.forEach(source => {
      const old = byKey.get(key(source));
      const row = Object.assign({}, old || {});
      Object.keys(source).forEach(k => { if (k !== '_sectionsText' && source[k] !== '' && source[k] != null) row[k] = source[k]; });
      row.kind = source.kind;
      ['code', 'edition', 'title', 'scope', 'tcvn', 'note', 'equipment_group'].forEach(k => { if (source[k] != null && clean(source[k])) row[k] = source[k]; });
      if (old && (old.sections || []).length) row.sections = old.sections;
      else row.sections = sectionsFromText(source._sectionsText, sections);
      if (!old || !old.class_codes || !old.class_codes.length) row.class_codes = classCodesOf(source.equipment_group);
      if (old && filesOf(old).length) row.status = old.status;
      else row.status = source.status;
      ['code', 'edition', 'tcvn', 'note', 'scope', 'equipment_group'].forEach(k => { if (row[k] === '') row[k] = null; });
      const signature = JSON.stringify(row);
      if (!old) added++; else if (JSON.stringify(old) === signature) unchanged++; else updated++;
      rows.push(row);
    });
    return { rows, added, updated, unchanged, duplicates };
  }
  function parseCatalog(rows) {
    const headers = ['STT', 'Nhóm thiết bị', 'Ưu tiên', 'Số hiệu', 'Phiên bản', 'Tên tiêu chuẩn', 'Nội dung chính', 'Dùng cho', 'Trạng thái', 'TCVN tương đương', 'Ghi chú'];
    const aliases = [ ['stt'], ['nhom thiet bi'], ['uu tien'], ['so hieu'], ['phien ban'], ['ten tieu chuan', 'ten tieu chuan tieng anh'], ['noi dung chinh'], ['dung cho', 'dung cho hang muc app'], ['trang thai'], ['tcvn tuong duong'], ['ghi chu'] ];
    const headAt = (rows || []).findIndex(r => { const n = (r || []).map(norm); return n.includes('stt') && n.some(x => x.includes('so hieu')) && n.some(x => x.includes('trang thai')); });
    if (headAt < 0) return [];
    const head = (rows[headAt] || []).map(norm), idx = aliases.map(a => head.findIndex(h => a.some(x => h === x || h.startsWith(x + ' '))));
    const out = [];
    (rows || []).slice(headAt + 1).forEach(r => {
      if (!(r || []).some(v => clean(v))) return;
      const get = i => idx[i] < 0 ? '' : clean(r[idx[i]]);
      const priorityText = get(2), stars = (priorityText.match(/★/g) || []).length;
      const status = norm(get(8));
      const st = status.includes('da co ban cu') ? 'old' : status.includes('da co') ? 'have' : status.includes('dang tim') ? 'searching' : 'missing';
      const sectionText = get(7), classText = get(1);
      out.push({ kind: 'standard', equipment_group: classText, priority: stars || (Number(priorityText) >= 1 && Number(priorityText) <= 3 ? Number(priorityText) : 1), code: get(3), edition: get(4), title: get(5), scope: get(6), sections: [], class_codes: classCodesOf(classText), status: st, tcvn: get(9), note: get(10), _sectionsText: sectionText });
    });
    return out.filter(x => x.title || x.code);
  }
  function sectionsFromText(text, sections) {
    const src = norm(text), found = new Set();
    (sections || []).forEach(s => {
      const no = String(s.no == null ? '' : s.no).trim();
      if (no && new RegExp('(?:muc\\s*' + no.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&') + '|(?:^|\\D)' + no.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&') + '(?=\\D|$))').test(src)) found.add(s.id);
      const title = norm(s.title); if (title && src.includes(title)) found.add(s.id);
    });
    return Array.from(found);
  }
  // Tài liệu cho khung tham khảo của một hạng mục: tài liệu gắn đúng hạng mục; quy trình / hướng dẫn máy đo không gắn hạng mục nào
  // (dùng chung cho cả loại thiết bị) cũng hiện. Tiêu chuẩn chưa gắn hạng mục chỉ xem ở trang Thư viện (tránh tràn danh sách).
  function forSection(docs, secId, classCode) {
    const matched = (docs || []).filter(d => d.kind !== 'schematic' && ((d.sections || []).includes(secId)
      || (d.kind !== 'standard' && !(d.sections || []).length && (d.class_codes || []).includes(classCode))));
    matched.sort((a, b) => (Number(b.priority) || 0) - (Number(a.priority) || 0) || String(a.code || '').localeCompare(String(b.code || ''), 'vi'));
    return matched.reduce((groups, d) => { (groups[d.kind] || (groups[d.kind] = [])).push(d); return groups; }, {});
  }
  // Các file của một tài liệu (một tài liệu có thể gồm nhiều file, vd hướng dẫn máy đo tách nhiều phần): cột files (jsonb);
  // bản ghi cũ chỉ có file_path → coi là danh sách một file
  function filesOf(d) {
    if (!d) return [];
    if (Array.isArray(d.files) && d.files.length) return d.files.filter(f => f && f.path).map(f => ({ path: f.path, name: f.name || f.path.split('/').pop(), size: f.size == null ? null : Number(f.size) }));
    return d.file_path ? [{ path: d.file_path, name: d.file_name || d.file_path.split('/').pop(), size: d.size_bytes == null ? null : Number(d.size_bytes) }] : [];
  }
  // Thêm / thay (cùng đường dẫn) / bỏ một file → các cột cần ghi; file_path, file_name, size_bytes giữ file đầu (tương thích bản cũ)
  function fileColumns(files) {
    const first = files[0];
    return { files, file_path: first ? first.path : null, file_name: first ? first.name : null, size_bytes: first ? first.size : null };
  }
  function addFile(d, file) {
    return fileColumns(filesOf(d).filter(f => f.path !== file.path).concat([{ path: file.path, name: file.name, size: file.size == null ? null : Number(file.size) }]));
  }
  function removeFile(d, path) { return fileColumns(filesOf(d).filter(f => f.path !== path)); }
  // ---- Mạch nội bộ thiết bị (kind 'schematic'): tra theo loại, hãng, kiểu, cấp điện áp
  const words = s => ` ${String(s == null ? '' : s).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/Đ/g, 'D').replace(/[^A-Z0-9]+/g, ' ').trim()} `;
  const compact = s => words(s).replace(/ /g, '');
  const kvOf = s => { const m = /(\d+(?:[.,]\d+)?)/.exec(String(s == null ? '' : s)); return m ? +m[1].replace(',', '.') : NaN; };
  // Cấp điện áp: điện áp định mức của thiết bị (Ur, vd 550 kV) thuộc cấp lưới danh định (500 kV); dải [danh định, Ur lớn nhất]
  const KV_CLASSES = [[6, 7.2], [10, 12], [15, 17.5], [22, 24], [35, 40.5], [110, 126], [220, 252], [500, 550]];
  const kvClass = kv => { const c = KV_CLASSES.find(([lo, hi]) => kv >= lo - 1e-6 && kv <= hi + 1e-6); return c ? c[0] : kv; };
  const sameKv = (a, b) => Number.isFinite(a) && Number.isFinite(b) && kvClass(a) === kvClass(b);
  // Hãng khớp khi tên hãng của tài liệu là một từ / cụm từ trong tên hãng của thiết bị (hoặc ngược lại): "ABB" ≡ "ABB Ltd", "GE" ≢ "GEC"
  const makerHit = (a, b) => { const x = words(a), y = words(b); return x.trim() !== '' && y.trim() !== '' && (x.includes(y) || y.includes(x)); };
  // Mạch nội bộ cho một thiết bị: cùng loại; hãng khớp; kiểu (nếu tài liệu ghi) là tiền tố kiểu thiết bị; cấp điện áp (nếu tài liệu ghi) bằng.
  // Xếp: khớp kiểu trước, rồi khớp cấp điện áp. Thiết bị chưa ghi hãng → không gợi ý.
  function schematicsFor(docs, eq) {
    eq = eq || {};
    const kv = typeof eq.kv === 'number' ? eq.kv : kvOf(eq.kv);
    if (!String(eq.maker || '').trim()) return [];
    return (docs || []).filter(d => d.kind === 'schematic'
      && (!eq.cls || !(d.class_codes || []).length || (d.class_codes || []).includes(eq.cls))
      && makerHit(d.manufacturer, eq.maker)
      && (!String(d.model || '').trim() || compact(eq.model).startsWith(compact(d.model)))
      && (d.voltage_kv == null || d.voltage_kv === '' || sameKv(Number(d.voltage_kv), kv)))
      .map(d => ({ d, score: (String(d.model || '').trim() ? 2 : 0) + (d.voltage_kv == null || d.voltage_kv === '' ? 0 : 1) }))
      .sort((a, b) => b.score - a.score || String(a.d.title || '').localeCompare(String(b.d.title || ''), 'vi'))
      .map(x => x.d);
  }
  // Danh sách hãng / cấp điện áp có trong thư viện mạch nội bộ (cho bộ lọc), gộp cách viết khác hoa / thường
  function schematicFacets(docs) {
    const sch = (docs || []).filter(d => d.kind === 'schematic'), makers = new Map(), kvs = new Set();
    sch.forEach(d => { const m = String(d.manufacturer || '').trim(); if (m && !makers.has(compact(m))) makers.set(compact(m), m); if (d.voltage_kv != null && d.voltage_kv !== '') kvs.add(Number(d.voltage_kv)); });
    return { makers: [...makers.values()].sort((a, b) => a.localeCompare(b, 'vi')), kvs: [...kvs].filter(Number.isFinite).sort((a, b) => a - b) };
  }
  window.Library = { parseCatalog, sectionsFromText, forSection, classCodesOf, mergeImport, filesOf, addFile, removeFile, schematicsFor, schematicFacets, makerHit, kvClass };
})();
