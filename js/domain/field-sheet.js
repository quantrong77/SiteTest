// Phiếu nhập liệu hiện trường trên Google Sheet (tools/gsheet): đọc tab phiếu (mảng hàng × cột từ file .xlsx tải về),
// lập bảng đối chiếu với biên bản đang mở (ô mới / trùng / khác số) và dựng danh mục thiết bị để dán vào DM_THIETBI.
// Cột A của phiếu ghi khóa số liệu của app: #T|<mẫu>|<phiên bản>, #I|<thông tin>, #S|<mục>, #F|<khóa>, #G|<bảng>|<cột,…>,
// #R|<bảng>|<hàng>|<mặt nạ 1/0>. Giá trị ở cột C trở đi. Không ghi đè: ô đã có số khác phiếu để người dùng chọn.
(function () {
  'use strict';

  // Mẫu phiếu ↔ loại thiết bị + cấu hình biểu mẫu (tools/gsheet/build-spec.cjs sinh Spec.gs từ danh sách này)
  const TEMPLATES = [
    { id: 'MBA_1P', type: 'MBA', label: 'MBA 1 pha (mỗi máy một phiếu)', cfg: { template: 'A' } },
    { id: 'MBA_3P', type: 'MBA', label: 'MBA tổ 3 máy 1 pha (cả tổ một phiếu)', cfg: { template: '3P' } },
    { id: 'MBA_110', type: 'MBA', label: 'MBA 3 pha 110–220 kV', cfg: { template: '110' } },
    { id: 'KH_3P', type: 'KH', label: 'Kháng điện dầu 3 pha', cfg: { unit: '' } },
    { id: 'MC_SF6', type: 'MC', label: 'Máy cắt SF6 ≥110 kV', cfg: { variant: 'sf6' } },
    // MC nhiều chỗ cắt: phiếu có sẵn cột PIR, mục tụ phân áp, mục áp lực thủy lực / khí nén (máy không có thì để trống, bỏ tích).
    // Khi nhập vào app: số chỗ cắt, bộ truyền động lấy theo mẫu (fixCfg); PIR, tụ phân áp, kiểu truyền động theo số liệu (cfgPatch)
    { id: 'MC_SF6_2', type: 'MC', label: 'Máy cắt SF6 2 chỗ cắt/pha', fixCfg: ['breaks', 'drives'],
      cfg: { variant: 'sf6', breaks: 2, drives: '3', pir: '1', gradCap: '1', mech: 'hydraulic' } },
    { id: 'MC_SF6_4', type: 'MC', label: 'Máy cắt SF6 4 chỗ cắt/pha', fixCfg: ['breaks', 'drives'],
      cfg: { variant: 'sf6', breaks: 4, drives: '3', pir: '1', gradCap: '1', mech: 'hydraulic' } },
    { id: 'MC_SF6_4H', type: 'MC', label: 'Máy cắt SF6 4 chỗ cắt/pha, hai trụ truyền động mỗi pha', fixCfg: ['breaks', 'drives'],
      cfg: { variant: 'sf6', breaks: 4, drives: '3x2', pir: '1', gradCap: '1', mech: 'hydraulic' } },
    { id: 'TU_CVT', type: 'TU', label: 'TU kiểu tụ (CVT)', cfg: { variant: 'cvt' } },
    { id: 'TU_IND', type: 'TU', label: 'TU kiểu cuộn dây (cảm ứng)', cfg: { variant: 'ind' } },
    { id: 'TI_OIL', type: 'TI', label: 'TI cách điện dầu ≥110 kV', cfg: { variant: 'oil110' } },
    // Chống sét van: số phần tử mỗi pha theo mẫu (fixCfg); mẫu thường dùng 2 phần tử (CSV 220 kV)
    { id: 'CSV_ZNO', type: 'CSV', label: 'Chống sét van không khe hở, 2 phần tử/pha', fixCfg: ['elems'], cfg: { elems: 2 } },
    { id: 'CSV_ZNO_1', type: 'CSV', label: 'Chống sét van không khe hở, 1 phần tử/pha', fixCfg: ['elems'], cfg: { elems: 1 } },
    { id: 'CSV_ZNO_4', type: 'CSV', label: 'Chống sét van không khe hở, 4 phần tử/pha', fixCfg: ['elems'], cfg: { elems: 4 } },
    // Dao cách ly: bộ truyền động theo mẫu (fixCfg); phiếu có sẵn 2 dao tiếp địa và động cơ (không có thì để trống, bỏ tích)
    { id: 'DCL', type: 'DCL', label: 'Dao cách ly 3 pha 3 bộ truyền động', fixCfg: ['drives'], cfg: { drives: '3', es: 2, motor: '1' } },
    { id: 'DCL_1', type: 'DCL', label: 'Dao cách ly 3 pha 1 bộ truyền động', fixCfg: ['drives'], cfg: { drives: '1', es: 2, motor: '1' } },
    // Kháng điện khô: kết cấu theo mẫu (fixCfg) — kháng hạn dòng cột pha A, B, C; kháng trung tính cột tầng T1, T1+T2, T1+T2+T3
    { id: 'KK_KI', type: 'KK', label: 'Kháng khô — kháng hạn dòng (pha A, B, C)', fixCfg: ['variant'], cfg: { variant: 'ki' } },
    { id: 'KK_KT', type: 'KK', label: 'Kháng khô — kháng trung tính 3 tầng', fixCfg: ['variant', 'taps'], cfg: { variant: 'kt', taps: 3 } },
  ];
  const MANUAL_TYPES = TEMPLATES.filter(t => t.manual).map(t => t.type);
  // Lần thí nghiệm trên phiếu (QĐ 1901) và các lần làm đủ mọi hạng mục
  const CYCLES = [
    ['SAT', 'Sau lắp đặt'], ['Y1', '1 năm sau lắp đặt'], ['P1', 'Định kỳ 1 năm'], ['P3', 'Định kỳ 3 năm'], ['P6', 'Định kỳ 6 năm'],
    ['REP', 'Sau sửa chữa'], ['ABN', 'Bất thường'],
  ];
  const C0 = 2; // chỉ số cột giá trị đầu tiên (cột C)

  const strip = s => String(s == null ? '' : s).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  const fold = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
  const templateById = id => TEMPLATES.find(t => t.id === id) || null;
  const isManual = id => !!(templateById(id) || {}).manual;
  const isOn = x => x === true || String(x).toUpperCase() === 'TRUE';

  // Giá trị một ô của file .xlsx → chữ như người dùng gõ trong app (số dùng dấu thập phân của biên bản)
  function cellText(x, decSep) {
    if (x === null || x === undefined || typeof x === 'boolean') return '';
    if (typeof x === 'number') return Number.isFinite(x) ? String(x).replace('.', decSep === '.' ? '.' : ',') : '';
    if (x instanceof Date) { const p = n => String(n).padStart(2, '0'); return `${p(x.getDate())}/${p(x.getMonth() + 1)}/${x.getFullYear()}`; }
    return String(x).trim();
  }
  const num = s => { const t = String(s).replace(/\s/g, '').replace(',', '.'); return /^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(t) ? Number(t) : NaN; };
  const same = (a, b) => String(a).trim() === String(b).trim() || (Number.isFinite(num(a)) && num(a) === num(b));

  // Một tab phiếu (mảng hàng) → { template, type, version, info, values, sections, disabled } ; không phải phiếu → null
  function readSheet(aoa, decSep = ',') {
    const rows = Array.isArray(aoa) ? aoa : [];
    const a1 = String((rows[0] || [])[0] || '');
    if (!a1.startsWith('#T|')) return null;
    const [, template, version] = a1.split('|');
    const t = templateById(template);
    const out = { template, type: t ? t.type : '', label: t ? t.label : template, version: Number(version) || 0,
      info: /** @type {Record<string,string>} */ ({}), values: /** @type {Record<string,string>} */ ({}),
      sections: /** @type {string[]} */ ([]), disabled: /** @type {string[]} */ ([]), filled: 0 };
    let sec = '', on = true, cols = /** @type {string[]} */ ([]), grid = '';
    rows.forEach(r => {
      const a = String((r || [])[0] || '');
      const val = i => cellText(r[C0 + i], decSep);
      if (a.startsWith('#I|')) { out.info[a.slice(3)] = val(0); return; }
      if (a.startsWith('#S|')) {
        sec = a.slice(3);
        on = sec === 'head' || sec === 'tail' || isOn(r[C0]);
        if (sec !== 'head' && sec !== 'tail') { out.sections.push(sec); if (!on) out.disabled.push(sec); }
        return;
      }
      if (!on) return;
      if (a.startsWith('#F|')) { const v = val(0); if (v !== '') { out.values[a.slice(3)] = v; out.filled++; } return; }
      if (a.startsWith('#G|')) { const p = a.split('|'); grid = p[1]; cols = (p[2] || '').split(','); return; }
      if (a.startsWith('#R|')) {
        const [, g, rk, mask] = a.split('|');
        if (g !== grid) return;
        [...String(mask || '')].forEach((m, i) => {
          if (m !== '1') return;
          const v = val(i);
          if (v !== '') { out.values[`${g}.${rk}.${cols[i]}`] = v; out.filled++; }
        });
      }
    });
    return out;
  }

  // Ô ghi được của biểu mẫu app: khóa → { label, sec, cfg (đường dẫn cấu hình), options }
  function writable(schema) {
    const map = new Map();
    const secTitle = {};
    const field = (f, sec) => {
      if (f.readonly || f.calc) return;
      map.set(f.k, { label: strip(f.label), sec, cfg: f.cfg || '', options: Array.isArray(f.options) ? f.options : null });
    };
    const grid = (g, sec) => {
      if (g.readonly || !Array.isArray(g.rows) || !Array.isArray(g.cols)) return;
      g.rows.forEach(r => g.cols.forEach(c => {
        if (c.calc || (g.skip && g.skip(r.k, c.k))) return;
        map.set(`${g.id}.${r.k}.${c.k}`, { label: `${strip(g.title)}: ${strip(r.label || r.defLabel || r.k)} – ${strip(c.label || c.defLabel || c.k)}`, sec, cfg: '',
          options: Array.isArray(c.options) ? c.options : null });
      }));
    };
    (schema.head || []).forEach(f => field(f, 'head'));
    (schema.tail || []).forEach(f => field(f, 'tail'));
    (schema.sections || []).forEach(s => {
      secTitle[s.id] = `${s.no ? s.no + '. ' : ''}${strip(s.title)}`;
      (s.fields || []).forEach(f => field(f, s.id));
      (s.grids || []).forEach(g => grid(g, s.id));
      (s.groups || []).forEach(gr => { (gr.fields || []).forEach(f => field(f, s.id)); (gr.grids || []).forEach(g => grid(g, s.id)); });
    });
    return { map, secTitle };
  }

  const getPath = (o, p) => String(p).split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
  // chữ hiện trên phiếu → giá trị lưu của app (lựa chọn dạng [giá trị, chữ])
  function optValue(options, text) {
    if (!options) return text;
    const hit = options.find(o => (Array.isArray(o) ? strip(o[1]) === text || String(o[0]) === text : String(o) === text));
    return hit === undefined ? text : Array.isArray(hit) ? String(hit[0]) : String(hit);
  }

  // Cấu hình biên bản cần đổi để nhận đủ số liệu của phiếu (mẫu có fixCfg: MC nhiều chỗ cắt, CSV, DCL) → [[khóa cfg, giá trị]].
  // Số chỗ cắt, bộ truyền động: theo mẫu. PIR, tụ phân áp: bật khi phiếu có số. Kiểu truyền động: theo ô "Kiểu truyền động"
  // trên phiếu; không ghi mà có số áp lực thì thủy lực. Không bao giờ tắt tùy chọn biên bản đang bật.
  const MC_MECH = [['khi nen', 'pneumatic'], ['thuy luc', 'hydraulic'], ['lo xo', 'spring']];
  function cfgPatch(sheet, cfg) {
    const t = templateById(sheet.template);
    if (!t || !t.fixCfg) return [];
    const c = cfg || {}, want = /** @type {Record<string, any>} */ ({});
    t.fixCfg.forEach(k => { want[k] = t.cfg[k]; });
    if (t.type === 'MC') {
      const keys = Object.keys(sheet.values);
      if (keys.some(k => /^mc\.t\.[^.]+\.pir$/.test(k))) want.pir = '1';
      if (keys.some(k => k.startsWith('mc.cap.') || k.startsWith('cap.'))) want.gradCap = '1';
      const m = fold(sheet.values['meta.mech']);
      const hit = MC_MECH.find(([w]) => m.includes(w));
      if (hit) want.mech = hit[1];
      else if (keys.some(k => k.startsWith('mc.hyd.')) && (c.mech || 'spring') === 'spring') want.mech = 'hydraulic';
    }
    if (t.type === 'DCL') {
      // dao tiếp địa: theo số hàng có số liệu (không giảm số dao biên bản đang có); động cơ: bật khi phiếu có số
      const keys = Object.keys(sheet.values);
      const es = keys.some(k => /^dcl\.rc\.es2\./.test(k)) ? 2 : keys.some(k => /^dcl\.rc\.es1\./.test(k)) ? 1 : 0;
      if (es > (+c.es || 0)) want.es = es;
      if (keys.some(k => k.startsWith('dcl.motor.')) && !c.motor) want.motor = '1';
    }
    return Object.keys(want).filter(k => String(c[k] == null ? '' : c[k]) !== String(want[k])).map(k => [k, want[k]]);
  }
  const CFG_TEXT = {
    breaks: ['Số chỗ cắt mỗi pha', v => String(v)],
    drives: ['Bộ truyền động', v => ({ 1: '3 pha 1 bộ', 3: '3 pha 3 bộ', '3x2': '3 bộ, hai trụ mỗi pha' })[v] || String(v)],
    pir: ['Điện trở đóng trước (PIR)', v => (v ? 'có' : 'không')],
    gradCap: ['Tụ phân áp', v => (v ? 'có' : 'không')],
    mech: ['Kiểu truyền động', v => ({ spring: 'lò xo', hydraulic: 'thủy lực', pneumatic: 'khí nén' })[v] || String(v)],
    elems: ['Số phần tử mỗi pha', v => String(v)],
    es: ['Số dao tiếp địa', v => String(v || 0)],
    motor: ['Truyền động động cơ', v => (v ? 'có' : 'không')],
    variant: ['Kết cấu', v => ({ ki: 'kháng hạn dòng (pha A, B, C)', kt: 'kháng trung tính (nhiều tầng)' })[v] || String(v)],
    taps: ['Số tầng', v => String(v)],
  };
  // [khóa, giá trị] → { label, cur, val } để hiện trên hộp thoại
  const cfgText = (k, cur, val) => {
    const x = CFG_TEXT[k] || [k, v => String(v)];
    return { label: x[0], cur: cur == null || cur === '' ? x[1]('') : x[1](cur), val: x[1](val) };
  };

  // Bảng đối chiếu phiếu ↔ biên bản. state: { v, cfg, type }.
  // → { rows: [{ key, label, sec, cur, val, kind: 'new' | 'same' | 'diff', cfg }], unknown, skipSecs, typeOk, counts }
  function plan(schema, state, sheet) {
    const { map, secTitle } = writable(schema);
    const v = state.v || {}, cfg = state.cfg || {};
    const rows = [], unknown = [];
    Object.keys(sheet.values).forEach(key => {
      const w = map.get(key);
      if (!w) { unknown.push(key); return; }
      const val = optValue(w.options, sheet.values[key]);
      const curRaw = w.cfg ? getPath(cfg, w.cfg) : v[key];
      const cur = curRaw === undefined || curRaw === null ? '' : String(curRaw).trim();
      const kind = cur === '' ? 'new' : same(cur, val) ? 'same' : 'diff';
      rows.push({ key, label: w.label, sec: w.sec, secTitle: w.sec === 'head' || w.sec === 'tail' ? 'Thông tin chung' : (secTitle[w.sec] || w.sec), cur, val, kind, cfg: w.cfg });
    });
    // hạng mục bỏ tích "Thực hiện" trên phiếu mà biên bản chưa đánh dấu không thực hiện
    const skip = cfg.skip || {};
    const skipSecs = sheet.disabled.filter(id => secTitle[id] && !skip[id]);
    const counts = { new: 0, same: 0, diff: 0 };
    rows.forEach(r => { counts[r.kind]++; });
    return { rows, unknown, skipSecs, secTitle, typeOk: !sheet.type || sheet.type === EquipmentTypes.codeOf(state), counts };
  }

  // Thay đổi sẽ ghi: ô mới luôn điền; ô khác số chỉ khi người dùng chọn lấy theo phiếu (take: Set khóa); ô trùng bỏ qua
  // → { v: { khóa: chữ }, cfg: [[đường dẫn, giá trị]], skip: [mục] }
  // p.cfgPatch (nếu có, từ cfgPatch) luôn ghi: biểu mẫu phải đúng cấu hình của phiếu thì các ô mới nhận được số
  function changes(p, take, markSkip) {
    const out = { v: /** @type {Record<string,string>} */ ({}), cfg: /** @type {Array<[string,any]>} */ ((p.cfgPatch || []).slice()), skip: markSkip ? p.skipSecs.slice() : [] };
    p.rows.forEach(r => {
      if (r.kind === 'same' || (r.kind === 'diff' && !(take && take.has(r.key)))) return;
      if (r.cfg) out.cfg.push([r.cfg, r.val]); else out.v[r.key] = r.val;
    });
    return out;
  }

  // Xếp hạng phiếu theo biên bản đang mở. ctx: { eqId, serials[], project, site, date } → { score, other (khác thiết bị) }
  function match(sheet, ctx) {
    const sv = sheet.values, info = sheet.info;
    const serials = (ctx.serials || []).map(fold).filter(Boolean);
    const sheetSerials = ['meta.serial', 'meta.serialB', 'meta.serialC'].map(k => fold(sv[k])).filter(Boolean);
    let score = 0, other = false;
    if (info.eqid && ctx.eqId) { if (info.eqid === ctx.eqId) score += 8; else other = true; }
    if (serials.length && sheetSerials.length) { if (sheetSerials.some(s => serials.includes(s))) score += 4; else other = true; }
    if (ctx.project && fold(info.tram || sv['meta.project']) === fold(ctx.project)) score += 1;
    if (ctx.site && fold(info.thietbi || sv['meta.site']) === fold(ctx.site)) score += 1;
    if (ctx.date && fold(sv['meta.date'] || info.ngay) === fold(ctx.date)) score += 1;
    if (score >= 8) other = false;
    return { score, other };
  }

  // Mẫu phiếu ứng với thiết bị trong danh mục (CSDL): MBA một pha → MBA_1P, còn lại MBA_110; TU mặc định kiểu tụ
  // MC: theo số chỗ cắt / bộ truyền động đã lưu (equipment.rated.breaks, .drives — app ghi khi lưu biên bản MC)
  function templateForEquipment(type, e) {
    if (type === 'MBA') return /^[ABC]$/i.test(String(e.phase || '').trim()) ? 'MBA_1P' : 'MBA_110';
    if (type === 'MC') {
      const r = (e && e.rated) || {}, n = Math.round(+r.breaks) || 0;
      if (n >= 4) return String(r.drives) === '3x2' ? 'MC_SF6_4H' : 'MC_SF6_4';
      if (n === 2) return 'MC_SF6_2';
      return 'MC_SF6';
    }
    // Kháng khô: kháng trung tính (tên KT…, hoặc đã lưu kết cấu 'kt') → mẫu nhiều tầng; còn lại kháng hạn dòng
    if (type === 'KK') return (e && e.rated && e.rated.kind === 'kt') || /^\s*KT|trung\s*t[ií]nh/i.test(String((e && e.name) || '')) ? 'KK_KT' : 'KK_KI';
    return { KH: 'KH_3P', MC: 'MC_SF6', TU: 'TU_CVT', TI: 'TI_OIL', CSV: 'CSV_ZNO', DCL: 'DCL' }[type] || '';
  }

  // Ghi chú DM_THIETBI: MC ≥220 kV chưa rõ số chỗ cắt → nhắc chọn lại mẫu trước khi tạo phiếu
  function noteFor(tid, e) {
    const r = (e && e.rated) || {};
    const kv = parseFloat(String(r.voltage_kv || r.voltage || '').replace(',', '.'));
    return tid === 'MC_SF6' && !(+r.breaks) && kv >= 220 ? 'Chưa rõ số chỗ cắt/pha — chọn lại mẫu (2 / 4 chỗ cắt) trước khi tạo phiếu' : '';
  }

  // Danh mục thiết bị (v_equipment) → hàng dán vào DM_THIETBI:
  // Trạm | Thiết bị | Mẫu phiếu | Hãng sản xuất | Kiểu loại | Số chế tạo | Năm sản xuất | Ghi chú | Mã thiết bị (CSDL) | Ngăn
  // (Ngăn ở cột cuối: DM_THIETBI dán trước đây không bị lệch cột; form điện thoại chọn Trạm → Ngăn → Thiết bị)
  // classOf: mã loại CSDL → loại thiết bị của app (vd 'MBA'); chỉ lấy thiết bị chính đang lắp của loại có mẫu phiếu
  // Thiết bị tạo trước (số chế tạo tạm TAM-…, Common.isTempSerial): cột Số chế tạo để trống (không đưa số tạm vào phiếu).
  // Kháng tổ 3 máy một pha cùng ngăn, cùng tên (kháng dầu, kháng khô hạn dòng): một hàng cho cả tổ (mẫu 3 pha), mã CSDL của
  // máy pha đầu tiên.
  const isTemp = sn => /^TAM-/i.test(String(sn == null ? '' : sn).trim());
  const phaseOf = e => (/^[ABC]$/i.test(String(e.phase || '').trim()) ? String(e.phase).trim().toUpperCase() : '');
  const unPhase = name => String(name || '').replace(/[\s(–-]*pha\s*[ABC]\s*\)?\s*$/i, '').trim();
  function catalogRows(eqs, classOf) {
    const rows = [];
    const banks = new Set();
    const list = (eqs || []).filter(e => !(e.parent_id || e.is_installed === false || e.status === 'retired'))
      .slice().sort((a, b) => phaseOf(a).localeCompare(phaseOf(b)));
    list.forEach(e => {
      const type = classOf(e.class_code) || (MANUAL_TYPES.includes(e.class_code) ? e.class_code : '');
      const tid = type && templateForEquipment(type, e);
      const t = tid && templateById(tid);
      if (!t) return;
      const bank = (type === 'KH' || type === 'KK') && !!phaseOf(e) && !!e.bay_code;
      if (bank) {
        const k = `${e.substation_name}|${e.bay_code}|${fold(unPhase(e.name))}`;
        if (banks.has(k)) return;
        banks.add(k);
      }
      const bay = String(e.bay_code || '').trim(), name = bank ? unPhase(e.name) : String(e.name || '').trim();
      const ph = bank ? '' : phaseOf(e);
      // máy một pha: tên chưa ghi pha → thêm "pha X" để HOME phân biệt từng máy
      const phTxt = ph && !new RegExp(`pha\\s*${ph.toLowerCase()}\\b`).test(fold(name)) ? `pha ${ph}` : '';
      const dev = name ? [bay && !fold(name).includes(fold(bay)) ? bay : '', name, phTxt].filter(Boolean).join(' ') : [bay, phTxt].filter(Boolean).join(' ');
      const serial = isTemp(e.serial_no) ? '' : String(e.serial_no || '');
      const note = [noteFor(tid, e), isTemp(e.serial_no) ? 'Chưa có số chế tạo' : ''].filter(Boolean).join('; ');
      rows.push([String(e.substation_name || '').trim(), dev || serial || String(e.id || ''), t.label, e.manufacturer || '', e.model || '', serial,
        e.year_made == null ? '' : String(e.year_made), note, e.id || '', bay]);
    });
    // tên trùng trong cùng trạm (HOME gộp tên trùng) → thêm số chế tạo; chưa có số chế tạo → đánh số thứ tự
    const count = () => { const m = {}; rows.forEach(r => { const k = `${r[0]}|${r[1]}`; m[k] = (m[k] || 0) + 1; }); return m; };
    let seen = count();
    rows.forEach(r => { if (seen[`${r[0]}|${r[1]}`] > 1 && r[5]) r[1] = `${r[1]} (${r[5]})`; });
    seen = count();
    const nth = {};
    rows.forEach(r => { const k = `${r[0]}|${r[1]}`; if (seen[k] > 1) { nth[k] = (nth[k] || 0) + 1; r[1] = `${r[1]} (${nth[k]})`; } });
    return rows.sort((a, b) => a[0].localeCompare(b[0], 'vi') || a[1].localeCompare(b[1], 'vi', { numeric: true }));
  }
  const CATALOG_HEAD = ['Trạm', 'Thiết bị', 'Mẫu phiếu', 'Hãng sản xuất', 'Kiểu loại', 'Số chế tạo', 'Năm sản xuất', 'Ghi chú', 'Mã thiết bị (CSDL)', 'Ngăn'];

  window.FieldSheet = { TEMPLATES, CYCLES, CATALOG_HEAD, templateById, isManual, cfgPatch, cfgText, readSheet, plan, changes, match, catalogRows, templateForEquipment, cellText };
})();
