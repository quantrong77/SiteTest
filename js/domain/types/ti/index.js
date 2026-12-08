// Đăng ký loại thiết bị Biến dòng điện (TI). Biến thể đầu tiên: TI kín cách điện dầu ≥110 kV (QĐ 1901 Điều 10 Bảng 9 mục II).
// Một BBTN cho bộ 3 máy 1 pha A, B, C cùng ngăn (nhóm SET_3P). Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 1.
(function () {
  'use strict';

  function defaultCfg() {
    return {
      template: 'TI', variant: 'oil110', cores: 4,
      // đầu phân dòng từng cuộn ("2,3,4,5,6" = S1-S2 … S1-S6), cấp chính xác từng cuộn (vd "0,5", "5P20")
      taps: {}, cls: {},
      // giới hạn R cách điện của NSX nhập theo thiết bị (MΩ); trống → Bảng 10 (sơ cấp) / 200 MΩ (thứ cấp)
      irPriMin: '', irSecMin: '',
      skip: {}, hdr: {}, decSep: ',',
    };
  }

  function normalizeCfg(saved) {
    const d = defaultCfg();
    const cfg = Object.assign(d, saved || {});
    cfg.template = 'TI';
    cfg.variant = 'oil110';
    cfg.cores = TiSchema.clampCores(cfg.cores);
    ['taps', 'cls', 'hdr'].forEach(k => { cfg[k] = cfg[k] && typeof cfg[k] === 'object' ? Object.assign({}, cfg[k]) : {}; });
    cfg.skip = cfg.skip && typeof cfg.skip === 'object' ? Object.fromEntries(Object.entries(cfg.skip).filter(([, x]) => x === true)) : {};
    return cfg;
  }

  // Bảng 9 mục II — TI kiểu kín cách điện dầu ≥110 kV (đối chiếu bản PDF gốc QĐ 1901, trang 24–25):
  // cột Sau lắp đặt (SAT), Sau 1 năm lắp đặt (Y1), Định kỳ 1 / 3 / 6 năm (P1, P3, P6). Thí nghiệm dầu theo NSX (ghi chú a);
  // kiểm tra đo lường theo quy định hiện hành (ghi chú b) — không thuộc BBTN này.
  const cycleMatrix = {
    visual: ['SAT', 'Y1', 'P3', 'P6'],
    ir: ['SAT', 'Y1', 'P3', 'P6'],
    tgd: ['SAT', 'Y1', 'P3', 'P6'],
    ex: ['SAT', 'Y1', 'P6'],
    pol: ['SAT', 'Y1'],
    ratio: ['SAT', 'Y1', 'P6'],
    dcr: ['SAT', 'Y1', 'P3', 'P6'],
    hv: ['SAT'],
  };

  // căn cứ hạng mục (cite bỏ tiền tố "QĐ 1901 " vì đã có ở source)
  const R = Object.fromEntries(Object.entries(TiEvaluate.REF).map(([k, x]) => [k, x.replace(/^QĐ 1901 /, '')]));
  const references = {
    visual: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.ti }],
    ir: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tiIr }],
    tgd: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tiTgd }],
    ex: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tiEx }],
    pol: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.ti }],
    ratio: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.ti }, { source: 'IEC 61869-2', cite: 'Giới hạn sai số tỷ số theo cấp chính xác — QĐ 1901 không nêu ngưỡng' }],
    dcr: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tiDcr }],
    hv: [{ source: 'QĐ 1901/QĐ-EVNNPT', cite: R.tiHv }],
  };

  EquipmentTypes.register({
    code: 'TI', label: 'Biến dòng điện', classCode: 'TI',
    // GĐ 1 đang làm: tầng nghiệp vụ xong, chưa có giao diện / xuất BBTN → trang chính hiện "Đang phát triển"
    preview: true,
    // chưa có: số liệu xuất xưởng, nhập BBTN cũ, hướng dẫn đo, phiếu QLTN (đơn vị không dùng cho TI), 3D
    features: { importReport: true },
    units: ['set3'], groupKind: 'SET_3P',
    variants: [{ id: 'oil110', label: 'TI kín cách điện dầu ≥110 kV', qd1901: 'Điều 10 Bảng 9 mục II' }],
    cycleMatrix,
    nameplate: ['meta.manuf', 'meta.type', 'meta.year', 'meta.voltage', 'meta.current', 'meta.ratio', 'meta.class', 'meta.burden'],
    criteriaKeys: Object.keys(QD.LIMIT_INFO).filter(k => QD.LIMIT_INFO[k].type === 'TI'),
    defaultCfg, normalizeCfg,
    buildSchema: cfg => TiSchema.build(cfg),
    evaluate: (state, FX, schema, opts) => TiEvaluate.evaluate(state, FX, schema, opts),
    autoConclusion: (res, schema, state) => TiEvaluate.autoConclusion(res, schema, state),
    toRows: TiRows,
    // Nhập BBTN TI cũ (.docx hoặc PDF): đọc tuần tự theo đề mục (ti/import-report.js); PDF dựng lại bảng từ toạ độ chữ
    importReport: (tpl, fileName) => TiImportReport.read(tpl, fileName),
    importPdfReport: (pages, fileName, opts) => TiImportReport.readPdf(pages, fileName, opts),
    // Xuất BBTN: mẫu trống của đơn vị (Template/TI, ngoài repo); bảng số liệu sinh theo số cuộn (ti/report.js)
    report: {
      fill: (tpl, o) => TiReport.fill(tpl, o), check: tpl => TiReport.check(tpl),
      filePrefix: 'TI', defaultReason: 'Sau lắp đặt', templateLabel: 'biến dòng điện', minTables: 1, stdTables: 1,
    },
    references,
  });
})();
