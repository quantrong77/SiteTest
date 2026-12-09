// MC: hộp thoại nhập file lưu trữ máy đo thời gian TM1800 (.arc). File chứa nhiều lần thử (mỗi lần một máy cắt);
// người dùng chọn lần thử, chọn lần ghi cho từng thao tác (mặc định lần ghi cuối có số), rồi điền bảng thời gian.
// Đọc bằng js/data/instruments/tm1800.js; quyết định ô cần ghi ở js/domain/types/mc/import-tm1800.js.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ok = Number.isFinite;
  const fmt = (x, d = 2) => (ok(x) ? x.toFixed(d).replace('.', ',') : '—');
  const PH = ['A', 'B', 'C'];
  // cột hiển thị trong bảng xem trước của từng nhóm
  const SHOW = { C: ['c'], O1: ['o'], O2: ['o'], CO: ['co'], OCO: ['dead', 'co'], OC: ['dead'] };
  let A = null, arc = null, ti = 0, picks = {}, use = {}, coilR = false, chMap = 'A', trips = 2;

  async function open(file, app) {
    A = app;
    arc = Tm1800.parse(await file.arrayBuffer(), file.name);
    arc.warnings.forEach(w => A.toast(w, true));
    if (!arc.tests.some(t => t.recs.length)) return;
    trips = McSchema.tripsOf(A.state.cfg);
    selectTest(McImportTm1800.guessTest(arc.tests, A.state.v));
    coilR = false;
    $('#tmDialog').showModal();
  }

  function selectTest(i) {
    ti = i;
    const t = arc.tests[ti];
    picks = McImportTm1800.defaults(t, trips);
    use = {};
    Object.keys(picks).forEach(k => { use[k] = picks[k] >= 0; });
    chMap = 'A';
    render();
  }

  function preview(rec, k) {
    const x = McImportTm1800.extract(rec);
    return PH.map(ph => {
      const vals = x.times.filter(t => t.ph === ph && SHOW[k].includes(t.col) && (t.b > 0 || !x.times.some(u => u.ph === ph && u.col === t.col && u.b > 0)));
      if (!vals.length) return '<td class="num muted">—</td>';
      return `<td class="num">${vals.map(t => `${SHOW[k].length > 1 ? `<span>${t.col === 'dead' ? 'ngừng' : 'CO'}</span> ` : ''}${t.b > 0 && vals.length > SHOW[k].length ? `<span>${ph}${t.b}${t.res ? 'R' : ''}:</span> ` : ''}${fmt(t.v, 2)}`).join('<br>')}</td>`;
    }).join('');
  }

  function render() {
    const t = arc.tests[ti];
    const g = McImportTm1800.groups(t, trips);
    const ch = McImportTm1800.channels(t);
    let h = `<div class="ad-body cpc"><h2 id="tmTitle">Nhập kết quả TM1800 — thời gian vận hành máy cắt</h2>
      <p class="ad-lead">File <b>${esc(arc.file)}</b>${arc.station ? ` · trạm “${esc(arc.station)}”` : ''} có ${arc.tests.length} lần thử. Chọn lần thử của máy cắt đang mở,
      rồi chọn lần ghi cho từng thao tác (mặc định lần ghi cuối có số). App điền thời gian đóng, cắt, tiếp xúc CO và ngừng tiếp xúc O–0,3 s–CO;
      độ không đồng thời tự tính. TM1800 không đo R tiếp xúc.</p>
      <div class="fields"><div class="field" style="grid-column:span 2"><label>Lần thử</label><select data-mctm="test" aria-label="Lần thử" style="width:100%">${arc.tests.map((x, i) => `<option value="${i}" ${i === ti ? 'selected' : ''} ${x.recs.length ? '' : 'disabled'}>${esc([x.id || `Lần thử ${x.folder}`, x.serial && `SCT ${x.serial}`, x.bay, x.desc, x.date].filter(Boolean).join(' — '))} (${x.recs.length} lần ghi)</option>`).join('')}</select></div>`;
    if (ch.length === 1) {
      h += `<div class="field"><label>Kênh ${ch[0]} của TM1800 ghi vào</label><select data-mctm="ph" aria-label="Pha đích">${PH.map(p => `<option value="${p}" ${p === chMap ? 'selected' : ''}>Pha ${p}</option>`).join('')}</select></div>`;
    }
    h += `<div class="field"><label>Số cuộn cắt</label><select data-mctm="trips" aria-label="Số cuộn cắt">${[1, 2].map(n => `<option value="${n}" ${n === trips ? 'selected' : ''}>${n} cuộn cắt</option>`).join('')}</select></div>`;
    h += '</div>';
    if (McImportTm1800.sharedTrip(t, trips)) {
      h += '<div class="callout warn">TM1800 ghi cuộn cắt 1 và cuộn cắt 2 cùng một kênh, file không phân biệt được. App lấy sẵn lần ghi cắt <b>đầu</b> cho cuộn 1 và lần ghi cắt <b>cuối</b> cho cuộn 2 — chọn lại theo thứ tự đã đo.</div>';
    }
    if (t.operator || t.spc) h += `<div class="hint-text">${t.operator ? `Người đo: ${esc(t.operator)}. ` : ''}${t.spc ? `Khai báo trên TM1800: ${t.spc.poles} pha, ${t.spc.breaks} chỗ cắt mỗi pha${t.spc.resistors ? ', có điện trở đóng trước' : ''}.` : ''}</div>`;
    h += '<table class="ftable cpc-tbl"><thead><tr><th></th><th>Thao tác</th><th>Lần ghi</th>' + PH.map(p => `<th>Pha ${p} (ms)</th>`).join('') + '<th>U điều khiển (V)</th></tr></thead><tbody>';
    McImportTm1800.GROUPS.filter(k => g[k]).forEach(k => {
      const idx = picks[k];
      const rec = idx >= 0 ? t.recs[idx] : null;
      const x = rec ? McImportTm1800.extract(rec) : null;
      const u = x ? [x.volts.close, x.volts.open].filter(ok).map(v => fmt(v, 1)).join(' / ') : '';
      h += `<tr class="${rec ? '' : 'muted'}"><td><input type="checkbox" data-mctm="use" data-k="${k}" ${use[k] && rec ? 'checked' : ''} ${rec ? '' : 'disabled'} aria-label="Điền ${esc(McImportTm1800.GROUP_NAME[k])}"></td>
        <td><b>${esc(McImportTm1800.GROUP_NAME[k])}</b></td>
        <td><select data-mctm="rec" data-k="${k}" aria-label="Lần ghi ${esc(McImportTm1800.GROUP_NAME[k])}">${g[k].map(i => {
          const r = t.recs[i], n = McImportTm1800.extract(r).n;
          return `<option value="${i}" ${i === idx ? 'selected' : ''} ${n ? '' : 'disabled'}>P${String(r.n).padStart(2, '0')} · ${esc(r.at)}${n ? '' : ' (không có số)'}</option>`;
        }).join('')}</select></td>
        ${rec ? preview(rec, k) : '<td class="num muted" colspan="3">Không có lần ghi hợp lệ</td>'}<td class="num">${u || '—'}</td></tr>`;
    });
    h += '</tbody></table>';
    h += `<label class="hint-text" style="display:flex;gap:.5em;align-items:center"><input type="checkbox" data-mctm="coil" ${coilR ? 'checked' : ''}>
      Ghi cả R cuộn đóng / cắt do TM1800 tính từ U/I (khác phép đo bằng cầu một chiều — mặc định không ghi)</label>`;
    h += '<div class="row-actions" style="justify-content:flex-end"><button class="btn" data-mctm="cancel">Hủy</button><button class="btn primary" data-mctm="apply">Điền vào biểu mẫu</button></div></div>';
    $('#tmPanel').innerHTML = h;
  }

  async function apply() {
    const st = A.state, t = arc.tests[ti];
    const chosen = {};
    Object.keys(picks).forEach(k => { chosen[k] = use[k] ? picks[k] : -1; });
    const ch = McImportTm1800.channels(t);
    const phaseMap = ch.length === 1 ? { [ch[0]]: chMap } : {};
    const res = McImportTm1800.writes(t, chosen, Object.assign({}, st.cfg, { trips: String(trips) }), st.v, { coilR, phaseMap });
    if (trips !== McSchema.tripsOf(st.cfg)) res.cfg.trips = String(trips);
    const keys = Object.keys(res.writes);
    if (!keys.some(k => k.startsWith('mc.'))) { A.toast('Chưa chọn thao tác nào có số liệu để điền', true); return; }
    const changed = keys.filter(k => String(st.v[k] ?? '').trim() && String(st.v[k]).trim() !== res.writes[k]);
    if (changed.length && !confirm(`${changed.length} ô đã có số liệu khác sẽ bị ghi đè. Tiếp tục?`)) return;
    const cfgKeys = Object.keys(res.cfg);
    $('#tmDialog').close();
    await A.track('Nhập file TM1800', () => {
      Object.assign(st.cfg, res.cfg);
      keys.forEach(k => { st.v[k] = res.writes[k]; });
    });
    A.rebuild(cfgKeys.length > 0);
    const more = [];
    if (res.cfg.breaks) more.push(`mở ${res.cfg.breaks} chỗ cắt mỗi pha`);
    if (res.cfg.trips) more.push(`đổi thành ${res.cfg.trips} cuộn cắt`);
    if (res.cfg.pir) more.push('bật điện trở đóng trước');
    A.toast(`Đã điền ${keys.filter(k => k.startsWith('mc.')).length} ô từ TM1800 (${t.id || `lần thử ${t.folder}`})${more.length ? `; đã ${more.join(', ')}` : ''}.${res.skipped.length ? ` Lưu ý: ${res.skipped.join('; ')}.` : ''}`, !!res.skipped.length);
  }

  document.addEventListener('change', e => {
    const el = e.target;
    if (!el.dataset || !el.dataset.mctm || !arc) return;
    const k = el.dataset.k;
    if (el.dataset.mctm === 'test') selectTest(+el.value);
    else if (el.dataset.mctm === 'ph') chMap = el.value;
    else if (el.dataset.mctm === 'use') use[k] = el.checked;
    else if (el.dataset.mctm === 'coil') coilR = el.checked;
    else if (el.dataset.mctm === 'trips') {
      trips = +el.value;
      const d = McImportTm1800.defaults(arc.tests[ti], trips);
      ['O1', 'O2'].forEach(x => { if (x in d) { picks[x] = d[x]; use[x] = d[x] >= 0; } else { delete picks[x]; delete use[x]; } });
      render();
    }
    else if (el.dataset.mctm === 'rec') { picks[k] = +el.value; use[k] = true; render(); }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-mctm]');
    if (!b || b.tagName !== 'BUTTON') return;
    if (b.dataset.mctm === 'cancel') $('#tmDialog').close();
    if (b.dataset.mctm === 'apply') apply().catch(err => A.toast('Lỗi điền số liệu TM1800: ' + err.message, true));
  });

  window.McTm1800Import = { open };
})();
