// Đăng ký loại thiết bị Biến điện áp (TU). Biến thể: TU kiểu tụ (CVT), kín cách điện dầu (QĐ 1901 Điều 11 Bảng 14 mục II) và
// TU kiểu cuộn dây / cảm ứng (Bảng 14 mục I, cfg.variant 'ind').
// Một BBTN cho bộ 3 máy 1 pha A, B, C cùng ngăn (nhóm SET_3P); TU 500 kV có BBTN một pha (cfg.onePhase). Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 2.
(function () {
  'use strict';

  function defaultCfg() {
    return {
      template: 'TU', variant: 'cvt', windings: 3, onePhase: '',
      // sơ đồ đo tgδ: '1' cả TU (GND) · '2' C1, C2, Ctổng (GST); loại điện môi khối tụ (Bảng 16), mặc định N.1
      tgdDiag: '1', diel: 'N.1',
      // ký hiệu đầu cuộn ("1a1n", "dadn"), cấp chính xác từng cuộn (trống: theo nameplate)
      term: {}, cls: {},
      // giới hạn R cách điện của NSX nhập theo thiết bị (MΩ); trống → >50 MΩ (sơ cấp) / theo hãng, >200 MΩ (thứ cấp)
      irPriMin: '', irSecMin: '',
      skip: {}, hdr: {}, decSep: ',',
    };
  }

  function normalizeCfg(saved) {
    const cfg = Object.assign(defaultCfg(), saved || {});
    // biến thể: 'cvt' kiểu tụ (mẫu TU) · 'ind' kiểu cảm ứng (mẫu TU_CU, Template/TU/BBTN_TU_CU.docx ngoài repo)
    cfg.variant = TuSchema.variantOf(cfg);
    cfg.template = cfg.variant === 'ind' ? 'TU_CU' : 'TU';
    cfg.termP = String(cfg.termP || '').trim();
    cfg.windings = TuSchema.clampWindings(cfg.windings);
    // TU 1 pha: lưu '1' (ô chọn trả chuỗi); bộ 3 pha: ''
    cfg.onePhase = cfg.onePhase === true || cfg.onePhase === '1' ? '1' : '';
    cfg.tgdDiag = String(TuSchema.diagramOf(cfg));
    cfg.diel = TuSchema.DIELECTRICS.includes(cfg.diel) ? cfg.diel : 'N.1';
    ['term', 'cls', 'hdr'].forEach(k => { cfg[k] = cfg[k] && typeof cfg[k] === 'object' ? Object.assign({}, cfg[k]) : {}; });
    cfg.skip = cfg.skip && typeof cfg.skip === 'object' ? Object.fromEntries(Object.entries(cfg.skip).filter(([, x]) => x === true)) : {};
    return cfg;
  }

  // Bảng 14 mục II — TU kiểu tụ, kín cách điện dầu (đối chiếu bản PDF gốc QĐ 1901, trang 30): cột Sau lắp đặt (SAT),
  // Sau 1 năm lắp đặt (Y1), Định kỳ 1 / 3 / 6 năm (P1, P3, P6). Định kỳ 1 năm không có hạng mục nào.
  // Thử AC cuộn thứ cấp (mục 10, chỉ sau lắp đặt): template của đơn vị không có — chưa đưa vào biểu mẫu.
  // Dầu khối điện từ theo NSX (ghi chú a); kiểm tra đo lường (ghi chú b) không thuộc BBTN này.
  const cycleMatrix = {
    visual: ['SAT', 'Y1', 'P3', 'P6'],
    ir: ['SAT', 'Y1', 'P3', 'P6'],
    dcr: ['SAT', 'P3', 'P6'],
    pol: ['SAT'],
    ratio: ['SAT', 'P3', 'P6'],
    tgd: ['SAT', 'Y1', 'P3'],
  };
  // TU kiểu cảm ứng (Bảng 14 mục I): ma trận chu kỳ chưa đối chiếu được PDF gốc (bản markdown vỡ cột) — chưa khai báo riêng;
  // mục 6 (cách điện vòng dây bằng điện áp cảm ứng, I.10) thử sau lắp đặt.

  const R = Object.fromEntries(Object.entries(TuEvaluate.REF).map(([k, x]) => [k, x.replace(/^QĐ 1901 /, '')]));
  const references = {
    visual: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tu }],
    ir: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tuIr }],
    dcr: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tuDcr }],
    pol: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tu }],
    ratio: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tu }, { source: 'IEC 61869-3', cite: 'Giới hạn sai số tỷ số theo cấp chính xác — QĐ 1901 không nêu ngưỡng' }],
    tgd: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tuTgd }, { source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tuCap }],
    ind: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tuInd }],
  };

  EquipmentTypes.register({
    code: 'TU', label: 'Biến điện áp', classCode: 'TU',
    // chưa có: số liệu xuất xưởng, hướng dẫn đo. File Doble M4000 (tgδ): js/domain/types/tu/import-m4000.js. Phiếu QLTN: js/domain/types/tu/qltn.js
    features: { importReport: true, ocrSidecar: true, qltn: true },
    units: ['set3', 'single'], groupKind: 'SET_3P',
    variants: [{ id: 'cvt', label: 'TU kiểu tụ (CVT), kín cách điện dầu', qd1901: 'Điều 11 Bảng 14 mục II' },
      { id: 'ind', label: 'TU kiểu cuộn dây (cảm ứng)', qd1901: 'Điều 11 Bảng 14 mục I, Bảng 15' }],
    cycleMatrix,
    nameplate: ['meta.manuf', 'meta.type', 'meta.year', 'meta.voltage', 'meta.ratio', 'meta.class', 'meta.burden', 'meta.cap'],
    criteriaKeys: Object.keys(QD.LIMIT_INFO).filter(k => QD.LIMIT_INFO[k].type === 'TU'),
    defaultCfg, normalizeCfg,
    // mẫu BBTN theo kiểu TU (đổi kiểu ở bước cấu hình → đổi mẫu)
    editLabels: true, // cho sửa tên đối tượng đo, đề mục cột (EquipmentTypes.labelOverlay)
    buildSchema: cfg => { cfg.template = TuSchema.variantOf(cfg) === 'ind' ? 'TU_CU' : 'TU'; return TuSchema.build(cfg); },
    evaluate: (state, FX, schema, opts) => TuEvaluate.evaluate(state, FX, schema, opts),
    autoConclusion: (res, schema, state) => TuEvaluate.autoConclusion(res, schema, state),
    toRows: TuRows,
    // Nhập BBTN TU cũ (.docx hoặc PDF): đọc tuần tự theo đề mục (tu/import-report.js); PDF dựng lại bảng từ toạ độ chữ
    importReport: (tpl, fileName) => TuImportReport.read(tpl, fileName),
    importPdfReport: (pages, fileName, opts) => TuImportReport.readPdf(pages, fileName, opts),
    // Xuất BBTN: mẫu trống của đơn vị (Template/TU, ngoài repo); bảng số liệu sinh theo số cuộn và sơ đồ đo tgδ (tu/report.js)
    report: {
      fill: (tpl, o) => TuReport.fill(tpl, o), check: tpl => TuReport.check(tpl),
      filePrefix: 'TU', defaultReason: 'Sau lắp đặt', templateLabel: 'biến điện áp', minTables: 1, stdTables: 1,
    },
    references,
  });
})();
