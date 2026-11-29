// Ghi Phụ lục biến dòng chân sứ vào mẫu phụ lục .docx của đơn vị (DocxTemplate đã mở): đi lần lượt đoạn văn / bảng của mẫu,
// nhận dạng phần (a–e), phía, pha bằng BctAppendix.classify, dựng lại hàng số liệu của từng bảng từ hàng mẫu (giữ định dạng,
// ô "Cuộn dây" gộp dọc theo CT). Bảng không có số liệu: giữ nhãn hàng của mẫu, xóa số (mẫu có thể chứa số liệu của máy khác).
(function () {
  'use strict';
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const kids = (el, name) => Array.from(el.childNodes).filter(n => n.nodeType === 1 && n.localName === name);
  const cells = tr => kids(tr, 'tc');
  const cellText = tc => (tc ? Array.from(tc.getElementsByTagNameNS(W, 't')).map(t => t.textContent).join('').trim() : '');
  const vMerge = tc => {
    const pr = tc && kids(tc, 'tcPr')[0], m = pr && kids(pr, 'vMerge')[0];
    return m ? (m.getAttributeNS(W, 'val') || 'continue') : '';
  };

  // Ghi một hàng: vals[i] → ô i (undefined: giữ nguyên ô của hàng mẫu)
  function setRow(doc, tr, vals) { cells(tr).forEach((tc, i) => { if (vals[i] !== undefined) doc.setCellText(tc, vals[i]); }); }
  function clearValues(doc, trs, from) { trs.forEach(tr => cells(tr).slice(from).forEach(tc => doc.setCellText(tc, ''))); }
  // Thay các hàng số liệu (data) bằng hàng mới dựng từ make(); không có hàng mới → xóa số, giữ nhãn (cột < from)
  function rebuild(doc, tbl, data, newRows, from) {
    if (!data.length) return;
    if (!newRows.length) { clearValues(doc, data, from); return; }
    newRows.forEach(tr => tbl.insertBefore(tr, data[0]));
    data.forEach(tr => tbl.removeChild(tr));
  }

  // a. cách điện: hàng "Cuộn k – (…)" + giá trị các pha
  function fillIr(doc, tbl, rows) {
    const trs = kids(tbl, 'tr'), data = trs.filter(tr => /^Cuộn\s*\d/i.test(cellText(cells(tr)[0])));
    const proto = data[0];
    rebuild(doc, tbl, data, rows.map(r => { const tr = proto.cloneNode(true); setRow(doc, tr, [r.label].concat(r.vals)); return tr; }), 1);
  }
  // b. từ hóa: cặp hàng "U(V)/ I(mA)" (U ba mốc) và "<đầu cuộn>" (I ba mốc)
  function fillEx(doc, tbl, rows) {
    const trs = kids(tbl, 'tr');
    if (trs.length < 2) return;
    const [pu, pi] = trs;
    const out = [];
    rows.forEach(r => {
      const u = pu.cloneNode(true), i = pi.cloneNode(true);
      setRow(doc, u, [undefined].concat(r.u)); setRow(doc, i, [r.tap].concat(r.i));
      out.push(u, i);
    });
    rebuild(doc, tbl, trs, out, 1);
  }
  // d. tỷ số / e. điện trở một chiều: hàng CT (ô gộp dọc theo CT) / đầu phân dòng / giá trị
  function fillCt(doc, tbl, rows) {
    const trs = kids(tbl, 'tr'), first = trs.findIndex(tr => /S\d+\s*-\s*S\d+/i.test(cellText(cells(tr)[1])));
    if (first < 0) return;
    const data = trs.slice(first);
    const start = data[0], cont = data.find(tr => vMerge(cells(tr)[0]) === 'continue');
    const out = rows.map((r, k) => {
      const same = k > 0 && rows[k - 1].ct === r.ct;
      // mẫu không có hàng nối ô gộp: mỗi hàng một ô CT riêng
      const tr = (same && cont ? cont : start).cloneNode(true);
      setRow(doc, tr, [same && cont ? '' : r.ct, r.tap].concat(r.vals));
      return tr;
    });
    // nhóm CT một hàng ở cuối bảng mẫu có thể là ô "restart" không có hàng nối: Word vẫn hiển thị đúng
    rebuild(doc, tbl, data, out, 2);
  }

  // Điền mẫu: M = BctAppendix.model(...), label = tên phụ lục trong BBTN (vd "PHỤ LỤC 2"). Trả về chính doc.
  function fill(doc, M, label) {
    const C = BctAppendix, RE = C.RE;
    const nodes = Array.from(doc.body.childNodes).filter(n => n.nodeType === 1);
    const info = new Map(nodes.filter(n => n.localName === 'p').map(p => [p, C.classify(doc.paraText(p))]));
    const sideOf = C.sideMap([...info.values()].filter(c => c && c.kv).map(c => c.kv));
    let part = null, side = null, ph = 0;
    const filled = { tables: 0, rows: 0 };
    nodes.forEach(n => {
      if (n.localName === 'p') {
        const c = info.get(n);
        if (!c) return;
        if (c.title && label) doc.setSlot(n, RE.title, label);
        if (c.visual && M.visual) doc.setSlot(n, RE.visual, M.visual);
        if (c.part) {
          part = c.part; side = null;
          if (part === 'ir' && M.tIr) doc.setSlot(n, RE.temp, M.tIr);
          if (part === 'dcr' && M.tDcr) doc.setSlot(n, RE.temp, M.tDcr);
        }
        if (c.side || c.kv) { side = c.side || sideOf(c.kv); ph = 0; }
        if (c.phase !== undefined) ph = c.phase;
        return;
      }
      if (n.localName !== 'tbl' || !side) return;
      let rows = null;
      if (part === 'ir') fillIr(doc, n, rows = M.ir[side] || []);
      else if (part === 'ex') { fillEx(doc, n, rows = (M.ex[side] || [])[ph] || []); ph++; }
      else if (part === 'ratio' || part === 'dcr') fillCt(doc, n, rows = M[part][side] || []);
      if (rows) { filled.tables++; filled.rows += rows.length; }
    });
    doc.bctFilled = filled;
    return doc;
  }

  // BBTN BCT rời: phần đầu (bảng đầu tiên: dự án, vị trí, hãng, năm, lý do, ngày, môi trường, hạng mục đã thí nghiệm),
  // rồi phần kết quả như phụ lục. H = BctAppendix.header(...)
  function fillReport(doc, M, H) {
    const RE = BctAppendix.HEAD_RE;
    const t0 = Array.from(doc.body.childNodes).find(n => n.nodeType === 1 && n.localName === 'tbl');
    if (t0) {
      Array.from(t0.getElementsByTagNameNS(W, 'p')).forEach(p => {
        const text = doc.paraText(p);
        Object.keys(RE).forEach(k => {
          if (!RE[k].test(text)) return;
          // nhiệt độ, độ ẩm: chỉ ghi khi có số liệu (giữ chỗ trống "…..")
          if ((k === 'temp' || k === 'hum') && !H.vals[k]) return;
          doc.setSlot(p, RE[k], H.vals[k] || '');
        });
      });
      kids(t0, 'tr').forEach(tr => {
        const tcs = cells(tr), id = BctAppendix.itemOf(cellText(tcs[0]));
        if (!id || tcs.length < 3) return;
        doc.setCellText(tcs[tcs.length - 2], H.items[id].tick);
        doc.setCellText(tcs[tcs.length - 1], H.items[id].ev);
      });
    }
    return fill(doc, M, null);
  }

  // Đọc số liệu từ BBTN BCT rời / phụ lục BCT (.docx theo mẫu): cùng cách nhận dạng phần, phía, pha như khi điền
  function read(doc) {
    const C = BctAppendix, RE = C.RE;
    const nodes = Array.from(doc.body.childNodes).filter(n => n.nodeType === 1);
    const info = new Map(nodes.filter(n => n.localName === 'p').map(p => [p, C.classify(doc.paraText(p))]));
    const sideOf = C.sideMap([...info.values()].filter(c => c && c.kv).map(c => c.kv));
    const R = { visual: '', tIr: '', tDcr: '', ir: {}, ratio: {}, dcr: {}, ex: {}, tables: 0 };
    const slot = (p, re) => { const m = re.exec(doc.paraText(p)); return m && m.groups ? m.groups.v.trim() : ''; };
    const push = (o, side, x) => { (o[side] = o[side] || []).push(x); };
    let part = null, side = null, ph = 0;
    nodes.forEach(n => {
      if (n.localName === 'p') {
        const c = info.get(n);
        if (!c) return;
        if (c.visual) R.visual = slot(n, RE.visual);
        if (c.part) {
          part = c.part; side = null;
          if (part === 'ir') R.tIr = slot(n, RE.temp);
          if (part === 'dcr') R.tDcr = slot(n, RE.temp);
        }
        if (c.side || c.kv) { side = c.side || sideOf(c.kv); ph = 0; }
        if (c.phase !== undefined) ph = c.phase;
        return;
      }
      if (n.localName !== 'tbl' || !side) return;
      const rows = kids(n, 'tr').map(tr => cells(tr).map(cellText));
      R.tables++;
      if (part === 'ir') rows.forEach(r => { const m = r[0].match(/^Cuộn\s*(\d+)/i); if (m) push(R.ir, side, { w: +m[1], vals: r.slice(1, 4) }); });
      else if (part === 'ex') {
        R.ex[side] = R.ex[side] || [];
        const list = (R.ex[side][ph] = []);
        for (let i = 0; i + 1 < rows.length; i += 2) {
          if (!/S\s*\d+\s*-\s*\d*\s*S\s*\d+/i.test(rows[i + 1][0])) continue;
          list.push({ tap: rows[i + 1][0], u: rows[i].slice(1, 4), i: rows[i + 1].slice(1, 4) });
        }
        ph++;
      } else if (part === 'ratio' || part === 'dcr') {
        let ct = '';
        rows.forEach(r => {
          if (!/^S\s*\d+\s*-\s*S\s*\d+$/i.test(r[1] || '')) return;
          if (r[0]) ct = r[0]; // ô gộp dọc: hàng nối để trống → CT của hàng trước
          push(R[part], side, { ct, tap: r[1].replace(/\s+/g, ''), vals: r.slice(2, part === 'ratio' ? 8 : 5) });
        });
      }
    });
    return R;
  }

  window.BctDocx = { fill, fillReport, read };
})();
