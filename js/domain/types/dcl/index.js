// Đăng ký loại thiết bị Dao cách ly, dao tiếp địa (DCL), QĐ 1901 Điều 13 Bảng 22. Một BBTN cho một bộ 3 pha (số chế tạo
// riêng từng pha hoặc chung); cấu hình số bộ truyền động, số dao tiếp địa, có động cơ. Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 5.
(function () {
  'use strict';

  function defaultCfg() {
    return { template: 'DCL', variant: 'std', drives: '3', es: 1, motor: '1', auxRows: 12, skip: {}, hdr: {}, decSep: ',' };
  }

  function normalizeCfg(saved) {
    const cfg = Object.assign(defaultCfg(), saved || {});
    cfg.template = 'DCL';
    cfg.variant = 'std';
    cfg.drives = DclSchema.drivesOf(cfg);
    cfg.es = DclSchema.esOf(cfg);
    cfg.motor = DclSchema.on(cfg.motor) ? '1' : '';
    cfg.auxRows = DclSchema.auxRowsOf(cfg);
    cfg.hdr = cfg.hdr && typeof cfg.hdr === 'object' ? Object.assign({}, cfg.hdr) : {};
    cfg.skip = cfg.skip && typeof cfg.skip === 'object' ? Object.fromEntries(Object.entries(cfg.skip).filter(([, x]) => x === true)) : {};
    return cfg;
  }

  // Bảng 22 (đối chiếu bản PDF gốc QĐ 1901, trang 39–40): cột Sau lắp đặt (SAT), 1 năm sau lắp đặt (Y1), Định kỳ 1 / 3 năm
  // (P1, P3); hạng mục chu kỳ 6 năm gồm hạng mục chu kỳ 3 năm (Điều 3). Hạng mục của app gộp các mục Bảng 22:
  //   visual = mục 1; op = mục 2, 3, 4, 11 (SAT, Y1, P3)
  //   ir = mục 5 sơ cấp (SAT, Y1, P3) + mục 6 mạch điều khiển (SAT, Y1; định kỳ 6 năm cùng mạch nhị thứ)
  //   rc = mục 8, 9; motor = mục 7; aux = mục 10 (SAT, Y1, P3)
  //   hv = mục 12 (SAT, chỉ DCL điện áp định mức ≤35 kV)
  const cycleMatrix = {
    visual: ['SAT', 'Y1', 'P3', 'P6'],
    op: ['SAT', 'Y1', 'P3', 'P6'],
    ir: ['SAT', 'Y1', 'P3', 'P6'],
    rc: ['SAT', 'Y1', 'P3', 'P6'],
    motor: ['SAT', 'Y1', 'P3', 'P6'],
    hv: ['SAT'],
    aux: ['SAT', 'Y1', 'P3', 'P6'],
  };

  const R = DclEvaluate.REF;
  const Q = 'QĐ 1901/QĐ-EVNNPT';
  const cite = x => x.replace(/^QĐ 1901 /, '');
  const references = {
    visual: [{ source: Q, cite: cite(R.dcl) }], op: [{ source: Q, cite: cite(R.dcl) }], ir: [{ source: Q, cite: cite(R.ir) }],
    rc: [{ source: Q, cite: cite(R.rc) }, { source: 'IEC 62271-102', cite: 'Dao cách ly và dao tiếp địa xoay chiều' }],
    motor: [{ source: Q, cite: cite(R.nsx) }], hv: [{ source: Q, cite: cite(R.hv) }], aux: [{ source: Q, cite: cite(R.aux) }],
  };

  EquipmentTypes.register({
    code: 'DCL', label: 'Dao cách ly, dao tiếp địa', classCode: 'DCL',
    features: { importReport: true, ocrSidecar: true },
    units: ['single'], groupKind: 'SET_3P',
    variants: [{ id: 'std', label: 'Dao cách ly, dao tiếp địa', qd1901: 'Điều 13 Bảng 22' }],
    cycleMatrix,
    nameplate: ['meta.manuf', 'meta.type', 'meta.year', 'meta.voltage', 'meta.current'],
    criteriaKeys: Object.keys(QD.LIMIT_INFO).filter(k => QD.LIMIT_INFO[k].type === 'DCL'),
    defaultCfg, normalizeCfg,
    editLabels: true,
    buildSchema: cfg => DclSchema.build(cfg),
    evaluate: (state, FX, schema, opts) => DclEvaluate.evaluate(state, FX, schema, opts),
    autoConclusion: (res, schema, state) => DclEvaluate.autoConclusion(res, schema, state),
    toRows: DclRows,
    // Xuất BBTN: mẫu trống của đơn vị (Template/DCL, ngoài repo); bảng số liệu sinh theo cấu hình (dcl/report.js)
    report: {
      fill: (tpl, o) => DclReport.fill(tpl, o), check: tpl => DclReport.check(tpl),
      filePrefix: 'DCL', defaultReason: 'Định kỳ 3 năm', templateLabel: 'dao cách ly', minTables: 1, stdTables: 1,
    },
    // Nhập BBTN cũ (.docx / PDF): dcl/import-report.js
    importReport: (tpl, fileName) => DclImportReport.read(tpl, fileName),
    importPdfReport: (pages, fileName, opts) => DclImportReport.readPdf(pages, fileName, opts),
    references,
  });
})();
