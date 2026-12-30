// Đăng ký loại thiết bị Máy cắt (MC). Biến thể đầu tiên: máy cắt SF6 ≥110 kV (QĐ 1901 Điều 12 Bảng 19 mục II).
// Một BBTN cho một máy cắt 3 pha (số chế tạo chung, hoặc riêng từng pha với MC 500 kV); cấu hình số chỗ cắt mỗi pha 1–4,
// số bộ truyền động, PIR, tụ phân áp, kiểu truyền động. Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 4.
(function () {
  'use strict';

  function defaultCfg() {
    return {
      template: 'MC', variant: 'sf6',
      breaks: 1, drives: '3', trips: 2, pir: '', gradCap: '', mech: 'spring',
      // tiếp điểm phụ: 'A' dòng định mức 2–10 A (≤50 Ω) · 'B' 200 mA (≤1 Ω); số dòng bảng tiếp điểm phụ
      auxType: 'A', auxRows: 8,
      // giới hạn NSX nhập theo thiết bị (trống: tiêu chuẩn theo hãng; không có thì chỉ ghi nhận)
      mk: {},
      skip: {}, hdr: {}, decSep: ',',
    };
  }

  function normalizeCfg(saved) {
    const cfg = Object.assign(defaultCfg(), saved || {});
    cfg.template = 'MC';
    cfg.variant = 'sf6';
    cfg.breaks = McSchema.clampBreaks(cfg.breaks);
    cfg.drives = McSchema.drivesOf(cfg);
    cfg.trips = McSchema.tripsOf(cfg);
    cfg.pir = McSchema.on(cfg.pir) ? '1' : '';
    cfg.gradCap = McSchema.on(cfg.gradCap) ? '1' : '';
    cfg.mech = McSchema.MECHS[cfg.mech] ? cfg.mech : 'spring';
    cfg.auxType = cfg.auxType === 'B' ? 'B' : 'A';
    cfg.auxRows = Math.min(40, Math.max(1, Math.round(+cfg.auxRows) || 8));
    ['mk', 'hdr'].forEach(k => { cfg[k] = cfg[k] && typeof cfg[k] === 'object' ? Object.assign({}, cfg[k]) : {}; });
    cfg.skip = cfg.skip && typeof cfg.skip === 'object' ? Object.fromEntries(Object.entries(cfg.skip).filter(([, x]) => x === true)) : {};
    return cfg;
  }

  // Bảng 19 mục II — máy cắt SF6 (đối chiếu bản PDF gốc QĐ 1901, trang 35–36): cột Sau lắp đặt (SAT), 1 năm sau lắp đặt (Y1),
  // Định kỳ 1 / 3 / 6 năm (P1, P3, P6). Hạng mục của app gộp các mục Bảng 19:
  //   visual = mục 1 (bên ngoài: SAT, Y1, P3, P6) + mục 9 (đóng cắt bằng tay: SAT, Y1, P3) + mục 10 (bằng điện ở điện áp thấp: SAT, Y1, P6)
  //   ir = mục 2 (sơ cấp: SAT, Y1, P3) + mục 3 (mạch điều khiển: SAT, Y1, định kỳ theo mạch nhị thứ)
  //   coil = mục 4; motor = mục 5; timing = mục 12 + 13 (SAT, Y1, P3); aux = mục 14 (SAT, Y1, P6)
  //   sf6 = mục 6 (đồng hồ: SAT, Y1, P3) + mục 7 (độ ẩm, tinh khiết: SAT, Y1, P6) + mục 8 (SO2: P6); hyd = mục 16 (SAT, Y1, P3)
  //   hv = mục 15 (MC ≤35 kV, chỉ khi thay buồng dập hồ quang / thanh cách điện): không có trong chu kỳ của MC ≥110 kV
  //   cap = tụ phân áp, theo NSX (Điều 12 ghi chú): app xếp cùng chu kỳ đo thời gian
  const cycleMatrix = {
    visual: ['SAT', 'Y1', 'P3', 'P6'],
    ir: ['SAT', 'Y1', 'P3'],
    coil: ['SAT', 'Y1', 'P3'],
    motor: ['SAT', 'Y1', 'P3'],
    timing: ['SAT', 'Y1', 'P3'],
    aux: ['SAT', 'Y1', 'P6'],
    sf6: ['SAT', 'Y1', 'P3', 'P6'],
    cap: ['SAT', 'Y1', 'P3'],
    hv: [],
    hyd: ['SAT', 'Y1', 'P3'],
  };

  const R = McEvaluate.REF;
  const Q = 'QĐ 1901/QĐ-EVNNPT';
  const cite = x => x.replace(/^QĐ 1901 /, '');
  const references = {
    visual: [{ source: Q, cite: cite(R.mc) }, { source: Q, cite: cite(R.op) }], ir: [{ source: Q, cite: cite(R.ir) }],
    coil: [{ source: Q, cite: cite(R.nsx) }], motor: [{ source: Q, cite: cite(R.nsx) }],
    timing: [{ source: Q, cite: cite(R.sync) }, { source: Q, cite: cite(R.rc) }, { source: 'IEC 62271-100', cite: 'Thời gian vận hành máy cắt' }],
    aux: [{ source: Q, cite: cite(R.aux) }], sf6: [{ source: Q, cite: cite(R.sf6) }, { source: 'IEC 60480', cite: 'Khí SF6 đã qua sử dụng' }],
    cap: [{ source: Q, cite: cite(R.nsx) }], hv: [{ source: Q, cite: cite(R.hv) }], hyd: [{ source: Q, cite: cite(R.nsx) }],
  };

  EquipmentTypes.register({
    code: 'MC', label: 'Máy cắt', classCode: 'MC',
    // chưa có: số liệu xuất xưởng. File TM1800: js/domain/types/mc/import-tm1800.js
    features: { qltn: true, importReport: true, ocrSidecar: true },
    units: ['single'], groupKind: 'SET_3P',
    variants: [{ id: 'sf6', label: 'Máy cắt SF6 ≥110 kV', qd1901: 'Điều 12 Bảng 19 mục II' }],
    cycleMatrix,
    nameplate: ['meta.manuf', 'meta.type', 'meta.year', 'meta.voltage', 'meta.current', 'meta.isc', 'meta.mech'],
    criteriaKeys: Object.keys(QD.LIMIT_INFO).filter(k => QD.LIMIT_INFO[k].type === 'MC'),
    defaultCfg, normalizeCfg,
    editLabels: true, // cho sửa tên đối tượng đo, đề mục cột (EquipmentTypes.labelOverlay)
    buildSchema: cfg => McSchema.build(cfg),
    evaluate: (state, FX, schema, opts) => McEvaluate.evaluate(state, FX, schema, opts),
    autoConclusion: (res, schema, state) => McEvaluate.autoConclusion(res, schema, state),
    toRows: McRows,
    // Nhập BBTN máy cắt cũ dạng PDF (mẫu cũ của đơn vị hoặc BBTN app xuất): đọc toạ độ chữ (mc/import-report.js)
    importReport: (tpl, fileName) => McImportReport.read(tpl, fileName),
    importPdfReport: (pages, fileName, opts) => McImportReport.readPdf(pages, fileName, opts),
    // Xuất BBTN: mẫu trống của đơn vị (Template/MC, ngoài repo); bảng số liệu sinh theo cấu hình (mc/report.js)
    report: {
      fill: (tpl, o) => McReport.fill(tpl, o), check: tpl => McReport.check(tpl),
      filePrefix: 'MC', defaultReason: 'Sau lắp đặt', templateLabel: 'máy cắt', minTables: 1, stdTables: 1,
    },
    references,
  });
})();
