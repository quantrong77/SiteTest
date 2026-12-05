// Gửi số liệu biên bản sang phiếu nhập QLTN của đơn vị.
// App dựng gói { tên ô: giá trị } (MbaQltn.payload) và chép vào bộ nhớ tạm. Trên trang QLTN, người dùng bấm dấu trang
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
  let last = null;
  function dialog() {
    let d = $('#qltnDialog');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'qltnDialog'; d.className = 'auth-dialog cpc-dialog'; d.setAttribute('aria-labelledby', 'qltnTitle');
      d.innerHTML = '<div class="ad-band"><span>Gửi sang QLTN</span><button class="ad-x" data-qltn="close" aria-label="Đóng">×</button></div><div id="qltnPanel"></div>';
      document.body.appendChild(d);
      d.addEventListener('click', onClick);
    }
    return d;
  }

  function open(App) {
    const { state, res, schema } = App;
    if (!window.MbaQltn || !MbaQltn.supports(schema)) {
      App.toast('Gửi sang QLTN hiện chỉ có cho mẫu MBA 3 pha 110–220 kV (phiếu QLTN "máy biến áp lực 220kV/500kV").', true); return;
    }
    const list = MbaQltn.values(state, res, schema);
    last = { App, payload: MbaQltn.payload(state, res, schema) };
    const rows = list.map(x => `<tr><td>${esc(x.label)}</td><td class="num">${esc(x.value === true ? '✓' : x.value)}</td><td><code>${esc(x.name.replace(/^LAB_MBA220_500_/, ''))}</code></td></tr>`).join('');
    $('#qltnPanel', dialog()).innerHTML = `<div class="ad-body cpc"><h2 id="qltnTitle">Gửi sang QLTN — ${list.length} ô có số liệu</h2>
      <ol class="hint-text" style="margin:0 0 8px 18px">
        <li>Lần đầu: kéo nút <a class="btn" data-qltn="bm" href="${esc(bookmarklet())}">Điền từ SiteTest</a> lên thanh dấu trang của Chrome (Ctrl+Shift+B để hiện thanh).</li>
        <li>Bấm <b>Chép dữ liệu</b> dưới đây.</li>
        <li>Trên QLTN, mở phiếu cần nhập (Thực hiện thí nghiệm), bấm dấu trang <b>Điền từ SiteTest</b>, dán (Ctrl+V) vào khung hiện ra.</li>
        <li>Kiểm tra các ô viền xanh, sửa nếu cần, rồi tự bấm <b>Ghi phiếu</b> trên QLTN.</li>
      </ol>
      <p class="hint-text">Phụ lục chụp sóng OLTC: bấm <b>Xuất phụ lục chụp sóng</b> rồi tự đính kèm tệp trên phiếu QLTN (khung <b>Tài liệu đính kèm</b> → Chọn file → Tải lên).</p>
      <p class="hint-text">Dấu trang chỉ ghi giá trị vào các ô đang mở trong trình duyệt của bạn như khi gõ tay; app không kết nối tới QLTN, không lưu hay ký phiếu. Giai đoạn này điền đầu phiếu, bảng hạng mục và mục 1–10; mục 11 (biến dòng chân sứ) nhập tay.</p>
      <div class="row-actions"><button class="btn primary" data-qltn="copy">Chép dữ liệu</button><button class="btn" data-qltn="copybm">Chép mã dấu trang</button>${state.att && state.att.oltc && Object.keys(state.att.oltc).length && App.exportOltcAppendix ? '<button class="btn" data-qltn="oltc" title="Tệp .docx riêng để đính kèm ở khung Tài liệu đính kèm trên phiếu QLTN">Xuất phụ lục chụp sóng</button>' : ''}</div>
      <div style="max-height:45vh;overflow:auto;margin-top:8px"><table class="tbl"><thead><tr><th>Mục</th><th>Giá trị</th><th>Ô QLTN</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
    dialog().showModal();
  }

  async function copy(text, okMsg) {
    try { await navigator.clipboard.writeText(text); last.App.toast(okMsg); } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      last.App.toast(ok ? okMsg : 'Trình duyệt không cho chép — thử lại.', !ok);
    }
  }

  function onClick(e) {
    const b = e.target.closest('[data-qltn]');
    if (!b || !last) return;
    const act = b.dataset.qltn;
    if (act === 'close') dialog().close();
    else if (act === 'bm') { e.preventDefault(); last.App.toast('Kéo nút này lên thanh dấu trang (không bấm ở đây), rồi dùng trên trang QLTN.'); }
    else if (act === 'copy') copy(JSON.stringify(last.payload), 'Đã chép dữ liệu — sang QLTN bấm dấu trang "Điền từ SiteTest" rồi dán.');
    else if (act === 'oltc') last.App.exportOltcAppendix();
    else if (act === 'copybm') copy(bookmarklet(), 'Đã chép mã dấu trang — tạo dấu trang mới, dán vào ô URL.');
  }

  window.QltnUI = { open, fillPage, bookmarklet };
})();
