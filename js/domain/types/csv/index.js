// Đăng ký loại thiết bị Chống sét van (CSV). Biến thể: chống sét van không khe hở (oxit kim loại, QĐ 1901 Điều 15 Bảng 26
// mục II). Một BBTN cho một bộ 3 pha (số chế tạo riêng từng pha), mỗi pha 1–4 phần tử. Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 6.
(function () {
  'use strict';

  function defaultCfg() {
    return { template: 'CSV', variant: 'zno', elems: 2, skip: {}, hdr: {}, decSep: ',' };
  }

  function normalizeCfg(saved) {
    const cfg = Object.assign(defaultCfg(), saved || {});
    cfg.template = 'CSV';
    cfg.variant = 'zno';
    cfg.elems = CsvSchema.clampElems(cfg.elems);
    cfg.hdr = cfg.hdr && typeof cfg.hdr === 'object' ? Object.assign({}, cfg.hdr) : {};
    cfg.skip = cfg.skip && typeof cfg.skip === 'object' ? Object.fromEntries(Object.entries(cfg.skip).filter(([, x]) => x === true)) : {};
    return cfg;
  }

  // Bảng 26 mục II — CSV không khe hở (đối chiếu bản PDF gốc QĐ 1901, trang 43): cột Sau lắp đặt (SAT), 1 năm sau lắp đặt (Y1),
  // Định kỳ 1 / 3 năm (P1, P3); hạng mục chu kỳ 6 năm gồm hạng mục chu kỳ 3 năm (Điều 3). Hạng mục của app gộp các mục Bảng 26:
  //   visual = mục 1 (SAT, Y1, P3) + soi nhiệt độ 3 pha (tiêu chí sau bảng)
  //   ir = mục 2 phần chính (SAT, Y1, P3) + mục 3 phần đế (SAT, Y1)
  //   leak = mục 4 dòng rò tổng (SAT, Y1, P1 + sau giông bão, P3) + mục 7 thành phần điện trở (SAT, Y1, P1)
  //   ref = mục 5 (SAT, khi có nguồn phù hợp); counter = mục 6 (SAT, P3)
  //   loss = tổn hao công suất theo mẫu BBTN của đơn vị — không có trong Bảng 26 (làm khi cần, theo NSX)
  const cycleMatrix = {
    visual: ['SAT', 'Y1', 'P3', 'P6'],
    ir: ['SAT', 'Y1', 'P3', 'P6'],
    leak: ['SAT', 'Y1', 'P1', 'P3', 'P6'],
    ref: ['SAT'],
    counter: ['SAT', 'P3', 'P6'],
    loss: [],
  };

  const R = CsvEvaluate.REF;
  const Q = 'QĐ 1901/QĐ-EVNNPT';
  const cite = x => x.replace(/^QĐ 1901 /, '');
  const references = {
    visual: [{ source: Q, cite: cite(R.csv) }, { source: Q, cite: cite(R.temp) }], ir: [{ source: Q, cite: cite(R.ir) }],
    leak: [{ source: Q, cite: cite(R.leak) }, { source: Q, cite: cite(R.res) }, { source: 'IEC 60099-5', cite: 'Giám sát dòng rò chống sét van oxit kim loại' }],
    ref: [{ source: Q, cite: cite(R.nsx) }, { source: 'IEC 60099-4', cite: 'Điện áp tham chiếu' }], counter: [{ source: Q, cite: cite(R.counter) }],
    loss: [{ source: Q, cite: cite(R.nsx) }],
  };

  EquipmentTypes.register({
    code: 'CSV', label: 'Chống sét van', classCode: 'CSV',
    features: { importReport: true, ocrSidecar: true },
    units: ['single'], groupKind: 'SET_3P',
    variants: [{ id: 'zno', label: 'Chống sét van không khe hở', qd1901: 'Điều 15 Bảng 26 mục II' }],
    cycleMatrix,
    nameplate: ['meta.manuf', 'meta.type', 'meta.year', 'meta.voltage', 'meta.uc', 'meta.idn', 'meta.counter'],
    criteriaKeys: Object.keys(QD.LIMIT_INFO).filter(k => QD.LIMIT_INFO[k].type === 'CSV'),
    defaultCfg, normalizeCfg,
    editLabels: true,
    buildSchema: cfg => CsvSchema.build(cfg),
    evaluate: (state, FX, schema, opts) => CsvEvaluate.evaluate(state, FX, schema, opts),
    autoConclusion: (res, schema, state) => CsvEvaluate.autoConclusion(res, schema, state),
    toRows: CsvRows,
    // Xuất BBTN: mẫu trống của đơn vị (Template/CSV, ngoài repo); bảng số liệu sinh theo số phần tử (csv/report.js)
    report: {
      fill: (tpl, o) => CsvReport.fill(tpl, o), check: tpl => CsvReport.check(tpl),
      filePrefix: 'CSV', defaultReason: 'Định kỳ 3 năm', templateLabel: 'chống sét van', minTables: 1, stdTables: 1,
    },
    // Nhập BBTN cũ (.docx / PDF): csv/import-report.js
    importReport: (tpl, fileName) => CsvImportReport.read(tpl, fileName),
    importPdfReport: (pages, fileName, opts) => CsvImportReport.readPdf(pages, fileName, opts),
    references,
  });
})();
