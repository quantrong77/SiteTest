// Khởi tạo BBTN theo danh mục: nhận dạng thiết bị trong ngăn (tổ 3 máy 1 pha rời / máy đơn) và dựng thông số kỹ thuật điền đầu
// biên bản theo thứ tự nguồn CSDL → test report → nhập tay. Hàm thuần — không gọi CSDL, không đụng DOM.
(function () {
  'use strict';
  const str = x => (x === null || x === undefined ? '' : String(x).trim());
  const PHASES = ['A', 'B', 'C'];

  // Thiết bị gốc (không có parent_id) cùng loại trong một ngăn. Có ≥2 máy mang pha A/B/C khác nhau → tổ 3 máy 1 pha rời.
  // → { bank: { A, B, C } | null, singles: [eq] } (máy của tổ không lặp trong singles)
  // groups (tùy chọn): dòng v_equipment_groups (eq_a, eq_b, eq_c) — tổ máy khai trong CSDL được ưu tiên hơn suy theo pha
  function bayUnits(equipment, bayId, classCode, groups) {
    const roots = (equipment || []).filter(e => e.bay_id === bayId && !e.parent_id && (!classCode || e.class_code === classCode) && e.status !== 'retired');
    const byId = new Map((equipment || []).map(e => [e.id, e]));
    const grp = (groups || []).find(g => g.bay_id === bayId && (!classCode || !g.class_code || g.class_code === classCode));
    let byPhase = {}, group = null;
    if (grp) {
      PHASES.forEach(p => { const e = byId.get(grp[`eq_${p.toLowerCase()}`]); if (e) byPhase[p] = e; });
      group = { id: grp.id, name: grp.name };
    } else roots.forEach(e => { const p = str(e.phase).toUpperCase(); if (PHASES.includes(p) && !byPhase[p]) byPhase[p] = e; });
    if (Object.keys(byPhase).length < 2) { byPhase = {}; group = null; }
    const bank = Object.keys(byPhase).length >= 2 ? Object.assign(byPhase, group ? { group } : {}) : null;
    // mọi máy trong ngăn theo pha (ngăn có thể có hơn một máy mỗi pha: máy thay thế, dự phòng, nhập trùng) — để người dùng chọn máy cho từng pha của tổ
    const cands = {};
    PHASES.forEach(p => {
      const list = roots.filter(e => str(e.phase).toUpperCase() === p);
      if (bank && bank[p] && !list.some(e => e.id === bank[p].id)) list.unshift(bank[p]);
      cands[p] = list;
    });
    // nhiều bộ A/B/C trong ngăn (chưa khai báo tổ): mỗi pha đủ số máy như nhau → ghép theo thứ tự số chế tạo (bộ số liền nhau)
    let banks = bank ? [bank] : [];
    const phs = PHASES.filter(p => cands[p].length);
    const n = phs.length >= 2 ? cands[phs[0]].length : 0;
    if (!group && bank && n > 1 && phs.every(p => cands[p].length === n)) {
      const sorted = Object.fromEntries(phs.map(p => [p, cands[p].slice().sort((a, b) => str(a.serial_no).localeCompare(str(b.serial_no), 'en', { numeric: true }))]));
      banks = Array.from({ length: n }, (_, i) => Object.fromEntries(phs.map(p => [p, sorted[p][i]])));
    }
    const bank0 = banks[0] || null;
    const inBank = new Set(bank0 ? PHASES.filter(p => bank0[p]).map(p => bank0[p].id) : []);
    const singles = roots.filter(e => !inBank.has(e.id))
      .sort((a, b) => str(a.name || a.serial_no).localeCompare(str(b.name || b.serial_no), 'vi', { numeric: true }));
    return { bank: bank0 && group ? Object.assign(bank0, { group }) : bank0, banks, singles, cands };
  }

  // tổ theo lựa chọn từng pha của người dùng (pick = { A: id, B: id, C: id }); pha không chọn / id không còn → máy mặc định của tổ
  function pickBank(units, pick) {
    if (!units || !units.bank) return null;
    const out = Object.assign({}, units.bank);
    PHASES.forEach(p => {
      const id = pick && pick[p];
      const e = id && (units.cands[p] || []).find(x => x.id === id);
      if (e) out[p] = e;
    });
    return out;
  }

  // Test report: giá trị theo cuộn { HV, MV, LV } → "HV/MV/LV" như cách ghi trên BBTN
  const joinSides = rec => {
    if (rec === null || rec === undefined) return '';
    if (typeof rec !== 'object') return str(rec);
    return ['HV', 'MV', 'LV'].map(s => str(rec[s])).filter(Boolean).join('/');
  };

  // eq: dòng v_equipment (có thể null — thiết bị mới); fx: FX.data.specs của test report (có thể null);
  // ctx: { substation, bay } (tên trạm, ngăn để điền "Tên dự án / tên trạm", "Vị trí lắp đặt");
  // hist (tùy chọn): BBTN gần nhất của thiết bị trong CSDL { v: app_state.v, date } — nguồn cuối khi CSDL / test report không có
  // → { khóa ô: { value, src: 'CSDL' | 'Test report' | 'BBTN dd/mm/yyyy' } } — chỉ các ô có giá trị
  function headFrom(eq, fx, ctx, hist) {
    eq = eq || {}; fx = fx || {}; ctx = ctx || {};
    const hv = (hist && hist.v) || {};
    const HB = hist ? `BBTN ${String(hist.date || '').slice(0, 10).split('-').reverse().join('/')}`.trim() : '';
    const rated = eq.rated || {};
    const out = {};
    const put = (k, ...cands) => {
      for (const [v, src] of cands) { const s = str(v); if (s) { out[k] = { value: s, src }; return; } }
    };
    const DB = 'CSDL', TR = 'Test report';
    const H = k => [hv[k], HB];
    put('meta.project', [ctx.substation, DB], H('meta.project'));
    put('meta.site', [eq.name, DB], [ctx.bay, DB], H('meta.site'));
    put('meta.manuf', [eq.manufacturer, DB], [fx.manufacturer, TR], H('meta.manuf'));
    put('meta.type', [eq.model, DB], [fx.type, TR], H('meta.type'));
    put('meta.year', [eq.year_made, DB], [fx.year, TR], H('meta.year'));
    put('meta.power', [rated.power_mva, DB], [joinSides(fx.power), TR], H('meta.power'));
    // điện áp, dòng định mức: CSDL chỉ giữ một phần (vd chỉ cuộn cao áp) → test report (đủ HV/MV/LV) trước, rồi BBTN cũ, cuối cùng CSDL
    put('meta.voltage', [joinSides(fx.voltage), TR], H('meta.voltage'), [rated.voltage, DB]);
    put('meta.current', [joinSides(fx.current), TR], H('meta.current'), [rated.current_a, DB]);
    put('meta.vector', [rated.vector_group, DB], [fx.vector, TR], H('meta.vector'));
    // biến dòng điện (TI): tỷ số, cấp chính xác, công suất (equipment.rated của TI); MBA không có các ô này
    put('meta.ratio', [rated.ratio, DB], H('meta.ratio'));
    put('meta.class', [rated.accuracy_class, DB], H('meta.class'));
    put('meta.burden', [rated.burden_va, DB], H('meta.burden'));
    return out;
  }

  // Ô nào được ghi: ô trống hoặc ô còn đúng giá trị mặc định của template (tplHead); ô người dùng đã nhập giữ nguyên
  // → { khóa: { value, src } }
  function fillPlan(v, fills, tplHead) {
    v = v || {}; tplHead = tplHead || {};
    const plan = {};
    Object.entries(fills || {}).forEach(([k, f]) => {
      const cur = str(v[k]);
      if (cur === f.value) return;
      if (!cur || cur === str(tplHead[k])) plan[k] = f;
    });
    return plan;
  }

  // các ô đầu biên bản headFrom có thể điền (thông số thiết bị, không gồm số chế tạo / lần thí nghiệm)
  const SPEC_KEYS = ['meta.project', 'meta.site', 'meta.manuf', 'meta.type', 'meta.year', 'meta.power', 'meta.voltage', 'meta.current', 'meta.vector'];

  // Ô thông số không có nguồn nào mà vẫn còn giá trị mẫu của template (số liệu của biên bản khác) → xóa để nhập tay
  function staleKeys(v, fills, tplHead) {
    v = v || {}; tplHead = tplHead || {};
    return SPEC_KEYS.filter(k => !(fills || {})[k] && str(tplHead[k]) && str(v[k]) === str(tplHead[k]));
  }

  // Sứ xuyên của máy → ô kiểu loại / hãng / số chế tạo của bảng sứ (mục 5) theo vị trí đầu sứ.
  // kids: thiết bị con loại SU trong CSDL (position 1.1 / 2.1 / 2 / 3.1 / 3.2, phase, model, manufacturer, serial_no, rated.insulation);
  // hist: BBTN gần nhất { v, date } — bù sứ chưa có trong danh mục. schema: biểu mẫu đang lập (cột sứ có term / own ở mẫu theo pha).
  // → { khóa ô: { value, src } }
  function bushingFrom(kids, schema, hist) {
    const out = {};
    const sec = ((schema && schema.sections) || []).find(s => s.id === 'bushing');
    const grids = {};
    ((sec && sec.groups) || []).forEach(g => (g.grids || []).forEach(gr => { const m = String(gr.id).match(/^b\.(hv|mv|lv)\.meas$/); if (m) grids[m[1]] = gr; }));
    const has = (side, k) => grids[side] && grids[side].cols.some(c => c.k === k && c.phase);
    const up = schema && schema.unitPhase;
    const colOf = e => {
      const pos = str(e.position), ph = str(e.phase).toUpperCase();
      if (pos === '1.1') { const k = has('hv', ph) ? ph : up; return has('hv', k) ? ['hv', k] : null; }
      if (pos === '2.1') { const k = has('mv', ph) ? ph : up; return has('mv', k) ? ['mv', k] : null; }
      if (pos === '2' || ph === 'N') return has('mv', 'N') ? ['mv', 'N'] : null;
      if (/^3\.\d$/.test(pos) && grids.lv) {
        const byTerm = grids.lv.cols.find(c => c.phase && c.term === pos);
        if (byTerm) return ['lv', byTerm.k];
        const k = ph.toLowerCase();
        return has('lv', k) ? ['lv', k] : null;
      }
      return null;
    };
    const put = (k, value, src) => { const s = str(value); if (s && !out[k]) out[k] = { value: s, src }; };
    (kids || []).filter(e => !e.class_code || e.class_code === 'SU').forEach(e => {
      const at = colOf(e);
      if (!at) return;
      const [side, k] = at, p = `b.${side}.meas`;
      put(`${p}.type.${k}`, e.model, 'CSDL');
      put(`${p}.manuf.${k}`, e.manufacturer, 'CSDL');
      put(`${p}.serial.${k}`, e.serial_no, 'CSDL');
      const ins = e.rated && e.rated.insulation;
      if (ins) put(`b.${side}.btype`, ins, 'CSDL');
    });
    if (hist && hist.v) {
      const HB = `BBTN ${String(hist.date || '').slice(0, 10).split('-').reverse().join('/')}`.trim();
      Object.entries(grids).forEach(([side, g]) => g.cols.filter(c => c.phase).forEach(c => ['type', 'manuf', 'serial'].forEach(r => {
        put(`b.${side}.meas.${r}.${c.k}`, hist.v[`b.${side}.meas.${r}.${c.k}`], HB);
      })));
      Object.keys(grids).forEach(side => put(`b.${side}.btype`, hist.v[`b.${side}.btype`], HB));
    }
    return out;
  }

  // Mẫu chung 3 pha (tổ 3 máy 1 pha): sứ xuyên của TỪNG máy → cột pha của máy đó trong bảng sứ mục 5.
  // units: [{ phase: 'A'|'B'|'C', kids: thiết bị con (sứ) của máy trong CSDL, hist: BBTN gần nhất của máy { date, v, cfg } }]
  // Bảng sứ mẫu 3 pha: b.hv / b.mv (cột A, B, C), b.n (trung tính từng máy, cột A, B, C), b.lv / b.lv2 (sứ 3.1 / 3.2, cột a, b, c).
  // BBTN cũ theo pha (mẫu A/B/C): cột của máy ở b.hv / b.mv, trung tính = cột N bảng trung áp, hạ áp: cột a = sứ 3.1, cột b = sứ 3.2.
  // BBTN cũ mẫu 3 pha: cùng khóa, lấy đúng cột pha của máy. → { khóa: { value, src } } (src 'CSDL' hoặc 'BBTN dd/mm/yyyy')
  const BANK_SIDES = [['hv', '1.1'], ['mv', '2.1'], ['n', '2'], ['lv', '3.1'], ['lv2', '3.2']];
  function bankBushingFrom(units, schema) {
    const out = {};
    const grids = {};
    eachGridOf(schema, g => { const m = String(g.id).match(/^b\.(hv|mv|n|lv|lv2)\.meas$/); if (m) grids[m[1]] = g; });
    if (!grids.hv || !grids.n) return out; // không phải bảng sứ mẫu 3 pha
    const put = (k, value, src) => { const v = str(value); if (v && !out[k]) out[k] = { value: v, src }; };
    const rowsOf = side => grids[side].rows.filter(r => r.text || r.serial).map(r => r.k);
    const colOf = (side, ph) => (side === 'lv' || side === 'lv2' ? ph.toLowerCase() : ph);
    (units || []).forEach(u => {
      const ph = str(u.phase).toUpperCase();
      if (!PHASES.includes(ph)) return;
      // CSDL: sứ con của máy theo vị trí đầu sứ
      (u.kids || []).filter(e => !e.class_code || e.class_code === 'SU').forEach(e => {
        const pos = str(e.position);
        const side = (BANK_SIDES.find(([, t]) => t === pos) || [])[0] || (str(e.phase).toUpperCase() === 'N' ? 'n' : '');
        if (!side || !grids[side]) return;
        const c = colOf(side, ph), p = `b.${side}.meas`;
        put(`${p}.serial.${c}`, e.serial_no, 'CSDL');
        put(`${p}.type.${c}`, e.model, 'CSDL');
        const ir = e.rated && (e.rated.current_a || e.rated.ir);
        if (ir) put(`${p}.ir.${c}`, ir, 'CSDL');
      });
      const h = u.hist;
      if (!h || !h.v) return;
      const HB = `BBTN ${String(h.date || '').slice(0, 10).split('-').reverse().join('/')}`.trim();
      const t = str(h.cfg && h.cfg.template).toUpperCase();
      const hist3P = t === '3P' || (h.cfg && h.cfg.layout === '3P');
      Object.keys(grids).forEach(side => {
        const c = colOf(side, ph);
        // khóa ô của BBTN cũ ứng với ô (side, hàng, cột của máy)
        const srcKey = r => {
          if (hist3P) return `b.${side}.meas.${r}.${c}`;
          if (side === 'hv' || side === 'mv') return `b.${side}.meas.${r}.${ph}`;
          if (side === 'n') return `b.mv.meas.${r}.N`;
          return `b.lv.meas.${r}.${side === 'lv' ? 'a' : 'b'}`;
        };
        rowsOf(side).forEach(r => put(`b.${side}.meas.${r}.${c}`, h.v[srcKey(r)], HB));
      });
    });
    return out;
  }
  function eachGridOf(schema, fn) { ((schema && schema.sections) || []).forEach(s => (s.groups || []).forEach(g => (g.grids || []).forEach(fn))); }

  // Sứ xuyên theo test report xuất xưởng đang dùng đối chiếu → ô của bảng sứ mục 5, theo máy và vị trí đầu sứ
  // (cùng quy tắc với phần so sánh mục 5: cột của máy đang lập → máy chính; cột pha → số chế tạo máy pha đó; N → máy chính;
  // MBA 3 pha 110–220 kV chỉ có một máy).
  // - Số chế tạo sứ: bảng C1, tanδ của test report.
  // - Kiểu loại (mẫu 3 pha thêm Mã hiệu) và dòng điện định mức: bảng thông số theo chứng chỉ sứ, tra theo S/N sứ của ô
  //   (đã nhập hoặc vừa điền). Ur không điền vào ô: app tự tính từ Um của chứng chỉ. Hãng sản xuất: test report không có.
  // F: API xuất xưởng (Factory) hoặc null; schema: biểu mẫu đang lập; state: { v, cfg } → { khóa ô: { value, src: 'Test report' } }
  function bushingCells(F, schema, state, fn) {
    if (!F || !F.bushingByUnit || !schema || !state) return;
    const v = state.v || {}, cfg = state.cfg || {};
    const main = str(v['meta.serial']);
    const one = schema.layout === '110';
    const unitOf = c => {
      const p = String(c.k || '').toUpperCase();
      return c.own || p === 'N' || one ? main : str((cfg.ps || {})[p]);
    };
    const sec = ((schema.sections) || []).find(x => x.id === 'bushing');
    ((sec && sec.groups) || []).filter(g => g.term).forEach(gr => (gr.grids || []).forEach(g => {
      if (!/^b\.\w+\.meas$/.test(String(g.id))) return;
      g.cols.filter(c => c.phase).forEach(c => {
        const unit = unitOf(c);
        if (unit) fn(g, c, unit, c.term || (c.k === 'N' ? '2' : gr.term), gr);
      });
    }));
  }
  function bushingFromFactory(F, schema, state) {
    const out = {};
    const v = (state && state.v) || {};
    bushingCells(F, schema, state, (g, c, unit, term) => {
      const put = (r, value) => {
        const s = str(value);
        if (!s || !g.rows.some(x => x.k === r) || (g.skip && g.skip(r, c.k))) return;
        out[`${g.id}.${r}.${c.k}`] = { value: s, src: 'Test report' };
      };
      const b = F.bushingByUnit(unit, term);
      put('serial', b && b.serial);
      const sn = str(v[`${g.id}.serial.${c.k}`]) || str(b && b.serial);
      const rt = F.bushingRating ? (F.bushingRating(sn) || (!sn ? F.bushingRatingByUnit(unit, term) : null)) : null;
      // chứng chỉ ghi sứ này ở vị trí khác (vd S/N bảng C1 là sứ trung tính) → không điền kiểu loại / dòng định mức của vị trí khác
      if (!rt || (rt.terminal && rt.terminal !== term)) return;
      put('type', rt.type);
      put('code', rt.type);
      if (rt.ir !== null && rt.ir !== undefined) put('ir', rt.ir);
    });
    return out;
  }
  // Test report ghi S/N sứ khác nhau giữa bảng C1, tanδ và bảng thông số theo chứng chỉ ở cùng máy + vị trí đầu sứ
  // → ['MÁY-X 2.1: SN-1 (C1, tanδ) ≠ SN-2 (chứng chỉ)'] — cần đối chiếu nameplate thực tế
  function bushingFactoryConflicts(F, schema, state) {
    const out = [];
    if (!F || !F.bushingRatingByUnit) return out;
    const seen = new Set();
    bushingCells(F, schema, state, (g, c, unit, term) => {
      const k = `${unit}|${term}`;
      if (seen.has(k)) return;
      seen.add(k);
      const a = F.bushingByUnit(unit, term), b = F.bushingRatingByUnit(unit, term);
      if (a && b && str(a.serial) && str(b.serial) && str(a.serial).toUpperCase() !== str(b.serial).toUpperCase()) {
        out.push(`${unit} vị trí ${term}: ${str(a.serial)} (bảng C1, tanδ) ≠ ${str(b.serial)} (bảng thông số chứng chỉ)`);
      }
    });
    return out;
  }

  // Cấu hình gắn với máy lấy từ BBTN gần nhất: nhãn cột sứ / chỉ danh biến dòng (cfg.hdr), nhãn hàng BCT (bctLbl_*),
  // số hiệu lõi CT (ctNo), số cuộn thứ cấp (bctCores). Chỉ điền phần biên bản đang lập chưa có. → số mục đã chép
  function cfgFromHist(cfg, histCfg) {
    if (!cfg || !histCfg) return 0;
    let n = 0;
    cfg.hdr = cfg.hdr || {};
    // nhãn cột sứ chỉ chép khi cùng bố cục (mẫu theo pha A/B/C ↔ mẫu 3 pha khác nghĩa cột: vd cột a = sứ 3.1 ↔ sứ hạ áp pha a)
    const lay = c => { const t = str(c && c.template).toUpperCase(); return t === '3P' || (c && c.layout === '3P') ? '3P' : ['A', 'B', 'C'].includes(t) ? '1P' : t; };
    const sameLay = lay(cfg) === lay(histCfg);
    Object.entries(histCfg.hdr || {}).forEach(([k, l]) => { if (/^(b|bct)\./.test(k) && (sameLay || !/^b\./.test(k)) && !cfg.hdr[k] && str(l)) { cfg.hdr[k] = l; n++; } });
    Object.keys(histCfg).filter(k => /^bctLbl_/.test(k)).forEach(k => {
      const cur = cfg[k] = Object.assign({}, cfg[k]);
      Object.entries(histCfg[k] || {}).forEach(([r, l]) => { if (!cur[r] && str(l)) { cur[r] = l; n++; } });
    });
    ['ctNo', 'bctCores'].forEach(k => { if (histCfg[k] && typeof histCfg[k] === 'object') { cfg[k] = Object.assign({}, cfg[k], histCfg[k]); n++; } });
    // TI: số cuộn, đầu phân dòng, cấp chính xác, giới hạn NSX theo BBTN gần nhất của bộ TI (chỉ ô cấu hình còn mặc định)
    if (histCfg.template === 'TI' && cfg.template === 'TI') {
      ['taps', 'cls'].forEach(k => {
        const cur = cfg[k] = Object.assign({}, cfg[k]);
        Object.entries(histCfg[k] || {}).forEach(([w, x]) => { if (!str(cur[w]) && str(x)) { cur[w] = x; n++; } });
      });
      if (histCfg.cores && histCfg.cores !== cfg.cores) { cfg.cores = histCfg.cores; n++; }
      ['irPriMin', 'irSecMin'].forEach(k => { if (!str(cfg[k]) && str(histCfg[k])) { cfg[k] = histCfg[k]; n++; } });
    }
    // TU: số cuộn, 1 pha / 3 pha, ký hiệu đầu và cấp chính xác từng cuộn, sơ đồ tgδ, điện môi, giới hạn NSX theo BBTN gần nhất
    if (histCfg.template === 'TU' && cfg.template === 'TU') {
      ['term', 'cls'].forEach(k => {
        const cur = cfg[k] = Object.assign({}, cfg[k]);
        Object.entries(histCfg[k] || {}).forEach(([w, x]) => { if (!str(cur[w]) && str(x)) { cur[w] = x; n++; } });
      });
      ['windings', 'onePhase', 'tgdDiag', 'diel'].forEach(k => { if (histCfg[k] !== undefined && histCfg[k] !== cfg[k]) { cfg[k] = histCfg[k]; n++; } });
      ['irPriMin', 'irSecMin'].forEach(k => { if (!str(cfg[k]) && str(histCfg[k])) { cfg[k] = histCfg[k]; n++; } });
    }
    return n;
  }

  // Bộ thiết bị gợi ý của một ngăn lộ theo loại ngăn và tên vận hành — vd ngăn kháng KH505: kháng KH505, máy cắt K505,
  // dao cách ly K505-6, chống sét CSKH505, kháng trung tính KT505. Chỉ là gợi ý: người dùng sửa / thêm / bỏ dòng, nhập số chế tạo.
  // existing: thiết bị đã có trong ngăn — dòng cùng loại + cùng tên vận hành được bỏ (không tạo lặp)
  const fold = s => str(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  function bayKind(bay) {
    const code = str(bay && bay.code).toUpperCase(), type = fold(bay && bay.bay_type);
    if (/khang/.test(type) || /^KH\s*\d/.test(code)) return 'KH';
    if (/mba|bien ap|tu dung/.test(type) || /^A?T\s*\d/.test(code)) return 'MBA';
    if (/duong day/.test(type)) return 'DD';
    return '';
  }
  function bayTemplate(bay, existing) {
    const code = str(bay && bay.code).toUpperCase(), num = (code.match(/\d+/) || [''])[0];
    const r = (class_code, name, note) => ({ class_code, name, note: note || '', phase: '', serial_no: '', manufacturer: '', model: '' });
    const kind = bayKind(bay);
    let rows;
    if (kind === 'KH' && num) {
      rows = [r('KH', `KH${num}`, 'Kháng điện'), r('MC', `K${num}`, 'Máy cắt'), r('DCL', `K${num}-6`, 'Dao cách ly'),
        r('CSV', `CSKH${num}`, 'Chống sét van'), r('KH', `KT${num}`, 'Kháng trung tính')];
    } else if (kind === 'MBA') {
      rows = [r('MBA', code, 'Máy biến áp'), r('MC', '', 'Máy cắt'), r('DCL', '', 'Dao cách ly'), r('TI', '', 'Biến dòng'), r('CSV', `CS${code}`, 'Chống sét van')];
    } else if (kind === 'DD' && num) {
      rows = [r('MC', num, 'Máy cắt'), r('DCL', `${num}-1`, 'Dao cách ly'), r('DCL', `${num}-7`, 'Dao cách ly'),
        r('TI', `TI${num}`, 'Biến dòng'), r('TU', `TU${num}`, 'Biến điện áp'), r('CSV', `CS${num}`, 'Chống sét van')];
    } else {
      rows = [r('MC', '', 'Máy cắt'), r('DCL', '', 'Dao cách ly'), r('TI', '', 'Biến dòng'), r('TU', '', 'Biến điện áp'), r('CSV', '', 'Chống sét van')];
    }
    const have = (existing || []).filter(e => !e.parent_id && e.status !== 'retired');
    return rows.filter(x => !x.name || !have.some(e => e.class_code === x.class_code && fold(e.name).replace(/\s+/g, '').startsWith(fold(x.name).replace(/\s+/g, ''))));
  }
  // Tách một dòng thành 3 máy 1 pha A, B, C (kháng 1 pha, chống sét, TI, TU…): tên vận hành giữ, thêm pha
  const splitPhases = row => PHASES.map(p => Object.assign({}, row, { phase: p, serial_no: '' }));

  // Thiết bị tạo trước (số chế tạo tạm TAM-…, tools/catalog_sql.py --equipment) chưa có lần thí nghiệm: đổi kết cấu
  // tổ 3 máy một pha (TAM-x-A / -B / -C) ↔ một máy 3 pha chung (TAM-x). Trả kế hoạch cho trang Danh mục, không ghi CSDL:
  // { kind: 'merge', keep, update, drop[] } | { kind: 'split', update, inserts[] } | { kind, blocked } | null (không áp dụng)
  const isTemp = s => /^TAM-/i.test(String(s == null ? '' : s).trim());
  const phOf = x => (/^[ABC]$/i.test(String((x && x.phase) || '').trim()) ? String(x.phase).trim().toUpperCase() : '');
  const tempBase = s => String(s || '').trim().replace(/-[ABC]$/i, '');
  const unPhaseName = n => String(n || '').replace(/[\s(–-]*pha\s*[ABC]\s*\)?\s*$/i, '').trim();
  function tempPhasePlan(eq, eqs) {
    if (!eq || eq.parent_id || !isTemp(eq.serial_no)) return null;
    const base = tempBase(eq.serial_no);
    if (phOf(eq)) {
      const mates = (eqs || []).filter(x => x.bay_id === eq.bay_id && x.class_code === eq.class_code && !x.parent_id && isTemp(x.serial_no)
        && tempBase(x.serial_no) === base && phOf(x));
      if (mates.some(x => +x.n_sessions > 0)) return { kind: 'merge', blocked: 'Một máy trong tổ đã có lần thí nghiệm — không gộp.' };
      const keep = mates.find(x => phOf(x) === 'A') || eq;
      return { kind: 'merge', keep: keep.id, update: { phase: null, name: unPhaseName(keep.name) || null, serial_no: base },
        drop: mates.filter(x => x.id !== keep.id).map(x => x.id) };
    }
    if (+eq.n_sessions > 0) return { kind: 'split', blocked: 'Thiết bị đã có lần thí nghiệm — không tách.' };
    const name = String(eq.name || '').trim();
    const nm = p => (name ? `${name} pha ${p}` : null);
    const copy = {};
    ['class_code', 'bay_id', 'manufacturer', 'model', 'voltage_kv', 'year_made', 'commissioned_on', 'status', 'notes'].forEach(k => { if (eq[k] != null && eq[k] !== '') copy[k] = eq[k]; });
    return { kind: 'split', update: { phase: 'A', name: nm('A'), serial_no: `${base}-A` },
      inserts: ['B', 'C'].map(p => Object.assign({}, copy, { name: nm(p), phase: p, serial_no: `${base}-${p}` })) };
  }

  window.EquipmentSpecs = { tempPhasePlan, bayKind, bayTemplate, splitPhases, bayUnits, pickBank, headFrom, bushingFrom, bankBushingFrom, bushingFromFactory, bushingFactoryConflicts, cfgFromHist, fillPlan, staleKeys, joinSides, PHASES, SPEC_KEYS };
})();
