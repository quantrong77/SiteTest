// Tỷ số biến định mức theo nấc tính từ dải điều chỉnh điện áp (hàm thuần, không truy cập giao diện hay CSDL).
// Nguồn: dòng "Dải điều chỉnh điện áp (Tapping range)" / "Điện áp định mức" của test report xuất xưởng, hoặc người dùng
// nhập ở mục 8 (cfg.tapRange) khi không có. Tỷ số = điện áp cuộn dây phía cao / phía thấp:
//  - điện áp ghi "500/√3" → đã là điện áp cuộn (pha – trung tính), dùng nguyên;
//  - điện áp dây: cuộn nối sao (Y, YN, tự ngẫu a, y, yn, z) chia √3, cuộn tam giác (D, d) giữ nguyên (theo tổ đấu dây).
// Nấc 1 ứng với điện áp cao nhất (+N bước); nấc i: U = Uđm × (1 + (N₊ − (i − 1)) × bước %). Nhãn nấc 9a / 9b / 9c → nấc 9.
(function () {
  'use strict';
  const SQ3 = Math.sqrt(3);
  const numOf = s => { const x = parseFloat(String(s).replace(',', '.')); return Number.isFinite(x) ? x : NaN; };

  // "225", "500/√3", "500/sqrt3", "225 ± 8 × 1.25% (202.5 - 247.5)", "115 (Cố định)" → { kv, perWinding }
  function parseVoltage(text) {
    const s = String(text == null ? '' : text).trim();
    const m = s.match(/^\s*([\d]+(?:[.,]\d+)?)\s*(\/\s*(?:√|sqrt|v)\s*3)?/i);
    if (!m) return null;
    const kv = numOf(m[1]);
    if (!Number.isFinite(kv) || kv <= 0) return null;
    return { kv: m[2] ? kv / SQ3 : kv, perWinding: !!m[2] };
  }
  // "± 8 × 1.25%", "±8x1,25%", "+8/-8 x 1.25 %", "+10 -6 × 1.5%" → { plus, minus, step }
  function parseSteps(text) {
    const s = String(text == null ? '' : text).replace(/[−–]/g, '-');
    let m = s.match(/±\s*(\d+)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*%/i);
    if (m) return { plus: +m[1], minus: +m[1], step: numOf(m[2]) };
    m = s.match(/\+\s*(\d+)\s*[/,;\s]\s*-\s*(\d+)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*%/i);
    if (m) return { plus: +m[1], minus: +m[2], step: numOf(m[3]) };
    return null;
  }
  // Số nấc nhập tay: "8" / "±8" → ±8; "+8/-8", "+10/-6" → không đối xứng
  function parseCount(text) {
    const s = String(text == null ? '' : text).replace(/[−–]/g, '-').trim();
    let m = s.match(/^\+?\s*(\d+)\s*[/,;\s]\s*-\s*(\d+)$/);
    if (m) return { plus: +m[1], minus: +m[2] };
    m = s.match(/^±?\s*(\d+)$/);
    return m ? { plus: +m[1], minus: +m[1] } : null;
  }

  // Tổ đấu dây → kiểu nối của HV, MV, LV (true = sao). "YNa0d11": HV YN, MV a (tự ngẫu), LV d; "YNd11": HV YN, LV d.
  // Không rõ → MBA tự ngẫu / ba cuộn thông dụng: HV, MV sao, LV tam giác.
  function connections(vector, hasMV) {
    const v = String(vector || '').replace(/\s+/g, '');
    const head = v.match(/^(YN|Y|ZN|Z|D)/i);
    if (!head) return { HV: true, MV: true, LV: false };
    const rest = (v.slice(head[0].length).match(/(yn|y|zn|z|d|a)(?=\d|$|[a-z])/g) || []);
    const star = c => !/^d$/i.test(c);
    const out = { HV: star(head[1]) };
    if (hasMV && rest.length >= 2) { out.MV = star(rest[0]); out.LV = star(rest[1]); }
    else if (hasMV && rest.length === 1) { out.MV = true; out.LV = star(rest[0]); }
    else { out.MV = true; out.LV = rest.length ? star(rest[rest.length - 1]) : false; }
    return out;
  }

  // Dựng dải điều chỉnh từ chuỗi từng phía: { HV: '225 ± 8 × 1.25%', MV: '115', LV: '23' }, tổ đấu dây, nguồn
  function build(sides, vector, source) {
    const V = {}, steps = {};
    ['HV', 'MV', 'LV'].forEach(k => { V[k] = parseVoltage(sides[k]); steps[k] = parseSteps(sides[k]); });
    const winding = steps.HV ? 'HV' : steps.MV ? 'MV' : null;
    const st = winding ? steps[winding] : sides.steps;
    if (!V.HV || !V.LV || !st || !(st.step > 0) || !(st.plus + st.minus > 0)) return null;
    const conn = connections(vector, !!V.MV);
    const wind = k => (V[k] ? (V[k].perWinding || !conn[k] ? V[k].kv : V[k].kv / SQ3) : NaN);
    return {
      source, vector: vector || '', winding: winding || sides.winding || 'HV', plus: st.plus, minus: st.minus, step: st.step,
      kv: { HV: V.HV.kv, MV: V.MV ? V.MV.kv : NaN, LV: V.LV.kv }, perWinding: { HV: V.HV.perWinding, MV: !!(V.MV && V.MV.perWinding), LV: V.LV.perWinding },
      winding_kv: { HV: wind('HV'), MV: wind('MV'), LV: wind('LV') }, conn, text: sides,
    };
  }

  // Từ thông số xuất xưởng (Factory: specs.tapRange — dòng "Dải điều chỉnh điện áp"; không có thì "Điện áp định mức" có ±)
  function fromSpecs(specs) {
    if (!specs) return null;
    const pick = rec => (rec && typeof rec === 'object' ? { HV: rec.HV, MV: rec.MV, LV: rec.LV } : null);
    for (const rec of [specs.tapRange, specs.voltage]) {
      const sides = pick(rec);
      if (!sides) continue;
      const r = build(sides, specs.vector, 'XX');
      if (r) return r;
    }
    return null;
  }
  // Người dùng nhập ở mục 8: cfg.tapRange = { hv, steps, step, mv, lv }; cuộn đặt bộ điều áp theo cfg.oltcWinding
  function fromInput(tr, vector, oltcWinding) {
    if (!tr) return null;
    const cnt = parseCount(tr.steps), step = numOf(tr.step);
    if (!cnt || !(step > 0)) return null;
    return build({ HV: tr.hv, MV: tr.mv, LV: tr.lv, steps: Object.assign({ step }, cnt), winding: oltcWinding === 'MV' ? 'MV' : 'HV' }, vector, 'input');
  }
  // Nguồn dùng để tính: dải điều chỉnh của file XX → ô nhập ở mục 8
  function resolve({ specs, input, vector, oltcWinding }) {
    return fromSpecs(specs) || fromInput(input, vector || (specs && specs.vector), oltcWinding);
  }

  // Nhãn nấc → số nấc (1…): "1", "9a", "9B", "Tap 10" → 1, 9, 9, 10
  const tapIndex = tap => { const m = String(tap == null ? '' : tap).match(/(\d+)/); return m ? +m[1] : NaN; };
  const tapFactor = (R, i) => 1 + (R.plus - (i - 1)) * R.step / 100;
  // Điện áp cuộn dây của phía k ở nấc tap (phía có bộ điều áp thay đổi theo nấc; không có nấc → định mức)
  function windingKV(R, k, tap) {
    const base = R.winding_kv[k];
    if (k !== R.winding || tap === undefined || tap === null || tap === '') return base;
    const i = tapIndex(tap), n = R.plus + R.minus + 1;
    if (!(i >= 1 && i <= n)) return NaN;
    return base * tapFactor(R, i);
  }
  // Điện áp dây (như ghi trên nameplate) của phía có bộ điều áp ở nấc tap
  const lineKV = (R, tap) => R.kv[R.winding] * tapFactor(R, tapIndex(tap));
  // Tỷ số định mức của cặp 'HV:MV' | 'HV:LV' | 'MV:LV' ở nấc tap (theo điện áp cuộn dây)
  function ratio(R, pair, tap) {
    if (!R) return NaN;
    const [a, b] = pair.split(':');
    const r = windingKV(R, a, tap) / windingKV(R, b, tap);
    return Number.isFinite(r) && r > 0 ? r : NaN;
  }
  const tapCount = R => (R ? R.plus + R.minus + 1 : 0);

  window.MbaTapRange = { parseVoltage, parseSteps, parseCount, connections, fromSpecs, fromInput, resolve, ratio, windingKV, lineKV, tapIndex, tapCount };
})();
