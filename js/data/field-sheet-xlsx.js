// Đọc file .xlsx tải từ Google Sheet "Phiếu hiện trường" (tools/gsheet): lấy các tab phiếu (ô A1 bắt đầu "#T|", bỏ tab mẫu
// MAU_…, phiếu đã xóa XOA_…) rồi đọc từng tab bằng FieldSheet.readSheet. File chỉ đọc trên máy, không gửi đi đâu.
// Ghi file danh mục thiết bị (.xlsx) để dán / nhập vào tab DM_THIETBI.
(function () {
  'use strict';

  // buf: ArrayBuffer → [{ name, sheet }] (sheet: kết quả FieldSheet.readSheet)
  function read(buf, decSep) {
    const wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true });
    const out = [];
    wb.SheetNames.forEach(name => {
      if (/^(MAU|XOA)_/.test(name)) return; // tab mẫu, phiếu đã xóa trên Google Sheet
      const ws = wb.Sheets[name];
      const a1 = ws && ws.A1 ? String(ws.A1.v) : '';
      if (!a1.startsWith('#T|')) return;
      const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '', blankrows: true });
      const sheet = FieldSheet.readSheet(aoa, decSep);
      if (sheet) out.push({ name, sheet });
    });
    return out;
  }

  // Danh mục cho DM_THIETBI → Blob .xlsx (một sheet, hàng đầu là tiêu đề cột)
  function catalogBlob(rows) {
    const ws = XLSX.utils.aoa_to_sheet([FieldSheet.CATALOG_HEAD].concat(rows));
    ws['!cols'] = FieldSheet.CATALOG_HEAD.map((_, i) => ({ wch: i === 8 ? 38 : i === 2 ? 34 : 18 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DM_THIETBI');
    const data = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  window.FieldSheetXlsx = { read, catalogBlob };
})();
