// TI: hộp thoại nhập số liệu Megger MRCT (.pdbxml PowerDB, PDF "CT TEST REPORT"). Kế thừa phần đọc và gộp file của BCT chân sứ MBA
// (js/data/instruments/mrct.js); quyết định ô cần ghi ở js/domain/types/ti/import-mrct.js. Dùng chung khung #mrctDialog với MBA.
// Người dùng gán mỗi CT vào pha A/B/C, mỗi lõi vào cuộn thứ cấp, mỗi đầu phân dòng vào hàng S1-Sk, chọn đầu lấy đặc tính từ hóa.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ok = Number.isFinite;
  const fmt = (x, d) => (ok(x) ? x.toFixed(d).replace('.', ',') : '—');
  const trim = (x, d) => (ok(x) ? String(+x.toFixed(d)).replace('.', ',') : '—');
  const PH = ['A', 'B', 'C'];
  const Q = { ratio: 'tỷ số', r: 'điện trở', ex: 'từ hóa' };
  // file không có số liệu đo: bỏ qua, chỉ liệt kê
  const EMPTY = /không có cuộn nào được đánh dấu|không tìm thấy bảng kết quả|không có số liệu biến dòng/i;
  let cts = [], report = [], head = null, A = null, pdfFiles = [];

  async function readOne(f) {
    if (/\.pdf$/i.test(f.name)) return Mrct.parsePdfItems(await PdfText.extract(f), f.name);
    return Mrct.parsePdbxml(await f.text(), f.name);
  }

  async function open(fileList, app) {
    A = app;
    const all = await Promise.all(Array.from(fileList).map(f => readOne(f).catch(e => ({ error: e.message, file: f.name }))));
    all.filter(x => x.error && !EMPTY.test(x.error)).forEach(x => A.toast(x.error, true));
    const list = all.filter(x => !x.error).sort((a, b) => a.file.localeCompare(b.file, 'vi', { numeric: true }));
    // báo cáo PDF đọc được: đề nghị đính kèm làm phụ lục cuối BBTN (đủ bảng sai số, đường cong, đánh giá nameplate)
    pdfFiles = Array.from(fileList).filter(f => /\.pdf$/i.test(f.name) && list.some(x => x.kind === 'pdf' && x.file === f.name));
    const M = Mrct.mergeFiles(list, {});
    report = M.report.concat(all.filter(x => x.error && EMPTY.test(x.error)).map(x => ({ file: x.file, status: 'empty', used: [], warn: [] })))
      .sort((a, b) => a.file.localeCompare(b.file, 'vi', { numeric: true }));
    if (!M.cts.length) { A.toast(`Không file nào có số liệu đo biến dòng (${all.length} file).`, true); return; }
    head = { file: list.length === 1 ? list[0].file : `${list.length} file có số liệu`, kind: list.every(x => x.kind === 'pdf') ? 'Báo cáo PDF' : 'PowerDB .pdbxml',
      device: [...new Set(list.map(x => x.device))].join(', '), date: [...new Set(list.map(x => x.date).filter(Boolean))].join(', ') };
    cts = M.cts.map(ct => TiImportMrct.prepare(ct, c => Mrct.excitation(c)));
    // nhiều CT cùng pha (vd file của nhiều vị trí): giữ CT đầu, CT sau để người dùng chọn pha
    const used = new Set();
    cts.forEach(ct => { if (used.has(ct.phase)) ct.phase = ''; if (ct.phase) used.add(ct.phase); });
    render();
    $('#mrctDialog .ad-band span').textContent = 'Biến dòng điện — Megger MRCT';
    $('#mrctDialog').showModal();
  }

  const shown = t => !!t.ratio || ok(t.r);

  function coreRow(ti, ct, ci, c) {
    const at = `data-t="${ti}" data-c="${ci}"`, dis = ct.phase ? '' : 'disabled';
    const tapsW = TiSchema.tapsOf(A.state.cfg, c.w);
    const tapSel = (t, k) => {
      const opts = [...new Set([0].concat(tapsW, t.a === 1 ? [t.b] : []))].sort((x, y) => x - y);
      return `<select data-timrct="tap" ${at} data-k="${k}" ${dis} aria-label="Hàng BBTN cho đầu ${esc(t.name)}">${
        opts.map(b => `<option value="${b}" ${b === t.to ? 'selected' : ''}>${b ? `${c.w}S1-${c.w}S${b}${tapsW.includes(b) ? '' : ' (chưa khai)'}` : 'Không điền'}</option>`).join('')}</select>`;
    };
    const taps = c.taps.map((t, k) => [t, k]).filter(([t]) => shown(t));
    const rat = taps.length ? taps.map(([t, k]) => `<div><b>${esc(t.name)}</b> → ${tapSel(t, k)} ${t.ratio
      ? `${esc(t.nominal ? t.nominal.text : '')} → ${trim(t.ratio.k, 3)} <span>(${ok(t.err) ? trim(t.err, 3) : '—'} %${t.polarity ? `, ${esc(t.polarity)}` : ''})</span>`
      : '<span>không có tỷ số</span>'}${ok(t.r) ? ` · R ${trim(t.r, 4)} Ω` : ''}</div>`).join('') : '—';
    const ex = c.ex, curves = c.curves || [];
    const exSel = ex && curves.length > 1 ? `<select data-timrct="extap" ${at} ${dis} aria-label="Đầu phân dòng lấy đặc tính từ hóa lõi ${c.code}">${
      curves.map(k => `<option ${k.tap === ex.name ? 'selected' : ''}>${esc(k.tap)}</option>`).join('')}</select>` : ex ? `<b>${esc(ex.name)}</b>` : '';
    const pt = p => (p ? `${fmt(p.v, 1)} V / ${fmt(p.i * 1000, 3)} mA` : '—');
    const exTxt = ex && ex.picks.length ? `<div>${exSel} · ${ex.points.length} điểm</div><div>25 %: ${pt(ex.picks[0])}</div><div>50 %: ${pt(ex.picks[1])}</div><div>75 %: ${pt(ex.picks[2])}</div><div>Khuỷu: ${ex.picks[3] ? pt(ex.picks[3]) : 'Không có'}</div>` : '—';
    const wOpts = Array.from({ length: TiSchema.MAX_CORES }, (_, k) => `<option value="${k + 1}" ${k + 1 === c.w ? 'selected' : ''}>Cuộn ${k + 1}</option>`).join('');
    const notes = [];
    if (ex) notes.push(esc(ex.how) + (ex.status === 'app' ? ' <span class="badge st-warn">kiểm tra</span>' : ''));
    if (c.rating) notes.push(`Định mức: ${esc(c.rating)}`);
    if (c.src && report.length > 1) notes.push(`Nguồn: ${Object.keys(Q).filter(q => c.src[q]).map(q => `${Q[q]} ← ${esc(c.src[q])}`).join('; ')}`);
    if (c.warn && c.warn.length) notes.push(`<span class="badge st-warn">kiểm tra</span> ${c.warn.map(esc).join('<br>')}`);
    return `<tr${c.warn && c.warn.length ? ' class="mrct-warn"' : ''}><td><input type="checkbox" data-timrct="use" ${at} ${c.use ? 'checked' : ''} ${dis} aria-label="Điền lõi ${c.code}"></td>
      <td><b>Lõi ${c.code}</b><br><select data-timrct="w" ${at} ${dis} aria-label="Cuộn thứ cấp cho lõi ${c.code}">${wOpts}</select></td>
      <td class="num mrct-cell">${rat}</td><td class="num mrct-cell">${exTxt}</td><td class="note">${notes.join('<br>')}</td></tr>`;
  }

  function render() {
    let h = `<div class="ad-body cpc"><h2 id="mrctTitle">Nhập số liệu biến dòng điện từ Megger MRCT</h2>
      <p class="ad-lead">Gán mỗi CT vào <b>pha</b>, mỗi lõi vào <b>cuộn thứ cấp</b> (mặc định theo mã lõi; lõi mã lớn như 14 xếp sau các lõi thường), mỗi đầu phân dòng vào <b>hàng S1-S<i>k</i></b> và chọn đầu lấy đặc tính từ hóa. App điền tỷ số đo và sai số (tỷ số định mức khi ô còn trống), điện trở một chiều các cặp S1-S<i>k</i>, đặc tính từ hóa (mốc 25/50/75 % và điểm khuỷu) và cực tính (khi ô còn trống). Chọn được nhiều file cùng lúc; cùng lõi có ở nhiều file thì lấy theo tên file (vd “TI131A-Core2TSB”: pha A, lõi 2, tỷ số).</p>`;
    if (report.length > 1) {
      const ST = { used: 'Đã dùng', dup: 'Trùng — số liệu đã lấy từ file khác', empty: 'Không có số liệu — bỏ qua' };
      const nW = report.filter(r => r.warn.length).length;
      h += `<details class="mrct-files" ${nW ? 'open' : ''}><summary><b>${report.length} file</b>: ${report.filter(r => r.status === 'used').length} dùng, ${report.filter(r => r.status === 'dup').length} trùng, ${report.filter(r => r.status === 'empty').length} không có số liệu${nW ? `, <b>${nW} file cần kiểm tra</b>` : ''}</summary>
        <table class="ftable cpc-tbl"><thead><tr><th>File</th><th>Trạng thái</th><th>Số liệu dùng</th><th>Cần kiểm tra</th></tr></thead><tbody>${report.map(r => `<tr${r.warn.length ? ' class="mrct-warn"' : r.status === 'empty' ? ' class="mrct-empty"' : ''}>
          <td>${esc(r.file)}</td><td>${ST[r.status] || ''}</td><td>${esc(r.used.join('; '))}</td><td>${r.warn.map(esc).join('<br>')}</td></tr>`).join('')}</tbody></table></details>`;
    }
    h += `<section class="cpc-file"><div class="cpc-file-head"><b>${esc(head.file)}</b><span>${esc(head.kind)} · ${esc(head.device)}${head.date ? ` · ${esc(head.date)}` : ''}</span></div>`;
    cts.forEach((ct, ti) => {
      h += `<div class="cpc-file-head mrct-ct"><b>CT ${esc(ct.name)}</b>
        <label>Pha <select data-timrct="phase" data-t="${ti}"><option value="">— Không điền</option>${PH.map(p => `<option value="${p}" ${p === ct.phase ? 'selected' : ''}>${p}</option>`).join('')}</select></label></div>
        <table class="ftable cpc-tbl mrct-tbl"><thead><tr><th></th><th>Lõi → cuộn</th><th>Tỷ số đo (sai số, cực tính) · R một chiều</th><th>Đặc tính từ hóa</th><th>Ghi chú</th></tr></thead><tbody>`;
      ct.cores.forEach((c, ci) => { h += coreRow(ti, ct, ci, c); });
      h += '</tbody></table>';
    });
    h += '</section>';
    const res = TiImportMrct.writes(cts, A.schema, A.state.v);
    if (res.clash.length) h += `<div class="callout warn mrct-clash" role="alert"><b>Trùng ô:</b> ${res.clash.map(esc).join('; ')}. Đổi pha, cuộn hoặc bỏ chọn một lõi.</div>`;
    if (pdfFiles.length) h += `<label class="chk"><input type="checkbox" data-timrct="attach" ${pdfFiles.attach !== false ? 'checked' : ''}> Đính kèm ${pdfFiles.length > 1 ? `${pdfFiles.length} báo cáo PDF` : 'báo cáo PDF'} làm phụ lục cuối BBTN (ảnh từng trang)</label>`;
    h += '<div class="row-actions end"><button class="btn" data-timrct="cancel">Hủy</button><button class="btn primary" data-timrct="apply">Điền vào biểu mẫu</button></div></div>';
    const old = $('#mrctPanel .ad-body'), top = old ? old.scrollTop : 0;
    $('#mrctPanel').innerHTML = h;
    const body = $('#mrctPanel .ad-body');
    if (body) body.scrollTop = top; // vẽ lại khi đổi lựa chọn: giữ vị trí cuộn
  }

  async function apply() {
    const st = A.state;
    const res = TiImportMrct.writes(cts, A.schema, st.v);
    const keys = Object.keys(res.writes);
    if (!keys.length) { A.toast('Chưa gán CT nào vào pha, hoặc chưa chọn lõi nào để điền', true); return; }
    const changed = keys.filter(k => String(st.v[k] ?? '').trim() && String(st.v[k]).trim() !== res.writes[k]);
    if (changed.length && !(await AppDialog.confirm(`${changed.length} ô đã có số liệu khác sẽ bị ghi đè. Tiếp tục?`, { ok: 'Ghi đè' }))) return;
    const more = res.cores > TiSchema.clampCores(st.cfg.cores);
    $('#mrctDialog').close();
    await A.track('Nhập số liệu MRCT', () => {
      if (more) st.cfg.cores = res.cores;
      keys.forEach(k => { st.v[k] = res.writes[k]; });
    });
    A.rebuild(more);
    const attachedN = pdfFiles.length && pdfFiles.attach !== false && window.PdfAppendixUI ? await PdfAppendixUI.add(pdfFiles, A, true).catch(() => 0) : 0;
    const n = q => res.filled.filter(x => x.startsWith(q)).length;
    const notes = res.clash.concat(res.skipped);
    A.toast(`Đã điền từ ${report.filter(r => r.status === 'used').length || 1} file MRCT: ${n('Tỷ số')} tỷ số, ${n('R một chiều')} điện trở, ${n('Từ hóa')} đặc tính từ hóa${
      more ? `; đã mở thêm tới ${res.cores} cuộn thứ cấp` : ''}${attachedN ? `; đính kèm ${attachedN} báo cáo PDF làm phụ lục cuối BBTN` : ''}.${notes.length ? ` Lưu ý: ${notes.slice(0, 6).join('; ')}${notes.length > 6 ? '…' : ''}.` : ''} Nhập nhiệt độ đo điện trở ở mục 7.`, !!notes.length);
  }

  document.addEventListener('change', e => {
    const t = e.target;
    if (!t.dataset || !t.dataset.timrct) return;
    const ct = cts[+t.dataset.t], c = ct && ct.cores[+t.dataset.c];
    if (t.dataset.timrct === 'attach') { pdfFiles.attach = t.checked; return; }
    if (t.dataset.timrct === 'phase') ct.phase = t.value;
    if (t.dataset.timrct === 'use') c.use = t.checked;
    if (t.dataset.timrct === 'w') c.w = +t.value;
    if (t.dataset.timrct === 'tap') c.taps[+t.dataset.k].to = +t.value;
    if (t.dataset.timrct === 'extap') c.ex = Mrct.excitation(c, t.value);
    render();
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-timrct]');
    if (!b || b.tagName !== 'BUTTON') return;
    if (b.dataset.timrct === 'cancel') $('#mrctDialog').close();
    if (b.dataset.timrct === 'apply') apply().catch(err => A.toast('Lỗi điền số liệu MRCT: ' + err.message, true));
  });

  window.TiMrctImport = { open };
})();
