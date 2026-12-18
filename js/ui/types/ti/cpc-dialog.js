// TI: hộp thoại nhập file XML OMICRON CPC 100 (mỗi file một pha): đặc tính từ hóa từng cuộn và tỷ số (card CTRatio).
// Đọc bằng js/data/instruments/cpc100.js; quyết định ô cần ghi ở js/domain/types/ti/import-cpc.js. Dùng chung khung #cpcDialog với MBA.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ok = Number.isFinite;
  const fmt = (x, d) => (ok(x) ? x.toFixed(d).replace('.', ',') : '—');
  const PH = ['A', 'B', 'C'];
  let files = [];
  let A = null;

  const ratioRows = () => ((((A.schema.sections || []).find(s => s.id === 'ratio') || {}).grids || [])[0] || { rows: [] }).rows;

  async function open(fileList, app) {
    A = app;
    const list = await Promise.all(Array.from(fileList).map(f => f.text().then(t => Cpc100.parse(t, f.name)).catch(e => ({ error: e.message, file: f.name }))));
    list.filter(x => x.error).forEach(x => A.toast(x.error, true));
    files = list.filter(x => !x.error);
    if (!files.length) return;
    const used = new Set();
    files.forEach(f => {
      f.phase = TiImportCpc.phaseOf(f);
      if (!f.phase || used.has(f.phase)) f.phase = PH.find(p => !used.has(p)) || 'A';
      used.add(f.phase);
      f.cards.forEach(c => { c.use = c.status !== 'empty' && c.core >= 1 && c.core <= TiSchema.MAX_CORES; });
      f.ratios = f.ratios.filter(r => r.hasResults && ok(r.ratio));
      f.ratios.forEach(r => { r.row = TiImportCpc.ratioRowFor(r, ratioRows(), A.state.v); r.use = !!r.row; });
    });
    if (!files.some(f => f.cards.some(c => c.status !== 'empty') || f.ratios.length)) {
      A.toast('File CPC 100 không có card đặc tính từ hóa hay tỷ số có kết quả', true);
      return;
    }
    render();
    $('#cpcDialog .ad-band span').textContent = 'Biến dòng điện — CPC 100';
    $('#cpcDialog').showModal();
  }

  function render() {
    const rows = ratioRows();
    let h = `<div class="ad-body cpc"><h2 id="cpcTitle">Nhập kết quả CPC 100 — biến dòng điện</h2>
      <p class="ad-lead">Mỗi file là một pha. Từ hóa: mỗi cuộn lấy <b>mốc 25 %, 50 %, 75 %</b> và <b>điểm khuỷu</b> (IEC 61869-2: +10 % áp → +50 % dòng). Tỷ số: CPC 100 không ghi đầu cuộn đã đo — chọn hàng trong bảng tỷ số; sai số app tự tính theo tỷ số định mức.</p>`;
    files.forEach((f, fi) => {
      h += `<section class="cpc-file"><div class="cpc-file-head"><b>${esc(f.file)}</b><span>${esc(f.date)}</span>
        <label>Pha <select data-ticpc="phase" data-f="${fi}">${PH.map(p => `<option value="${p}" ${p === f.phase ? 'selected' : ''}>${p}</option>`).join('')}</select></label></div>`;
      if (f.cards.length) {
        h += '<table class="ftable cpc-tbl"><thead><tr><th></th><th>Cuộn</th><th>Mốc 25 %</th><th>Mốc 50 %</th><th>Mốc 75 %</th><th>Khuỷu (U<sub>k</sub>, I<sub>k</sub>)</th><th>Ghi chú</th></tr></thead><tbody>';
        f.cards.forEach((c, ci) => {
          const pt = p => (p ? `${fmt(p.v, 1)} V<br><span>${fmt(p.i * 1000, 3)} mA</span>` : '—');
          const bad = !(c.core >= 1 && c.core <= TiSchema.MAX_CORES);
          h += `<tr class="${c.status === 'empty' ? 'muted' : ''}"><td><input type="checkbox" data-ticpc="use" data-f="${fi}" data-c="${ci}" ${c.use ? 'checked' : ''} ${c.status === 'empty' || bad ? 'disabled' : ''} aria-label="Điền cuộn ${esc(c.name)}"></td>
            <td><b>${esc(c.name)}</b><br><span>${c.points.length} điểm</span></td>
            <td class="num">${pt(c.picks[0])}</td><td class="num">${pt(c.picks[1])}</td><td class="num">${pt(c.picks[2])}</td><td class="num knee">${pt(c.picks[3])}</td>
            <td class="note">${bad ? 'Không đọc được số cuộn từ tên card' : esc(c.how)}${c.status === 'app' ? ' <span class="badge st-warn">kiểm tra</span>' : ''}</td></tr>`;
        });
        h += '</tbody></table>';
      }
      if (f.ratios.length) {
        h += '<table class="ftable cpc-tbl"><thead><tr><th></th><th>Tỷ số</th><th>Định mức</th><th>I sơ cấp / I thứ cấp</th><th>Tỷ số đo</th><th>Cực tính</th><th>Điền vào hàng</th></tr></thead><tbody>';
        f.ratios.forEach((r, ri) => {
          h += `<tr><td><input type="checkbox" data-ticpc="ruse" data-f="${fi}" data-r="${ri}" ${r.use ? 'checked' : ''} ${r.row ? '' : 'disabled'} aria-label="Điền ${esc(r.name)}"></td>
            <td><b>${esc(r.name)}</b><br><span>${esc(r.date)}</span></td>
            <td class="num">${fmt(r.iPriNom, 0)}/${fmt(r.iSecNom, 0)} A</td>
            <td class="num">${fmt(r.iPri, 2)} A / ${fmt(r.iSec * 1000, 3)} mA</td>
            <td class="num"><b>${fmt(r.ratio, 2)}</b></td>
            <td>${r.polarity === 'ok' ? 'OK' : r.polarity === 'wrong' ? '<span class="badge st-fail">Sai</span>' : '—'}</td>
            <td><select data-ticpc="row" data-f="${fi}" data-r="${ri}" aria-label="Hàng tỷ số cho ${esc(r.name)}"><option value="">— chọn hàng —</option>${rows.map(x => `<option value="${x.k}" ${x.k === r.row ? 'selected' : ''}>${esc(`${x.w}S1-${x.w}S${x.s}`)}${A.state.v[`ti.ratio.${x.k}.n`] ? ` (${esc(A.state.v[`ti.ratio.${x.k}.n`])})` : ''}</option>`).join('')}</select></td></tr>`;
        });
        h += '</tbody></table>';
      }
      h += '</section>';
    });
    const dup = PH.filter(p => files.filter(f => f.phase === p).length > 1);
    if (dup.length) h += `<div class="callout warn">Có nhiều file cùng pha ${dup.join(', ')} — file sau sẽ ghi đè file trước.</div>`;
    h += '<div class="row-actions end"><button class="btn" data-ticpc="cancel">Hủy</button><button class="btn primary" data-ticpc="apply">Điền vào biểu mẫu</button></div></div>';
    $('#cpcPanel').innerHTML = h;
  }

  async function apply() {
    const st = A.state;
    const res = TiImportCpc.writes(files, A.schema);
    const keys = Object.keys(res.writes);
    if (!keys.length) { A.toast('Chưa chọn cuộn hay tỷ số nào để điền', true); return; }
    const changed = keys.filter(k => String(st.v[k] ?? '').trim() && String(st.v[k]).trim() !== res.writes[k]);
    if (changed.length && !(await AppDialog.confirm(`${changed.length} ô đã có số liệu khác sẽ bị ghi đè. Tiếp tục?`, { ok: 'Ghi đè' }))) return;
    const more = res.cores > TiSchema.clampCores(st.cfg.cores);
    $('#cpcDialog').close();
    await A.track('Nhập XML CPC 100', () => {
      if (more) st.cfg.cores = res.cores;
      keys.forEach(k => { st.v[k] = res.writes[k]; });
    });
    A.rebuild(more);
    A.toast(`Đã điền ${res.filled.length} mục từ ${files.length} file CPC 100${more ? `; đã mở thêm tới ${res.cores} cuộn thứ cấp` : ''}.${res.skipped.length ? ` Lưu ý: ${res.skipped.join('; ')}.` : ''}`, !!res.skipped.length);
  }

  document.addEventListener('change', e => {
    const t = e.target;
    if (!t.dataset || !t.dataset.ticpc) return;
    const f = files[+t.dataset.f];
    if (t.dataset.ticpc === 'phase') { f.phase = t.value; render(); }
    if (t.dataset.ticpc === 'use') f.cards[+t.dataset.c].use = t.checked;
    if (t.dataset.ticpc === 'ruse') f.ratios[+t.dataset.r].use = t.checked;
    if (t.dataset.ticpc === 'row') { const r = f.ratios[+t.dataset.r]; r.row = t.value; r.use = !!t.value; render(); }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-ticpc]');
    if (!b || b.tagName !== 'BUTTON') return;
    if (b.dataset.ticpc === 'cancel') $('#cpcDialog').close();
    if (b.dataset.ticpc === 'apply') apply().catch(err => A.toast('Lỗi điền số liệu CPC 100: ' + err.message, true));
  });

  window.TiCpcImport = { open };
})();
