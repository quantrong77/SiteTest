// Nạp "Tiêu chuẩn theo hãng" (bảng maker_criteria) cho lớp nghiệp vụ MakerCriteria: từ CSDL khi đã đăng nhập, lưu bản sao
// trên máy để dùng khi offline; CSDL chưa chạy migration → giữ bảng mặc định trong mã nguồn. Lưu / xóa dòng: chỉ admin (RLS).
(function () {
  'use strict';
  const LS_KEY = 'bbtn-mba.makerCriteria';
  let missingTable = false;

  try {
    const c = LocalStore.getJSON(LS_KEY, null);
    if (c && Array.isArray(c.rows)) MakerCriteria.setRows(c.rows, 'cache');
  } catch (e) { /* bỏ qua */ }

  // true nếu đã tải từ CSDL
  async function load() {
    if (typeof DB === 'undefined' || !DB.user || !DB.client) return false;
    const rows = await DB.listMakerCriteria();
    missingTable = rows === null;
    if (missingTable) { MakerCriteria.reset(); return false; }
    MakerCriteria.setRows(rows, 'db');
    LocalStore.setJSON(LS_KEY, { at: new Date().toISOString(), rows });
    return true;
  }

  // rows: dòng đang có trên trang (có id = đã lưu); removed: id các dòng xóa
  async function save(rows, removed) {
    if (missingTable) throw new Error('CSDL chưa có bảng maker_criteria — chủ dự án cần chạy migration 20261208000200_maker_criteria.sql');
    // bảng đang hiện là bản mặc định / bản sao trên máy: dòng chưa gắn đúng id của CSDL → lưu sẽ thêm trùng
    if (MakerCriteria.source !== 'db') throw new Error('Chưa tải tiêu chuẩn theo hãng từ CSDL — đăng nhập rồi mở lại trang Bộ tiêu chí trước khi lưu');
    await DB.deleteMakerCriteria(removed || []);
    const r = await DB.saveMakerCriteria(rows);
    await load();
    return r;
  }

  window.MakerCriteriaRepo = { load, save, get missingTable() { return missingTable; } };
})();
