// Nhập hiện trường trên app (giai đoạn văn phòng): quy tắc giao biên bản cho hiện trường và chặn lưu đè số hiện trường.
// Hàm thuần, không biết CSDL / giao diện. Trạng thái hiện trường của biên bản: { phase: null|'open'|'done', rev, status }
// (CSDL: test_sessions.field_phase, field_rev — migration 20261222000100_field_sync.sql).
(function () {
  'use strict';

  const PHASE_TEXT = { open: 'Đang nhập ở hiện trường', done: 'Hiện trường đã báo xong' };
  const phaseText = p => PHASE_TEXT[p] || 'Chưa giao hiện trường';

  // Số liệu biểu mẫu so sánh được: ô có giá trị (chữ, bỏ khoảng trắng thừa) và hạng mục không thực hiện
  function dataOf(st) {
    const v = {}, skip = [];
    Object.entries((st && st.v) || {}).forEach(([k, x]) => {
      const s = x == null ? '' : String(x).replace(/\s+/g, ' ').trim();
      if (s !== '') v[k] = s;
    });
    Object.entries(((st && st.cfg) || {}).skip || {}).forEach(([k, on]) => { if (on) skip.push(k); });
    return { v, skip: skip.sort() };
  }
  // Các ô khác nhau giữa biên bản trên máy và bản trên CSDL (rỗng = giống)
  function diffKeys(local, remote) {
    const a = dataOf(local), b = dataOf(remote), out = [];
    new Set([...Object.keys(a.v), ...Object.keys(b.v)]).forEach(k => { if (a.v[k] !== b.v[k]) out.push(k); });
    if (a.skip.join('|') !== b.skip.join('|')) out.push('cfg.skip');
    return out.sort();
  }

  // Phần ngoài ô số liệu của biên bản: cấu hình thiết bị, đánh giá ghi tay, phụ lục, số liệu xuất xưởng nhập tay.
  // Khóa chọn trạm / ngăn (chỉ để tra danh mục) không tính. Dãy dài (dạng sóng, ảnh) chỉ lấy độ dài và vài điểm.
  const CFG_PICK = /^(skip|layout|bayId|pick[A-Z]\w*|eqClaim|eqTempSn)$/;
  function brief(x) {
    if (typeof x === 'string') return x.length > 400 ? [x.length, x.slice(0, 60), x.slice(-60)] : x;
    if (Array.isArray(x)) {
      if (x.length > 60 && typeof x[0] !== 'object') return [x.length, x[0], x[x.length >> 2], x[x.length >> 1], x[x.length - 1]];
      return x.map(brief);
    }
    if (x && typeof x === 'object') {
      const o = {};
      Object.keys(x).sort().forEach(k => { const y = brief(x[k]); if (!empty(y)) o[k] = y; });
      return o;
    }
    return x;
  }
  const empty = y => y === undefined || y === null || y === '' || (typeof y === 'object' && !Array.isArray(y) && !Object.keys(y).length);
  function restOf(st) {
    const cfg = {};
    Object.entries((st && st.cfg) || {}).forEach(([k, x]) => { if (!CFG_PICK.test(k)) cfg[k] = x; });
    return brief({ cfg, sum: (st && st.sum) || {}, att: (st && st.att) || {}, fxo: (st && st.fxo) || {} });
  }
  function hash(s) {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return `${s.length}-${h.toString(36)}`;
  }

  // Dấu số liệu (ô có giá trị, hạng mục bỏ) để biết biên bản đã sửa từ lần lưu / mở gần nhất chưa.
  // "<số liệu>|<cấu hình, đánh giá, phụ lục>"; dấu của bản app trước chỉ có phần số liệu
  function sig(st) {
    const d = dataOf(st), s = JSON.stringify([Object.entries(d.v).sort((a, b) => (a[0] < b[0] ? -1 : 1)), d.skip]);
    return hash(s) + '|' + hash(JSON.stringify(restOf(st)));
  }
  // Thay biên bản đang mở có làm mất số không: có dấu (state.sig) thì so dấu; biên bản cũ chưa có dấu: chỉ hỏi khi chưa lưu CSDL và có số
  function dirty(st) {
    if (!st) return false;
    if (st.sig) {
      const [v0, rest0] = String(st.sig).split('|'), [v1, rest1] = sig(st).split('|');
      if (v0 !== v1) return true;
      // biên bản chưa lưu CSDL: chỉ đổi cấu hình thì chưa có gì để mất, không hỏi
      return !!(rest0 && st.db && st.db.sessionId) && rest0 !== rest1;
    }
    if (st.db && st.db.sessionId) return false;
    return Object.keys(dataOf(st).v).some(k => !/^meta\.(date|time|reason)$/.test(k));
  }

  // Tình trạng lưu của biên bản đang mở: 'none' chưa lưu CSDL, 'dirty' đã lưu nhưng có sửa chưa lưu, 'saved' khớp bản đã lưu.
  // Phiếu hiện trường (db.field): từng ô đi theo hàng chờ, thanh hiện trường báo riêng
  function saveState(st) {
    if (!st || !st.db || !st.db.sessionId) return 'none';
    return !st.db.field && dirty(st) ? 'dirty' : 'saved';
  }
  // Dòng test_sessions vừa đọc → state.db của biên bản mở từ CSDL
  const dbOf = row => ({ sessionId: row.id, equipmentId: row.equipment_id, savedAt: row.updated_at, status: row.status || '',
    fieldPhase: row.field_phase || '', fieldRev: Number(row.field_rev) || 0 });
  // Giai đoạn của biên bản (tóm tắt trên thanh bên)
  function stageText(st) {
    const db = st && st.db;
    if (!db || !db.sessionId) return 'chưa lưu';
    if (db.status === 'final') return 'đã chốt';
    return db.field || db.fieldPhase ? 'hiện trường' : 'nháp';
  }

  // Giao / mở lại cho hiện trường: chỉ khi biên bản trên máy đã lưu đủ lên CSDL (người hiện trường nhận đúng bản văn phòng thấy)
  // → '' (được) hoặc lý do không được
  function assignBlock(local, remote, fs) {
    if (!local || !local.db || !local.db.sessionId) return 'Lưu biên bản lên CSDL (bản nháp) trước, rồi giao cho hiện trường.';
    if (!fs) return 'Không thấy biên bản trên CSDL (đã bị xóa?). Lưu lại biên bản.';
    if (fs.status !== 'draft') return 'Biên bản đã chốt: không giao nhập hiện trường.';
    const d = diffKeys(local, remote);
    if (d.length) return `Biên bản trên máy có ${d.length} ô khác bản trên CSDL: bấm Lưu lên CSDL (bản nháp) trước khi giao.`;
    if (dirty(local)) return 'Cấu hình thiết bị, đánh giá hoặc phụ lục trên máy đã sửa sau lần lưu gần nhất: bấm Lưu lên CSDL (bản nháp) trước khi giao.';
    return '';
  }

  // Lưu cả biên bản từ văn phòng: không lưu khi hiện trường đang nhập, hoặc khi hiện trường đã nhập thêm sau lần máy này lấy số
  // localRev: phiên bản hiện trường lúc máy này mở / lấy số (state.db.fieldRev). → '' hoặc lý do
  function saveBlock(fs, localRev) {
    if (!fs || !fs.phase) return '';
    if (fs.phase === 'open') {
      return 'Biên bản đang nhập ở hiện trường. Chờ hiện trường báo xong, hoặc bấm “Kết thúc hiện trường và lấy số về” ở trang CSDL, rồi mới lưu.';
    }
    if ((Number(fs.rev) || 0) > (Number(localRev) || 0)) {
      return 'Hiện trường đã nhập số sau lần máy này mở biên bản. Bấm “Lấy số hiện trường về máy này” ở trang CSDL trước khi lưu, để không ghi đè số hiện trường.';
    }
    return '';
  }

  window.FieldTrip = { CFG_PICK, phaseText, dataOf, diffKeys, sig, dirty, saveState, stageText, dbOf, assignBlock, saveBlock };
})();
