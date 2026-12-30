// Đăng ký loại thiết bị Kháng điện khô (kháng lõi không khí, KK), QĐ 1901 Điều 16 Bảng 27: kháng trung tính (nhiều tầng
// T1, T1+T2, …) và kháng hạn dòng (pha A, B, C). Một BBTN cho một kháng trung tính hoặc một bộ kháng hạn dòng 3 pha.
(function () {
  'use strict';

  function defaultCfg() {
    return { template: 'KK', variant: 'ki', taps: 3, skip: {}, hdr: {}, rowLbl: {}, decSep: ',' };
  }

  function normalizeCfg(saved) {
    const cfg = Object.assign(defaultCfg(), saved || {});
    cfg.template = 'KK';
    cfg.variant = KkSchema.kindOf(cfg);
    cfg.taps = KkSchema.tapsOf(cfg);
    cfg.hdr = cfg.hdr && typeof cfg.hdr === 'object' ? Object.assign({}, cfg.hdr) : {};
    cfg.rowLbl = cfg.rowLbl && typeof cfg.rowLbl === 'object' ? Object.assign({}, cfg.rowLbl) : {};
    cfg.skip = cfg.skip && typeof cfg.skip === 'object' ? Object.fromEntries(Object.entries(cfg.skip).filter(([, x]) => x === true)) : {};
    return cfg;
  }

  // Bảng 27 (QĐ 1901 Điều 16): 4 hạng mục, cột Sau lắp đặt, 1 năm sau lắp đặt, Định kỳ 3 năm; chu kỳ 6 năm gồm hạng mục
  // chu kỳ 3 năm (Điều 3). Trở kháng: nếu có điều kiện đo ở 75 °C.
  const cycleMatrix = {
    visual: ['SAT', 'Y1', 'P3', 'P6'],
    ir: ['SAT', 'Y1', 'P3', 'P6'],
    dcr: ['SAT', 'Y1', 'P3', 'P6'],
    imp: ['SAT', 'Y1', 'P3', 'P6'],
  };

  const R = KkEvaluate.REF;
  const Q = 'QĐ 1901/QĐ-EVNNPT';
  const cite = x => x.replace(/^QĐ 1901 /, '');
  const references = {
    visual: [{ source: Q, cite: cite(R.kk) }], ir: [{ source: Q, cite: cite(R.nsx) }],
    dcr: [{ source: Q, cite: cite(R.dcr) }], imp: [{ source: Q, cite: cite(R.imp) }, { source: 'IEC 60076-6', cite: 'Kháng điện (Reactors)' }],
  };

  EquipmentTypes.register({
    code: 'KK', label: 'Kháng điện khô', classCode: 'KK',
    features: { importReport: true, ocrSidecar: true },
    units: ['single'], groupKind: 'SET_3P',
    variants: [
      { id: 'ki', label: 'Kháng hạn dòng (pha A, B, C)', qd1901: 'Điều 16 Bảng 27' },
      { id: 'kt', label: 'Kháng trung tính (nhiều tầng)', qd1901: 'Điều 16 Bảng 27' },
    ],
    cycleMatrix,
    nameplate: ['meta.manuf', 'meta.type', 'meta.year', 'meta.voltage', 'meta.current', 'meta.lr', 'meta.zr'],
    criteriaKeys: Object.keys(QD.LIMIT_INFO).filter(k => QD.LIMIT_INFO[k].type === 'KK'),
    defaultCfg, normalizeCfg,
    editLabels: true,
    buildSchema: cfg => KkSchema.build(cfg),
    evaluate: (state, FX, schema, opts) => KkEvaluate.evaluate(state, FX, schema, opts),
    autoConclusion: (res, schema, state) => KkEvaluate.autoConclusion(res, schema, state),
    toRows: KkRows,
    // Xuất BBTN: mẫu trống của đơn vị (Template/KK, ngoài repo); bảng số liệu sinh theo kết cấu (kk/report.js)
    report: {
      fill: (tpl, o) => KkReport.fill(tpl, o), check: tpl => KkReport.check(tpl),
      filePrefix: 'KK', defaultReason: 'Định kỳ 3 năm', templateLabel: 'kháng khô', minTables: 1, stdTables: 1,
    },
    importReport: (tpl, fileName) => KkImportReport.read(tpl, fileName),
    importPdfReport: (pages, fileName, opts) => KkImportReport.readPdf(pages, fileName, opts),
    references,
  });
})();
