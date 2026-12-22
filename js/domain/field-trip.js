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

  // Giao / mở lại cho hiện trường: chỉ khi biên bản trên máy đã lưu đủ lên CSDL (người hiện trường nhận đúng bản văn phòng thấy)
  // → '' (được) hoặc lý do không được
  function assignBlock(local, remote, fs) {
    if (!local || !local.db || !local.db.sessionId) return 'Lưu biên bản lên CSDL (bản nháp) trước, rồi giao cho hiện trường.';
    if (!fs) return 'Không thấy biên bản trên CSDL (đã bị xóa?). Lưu lại biên bản.';
    if (fs.status !== 'draft') return 'Biên bản đã chốt: không giao nhập hiện trường.';
    const d = diffKeys(local, remote);
    if (d.length) return `Biên bản trên máy có ${d.length} ô khác bản trên CSDL: bấm Lưu lên CSDL (bản nháp) trước khi giao.`;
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

  window.FieldTrip = { phaseText, dataOf, diffKeys, assignBlock, saveBlock };
})();
