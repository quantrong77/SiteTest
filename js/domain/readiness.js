// @ts-check
// Bảng kiểm "sẵn sàng so sánh" của một lần thí nghiệm (C105, bước 3 Khởi tạo): đủ thông tin để app so với xuất xưởng
// và lịch sử chưa, thiếu gì, sửa ở đâu. Hàm thuần: không đánh giá Đạt / Không đạt, chỉ chỉ ra điều kiện so sánh.
// Mức: ok — đủ; warn — có nhưng cần xem lại (vd đã tắt so XX dù có số liệu); todo — còn thiếu.
// fix: { nav } mở trang; { setup } mở bước của trình khởi tạo; { act } sửa nhanh tại chỗ (app xử lý).
(function () {
  'use strict';

  /**
   * @typedef {Object} ReadyInput
   * @property {string} serial
   * @property {string} date       ngày thí nghiệm (dd/mm/yyyy hoặc yyyy-mm-dd)
   * @property {string} reason
   * @property {string} vector     tổ đấu dây ghi trên biên bản
   * @property {boolean} noFactory biên bản đã chọn "Chưa có số liệu xuất xưởng"
   * @property {boolean} factoryAvail có số liệu xuất xưởng của đúng số chế tạo (file / CSDL), kể cả khi đang tắt
   * @property {boolean} [factory] loại thiết bị có chức năng số liệu xuất xưởng (mặc định có); không có → bỏ mục kiểm tra XX
   * @property {boolean} historyKnown đã tải được lịch sử (đã đăng nhập hoặc có bản lưu tạm)
   * @property {Array<{ session_id?: string, test_date?: string, kind?: string }>} history các dòng đo của lần trước
   * @property {string | null} [sessionId] phiên CSDL của biên bản đang mở (đã lưu) — không tính là lần trước
   */
  /** @typedef {{ label: string, nav?: string, setup?: string, act?: string }} Fix */
  /** @typedef {{ id: string, title: string, level: 'ok' | 'warn' | 'todo', text: string, fix?: Fix }} Check */

  const KIND = /** @type {Record<string, string>} */ ({ FAT: 'xuất xưởng', SAT: 'sau lắp đặt', PERIODIC: 'định kỳ', AFTER_REPAIR: 'sau sửa chữa', ABNORMAL: 'bất thường', SPARE: 'dự phòng' });
  const iso = (/** @type {string} */ d) => {
    const s = String(d || '').trim();
    const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : s.slice(0, 10);
  };
  const vn = (/** @type {string} */ d) => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(d || ''); };

  /** Các lần thí nghiệm trước (theo phiên), cũ → mới. Cùng điều kiện với TrendInline.series: bỏ phiên đang mở và lần đo
   * không trước ngày thí nghiệm của biên bản
   * @param {ReadyInput['history']} rows @param {string} date @param {string | null} [sessionId] */
  function sessions(rows, date, sessionId) {
    const until = iso(date);
    /** @type {Map<string, { date: string, kind: string }>} */
    const by = new Map();
    (rows || []).forEach(r => {
      const k = r.session_id || r.test_date || '';
      if (!k || (sessionId && r.session_id === sessionId) || (until && r.test_date && String(r.test_date) >= until)) return;
      if (!by.has(k)) by.set(k, { date: String(r.test_date || ''), kind: String(r.kind || '') });
    });
    return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
  }

  /** Danh sách phiên trong lịch sử của thiết bị để mở lại (thanh Phiên hiện tại): mọi phiên trừ phiên đang mở, mới → cũ
   * @param {Array<{ session_id?: string, test_date?: string, kind?: string }>} rows @param {string | null} [sessionId]
   * @returns {Array<{ id: string, date: string, kind: string, n: number }>} */
  function sessionList(rows, sessionId) {
    /** @type {Map<string, { id: string, date: string, kind: string, n: number }>} */
    const by = new Map();
    (rows || []).forEach(r => {
      const id = String(r.session_id || '');
      if (!id || id === sessionId) return;
      const s = by.get(id) || { id, date: String(r.test_date || ''), kind: String(r.kind || ''), n: 0 };
      s.n++;
      by.set(id, s);
    });
    return [...by.values()].sort((a, b) => b.date.localeCompare(a.date));
  }

  /** @param {ReadyInput} x @returns {Check[]} */
  function check(x) {
    /** @type {Check[]} */
    const out = [];
    const serial = String(x.serial || '').trim();
    out.push(serial ? { id: 'device', title: 'Thiết bị', level: 'ok', text: `Số chế tạo ${serial}` }
      : { id: 'device', title: 'Thiết bị', level: 'todo', text: 'Chưa chọn thiết bị / số chế tạo — không so được với xuất xưởng và lịch sử.', fix: { label: 'Chọn thiết bị', setup: 'device' } });

    const miss = [!String(x.date || '').trim() && 'ngày thí nghiệm', !String(x.reason || '').trim() && 'lý do thí nghiệm'].filter(Boolean);
    out.push(miss.length ? { id: 'test', title: 'Lần thí nghiệm', level: 'todo', text: `Thiếu ${miss.join(', ')} — cần để chọn mốc so sánh (lần trước, sau sửa chữa).`, fix: { label: 'Nhập lần thí nghiệm', setup: 'test' } }
      : { id: 'test', title: 'Lần thí nghiệm', level: 'ok', text: `${x.reason} · ${x.date}` });

    if (x.factory === false) { /* loại không có số liệu xuất xưởng */ } else if (x.noFactory) {
      out.push(x.factoryAvail
        ? { id: 'factory', title: 'Số liệu xuất xưởng', level: 'warn', text: 'Có số liệu xuất xưởng của máy nhưng biên bản đang chọn “Chưa có số liệu xuất xưởng” — Kht, PI, R60, tgδ… không được so với XX.', fix: { label: 'Bỏ chọn, so với XX', act: 'noFactoryOff' } }
        : { id: 'factory', title: 'Số liệu xuất xưởng', level: 'warn', text: 'Đã chọn “Chưa có số liệu xuất xưởng”: giá trị khởi đầu lấy theo lần sau lắp đặt / lần sớm nhất trong CSDL.', fix: { label: 'Nạp test report', nav: 'factory' } });
    } else {
      out.push(x.factoryAvail ? { id: 'factory', title: 'Số liệu xuất xưởng', level: 'ok', text: 'Có số liệu xuất xưởng của máy — so sánh với XX.' }
        : { id: 'factory', title: 'Số liệu xuất xưởng', level: 'todo', text: 'Chưa có số liệu xuất xưởng của máy (không dùng test report của máy khác).', fix: { label: 'Nạp test report', nav: 'factory' } });
    }

    const ss = sessions(x.history, x.date, x.sessionId);
    if (ss.length) {
      const last = ss[ss.length - 1];
      out.push({ id: 'history', title: 'Lịch sử thí nghiệm', level: 'ok', text: `${ss.length} lần trước; gần nhất: ${KIND[last.kind] || 'lần đo'} ${vn(last.date)}.`, fix: { label: 'Xem lịch sử', nav: 'history' } });
    } else if (x.historyKnown) {
      out.push({ id: 'history', title: 'Lịch sử thí nghiệm', level: 'todo', text: 'Chưa có lần thí nghiệm trước trong CSDL — xu hướng chỉ so được với xuất xưởng.', fix: { label: 'Nhập BBTN cũ', nav: 'importReport' } });
    } else {
      out.push({ id: 'history', title: 'Lịch sử thí nghiệm', level: 'todo', text: 'Chưa tải lịch sử (cần đăng nhập CSDL và có số chế tạo).', fix: { label: 'Đăng nhập CSDL', nav: 'db' } });
    }

    // Tổ đấu dây: chữ O (ô) không có trong ký hiệu — thường là số 0 gõ / OCR nhầm (vd YNaOd11)
    const vec = String(x.vector || '').trim();
    if (vec && /O/.test(vec)) out.push({ id: 'vector', title: 'Tổ đấu dây', level: 'warn', text: `“${vec}” có chữ O — ký hiệu tổ đấu dây dùng số 0 (vd ${vec.replace(/O/g, '0')}).`, fix: { label: `Sửa thành ${vec.replace(/O/g, '0')}`, act: 'vectorZero' } });
    return out;
  }

  window.Readiness = { check, sessions, sessionList };
})();
