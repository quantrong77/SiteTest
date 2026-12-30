// Xu hướng ngay tại ô nhập (hàm thuần): ghép lịch sử đo của cùng thiết bị và cùng đại lượng với giá trị đang nhập,
// tính % so với mốc khởi đầu (như view v_trend_delta) và so với lần đo trước.
// Chỉ để tham khảo khi nhập; đánh giá chính thức vẫn ở mục kết quả. Không truy cập giao diện hay CSDL.
(function () {
  'use strict';
  const KEY = ['item', 'param', 'config', 'phase', 'tap'];
  // Lần thí nghiệm sau sửa chữa được lấy làm giá trị khởi đầu mới (test_sessions.baseline_reset):
  //  'INSULATION' — có lọc dầu, sấy chân không: số liệu cách điện cuộn dây (R cách điện, tgδ / điện dung cuộn dây) — quy định đơn vị;
  //  'ALL' — thay cuộn dây / thay đổi kết cấu cách điện: mọi số liệu (QĐ 1901 Điều 2, định nghĩa giá trị khởi đầu).
  const RESET_ITEMS = { INSULATION: ['IR', 'WTGD'] };
  const resetCovers = (r, item) => r.baseline_reset === 'ALL' || (RESET_ITEMS[r.baseline_reset] || []).includes(item);
  // Sơ đồ đo cùng nghĩa ghi khác mã (test report "HV/MV ~ LV" ↔ biểu mẫu "Hạ ~ Cao, Trung") → so chung một dãy
  const CFG_ALIAS = { 'HV+MV+N-LV': 'LV-HV+MV', 'HV+MV-LV': 'LV-HV+MV', 'LV-HV+MV+N': 'LV-HV+MV' };
  const canonCfg = c => { const s = String(c ?? ''); return CFG_ALIAS[s] || s; };
  const keyPart = (r, k) => (k === 'config' ? canonCfg(r[k]) : String(r[k] ?? ''));
  const keyOf = r => KEY.map(k => keyPart(r, k)).join('|');
  const same = (a, b) => KEY.every(k => keyPart(a, k) === keyPart(b, k));
  // Nấc trung gian 9b, 9c chạy bypass khi chuyển nấc (vận hành dùng 9a): không so với 9A xuất xưởng — khớp đúng nấc
  const num = x => (x === null || x === undefined || x === '' ? NaN : Number(x));
  const pct = (value, base) => (Number.isFinite(value) && Number.isFinite(base) && base !== 0
    ? Math.round((value - base) / Math.abs(base) * 100000) / 1000 : null);
  const serial = x => String(x || '').trim().toUpperCase();

  // Mốc khởi đầu của dãy đã xếp cũ → mới (cùng quy tắc với v_trend_delta)
  // isReset: lần nào được lấy làm khởi đầu mới (trang Lịch sử gọi với danh sách phiên)
  const baseOf = (old, isReset) => old.filter(isReset).pop()
    || old.find(r => r.kind === 'FAT') || old.find(r => r.kind === 'SAT') || old[0];
  const pickBase = (old, item) => baseOf(old, r => resetCovers(r, item));

  // history: dòng v_trend_delta; target: { item, param, config, phase, tap, serial_no, value_cmp, cmp_basis }
  // opts: { sessionId (phiên đang mở — loại ra), testDate (ISO; chỉ lấy lần đo trước ngày này) }
  function series(history, target, opts = {}) {
    const cur = num(target.value_cmp);
    let old = (history || []).filter(r => (!opts.sessionId || r.session_id !== opts.sessionId)
      && (!target.serial_no || serial(r.serial_no) === serial(target.serial_no))
      && same(r, target) && Number.isFinite(num(r.value_cmp))
      && (!opts.testDate || !r.test_date || String(r.test_date) < opts.testDate));
    // không so giá trị quy đổi với giá trị thô; ô trống thì hiện lịch sử theo cơ sở có nhiều số liệu quy đổi (norm) trước
    const basis = Number.isFinite(cur) && target.cmp_basis ? target.cmp_basis
      : (old.some(r => r.cmp_basis === 'norm') ? 'norm' : 'raw');
    old = old.filter(r => (r.cmp_basis || 'raw') === basis)
      .sort((a, b) => String(a.test_date || '').localeCompare(String(b.test_date || '')));
    if (!old.length) return null;
    // mốc khởi đầu (QĐ 1901 Điều 2, Điều 3 mục d): lần sau sửa chữa gần nhất được lấy làm khởi đầu mới → xuất xưởng (test report)
    // → lần sau lắp đặt (sớm nhất) → lần đo sớm nhất
    const base = pickBase(old, target.item);
    const previous = old[old.length - 1];
    const points = old.map(r => num(r.value_cmp));
    // so với từng lần đo trước (cũ → mới): % thay đổi của giá trị đang nhập
    const each = old.map(r => ({ row: r, pct: pct(cur, num(r.value_cmp)), base: r === base, previous: r === previous }));
    if (Number.isFinite(cur)) points.push(cur);
    return {
      history: old, base, previous, basis, points, each, hasCurrent: Number.isFinite(cur),
      fromBase: pct(cur, num(base.value_cmp)),
      // lần trước cũng là mốc khởi đầu (chỉ một lần đo trước, hoặc khởi đầu là lần gần nhất) → không lặp lại cùng một %
      fromPrevious: previous === base ? null : pct(cur, num(previous.value_cmp)),
    };
  }

  // Tô vàng chỉ khi đại lượng có ngưỡng QĐ 1901 so với giá trị khởi đầu (bộ tiêu chí L = Criteria.limits()):
  // độ lệch hai chiều (R một chiều, tỷ số, điện dung), mức tăng (tgδ) hoặc mức giảm so với khởi đầu HOẶC lần trước
  // (R60@20 cách điện cuộn dây — Điều 29 mục 3). Không có ngưỡng thì không tô.
  const RULES = {
    'DCR:R': ['DCR_DEV', 'abs'], 'RATIO:K': ['RATIO_DEV', 'abs'], 'WTGD:C': ['WINDING_C_DEV', 'abs'],
    'BUSHING:C1': ['BUSHING_C1_DEV', 'abs'], 'WTGD:TGD': ['WINDING_TGD_RISE', 'rise'], 'BUSHING:TGD1': ['BUSHING_TGD_RISE_WARN', 'rise'],
    'IR:R60': ['IR_DROP', 'drop'],
  };
  // Cách điện lõi từ / gông từ (sơ đồ CORE, CLAMP, CORE-CLAMP): chỉ xét ngưỡng tối thiểu (Điều 9 Bảng 1 ghi chú a);
  // xu hướng chỉ để tham khảo — không áp "giảm quá 30%" của cách điện cuộn dây (chủ dự án yêu cầu 11/12/2026)
  const refOnly = r => !!r && r.item === 'IR' && /^(CORE|CLAMP)/i.test(String(r.config || ''));
  function warn(target, fromBase, L, fromPrevious) {
    if (refOnly(target)) return false;
    const r = RULES[`${target.item}:${target.param}`];
    const lim = r && L ? Number(L[r[0]]) : NaN;
    if (!Number.isFinite(lim)) return false;
    if (r[1] === 'drop') return [fromBase, fromPrevious].some(d => d !== null && Number.isFinite(d) && d < -lim);
    if (!Number.isFinite(fromBase)) return false;
    return r[1] === 'rise' ? fromBase > lim : Math.abs(fromBase) > lim;
  }

  // Mốc khởi đầu đang dùng: mã, chữ viết tắt (ô xu hướng), tên đầy đủ (dòng đánh giá)
  function baseInfo(base, item) {
    if (!base) return null;
    if (resetCovers(base, item)) return { code: 'RESET', short: 'KĐ', name: 'giá trị khởi đầu sau sửa chữa' };
    if (base.kind === 'FAT') return { code: 'FAT', short: 'XX', name: 'xuất xưởng' };
    if (base.kind === 'SAT') return { code: 'SAT', short: 'LĐ', name: 'sau lắp đặt' };
    return { code: 'FIRST', short: 'Đầu', name: 'lần đo sớm nhất cùng sơ đồ đo (chưa có xuất xưởng / sau lắp đặt cho đại lượng này)' };
  }

  // R một chiều cuộn cao áp MBA tự ngẫu: đo A-Am (cuộn nối tiếp, mã SER) hoặc A-N (nối tiếp + chung, mã HV).
  // Lần đo (xuất xưởng hoặc hiện trường) chỉ có một kiểu → tính kiểu còn lại từ cuộn chung cùng lần đo (mã COM hoặc MV:
  // Am-N), cùng máy, cùng pha, cùng cơ sở so sánh (quy đổi / thô) và cùng nhiệt độ: HV = SER + COM, SER = HV − COM.
  // Nhờ vậy lần sau đo kiểu nào cũng so được với xuất xưởng / lần trước. Dòng tính thêm có derived (công thức).
  const DCR_TOL = 0.5; // °C — cùng nhiệt độ quy đổi / nhiệt độ đo
  const sameT = (a, b) => { const x = num(a), y = num(b); return (!Number.isFinite(x) && !Number.isFinite(y)) || Math.abs(x - y) <= DCR_TOL; };
  const expanded = new WeakMap();
  function expand(history) {
    if (!Array.isArray(history)) return history || [];
    if (expanded.has(history)) return expanded.get(history);
    const groups = new Map();
    history.forEach(r => {
      if (r.item !== 'DCR' || r.param !== 'R' || !['SER', 'HV', 'COM', 'MV'].includes(r.config) || !Number.isFinite(num(r.value_cmp))) return;
      const k = [r.session_id, serial(r.serial_no), r.phase || '', r.cmp_basis || 'raw'].join('|');
      (groups.get(k) || groups.set(k, []).get(k)).push(r);
    });
    const extra = [];
    groups.forEach(rows => {
      const tOf = r => ((r.cmp_basis || 'raw') === 'norm' ? r.norm_temp_c : r.temp_c);
      const by = c => rows.filter(r => r.config === c);
      const coms = by('COM').length ? by('COM') : by('MV');
      // cuộn chung một giá trị (không theo nấc); OLTC ở cuộn trung áp (cuộn chung theo nấc) → lấy đúng nấc
      const comFor = tap => coms.find(r => !String(r.tap ?? '')) || coms.find(r => String(r.tap ?? '') === String(tap ?? ''));
      const has = (c, tap) => rows.some(r => r.config === c && String(r.tap ?? '') === String(tap ?? ''));
      const add = (src, com, config, value, formula) => {
        if (!(value > 0) || !sameT(tOf(src), tOf(com))) return;
        const v = Math.round(value * 1e6) / 1e6, isNorm = (src.cmp_basis || 'raw') === 'norm';
        extra.push(Object.assign({}, src, { id: null, config, value_cmp: v, value: isNorm ? null : v, value_norm: isNorm ? v : null,
          derived: formula, note: `Tính ${formula} (cùng lần đo)`, change_pct: null, base_value: null }));
      };
      by('SER').forEach(r => { const c = comFor(r.tap); if (c && !has('HV', r.tap)) add(r, c, 'HV', num(r.value_cmp) + num(c.value_cmp), 'SER + COM'); });
      by('HV').forEach(r => { const c = comFor(r.tap); if (c && !has('SER', r.tap)) add(r, c, 'SER', num(r.value_cmp) - num(c.value_cmp), '(SER + COM) − COM'); });
    });
    const out = extra.length ? history.concat(extra) : history;
    expanded.set(history, out);
    return out;
  }

  // Sứ có số chế tạo là thiết bị riêng (SU): số chế tạo đã xác định sứ nên pha không thuộc khóa so khớp. Test Report MBA 3 pha
  // chung vỏ lưu C1 sứ kèm pha, biên bản hiện trường thì không → bỏ pha khi đọc lịch sử rồi tính lại mốc khởi đầu theo đúng
  // quy tắc của v_trend_delta (view nhóm theo pha nên mốc của hai bên tách rời). Dữ liệu trong CSDL giữ nguyên.
  const baseKey = r => [r.equipment_id || serial(r.serial_no), r.item, r.param, r.config ?? '', r.tap ?? '', r.cmp_basis || 'raw'].join('|');
  function joinBushingPhase(rows) {
    const off = r => r.item === 'BUSHING' && r.class_code === 'SU' && !!r.phase;
    if (!Array.isArray(rows) || !rows.some(off)) return rows;
    const keys = new Set(rows.filter(off).map(baseKey));
    const mine = r => r.item === 'BUSHING' && r.class_code === 'SU' && keys.has(baseKey(r));
    const groups = new Map();
    const out = rows.map(r => {
      if (!mine(r)) return r;
      const x = Object.assign({}, r, { phase: '' }), k = baseKey(r);
      if (Number.isFinite(num(x.value_cmp))) (groups.get(k) || groups.set(k, []).get(k)).push(x);
      return x;
    });
    groups.forEach(g => {
      const old = g.slice().sort((a, b) => String(a.test_date || '').localeCompare(String(b.test_date || '')));
      const b = pickBase(old, 'BUSHING');
      const value = b.value_cmp, date = b.test_date, kind = b.kind;
      g.forEach(r => Object.assign(r, { base_value: value, base_date: date, base_kind: kind, change_pct: pct(num(r.value_cmp), num(value)) }));
    });
    return out;
  }

  // Tên loại lần thí nghiệm trong dòng so sánh
  const kindText = r => (Common.KIND_NAME[r && r.kind] || 'lần đo').toLowerCase();
  // Nhãn ngắn ở ô xu hướng: loại lần đo + năm, vd "ĐK 2023"
  const KIND_SHORT = { FAT: 'XX', SAT: 'LĐ', PERIODIC: 'ĐK', AFTER_REPAIR: 'SC', ABNORMAL: 'BT', SPARE: 'DP' };
  const shortOf = r => `${KIND_SHORT[r && r.kind] || 'Lần'} ${String((r && r.test_date) || '').slice(0, 4)}`.trim();

  window.TrendInline = { series, baseOf, warn, refOnly, pct, baseInfo, expand, joinBushingPhase, kindText, shortOf, canonCfg, keyOf, KEY, RESET_ITEMS, resetCovers };
})();
