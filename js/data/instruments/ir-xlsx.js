// Đọc file Excel điện trở cách điện của đơn vị (.xlsx / .xls) → mảng sheet, mỗi sheet là mảng hàng (mảng ô).
// Ánh xạ vào biểu mẫu ở js/domain/types/mba/import-ir-xlsx.js.
(function () {
  'use strict';
  function read(buf) {
    const wb = XLSX.read(buf, { type: 'array' });
    return wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: '' }));
  }
  window.IrXlsxFile = { read };
})();
