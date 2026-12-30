// Đăng ký loại thiết bị Kháng điện dầu (KH) — QĐ 1901 Điều 9 Bảng 3, Chương VII (Điều 57–69).
// Hai cấu hình chung một mẫu BBTN: 3 pha chung (một máy) và 3 pha rời (tổ 3 máy 1 pha BANK_1P, mỗi máy một BBTN).
// Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 3.
(function () {
  'use strict';

  function defaultCfg() {
    return {
      template: 'KH',
      // '' = máy 3 pha chung; 'A' | 'B' | 'C' = máy 1 pha của tổ 3 pha rời
      unit: '',
      // có điểm nối đất lõi từ / gông từ đưa ra ngoài vỏ (Bảng 3 ghi chú a): '' không (mặc định) | '1' có
      coreGround: '',
      bctCores: '4',
      skip: {}, hdr: {}, decSep: ',',
    };
  }

  function normalizeCfg(saved) {
    const cfg = Object.assign(defaultCfg(), saved || {});
    cfg.template = 'KH';
    cfg.unit = KhSchema.unitOf(cfg);
    cfg.coreGround = cfg.coreGround === true || cfg.coreGround === '1' ? '1' : '';
    cfg.bctCores = String(KhSchema.clampCores(cfg.bctCores));
    cfg.hdr = cfg.hdr && typeof cfg.hdr === 'object' ? Object.assign({}, cfg.hdr) : {};
    cfg.skip = cfg.skip && typeof cfg.skip === 'object' ? Object.fromEntries(Object.entries(cfg.skip).filter(([, x]) => x === true)) : {};
    return cfg;
  }

  // Bảng 3 (đối chiếu bản PDF gốc QĐ 1901, trang 18–19): cột Sau lắp đặt (SAT), Sau 1 năm lắp đặt (Y1), Định kỳ 1 năm (P1),
  // 3 năm (P3); chu kỳ 6 năm gồm các hạng mục của chu kỳ 3 năm (Điều 3). Lõi / gông chỉ khi có điểm nối đất đưa ra ngoài
  // (ghi chú a). Độ ẩm: sau lắp đặt; định kỳ sau 12 năm đóng điện, sau đó 6 năm (ghi chú f) — app chưa theo dõi mốc này.
  // BCT: cách điện SAT, Y1, P3; từ hóa và R một chiều SAT, P3; tỷ số, cực tính chỉ SAT → gộp theo hạng mục 8.
  // Chưa có trong biểu mẫu: thử AC (b), độ kín, làm mát, đồng hồ, rơ le, dầu, PD, FRA — BBTN của đơn vị không có các mục này.
  const cycleMatrix = {
    visual: ['SAT', 'Y1', 'P3', 'P6'],
    ir: ['SAT', 'Y1', 'P3', 'P6'],
    core: ['SAT', 'P3', 'P6'],
    bushing: ['SAT', 'Y1', 'P3', 'P6'],
    wtgd: ['SAT', 'Y1', 'P3', 'P6'],
    dcr: ['SAT', 'Y1', 'P3', 'P6'],
    imp: ['SAT', 'Y1', 'P3', 'P6'],
    moisture: ['SAT'],
    bct: ['SAT', 'Y1', 'P3', 'P6'],
  };

  const R = KhEvaluate.REF;
  const Q = 'QĐ 1901/QĐ-EVNNPT';
  const cite = x => x.replace(/^QĐ 1901 /, '');
  const references = {
    visual: [{ source: Q, cite: cite(R.kh) }], ir: [{ source: Q, cite: cite(R.ir) }, { source: 'IEEE C57.152', cite: 'Hệ số phân cực PI' }],
    core: [{ source: Q, cite: cite(R.core) }], bushing: [{ source: Q, cite: cite(R.bushing) }], wtgd: [{ source: Q, cite: cite(R.wtgd) }],
    dcr: [{ source: Q, cite: cite(R.dcr) }], imp: [{ source: Q, cite: cite(R.imp) }], moisture: [{ source: Q, cite: cite(R.moisture) }],
    bct: [{ source: Q, cite: cite(R.bct) }, { source: 'IEC 61869-2', cite: 'Sai số tỷ số theo cấp chính xác' }],
  };
  // Ngưỡng dùng chung với MBA (Chương VII áp dụng tương tự) và ngưỡng riêng của kháng (KH_*)
  const SHARED = ['IR_DROP', 'KHT_HEALTHY', 'CORE_NEW', 'CORE_OLD', 'BUSHING_C1_DEV', 'BUSHING_TGD_RISE_WARN', 'BUSHING_TGD_RISE_FAIL',
    'WINDING_TGD_OK', 'WINDING_C_DEV', 'DCR_DEV', 'BCT_IR_MIN'];

  EquipmentTypes.register({
    code: 'KH', label: 'Kháng điện dầu', classCode: 'KH',
    // chưa có: số liệu xuất xưởng, nhập BBTN cũ, nhập file máy đo, hướng dẫn đo. Phiếu QLTN: js/domain/types/kh/qltn.js
    features: { qltn: true, importReport: true, ocrSidecar: true },
    units: ['single'], groupKind: 'BANK_1P',
    variants: [{ id: '3p', label: 'Kháng 3 pha chung một máy' }, { id: 'bank', label: 'Tổ 3 máy 1 pha rời (mỗi máy một BBTN)' }],
    cycleMatrix,
    nameplate: ['meta.manuf', 'meta.type', 'meta.year', 'meta.power', 'meta.voltage', 'meta.current', 'meta.vector', 'meta.imp'],
    criteriaKeys: Object.keys(QD.LIMIT_INFO).filter(k => QD.LIMIT_INFO[k].type === 'KH').concat(SHARED),
    defaultCfg, normalizeCfg,
    importReport: (tpl, fileName) => KhImportReport.read(tpl, fileName),
    importPdfReport: (pages, fileName, opts) => KhImportReport.readPdf(pages, fileName, opts),
    editLabels: true, // cho sửa tên đối tượng đo, đề mục cột (EquipmentTypes.labelOverlay)
    buildSchema: cfg => KhSchema.build(cfg),
    evaluate: (state, FX, schema, opts) => KhEvaluate.evaluate(state, FX, schema, opts),
    autoConclusion: (res, schema, state) => KhEvaluate.autoConclusion(res, schema, state),
    toRows: KhRows,
    // Xuất BBTN: mẫu trống của đơn vị (Template/KH, ngoài repo); bảng số liệu sinh theo cấu hình (kh/report.js)
    report: {
      fill: (tpl, o) => KhReport.fill(tpl, o), check: tpl => KhReport.check(tpl),
      filePrefix: 'KH', defaultReason: 'Sau lắp đặt', templateLabel: 'kháng dầu', minTables: 1, stdTables: 1,
    },
    references,
  });
})();
