// Thư viện lớn không cần lúc mở app (Excel, zip, mã QR): tải nền sau khi app chạy (src/main.tsx), nơi dùng gọi
// `await Libs.need('XLSX')` trước — đã có thì chạy tiếp ngay, chưa có thì chờ tải.
(function () {
  'use strict';
  const LABEL = { XLSX: 'đọc / ghi Excel', JSZip: 'nén .zip', qrcode: 'tạo mã QR' };
  async function need(name) {
    if (window[name]) return window[name];
    try { if (window.loadLib) await window.loadLib(name); } catch (e) { /* báo chung bên dưới */ }
    if (!window[name]) throw new Error(`Chưa tải được thư viện ${LABEL[name] || name} — kiểm tra mạng rồi thử lại.`);
    return window[name];
  }
  window.Libs = { need };
})();
