// MBA: hộp thoại nhập số liệu biến dòng chân sứ đo bằng Megger MRCT (mục 11).
// Nhận file .pdbxml (PowerDB) và báo cáo PDF "CT TEST REPORT"; đọc bằng js/data/instruments/mrct.js.
// Người dùng gán mỗi CT vào phía/pha của MBA và mỗi lõi vào "cuộn" của BBTN, rồi điền: tỷ số đo & sai số,
// điện trở một chiều (cặp S1-Sk có ô trong BBTN), đặc tính từ hóa (mốc 25/50/75 % và điểm khuỷu), cực tính.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ok = Number.isFinite;
  const fmt = (x, d) => (ok(x) ? x.toFixed(d).replace('.', ',') : '—');
  const trim = (x, d) => (ok(x) ? String(+x.toFixed(d)).replace('.', ',') : '—'); // bỏ số 0 thừa

  const SIDES = { '': '— Không điền', hv: 'Cao áp (HV)', mv: 'Trung áp (MV) / trung tính', lv: 'Hạ áp (LV)' };
  // phía MV gồm cột trung tính: N, hoặc N của từng máy A, B, C (NA, NB, NC) ở mẫu chung 3 pha
  const PH = { hv: ['A', 'B', 'C'], lv: ['a', 'b', 'c'] };
  const PHASES = new Proxy(PH, { get: (o, k) => (k === 'mv' ? ['A', 'B', 'C'].concat(Schema.bctNeutral(App.state.cfg)) : o[k]) });
  const isN = p => /^N/.test(p || '');
  const MAXCORE = { hv: 6, mv: 5, lv: 4 }; // số cuộn tối đa template hỗ trợ
  const EXMAX = { hv: 6, mv: 5, lv: 4, n: 3 };
  let files = [], report = [], pdfFiles = [];
  // file không có số liệu đo (chưa đánh dấu cuộn đã thí nghiệm, không có bảng kết quả): bỏ qua, chỉ liệt kê
  const EMPTY = /không có cuộn nào được đánh dấu|không tìm thấy bảng kết quả|không có số liệu biến dòng/i;

  // ---------------------------------------------------------------- đọc file
  async function readOne(f) {
    if (/\.pdf$/i.test(f.name)) return Mrct.parsePdfItems(await PdfText.extract(f), f.name);
    return Mrct.parsePdbxml(await f.text(), f.name);
  }

  async function open(fileList) {
    const all = await Promise.all(Array.from(fileList).map(f => readOne(f).catch(e => ({ error: e.message, file: f.name }))));
    all.filter(x => x.error && !EMPTY.test(x.error)).forEach(x => Notify.show({ type: 'error', msg: x.error }));
    const list = all.filter(x => !x.error).sort((a, b) => a.file.localeCompare(b.file, 'vi', { numeric: true }));
    // gộp theo tên file (vị trí/pha/lõi/hạng mục); cùng lõi có ở nhiều file → lấy file đúng tên lõi, đúng hạng mục
    const kvs = (String(App.state.v['meta.voltage'] || '').match(/\d+(?:[.,]\d+)?/g) || []).map(x => +x.replace(',', '.')).filter(x => x > 1);
    const M = Mrct.mergeFiles(list, { kvs });
    report = M.report.concat(all.filter(x => x.error && EMPTY.test(x.error)).map(x => ({ file: x.file, status: 'empty', used: [], warn: [] })))
      .sort((a, b) => a.file.localeCompare(b.file, 'vi', { numeric: true }));
    if (!M.cts.length) {
      Notify.show({ type: 'error', msg: `Không file nào có số liệu đo biến dòng (${all.length} file).` });
      return;
    }
    // báo cáo PDF có số liệu: đính kèm làm phụ lục cuối BBTN (bỏ chọn được trong hộp thoại)
    pdfFiles = Array.from(fileList).filter(f => /\.pdf$/i.test(f.name) && list.some(x => x.kind === 'pdf' && x.file === f.name));
    files = [{ file: list.length === 1 ? list[0].file : `${list.length} file có số liệu`, kind: list.every(x => x.kind === 'pdf') ? 'pdf' : 'pdbxml',
      device: [...new Set(list.map(x => x.device))].join(', '), date: [...new Set(list.map(x => x.date).filter(Boolean))].join(', '), cts: M.cts }];
    files.forEach(f => f.cts.forEach(ct => {
      // vị trí/pha theo tên file; không có thì đoán theo tên CT như trước
      if (ct.hint && ct.side) Object.assign(ct, { phase: ct.side === 'lv' ? ct.phase.toLowerCase() : ct.phase === 'N' ? 'N' : ct.phase, side: ct.phase === 'N' ? 'mv' : ct.side });
      else Object.assign(ct, guess(ct.name, list[0].file));
      // trung tính ở mẫu chung 3 pha: N → N của máy A (người dùng chọn lại máy)
      if (ct.side === 'mv' && ct.phase === 'N' && !PHASES.mv.includes('N')) ct.phase = PHASES.mv.find(isN);
      if (ct.side && !PHASES[ct.side].includes(ct.phase)) ct.phase = PHASES[ct.side][0];
      ct.cores.forEach(c => {
        c.ex = Mrct.excitation(c); c.use = true;
        // đầu phân dòng → hàng S1-S<i>k</i> của BBTN (sửa được trong hộp thoại); cặp không bắt đầu từ S1 mặc định không điền
        c.taps.forEach(t => { t.to = t.a === 1 ? t.b : 0; });
      });
      defaultRows(ct);
    }));
    render();
    $('#mrctDialog .ad-band span').textContent = 'TI chân sứ — Megger MRCT'; // khung dùng chung với TI
    $('#mrctDialog').showModal();
  }

  // Đoán phía/pha: CT tên U/V/W (kháng, máy phát) → pha A/B/C; tên có chữ pha cuối (vd "1.1.A1") hoặc tên file "BCT220A";
  // CT trung tính (UN, VN, WN…) và CT khác để người dùng tự gán.
  function guess(name, file) {
    const n = String(name).trim();
    const uvw = { U: 'A', V: 'B', W: 'C' };
    if (/^[UVW]$/i.test(n)) return { side: 'hv', phase: uvw[n.toUpperCase()] };
    const fm = file.replace(/\.[^.]+$/, '').match(/(\d{2,3})\s*([ABCabcN])(?![A-Za-z])/);
    const kv = fm ? +fm[1] : null;
    const pm = n.match(/(?:^|[^A-Za-z])([ABCabc])\d*$/) || (fm ? [null, fm[2]] : null);
    if (!pm) return { side: '', phase: '' };
    const p = pm[1];
    if (/^[abc]$/.test(p) || (kv && kv <= 35)) return { side: 'lv', phase: p.toLowerCase() };
    if (p === 'N') return { side: 'mv', phase: 'N' };
    return { side: 'hv', phase: p.toUpperCase() };
  }
  // Lõi → "cuộn" BBTN: theo mã lõi CT khai ở mục 0 (Cấu hình) khi mọi lõi của CT đều có trong danh sách,
  // không thì theo số lõi (tránh hai lõi rơi vào cùng một cuộn). Lõi mã ≥ 10 không khai ở mục 0 (vd "14": lõi cấp
  // cho đo nhiệt độ cuộn dây) → cuộn kế tiếp sau các lõi thường
  const extra = (c, list) => c.code >= 10 && !list.includes(String(c.code));
  function defaultRows(ct) {
    const cfg = App.state.cfg;
    const list = String((isN(ct.phase) ? cfg.ctNo.n : cfg.ctNo[ct.side]) || '').split(/[,; ]+/).filter(Boolean);
    const main = ct.cores.filter(c => !extra(c, list));
    const byList = main.every(c => list.includes(String(c.code)));
    main.forEach(c => { c.w = byList ? list.indexOf(String(c.code)) + 1 : c.code; });
    let next = Math.max(0, ...main.map(c => c.w));
    ct.cores.filter(c => extra(c, list)).sort((a, b) => a.code - b.code).forEach(c => { c.w = ++next; });
    ct.cores.forEach(c => { if (ct.side && c.w > maxRow(ct)) c.use = false; });
  }
  // Các lõi đang chọn trùng cùng một ô (phía, pha, cuộn)
  function clashes() {
    const seen = new Map(), out = [];
    files.forEach(f => f.cts.forEach(ct => {
      if (!ct.side || !ct.phase) return;
      ct.cores.forEach(c => {
        if (!c.use) return;
        const key = `${ct.side}.${ct.phase}.${c.w}`, who = `${f.file} CT ${ct.name} lõi ${c.code}`;
        if (seen.has(key)) out.push({ key, text: `${seen.get(key)} và ${who} cùng vào ${SIDES[ct.side]} pha ${ct.phase} cuộn ${c.w}` });
        else seen.set(key, who);
      });
    }));
    return out;
  }
  const maxRow = ct => (isN(ct.phase) ? EXMAX.n : MAXCORE[ct.side] || 0);
  const shown = t => !!t.ratio || ok(t.r); // đầu có tỷ số hoặc điện trở
  // hai đầu phân dòng của cùng lõi cùng vào một hàng S1-Sk
  const tapClash = c => {
    const by = {};
    c.taps.filter(t => shown(t) && t.to).forEach(t => { (by[t.to] = by[t.to] || []).push(t.name); });
    return Object.entries(by).filter(([, n]) => n.length > 1).map(([b, n]) => `${n.join(', ')} cùng vào hàng S1-S${b}`);
  };

  // ---------------------------------------------------------------- giao diện
  function coreRow(f, fi, ct, ti, c, ci) {
    const at = `data-f="${fi}" data-t="${ti}" data-c="${ci}"`, dis = ct.side ? '' : 'disabled';
    const tapSel = (t, k) => `<select class="mrct-tap" data-mrct="tap" ${at} data-k="${k}" ${dis} aria-label="Hàng BBTN cho đầu ${esc(t.name)}">${
      [0, 2, 3, 4, 5].map(b => `<option value="${b}" ${b === t.to ? 'selected' : ''}>${b ? `S1-S${b}` : 'Không điền'}</option>`).join('')}</select>`;
    const ratioTaps = c.taps.map((t, k) => [t, k]).filter(([t]) => shown(t));
    const rat = ratioTaps.length ? ratioTaps.map(([t, k]) => `<div><b>${esc(t.name)}</b> → ${tapSel(t, k)} ${t.ratio ? `${esc(t.nominal ? t.nominal.text : '')} → ${trim(t.ratio.k, 3)} <span>(${ok(t.err) ? trim(t.err, 3) : '—'} %${t.phase ? `, ${esc(t.phase.text)}` : ''}${t.polarity ? `, ${esc(t.polarity)}` : ''})</span>` : '<span>không có tỷ số</span>'}${ok(t.r) ? ` · R ${trim(t.r, 4)} Ω` : ''}</div>`).join('') : '—';
    const ex = c.ex, curves = c.curves || [];
    const exSel = ex && curves.length > 1 ? `<select data-mrct="extap" ${at} ${dis} aria-label="Đầu phân dòng lấy đặc tính từ hóa lõi ${c.code}">${
      curves.map(k => `<option ${k.tap === ex.name ? 'selected' : ''}>${esc(k.tap)}</option>`).join('')}</select>` : ex ? `<b>${esc(ex.name)}</b>` : '';
    const pt = p => (p ? `${fmt(p.v, 1)} V / ${fmt(p.i * 1000, 3)} mA` : '—');
    const exTxt = ex && ex.picks.length ? `<div>${exSel} · ${ex.points.length} điểm</div><div>25 %: ${pt(ex.picks[0])}</div><div>50 %: ${pt(ex.picks[1])}</div><div>75 %: ${pt(ex.picks[2])}</div><div>Khuỷu: ${ex.picks[3] ? pt(ex.picks[3]) : 'Không có'}</div>` : '—';
    const max = maxRow(ct);
    const opts = Array.from({ length: Math.max(max, 1) }, (_, k) => `<option value="${k + 1}" ${k + 1 === c.w ? 'selected' : ''}>Cuộn ${k + 1}</option>`).join('');
    const notes = [];
    if (ex) notes.push(esc(ex.how) + (ex.status === 'app' ? ' <span class="badge st-warn">kiểm tra</span>' : ''));
    const tc = tapClash(c);
    if (tc.length) notes.push(`<span class="badge st-warn">trùng hàng</span> ${esc(tc.join('; '))}: chỉ điền đầu đứng trước`);
    if (c.rating) notes.push(`Định mức: ${esc(c.rating)}`);
    if (c.src && report.length > 1) notes.push(`Nguồn: ${['ratio', 'r', 'ex'].filter(q => c.src[q]).map(q => `${({ ratio: 'tỷ số', r: 'điện trở', ex: 'từ hóa' })[q]} ← ${esc(c.src[q])}`).join('; ')}`);
    if (c.warn && c.warn.length) notes.push(`<span class="badge st-warn">kiểm tra</span> ${c.warn.map(esc).join('<br>')}`);
    return `<tr${c.warn && c.warn.length ? ' class="mrct-warn"' : ''}><td><input type="checkbox" data-mrct="use" data-f="${fi}" data-t="${ti}" data-c="${ci}" ${c.use ? 'checked' : ''} ${ct.side ? '' : 'disabled'} aria-label="Điền lõi ${c.code}"></td>
      <td><b>Lõi ${c.code}</b><br><select data-mrct="w" data-f="${fi}" data-t="${ti}" data-c="${ci}" ${ct.side ? '' : 'disabled'} aria-label="Cuộn BBTN cho lõi ${c.code}">${opts}</select></td>
      <td class="num mrct-cell">${rat}</td><td class="num mrct-cell">${exTxt}</td><td class="note">${notes.join('<br>')}</td></tr>`;
  }

  function render() {
    let h = `<div class="ad-body cpc"><h2 id="mrctTitle">Nhập số liệu TI chân sứ từ Megger MRCT</h2>
      <p class="ad-lead">Gán mỗi CT vào <b>phía và pha</b> của MBA, mỗi lõi vào <b>cuộn</b> của BBTN (mặc định theo mã lõi khai ở mục 0), mỗi đầu phân dòng vào <b>hàng S1-S<i>k</i></b> (mặc định theo tên đầu; sửa được khi file gốc ghi sai đầu) và chọn đầu lấy đặc tính từ hóa. App điền tỷ số đo và sai số, điện trở một chiều của các cặp S1-S<i>k</i>, đặc tính từ hóa (mốc 25/50/75 % và điểm khuỷu) và cực tính. Chọn được nhiều file cùng lúc: file không có số liệu bỏ qua; cùng lõi có ở nhiều file thì lấy theo tên file (vd “BCT500A-AT2-Core2TSB”: cao áp pha A, lõi 2, tỷ số). Tên lõi / tên CT trong file khác tên file (file gốc chưa chỉnh) vẫn nhập theo tên file, tô nền để kiểm tra.</p>`;
    if (report.length > 1) {
      const ST = { used: 'Đã dùng', dup: 'Trùng — số liệu đã lấy từ file khác', empty: 'Không có số liệu — bỏ qua' };
      const nW = report.filter(r => r.warn.length).length;
      h += `<details class="mrct-files" ${nW ? 'open' : ''}><summary><b>${report.length} file</b>: ${report.filter(r => r.status === 'used').length} dùng, ${report.filter(r => r.status === 'dup').length} trùng, ${report.filter(r => r.status === 'empty').length} không có số liệu${nW ? `, <b>${nW} file cần kiểm tra</b> (tô nền)` : ''}</summary>
        <table class="ftable cpc-tbl"><thead><tr><th>File</th><th>Trạng thái</th><th>Số liệu dùng</th><th>Cần kiểm tra</th></tr></thead><tbody>${report.map(r => `<tr${r.warn.length ? ' class="mrct-warn"' : r.status === 'empty' ? ' class="mrct-empty"' : ''}>
          <td>${esc(r.file)}</td><td>${ST[r.status] || ''}</td><td>${esc(r.used.join('; '))}</td><td>${r.warn.map(esc).join('<br>')}</td></tr>`).join('')}</tbody></table></details>`;
    }
    files.forEach((f, fi) => {
      h += `<section class="cpc-file"><div class="cpc-file-head"><b>${esc(f.file)}</b><span>${esc(f.kind === 'pdf' ? 'Báo cáo PDF' : 'PowerDB .pdbxml')} · ${esc(f.device)}${f.date ? ` · ${esc(f.date)}` : ''}</span></div>`;
      f.cts.forEach((ct, ti) => {
        h += `<div class="cpc-file-head mrct-ct"><b>CT ${esc(ct.name)}</b>
          <label>Phía <select data-mrct="side" data-f="${fi}" data-t="${ti}">${Object.entries(SIDES).map(([k, t]) => `<option value="${k}" ${k === ct.side ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          ${ct.side ? `<label>Pha <select data-mrct="phase" data-f="${fi}" data-t="${ti}">${PHASES[ct.side].map(p => `<option value="${p}" ${p === ct.phase ? 'selected' : ''}>${Schema.bctPhaseText(p)}</option>`).join('')}</select></label>` : ''}</div>
          <table class="ftable cpc-tbl mrct-tbl"><thead><tr><th></th><th>Lõi → cuộn</th><th>Tỷ số đo (sai số, góc, cực tính) · R một chiều</th><th>Đặc tính từ hóa</th><th>Ghi chú</th></tr></thead><tbody>`;
        ct.cores.forEach((c, ci) => { h += coreRow(f, fi, ct, ti, c, ci); });
        h += '</tbody></table>';
      });
      h += '</section>';
    });
    const cl = clashes();
    if (cl.length) h += `<div class="callout warn mrct-clash" role="alert"><b>Trùng ô:</b> ${cl.map(c => esc(c.text)).join('; ')}. Có thể file gốc chưa chỉnh mã lõi — đổi cuộn, pha hoặc bỏ chọn một lõi; nếu vẫn điền, app điền lõi gặp trước và tô nền các ô đó để xem xét.</div>`;
    if (pdfFiles.length && window.PdfAppendixUI) {
      const where = App.state.cfg.bctPlace === 'separate' ? 'BBTN BCT rời' : 'BBTN';
      h += `<label class="chk"><input type="checkbox" data-mrct="attach" ${pdfFiles.attach !== false ? 'checked' : ''}> Đính kèm ${pdfFiles.length > 1 ? `${pdfFiles.length} báo cáo PDF` : 'báo cáo PDF'} làm phụ lục cuối ${where} (ảnh từng trang)</label>`;
    }
    h += `<div class="row-actions" style="justify-content:flex-end"><button class="btn" data-mrct="cancel">Hủy</button><button class="btn primary" data-mrct="apply">Điền vào biểu mẫu</button></div></div>`;
    const old = $('#mrctPanel .ad-body'), top = old ? old.scrollTop : 0;
    $('#mrctPanel').innerHTML = h;
    const body = $('#mrctPanel .ad-body');
    if (body) body.scrollTop = top; // vẽ lại khi đổi lựa chọn: giữ vị trí cuộn
  }

  // ---------------------------------------------------------------- điền biểu mẫu
  // Hàng tỷ số/điện trở có trong BBTN: lấy từ khối Lõi TI (cuộn 1..n-1 có S1-S2..S1-S5, cuộn n chỉ có S1-S2)
  const hasRow = (cores, w, b) => CtCore.tapRows(cores, 0).some(r => r.w === w && r.s === b);
  const numText = (x, d) => String(+x.toFixed(d));

  const apply = () => App.track('Nhập số liệu MRCT', async () => {
    const files0 = pdfFiles.attach !== false ? pdfFiles.slice() : [];
    doApply();
    // mẫu chung 3 pha (tổ 3 máy 1 pha): file PDF gắn máy theo pha đã gán cho các lõi lấy số liệu từ file đó
    // (hạ áp a/b/c, trung tính N máy A/B/C → máy A/B/C) → BBTN tách riêng pha chỉ kèm file của máy đó
    const bank = Schema.layoutOf(App.state.cfg) === Schema.LAYOUT_3P;
    const phasesOf = f => {
      const out = new Set();
      files.forEach(x => x.cts.forEach(ct => { if (ct.side && ct.phase) ct.cores.forEach(c => { if (c.use && Object.values(c.src || {}).includes(f.name)) out.add(String(Schema.bctUnit(ct.phase)).toUpperCase()); }); }));
      return [...out];
    };
    const n = files0.length && window.PdfAppendixUI ? await PdfAppendixUI.add(files0, App, true, bank ? phasesOf : null).catch(() => 0) : 0;
    if (n) Notify.show({ type: 'success', title: 'Phụ lục PDF', msg: `Đã đính kèm ${n} báo cáo PDF làm phụ lục cuối ${App.state.cfg.bctPlace === 'separate' ? 'BBTN BCT rời' : 'BBTN'} (mục 11 → Phụ lục PDF).` });
  });
  function doApply() {
    const st = App.state, v = st.v, cfg = st.cfg;
    const jobs = [];
    files.forEach(f => f.cts.forEach(ct => { if (ct.side && ct.phase) ct.cores.forEach(c => { if (c.use) jobs.push({ f, ct, c }); }); }));
    if (!jobs.length) { Notify.show({ type: 'error', msg: 'Chưa gán CT nào vào phía/pha của MBA.' }); return; }
    // Hai lõi cùng vào một cuộn (vd file gốc chưa chỉnh mã lõi): vẫn điền lõi gặp trước, lõi sau không ghi đè;
    // các ô của cuộn đó tô nền "cần xem xét" kèm lý do
    const cl = clashes(), clashOf = new Map(cl.map(c => [c.key, c.text]));
    const slotKey = ({ ct, c }) => `${ct.side}.${ct.phase}.${c.w}`;
    const first = new Set(), dup = [];
    jobs.forEach(j => { const k = slotKey(j); if (first.has(k)) { j.dup = true; dup.push(`CT ${j.ct.name} lõi ${j.c.code}`); } else first.add(k); });
    const marked = new Map(); // ô đã ghi → lý do cần xem xét
    // mở thêm cuộn 5, 6 nếu cần
    let rebuilt = false;
    ['hv', 'mv'].forEach(side => {
      const need = Math.max(0, ...jobs.filter(j => j.ct.side === side && !isN(j.ct.phase)).map(j => j.c.w));
      if (need > +cfg.bctCores[side]) { cfg.bctCores[side] = Math.min(need, MAXCORE[side]); rebuilt = true; }
    });
    let nRatio = 0, nR = 0, nEx = 0;
    const skipped = [], pol = [];
    jobs.forEach(job => {
      if (job.dup) return;
      const { f, ct, c } = job;
      // mẫu chung 3 pha: CT trung tính (N máy A/B/C) ghi vào bảng trung tính riêng (bct.n.*)
      const ph = ct.phase, side = /^N[ABC]$/.test(ph) ? 'n' : ct.side, w = c.w;
      const cores = side === 'n' ? Schema.BCT_N_CORES : +cfg.bctCores[side];
      const why = [clashOf.get(slotKey(job)), ...(c.warn || [])].filter(Boolean).join('; ');
      const put = (k, x) => { v[k] = x; if (why) marked.set(k, why); };
      const rows = new Set();
      c.taps.forEach(t => {
        if (!t.to || !shown(t) || rows.has(t.to)) return;
        if (!hasRow(cores, w, t.to)) { skipped.push(`${ct.name} ${t.name}`); return; }
        rows.add(t.to);
        const row = `w${w}s${t.to}`;
        if (t.ratio) {
          put(`bct.${side}.ratio.${row}.${ph}`, numText(t.ratio.k, 3));
          put(`bct.${side}.ratio.${row}.${ph}e`, ok(t.err) ? numText(t.err, 3) : '');
          nRatio++;
        }
        if (ok(t.r)) { put(`bct.${side}.dcr.${row}.${ph}`, numText(t.r, 4)); nR++; }
      });
      c.taps.forEach(t => { if (t.polarity) pol.push({ ok: /^correct$/i.test(t.polarity), name: `${ct.name} ${t.name}` }); });
      const ex = c.ex;
      if (ex && ex.picks.length) {
        const g = isN(ph) ? `bct.n.ex.${ph}` : `bct.${side}.ex.${ph}`;
        if (w > (isN(ph) ? EXMAX.n : EXMAX[side])) skipped.push(`${ct.name} lõi ${c.code} (từ hóa)`);
        else {
          [0, 1, 2, 3].forEach(k => {
            const p = ex.picks[k];
            put(`${g}.w${w}u.p${k + 1}`, p ? p.v.toFixed(1) : '');
            put(`${g}.w${w}i.p${k + 1}`, p ? (p.i * 1000).toFixed(3) : '');
          });
          if (!ex.picks[3]) { put(`${g}.w${w}u.p4`, 'Không có'); put(`${g}.w${w}i.p4`, '—'); } // máy không báo điểm khuỷu
          v[`${g}.src.w${w}`] = `${f.file} · CT ${ct.name} · ${ex.name} · ${ex.how}`;
          v[`${g}.tap.w${w}`] = ex.name + (ex.status === 'noknee' ? ' (mốc theo % U max)' : '');
          nEx++;
        }
      }
    });
    // cực tính: chỉ ghi khi ô còn trống
    if (pol.length && !String(v['bct.polarity'] ?? '').trim()) {
      const bad = pol.filter(p => !p.ok).map(p => p.name);
      v['bct.polarity'] = bad.length ? `Sai cực tính (MRCT): ${bad.join(', ')}` : 'Đúng cực tính (MRCT: Correct tất cả các cặp đầu ra)';
    }
    if (marked.size) {
      st.att = st.att || {}; st.att.ocr = st.att.ocr || {};
      marked.forEach((why, k) => { st.att.ocr[k] = { status: 'check', label: App.cellLabel(k), src: 'file MRCT', why: `${why} — kiểm tra cấu hình lõi trong file gốc` }; });
    }
    $('#mrctDialog').close();
    App.rebuild(rebuilt);
    if (cl.length) Notify.show({ type: 'error', title: 'Hai lõi cùng vào một cuộn — cần xem xét',
      msg: `${cl.map(c => c.text).join('; ')}. Đã điền lõi gặp trước (${marked.size} ô tô nền); không điền ${dup.join(', ')}. Kiểm tra cấu hình lõi trong file gốc hoặc gán lại cuộn rồi nhập lại.` });
    const nWarn = jobs.filter(j => !j.dup && j.c.warn && j.c.warn.length).length;
    if (nWarn && !cl.length) Notify.show({ type: 'error', title: 'Có lõi cần kiểm tra', msg: `${nWarn} lõi lấy theo tên file vì file gốc chưa chỉnh mã lõi / tên CT (hoặc trùng số liệu): ${marked.size} ô tô nền ở mục 11.` });
    Notify.show({ type: 'success', title: `Đã điền từ ${report.filter(r => r.status === 'used').length || 1} file MRCT`,
      msg: `${nRatio} tỷ số, ${nR} điện trở, ${nEx} đặc tính từ hóa.${rebuilt ? ` Đã mở thêm cuộn: HV ${cfg.bctCores.hv}, MV ${cfg.bctCores.mv}.` : ''}${skipped.length ? ` Không có ô trong BBTN: ${skipped.slice(0, 6).join('; ')}${skipped.length > 6 ? '…' : ''}.` : ''} Nhập nhiệt độ đo điện trở ở mục 11.` });
  }

  document.addEventListener('change', e => {
    const t = e.target;
    if (!t.dataset || !t.dataset.mrct) return;
    if (t.dataset.mrct === 'attach') { pdfFiles.attach = t.checked; return; }
    const ct = files[+t.dataset.f].cts[+t.dataset.t];
    if (t.dataset.mrct === 'side') { ct.side = t.value; ct.phase = ct.side ? PHASES[ct.side][0] : ''; ct.cores.forEach(c => { c.use = true; }); defaultRows(ct); render(); }
    if (t.dataset.mrct === 'phase') { ct.phase = t.value; ct.cores.forEach(c => { c.use = true; }); defaultRows(ct); render(); }
    if (t.dataset.mrct === 'use') { ct.cores[+t.dataset.c].use = t.checked; render(); }
    if (t.dataset.mrct === 'w') { ct.cores[+t.dataset.c].w = +t.value; render(); }
    if (t.dataset.mrct === 'tap') { ct.cores[+t.dataset.c].taps[+t.dataset.k].to = +t.value; render(); }
    if (t.dataset.mrct === 'extap') { const c = ct.cores[+t.dataset.c]; c.ex = Mrct.excitation(c, t.value); render(); }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-mrct]');
    if (!b || b.tagName !== 'BUTTON') return;
    if (b.dataset.mrct === 'cancel') $('#mrctDialog').close();
    if (b.dataset.mrct === 'apply') apply();
  });

  window.MrctImport = { open, guess, hasRow };
})();
