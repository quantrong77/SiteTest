// Máy cắt (MC): điền kết quả máy đo thời gian TM1800 (file .arc, đọc bằng js/data/instruments/tm1800.js) vào bảng
// "Thời gian vận hành và R tiếp xúc mạch chính" (mc.t.<pha><chỗ cắt>.<cột>) — hàm thuần, không đụng trình duyệt.
//  - Đóng (CLOSE)      "Close time A 01M"  → cột c;   tiếp điểm điện trở đóng trước "…01R" → cột pir
//  - Cắt (OPEN)        "Open time A 01M"   → cột o1 / o2 theo cuộn cắt của lần đo (kênh TCIR1 / TCIR2)
//  - C–O (CLS-OPN)     "CO time A"         → cột co (thời gian tiếp xúc trong chu trình CO)
//  - O–C–O             "OC time A 01M"     → cột dead (ngừng tiếp xúc O–0,3 s–CO); "CO time A 01M" → co khi không có lần đo C–O
//  - O–C (OPN-CLS)     "OC time A"         → cột dead khi không có lần đo O–C–O
//  - R cuộn đóng / cắt máy tính từ U/I ("Cls Coil R ACCIR1") → mc.coil.*: chỉ ghi khi người dùng chọn (khác phép đo
//    bằng cầu một chiều ở nhiệt độ môi trường của BBTN).
// TM1800 không đo R tiếp xúc (cột rc) — giữ nguyên. Độ không đồng thời app tự tính từ bảng thời gian như khi nhập tay.
(function () {
  'use strict';
  const ok = Number.isFinite;
  const PH = ['A', 'B', 'C'];
  const fmt = v => { const s = String(+v.toFixed(3)); return s.includes('.') ? s : `${s}.0`; };

  const TIME_RE = /^(Close time|Open time|Opn time 1|CO time|OC time)\s+([ABC])(?:\s+(\d{1,2})([MR]))?\s*$/i;
  const COIL_RE = /^(Cls|Opn)\s+Coil\s+R\s*([ABC]?)\s*([CT])CIR(\d)\s*$/i;
  // cột đích theo thao tác và tên tham số
  const KIND = {
    C: { 'close time': 'c' },
    O: { 'open time': 'o' },
    CO: { 'co time': 'co' },
    OC: { 'oc time': 'dead' },
    OCO: { 'oc time': 'dead', 'co time': 'co' },
  };

  /**
   * Số đo của một lần ghi.
   * @returns {{ times: [{ col, ph, b, res, v }], coils: [{ coil, ph, v }], trip: number, volts: { close, open }, n: number }}
   *   b = 0: giá trị theo pha (không ghi chỗ cắt); res: tiếp điểm điện trở đóng trước. n = số thời gian hợp lệ.
   */
  function extract(rec) {
    const times = [], coils = [], volts = {};
    let trip = 1;
    (rec.params || []).forEach(p => {
      const t = /TCIR(\d)/i.exec(p.obj || '');
      if (t) trip = +t[1] || 1;
      if (!p.valid || !ok(p.value)) return;
      const label = String(p.label || '').trim();
      let m = TIME_RE.exec(label);
      if (m) {
        const col = (KIND[rec.op] || {})[m[1].toLowerCase()];
        const res = (m[4] || '').toUpperCase() === 'R';
        // tiếp điểm điện trở (…01R) chỉ lấy khi đóng (thời gian tham gia PIR); các thao tác khác bỏ
        if (col && (!res || rec.op === 'C')) times.push({ col, ph: m[2].toUpperCase(), b: m[3] ? +m[3] : 0, res, v: p.value });
        return;
      }
      m = COIL_RE.exec(label);
      if (m) {
        coils.push({ coil: m[3].toUpperCase() === 'C' ? 'close' : `trip${m[4]}`, ph: m[2] ? m[2].toUpperCase() : '', v: p.value });
        return;
      }
      if (/^C\s+contr\.\s*V/i.test(label)) volts.close = p.value;
      else if (/^O\s+contr\.\s*V/i.test(label)) volts.open = p.value;
    });
    return { times, coils, trip, volts, n: times.length };
  }

  // Khóa nhóm lần đo: thao tác cắt tách theo cuộn cắt (O1, O2); còn lại theo thao tác
  const groupOf = rec => (rec.op === 'O' ? `O${extract(rec).trip}` : rec.op);
  const GROUPS = ['C', 'O1', 'O2', 'CO', 'OCO', 'OC'];
  const GROUP_NAME = { C: 'Đóng (C)', O1: 'Cắt — cuộn cắt 1 (O)', O2: 'Cắt — cuộn cắt 2 (O)', CO: 'Đóng–cắt (C–O)', OCO: 'Cắt–đóng–cắt (O–0,3 s–CO)', OC: 'Cắt–đóng (O–C)' };

  // Nhóm các lần ghi: { C: [idx…], O1: […] … } (idx trong test.recs).
  // Thường TM1800 đo cuộn cắt 2 vẫn qua kênh TCIR1 (đổi dây lệnh cắt, không đổi kênh) → file không phân biệt được cuộn.
  // Máy cắt 2 cuộn cắt (trips = 2) mà file không có kênh TCIR2: cuộn 2 chọn trong cùng danh sách lần ghi cắt với cuộn 1.
  function groups(test, trips) {
    const g = {};
    (test.recs || []).forEach((r, i) => { const k = groupOf(r); (g[k] = g[k] || []).push(i); });
    if (trips === 2 && g.O1 && !g.O2) g.O2 = g.O1.slice();
    return g;
  }
  // cuộn 2 dùng chung danh sách với cuộn 1 (không có kênh TCIR2 riêng)
  const sharedTrip = (test, trips) => trips === 2 && !(test.recs || []).some(r => groupOf(r) === 'O2');
  // Mặc định: lần ghi cuối có số hợp lệ. Cuộn cắt dùng chung danh sách: cuộn 1 = lần ghi hợp lệ đầu, cuộn 2 = lần ghi
  // hợp lệ cuối (thứ tự đo thường gặp: cuộn 1 trước, cuộn 2 sau) — người dùng soát lại trong hộp thoại.
  function defaults(test, trips) {
    const g = groups(test, trips), out = {};
    Object.keys(g).forEach(k => {
      const valid = g[k].filter(i => extract(test.recs[i]).n > 0);
      out[k] = valid.length ? valid[valid.length - 1] : -1;
    });
    if (sharedTrip(test, trips)) {
      const valid = g.O1.filter(i => extract(test.recs[i]).n > 0);
      out.O1 = valid.length ? valid[0] : -1;
      out.O2 = valid.length > 1 ? valid[valid.length - 1] : -1;
    }
    return out;
  }

  // Các pha có kênh đo (lần thử 1 pha của TM1800 chỉ ghi kênh A)
  function channels(test) {
    const s = new Set();
    (test.recs || []).forEach(r => extract(r).times.forEach(t => s.add(t.ph)));
    return PH.filter(p => s.has(p));
  }

  // Chọn lần thử của thiết bị đang mở: số chế tạo trùng (BREAKER trong breaker.id của lần thử), rồi mã lần thử / ngăn
  // ("MC 171", "E07") nằm trong vị trí lắp đặt / tên trạm; không khớp → lần thử cuối có số liệu
  function guessTest(tests, v) {
    v = v || {};
    const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const serials = ['meta.serial', 'meta.serialB', 'meta.serialC'].map(k => norm(v[k])).filter(Boolean);
    const where = norm([v['meta.site'], v['meta.project']].join(' '));
    const withData = (tests || []).filter(t => t.recs && t.recs.length);
    const last = arr => tests.indexOf(arr[arr.length - 1]);
    const bySerial = withData.filter(t => norm(t.serial) && serials.includes(norm(t.serial)));
    if (bySerial.length) return last(bySerial);
    const byName = where ? withData.filter(t => [t.id, t.bay].some(x => norm(x) && where.includes(norm(x)))) : [];
    if (byName.length) return last(byName);
    return withData.length ? last(withData) : 0;
  }

  /**
   * Danh sách ô cần ghi.
   * @param {object} test   một lần thử của Tm1800.parse
   * @param {object} picks  { C: idx|-1, O1, O2, CO, OCO, OC } — lần ghi dùng cho từng nhóm (-1 / thiếu: bỏ)
   * @param {object} cfg    cấu hình MC hiện tại
   * @param {object} v      số liệu hiện có (để chỉ điền ngày thí nghiệm khi đang trống)
   * @param {object} [opts] { coilR: bool, phaseMap: { A: 'B' … } }
   * @returns {{ writes: object, cfg: object, filled: string[], skipped: string[] }}  cfg: các khóa cấu hình cần đổi
   */
  function writes(test, picks, cfg, v, opts = {}) {
    const out = {}, filled = [], skipped = [], patch = {};
    const map = Object.assign({ A: 'A', B: 'B', C: 'C' }, opts.phaseMap || {});
    const recOf = k => (ok(picks[k]) && picks[k] >= 0 ? test.recs[picks[k]] : null);
    const got = {};
    GROUPS.forEach(k => { const r = recOf(k); if (r) got[k] = extract(r); });

    let breaks = McSchema.clampBreaks(cfg.breaks);
    const maxB = Math.max(0, ...Object.values(got).flatMap(x => x.times.map(t => t.b)));
    if (maxB > breaks) { patch.breaks = String(Math.min(maxB, McSchema.MAX_BREAKS)); breaks = +patch.breaks; }
    if (got.O2 && got.O2.n && McSchema.tripsOf(cfg) === 1) patch.trips = '2';
    if (got.C && got.C.times.some(t => t.res) && !McSchema.on(cfg.pir)) patch.pir = '1';

    const put = (ph, b, col, val) => { out[`mc.t.${map[ph]}${b}.${col}`] = fmt(val); };
    const perPhase = new Set();
    // ghi nhóm k: cols = cột của tham số, dest = cột đích trong bảng (thời gian cắt 'o' → o1 / o2)
    const apply = (k, cols, label, dest = c => c) => {
      const x = got[k];
      if (!x) return;
      const want = x.times.filter(t => cols.includes(t.col));
      if (!want.length) { skipped.push(`${GROUP_NAME[k]}: lần ghi không có ${label}`); return; }
      // ưu tiên giá trị từng chỗ cắt; chỉ có giá trị theo pha → ghi cho mọi chỗ cắt của pha
      PH.forEach(ph => cols.forEach(col => {
        const own = want.filter(t => t.ph === ph && t.col === col);
        const byB = own.filter(t => t.b > 0), byPh = own.find(t => t.b === 0);
        if (byB.length) byB.forEach(t => put(ph, t.b, t.res ? 'pir' : dest(col), t.v));
        else if (byPh) {
          for (let b = 1; b <= breaks; b++) put(ph, b, dest(col), byPh.v);
          if (breaks > 1) perPhase.add(label);
        }
      }));
      filled.push(`${GROUP_NAME[k]} — lần ghi ${test.recs[picks[k]].n}`);
    };
    const trips = patch.trips ? 2 : McSchema.tripsOf(cfg);
    apply('C', ['c'], 'thời gian đóng');
    apply('O1', ['o'], 'thời gian cắt', () => 'o1');
    apply('O2', ['o'], 'thời gian cắt', () => (trips === 2 ? 'o2' : 'o1'));
    if (got.O1 && got.O2 && picks.O1 === picks.O2) skipped.push('Cuộn cắt 1 và cuộn cắt 2 đang lấy cùng một lần ghi — kiểm tra lại');
    apply('CO', ['co'], 'thời gian tiếp xúc CO');
    if (got.OCO) {
      const cols = got.CO && got.CO.times.some(t => t.col === 'co') ? ['dead'] : ['dead', 'co'];
      apply('OCO', cols, 'thời gian ngừng tiếp xúc');
    }
    if (got.OC && !(got.OCO && got.OCO.times.some(t => t.col === 'dead'))) apply('OC', ['dead'], 'thời gian ngừng tiếp xúc');
    if (perPhase.size) skipped.push(`TM1800 chỉ ghi ${[...perPhase].join(', ')} theo pha — đã ghi cùng giá trị cho mọi chỗ cắt`);

    if (opts.coilR) {
      const drives = McSchema.drivesOf(Object.assign({}, cfg, patch));
      const coilKeys = new Set(McSchema.coilsOf(Object.assign({}, cfg, patch)).map(c => c.k));
      ['C', 'O1', 'O2'].forEach(k => (got[k] ? got[k].coils : []).forEach(c => {
        if (drives === '3x2') { skipped.push('R cuộn dây: máy cắt hai trụ truyền động mỗi pha — TM1800 không ghi trụ, nhập tay'); return; }
        // lần ghi chọn làm cuộn 2 ghi R vào cuộn 2 dù kênh ghi TCIR1
        let coil = c.coil;
        if (k === 'O2' && trips === 2 && coil.startsWith('trip')) coil = 'trip2';
        else if (coil === 'trip2' && trips === 1) coil = 'trip1';
        if (!coilKeys.has(coil)) return;
        const colK = drives === '1' ? 'ABC' : map[c.ph || 'A'];
        out[`mc.coil.${coil}.${colK}`] = fmt(c.v);
      }));
      if (Object.keys(out).some(k => k.startsWith('mc.coil.'))) filled.push('R cuộn đóng / cắt (TM1800 tính từ U/I)');
    }
    if (test.date && !String((v || {})['meta.date'] || '').trim()) out['meta.date'] = test.date;
    return { writes: out, cfg: patch, filled: [...new Set(filled)], skipped: [...new Set(skipped)] };
  }

  window.McImportTm1800 = { extract, groups, defaults, channels, guessTest, writes, sharedTrip, GROUPS, GROUP_NAME };
})();
