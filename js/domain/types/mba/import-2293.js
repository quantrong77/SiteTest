// MBA: ánh xạ số liệu máy đo Haefely 2293 (đã đọc bằng js/data/instruments/wa2293.js) vào biểu mẫu:
// điện trở một chiều (Ω → mΩ), tỷ số biến theo nấc, chụp sóng OLTC và phụ lục BBTN.
(function () {
  'use strict';
  const ok = Number.isFinite;

  // Nấc của máy đo → khóa hàng lưới theo nấc (t1..t19). Máy khai cùng số nấc với biểu mẫu thì theo thứ tự;
  // khác thì theo nhãn: nấc 9 ↔ "9" hoặc 9a/9b/9c (mid: 'a' | 'b' | 'c' | 'all'); mặc định 9a — vận hành dùng 9a, 9b / 9c bypass.
  function tapKeys(devTap, taps, nDevTaps, mid = 'a') {
    const n = parseInt(devTap, 10);
    if (!ok(n)) return [];
    if (nDevTaps && nDevTaps === taps.length) return n >= 1 && n <= taps.length ? [`t${n}`] : [];
    const exact = taps.indexOf(String(n));
    if (exact >= 0) return [`t${exact + 1}`];
    const subs = taps.map((t, i) => [t, i]).filter(([t]) => new RegExp(`^${n}[a-z]$`, 'i').test(t));
    if (!subs.length) return [];
    if (mid === 'all') return subs.map(([, i]) => `t${i + 1}`);
    const hit = subs.find(([t]) => t.slice(-1).toLowerCase() === mid) || subs[subs.length >> 1];
    return [`t${hit[1] + 1}`];
  }

  // Cuộn nhập theo nấc của biểu mẫu: OLTC ở cuộn cao áp (mặc định) hay trung áp (mẫu 110–220 kV, schema.oltcWinding).
  // Lưới còn lại của cặp chỉ có một hàng "r" (R: mv ↔ hv; tỷ số: ml ↔ hl).
  const tappedSide = schema => (schema && schema.oltcWinding === 'MV' ? 'mv' : 'hv');

  // Ω (chuỗi số của máy, vd 0.19753) → mΩ giữ đúng số chữ số có nghĩa (197.53)
  const toMilli = (r, dec) => (r * 1000).toFixed(Math.max(0, (dec || 0) - 3));

  // Điện trở một chiều theo cuộn dây của máy đo: [{ winding, rows, taps (có nấc), t }]
  // tapped: cuộn nhập theo nấc của biểu mẫu (tappedSide) → nơi ghi mặc định
  function rdcGroups(p, tapped = 'hv') {
    const other = tapped === 'mv' ? 'hv' : 'mv';
    const by = {};
    p.rdc.forEach(r => { (by[r.winding] = by[r.winding] || []).push(r); });
    const groups = Object.entries(by).map(([winding, rows]) => ({
      winding, rows, hasTaps: rows.some(r => r.tap !== ''), t: rows.find(r => ok(r.t)) ? rows.find(r => ok(r.t)).t : NaN,
      target: rows.some(r => r.tap !== '') ? tapped : other,
    }));
    // File DRM (chỉ đo chuyển nấc) không có bảng điện trở tĩnh: lấy điện trở trước chuyển nấc theo chiều tăng nấc
    if (!groups.some(g => g.hasTaps)) {
      const rows = rdcFromOltc(p.oltc || []);
      if (rows.length) groups.push({ winding: 'HV', rows, hasTaps: true, drm: true, t: rows.find(r => ok(r.t)) ? rows.find(r => ok(r.t)).t : NaN, target: tapped });
    }
    return groups;
  }

  // Điện trở tĩnh từng nấc từ bảng chuyển nấc DRM ("Static Resistance Before Tap Change"), từng nấc theo thứ tự ưu tiên:
  //   1. chiều tăng nấc: trị số trước của lần chuyển n → n+1;
  //   2. không có thì chiều giảm nấc: trị số trước của lần chuyển n → n−1 (vd nấc 17 khi đo 1 → 17 → 1, hoặc file chỉ đo chiều giảm);
  //   3. nấc đầu mút không có lần chuyển nào bắt đầu từ nó: trị số sau chuyển nấc của lần chuyển tới nấc đó (ưu tiên chiều tăng).
  // Mỗi hàng ghi src = 'up' | 'down' | 'after'. rDec = 5 để đổi ra mΩ lấy 2 chữ số thập phân.
  function rdcFromOltc(oltc) {
    const n = s => parseInt(s, 10);
    const valid = oltc.filter(r => ok(n(r.from)) && ok(n(r.to)) && n(r.to) !== n(r.from));
    const isUp = r => n(r.to) > n(r.from);
    const good = x => ok(x) && x > 0;
    const row = (tap, r, src, from) => ({ winding: 'HV', tap: String(tap), conn: from.conn, i: from.ib, t: from.t, r, rDec: 5, src });
    const taps = [...new Set(valid.flatMap(r => [n(r.from), n(r.to)]))].sort((a, b) => a - b);
    const out = [];
    taps.forEach(tap => {
      const up = valid.find(r => n(r.from) === tap && isUp(r) && good(r.rb));
      const down = valid.find(r => n(r.from) === tap && !isUp(r) && good(r.rb));
      const arrive = valid.filter(r => n(r.to) === tap && good(r.ra)).sort((a, b) => isUp(b) - isUp(a))[0];
      if (up) out.push(row(tap, up.rb, 'up', up));
      else if (down) out.push(row(tap, down.rb, 'down', down));
      else if (arrive) out.push(row(tap, arrive.ra, 'after', arrive));
    });
    return out;
  }

  // Nhãn nguồn cho hộp thoại: chiều tăng, chiều giảm hay tăng có bù nấc từ chiều giảm
  function drmSource(rows) {
    const up = rows.filter(r => r.src === 'up').length, down = rows.filter(r => r.src === 'down').length;
    if (!up && down) return 'chiều giảm nấc (không có số liệu chiều tăng)';
    if (up && down > 1) return `chiều tăng nấc; ${down} nấc không có chiều tăng lấy chiều giảm`;
    return 'chiều tăng nấc';
  }

  // Nhóm cuộn có nấc lệch xa trung vị của mọi file (vd máy ghi nhãn HV cho phép đo cuộn khác) → % lệch, để mặc định không điền
  function rdcOutliers(groups, pct = 25) {
    const tapped = groups.filter(g => g.hasTaps);
    const med = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
    const all = med(tapped.flatMap(g => g.rows.map(r => r.r)));
    return tapped.map(g => {
      const d = (med(g.rows.map(r => r.r)) - all) / all * 100;
      return { g, dev: d, odd: tapped.length > 1 && Math.abs(d) > pct };
    }).filter(x => x.odd);
  }

  // Quy đổi điện trở cuộn đồng theo nhiệt độ (QĐ 1901 Điều 9): R2 = R1 × (235 + t2) / (235 + t1)
  const atTemp = (r, t1, t2) => (ok(t1) && ok(t2) ? r * (235 + t2) / (235 + t1) : r);

  // Ghi điện trở của một cuộn vào lưới dcr.<target> cột pha `phase`. toT: quy về nhiệt độ này (biểu mẫu chỉ có một ô
  // nhiệt độ cho cả ba pha, các pha đo ở nhiệt độ khác nhau thì phải quy về cùng nhiệt độ trước khi ghi)
  function rdcWrites(group, target, phase, taps, nDevTaps, mid, toT, tapped = 'hv') {
    const out = {};
    const val = r => toMilli(ok(toT) ? atTemp(r.r, r.t, toT) : r.r, r.rDec);
    if (target === tapped) {
      // bảng R một chiều không có hàng 9b, 9c (bypass) → nấc giữa của máy đo luôn ghi vào 9a
      const midR = mid === 'all' ? 'all' : 'a';
      group.rows.forEach(r => tapKeys(r.tap, taps, nDevTaps, midR).forEach(k => { out[`dcr.${target}.${k}.${phase}`] = val(r); }));
    } else {
      const r = group.rows[group.rows.length - 1];
      if (r) out[`dcr.${target}.r.${phase}`] = val(r);
    }
    return out;
  }

  // Nhiệt độ đo khác nhau giữa các pha ghi vào cùng một lưới: [{ target, temps: [{ phase, t }], ref }]
  // ref = nhiệt độ đã có trong biểu mẫu, chưa có thì nhiệt độ của nhóm đầu tiên
  function rdcTempConflicts(items, formT) {
    const by = {};
    items.forEach(({ g, phase }) => { if (ok(g.t)) (by[g.target] = by[g.target] || []).push({ phase, t: g.t }); });
    return Object.entries(by).map(([target, temps]) => {
      const f = formT ? parseFloat(String(formT[target] ?? '').replace(',', '.')) : NaN;
      const ref = ok(f) ? f : temps[0].t;
      return { target, temps, ref };
    }).filter(c => c.temps.some(x => x.t !== c.ref));
  }

  // Tỷ số định mức theo số liệu xuất xưởng (giống mục 8 của Evaluate) để đoán cặp cuộn của phép đo
  function nominals(FX, cfg, tapLabel) {
    if (!FX) return {};
    const bank = Schema.lvBankDelta(cfg);
    const r = FX.ratioTap(tapLabel), m = FX.data.ratio.mvlv;
    return {
      hm: r ? (r.nominal || r.hvKV / r.mvKV) : NaN,
      hl: r && m ? r.hvKV / Math.sqrt(3) / m.lvKV * (bank ? Math.sqrt(3) : 1) : NaN,
      ml: m ? m.nominal * (bank ? Math.sqrt(3) : 1) : NaN,
    };
  }
  // Máy đo ghi chung "HV/LV" cho mọi cặp cuộn → chọn cặp có tỷ số định mức gần nhất (không có xuất xưởng: < 4 là HV:MV)
  // OLTC ở cuộn trung áp: hai bảng theo nấc là HV:MV và MV:LV, phép đo không có nấc là HV:LV
  function guessRatioTarget(p, FX, cfg, taps, tapped = 'hv') {
    const rows = p.ratio.filter(r => r.tap !== '');
    const byTap = tapped === 'mv' ? 'ml' : 'hl', single = tapped === 'mv' ? 'hl' : 'ml';
    if (!rows.length) return single;
    const mid = rows[rows.length >> 1];
    const keys = tapKeys(mid.tap, taps, p.nTaps);
    const label = keys.length ? taps[+keys[0].slice(1) - 1] : mid.tap;
    const nom = nominals(FX, cfg, label);
    const cand = ['hm', byTap].filter(k => ok(nom[k]) && nom[k] > 0);
    if (cand.length) return cand.sort((a, b) => Math.abs(Math.log(mid.ratio / nom[a])) - Math.abs(Math.log(mid.ratio / nom[b])))[0];
    return mid.ratio < 4 ? 'hm' : byTap;
  }

  function ratioWrites(p, target, phase, taps, mid, tapped = 'hv') {
    const out = {}, single = tapped === 'mv' ? 'hl' : 'ml';
    p.ratio.forEach(r => {
      const v = r.ratio.toFixed(r.ratioDec || 4);
      if (target === single) out[`ratio.${single}.r.${phase}`] = v;
      else tapKeys(r.tap, taps, p.nTaps, mid).forEach(k => { out[`ratio.${target}.${k}.${phase}`] = v; });
    });
    return out;
  }

  // Bản ghi chụp sóng OLTC của một pha (lưu ở state.att.oltc[pha]); waves là dạng sóng đã nén (OltcWave.compact)
  // Đấu nối ghi theo pha người dùng chọn: máy 1 pha đo từng máy bằng cùng dây A–N nên file pha B, C vẫn ghi "A-N"
  // (hoặc file gốc nhập nhầm pha) → đổi chữ pha đầu mỗi đầu cực: "A-N" → "B-N", "A-Am" → "B-Bm", "a-n" → "b-n".
  // Đấu nối không bắt đầu bằng chữ pha (vd "1N-1S") giữ nguyên.
  function phaseConn(conn, phase) {
    const s = String(conn || ''), ph = String(phase || '').toUpperCase();
    const m = s.match(/^\s*([ABCabc])(?=[^A-Za-z]|m\b|$)/);
    if (!m || !/^[ABC]$/.test(ph)) return s;
    const from = m[1].toUpperCase();
    return s.split(/(\s*[-:]\s*)/).map(tok => (tok.charAt(0).toUpperCase() === from && /^[ABCabc](m|$)/.test(tok)
      ? (tok.charAt(0) === tok.charAt(0).toLowerCase() ? ph.toLowerCase() : ph) + tok.slice(1) : tok)).join('');
  }
  // "1->2:A-N" → "1->2:B-N"
  function phaseTr(tr, phase) {
    const s = String(tr || ''), i = s.indexOf(':');
    return i < 0 ? s : s.slice(0, i + 1) + phaseConn(s.slice(i + 1), phase);
  }

  // Pha của một đấu nối: "A-N", "Am-Nm", "A-N:a-c", "1->2:B-N" → A / B / C; không xác định → ''
  const connPhase = conn => {
    const s = String(conn || ''), i = s.indexOf('->');
    const c = (i >= 0 && s.indexOf(':', i) >= 0 ? s.slice(s.indexOf(':', i) + 1) : s).trim();
    const m = c.match(/^([ABCabc])(?=[^A-Za-z]|m\b|$)/);
    return m ? m[1].toUpperCase() : '';
  };
  // File đo MBA 3 pha (một file có A-N, B-N, C-N): tách thành từng pha để mỗi pha ghi vào đúng cột và có bộ chụp sóng
  // riêng. csv / bin có thể thiếu một trong hai. Chỉ một pha → null (giữ cách đoán pha theo tên file).
  function splitPhases(csv, bin) {
    const ph = x => connPhase(x.conn);
    const all = [...(csv ? [...csv.rdc, ...csv.ratio, ...csv.oltc] : []), ...(bin ? bin.waves : [])];
    const phases = ['A', 'B', 'C'].filter(p => all.some(x => ph(x) === p));
    if (phases.length < 2) return null;
    // hàng không ghi pha (hiếm) đi theo pha đầu tiên
    const keep = p => x => ph(x) === p || (!ph(x) && p === phases[0]);
    return phases.map(p => ({
      phase: p,
      csv: csv ? Object.assign({}, csv, { rdc: csv.rdc.filter(keep(p)), ratio: csv.ratio.filter(keep(p)), oltc: csv.oltc.filter(keep(p)) }) : null,
      bin: bin ? Object.assign({}, bin, { waves: bin.waves.filter(keep(p)) }) : null,
    })).filter(x => (x.csv && (x.csv.rdc.length || x.csv.ratio.length || x.csv.oltc.length)) || (x.bin && x.bin.waves.length));
  }
  // Tỷ số biến theo cặp cuộn của máy đo (HV/LV, HV/TV …): mỗi cặp ghi vào một lưới riêng của mục 8
  function ratioGroups(p) {
    const by = {};
    (p ? p.ratio : []).forEach(r => { const k = `${r.w1}/${r.w2}`; (by[k] = by[k] || []).push(r); });
    return Object.entries(by).map(([pair, rows]) => ({ pair, sub: Object.assign({}, p, { ratio: rows }) }));
  }

  // phase: pha người dùng chọn trong hộp thoại — nhãn đấu nối của bảng và dạng sóng ghi theo pha này
  function oltcRecord(p, waves, binFile, phase) {
    const fix = x => (phase ? Object.assign(x, { tr: phaseTr(x.tr, phase), conn: phaseConn(x.conn, phase) }) : x);
    const rows = (p ? p.oltc : []).map(r => fix({
      tr: r.tr, from: r.from, to: r.to, conn: r.conn, t: r.t, ub: r.ub, ib: r.ib, rb: r.rb, ua: r.ua, ia: r.ia, ra: r.ra,
      tFall: r.tFall, tRise: r.tRise, delta: r.delta,
    }));
    return {
      file: p ? p.file : '', bin: binFile || '', exported: p ? p.exported || p.created : '', dut: p ? p.dut : '',
      device: p ? `${p.device.model} S/N ${p.device.serial}` : 'Haefely 2293',
      rows, waves: (waves || []).map(w => fix(Object.assign({}, w))),
    };
  }

  // Chiều chuyển nấc cho ô "Chiều 1/2: từ nấc … đến nấc …"
  function oltcDirections(att) {
    const all = Object.values(att || {}).flatMap(r => r.rows.length ? r.rows : r.waves);
    const span = d => {
      const xs = all.filter(r => OltcWave.dir(r) === d);
      if (!xs.length) return null;
      return { from: xs[0].from, to: xs[xs.length - 1].to };
    };
    return { up: span('up'), down: span('down') };
  }

  const fmtN = (x, d) => (ok(x) ? x.toFixed(d).replace('.', ',') : '—');
  const range = (xs, d) => { const v = xs.filter(x => ok(x) && x > 0); return v.length ? `${fmtN(Math.min(...v), d)}–${fmtN(Math.max(...v), d)}` : '—'; };

  // Tóm tắt cho ô "Kết quả chụp công tắc K" (người thí nghiệm sửa/bổ sung đánh giá)
  function oltcSummary(att) {
    const lines = [];
    Object.keys(att || {}).sort().forEach(ph => {
      const r = att[ph], n = r.rows.length || r.waves.length;
      const up = (r.rows.length ? r.rows : r.waves).filter(x => OltcWave.dir(x) === 'up').length;
      const an = OltcWave.anomalies(r);
      let s = `Pha ${ph}: ${n} lần chuyển nấc (${up} tăng, ${n - up} giảm)`;
      if (r.rows.length) s += `; tFall ${range(r.rows.map(x => x.tFall), 2)} ms; tRise ${range(r.rows.map(x => x.tRise), 2)} ms`;
      s += an.length ? `; cần xem xét: ${an.map(a => a.text).join('; ')}` : (r.waves.length ? '; dòng đo liên tục trong các lần chuyển nấc' : '');
      lines.push(s + '.');
    });
    return lines.length ? `Chụp sóng điện trở động bằng Haefely 2293 (đồ thị ở Phụ lục):\n${lines.join('\n')}` : '';
  }

  // Nhãn dải chuyển nấc: "1→17", đi rồi về "1→17→1"
  function spanLabel(rows) {
    if (!rows.length) return '';
    const turn = rows.findIndex((r, k) => k && OltcWave.dir(r) && OltcWave.dir(r) !== OltcWave.dir(rows[k - 1]));
    return turn > 0 ? `${rows[0].from}→${rows[turn].from}→${rows[rows.length - 1].to}` : `${rows[0].from}→${rows[rows.length - 1].to}`;
  }

  window.Mba2293 = { tappedSide, connPhase, splitPhases, ratioGroups, tapKeys, toMilli, atTemp, rdcGroups, rdcFromOltc, drmSource,rdcOutliers, rdcTempConflicts, spanLabel, rdcWrites, guessRatioTarget, ratioWrites, oltcRecord, phaseConn, phaseTr, oltcDirections, oltcSummary };
})();
