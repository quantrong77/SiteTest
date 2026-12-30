// Đọc file số liệu xuất xưởng (.xlsx) → cấu trúc tra cứu theo SỐ CHẾ TẠO.
// Định vị theo nhãn/tiêu đề cột thay vì địa chỉ ô cố định, để file sửa đổi nhẹ vẫn đọc được.
// Nhận hai bố cục: cột theo "Máy N (số chế tạo)" (vd test report AT1) và cột theo "Pha A (số chế tạo)" với nấc, cuộn dây,
// sứ ghi từng dòng (vd test report máy 2). Phần nào không có trong file thì ghi cảnh báo, không làm hỏng cả file.
(function () {
  'use strict';

  const num = v => {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return v;
    const m = String(v).replace(',', '.').match(/-?\d+(\.\d+)?/);
    return m ? parseFloat(m[0]) : null;
  };
  const pct = v => (v === null || v === undefined) ? null : (typeof v === 'string' && v.includes('%') ? num(v) : num(v));
  const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  // Khóa sơ đồ đo cách điện, giữ dấu +/- để phân biệt "HV+MV+N-LV+TANK" và "HV+MV+N+LV-TANK"
  const cfgKey = s => String(s || '').toUpperCase().replace(/\s/g, '');
  // Ghép lần đo không tải với mức điện áp xuất xưởng (quy tắc ghép, không phải ngưỡng đánh giá):
  // U lệch ≤ 5 % coi là cùng mức → so và đánh giá; lệch hơn nhưng ≤ 25 % → ghép mức kV gần nhất để tham khảo (không đánh giá)
  const NOLOAD_U_MATCH = 5, NOLOAD_U_NEAR = 25;
  const rowsOf = ws => XLSX.utils.sheet_to_json(ws, { header: 1, defval: null, raw: true });

  function findSheet(wb, re) {
    const name = wb.SheetNames.find(n => re.test(n));
    return name ? { name, rows: rowsOf(wb.Sheets[name]) } : null;
  }

  // Cột số liệu của từng máy → số chế tạo: tiêu đề "Máy N…", có ghi số chế tạo, hoặc "Pha A/B/C…".
  // skip: bỏ cột phụ (vd "Pha A Đánh giá").
  function unitCols(header, F, skip) {
    const out = [];
    (header || []).forEach((h, c) => {
      const t = String(h || '');
      if (!t || (skip && skip.test(t))) return;
      const m = t.match(/Máy\s*(\d+)/i);
      let serial = m && F.machines[m[1]] ? F.machines[m[1]] : null;
      if (!serial) serial = F.order.find(sn => t.includes(sn)) || null;
      if (!serial) {
        // "Pha A" (chữ pha viết hoa, đứng riêng) — không nhầm "Độ lệch pha cực đại"
        const p = t.match(/[Pp][Hh][Aa]\s*([ABC])(?!\p{L})/u);
        if (p) serial = F.order.find(sn => F.units[sn].phase === p[1].toUpperCase()) || null;
      }
      if (serial) out.push({ c, serial, text: t });
    });
    return out;
  }
  // "SN001 - Pha A" | "Pha A - SN001" → { serial, phase }
  function unitOf(inner) {
    const phase = ((inner.match(/Pha\s*([ABC])/i) || [])[1] || '').toUpperCase();
    const serial = inner.replace(/Pha\s*[ABC]/i, '').replace(/^[\s\-–]+|[\s\-–]+$/g, '').trim();
    return { serial, phase };
  }
  const serialIn = v => (String(v || '').match(/[A-Z]{1,3}\d{5,}[A-Z0-9-]*/i) || [String(v || '').trim()])[0];

  function parse(wb, fileName) {
    const F = {
      fileName, units: {}, machines: {}, order: [], overview: [], specs: {}, ratio: { taps: [], mvlv: null, polarity: {} },
      dcr: { rows: [], refT: 75 }, ins: {}, bushings: [], bushingRatings: [], bushingCriteria: {}, bushingSpecs: [], conditions: {}, bct: [],
      losses: [], warnings: [], sheets: wb.SheetNames.map(n => ({ name: n, rows: rowsOf(wb.Sheets[n]) })),
    };

    // --- Tổng quan: map Máy N ↔ số chế tạo ↔ pha
    const ov = findSheet(wb, /overview|tổng/i) || { rows: rowsOf(wb.Sheets[wb.SheetNames[0]]) };
    let hdrIdx = ov.rows.findIndex(r => r && r.some(c => /Máy\s*\d+\s*\(/i.test(String(c || ''))));
    // MBA 3 pha chung một vỏ: không có cột "Máy N", một số chế tạo, số liệu theo Pha A / B / C
    if (hdrIdx < 0 && !ov.rows.some(r => r && r.some(c => /Pha\s*\/\s*Máy/i.test(String(c || ''))))) {
      const sn3 = serial3P(wb);
      if (sn3) return parse3P(wb, F, sn3);
    }
    if (hdrIdx >= 0) {
      ov.rows[hdrIdx].forEach(c => {
        const m = String(c || '').match(/Máy\s*(\d+)\s*\(([^)]*)\)/i);
        if (!m) return;
        const u = unitOf(m[2]);
        if (!u.serial) return;
        F.machines[m[1]] = u.serial;
        F.units[u.serial] = { serial: u.serial, machine: +m[1], phase: u.phase };
        F.order.push(u.serial);
      });
      const mc = unitCols(ov.rows[hdrIdx], F);
      // cột nhãn: "Hạng mục…" (cột 1 nếu có cột STT, cột 0 nếu không)
      const lc = Math.max(0, ov.rows[hdrIdx].findIndex(x => /Hạng mục/i.test(String(x || ''))));
      for (let r = hdrIdx + 1; r < ov.rows.length; r++) {
        const row = ov.rows[r];
        if (!row || !row[lc]) continue;
        const vals = {};
        mc.forEach(({ c, serial }) => { vals[serial] = row[c]; });
        F.overview.push({ label: String(row[lc]), unit: row[lc + 1], guarantee: row[lc + 2], vals });
      }
      const nl = F.overview.find(o => /Tổn hao không tải/i.test(o.label));
      if (nl) Object.entries(nl.vals).forEach(([s, v]) => { F.units[s].noLoadLoss = num(v); });
      const job = F.overview.find(o => /Job/i.test(o.label));
      if (job) Object.entries(job.vals).forEach(([s, v]) => { F.units[s].jobNo = v; });
    } else F.warnings.push('Không tìm thấy dòng tiêu đề "Máy N (số chế tạo)" ở sheet tổng quan.');

    // --- Thông số / nameplate
    const sp = findSheet(wb, /spec|nameplate/i);
    // bố cục theo pha: mỗi dòng một thông số, các cột là pha A/B/C (lấy giá trị pha A); phía HV/MV/LV ghi trong nhãn
    const spPerPhase = sp && sp.rows.some(r => r && r.slice(2).some(c => /Pha\s*[ABC]\b/i.test(String(c || ''))));
    if (sp && spPerPhase) sp.rows.forEach(r => {
      if (!r || !r[0] || r[2] === null || r[2] === undefined) return;
      const label = String(r[0]), val = r[2];
      const side = /\(HV\)|\bHV\b|Cao áp/i.test(label) ? 'HV' : /\(MV\)|\bMV\b|Trung áp/i.test(label) ? 'MV' : /\(LV\)|\bLV\b|Hạ áp/i.test(label) ? 'LV' : null;
      const put = key => { F.specs[key] = F.specs[key] || { label: label.replace(/\s*(HV|MV|LV|cuộn.*)$/i, ''), unit: r[1] }; if (side) F.specs[key][side] = val; };
      if (/^Kiểu máy/i.test(label)) F.specs.type = val;
      else if (/OLTC/i.test(label)) { if (!F.specs.oltc && !/Dòng|Mức cách điện/i.test(label)) F.specs.oltc = val; }
      else if (/Dung lượng/i.test(label)) put('power');
      else if (/Dải điều chỉnh|Tapping range/i.test(label)) put('tapRange');
      else if (/Điện áp định mức/i.test(label)) put('voltage');
      else if (/Dòng điện định mức/i.test(label)) put('current');
      else if (/Tổ đấu dây/i.test(label)) F.specs.vector = val;
      else if (/Nhà sản xuất/i.test(label)) F.specs.manufacturer = val;
    });
    else if (sp) sp.rows.forEach(r => {
      if (!r || !r[0]) return;
      const label = String(r[0]);
      const rec = { label, unit: r[1], HV: r[2], MV: r[3], LV: r[4], note: r[5] };
      if (/^Kiểu máy/i.test(label)) F.specs.type = r[2];
      else if (/Dung lượng/i.test(label)) F.specs.power = rec;
      else if (/Dải điều chỉnh|Tapping range/i.test(label)) F.specs.tapRange = rec;
      else if (/Điện áp định mức/i.test(label)) F.specs.voltage = rec;
      else if (/Dòng điện định mức/i.test(label)) F.specs.current = rec;
      else if (/Tổ đấu dây/i.test(label)) F.specs.vector = r[2];
      else if (/OLTC|điều chỉnh điện áp/i.test(label)) F.specs.oltc = r[2];
      else if (/Mức cách điện/i.test(label)) F.specs.insLevel = rec;
    });

    // --- Tỷ số biến
    const vr = findSheet(wb, /ratio/i);
    if (vr) {
      // dòng tiêu đề cột: ô đầu "Nấc…" và có cột số liệu của các máy (bỏ qua dòng tên bảng "…17 NẤC PHÂN ÁP")
      let h = vr.rows.findIndex(r => r && /Nấc/i.test(String(r[0] || '')) && unitCols(r, F).length >= 2);
      if (h < 0) h = vr.rows.findIndex(r => r && /Nấc/i.test(String(r[0] || '')));
      const head = (vr.rows[h] || []).map(x => String(x || ''));
      const mc = unitCols(head, F, /Đánh giá|Evaluation|Cực tính|Polarity/i);
      const limC = head.findIndex(x => /Giới hạn|Limit/i.test(x)), polC = head.findIndex(x => /Cực tính|Polarity/i.test(x));
      for (let r = h + 1; h >= 0 && r < vr.rows.length; r++) {
        const row = vr.rows[r];
        if (!row || row[0] === null) continue;
        const err = {};
        mc.forEach(({ c, serial }) => { err[serial] = row[c]; });
        const tap = String(row[0]).trim().replace(/^Tap\s*/i, '');
        // cột cực tính theo từng nấc (bố cục theo pha): lấy làm cực tính chung của các máy
        if (polC >= 0 && row[polC] && !Object.keys(F.ratio.polarity).length) F.order.forEach(sn => { F.ratio.polarity[sn] = row[polC]; });
        if (/^\d+[A-Z]?$/i.test(tap)) {
          F.ratio.taps.push({ tap: tap.toUpperCase(), hvKV: num(row[1]), mvKV: num(row[2]), nominal: num(row[3]), err, limit: limC >= 0 ? row[limC] : null });
        } else if (/MV\s*[-–]?\s*LV/i.test(tap)) {
          F.ratio.mvlv = { mvKV: num(row[1]), lvKV: num(row[2]), nominal: num(row[3]), err };
        } else if (/Polar/i.test(tap)) {
          F.ratio.polarity = err;
        }
      }
    } else F.warnings.push('Không có sheet tỷ số biến.');

    // --- Điện trở một chiều
    const dr = findSheet(wb, /DC Resist/i);
    if (dr) {
      const h = dr.rows.findIndex(r => r && unitCols(r, F).length >= 2); // ≥ 2 cột máy: bỏ qua dòng tên bảng "…3 PHA A, B, C"
      const head = (dr.rows[h] || []).map(x => String(x || ''));
      const refM = String(dr.rows[0] && dr.rows[0][0] || '').match(/(\d+)\s*°C/) || head.join(' ').match(/(\d+)\s*°C/);
      if (refM) F.dcr.refT = +refM[1];
      const meas = {}, conv = {};
      // cột "Quy đổi 75°C" / "75°C" là giá trị quy đổi; "Đo" / "Đo thực" là giá trị đo
      unitCols(head, F).forEach(({ c, serial, text }) => { (/Quy đổi|\d+\s*°C/i.test(text) && !/Đo thực/i.test(text) ? conv : meas)[serial] = c; });
      // nấc ở cột riêng ("Vị trí nấc") hoặc trong nhãn ("Cuộn SER - Tap 1")
      const tapC = head.findIndex((x, i) => i > 0 && /nấc|^Tap/i.test(x));
      for (let r = h + 1; h >= 0 && r < dr.rows.length; r++) {
        const row = dr.rows[r];
        if (!row || !row[0]) continue;
        const label = String(row[0]);
        const w = /SER/i.test(label) ? 'SER' : /COM/i.test(label) ? 'COM' : /LV/i.test(label) ? 'LV' : null;
        if (!w) continue;
        const tc = tapC >= 0 ? String(row[tapC] ?? '').trim().replace(/^Tap\s*/i, '') : '';
        const tm = /^\d+[A-Z]?$/i.test(tc) ? [null, tc] : label.match(/Tap\s*([0-9]+[A-Z]?)/i);
        const rec = { winding: w, tap: tm ? tm[1].toUpperCase() : null, label: tm && tapC >= 0 ? `${label} - Tap ${tm[1]}` : label, meas: {}, r75: {} };
        Object.entries(meas).forEach(([s, c]) => { rec.meas[s] = num(row[c]); });
        Object.entries(conv).forEach(([s, c]) => { rec.r75[s] = num(row[c]); });
        F.dcr.rows.push(rec);
      }
      if (h < 0) F.warnings.push('Sheet điện trở một chiều: không nhận được cột số liệu của các máy.');
    } else F.warnings.push('Không có sheet điện trở một chiều.');

    // --- Cách điện, Kht, PI, C, tgδ cuộn dây
    const ins = findSheet(wb, /Insulation|TanDelta/i);
    const insH = ins ? ins.rows.findIndex(r => r && unitCols(r, F).length >= 2) : -1;
    const insPerRow = insH >= 0 && !/Thông số/i.test(String(ins.rows[insH][1] || ''));
    if (ins && insPerRow) {
      // bố cục theo pha: mỗi dòng một đại lượng của một sơ đồ đo, vd "R60 cuộn HV+MV+N đến LV+Tank", "Tan Delta LV đến HV+MV+N+Tank"
      const head = ins.rows[insH].map(x => String(x || ''));
      const mc = unitCols(head, F, /Đánh giá/i), limC = head.findIndex(x => /Tiêu chuẩn|Giới hạn/i.test(x));
      const cfgOf = t => cfgKey(String(t).replace(/\s*(đến|→|->)\s*/i, '-'));
      const MAIN = 'HV+MV+N-LV+TANK'; // Kht, PI chỉ ghi một dòng chung → gán cho sơ đồ cao, trung ~ hạ, vỏ
      for (let r = insH + 1; r < ins.rows.length; r++) {
        const row = ins.rows[r];
        if (!row || !row[0]) continue;
        const a = String(row[0]);
        let param = null, cfg = null;
        const paren = (a.match(/\(([^)]*[+-][^)]*)\)\s*$/) || [])[1];
        if (/Core|Clamp|Mạch từ|Gông từ/i.test(a)) {
          const k = cfgKey(paren || '');
          param = 'r60'; cfg = /^CORE-CLAMP\+/.test(k) ? 'CORE' : /^CLAMP-CORE/.test(k) ? 'CLAMP' : k === 'CORE-CLAMP' ? 'CORE-CLAMP' : null;
        } else if (/^R60/i.test(a)) { param = 'r60'; cfg = cfgOf(a.replace(/^R60\s*(cuộn)?\s*/i, '')); }
        else if (/Kht|hấp thụ/i.test(a)) { param = 'kht'; cfg = MAIN; }
        else if (/\bPI\b|cực hóa/i.test(a)) { param = 'pi'; cfg = MAIN; }
        else if (/^Điện dung|Capacitance/i.test(a)) { param = 'c'; cfg = cfgOf(a.replace(/^Điện dung\s*(cuộn dây)?\s*/i, '')); }
        else if (/Tan\s*Delta|Tan\s*δ|tgδ/i.test(a)) { param = 'tgd'; cfg = cfgOf(a.replace(/^.*?(Tan\s*Delta|Tan\s*δ|tgδ)\s*/i, '')); }
        if (!param || !cfg) continue;
        F.ins[cfg] = F.ins[cfg] || {};
        F.ins[cfg][param] = {};
        mc.forEach(({ c, serial }) => { F.ins[cfg][param][serial] = param === 'tgd' ? pct(row[c]) : num(row[c]); });
        F.ins[cfg][param].limit = limC >= 0 ? row[limC] : null;
      }
    } else if (ins) {
      const h = insH;
      const mc = unitCols(ins.rows[h], F);
      for (let r = h + 1; r < ins.rows.length; r++) {
        const row = ins.rows[r];
        if (!row || !row[0]) continue;
        const a = String(row[0]), b = String(row[1] || '');
        let param, cfg;
        if (/R60\/R15|K_ht|hấp thụ/i.test(b)) param = 'kht';
        else if (/PI|R600/i.test(b)) param = 'pi';
        else if (/^Core/i.test(b)) { param = 'r60'; cfg = 'CORE'; }
        else if (/^Clamp/i.test(b)) { param = 'r60'; cfg = 'CLAMP'; }
        else if (/Capacitance|Điện dung/i.test(a)) param = 'c';
        else if (/Tan/i.test(a)) param = 'tgd';
        if (!param) continue;
        if (!cfg) {
          const src = param === 'kht' || param === 'pi' ? (/\(([^)]*[+-][^)]*)\)/.exec(a) || [])[1] : b.replace(/\((pF|%|MΩ)\)/, '');
          cfg = cfgKey(src || b);
        }
        F.ins[cfg] = F.ins[cfg] || {};
        F.ins[cfg][param] = {};
        mc.forEach(({ c, serial }) => { F.ins[cfg][param][serial] = param === 'tgd' ? pct(row[c]) : num(row[c]); });
        F.ins[cfg][param].limit = row[5];
      }
    }

    // --- Tổn hao & trở kháng (chỉ để xem)
    const ls = findSheet(wb, /Losses|Impedance/i);
    if (ls) F.losses = ls.rows;
    noLoadLevels(F, ls);

    // --- Sứ xuyên
    const bs = findSheet(wb, /Bushing|Sứ/i);
    if (bs) {
      const specH = bs.rows.findIndex(r => r && /Vị trí/i.test(String(r[0] || '')) && /Cấp điện áp/i.test(String(r[1] || '')));
      if (specH >= 0) {
        for (let r = specH + 1; r < bs.rows.length; r++) {
          const row = bs.rows[r];
          if (!row || !row[0] || /^[IVX]+\./.test(String(row[0]))) break;
          const term = String(row[0]).match(/^([\d.]+)/);
          F.bushingSpecs.push({ terminal: term ? term[1] : String(row[0]), label: String(row[0]), ur: row[1], ac: num(row[3]), li: num(row[4]), type: row[6] });
        }
      }
      // bảng thông số định mức theo chứng chỉ sứ: "Mã hiệu sứ (Type)" + "Serial No." (+ Um, Ir, LI, thử AC) — không phải bảng C1, tanδ
      const isRatingHead = r => r && r.some(c => /\(Type\)|^Type$/i.test(String(c || '').trim())) && r.some(c => /Serial No/i.test(String(c || '')));
      const h = bs.rows.findIndex(r => r && !isRatingHead(r) && r.some(c => /Serial sứ|Bushing Serial|Bushing SN|Mã hiệu sứ/i.test(String(c || ''))));
      if (h >= 0) {
        const head = bs.rows[h].map(x => String(x || ''));
        const col = re => head.findIndex(x => re.test(x));
        const c = {
          mba: col(/Serial MBA|Pha\s*\/\s*Máy/i), term: col(/Vị trí đầu sứ|Vị trí sứ/i), bs: col(/Serial sứ|Bushing Serial|Bushing SN|Mã hiệu sứ/i),
          c1np: col(/C1 Mảnh nhãn|Nameplate C1|C1 Nhãn/i), tdnp: col(/Tanδ Mảnh nhãn|Nameplate Tan|Tanδ Nhãn/i), c1: col(/C1 Đo|Measured C1/i),
          td: col(/Tanδ Đo|Measured Tan/i), t: col(/Nhiệt độ/i),
        };
        for (let r = h + 1; r < bs.rows.length; r++) {
          const row = bs.rows[r];
          // hết bảng: đề mục La Mã / đề mục đánh số ("3. THÔNG SỐ …") hoặc tới bảng thông số định mức
          if (row && row[0] && (/^[IVX]+\./.test(String(row[0])) || /^\d+\.\s+\S/.test(String(row[0])))) break;
          if (isRatingHead(row)) break;
          if (!row || !row[c.bs]) { if (row && row[0] && /Tiêu chuẩn/i.test(String(row[0]))) parseBushingCriteria(String(row[0]), F); continue; }
          // tanδ trong file lưu dạng thập phân (0,00336 = 0,336%) — quy về %
          const toPct = v => { const n = num(v); return n === null ? null : (n < 0.05 ? n * 100 : n); };
          const term = String(row[c.term] || '').match(/^([\d.]+)/);
          F.bushings.push({
            mba: F.order.find(sn => String(row[c.mba] || '').includes(sn)) || serialIn(row[c.mba]), terminal: term ? term[1] : String(row[c.term]), terminalLabel: String(row[c.term] || ''),
            serial: String(row[c.bs]).trim(), c1np: num(row[c.c1np]), tdnp: toPct(row[c.tdnp]), c1: num(row[c.c1]), td: toPct(row[c.td]), t: num(row[c.t]),
          });
        }
      }
      const rh = bs.rows.findIndex(isRatingHead);
      if (rh >= 0) {
        const head = bs.rows[rh].map(x => String(x || ''));
        const col = re => head.findIndex(x => re.test(x));
        const c = { mba: col(/Pha\s*\/\s*Máy|Serial MBA/i), term: col(/Vị trí/i), type: col(/\(Type\)|^Type$/i), sn: col(/Serial No/i),
          um: col(/\bUm\b/i), ir: col(/\bIr\b|Dòng/i), li: col(/\bLI\b|BIL|Xung sét/i), ac: col(/AC Withstand|Thử AC cuộn chính/i) };
        for (let r = rh + 1; r < bs.rows.length; r++) {
          const row = bs.rows[r];
          if (!row || !row.some(x => x !== null && x !== undefined && String(x).trim() !== '')) continue;
          if (row[0] && (/^[IVX]+\./.test(String(row[0])) || /^\d+\.\s+\S/.test(String(row[0])))) break;
          const sn = c.sn >= 0 ? String(row[c.sn] || '').trim() : '';
          if (!sn) continue;
          // vị trí "Cao áp (HV - 1.1)", "Trung tính (N - 2)", "1.1 (HV)" → 1.1 / 2
          const ts = String(row[c.term] || '');
          const tm = ts.match(/^\s*(\d+(?:\.\d+)?)\b/) || ts.match(/(\d+(?:\.\d+)?)\s*\)?\s*$/);
          F.bushingRatings.push({
            mba: F.order.find(x => String(row[c.mba] || '').includes(x)) || serialIn(row[c.mba]), terminal: tm ? tm[1] : ts.trim(), terminalLabel: ts.trim(),
            serial: sn, type: c.type >= 0 ? String(row[c.type] || '').trim() : '', um: c.um >= 0 ? num(row[c.um]) : null,
            ir: c.ir >= 0 ? num(row[c.ir]) : null, li: c.li >= 0 ? String(row[c.li] || '').trim() : '', ac: c.ac >= 0 ? String(row[c.ac] || '').trim() : '',
          });
        }
      }
      if (!F.bushingCriteria.c1) bs.rows.forEach(r => { if (r && r[0] && /Tiêu chuẩn đánh giá/i.test(String(r[0]))) parseBushingCriteria(String(r[0]), F); });
    }

    // --- Điều kiện thí nghiệm (nhiệt độ dầu theo hạng mục, độ ẩm DFR)
    const tc = findSheet(wb, /Conditions|FRA/i);
    if (tc) {
      const h = tc.rows.findIndex(r => r && r.some(c => /Nhiệt độ dầu Máy/i.test(String(c || ''))));
      if (h >= 0) {
        const mc = unitCols(tc.rows[h], F);
        for (let r = h + 1; r < tc.rows.length; r++) {
          const row = tc.rows[r];
          if (!row || !row[0]) continue;
          const label = String(row[0]);
          if (/^[IVX]+\./.test(label)) break;
          // Ngày thí nghiệm xuất xưởng: lấy ngày muộn nhất dạng dd/mm/yyyy trong cột ghi chú
          (String(row[6] || '').match(/\d{1,2}\/\d{1,2}\/\d{4}/g) || []).forEach(d => {
            const [dd, mm, yy] = d.split('/').map(Number);
            const iso = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
            if (!F.reportDate || iso > F.reportDate) F.reportDate = iso;
          });
          const key = /tỷ số/i.test(label) ? 'ratio' : /một chiều/i.test(label) ? 'dcr' : /cách điện|TanDelta/i.test(label) ? 'ins'
            : /không tải/i.test(label) ? 'noload' : /DFR/i.test(label) ? 'dfr' : null;
          if (!key) continue;
          mc.forEach(({ c, serial }) => {
            const s = String(row[c] || '');
            F.conditions[serial] = F.conditions[serial] || {};
            F.conditions[serial][key] = num(s);
            const mo = s.match(/Moisture\s*([\d.]+)\s*%/i);
            if (mo) F.conditions[serial].moisture = parseFloat(mo[1]);
          });
        }
      }
    }

    // --- Biến dòng chân sứ (BCT)
    const bct = findSheet(wb, /BCT|Biến dòng/i);
    if (bct) {
      const h = bct.rows.findIndex(r => r && /Pha\s*\/\s*Máy/i.test(String(r[0] || '')));
      for (let r = h + 1; h >= 0 && r < bct.rows.length; r++) {
        const row = bct.rows[r];
        if (!row || !row[0] || !row[3]) continue;
        const m = String(row[0]).match(/([A-Z]\d{5,})/);
        const ratio = String(row[4] || '').split('/').map(Number);
        F.bct.push({
          mba: F.order.find(sn => String(row[0]).includes(sn)) || (m ? m[1] : String(row[0])), position: row[1], ct: String(row[2] || '').replace(/\D/g, ''), terminal: norm(row[3]),
          terminalLabel: row[3], ratioText: row[4], ratio: ratio.length === 2 && ratio[1] ? ratio[0] / ratio[1] : null,
          r75: num(row[5]), err: num(row[6]), polarity: row[7],
        });
      }
    }

    if (F.order.length && !Object.keys(F.conditions).length) F.warnings.push('File không có bảng điều kiện thí nghiệm (nhiệt độ dầu theo hạng mục, độ ẩm DFR): so sánh cần nhiệt độ hoặc độ ẩm xuất xưởng sẽ thiếu tham chiếu.');
    if (F.order.length && !F.bushingSpecs.length) F.warnings.push('File không có thông số chịu đựng của sứ (AC, LI): mục thử AC sứ không có giá trị tham chiếu.');
    if (!F.order.length) F.warnings.push('Không xác định được số chế tạo các máy trong file xuất xưởng.');
    return F;
  }

  // ---------- MBA 3 pha chung một vỏ (Test Report "… (3 PHA)": một số chế tạo, số liệu theo cột Pha A / B / C) ----------
  // Số liệu chung của máy (P0, cách điện, tgδ cuộn dây, nhiệt độ, độ ẩm) lưu theo số chế tạo; số liệu riêng từng pha
  // (tỷ số, R một chiều, sứ) theo khóa "số chế tạo#A"; BCT theo "số chế tạo#HV:A" (cùng pha có BCT ở cả phía cao, trung áp).
  // Tra bằng api.phaseKey(số chế tạo, pha, phía) — máy 1 pha trả lại số chế tạo nên đường cũ không đổi.
  const PH3 = ['A', 'B', 'C'];
  const pkey = (sn, ph, side) => `${sn}#${side ? `${String(side).toUpperCase()}:` : ''}${String(ph).toUpperCase()}`;
  function serial3P(wb) {
    for (const n of wb.SheetNames.slice(0, 3)) {
      const rows = rowsOf(wb.Sheets[n]);
      for (const r of rows) for (const c of (r || [])) {
        const m = String(c || '').match(/Serial\s*(?:No|Number)?\.?\s*[:：]\s*([A-Z0-9][A-Z0-9-]{3,})/i);
        if (m) return m[1];
      }
      const row = rows.find(r => r && /Mã số chế tạo|Serial Number/i.test(String(r[0] || '')));
      const v = row && row.slice(1).map(x => String(x || '').trim()).find(x => /^[A-Z]{0,3}\d{4,}[A-Z0-9-]*$/i.test(x));
      if (v) return v;
    }
    return null;
  }
  // "HV/MV ~ LV, Ground" → "HV+MV+N-LV+TANK" (cùng khóa sơ đồ của biểu mẫu); cuộn cao, trung tự ngẫu luôn kèm trung tính N
  function cfg3P(text) {
    const parts = String(text || '').split('~');
    if (parts.length !== 2) return null;
    const side = t => {
      const out = [];
      if (/HV/i.test(t)) out.push('HV');
      if (/MV/i.test(t)) out.push('MV');
      if (out.length) out.push('N');
      if (/LV/i.test(t)) out.push('LV');
      if (/Ground|Tank|Earth|\bG\b|\bE\b/i.test(t)) out.push('TANK');
      return out.join('+');
    };
    const a = side(parts[0]), b = side(parts[1]);
    return a && b ? `${a}-${b}` : null;
  }
  const headIdx = (head, re, from = 0) => head.findIndex((x, i) => i >= from && re.test(String(x || '')));
  function parse3P(wb, F, sn) {
    F.threePhase = true;
    F.units[sn] = { serial: sn, machine: 1, phase: '', threePhase: true, phases: PH3.slice() };
    PH3.forEach(ph => { F.units[pkey(sn, ph)] = { serial: sn, phase: ph, parent: sn, pseudo: true }; });
    F.order.push(sn); F.machines['1'] = sn;
    const cond = F.conditions[sn] = {};
    const condPh = (key, val) => { if (val == null) return; cond[key] = val; PH3.forEach(ph => { (F.conditions[pkey(sn, ph)] = F.conditions[pkey(sn, ph)] || {})[key] = val; }); };

    // --- Tổng hợp: STT | Hạng mục | Đơn vị | Bảo đảm | Thực đo | Tiêu chuẩn | Kết luận
    const ov = findSheet(wb, /overview|tổng/i);
    if (ov) {
      ov.rows.forEach(r => { const m = String(r && r[0] || '').match(/Nhà sản xuất\s*[:：]\s*([^|]+)/i); if (m && !F.specs.manufacturer) F.specs.manufacturer = m[1].trim(); });
      const h = ov.rows.findIndex(r => r && r.some(c => /Thực đo|Measured/i.test(String(c || ''))));
      if (h >= 0) {
        const head = ov.rows[h];
        const lc = Math.max(0, headIdx(head, /Hạng mục/i)), uc = headIdx(head, /Đơn vị|Unit/i), gc = headIdx(head, /bảo đảm|Guarant/i), mc = headIdx(head, /Thực đo|Measured/i);
        for (let r = h + 1; r < ov.rows.length; r++) {
          const row = ov.rows[r];
          if (!row || !row[lc]) continue;
          F.overview.push({ label: String(row[lc]), unit: uc >= 0 ? row[uc] : null, guarantee: gc >= 0 ? row[gc] : null, vals: { [sn]: row[mc] } });
        }
        const nl = F.overview.find(o => /Tổn hao không tải/i.test(o.label));
        if (nl) F.units[sn].noLoadLoss = num(nl.vals[sn]);
      }
    }

    // --- Thông số: cột HV / MV / LV; nhóm "Dung lượng…", "Dòng điện định mức" có dòng con theo chế độ làm mát → lấy dòng cuối (lớn nhất)
    const sp = findSheet(wb, /spec|nameplate/i);
    if (sp) {
      let group = null;
      sp.rows.forEach(r => {
        if (!r || !r[0]) return;
        const label = String(r[0]), sub = /^\s*-/.test(label);
        const rec = { label: label.trim(), unit: r[1], HV: r[2], MV: r[3], LV: r[4], note: r[5] };
        const has = [r[2], r[3], r[4]].some(x => x !== null && x !== undefined && String(x).trim() !== '');
        if (!sub) group = null;
        if (/^Kiểu máy/i.test(label)) F.specs.type = r[2];
        else if (/Dung lượng/i.test(label)) { if (has) F.specs.power = rec; else group = 'power'; }
        else if (/Dòng điện định mức/i.test(label)) { if (has) F.specs.current = rec; else group = 'current'; }
        else if (/Dải điều chỉnh|Tapping range/i.test(label)) F.specs.tapRange = rec;
        else if (/Điện áp định mức/i.test(label)) F.specs.voltage = rec;
        else if (/Tổ đấu dây/i.test(label)) F.specs.vector = r[2];
        else if (/OLTC|điều áp dưới tải/i.test(label)) F.specs.oltc = r[2];
        else if (/Mức cách điện/i.test(label)) group = 'insLevel';
        else if (/Mã số chế tạo|Serial Number/i.test(label)) { const j = String(r[5] || '').match(/Job\s*No\s*[:：]\s*([^|]+)/i); if (j) F.units[sn].jobNo = j[1].trim(); }
        if (sub && has && (group === 'power' || group === 'current')) {
          F.specs[group] = Object.assign(rec, { label: `${group === 'power' ? 'Dung lượng định mức' : 'Dòng điện định mức'} (${rec.label.replace(/^\s*-\s*/, '')})` });
        }
        if (sub && has && group === 'insLevel' && /AC|tần số công nghiệp/i.test(label)) F.specs.insLevel = rec;
      });
    }

    // --- Tỷ số biến: ba bảng (1. HV-MV theo nấc, 2. HV-LV theo nấc, 3. MV-LV), mỗi pha cột "Thực đo" + "Sai số (%)"; điện áp ghi V ("247500/√3")
    const vr = findSheet(wb, /ratio/i);
    if (vr) {
      let sec = '', head = null;
      F.ratio.hl = [];
      const kv = (x, unitV) => { const n = num(x); return n === null ? null : (unitV || n > 2000 ? n / 1000 : n); };
      vr.rows.forEach(r => {
        if (!r || r[0] === null || r[0] === undefined) return;
        const a = String(r[0]), only = r.slice(1).every(x => x === null || x === undefined || String(x).trim() === '');
        if (only) {
          if (/HV\s*-\s*MV|CAO ÁP\s*-\s*TRUNG/i.test(a)) { sec = 'hm'; head = null; }
          else if (/HV\s*-\s*LV|CAO ÁP\s*-\s*HẠ/i.test(a)) { sec = 'hl'; head = null; }
          else if (/MV\s*-\s*LV|TRUNG ÁP\s*-\s*HẠ/i.test(a)) { sec = 'ml'; head = null; }
          else if (/tổ đấu dây.*(ĐẠT|Đạt)|->\s*ĐẠT/i.test(a)) F.ratio.polarity[sn] = 'Đạt';
          return;
        }
        if (/Nấc|Cuộn dây/i.test(a) && r.some(c => /Sai số/i.test(String(c || '')))) { head = r.map(x => String(x || '')); return; }
        if (!head || !sec) return;
        const unitV = (i) => /\(V\)/.test(head[i] || '');
        const err = {}, meas = {};
        head.forEach((t, i) => {
          const m = t.match(/^Pha\s*([ABC])/i);
          if (!m || /Sai số/i.test(t)) return;
          const k = pkey(sn, m[1]);
          meas[k] = num(r[i]);
          if (/Sai số/i.test(head[i + 1] || '')) err[k] = num(r[i + 1]);
        });
        const tap = a.trim().replace(/^Tap\s*/i, '').toUpperCase();
        if (sec === 'hm' && /^\d+[A-Z]?$/.test(tap)) F.ratio.taps.push({ tap, hvKV: kv(r[1], unitV(1)), mvKV: kv(r[2], unitV(2)), nominal: num(r[3]), err, meas, limit: null });
        else if (sec === 'hl' && /^\d+[A-Z]?$/.test(tap)) F.ratio.hl.push({ tap, hvKV: kv(r[1], unitV(1)), lvKV: kv(r[2], unitV(2)), nominal: num(r[3]), err, meas });
        else if (sec === 'ml') F.ratio.mvlv = { mvKV: kv(r[1], unitV(1)), lvKV: kv(r[2], unitV(2)), nominal: num(r[3]), err, meas };
      });
      // điện áp hạ áp cho tỷ số HV:LV khi không có bảng MV-LV
      if (!F.ratio.mvlv && F.ratio.hl.length) F.ratio.mvlv = { mvKV: null, lvKV: F.ratio.hl[0].lvKV, nominal: null, err: {} };
    } else F.warnings.push('Không có sheet tỷ số biến.');

    // --- Điện trở một chiều: Cuộn dây | Vị trí nấc | Pha A | Pha B | Pha C (Ω, ở nhiệt độ thực tế); quy đổi 75 °C theo công thức ghi đầu sheet
    const dr = findSheet(wb, /DC Resist/i);
    if (dr) {
      const h = dr.rows.findIndex(r => r && r.filter(c => /Pha\s*[ABC]\b/i.test(String(c || ''))).length >= 2);
      const head = (dr.rows[h] || []).map(x => String(x || ''));
      const title = dr.rows.slice(0, Math.max(0, h)).map(r => (r || []).join(' ')).join(' ');
      const tm = title.match(/(?:thực tế|thực đo|đo)\s*[:：]?\s*([\d.,]+)\s*°C/i), tMeas = tm ? num(tm[1]) : null;
      const rm = title.match(/quy đổi\s*(\d+)\s*°C/i), km = title.match(/\(\s*(2[23]5)\s*\+\s*\d+/);
      if (rm) F.dcr.refT = +rm[1];
      const K = km ? +km[1] : 235;
      // hằng số vật liệu và cờ "R75 do app tính từ số đo" — nhập bổ sung nhiệt độ đo (Factory.withTemps) thì tính lại
      F.dcr.k = K; F.dcr.fromMeas = true;
      condPh('dcr', tMeas);
      const cols = PH3.map(ph => headIdx(head, new RegExp(`^Pha\\s*${ph}\\b`, 'i')));
      const tapC = head.findIndex((x, i) => i > 0 && /nấc|^Tap/i.test(x));
      for (let r = h + 1; h >= 0 && r < dr.rows.length; r++) {
        const row = dr.rows[r];
        if (!row || !row[0]) continue;
        const label = String(row[0]);
        const w = /SER/i.test(label) ? 'SER' : /COM/i.test(label) ? 'COM' : /\bLV\b|Hạ/i.test(label) ? 'LV' : null;
        if (!w) continue;
        const tc = tapC >= 0 ? String(row[tapC] ?? '').trim().replace(/^Tap\s*/i, '') : '';
        const tap = /^\d+[A-Z]?$/i.test(tc) ? tc.toUpperCase() : null;
        const rec = { winding: w, tap, label: tap ? `${label} - Tap ${tap}` : label, meas: {}, r75: {} };
        PH3.forEach((ph, i) => {
          const v = cols[i] >= 0 ? num(row[cols[i]]) : null;
          if (v === null) return;
          const k = pkey(sn, ph);
          rec.meas[k] = v;
          rec.r75[k] = tMeas !== null ? +(v * (K + F.dcr.refT) / (K + tMeas)).toFixed(6) : null;
        });
        F.dcr.rows.push(rec);
      }
      if (h < 0) F.warnings.push('Sheet điện trở một chiều: không nhận được cột Pha A / B / C.');
      if (tMeas === null) F.warnings.push('Sheet điện trở một chiều: không đọc được nhiệt độ đo — chưa quy đổi được về 75 °C.');
    } else F.warnings.push('Không có sheet điện trở một chiều.');

    // --- Cách điện, tgδ cuộn dây: bảng tgδ ("Mạch đo") cho thứ tự sơ đồ; bảng R15…R600 không có tiêu đề cột → các cột theo đúng thứ tự đó
    const ins = findSheet(wb, /Insulation|TanDelta/i);
    if (ins) {
      const tl = ins.rows.slice(0, 3).map(r => (r || []).join(' ')).join(' ');
      const tIR = tl.match(/cách điện[^:：]*[:：]\s*([\d.,]+)\s*°C/i);
      if (tIR) condPh('ins', num(tIR[1]));
      const put = (cfg, p, v) => { if (!cfg || v === null || v === undefined) return; const g = F.ins[cfg] = F.ins[cfg] || {}; (g[p] = g[p] || {})[sn] = v; };
      const cfgs = [];
      const tdH = ins.rows.findIndex(r => r && /Mạch đo|Sơ đồ đo|Connection/i.test(String(r[0] || '')));
      if (tdH >= 0) {
        const head = ins.rows[tdH], tdC = headIdx(head, /Tan|tgδ/i), cC = headIdx(head, /Điện dung|pF/i), tC = headIdx(head, /Nhiệt độ/i, 1);
        for (let r = tdH + 1; r < ins.rows.length; r++) {
          const row = ins.rows[r];
          if (!row || !row[0] || /^\d+\.\s/.test(String(row[0]))) break;
          const cfg = cfg3P(row[0]);
          cfgs.push(cfg);
          put(cfg, 'tgd', pct(row[tdC]));
          put(cfg, 'c', num(row[cC]));
          // tgδ đo ở nhiệt độ khác điện trở cách điện (cột "Nhiệt độ dầu" của bảng tgδ)
          if (tC >= 0 && num(row[tC]) !== null && cond.tgd === undefined) condPh('tgd', num(row[tC]));
        }
      }
      // dòng số đo (có số ở các cột sau) — bỏ dòng ghi chú tiêu chuẩn như "Tiêu chuẩn: R60 > 600 MΩ"
      const rRow = re => ins.rows.find(r => r && re.test(String(r[0] || '')) && r.slice(1).some(x => typeof x === 'number'));
      const r15 = rRow(/R15|15\s*giây/i), r60 = rRow(/R60|^1\s*phút/i), r600 = rRow(/R600|^10\s*phút/i);
      // bảng R15…R600 có tiêu đề cột là sơ đồ đo ("HV/MV ~ LV, G") → theo tiêu đề; không có → theo thứ tự bảng tgδ
      const irH = ins.rows.findIndex(r => r && r.filter((c, i) => i > 0 && cfg3P(c)).length >= 2 && !/Mạch đo|Sơ đồ đo|Connection/i.test(String(r[0] || '')));
      const colCfg = irH >= 0 ? ins.rows[irH].map((c, i) => ({ cfg: i > 0 ? cfg3P(c) : null, i })).filter(x => x.cfg)
        : cfgs.map((cfg, i) => ({ cfg, i: i + 1 }));
      if (irH >= 0 && r60 && cond.ins === undefined) {
        const tC = headIdx(ins.rows[irH], /Nhiệt độ/i, 1);
        if (tC >= 0 && num(r60[tC]) !== null) condPh('ins', num(r60[tC]));
      }
      colCfg.forEach(({ cfg, i }) => {
        const v15 = r15 ? num(r15[i]) : null, v60 = r60 ? num(r60[i]) : null, v600 = r600 ? num(r600[i]) : null;
        put(cfg, 'r60', v60);
        if (v15 && v60) put(cfg, 'kht', +(v60 / v15).toFixed(2));
        if (v60 && v600) put(cfg, 'pi', +(v600 / v60).toFixed(2));
      });
      if (r60 && !colCfg.length) F.warnings.push('Sheet cách điện: không xác định được sơ đồ đo của các cột R15…R600 (không có tiêu đề sơ đồ đo, không có bảng tgδ cuộn dây).');
      const coreH = ins.rows.findIndex(r => r && r.some((c, i) => /Giá trị đo/i.test(String(c || '')) || (i > 0 && /^Điện trở cách điện/i.test(String(c || '')))));
      if (coreH >= 0) {
        const vc = headIdx(ins.rows[coreH], /Giá trị đo|^Điện trở cách điện/i, 1);
        ins.rows.slice(coreH + 1).forEach(row => {
          const a = String(row && row[0] || '');
          if (/Core|Mạch từ/i.test(a)) put('CORE', 'r60', num(row[vc]));
          else if (/Clamp|Gông từ/i.test(a)) put('CLAMP', 'r60', num(row[vc]));
        });
      }
    }

    // --- Tổn hao, trở kháng (bảng ngắn mạch đọc ở api.shortCircuitFor) và không tải theo mức điện áp
    const ls = findSheet(wb, /Losses|Impedance/i);
    if (ls) {
      F.losses = ls.rows;
      const h = ls.rows.findIndex(r => r && r.some(c => /Điện áp RMS|RMS/i.test(String(c || ''))) && r.some(c => /Tổn hao/i.test(String(c || ''))));
      if (h >= 0) {
        const head = ls.rows[h], pc = headIdx(head, /hiệu chỉnh|P0/i), ic = headIdx(head, /I0\s*\(%\)/i), ac = headIdx(head, /Dòng TB/i);
        const list = F.units[sn].noLoad = F.units[sn].noLoad || [];
        for (let r = h + 1; r < ls.rows.length; r++) {
          const row = ls.rows[r];
          if (!row || !row[0] || /^\d+\.\s/.test(String(row[0]))) break;
          const lv = levelOf(row[0]);
          if (lv.pu == null && lv.kv == null) continue;
          const e = Object.assign({}, lv, { p0: pc >= 0 ? num(row[pc]) : null, i0: ic >= 0 ? num(row[ic]) : null, i0A: ac >= 0 ? num(row[ac]) : null });
          Object.keys(e).forEach(k => { if (e[k] === null || e[k] === undefined) delete e[k]; });
          list.push(e);
        }
      }
    }
    noLoadLevels(F, null);

    // --- Sứ xuyên: Vị trí sứ | Pha | Type | Nhà sản xuất | Số chế tạo | Um | C1 nhãn | C1 đo | Sai số | Tanδ đo
    const bs = findSheet(wb, /Bushing|Sứ/i);
    if (bs) {
      const tl = bs.rows.slice(0, 3).map(r => (r || []).join(' ')).join(' ');
      const tB = num((tl.match(/(?:nhiệt độ dầu|dầu khi đo)\s*[:：]?\s*([\d.,]+)\s*°C/i) || [])[1]);
      const crit = bs.rows.map(r => String(r && r[0] || '')).find(t => /Tiêu chuẩn/i.test(t));
      if (crit) parseBushingCriteria(crit.slice(crit.search(/Tiêu chuẩn/i)), F);
      const termOf = (pos, ph) => (/Neutral|Trung tính/i.test(pos) || /^N$/i.test(ph) ? '2' : /HV|Cao/i.test(pos) ? '1.1' : /MV|Trung/i.test(pos) ? '2.1' : /LV|Hạ/i.test(pos) ? '3.1' : '');
      const h = bs.rows.findIndex(r => r && r.some(c => /C1\s*(thực\s*)?đo/i.test(String(c || ''))) && r.some(c => /^Pha$/i.test(String(c || '').trim())));
      if (h >= 0) {
        const head = bs.rows[h];
        const c = { pos: headIdx(head, /Vị trí/i), ph: headIdx(head, /^Pha$/i), type: headIdx(head, /Type|chủng loại/i), mf: headIdx(head, /Nhà sản xuất|Manufact/i),
          sn: headIdx(head, /Số chế tạo|Serial|S\/N|sê-ri/i), um: headIdx(head, /\bUm\b/i), c1np: headIdx(head, /C1\s*nhãn/i), c1: headIdx(head, /C1\s*(thực\s*)?đo/i),
          td: headIdx(head, /Tan\S*\s*đo/i) >= 0 ? headIdx(head, /Tan\S*\s*đo/i) : headIdx(head, /Tan\S*|tgδ/i) };
        for (let r = h + 1; r < bs.rows.length; r++) {
          const row = bs.rows[r];
          if (!row || !row[0] || /^\d+\.\s/.test(String(row[0]))) break;
          const pos = String(row[c.pos] || ''), phRaw = String(row[c.ph] || '').trim(), serial = String(row[c.sn] || '').trim();
          if (!serial) continue;
          const PH = phRaw.charAt(0).toUpperCase(), term = termOf(pos, phRaw);
          const toPct = v => { const n = num(v); return n === null ? null : (n < 0.05 ? n * 100 : n); };
          F.bushings.push({ mba: pkey(sn, PH), terminal: term, terminalLabel: `${pos} ${phRaw}`.trim(), phase: PH, serial,
            c1np: num(row[c.c1np]), tdnp: null, c1: num(row[c.c1]), td: toPct(row[c.td]), t: tB });
          F.bushingRatings.push({ mba: pkey(sn, PH), terminal: term, terminalLabel: `${pos} ${phRaw}`.trim(), serial,
            type: c.type >= 0 ? String(row[c.type] || '').trim() : '', manuf: c.mf >= 0 ? String(row[c.mf] || '').trim() : '',
            um: c.um >= 0 ? num(row[c.um]) : null, ir: null, li: '', ac: '' });
        }
      }
      // thông số chịu đựng theo chứng chỉ: Cấp điện áp | Chủng loại | Um | Ir | Thử AC | Xung sét LI
      const sh = bs.rows.findIndex(r => r && /Cấp điện áp/i.test(String(r[0] || '')));
      if (sh >= 0) {
        const head = bs.rows[sh];
        const c = { type: headIdx(head, /Chủng loại|Type/i), um: headIdx(head, /\bUm\b/i), ir: headIdx(head, /\bIr\b|Dòng/i), ac: headIdx(head, /AC/i), li: headIdx(head, /\bLI\b|BIL|Xung sét/i) };
        for (let r = sh + 1; r < bs.rows.length; r++) {
          const row = bs.rows[r];
          if (!row || !row[0] || /^\d+\.\s/.test(String(row[0]))) break;
          const label = String(row[0]), type = String(row[c.type] || '').trim();
          const term = /Trung tính|Neutral/i.test(label) ? '2' : /Cao/i.test(label) ? '1.1' : /Trung/i.test(label) ? '2.1' : /Hạ/i.test(label) ? '3.1' : '';
          F.bushingSpecs.push({ terminal: term, label, ur: row[c.um], ac: num(row[c.ac]), li: num(row[c.li]), type });
          F.bushingRatings.filter(b => b.type === type).forEach(b => { if (b.ir == null) b.ir = num(row[c.ir]); b.li = String(row[c.li] || '').trim(); b.ac = String(row[c.ac] || '').trim(); });
        }
      }
    }

    // --- Độ ẩm cách điện (DFR / FDS)
    const tc = findSheet(wb, /Conditions|FRA/i);
    if (tc) {
      const all = tc.rows.map(r => (r || []).join(' ')).join(' ');
      const mo = all.match(/Độ ẩm giấy\s*[:：]?\s*([\d.,]+)\s*%/i) || all.match(/Moisture[^\d]{0,20}([\d.,]+)\s*%/i);
      if (mo) cond.moisture = num(mo[1]);
    }

    // --- Biến dòng chân sứ: Vị trí sứ / Pha | Số hiệu CT | Ký hiệu đầu ra ("A1S1 - A1S2") | Tỷ số định mức | Điện trở DC 75°C | Tỷ số thực đo | Cực tính
    const bct = findSheet(wb, /BCT|Biến dòng/i);
    if (bct) {
      const h = bct.rows.findIndex(r => r && r.some(c => /Ký hiệu đầu ra|Terminal/i.test(String(c || ''))));
      const head = bct.rows[h] || [];
      const c = { ct: headIdx(head, /Số hiệu CT|^CT/i), term: headIdx(head, /Ký hiệu đầu ra|Terminal/i), nom: headIdx(head, /Tỷ số định mức/i),
        r75: headIdx(head, /Điện trở/i), meas: headIdx(head, /Tỷ số thực đo/i), pol: headIdx(head, /Cực tính/i) };
      for (let r = h + 1; h >= 0 && r < bct.rows.length; r++) {
        const row = bct.rows[r];
        if (!row || !row[0] || !row[c.term]) continue;
        const pos = String(row[0]);
        const side = /\bHV\b|Cao/i.test(pos) ? 'HV' : /\bLV\b|Hạ/i.test(pos) ? 'LV' : 'MV';
        const phRaw = (pos.match(/Pha\s*([A-Za-z]+)/i) || [])[1] || (/Trung tính|\bN\b/i.test(pos) ? 'N' : '');
        const PH = phRaw.charAt(0).toUpperCase();
        // bỏ tên pha trước số hiệu đầu ra: "A1S1" → "1S1", "Am2S1" → "2S1", "AS1" → "S1"
        const termLabel = String(row[c.term]).split(/\s*[-–]\s*/).map(x => x.trim().replace(/^(?:[ABCN]m?|[abc])(?=\d|S)/, '')).join('-');
        const ratio = String(row[c.nom] || '').split('/').map(Number), meas = String(row[c.meas] || '').split('/').map(Number);
        const nom = ratio.length === 2 && ratio[1] ? ratio[0] / ratio[1] : null, mr = meas.length === 2 && meas[1] ? meas[0] / meas[1] : null;
        // BCT trung tính N nằm ở biểu mẫu phía trung áp
        F.bct.push({ mba: pkey(sn, PH, PH === 'N' ? 'MV' : side), position: pos, side, phase: PH,
          ct: String(row[c.ct] || '').replace(/\D/g, ''), terminal: norm(termLabel), terminalLabel: termLabel, ratioText: String(row[c.nom] || ''), ratio: nom,
          r75: num(row[c.r75]), err: nom && mr ? +((mr / nom - 1) * 100).toFixed(3) : null, polarity: c.pol >= 0 ? row[c.pol] : '' });
      }
    }

    if (!F.reportDate) F.warnings.push('File không ghi ngày thí nghiệm xuất xưởng — nhập tay khi lưu vào CSDL.');
    return F;
  }

  // Mức điện áp ghi trong nhãn: "(100% Ur)", "(90 % Un)", "(10 kV)", "(380 V)". Không ghi → null.
  // MBA 3 pha đo ở điện áp thấp theo cặp pha: "nguồn ab", "(BC)" → pair 'ab' | 'bc' | 'ca'; cuộn đặt nguồn: hạ áp → 'lv', cao / trung áp → 'hv'.
  function levelOf(label) {
    const s = String(label || '').replace(/,/g, '.');
    const pu = s.match(/(\d+(?:\.\d+)?)\s*%\s*U/i);
    const kv = s.match(/(?:^|[\s(@=])(\d+(?:\.\d+)?)\s*(kV|V)(?![A-Za-z])/);
    const out = { pu: pu ? +pu[1] : null, kv: kv ? +kv[1] / (kv[2] === 'V' ? 1000 : 1) : null };
    const pr = s.match(/(?:^|[^A-Za-zÀ-ỹ])(ab|bc|ca|ac)(?![A-Za-zÀ-ỹ])/i);
    if (pr) out.pair = pr[1].toLowerCase() === 'ac' ? 'ca' : pr[1].toLowerCase();
    if (/hạ\s*áp|\bLV\b/i.test(s)) out.side = 'lv'; else if (/cao\s*áp|trung\s*áp|\b[HM]V\b/i.test(s)) out.side = 'hv';
    return out;
  }
  // Giá trị không tải: P → kW, I0 → % hoặc A theo đơn vị trong ô / cột đơn vị
  function nlValue(v, unitHint, kind) {
    const n = num(v);
    if (n === null) return null;
    const u = (typeof v === 'string' && /[a-z%]/i.test(v) ? v : String(unitHint || '')).replace(/\s/g, '');
    if (kind === 'p') return /(^|[^k])W/.test(u) && !/kW/i.test(u) ? { p0: n / 1000 } : { p0: n };
    if (/mA/.test(u)) return { i0A: n / 1000 };
    if (/A/.test(u) && !/%/.test(u)) return { i0A: n };
    return { i0: n };
  }
  // Tổn hao / dòng không tải xuất xưởng theo từng mức điện áp đo → F.units[s].noLoad = [{ pu, kv, p0 (kW), i0 (%), i0A (A) }].
  // Nguồn: bảng tổng quan (không ghi mức → 100 % Ur) và sheet tổn hao (nhãn ghi mức). Dùng để so lần đo hiện trường cùng mức điện áp.
  function noLoadLevels(F, ls) {
    const add = (s, lv, val) => {
      const u = F.units[s];
      if (!u || !val) return;
      const list = u.noLoad = u.noLoad || [];
      const same = x => (lv.kv != null ? x.kv === lv.kv : x.kv == null && x.pu === lv.pu) && x.pair === lv.pair && x.side === lv.side;
      let e = list.find(same);
      if (!e) { e = Object.assign({}, lv); list.push(e); }
      Object.keys(val).forEach(k => { if (e[k] == null) e[k] = val[k]; });
    };
    const kindOf = label => (/kh[ôo]ng\s*t[ảa]i|no.?load/i.test(label) && !/ngắn mạch|mức\s*ồn|độ\s*ồn|noise|sound/i.test(label)
      ? (/tổn hao|loss|\bP0\b|\bPo\b/i.test(label) ? 'p' : /dòng|current|\bI0\b|\bIo\b/i.test(label) ? 'i' : null) : null);
    if (ls) {
      const h = ls.rows.findIndex(r => r && unitCols(r, F, /Đánh giá|Bảo đảm|Guarantee/i).length);
      const mc = h >= 0 ? unitCols(ls.rows[h], F, /Đánh giá|Bảo đảm|Guarantee/i) : [];
      for (let r = h + 1; h >= 0 && r < ls.rows.length; r++) {
        const row = ls.rows[r];
        const label = String(row && row[0] || ''), kind = kindOf(label);
        if (!kind) continue;
        const lv = levelOf(label);
        if (lv.pu == null && lv.kv == null) lv.pu = 100;
        mc.forEach(({ c, serial }) => add(serial, lv, nlValue(row[c], null, kind)));
      }
    }
    F.overview.forEach(o => {
      const kind = kindOf(o.label);
      if (!kind) return;
      const lv = levelOf(o.label);
      if (lv.pu == null && lv.kv == null) lv.pu = 100;
      Object.entries(o.vals).forEach(([s, v]) => add(s, lv, nlValue(v, o.unit, kind)));
    });
  }

  function parseBushingCriteria(text, F) {
    const c1 = text.match(/C1[^±]*±\s*([\d.,]+)\s*%/i);
    const td = text.match(/Tan\S*\s*≤\s*([\d.,]+)\s*%/i);
    if (c1) F.bushingCriteria.c1 = parseFloat(c1[1].replace(',', '.'));
    if (td) F.bushingCriteria.tgd = parseFloat(td[1].replace(',', '.'));
    F.bushingCriteria.text = text.trim();
  }

  // ---------- API tra cứu ----------
  // Sơ đồ đo hai cực không nối vỏ (UST): "HV/MV ~ LV" của test report = "Hạ ~ Cao, Trung" của biểu mẫu (cùng khoảng cách điện
  // giữa cuộn cao-trung và cuộn hạ, vỏ nối bảo vệ) → một khóa chung 'LV-HV+MV' như mã lưu CSDL của hàng biểu mẫu (to-rows IR_CFG r3)
  const INS_ALIAS = { 'HV+MV+N-LV': 'LV-HV+MV', 'HV+MV-LV': 'LV-HV+MV', 'LV-HV+MV+N': 'LV-HV+MV' };
  function canonIns(ins) {
    Object.keys(INS_ALIAS).forEach(a => {
      if (!ins[a]) return;
      const c = INS_ALIAS[a], dst = ins[c] = ins[c] || {};
      Object.entries(ins[a]).forEach(([p, vals]) => { dst[p] = Object.assign({}, vals, dst[p] || {}); });
      delete ins[a];
    });
    return ins;
  }
  function api(F) {
    if (F.ins) canonIns(F.ins);
    const tapKey = t => String(t || '').trim().toUpperCase();
    const pairKey = value => {
      const s = String(value || '').toUpperCase().replace(/[–—−]/g, '-').replace(/\s+/g, ' ');
      if (/HV\s*-\s*MV|CAO\s*[-–]\s*TRUNG|\bC\s*-\s*T\b/.test(s)) return 'HV-MV';
      if (/HV\s*-\s*LV|CAO\s*[-–]\s*HẠ|CAO\s*[-–]\s*HA|\bC\s*-\s*H\b/.test(s)) return 'HV-LV';
      if (/MV\s*-\s*LV|TRUNG\s*[-–]\s*HẠ|TRUNG\s*[-–]\s*HA|\bT\s*-\s*H\b/.test(s)) return 'MV-LV';
      return null;
    };
    function shortCircuitFor(serial) {
      const sn = String(serial || '').trim();
      if (!sn || !F.losses.length) return [];
      const headerAt = F.losses.findIndex(r => r && r.some(c => /Cặp cuộn dây|Winding Pair/i.test(String(c || ''))));
      if (headerAt < 0) return [];
      const head = F.losses[headerAt].map(x => String(x || ''));
      const snKey = norm(sn), directCol = head.findIndex(x => norm(x).includes(snKey));
      const unit = F.units[sn], machine = unit && unit.machine || F.order.indexOf(sn) + 1;
      const machineCol = kind => head.findIndex(x => new RegExp(`(?:Máy|Machine)\\s*${machine}\\b`, 'i').test(x) && new RegExp(kind, 'i').test(x));
      const lossCol = machineCol('Loss|Tổn hao|\\bPk\\b'), ukCol = machineCol('%IZ|Uk|Impedance');
      // cột giá trị bảo đảm của NSX (vd "13.65 ± 5%"): chỉ để hiển thị dung sai chế tạo, không dùng làm ngưỡng Điều 35
      const guarCol = head.findIndex(x => /bảo\s*đảm|guarantee/i.test(x));
      const byKey = new Map();
      const get = (row, pair, tap) => {
        const key = `${pair}|${tap}`;
        if (!byKey.has(key)) byKey.set(key, { pair, tap, serial: sn, phase: unit && unit.phase || '', pkKw: null, ukPct: null, pkTempC: null });
        return byKey.get(key);
      };
      for (let i = headerAt + 1; i < F.losses.length; i++) {
        const row = F.losses[i];
        if (!row) continue;
        const label = String(row[0] || ''), pair = pairKey(label);
        if (!pair) continue;
        const tap = tapKey(String(row[1] || '-').replace(/^Tap\\s*/i, '')) || '-';
        const entry = get(row, pair, tap);
        if (lossCol >= 0 && ukCol >= 0) {
          const loss = num(row[lossCol]), uk = num(row[ukCol]);
          if (loss !== null) {
            entry.pkKw = loss;
            const tm = label.match(/\(?\s*(\d+(?:[.,]\d+)?)\s*°\s*C\s*\)?/i);
            if (tm) entry.pkTempC = Number(tm[1].replace(',', '.'));
          }
          if (uk !== null) entry.ukPct = uk;
          continue;
        }
        // MBA 3 pha chung: mỗi dòng một cặp cuộn · nấc, cột "%IZ thực đo", "Tổn hao Pk 75°C" (không có cột theo máy)
        if (unit && unit.threePhase && directCol < 0) {
          const izC = head.findIndex(x => /%IZ\s*thực đo/i.test(x)), pkC = head.findIndex(x => /Pk\s*75|Tổn hao Pk 75/i.test(x));
          if (izC >= 0) entry.ukPct = num(row[izC]);
          // cặp cuộn đo ở công suất nhỏ (HV-LV, MV-LV 50 MVA): Uk quy đổi về công suất định mức (250 MVA) ghi trong ngoặc
          // ở cột "%IZ ở 75°C", vd "7.12 (35.60%)" → dùng giá trị quy đổi (chủ dự án chọn 04/12/2026)
          const iz75C = head.findIndex(x => /%IZ\s*ở\s*75/i.test(x));
          const conv = iz75C >= 0 ? String(row[iz75C] ?? '').match(/\(\s*([\d.,]+)\s*%\s*\)/) : null;
          if (conv) { entry.ukPct = num(conv[1]); entry.ukMeasPct = num(row[izC >= 0 ? izC : iz75C]); entry.ukConverted = true; }
          if (pkC >= 0) { entry.pkKw = num(row[pkC]); entry.pkTempC = 75; }
          const baseC = head.findIndex(x => /Base|Dung lượng/i.test(x));
          if (baseC >= 0) entry.baseMva = String(row[baseC] ?? '').trim();
          if (guarCol >= 0 && /±/.test(String(row[guarCol] || ''))) entry.ukGuarantee = String(row[guarCol]).replace(/^.*?%IZ[^:]*:\s*/i, '').split('|')[0].trim();
          continue;
        }
        if (directCol < 0) continue;
        const pk = /(tổn\s*hao|loss|\bPk\b)/i.test(label) && !/(không\s*tải|no.?load)/i.test(label);
        const uk = /(trở\s*kháng|điện\s*áp|impedance|%IZ|\bUk\b)/i.test(label) && !/(không\s*tải|no.?load)/i.test(label);
        if (pk) {
          entry.pkKw = num(row[directCol]);
          const tm = label.match(/\(?\s*(\d+(?:[.,]\d+)?)\s*°\s*C\s*\)?/i);
          if (tm) entry.pkTempC = Number(tm[1].replace(',', '.'));
          const phase = label.match(/Pha\s*([ABC])\b/i);
          if (phase) entry.phase = phase[1].toUpperCase();
        }
        if (uk) {
          entry.ukPct = num(row[directCol]);
          if (guarCol >= 0 && /±/.test(String(row[guarCol] || ''))) entry.ukGuarantee = String(row[guarCol]).trim();
        }
      }
      return Array.from(byKey.values()).filter(x => x.pkKw !== null || x.ukPct !== null);
    }
    // Nấc hiện trường (vd 9a/9b/9c) → nấc trong biên bản xuất xưởng (9A)
    function matchTap(list, tap) {
      const k = tapKey(tap);
      if (!k) return null;
      let hit = list.find(x => x.tap === k);
      if (hit) return hit;
      const n = k.match(/^(\d+)/);
      if (!n) return null;
      return list.find(x => x.tap === n[1] + 'A') || list.find(x => x.tap === n[1]) || null;
    }
    // MBA 3 pha chung: khóa số liệu theo pha ("số chế tạo#A", BCT "số chế tạo#HV:A"); máy 1 pha → số chế tạo
    const phaseKey = (s, ph, side) => (F.units[s] && F.units[s].threePhase && ph ? pkey(s, String(ph).charAt(0), side) : s);
    return {
      data: F,
      phaseKey,
      threePhase: s => !!(F.units[s] && F.units[s].threePhase),
      has: s => !!F.units[s],
      unit: s => F.units[s] || null,
      // Số liệu không tải xuất xưởng cùng mức điện áp với lần đo: { kv: U rms đo (kV), pu: %Uđm }.
      // Cùng mức: U lệch ≤ NOLOAD_U_MATCH % (theo kV khi xuất xưởng ghi kV, theo %Uđm khi ghi %Ur). Không có → null.
      noLoadAt(s, at) {
        // at.pair / at.side: MBA 3 pha đo ở điện áp thấp theo cặp pha — chỉ ghép cùng cặp, cùng cuộn (khi xuất xưởng ghi cuộn)
        const list = ((F.units[s] && F.units[s].noLoad) || []).filter(x => (x.pair || '') === ((at && at.pair) || '') && (!x.side || !at || !at.side || x.side === at.side));
        const close = (a, b) => Number.isFinite(a) && Number.isFinite(b) && b > 0 && Math.abs(a - b) / b * 100 <= NOLOAD_U_MATCH;
        return list.find(x => x.kv != null && close(at && at.kv, x.kv))
          || list.find(x => x.kv == null && x.pu != null && close(at && at.pu, x.pu)) || null;
      },
      // Mức kV gần nhất (cùng cặp pha / cuộn) khi không có mức trùng: { level, du (% U đo lệch so với mức), near: du ≤ NOLOAD_U_NEAR }
      noLoadNear(s, at) {
        const kv = at && at.kv;
        if (!Number.isFinite(kv)) return null;
        const list = ((F.units[s] && F.units[s].noLoad) || []).filter(x => x.kv > 0 && (x.pair || '') === ((at && at.pair) || '') && (!x.side || !at.side || x.side === at.side));
        if (!list.length) return null;
        const level = list.reduce((a, b) => (Math.abs(b.kv - kv) < Math.abs(a.kv - kv) ? b : a)), du = (kv - level.kv) / level.kv * 100;
        return { level, du, near: Math.abs(du) <= NOLOAD_U_NEAR };
      },
      NOLOAD_U_MATCH, NOLOAD_U_NEAR,
      shortCircuitFor,
      ratioTap: tap => matchTap(F.ratio.taps, tap),
      // tỷ số HV:LV theo nấc của xuất xưởng (Test Report 3 pha: bảng HV-LV có tỷ số định mức, tỷ số đo, sai số từng pha)
      ratioHl: tap => (F.ratio.hl && F.ratio.hl.length ? matchTap(F.ratio.hl, tap) : null),
      // opts.byTap: cuộn có bộ điều áp không phải cuộn nối tiếp (OLTC ở cuộn trung áp) — chỉ trả giá trị khi file XX có
      // số liệu theo nấc của cuộn đó (không so mọi nấc với một giá trị)
      dcr(winding, tap, s, opts) {
        const rows = F.dcr.rows.filter(r => r.winding === winding);
        // cuộn nối tiếp không có nấc (OLTC ở cuộn trung áp, cuộn cao áp một giá trị): dùng khi file XX chỉ có một hàng
        const r = opts && opts.byTap ? (rows.length > 1 ? matchTap(rows, tap) : null)
          : winding === 'SER' ? (tap ? matchTap(rows, tap) : (rows.length === 1 ? rows[0] : null)) : rows[0];
        if (!r || r.r75[s] == null) return null;
        return { r75: r.r75[s], meas: r.meas[s], tap: r.tap, refT: F.dcr.refT, measT: (F.conditions[s] || {}).dcr };
      },
      ins(cfg, param, s) { cfg = INS_ALIAS[cfg] || cfg; const v = F.ins[cfg] && F.ins[cfg][param]; return v && v[s] != null ? v[s] : null; },
      insT: s => (F.conditions[s] || {}).ins ?? null,
      // nhiệt độ đo tgδ, C cuộn dây xuất xưởng: bảng tgδ có nhiệt độ riêng thì theo đó, không thì như cách điện
      tgdT: s => (F.conditions[s] || {}).tgd ?? (F.conditions[s] || {}).ins ?? null,
      bushingBySerial(bs) { const k = norm(bs); return k ? F.bushings.find(b => norm(b.serial) === k) || null : null; },
      bushingByUnit: (s, term) => F.bushings.find(b => b.mba === s && b.terminal === term) || null,
      bushingSpec: term => F.bushingSpecs.find(b => b.terminal === term) || null,
      // thông số định mức theo chứng chỉ sứ (kiểu loại, Um, Ir…): theo S/N sứ hoặc theo máy + vị trí đầu sứ
      bushingRating(bs) { const k = norm(bs); return k ? (F.bushingRatings || []).find(b => norm(b.serial) === k) || null : null; },
      bushingRatingByUnit: (s, term) => (F.bushingRatings || []).find(b => b.mba === s && b.terminal === term) || null,
      bct: (s, terminal) => F.bct.find(b => b.mba === s && b.terminal === norm(terminal)) || null,
      moisture: s => (F.conditions[s] || {}).moisture ?? null,
    };
  }

  // Dựng lại số liệu xuất xưởng từ các dòng đo đã lưu CSDL (lần nhập test report không còn file .xlsx gốc).
  // Ngược với MbaRows.factorySessions: DCR SER/COM/LV theo nấc (Ω), tỷ số HV/MV theo nấc + MV/LV (Kđm = K/(1+sai số)),
  // cách điện / tgδ cuộn dây, sứ (thiết bị con SU), biến dòng chân sứ, P0, độ ẩm, nhiệt độ đo.
  // Không có trong CSDL: điện áp nấc (hvKV, mvKV, lvKV — tỷ số HV:LV không so được), thông số chịu đựng sứ, bảng tổn hao ngắn mạch.
  // sessions: [{ serial, phase, testDate, rows: [{ serial_no, item, param, config, phase, tap, value, value_text, temp_c, value_norm, norm_temp_c }] }]
  function fromRows(sessions, label) {
    const F = {
      fileName: label || 'CSDL', units: {}, machines: {}, order: [], overview: [], specs: {}, ratio: { taps: [], mvlv: null, polarity: {} },
      dcr: { rows: [], refT: 75 }, ins: {}, bushings: [], bushingRatings: [], bushingCriteria: {}, bushingSpecs: [], conditions: {}, bct: [],
      losses: [], warnings: [], sheets: [], reportDate: null, fromDb: true,
    };
    const fin = x => typeof x === 'number' && Number.isFinite(x);
    const n = x => (x === null || x === undefined || x === '' ? NaN : Number(x));
    const dcrRow = new Map(), tapRow = new Map();
    const IRP = { R60: 'r60', KHT: 'kht', PI: 'pi' }, WTP = { C: 'c', TGD: 'tgd' };
    const setIns = (cfgK, p, s, v) => { const g = F.ins[cfgK] = F.ins[cfgK] || {}; (g[p] = g[p] || {})[s] = v; };
    (sessions || []).forEach((S, i) => {
      const s = String(S.serial || '').trim();
      if (!s || F.units[s]) return;
      const main = (S.rows || []).filter(r => !r.serial_no || r.serial_no === s);
      const phase = S.phase || (main.find(r => /^[ABC]$/.test(r.phase || '')) || {}).phase || '';
      const c = F.conditions[s] = {};
      const p0 = main.find(r => r.item === 'NOLOAD' && r.param === 'P0');
      // MBA 3 pha chung: dòng tỷ số / R một chiều có nhiều pha A, B, C cùng số chế tạo → số liệu riêng từng pha theo khóa "số chế tạo#pha"
      const perPhase = new Set(main.filter(r => (r.item === 'DCR' || r.item === 'RATIO') && /^[ABC]$/.test(r.phase || '')).map(r => r.phase));
      const three = perPhase.size >= 2;
      F.units[s] = { serial: s, machine: i + 1, phase: three ? '' : phase, noLoadLoss: p0 ? n(p0.value) : null };
      if (three) {
        Object.assign(F.units[s], { threePhase: true, phases: PH3.slice() });
        PH3.forEach(ph => { F.units[pkey(s, ph)] = { serial: s, phase: ph, parent: s, pseudo: true }; F.conditions[pkey(s, ph)] = c; });
        F.threePhase = true;
      }
      const kOf = r => (three && /^[ABC]$/.test(r.phase || '') ? pkey(s, r.phase) : s);
      F.order.push(s);
      if (!F.reportDate && S.testDate) F.reportDate = S.testDate;
      if (p0 && fin(n(p0.temp_c))) c.noload = n(p0.temp_c);
      // không tải theo mức điện áp (MbaRows.factorySessions: RATED = 100 % Ur, LEVEL[-LV|-HV] nấc "90%" | "10KV", pha = cặp pha)
      main.filter(r => r.item === 'NOLOAD' && (r.config === 'RATED' || /^LEVEL(-LV|-HV)?$/.test(r.config)) && fin(n(r.value))).forEach(r => {
        const k = { P0: 'p0', I0: 'i0', I0_A: 'i0A' }[r.param];
        if (!k) return;
        const lvl = r.config !== 'RATED', t = String(r.tap || '').toUpperCase(), kv = lvl && /KV$/.test(t) ? parseFloat(t) : null;
        const pu = !lvl ? 100 : kv == null ? parseFloat(t) : null;
        const pair = lvl && /^(AB|BC|CA)$/i.test(r.phase || '') ? r.phase.toLowerCase() : undefined;
        const side = (r.config.match(/-(LV|HV)$/) || [])[1];
        const lv = { pu, kv };
        if (pair) lv.pair = pair;
        if (side) lv.side = side.toLowerCase();
        const list = F.units[s].noLoad = F.units[s].noLoad || [];
        let e = list.find(x => x.kv === kv && x.pu === pu && x.pair === lv.pair && x.side === lv.side);
        if (!e) { e = lv; list.push(e); }
        e[k] = n(r.value);
      });
      let tW; // nhiệt độ đo tgδ, C cuộn dây
      main.forEach(r => {
        const v = n(r.value), t = n(r.temp_c);
        if (r.item === 'MOISTURE' && r.param === 'WC') { if (fin(v)) c.moisture = v; if (fin(t)) c.dfr = t; }
        else if (r.item === 'VECTOR' && r.param === 'RESULT') F.specs.vector = F.specs.vector || r.value_text || undefined;
        else if (r.item === 'DCR' && r.param === 'R' && ['SER', 'COM', 'LV'].includes(r.config)) {
          // cấu hình HV (= SER+COM), MV (= COM) chỉ là dòng tổng hợp khi lưu — bỏ qua
          const tap = String(r.tap || '').toUpperCase(), key = `${r.config}|${tap}`;
          if (!dcrRow.has(key)) {
            const row = { winding: r.config, tap, label: `Cuộn ${r.config}${tap ? ` - Tap ${tap}` : ''}`, meas: {}, r75: {} };
            dcrRow.set(key, row); F.dcr.rows.push(row);
          }
          const row = dcrRow.get(key);
          if (fin(v)) row.meas[kOf(r)] = v / 1000;
          if (fin(n(r.value_norm))) row.r75[kOf(r)] = n(r.value_norm) / 1000;
          if (fin(n(r.norm_temp_c))) F.dcr.refT = n(r.norm_temp_c);
          if (fin(t)) c.dcr = t;
        } else if (r.item === 'RATIO' && (r.param === 'ERR' || r.param === 'K')) {
          if (fin(t)) c.ratio = t;
          if (r.config === 'MV/LV') {
            const m = F.ratio.mvlv = F.ratio.mvlv || { nominal: null, err: {}, k: {} };
            if (fin(v)) m[r.param === 'ERR' ? 'err' : 'k'][kOf(r)] = v;
          } else if (r.config === 'HV/LV') {
            const tk = String(r.tap || '').toUpperCase();
            const hl = F.ratio.hl = F.ratio.hl || [];
            let row = hl.find(x => x.tap === tk);
            if (!row) { row = { tap: tk, hvKV: null, lvKV: null, nominal: null, err: {}, k: {} }; hl.push(row); }
            if (fin(v)) row[r.param === 'ERR' ? 'err' : 'k'][kOf(r)] = v;
          } else if (r.config === 'HV/MV') {
            const tk = String(r.tap || '').toUpperCase();
            if (!tapRow.has(tk)) { const row = { tap: tk, hvKV: null, mvKV: null, nominal: null, err: {}, k: {} }; tapRow.set(tk, row); F.ratio.taps.push(row); }
            if (fin(v)) tapRow.get(tk)[r.param === 'ERR' ? 'err' : 'k'][kOf(r)] = v;
          }
        } else if (r.item === 'IR' && IRP[r.param]) {
          setIns(r.config, IRP[r.param], s, v);
          if (fin(t)) c.ins = t;
        } else if (r.item === 'WTGD' && WTP[r.param]) {
          setIns(r.config, WTP[r.param], s, v);
          if (fin(t)) tW = t;
        } else if ((r.item === 'BCT_RATIO' || r.item === 'BCT_DCR') && r.config) {
          const [side, ...rest] = String(r.config).split('/');
          const termLabel = rest.join('/'), terminal = norm(termLabel), ph = r.phase || phase;
          const mba = three && ph ? pkey(s, ph, ph === 'N' ? 'MV' : side) : s;
          let b = F.bct.find(x => x.mba === mba && x.terminal === terminal && x.phase === ph);
          if (!b) { b = { mba, position: side, side, ct: '', terminal, terminalLabel: termLabel, ratioText: '', ratio: null, r75: null, err: null, polarity: '', phase: ph }; F.bct.push(b); }
          if (r.item === 'BCT_RATIO' && r.param === 'ERR' && fin(v)) b.err = v;
          if (r.item === 'BCT_RATIO' && r.param === 'RATIO' && fin(v)) b.k = v;
          if (r.item === 'BCT_DCR' && fin(n(r.value_norm))) b.r75 = n(r.value_norm);
        }
      });
      // tgδ đo ở nhiệt độ khác cách điện (hoặc cách điện không ghi nhiệt độ) → giữ riêng; không có R cách điện → dùng chung như trước
      if (tW !== undefined && tW !== c.ins) {
        if (c.ins === undefined && !main.some(r => r.item === 'IR' && IRP[r.param])) c.ins = tW; else c.tgd = tW;
      }
      // sứ: thiết bị con (SU) trong cùng lần nhập
      const bs = new Map();
      (S.rows || []).filter(r => r.item === 'BUSHING' && r.serial_no && r.serial_no !== s).forEach(r => {
        if (!bs.has(r.serial_no)) bs.set(r.serial_no, { mba: three && /^[ABCN]$/.test(r.phase || '') ? pkey(s, r.phase) : s, terminal: r.config || '', terminalLabel: r.config || '', serial: r.serial_no, phase: r.phase || '', c1np: null, tdnp: null, c1: null, td: null, t: null });
        const b = bs.get(r.serial_no), v = n(r.value), t = n(r.temp_c);
        if (r.param === 'C1' && fin(v)) b.c1 = v;
        if (r.param === 'TGD1' && fin(v)) b.td = v;
        if ((r.param === 'C1' || r.param === 'TGD1') && fin(t)) b.t = t;
        if (r.param === 'C1_NP' && fin(v)) b.c1np = v;
        if (r.param === 'TGD1_NP' && fin(v)) b.tdnp = v;
      });
      F.bushings.push(...bs.values());
    });
    // tỷ số định mức = K/(1 + sai số)
    const nominalOf = (k, err) => {
      const s = Object.keys(k || {}).find(x => Number.isFinite(k[x]) && Number.isFinite(err[x]));
      return s ? +(k[s] / (1 + err[s] / 100)).toFixed(5) : null;
    };
    F.ratio.taps.forEach(t => { t.nominal = nominalOf(t.k, t.err); });
    if (F.ratio.mvlv) F.ratio.mvlv.nominal = nominalOf(F.ratio.mvlv.k, F.ratio.mvlv.err);
    (F.ratio.hl || []).forEach(t => { t.nominal = nominalOf(t.k, t.err); });
    // TI chân sứ: sai số theo IEC 61869-2 ε = (Kđm / K − 1) × 100 → Kđm = K × (1 + ε) (ngược với to-rows)
    F.bct.forEach(b => { if (Number.isFinite(b.k) && Number.isFinite(b.err)) b.ratio = +(b.k * (1 + b.err / 100)).toFixed(4); });
    if (F.order.length) F.warnings.push(`Số liệu dựng lại từ CSDL (không có file test report gốc): thiếu điện áp các nấc${F.ratio.hl && F.ratio.hl.length ? '' : ' (không so được tỷ số HV:LV)'}, thông số chịu đựng sứ, bảng tổn hao ngắn mạch.`);
    return api(F);
  }

  // Số liệu xuất xưởng nhập / sửa tay trong biên bản (state.fxo) chồng lên Test Report (base có thể null):
  // { [số chế tạo]: { phase, insT: nhiệt độ đo cách điện XX, ins: { [sơ đồ]: { r60, kht, pi, tgd, c } } } } (chữ số kiểu VN được).
  // Không có giá trị nào → trả nguyên base. Kết quả nhớ theo (base, nội dung) để không dựng lại mỗi lần gõ.
  const ovNum = x => { const t = String(x ?? '').trim().replace(/\s/g, '').replace(',', '.'); return t !== '' && Number.isFinite(Number(t)) ? Number(t) : null; };
  const ovCache = new WeakMap();
  let ovNoBase = { key: '', api: null };
  function overlay(base, ov) {
    const list = Object.entries(ov || {}).filter(([s, o]) => s && o && (ovNum(o.insT) !== null
      || Object.values(o.ins || {}).some(p => Object.values(p || {}).some(x => ovNum(x) !== null))));
    if (!list.length) return base;
    const key = JSON.stringify(list);
    const hit = base ? ovCache.get(base) : ovNoBase;
    if (hit && hit.key === key) return hit.api;
    const F = base ? JSON.parse(JSON.stringify(base.data)) : {
      fileName: 'Nhập tay trong biên bản', units: {}, machines: {}, order: [], overview: [], specs: {}, ratio: { taps: [], mvlv: null, polarity: {} },
      dcr: { rows: [], refT: 75 }, ins: {}, bushings: [], bushingRatings: [], bushingCriteria: {}, bushingSpecs: [], conditions: {}, bct: [],
      losses: [], warnings: [], sheets: [], reportDate: null };
    list.forEach(([s, o]) => {
      if (!F.units[s]) { F.units[s] = { serial: s, machine: F.order.length + 1, phase: o.phase || '' }; F.order.push(s); }
      const c = F.conditions[s] = F.conditions[s] || {};
      const t = ovNum(o.insT);
      if (t !== null) c.ins = t;
      Object.entries(o.ins || {}).forEach(([cfgK, ps]) => Object.entries(ps || {}).forEach(([p, x]) => {
        const v = ovNum(x);
        if (v === null) return;
        const g = F.ins[cfgK] = F.ins[cfgK] || {};
        (g[p] = g[p] || {})[s] = v;
      }));
    });
    F.manual = list.map(([s]) => s);
    const out = api(F);
    if (base) ovCache.set(base, { key, api: out }); else ovNoBase = { key, api: out };
    return out;
  }

  // Nhiệt độ đo xuất xưởng nhập bổ sung cho FILE (file không ghi / ghi sai): temps = { [số chế tạo]: { dcr, ins, tgd } }
  // (chữ số kiểu VN được). dcr: quy R một chiều đo về nhiệt độ quy đổi (R75 = R·(K+75)/(K+t), K theo vật liệu ghi trong file,
  // mặc định 235 đồng) — chỉ ô app tự tính từ số đo (file 3 pha) hoặc ô file không có giá trị quy đổi; ins / tgd: nhiệt độ
  // đo cách điện / tgδ cuộn dây để quy về 20 °C khi so. Không có giá trị nào → trả nguyên base.
  const TEMP_KEYS = ['dcr', 'ins', 'tgd'];
  const ownKey = (k, s) => k === s || k.startsWith(`${s}#`);
  function withTemps(base, temps) {
    const list = Object.entries(temps || {}).filter(([s, o]) => s && o && TEMP_KEYS.some(k => ovNum(o[k]) !== null));
    if (!base || !list.length) return base;
    const F = JSON.parse(JSON.stringify(base.data));
    const K = F.dcr.k || 235;
    list.forEach(([s, o]) => {
      const keys = Object.keys(F.conditions).filter(k => ownKey(k, s));
      if (!keys.includes(s)) keys.push(s);
      TEMP_KEYS.forEach(k => { const t = ovNum(o[k]); if (t !== null) keys.forEach(x => { (F.conditions[x] = F.conditions[x] || {})[k] = t; }); });
      const td = ovNum(o.dcr);
      if (td === null) return;
      F.dcr.rows.forEach(r => Object.keys(r.meas || {}).forEach(x => {
        if (!ownKey(x, s) || r.meas[x] === null || r.meas[x] === undefined) return;
        if (F.dcr.fromMeas || r.r75[x] === null || r.r75[x] === undefined) r.r75[x] = +(r.meas[x] * (K + F.dcr.refT) / (K + td)).toFixed(6);
      }));
    });
    // cảnh báo thiếu nhiệt độ đã được bổ sung → bỏ khỏi danh sách cảnh báo của file
    const filled = k => list.every(([, o]) => ovNum(o[k]) !== null);
    F.warnings = F.warnings.filter(w => !(filled('dcr') && /một chiều: không đọc được nhiệt độ đo/i.test(w)));
    F.tempsManual = Object.fromEntries(list);
    return api(F);
  }
  // Nhiệt độ đo còn thiếu theo từng máy của file: [{ serial, dcr: true|false, ins: true|false }] (chỉ máy có thiếu)
  function missingTemps(fx) {
    if (!fx) return [];
    const F = fx.data, out = [];
    F.order.forEach(s => {
      const c = F.conditions[s] || {};
      const hasDcr = F.dcr.rows.some(r => Object.keys(r.meas || {}).some(x => ownKey(x, s) && r.meas[x] !== null && r.meas[x] !== undefined
        && (r.r75[x] === null || r.r75[x] === undefined || F.dcr.fromMeas)));
      const hasIns = Object.values(F.ins).some(g => Object.values(g || {}).some(v => v && typeof v === 'object' && Object.keys(v).some(x => ownKey(x, s) && v[x] !== null)));
      const m = { serial: s, dcr: hasDcr && !Number.isFinite(c.dcr), ins: hasIns && !Number.isFinite(c.ins) };
      if (m.dcr || m.ins) out.push(m);
    });
    return out;
  }

  window.Factory = {
    fromRows, overlay, withTemps, missingTemps,
    fromArrayBuffer(buf, fileName) { return api(parse(XLSX.read(buf, { type: 'array' }), fileName)); },
    fromBase64(b64, fileName) { return api(parse(XLSX.read(b64, { type: 'base64' }), fileName)); },
    norm, num, cfgKey,
  };
})();
