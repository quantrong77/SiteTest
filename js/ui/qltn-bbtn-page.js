// Tải BBTN từ QLTN (X45): mã chạy trong tab QLTN qua dấu trang "Tải BBTN từ SiteTest" — đọc lưới biên bản, lưu danh sách
// (QLTNPACK_manifest_*.json), tải bản xem biên bản thành gói QLTNPACK_*.zip. Nhận trạm / loại: js/domain/qltn-bbtn.js (chép vào mã dấu trang).
// QLTN CHỈ ĐỌC: chỉ phân trang lưới và gọi đúng nút "Xem biên bản thí nghiệm" (kiểm lại title trước mỗi lần gọi); không bấm / gọi
// nút nào khác, không gửi biểu mẫu nào khác, không ghi bộ nhớ của trang QLTN. Khung nổi chỉ thêm vào màn hình trình duyệt, đóng là gỡ.
(function () {
  'use strict';
  // ---------------------------------------------------------------- chạy trong tab QLTN (mã tự chứa: không dùng biến ngoài hàm)
  /** Bộ đọc / tải trên trang QLTN. Nhận cấu hình và các hàm nhận trạm / loại (truyền vào để mã dấu trang tự chứa).
   * Chỉ ĐỌC: phân trang lưới (PF('grdEX').paginator) và gọi đúng nút có title VIEW — mọi nút khác bị từ chối. */
  function engine(cfg, fx) {
    var VIEWT = 'Xem biên bản thí nghiệm';
    var nf = function (s) { return String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim(); };
    var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var b = { rows: [], zips: [], err: [], done: 0, total: 0, state: '', log: [], stop: false, cfg: cfg };
    var idle = async function () {
      await sleep(300);
      for (var i = 0; i < 600; i++) { if (window.PrimeFaces && PrimeFaces.ajax.Queue.isEmpty()) return; await sleep(200); }
      throw 'Trang QLTN không trả lời (quá 2 phút)';
    };
    var grid = function () { return document.querySelectorAll('[id="formMain:grdEX_data"] > tr'); };
    var inScope = function (r) {
      if (!r.cat || cfg.cats.indexOf(r.cat) < 0) return false;
      if (r.sk) return true;
      return !!cfg.deleted && /Không tìm thấy|Kho\)?\s*$/i.test(r.tb.split('#').slice(1).join('#') || r.tb);
    };
    var grab = function (org) {
      var n = 0;
      grid().forEach(function (tr) {
        var c = Array.prototype.slice.call(tr.cells);
        if (c.length < 10) return;
        var bs = Array.prototype.slice.call(tr.querySelectorAll('button[onclick]')).map(function (x) {
          var s = x.getAttribute('onclick') || '';
          return { title: x.title, w: (s.match(/WorderID',value:'([^']*)/) || [])[1], t: (s.match(/TYPE',value:'([^']*)/) || [])[1] };
        });
        // Mã phiếu chỉ lấy từ nút Xem (không đọc tham số của các nút khác)
        var v = bs.filter(function (x) { return x.title === VIEWT; })[0] || {};
        var t = function (i) { return nf(c[i].innerText); };
        var r = { org: org, w: v.w, t: v.t, so: t(2), tb: t(3), dm: t(4), loai: t(5), ngay: t(6), btn: bs.map(function (x) { return x.title; }), green: /green/.test(c[1].innerHTML) };
        r.cat = fx.catOf(r.dm);
        var tb = r.tb, i = tb.indexOf('#'), q = i < 0 ? [] : tb.slice(i + 1).split('#');
        r.st = [nf(q[0] || ''), nf(q[1] || '')];
        var k = fx.stationOf(r.tb, cfg.stations);
        r.sk = k ? k.name : '';
        r.inn = inScope(r);
        b.rows.push(r); n++;
      });
      return n;
    };
    var unit = function () {
      var h = document.querySelector('.ui-tree .ui-state-highlight, .ui-tree .ui-treenode-selected > .ui-treenode-content');
      return h ? nf(h.innerText) : '';
    };
    /** Đọc hết các trang của lưới đang hiện (một đơn vị ở cây bên trái) */
    b.collect = async function () {
      var org = unit() || 'Đơn vị ' + (b.log.length + 1);
      try {
        if (!window.PF) throw 'Không thấy lưới biên bản — mở trang Tìm kiếm biên bản';
        var w = PF('grdEX');
        if (!w || !w.paginator) throw 'Không thấy lưới biên bản (grdEX)';
        b.state = 'Đang đọc ' + org;
        if (w.paginator.cfg.rows != 500) { w.paginator.setRowsPerPage(500); await idle(); }
        var pc = Math.max(1, w.paginator.cfg.pageCount), n = 0;
        b.rows = b.rows.filter(function (r) { return r.org !== org; });
        for (var p = 0; p < pc; p++) {
          if (w.paginator.cfg.page != p) { w.paginator.setPage(p); await idle(); }
          n += grab(org);
          await sleep(400);
        }
        var ok = n == w.paginator.cfg.rowCount;
        b.log = b.log.filter(function (x) { return x.org !== org; }).concat([{ org: org, n: n, of: w.paginator.cfg.rowCount, ok: ok }]);
        b.state = ok ? 'Đã đọc ' + org + ': ' + n + '/' + n + ' dòng' : 'LỆCH SỐ DÒNG ' + org + ': ' + n + '/' + w.paginator.cfg.rowCount + ' — đọc lại đơn vị này';
      } catch (e) { b.state = 'Lỗi: ' + e; }
      return b.state;
    };
    /** Số phiếu trong phạm vi theo trạm: có file / chưa có file */
    b.counts = function () {
      var m = {};
      b.rows.filter(function (r) { return r.inn; }).forEach(function (r) {
        var s = r.sk || '(chưa rõ trạm)';
        m[s] = m[s] || { file: 0, nofile: 0 };
        if (r.w && r.btn.indexOf(VIEWT) >= 0) m[s].file++; else m[s].nofile++;
      });
      return m;
    };
    // Gọi đúng nút Xem: lấy nút Xem đầu tiên trên lưới làm nguồn (cùng hành động cho mọi phiếu, khác mã phiếu) — kiểm lại title trước mỗi lần gọi
    var viewButton = function () {
      var x = document.querySelector('[id="formMain:grdEX_data"] button[title="' + VIEWT + '"]');
      if (!x || x.title !== VIEWT || !x.id) throw 'Lưới hiện tại không có nút Xem biên bản — bấm một đơn vị có phiếu rồi thử lại';
      return x;
    };
    var pdf = async function (r) {
      var src = viewButton(), s = src.id;
      var fd = new URLSearchParams();
      var fm = document.getElementById('formMain');
      new FormData(fm).forEach(function (v, k) { if (typeof v === 'string') fd.append(k, v); });
      fd.set('javax.faces.partial.ajax', 'true'); fd.set('javax.faces.source', s); fd.set('javax.faces.partial.execute', '@all');
      fd.set('javax.faces.partial.render', 'formMain:msgInfo'); fd.set(s, s); fd.set('WorderID', r.w); fd.set('TYPE', r.t);
      var t = await (await fetch(location.pathname, { method: 'POST', body: fd, credentials: 'same-origin', headers: { 'Faces-Request': 'partial/ajax', 'X-Requested-With': 'XMLHttpRequest' } })).text();
      var m = t.match(/callbackParam">([\s\S]*?)<\/extension/) || t.match(/ln="primefaces" type="args">([\s\S]*?)<\/extension/);
      var a = m && JSON.parse(m[1]);
      if (!a || !a.pfid) throw 'nopfid';
      var h = await (await fetch('/QLTN_Web/shared/system/S_ContentView.jsf?pfid=' + encodeURIComponent(a.pfid) + '&ftype=' + encodeURIComponent(a.ftype || ''), { credentials: 'same-origin' })).text();
      var o = new DOMParser().parseFromString(h, 'text/html').querySelector('object,embed,iframe');
      if (!o) throw 'noobj';
      return new Uint8Array(await (await fetch(o.getAttribute('data') || o.getAttribute('src'), { credentials: 'same-origin' })).arrayBuffer());
    };
    var T = new Uint32Array(256).map(function (_, i) { var c = i; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    var crc = function (u) { var c = ~0; for (var i = 0; i < u.length; i++) c = T[(c ^ u[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
    var zip = function (fs) {
      var P = [], C = [], off = 0, cs = 0, E = new TextEncoder();
      var D = function (n, f) { var d = new DataView(new ArrayBuffer(n)); f(function (o, v) { d.setUint32(o, v, true); }, function (o, v) { d.setUint16(o, v, true); }); return d; };
      fs.forEach(function (x) {
        var nb = E.encode(x[0]), u = x[1], c = crc(u), l = u.length, o0 = off;
        P.push(D(30, function (w, h) { w(0, 0x04034b50); h(4, 20); h(6, 0x800); w(14, c); w(18, l); w(22, l); h(26, nb.length); }), nb, u);
        C.push(D(46, function (w, h) { w(0, 0x02014b50); h(4, 20); h(6, 20); h(8, 0x800); w(16, c); w(20, l); w(24, l); h(28, nb.length); w(42, o0); }), nb);
        off += 30 + nb.length + l; cs += 46 + nb.length;
      });
      return new Blob(P.concat(C, [D(22, function (w, h) { w(0, 0x06054b50); h(8, fs.length); h(10, fs.length); w(12, cs); w(16, off); })]), { type: 'application/zip' });
    };
    var save = function (x, n) {
      var a = document.createElement('a'), u = URL.createObjectURL(x);
      a.href = u; a.download = n; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 6 * 3600000);
    };
    b.manifest = function () {
      var n = 'QLTNPACK_manifest_' + Date.now() + '.json';
      save(new Blob([JSON.stringify(b.rows)], { type: 'application/json' }), n);
      return n;
    };
    /** Danh sách cần tải: dán khóa "<WorderID>_<TYPE>" (bbtn.py todo) hoặc để trống = mọi phiếu trong phạm vi có file */
    b.todo = function (keys) {
      var K = keys && String(keys).trim() ? new Set(String(keys).trim().split(/\s+/)) : null;
      return b.rows.filter(function (r) { return r.w && r.btn.indexOf(VIEWT) >= 0 && (K ? K.has(r.w + '_' + r.t) : r.inn); });
    };
    b.run = async function (list, tag, size) {
      size = size || 100; b.stop = false; b.err = []; b.done = 0; b.total = list.length; b.state = 'Đang tải ' + tag;
      var fs = [], k = 0;
      var flush = function () { if (!fs.length) return; var n = 'QLTNPACK_' + tag + '_' + String(++k).padStart(3, '0') + '.zip'; save(zip(fs), n); b.zips.push(n); fs = []; };
      for (var i = 0; i < list.length; i++) {
        var r = list[i];
        if (b.stop) break;
        if (r.ok) { b.done++; continue; }
        for (var a = 0; a < 3 && !r.ok; a++) {
          try {
            var u = await pdf(r);
            if (u.length < 200) throw 'small';
            fs.push([r.w + '_' + r.t + (String.fromCharCode.apply(null, Array.prototype.slice.call(u, 0, 4)) === '%PDF' ? '.pdf' : '.bin'), u]);
            r.ok = 1; b.done++;
          } catch (e) { r.e = String(e); if (/nút Xem/.test(r.e)) { b.stop = true; b.state = r.e; break; } await sleep(1500 * (a + 1)); }
        }
        if (!r.ok && !b.stop) b.err.push(r.w + '_' + r.t);
        if (b.err.length > 50) { b.state = 'Dừng: quá nhiều lỗi (' + b.err.length + ')'; break; }
        if (fs.length >= size) flush();
      }
      flush();
      if (/^Đang tải/.test(b.state)) b.state = b.stop ? 'Đã dừng ' + tag + ': ' + b.done + '/' + b.total : 'Xong ' + tag + ': ' + b.done + '/' + b.total + (b.err.length ? ', lỗi ' + b.err.length : '');
      return b.state;
    };
    return b;
  }

  // Khung trên trang QLTN (dấu trang). Đóng khung chỉ ẩn khung; dữ liệu đã đọc giữ trong cửa sổ cho tới khi tải lại trang.
  function panel(make, fx) {
    var ID = 'sitetest-bbtn-panel', old = document.getElementById(ID);
    if (old) old.remove();
    var W = window, B = W.__sitetestBBTN || null;
    var box = document.createElement('div');
    box.id = ID;
    box.setAttribute('style', 'position:fixed;z-index:2147483647;right:16px;bottom:16px;width:380px;max-height:86vh;overflow:auto;background:#fff;color:#111;border:1px solid #94a3b8;border-radius:8px;box-shadow:0 8px 24px rgba(0,0,0,.25);font:13px/1.45 Arial,sans-serif;padding:12px');
    var btn = 'style="margin:4px 6px 0 0;padding:4px 10px;border:1px solid #64748b;border-radius:4px;background:#f8fafc;cursor:pointer"';
    box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center"><b>Tải BBTN từ SiteTest</b><button type="button" data-x style="border:0;background:none;font-size:18px;cursor:pointer">×</button></div>'
      + '<div style="color:#555;font-size:12px;margin:2px 0 8px">Chỉ đọc lưới và tải bản xem biên bản. Không thêm, sửa, xóa gì trên QLTN.</div>'
      + '<div data-cfgbox><div>1. Dán cấu hình đã chép từ SiteTest (Ctrl+V):</div><textarea data-cfg rows="2" style="width:100%;box-sizing:border-box;font:12px monospace" placeholder="Dán vào đây"></textarea></div>'
      + '<div data-cfginfo style="margin:4px 0"></div>'
      + '<div data-step2 style="display:none"><div style="margin-top:6px">2. Đặt <b>Từ ngày</b> (vd 01/01/2000), bấm <b>Tìm kiếm</b>, bấm một đơn vị ở cây bên trái, chờ lưới tải xong rồi:</div>'
      + '<button type="button" data-a="collect" ' + btn + '>Đọc đơn vị này</button><button type="button" data-a="manifest" ' + btn + '>Lưu danh sách</button>'
      + '<div data-log style="margin-top:6px;font-size:12px"></div>'
      + '<div style="margin-top:8px">3. Khóa cần tải (dán từ <code>bbtn.py todo</code>; để trống = mọi phiếu có file trong phạm vi):</div>'
      + '<textarea data-keys rows="2" style="width:100%;box-sizing:border-box;font:12px monospace"></textarea>'
      + '<button type="button" data-a="run" ' + btn + '>Tải</button><button type="button" data-a="stop" ' + btn + '>Dừng</button>'
      + '<div data-run style="margin-top:6px"></div></div>'
      + '<div data-state style="margin-top:6px;font-weight:bold"></div>';
    document.body.appendChild(box);
    var $ = function (s) { return box.querySelector(s); };
    var text = function (s, t) { $(s).textContent = t; };
    var draw = function () {
      if (!B) return;
      $('[data-cfgbox]').style.display = 'none';
      $('[data-step2]').style.display = '';
      text('[data-cfginfo]', 'Cấu hình: ' + B.cfg.stations.length + ' trạm, ' + B.cfg.cats.length + ' loại biên bản.');
      var lg = $('[data-log]'); lg.innerHTML = '';
      B.log.forEach(function (x) { var d = document.createElement('div'); d.textContent = (x.ok ? '✓ ' : '✗ ') + x.org + ': ' + x.n + '/' + x.of + ' dòng'; d.style.color = x.ok ? '#166534' : '#b91c1c'; lg.appendChild(d); });
      var c = B.counts(), names = Object.keys(c);
      if (names.length) {
        var t = document.createElement('table'); t.setAttribute('style', 'border-collapse:collapse;margin-top:4px;font-size:12px');
        t.innerHTML = '<tr><th style="text-align:left;padding:1px 6px 1px 0">Trạm</th><th style="padding:1px 6px">Có file</th><th style="padding:1px 6px">Chưa có file</th></tr>';
        B.cfg.stations.map(function (s) { return s.name; }).concat(names.filter(function (n) { return !B.cfg.stations.some(function (s) { return s.name === n; }); })).forEach(function (n) {
          var v = c[n] || { file: 0, nofile: 0 }, tr = document.createElement('tr');
          [n, v.file, v.nofile].forEach(function (x, i) { var td = document.createElement('td'); td.textContent = x; td.setAttribute('style', 'padding:1px 6px' + (i ? ';text-align:right' : '') + (!v.file && !v.nofile ? ';color:#b45309' : '')); tr.appendChild(td); });
          t.appendChild(tr);
        });
        lg.appendChild(t);
      }
      text('[data-run]', B.total ? 'Đã tải ' + B.done + '/' + B.total + ' · lỗi ' + B.err.length + ' · gói ' + B.zips.length : '');
      text('[data-state]', B.state || '');
    };
    var useCfg = function (raw) {
      var cfg;
      try { cfg = JSON.parse(String(raw).trim()); } catch (e) { text('[data-cfginfo]', 'Cấu hình dán không đúng định dạng.'); return; }
      if (!cfg || cfg.mark !== 'SITETEST-BBTN' || !cfg.stations || !cfg.cats) { text('[data-cfginfo]', 'Không phải cấu hình "Tải BBTN" của SiteTest.'); return; }
      B = W.__sitetestBBTN = make(cfg, fx);
      draw();
    };
    $('[data-x]').onclick = function () { box.remove(); };
    $('[data-cfg]').addEventListener('paste', function (e) { var t = e.clipboardData && e.clipboardData.getData('text'); if (t) { e.preventDefault(); useCfg(t); } });
    $('[data-cfg]').addEventListener('change', function (e) { useCfg(e.target.value); });
    var timer = null, busy = false, label = 0;
    box.addEventListener('click', async function (e) {
      var a = e.target && e.target.getAttribute && e.target.getAttribute('data-a');
      if (!a || !B) return;
      if (a === 'stop') { B.stop = true; return; }
      if (busy) return;
      busy = true; timer = setInterval(draw, 1000);
      try {
        if (a === 'collect') await B.collect();
        else if (a === 'manifest') B.state = 'Đã lưu ' + B.manifest() + ' vào thư mục tải về';
        else if (a === 'run') {
          var list = B.todo($('[data-keys]').value);
          if (!list.length) B.state = 'Không có phiếu cần tải (đọc đơn vị trước, hoặc khóa dán không có trong danh sách đã đọc)';
          else await B.run(list, String.fromCharCode(65 + (label++ % 26)) + Date.now().toString(36).slice(-4));
        }
      } finally { clearInterval(timer); busy = false; draw(); }
    });
    draw();
  }

  /** Mã dấu trang: tự chứa (hàm nhận trạm / loại, danh sách loại chép vào mã), không tải tệp nào từ ngoài */
  function bookmarklet() {
    const { CATS, plain, match1, stationOf, catOf } = window.QltnBbtn;
    const fx = `{catOf:${catOf.toString()},stationOf:${stationOf.toString()}}`;
    const helpers = `var CATS=${JSON.stringify(CATS)};var plain=${plain.toString()};var match1=${match1.toString()};`;
    const src = `(function(){${helpers}var fx=${fx};(${panel.toString()})(${engine.toString()},fx);})();`;
    return 'javascript:' + encodeURIComponent(src.replace(/\n\s*/g, '\n'));
  }

  window.QltnBbtnPage = { engine, panel, bookmarklet };
})();
