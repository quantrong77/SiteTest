// Biến dòng điện (TI) kín dầu ≥110 kV — biểu mẫu nhập liệu theo template BBTN TI của đơn vị (một BBTN cho bộ 3 máy
// 1 pha A, B, C; mỗi pha một số chế tạo). Hạng mục theo QĐ 1901 Điều 10 Bảng 9 mục II.
// Bảng tỷ số, R một chiều, từ hóa và R cách điện thứ cấp dựng bằng khối dùng chung Lõi TI (js/domain/blocks/ct-core.js).
// Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 1.
(function () {
  'use strict';

  const col = (k, label, doc, o = {}) => Object.assign({ k, label, doc }, o);
  const PH = CtCore.LAYOUTS.ti; // A, B, C — không có trung tính
  const MAX_CORES = 8, MIN_CORES = 1;
  // Đầu phân dòng mặc định mỗi cuộn như template: S1-S2 … S1-S6
  const DEFAULT_TAPS = '2,3,4,5,6';

  const REASONS = ['Sau lắp đặt', '1 năm sau lắp đặt', 'Định kỳ 1 năm', 'Định kỳ 3 năm', 'Định kỳ 6 năm', 'Tăng cường', 'Đột xuất', 'Sau sửa chữa/đại tu'];

  // Thông tin chung (trang 1 của template). Số chế tạo pha A là máy chính của biên bản (meta.serial — lõi app dùng khóa này).
  const META = [
    { k: 'meta.project', label: 'Tên dự án / tên trạm' },
    { k: 'meta.site', label: 'Vị trí lắp đặt' },
    { k: 'meta.manuf', label: 'Hãng sản xuất' },
    { k: 'meta.serial', label: 'Số chế tạo pha A', serial: true },
    { k: 'meta.serialB', label: 'Số chế tạo pha B', serial: true },
    { k: 'meta.serialC', label: 'Số chế tạo pha C', serial: true },
    { k: 'meta.year', label: 'Năm sản xuất' },
    { k: 'meta.type', label: 'Kiểu loại' },
    { k: 'meta.burden', label: 'Công suất (VA)', placeholder: 'vd: 30-30-30-30' },
    { k: 'meta.voltage', label: 'Điện áp định mức (kV)', placeholder: 'vd: 245' },
    { k: 'meta.current', label: 'Dòng định mức (A)' },
    { k: 'meta.class', label: 'Cấp chính xác', placeholder: 'vd: 0,5-5P20-5P20-5P20' },
    { k: 'meta.ratio', label: 'Tỷ số biến', placeholder: 'vd: 600-1200-2400/1-1-1-1' },
    { k: 'meta.reason', label: 'Lý do thí nghiệm', type: 'select', options: REASONS },
    { k: 'meta.date', label: 'Ngày thí nghiệm' },
    { k: 'meta.ambT', label: 'Nhiệt độ môi trường (°C)', num: true },
    { k: 'meta.hum', label: 'Độ ẩm (%)', num: true },
  ];
  const CLOSING = [
    { k: 'meta.remark', label: 'Ghi chú (Remark)', type: 'textarea' },
    { k: 'meta.conclusion', label: 'Kết luận (Conclusion)', type: 'textarea' },
  ];

  const clampCores = n => Math.min(MAX_CORES, Math.max(MIN_CORES, Math.round(+n) || 4));
  // Đầu S của cuộn w theo cấu hình ("2,3,4" hoặc "2-6"); sai / trống → mặc định
  function tapsOf(cfg, w) {
    const t = String(((cfg && cfg.taps) || {})[`w${w}`] ?? DEFAULT_TAPS).trim();
    const m = /^(\d)\s*-\s*(\d)$/.exec(t);
    const list = m ? Array.from({ length: Math.max(0, +m[2] - +m[1] + 1) }, (_, i) => +m[1] + i)
      : t.split(/[,;\s]+/).map(Number).filter(n => Number.isInteger(n) && n >= 2 && n <= 9);
    const uniq = [...new Set(list)].sort((a, b) => a - b);
    return uniq.length ? uniq : tapsOf(null, w);
  }

  function build(cfg) {
    const cores = clampCores(cfg.cores);
    const tps = w => tapsOf(cfg, w);
    const G = CtCore.grids({
      prefix: 'ti', phases: PH, cores, cfg, labelKey: kind => `lbl_${kind}`, tapsOf: tps,
      // từ hóa: đo trên toàn cuộn (S1 – đầu S cuối)
      exLastS: w => tps(w)[tps(w).length - 1],
    });
    const byId = id => G.find(g => g.id === id);
    // Cách điện: thêm hàng cuộn sơ cấp trước các cuộn thứ cấp (Bảng 10 / giới hạn thứ cấp theo NSX)
    const ir = byId('ti.ir');
    ir.title = 'Điện trở cách điện (MΩ)';
    const pri = { k: 'p', label: ((cfg.lbl_ir || {}).p) || 'Sơ cấp – (Các TC + Vỏ)', defLabel: 'Sơ cấp – (Các TC + Vỏ)', primary: true };
    ir.rows = [pri].concat(ir.rows).map((r, i) => Object.assign(r, { doc: i + 1 }));
    // Tỷ số: cột tỷ số định mức theo đầu phân dòng (nhập theo nameplate, không ghi BBTN) để tính sai số
    const ratio = byId('ti.ratio');
    ratio.cols = [col('n', 'Tỷ số định mức', undefined, { text: true, ref: true, placeholder: 'vd 600/1' })].concat(ratio.cols);
    const dcr = byId('ti.dcr');
    const ex = PH.map(p => byId(`ti.ex.${p}`));

    const tgdGrid = (id, title, diag) => ({
      id, title, rows: PH.map((p, i) => ({ k: p, label: `Pha ${p}`, doc: i + 1 })),
      cols: [col('u', 'Điện áp đo (kV)', 1), col('tgd', 'tgδ (%)', 2), col('c', 'Điện dung (pF)', 3), col('d', 'Sơ đồ đo', 4, { text: true, placeholder: diag })],
    });

    const sections = [
      {
        id: 'visual', no: 1, title: 'Kiểm tra bên ngoài', en: 'Visual inspection',
        fields: [
          { k: 'visual.text', label: 'Kết quả kiểm tra', type: 'textarea' },
          { k: 'visual.eval', label: 'Đánh giá', type: 'select', options: ['', 'Đạt', 'Không đạt'] },
        ],
      },
      {
        id: 'ir', no: 2, title: 'Điện trở cách điện', en: 'Insulation resistance',
        fields: [
          { k: 'ir.t', label: 'Nhiệt độ dầu / môi trường (°C)', num: true },
          { k: 'ir.u', label: 'Điện áp đo cuộn thứ cấp (V DC)', placeholder: '1000' },
          { k: 'ir.recheck', label: 'Thứ cấp không đạt — xử lý', type: 'select', options: ['', 'Kiểm tra lại (đã vệ sinh, sấy, chờ đo lại)'] },
        ],
        grids: [ir],
      },
      {
        id: 'tgd', no: 3, title: 'Hệ số tổn hao điện môi tgδ và điện dung', en: 'Dissipation factor & capacitance',
        fields: [{ k: 'tgd.t', label: 'Nhiệt độ đo (°C)', num: true }],
        grids: [tgdGrid('tgd.s1', 'Sơ đồ 1', 'GST'), tgdGrid('tgd.s2', 'Sơ đồ 2 (đầu đo)', 'UST')],
      },
      { id: 'ex', no: 4, title: 'Đặc tính từ hóa', en: 'Excitation curve', grids: ex },
      {
        id: 'pol', no: 5, title: 'Kiểm tra ký hiệu đầu cực tính', en: 'Verification of terminal markings',
        fields: [
          { k: 'pol.text', label: 'Kết quả', placeholder: 'Ký hiệu cực tính: + P1; P2 –; thứ cấp + S1' },
          { k: 'pol.eval', label: 'Đánh giá', type: 'select', options: ['', 'Đạt', 'Không đạt'] },
        ],
      },
      { id: 'ratio', no: 6, title: 'Tỷ số biến', en: 'Ratio', grids: [ratio] },
      {
        id: 'dcr', no: 7, title: 'Điện trở một chiều cuộn thứ cấp', en: 'Secondary winding resistance',
        fields: [{ k: 'dcr.t', label: 'Nhiệt độ đo (°C)', num: true }],
        grids: [dcr, CtCore.r75Grid(dcr, 'Ω')],
      },
      {
        id: 'hv', no: 8, title: 'Thử điện áp xoay chiều tăng cao cuộn thứ cấp', en: 'Power frequency withstand voltage',
        grids: [{
          id: 'hv.meas', title: 'Số liệu thử', rows: PH.map((p, i) => ({ k: p, label: `Pha ${p}`, doc: i + 1 })),
          cols: [col('u', 'Điện áp thử (kV)', 1), col('t', 'Thời gian (s)', 2), col('res', 'Kết quả', 3, { text: true, placeholder: 'Đạt' })],
        }],
      },
    ];
    return { sections, head: META, tail: CLOSING, layout: 'TI', cores, tapsOf: tps };
  }

  window.TiSchema = { build, tapsOf, clampCores, META, CLOSING, REASONS, PH, DEFAULT_TAPS, MAX_CORES, MIN_CORES };
})();
