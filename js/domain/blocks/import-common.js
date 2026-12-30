// Hàm dùng chung cho bộ đọc BBTN cũ (.docx / PDF → khối của ReportBlocks): trang 1 thông tin chung, ngày, số chế tạo 3 pha,
// đánh giá ở bảng hạng mục, và gán hàng số liệu cho khóa hàng của biểu mẫu khi PDF tách nhãn hàng thành nhiều dòng.
// Hàm thuần, không truy cập trình duyệt.
//   readHead(rows, v, HEAD, NEXT)     đọc nhãn "… (Project): X" ở các ô bảng trang 1 vào v
//   normDate(s)                       "05/02/2023", "ngày 5 tháng 2 năm 2023" → "05/02/2023" ('' nếu không đọc được)
//   serials(s)                        "A1, A2; A3" | "A1/A2/A3" | "Pha A: A1, Pha B: A2…" | "SN-4/...-5/...-6" → [A, B, C]
//   sumEval(rows)                     bảng hạng mục trang 1 → { số mục: 'Đạt' | 'Không đạt' }
//   titleType(text)                   tên biên bản ở trang 1 → mã loại thiết bị ('MBA', 'TI'…; '' nếu không rõ)
//   assignRows(rows, matchers, take)  hàng bảng → { khóa: [giá trị] }: nhãn khớp regex → khóa; hàng số không nhãn → khóa
//                                     của nhãn gần nhất phía trên (PDF: nhãn hai dòng, số nằm ở dòng giữa)
(function () {
  'use strict';

  const str = x => String(x ?? '').replace(/\s+/g, ' ').trim();
  const VAL = /^(Đạt|Không đạt|[-+>]?\s*\d+(?:[.,]\d+)?(?:\s*[/-]\s*\d+(?:[.,]\d+)?)?)$/i;
  const isVal = s => VAL.test(str(s));

  function normDate(s) {
    const t = String(s || '');
    let m = t.match(/(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4})/);
    if (!m) m = t.match(/ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})/i);
    return m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : '';
  }

  // Ghi chú, kết luận dài xuống nhiều dòng: đọc nối các dòng tiếp theo (cùng ô, hoặc hàng một ô ngay dưới ở PDF) tới khi gặp
  // nhãn khác, hàng ký tên hoặc dấu trang "((…))"
  const CONT = ['meta.remark', 'meta.conclusion'];
  const STOP = /^\(\(|^(Khánh Hòa|Người thực hiện|Đội trưởng|Tổ trưởng|GIÁM ĐỐC|TL\.|Các hạng mục|Điều kiện môi trường)/i;
  function readHead(rows, v, HEAD, NEXT) {
    const items = [];
    rows.forEach((row, ri) => row.forEach((cell, ci) => String(cell).split('\n').forEach((line, li) => items.push({ t: str(line), ri, ci, li, single: row.length === 1 }))));
    const take = (s, at) => HEAD.forEach(([k, re]) => {
      if (v[k]) return;
      const m = s.match(re);
      if (!m) return;
      let x = str(NEXT ? m[1].replace(NEXT, '') : m[1]);
      if (CONT.includes(k) && at >= 0) {
        for (let j = at + 1; j < items.length; j++) {
          const n = items[j], cur = items[j - 1];
          const same = n.ri === cur.ri && n.ci === cur.ci;
          if (!n.t) { if (same) continue; break; }
          if (!(same || (n.single && n.ri === cur.ri + 1)) || STOP.test(n.t) || HEAD.some(([, r]) => r.test(n.t))) break;
          x = str(`${x} ${n.t}`);
        }
      }
      if (x) v[k] = x;
    });
    items.forEach((it, i) => {
      const t = it.t;
      take(t, i);
      const rest = NEXT && t.match(NEXT);
      if (rest) take(str(rest[0]), -1);
      const tm = t.match(/\(Temp\.?\)\s*=\s*(-?[\d.,]+)/i); if (tm && !v['meta.ambT']) v['meta.ambT'] = tm[1];
      const hm = t.match(/\(Humidity\)\s*=\s*([\d.,]+)/i); if (hm && !v['meta.hum']) v['meta.hum'] = hm[1];
    });
    if (v['meta.date']) v['meta.date'] = normDate(v['meta.date']) || v['meta.date'];
  }

  function serials(s) {
    let sn = String(s || '').replace(/[;,.\s]+$/, '').split(/[,;]/).map(x => str(x).replace(/^Pha\s*[ABC]\s*:\s*/i, '')).filter(Boolean);
    if (sn.length === 1) { const sl = sn[0].split('/').map(str).filter(Boolean); if (sl.length === 3) sn = sl; }
    const base = sn[0] && sn[0].includes('-') ? sn[0].slice(0, sn[0].lastIndexOf('-')) : '';
    return sn.map(x => (/^\.{2,}/.test(x) && base ? x.replace(/^\.{2,}\s*-?/, `${base}-`) : x));
  }
  // số chế tạo trong v['meta.serial'] → meta.serial, serialB, serialC; trả số lượng đọc được
  function splitSerials(v) {
    const sn = serials(v['meta.serial']);
    delete v['meta.serial'];
    ['meta.serial', 'meta.serialB', 'meta.serialC'].forEach((k, i) => { if (sn[i]) v[k] = sn[i]; });
    return sn.length;
  }

  function sumEval(rows) {
    const out = {};
    rows.forEach(row => {
      const m = str(row[0]).match(/^(\d+)\.\s/);
      if (!m) return;
      const e = row.slice(1).map(str).find(t => /^(Đạt|Không đạt)$/i.test(t));
      if (e) out[m[1]] = /^Không/i.test(e) ? 'Không đạt' : 'Đạt';
    });
    return out;
  }

  // matchers: [[khóa, regex nhãn], …] theo thứ tự ưu tiên; take(row) → mảng giá trị (vị trí theo cột) hoặc null.
  // Giá trị đã có của một khóa không bị hàng sau ghi đè (PDF có thể lặp nhãn).
  function assignRows(rows, matchers, take) {
    const out = {};
    let pend = null;
    rows.forEach(row => {
      const vals = take(row) || [];
      const label = row.filter(c => !isVal(c)).map(str).join(' ');
      const hit = matchers.find(([, re]) => re.test(label));
      const key = hit ? hit[0] : pend;
      if (hit) pend = hit[0];
      if (!key || !vals.some(isVal)) return;
      if (!out[key]) out[key] = vals.map(str);
    });
    return out;
  }

  // Tên biên bản "BIÊN BẢN … THÍ NGHIỆM <thiết bị>" → mã loại: để báo khi người dùng chọn nhầm loại thiết bị
  const TITLES = [['MBA', /^may bi[ae]n ap/], ['TU', /^bi[ae]n dien ap|^may bi[ae]n dien ap/], ['TI', /^(?:may )?bi[ae]n dong/], ['MC', /^may cat/],
    ['DCL', /^dao cach ly|^dao tiep dia/], ['CSV', /^chong set/], ['KK', /^khang (?:dien )?kho/], ['KH', /^khang/]];
  function titleType(text) {
    const f = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/\s+/g, ' ');
    const m = f.match(/bien ban (?:kiem dinh va )?thi nghiem (.{0,40})/), hit = m && TITLES.find(([, re]) => re.test(m[1]));
    return hit ? hit[0] : '';
  }

  window.ImportCommon = { titleType, str, isVal, normDate, readHead, serials, splitSerials, sumEval, assignRows };
})();
