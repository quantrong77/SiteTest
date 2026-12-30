// Gửi số liệu biên bản sang phiếu nhập QLTN của đơn vị.
// App dựng gói { tên ô: giá trị } (phiếu theo loại thiết bị: MbaQltn / TiQltn .payload) và chép vào bộ nhớ tạm. Trên trang QLTN, người dùng bấm dấu trang
// "Điền từ SiteTest" và dán gói vào ô hiện ra: mã dấu trang (fillPage, chạy trong trình duyệt của người dùng) ghi giá trị
// vào các ô của phiếu đang mở như khi gõ tay rồi tô viền xanh các ô đã điền. Không gửi gì tới máy chủ QLTN, không bấm
// Ghi phiếu / Chuyển hoàn thành / Ký số; người dùng tự kiểm tra rồi lưu, ban hành trên QLTN.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------------------------------------------------------- chạy trên trang QLTN (mã tự chứa, không dùng biến ngoài)
  // data: gói từ app; win: cửa sổ trang QLTN. Duyệt khung con cùng nguồn (hộp thoại phiếu, từng mục nhập), tìm ô theo
  // name (hoặc id với tên bắt đầu "#"), ghi giá trị và phát sự kiện input/change để trang nhận như người dùng gõ.
  function fillPage(data, win) {
    var out = { filled: 0, same: 0, missing: [], bad: [], rounded: [], frames: 0 };
    if (!data || data.mark !== 'SITETEST-QLTN' || !data.values) { out.error = 'Không phải dữ liệu SiteTest (bấm "Chép dữ liệu" trong app rồi dán lại).'; return out; }
    var docs = [];
    (function walk(w, depth) {
      var d;
      try { d = w.document; if (!d || !d.getElementsByName) return; } catch (e) { return; }
      docs.push(d);
      var n = 0; try { n = w.frames.length; } catch (e) { n = 0; }
      for (var i = 0; i < n && depth < 5; i++) walk(w.frames[i], depth + 1);
    })(win, 0);
    out.frames = docs.length;
    var norm = function (s) { return String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase(); };
    var fire = function (el, type) {
      var W = (el.ownerDocument && el.ownerDocument.defaultView) || win;
      var E = W.Event || Event;
      el.dispatchEvent(new E(type, { bubbles: true }));
    };
    var setValue = function (el, v) {
      var proto = Object.getPrototypeOf(el), desc = proto && Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) desc.set.call(el, v); else el.value = v;
    };
    var rounded = null;
    var mark = function (el) { if (el.style) el.style.outline = '2px solid #16a34a'; };
    var setEl = function (el, val) {
      var tag = String(el.tagName || '').toLowerCase(), type = String(el.type || '').toLowerCase();
      if (el.disabled || el.readOnly) return 'bad';
      if (type === 'checkbox') {
        var want = val === true || val === 'true' || val === '✓';
        if (!!el.checked === want) return 'same';
        el.click(); mark(el); return 'ok';
      }
      if (tag === 'select') {
        var opts = el.options || [], want2 = norm(val), hit = -1, i;
        for (i = 0; i < opts.length && hit < 0; i++) if (norm(opts[i].text) === want2 || norm(opts[i].value) === want2) hit = i;
        for (i = 0; i < opts.length && hit < 0; i++) if (want2 && norm(opts[i].text).indexOf(want2) === 0) hit = i;
        if (hit < 0) return 'bad';
        if (el.selectedIndex === hit) return 'same';
        el.selectedIndex = hit; fire(el, 'change'); mark(el); return 'ok';
      }
      var v = String(val);
      if (type === 'number') { v = v.replace(',', '.'); if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(v)) return 'bad'; }
      // ô giới hạn số chữ số thập phân (ng-pattern của QLTN: …[0-9]{0} / {1,3} / {1,4}): làm tròn và báo lại
      var pat = el.getAttribute && el.getAttribute('ng-pattern'), dm = pat && pat.match(/\{(?:0|1,(\d+))\}/);
      if (dm && /^[-+]?\d*\.?\d+$/.test(v)) {
        var nd = dm[1] ? +dm[1] : 0, dec = (v.split('.')[1] || '').length;
        if (dec > nd) { var r0 = String(+(+v).toFixed(nd)); rounded = [v, r0]; v = r0; }
      }
      if (String(el.value) === v) return 'same';
      setValue(el, v);
      fire(el, 'input'); fire(el, 'change');
      // ô số của PrimeFaces (id …_input) giữ giá trị gửi đi ở ô ẩn …_hinput
      if (el.id && /_input$/.test(el.id) && el.ownerDocument) {
        var h = el.ownerDocument.getElementById(el.id.replace(/_input$/, '_hinput'));
        if (h) setValue(h, v.replace(',', '.'));
      }
      fire(el, 'blur');
      // trang dùng AngularJS: ô không qua kiểm tra của trang (giá trị không được nhận) → báo không ghi được
      try {
        var A = el.ownerDocument.defaultView.angular, c = A && A.element(el).controller('ngModel');
        if (c && c.$invalid) return 'bad';
      } catch (e) { c = null; }
      mark(el); return 'ok';
    };
    Object.keys(data.values).forEach(function (name) {
      var els = [];
      docs.forEach(function (d) {
        var list = name.charAt(0) === '#' ? [d.getElementById(name.slice(1))] : d.getElementsByName(name);
        for (var i = 0; i < list.length; i++) if (list[i]) els.push(list[i]);
      });
      if (!els.length) { out.missing.push(name); return; }
      rounded = null;
      var r = els.map(function (el) { try { return setEl(el, data.values[name]); } catch (e) { return 'bad'; } });
      if (rounded && r.indexOf('bad') < 0) out.rounded.push(name + ': ' + rounded[0] + ' → ' + rounded[1]);
      if (r.indexOf('ok') >= 0) out.filled++;
      else if (r.indexOf('same') >= 0) out.same++;
      else out.bad.push(name);
    });
    return out;
  }

  // Khung dán trên trang QLTN: dán gói (Ctrl+V) → điền → báo số ô. Đóng khung là gỡ khỏi trang.
  function panel(fill) {
    var ID = 'sitetest-qltn-panel', old = document.getElementById(ID);
    if (old) old.remove();
    var box = document.createElement('div');
    box.id = ID;
    box.setAttribute('style', 'position:fixed;z-index:2147483647;right:16px;bottom:16px;width:340px;background:#fff;color:#111;border:1px solid #94a3b8;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.25);font:13px/1.45 Arial,sans-serif;padding:12px');
    box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b>Điền từ SiteTest</b><button type="button" data-x style="border:0;background:none;font-size:18px;cursor:pointer">×</button></div>'
      + '<div data-msg>Mở phiếu cần nhập, bấm vào ô dưới rồi dán (Ctrl+V) dữ liệu đã chép từ app.</div>'
      + '<textarea data-in rows="3" style="width:100%;box-sizing:border-box;margin-top:6px;font:12px monospace" placeholder="Dán vào đây"></textarea>'
      + '<div data-out style="margin-top:6px;max-height:160px;overflow:auto"></div>'
      + '<div style="margin-top:6px;color:#555;font-size:12px">Chỉ điền ô trên màn hình. Kiểm tra lại rồi tự bấm Ghi phiếu.</div>';
    document.body.appendChild(box);
    var ta = box.querySelector('[data-in]'), outEl = box.querySelector('[data-out]');
    box.querySelector('[data-x]').onclick = function () { box.remove(); };
    var run = function (text) {
      var data;
      try { data = JSON.parse(String(text).trim()); } catch (e) { outEl.textContent = 'Dữ liệu dán không đúng định dạng.'; return; }
      var r = fill(data, window);
      if (r.error) { outEl.textContent = r.error; return; }
      var info = (data.serial ? 'Máy ' + data.serial + (data.date ? ' · ' + data.date : '') + '. ' : '');
      outEl.innerHTML = '';
      var p = document.createElement('div');
      p.textContent = info + 'Đã điền ' + r.filled + ' ô' + (r.same ? ', ' + r.same + ' ô đã đúng sẵn' : '') + (r.rounded.length ? ', làm tròn ' + r.rounded.length + ' ô theo số chữ số thập phân QLTN cho phép' : '') + '. Không tìm thấy ' + r.missing.length + ' ô, không ghi được ' + r.bad.length + ' ô.';
      outEl.appendChild(p);
      if (r.missing.length + r.bad.length + r.rounded.length) {
        var d = document.createElement('details'), s = document.createElement('summary'), pre = document.createElement('pre');
        s.textContent = 'Danh sách ô cần xem lại';
        pre.setAttribute('style', 'white-space:pre-wrap;font-size:11px;margin:4px 0');
        pre.textContent = r.missing.map(function (n) { return 'không có: ' + n; }).concat(r.bad.map(function (n) { return 'không ghi được: ' + n + ' = ' + data.values[n]; })).concat(r.rounded.map(function (n) { return 'làm tròn: ' + n; })).join('\n');
        d.appendChild(s); d.appendChild(pre); outEl.appendChild(d);
      }
    };
    ta.addEventListener('paste', function (e) {
      var t = e.clipboardData && e.clipboardData.getData('text');
      if (t) { e.preventDefault(); ta.value = ''; run(t); }
    });
    ta.focus();
  }

  // Mã dấu trang: một hàm tự chứa, không tải tệp nào từ ngoài
  function bookmarklet() {
    const src = `(function(){var fill=${fillPage.toString()};(${panel.toString()})(fill);})();`;
    return 'javascript:' + encodeURIComponent(src.replace(/\n\s*/g, '\n'));
  }

  // ---------------------------------------------------------------- hộp thoại trong app
  // Nạp QLTN nhiều lần: người dùng tích chọn hạng mục / từng ô cần điền. App nhớ trên máy các ô đã chép của từng biên bản
  // (giá trị + thời điểm) → lần sau mặc định chỉ chọn ô chưa chép hoặc đã đổi giá trị.
  const LS_SENT = 'bbtn-mba.qltnSent';
  const MAX_REC = 60;
  let last = null;
  const recKey = state => {
    const v = state.v || {};
    return (state.db && state.db.sessionId) || [v['meta.serial'], v['meta.date']].map(x => String(x || '').trim()).join('|');
  };
  const sentAll = () => LocalStore.getJSON(LS_SENT, {});
  function sentOf(key) { const r = sentAll()[key]; return (r && r.cells) || {}; }
  function saveSent(key, cells) {
    const all = sentAll();
    if (cells && Object.keys(cells).length) all[key] = { cells, at: Date.now() }; else delete all[key];
    // giữ các biên bản gần nhất
    const keys = Object.keys(all).sort((x, y) => (all[y].at || 0) - (all[x].at || 0));
    keys.slice(MAX_REC).forEach(k => delete all[k]);
    LocalStore.setJSON(LS_SENT, all);
  }
  const when = t => { const d = new Date(t); const p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const shown = v => (v === true ? '✓' : v);

  function dialog() {
    let d = $('#qltnDialog');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'qltnDialog'; d.className = 'auth-dialog cpc-dialog'; d.setAttribute('aria-labelledby', 'qltnTitle');
      d.innerHTML = '<div class="ad-band"><span>Gửi sang QLTN</span><button class="ad-x" data-qltn="close" aria-label="Đóng">×</button></div><div id="qltnPanel"></div>';
      document.body.appendChild(d);
      d.addEventListener('click', onClick);
      d.addEventListener('change', onChange);
    }
    return d;
  }

  // Phiếu QLTN của loại thiết bị đang lập (MBA: MbaQltn, TI: TiQltn, TU: TuQltn); không có / mẫu không hỗ trợ → null
  function formOf(state, schema) {
    const Q0 = window.QltnForms && QltnForms[EquipmentTypes.codeOf(state)];
    const Q = Q0 && Q0.formFor ? Q0.formFor(schema) : Q0;   // TU: phiếu kiểu tụ / kiểu cảm ứng
    return Q && Q.supports(schema) ? Q : null;
  }
  let Q = null;

  function open(App) {
    const { state, res, schema } = App;
    Q = formOf(state, schema);
    if (!Q) {
      App.toast('Gửi sang QLTN chưa có cho loại thiết bị / mẫu biên bản này (có: MBA 3 pha 110–220 kV, MBA 500 kV mẫu theo pha / tổ 3 máy một pha, biến dòng điện, biến điện áp kiểu tụ và kiểu cảm ứng).', true); return;
    }
    last = { App, open: new Set() };
    load(Q.phases && Q.phases(schema) ? (last.phase || 'A') : '');
    draw();
    dialog().showModal();
  }
  // Tổ 3 MBA một pha: mục theo máy (không tải, cách điện, tgδ, độ ẩm) lấy máy của pha chọn; ghi nhớ ô đã chép riêng từng pha
  const qOpts = () => ({ phase: last.phase || undefined, FX: last.App.FX || null, history: TrendInlineUI.history(), sessionId: (last.App.state.db || {}).sessionId });
  function load(phase) {
    const { state, res, schema } = last.App;
    last.phase = phase;
    const list = Q.values(state, res, schema, qOpts());
    const key = recKey(state) + (phase ? `#${phase}` : ''), sent = sentOf(key);
    Object.assign(last, { list, key, sent, groups: Q.groups(list, schema), pick: new Set(Q.defaultPick(list, sent)) });
  }
  function phaseHTML() {
    const phs = Q.phases && Q.phases(last.App.schema);
    if (!phs) return '';
    const ps = last.App.state.cfg.ps || {};
    return `<div class="row-actions"><label>Máy của pha <select data-qltn-phase>${phs.map(p => `<option value="${p}" ${p === last.phase ? 'selected' : ''}>${p}${ps[p] ? ' – ' + esc(ps[p]) : ''}</option>`).join('')}</select></label>`
      + '<span class="hint-text">Mục 2 (không tải), 3 (cách điện), 6 (tgδ cuộn dây), 10 (độ ẩm), sứ trung tính và OLTC lấy số liệu máy này; '
      + 'mục 7 (R một chiều), 8 (tỷ số biến), sứ cao / trung / hạ áp ghi cả 3 pha như BBTN riêng từng pha.</span></div>';
  }

  function groupHTML(g) {
    const rows = last.list.filter(x => x.group === g.id);
    const n = rows.filter(x => last.pick.has(x.name)).length;
    const st = rows.reduce((a, x) => { a[Q.statusOf(x, last.sent)]++; return a; }, { new: 0, changed: 0, sent: 0 });
    const info = [st.new && `${st.new} mới`, st.changed && `${st.changed} đã đổi`, st.sent && `${st.sent} đã chép`].filter(Boolean).join(' · ');
    const body = rows.map(x => {
      const s = Q.statusOf(x, last.sent), p = last.sent[x.name];
      const tag = s === 'sent' ? `<span class="badge st-info" title="Đã chép lúc ${esc(when(p.at))}">Đã chép ${esc(when(p.at))}</span>`
        : s === 'changed' ? `<span class="badge st-warn" title="Lần chép ${esc(when(p.at))}: ${esc(p.v)}">Đã đổi (trước: ${esc(p.v === 'true' ? '✓' : p.v)})</span>`
          : '<span class="badge st-none">Chưa chép</span>';
      return `<tr><td><input type="checkbox" data-qpick="${esc(x.name)}" ${last.pick.has(x.name) ? 'checked' : ''} aria-label="${esc(x.label)}"></td><td>${esc(x.label)}</td><td class="num">${esc(shown(x.value))}</td><td>${tag}</td><td><code>${esc(x.name.replace(Q.FORM + '_', ''))}</code></td></tr>`;
    }).join('');
    return `<details class="qltn-grp" data-qgrp-box="${g.id}" ${last.open.has(g.id) ? 'open' : ''}><summary><label><input type="checkbox" data-qgrp="${g.id}" ${n === rows.length ? 'checked' : ''} data-mixed="${n > 0 && n < rows.length ? 1 : 0}"> <b>${esc(g.label)}</b></label>`
      + ` <span class="hint-text">— chọn ${n}/${rows.length} ô${info ? ' · ' + info : ''}</span></summary>`
      + `<table class="tbl"><thead><tr><th></th><th>Mục</th><th>Giá trị</th><th>Lần chép trước</th><th>Ô QLTN</th></tr></thead><tbody>${body}</tbody></table></details>`;
  }

  function draw() {
    const { App, list } = last, state = App.state;
    const nPick = list.filter(x => last.pick.has(x.name)).length;
    const nSent = list.filter(x => Q.statusOf(x, last.sent) === 'sent').length;
    $('#qltnPanel', dialog()).innerHTML = `<div class="ad-body cpc"><h2 id="qltnTitle">Gửi sang QLTN — ${list.length} ô có số liệu</h2>
      <p class="hint-text">Phiếu QLTN: <b>${esc(Q.title)}</b>.${list.skipped && list.skipped.length ? ` Không có ô trên phiếu: ${esc(list.skipped.join('; '))}.` : ''}</p>
      <ol class="hint-text qltn-steps">
        <li>Lần đầu: kéo nút <a class="btn" data-qltn="bm" href="${esc(bookmarklet())}">Điền từ SiteTest</a> lên thanh dấu trang của Chrome (Ctrl+Shift+B để hiện thanh).</li>
        <li>Tích chọn hạng mục / ô cần điền bên dưới, bấm <b>Chép dữ liệu</b>.</li>
        <li>Trên QLTN, mở phiếu cần nhập (Thực hiện thí nghiệm), bấm dấu trang <b>Điền từ SiteTest</b>, dán (Ctrl+V) vào khung hiện ra.</li>
        <li>Kiểm tra các ô viền xanh, sửa nếu cần, rồi tự bấm <b>Ghi phiếu</b> trên QLTN.</li>
      </ol>
      <p class="hint-text">Nạp nhiều lần: app nhớ trên máy này các ô đã chép của biên bản. Lần sau mặc định chỉ chọn ô <b>chưa chép</b> hoặc <b>đã đổi giá trị</b>; ô đã chép đúng giá trị thì bỏ chọn (tích lại nếu muốn điền lại).</p>
      ${phaseHTML()}
      <div class="row-actions"><button class="btn" data-qltn="pickNew" title="Ô chưa chép hoặc đã đổi giá trị so với lần chép trước">Chọn ô chưa chép / đã đổi</button><button class="btn" data-qltn="pickAll">Chọn tất cả</button><button class="btn" data-qltn="pickNone">Bỏ chọn tất cả</button>${nSent || Object.keys(last.sent).length ? '<button class="btn" data-qltn="forget" title="Xóa ghi nhớ các ô đã chép của biên bản này (trên máy này)">Quên lần chép trước</button>' : ''}</div>
      <div class="qltn-groups">${last.groups.map(groupHTML).join('')}</div>
      <div class="row-actions"><button class="btn primary" data-qltn="copy" ${nPick ? '' : 'disabled'}>Chép dữ liệu (${nPick} ô đã chọn)</button><button class="btn" data-qltn="copybm">Chép mã dấu trang</button>${state.att && state.att.oltc && Object.keys(state.att.oltc).length && App.exportOltcAppendix ? '<button class="btn" data-qltn="oltc" title="Tệp .docx riêng để đính kèm ở khung Tài liệu đính kèm trên phiếu QLTN">Xuất phụ lục chụp sóng</button>' : ''}</div>
      <p class="hint-text">Phụ lục chụp sóng OLTC: bấm <b>Xuất phụ lục chụp sóng</b> rồi tự đính kèm tệp trên phiếu QLTN (khung <b>Tài liệu đính kèm</b> → Chọn file → Tải lên).</p>
      <p class="hint-text">Dấu trang chỉ ghi giá trị vào các ô đang mở trong trình duyệt của bạn như khi gõ tay; app không kết nối tới QLTN, không lưu hay ký phiếu. “Đã chép” là đã chép vào bộ nhớ tạm, app không biết phiếu QLTN đã ghi hay chưa. ${esc([Q.note, Q.noteFor && Q.noteFor(last.App.schema)].filter(Boolean).join(' '))}</p></div>`;
    dialog().querySelectorAll('[data-mixed="1"]').forEach(el => { el.indeterminate = true; });
  }

  async function copy(text, okMsg) {
    try { await navigator.clipboard.writeText(text); last.App.toast(okMsg); return true; } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      last.App.toast(ok ? okMsg : 'Trình duyệt không cho chép — thử lại.', !ok);
      return ok;
    }
  }

  function keepOpen() { last.open = new Set([...dialog().querySelectorAll('details[data-qgrp-box][open]')].map(d => d.dataset.qgrpBox)); }
  function setPick(names) { keepOpen(); last.pick = new Set(names); draw(); }

  function onChange(e) {
    if (!last) return;
    const one = e.target.closest('[data-qpick]'), grp = e.target.closest('[data-qgrp]');
    if (e.target.matches('[data-qltn-phase]')) { keepOpen(); load(e.target.value); draw(); return; }
    if (one) { if (one.checked) last.pick.add(one.dataset.qpick); else last.pick.delete(one.dataset.qpick); keepOpen(); draw(); }
    else if (grp) {
      last.list.filter(x => x.group === grp.dataset.qgrp).forEach(x => { if (grp.checked) last.pick.add(x.name); else last.pick.delete(x.name); });
      keepOpen(); draw();
    }
  }

  async function onClick(e) {
    const b = e.target.closest('[data-qltn]');
    if (!b || !last) return;
    const act = b.dataset.qltn, App = last.App, { state, res, schema } = App;
    if (act === 'close') dialog().close();
    else if (act === 'bm') { e.preventDefault(); App.toast('Kéo nút này lên thanh dấu trang (không bấm ở đây), rồi dùng trên trang QLTN.'); }
    else if (act === 'pickNew') setPick(Q.defaultPick(last.list, last.sent));
    else if (act === 'pickAll') setPick(last.list.map(x => x.name));
    else if (act === 'pickNone') setPick([]);
    else if (act === 'forget') { last.sent = {}; saveSent(last.key, null); setPick(last.list.map(x => x.name)); App.toast('Đã quên các lần chép trước của biên bản này.'); }
    else if (act === 'copy') {
      const names = last.list.filter(x => last.pick.has(x.name)).map(x => x.name);
      if (!names.length) { App.toast('Chưa chọn ô nào.', true); return; }
      const ok = await copy(JSON.stringify(Q.payload(state, res, schema, names, qOpts())), `Đã chép ${names.length} ô — sang QLTN bấm dấu trang "Điền từ SiteTest" rồi dán.`);
      if (ok) { last.sent = Q.markSent(last.sent, last.list, names, Date.now()); saveSent(last.key, last.sent); keepOpen(); draw(); }
    }
    else if (act === 'oltc') App.exportOltcAppendix();
    else if (act === 'copybm') copy(bookmarklet(), 'Đã chép mã dấu trang — tạo dấu trang mới, dán vào ô URL.');
  }

  window.QltnUI = { open, fillPage, bookmarklet, formOf };
})();
