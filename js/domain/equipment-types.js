// Đăng ký loại thiết bị. Mỗi loại khai báo biểu mẫu, cách đánh giá, đọc file xuất xưởng, chuyển sang dòng CSDL
// và cách ghi BBTN; lõi app (giao diện, CSDL, xuất file) dùng chung cho mọi loại qua giao tiếp này.
// Kế hoạch mở rộng loại thiết bị: docs/KE_HOACH_THIET_BI.md (gói loại thiết bị + khối hạng mục dùng chung).
(function () {
  'use strict';

  const DEFAULT = 'MBA'; // biên bản cũ không ghi loại thiết bị là MBA
  const types = new Map();

  // Các khóa bắt buộc của một loại thiết bị
  const REQUIRED = {
    code: 'string', label: 'string', classCode: 'string',
    defaultCfg: 'function', normalizeCfg: 'function', buildSchema: 'function', evaluate: 'function', autoConclusion: 'function',
    toRows: 'object', report: 'object',
  };

  // Chức năng tùy chọn của trang con; lõi hỏi qua feature(code, tên) thay vì so mã loại thiết bị
  //   model3d: mô hình 3D / ảnh bấm bộ phận · qltn: gửi phiếu QLTN · factory: số liệu xuất xưởng (XX)
  //   importReport: nhập BBTN cũ · appendix: phụ lục đính kèm · guide: hướng dẫn đo theo hạng mục
  //   ocrSidecar: đọc PDF scan từ kết quả OCR MinerU (.mineru.json) chọn kèm
  const FEATURES = ['model3d', 'qltn', 'factory', 'importReport', 'appendix', 'guide', 'ocrSidecar'];

  // Lần thí nghiệm theo QĐ 1901 (cột của Bảng hạng mục): sau lắp đặt, 1 năm sau lắp đặt, định kỳ 1 / 3 / 6 năm
  const CYCLES = ['SAT', 'Y1', 'P1', 'P3', 'P6'];

  // Cách bố trí máy trong một BBTN: một máy 3 pha (hoặc 1 pha) · bộ 3 máy 1 pha A, B, C cùng ngăn
  const UNITS = ['single', 'set3'];

  // Loại tổ máy khi bộ 3 máy 1 pha cùng ngăn (equipment_groups.kind): tổ MBA / kháng 1 pha rời (BANK_1P) hay
  // bộ 3 thiết bị 1 pha như TI, TU, CSV (SET_3P)
  const GROUP_KINDS = ['BANK_1P', 'SET_3P'];

  // Loại thiết bị đã lên kế hoạch nhưng chưa có gói: trang chính hiện ô "sắp có". Thứ tự = thứ tự trên trang chính.
  const PLANNED = [
    { code: 'TI', label: 'Biến dòng điện', classCode: 'TI', qd1901: 'Điều 10' },
    { code: 'TU', label: 'Biến điện áp', classCode: 'TU', qd1901: 'Điều 11' },
    { code: 'KH', label: 'Kháng điện dầu', classCode: 'KH', qd1901: 'Điều 9 Bảng 3; Điều 57–69' },
    { code: 'MC', label: 'Máy cắt', classCode: 'MC', qd1901: 'Điều 12' },
    { code: 'DCL', label: 'Dao cách ly, dao tiếp địa', classCode: 'DCL', qd1901: 'Điều 13' },
    { code: 'CSV', label: 'Chống sét van', classCode: 'CSV', qd1901: 'Điều 15' },
  ];

  function checkOptional(def) {
    const bad = msg => { throw new Error(`Loại thiết bị ${def.code}: ${msg}`); };
    if (def.features != null) {
      if (typeof def.features !== 'object') bad('“features” phải là đối tượng');
      Object.keys(def.features).forEach(k => { if (!FEATURES.includes(k)) bad(`chức năng “${k}” không có trong danh sách`); });
    }
    if (def.units != null && (!Array.isArray(def.units) || !def.units.length || def.units.some(u => !UNITS.includes(u)))) {
      bad(`“units” phải là danh sách khác rỗng trong ${UNITS.join(', ')}`);
    }
    if (def.preview != null && typeof def.preview !== 'boolean') bad('“preview” phải là true / false');
    if (def.groupKind != null && !GROUP_KINDS.includes(def.groupKind)) bad(`“groupKind” phải là ${GROUP_KINDS.join(' hoặc ')}`);
    if (def.variants != null) {
      if (!Array.isArray(def.variants) || !def.variants.length) bad('“variants” phải là danh sách khác rỗng');
      const ids = def.variants.map(v => v && v.id);
      if (ids.some(id => typeof id !== 'string' || !id)) bad('mỗi biến thể cần “id”');
      if (new Set(ids).size !== ids.length) bad('trùng “id” biến thể');
    }
    if (def.cycleMatrix != null) {
      if (typeof def.cycleMatrix !== 'object') bad('“cycleMatrix” phải là đối tượng');
      Object.entries(def.cycleMatrix).forEach(([item, cycles]) => {
        if (!Array.isArray(cycles) || cycles.some(c => !CYCLES.includes(c))) bad(`chu kỳ của hạng mục “${item}” phải trong ${CYCLES.join(', ')}`);
      });
    }
  }

  // Nhãn sửa được (loại khai báo editLabels: true): mọi bảng nhập số liệu cho sửa tên đối tượng đo (nhãn hàng) và đề mục
  // cột. Nhãn sửa lưu ở cfg.rowLbl["<lưới>.<hàng>"] và cfg.hdr["<lưới>.<cột>"]; khóa số liệu (r.k, c.k) giữ nguyên nên
  // đánh giá, CSDL, QLTN không đổi — chỉ chữ hiển thị / in BBTN đổi. Nhãn gốc giữ ở defLabel (để trống ô = dùng lại gốc).
  // Bảng tự tính (readonly) cùng mục, cùng hàng: hiện theo nhãn của bảng nhập.
  const strip = s => String(s == null ? '' : s).replace(/<[^>]*>/g, '').trim();
  function labelOverlay(schema, cfg) {
    const rl = (cfg && cfg.rowLbl) || {}, hd = (cfg && cfg.hdr) || {};
    const grids = s => (s.grids || []).concat(...(s.groups || []).map(gr => gr.grids || []));
    (schema.sections || []).forEach(s => {
      const src = {}; // hàng k → khóa nhãn của bảng nhập đầu tiên trong mục
      const gs = grids(s);
      gs.forEach(g => {
        if (g.readonly || g.mirrorLabels || !Array.isArray(g.rows) || !Array.isArray(g.cols)) return;
        if (!g.editLabels) {
          g.editLabels = true; g.labelCfg = 'rowLbl';
          g.rows = g.rows.map(r => {
            const lk = `${g.id}.${r.k}`, def = r.defLabel !== undefined ? r.defLabel : strip(r.label);
            return Object.assign({}, r, { lk, defLabel: def, label: rl[lk] || def });
          });
        }
        g.rows.forEach(r => { if (!(r.k in src)) src[r.k] = { lk: r.lk || r.k, label: r.label }; });
        g.editHdr = true;
        g.cols = g.cols.map(c => {
          if (c.defLabel !== undefined || c.noEdit) return c;
          if (/</.test(String(c.label || ''))) return Object.assign({}, c, { noEdit: true });
          const hk = c.hk || `${g.id}.${c.k}`, def = String(c.label == null ? '' : c.label);
          return Object.assign({}, c, { hk, defLabel: def, label: hd[hk] || def });
        });
      });
      gs.forEach(g => {
        if (!g.readonly || g.editLabels || g.mirrorLabels || !Array.isArray(g.rows) || !g.rows.length) return;
        if (!g.rows.every(r => src[r.k])) return;
        g.mirrorLabels = true;
        g.rows = g.rows.map(r => Object.assign({}, r, { lk: src[r.k].lk, defLabel: r.defLabel !== undefined ? r.defLabel : strip(r.label), label: src[r.k].label }));
      });
    });
    return schema;
  }

  function register(def) {
    Object.entries(REQUIRED).forEach(([k, t]) => {
      if (typeof def[k] !== t) throw new Error(`Loại thiết bị ${def.code || '?'}: thiếu hoặc sai kiểu “${k}” (cần ${t})`);
    });
    if (typeof def.toRows.fieldRows !== 'function') throw new Error(`Loại thiết bị ${def.code}: thiếu toRows.fieldRows`);
    if (typeof def.report.fill !== 'function') throw new Error(`Loại thiết bị ${def.code}: thiếu report.fill`);
    checkOptional(def);
    if (def.editLabels) {
      const build = def.buildSchema;
      def = Object.assign({}, def, { buildSchema: cfg => labelOverlay(build(cfg), cfg) });
    }
    types.set(def.code, Object.freeze(Object.assign({
      factory: null, workflow: {}, references: {}, attSections: {},
      // preview: gói đang phát triển (đã có tầng nghiệp vụ, chưa có giao diện) — trang chính vẫn hiện "đang phát triển"
      preview: false,
      features: {}, units: ['single'], groupKind: 'SET_3P', variants: null, cycleMatrix: null, nameplate: [], criteriaKeys: [],
    }, def)));
  }

  const codeOf = state => (state && state.type) || DEFAULT;
  function get(code) {
    const t = types.get(code || DEFAULT);
    if (!t) throw new Error(`Chưa hỗ trợ loại thiết bị “${code}”`);
    return t;
  }
  const has = code => types.has(code);
  // Xem trước gói đang phát triển (giao diện bật khi mở app với ?preview=1 — chỉ để thử trên máy phát triển)
  let showPreview = false;
  const enablePreview = on => { showPreview = !!on; };
  const isPreview = code => has(code) && types.get(code).preview && !showPreview;
  // Lập / mở biên bản được: đã đăng ký và không còn ở chế độ preview (hoặc đang bật xem trước)
  const ready = code => has(code) && !isPreview(code);
  const list = () => [...types.values()];

  // Loại có chức năng tùy chọn không (loại chưa đăng ký: không)
  const feature = (code, name) => !!(has(code || DEFAULT) && get(code).features[name]);

  // Hạng mục phải làm trong lần thí nghiệm `cycle` (SAT, Y1, P1, P3, P6); loại không khai báo ma trận → null (lõi giữ cách cũ)
  function itemsFor(code, cycle) {
    const m = get(code).cycleMatrix;
    if (!m) return null;
    if (!CYCLES.includes(cycle)) throw new Error(`Lần thí nghiệm “${cycle}” không hợp lệ`);
    return Object.keys(m).filter(item => m[item].includes(cycle));
  }

  // Ô loại thiết bị trên trang chính: đã có gói (ready) trước, theo thứ tự đăng ký; sau đó loại đã lên kế hoạch chưa có gói
  function catalog() {
    const done = list().filter(t => !isPreview(t.code)).map(t => ({ code: t.code, label: t.label, classCode: t.classCode, ready: true }));
    const planned = PLANNED.filter(p => !ready(p.code)).map(p => Object.assign({ ready: false, dev: has(p.code) }, p));
    return done.concat(planned);
  }

  // Mã loại trong CSDL (equipment.class_code) của loại thiết bị; không truyền → loại mặc định (MBA)
  const classOf = code => get(code || DEFAULT).classCode;

  window.EquipmentTypes = { register, labelOverlay, get, has, ready, enablePreview, list, codeOf, feature, itemsFor, catalog, classOf, DEFAULT, FEATURES, CYCLES, UNITS, GROUP_KINDS };
})();
