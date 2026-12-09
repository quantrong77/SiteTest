// TU: hộp thoại nhập tgδ, điện dung từ file .txt máy Doble M4000 (mục 6). Đọc bằng js/data/instruments/doble-m4000.js;
// ghép tầng tụ / sơ đồ ở js/domain/types/tu/import-m4000.js. Người dùng xem trước, đổi sơ đồ (nếu app đoán sai), rồi điền.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ok = Number.isFinite;
  const fmt = (x, d) => (ok(x) ? String(+x.toFixed(d)).replace('.', ',') : '—');
  let A = null, parsed = null, diag = 0, pick = '';

  const plan = () => TuImportM4000.plan(parsed, A.state.cfg, A.state.v, { diag, phaseMap: pick ? { A: pick } : null });

  async function open(file, app) {
    A = app;
    // file M4000 mã hóa ANSI (°C = 0xB0): đọc windows-1252
    parsed = DobleM4000.parse(new TextDecoder('windows-1252').decode(await file.arrayBuffer()), file.name);
    diag = 0; pick = '';
    const p = plan();
    if (!p.rows.length) { A.toast('File không có phép đo điện dung (pF) nào để điền mục 6', true); return; }
    diag = p.diag;
    render();
    $('#tuDobleDialog').showModal();
  }

  function render() {
    const p = plan(), m = parsed.meta, one = A.state.cfg.onePhase === '1';
    let h = `<div class="ad-body cpc"><h2 id="tuDobleTitle">Nhập tgδ, điện dung TU từ Doble M4000 (.txt)</h2>
      <p class="ad-lead">App lấy <b>%PF đo</b> (Meas. %PF, không lấy %PF hiệu chỉnh của máy), <b>C (pF)</b> và sơ đồ đo (GAR / UST) của từng tầng tụ,
      xếp theo số trong tên tầng: C11 / C1-1 là tầng dưới cùng (thường đo chung khối C2, “C11+C2”), C12, C13… lên trên. Tên tầng trên máy ghi vào cột “Đối tượng đo”.</p>
      <div class="cpc-file-head"><b>${esc(m.file)}</b><span>${esc([m.equipment, m.location, m.date && `${m.date} ${m.time || ''}`, m.airT && `không khí ${m.airT} °C`, m.oilT && `dầu ${m.oilT} °C`, m.humidity && `độ ẩm ${m.humidity} %`].filter(Boolean).join(' · '))}</span></div>
      <div class="fields"><div class="field" style="grid-column:span 2"><label for="tuDobleDiag">Sơ đồ đo tgδ</label><select id="tuDobleDiag" data-tudoble="diag" style="width:100%">
      ${Object.entries(TuSchema.DIAGRAMS).map(([k, l]) => `<option value="${k}" ${+k === p.diag ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
    if (one && p.phases.length > 1) {
      h += `<div class="field"><label for="tuDoblePh">Biên bản một máy — lấy pha của file</label><select id="tuDoblePh" data-tudoble="ph">${p.phases.map(x => `<option ${x === (pick || p.phases[0]) ? 'selected' : ''}>${x}</option>`).join('')}</select></div>`;
    }
    h += '</div>';
    if (String(p.diag) !== String(A.state.cfg.tgdDiag || '1')) h += `<div class="callout" role="status">Biểu mẫu sẽ đổi sang <b>${esc(TuSchema.DIAGRAMS[p.diag])}</b>; số liệu sơ đồ cũ vẫn giữ trong biên bản nhưng không hiện.</div>`;
    h += '<table class="ftable cpc-tbl"><thead><tr><th>Pha</th><th>Hàng</th><th>TT · tên trên máy</th><th>Sơ đồ</th><th>kV</th><th>%PF đo</th><th>C (pF)</th></tr></thead><tbody>';
    p.rows.forEach(r => {
      h += `<tr><td>${esc(r.ph)}</td><td>${esc(r.capName || 'Cả TU')}</td><td>${esc(r.it.no)} · ${esc(r.it.label)}</td><td>${esc(r.it.mode + (r.it.lead ? `-${r.it.lead}` : ''))}</td>`
        + `<td class="num">${fmt(r.it.kv, 2)}</td><td class="num">${fmt(r.it.pf, 3)}</td><td class="num">${fmt(r.it.cap, 2)}</td></tr>`;
    });
    h += '</tbody></table>';
    if (p.notes.length) h += `<div class="callout warn" role="status">${p.notes.map(esc).join('<br>')}</div>`;
    h += '<div class="row-actions" style="justify-content:flex-end"><button class="btn" data-tudoble="cancel">Hủy</button><button class="btn primary" data-tudoble="apply">Điền vào biểu mẫu</button></div></div>';
    $('#tuDoblePanel').innerHTML = h;
  }

  async function apply() {
    const st = A.state, p = plan();
    const keys = Object.keys(p.writes);
    if (!p.rows.length) { A.toast('Không có phép đo nào khớp sơ đồ đã chọn', true); return; }
    const changed = keys.filter(k => String(st.v[k] ?? '').trim() && String(st.v[k]).trim() !== p.writes[k]);
    if (changed.length && !confirm(`${changed.length} ô đã có số liệu khác sẽ bị ghi đè. Tiếp tục?`)) return;
    const cfgChanged = Object.keys(p.cfg).length > 0;
    $('#tuDobleDialog').close();
    await A.track('Nhập tgδ TU từ Doble M4000', () => {
      Object.assign(st.cfg, p.cfg);
      keys.forEach(k => { st.v[k] = p.writes[k]; });
    });
    A.rebuild(cfgChanged);
    A.toast(`Đã điền ${p.rows.length} phép đo tgδ / điện dung (${TuSchema.DIAGRAMS[p.diag]})${p.writes['tgd.t'] ? `, nhiệt độ đo ${p.writes['tgd.t']} °C` : ''}.`);
  }

  document.addEventListener('change', e => {
    const t = e.target;
    if (!t.dataset || !t.dataset.tudoble) return;
    if (t.dataset.tudoble === 'diag') diag = +t.value;
    if (t.dataset.tudoble === 'ph') pick = t.value;
    render();
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-tudoble]');
    if (!b || b.tagName !== 'BUTTON') return;
    if (b.dataset.tudoble === 'cancel') $('#tuDobleDialog').close();
    if (b.dataset.tudoble === 'apply') apply().catch(err => A.toast('Lỗi điền số liệu Doble: ' + err.message, true));
  });

  window.TuM4000Import = { open };
})();
