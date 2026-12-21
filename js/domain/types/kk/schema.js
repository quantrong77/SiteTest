// Kháng điện khô (kháng lõi không khí, KK) — biểu mẫu nhập liệu theo mẫu BBTN kháng khô của đơn vị. Hạng mục theo QĐ 1901
// Điều 16 Bảng 27; mục số 1–4 trùng bảng hạng mục trang 1 của mẫu BBTN. Hai kết cấu:
//   'kt' — kháng trung tính nhiều tầng: cột T1, T1+T2, T1+T2+T3… (đo tích lũy theo tầng; số tầng cấu hình được)
//   'ki' — kháng hạn dòng 3 pha rời (hoặc chung): cột Pha A, B, C
// Nhãn cột và nhãn hàng sửa được (gói khai báo editLabels; khóa cột chung "kk.col.<cột>" nên sửa một bảng là đổi cả ba bảng);
// BBTN xuất ra dùng nhãn đã sửa. Khóa số liệu (r.k, c.k) không đổi nên đánh giá, CSDL không phụ thuộc nhãn.
(function () {
  'use strict';

  const col = (k, label, o = {}) => Object.assign({ k, label }, o);
  const PH3 = ['A', 'B', 'C'];
  const KINDS = { kt: 'Kháng trung tính (nhiều tầng T1, T1+T2, …)', ki: 'Kháng hạn dòng (pha A, B, C)' };
  const REASONS = ['Sau lắp đặt', '1 năm sau lắp đặt', 'Định kỳ 3 năm', 'Định kỳ 6 năm', 'Tăng cường', 'Đột xuất', 'Sau sửa chữa/đại tu'];
  const EVAL = ['', 'Đạt', 'Không đạt'];
  const MATERIALS = ['Đồng (Cu)', 'Nhôm (Al)'];
  const Z_TOL = ['−0/+10 %', '±5 %'];

  const kindOf = cfg => (cfg && cfg.variant === 'kt' ? 'kt' : 'ki');
  const tapsOf = cfg => Math.min(6, Math.max(1, Math.round(+(cfg && cfg.taps)) || 3));
  // Cột đo: tầng tích lũy (T1, T1+T2, …) hoặc pha. hk chung để nhãn sửa ở một bảng áp cho mọi bảng.
  function measCols(cfg) {
    if (kindOf(cfg) === 'ki') return PH3.map(p => col(p, `Pha ${p}`, { phase: true, hk: `kk.col.${p}` }));
    return Array.from({ length: tapsOf(cfg) }, (_, i) => {
      const k = `t${i + 1}`;
      return col(k, Array.from({ length: i + 1 }, (_, j) => `T${j + 1}`).join('+'), { hk: `kk.col.${k}` });
    });
  }

  const META_A = [
    { k: 'meta.project', label: 'Tên dự án / tên trạm' },
    { k: 'meta.site', label: 'Vị trí lắp đặt' },
    { k: 'meta.manuf', label: 'Hãng sản xuất' },
  ];
  const META_B = [
    { k: 'meta.year', label: 'Năm sản xuất' },
    { k: 'meta.type', label: 'Kiểu loại' },
    { k: 'meta.current', label: 'Dòng định mức (A)', placeholder: 'vd: 2000' },
    { k: 'meta.voltage', label: 'Điện áp định mức (kV)', placeholder: 'vd: 245' },
    { k: 'meta.lr', label: 'Điện cảm định mức (mH)', num: true },
    { k: 'meta.zr', label: 'Trở kháng định mức (Ω)', num: true },
    { k: 'meta.reason', label: 'Lý do thí nghiệm', type: 'select', options: REASONS },
    { k: 'meta.date', label: 'Ngày thí nghiệm' },
    { k: 'meta.ambT', label: 'Nhiệt độ môi trường (°C)', num: true },
    { k: 'meta.hum', label: 'Độ ẩm (%)', num: true },
  ];
  const SERIAL_KT = [{ k: 'meta.serial', label: 'Số chế tạo', serial: true }];
  const SERIAL_KI = [
    { k: 'meta.serial', label: 'Số chế tạo pha A (hoặc cả bộ)', serial: true },
    { k: 'meta.serialB', label: 'Số chế tạo pha B', serial: true },
    { k: 'meta.serialC', label: 'Số chế tạo pha C', serial: true },
  ];
  const CLOSING = [
    { k: 'meta.remark', label: 'Ghi chú (Remark)', type: 'textarea' },
    { k: 'meta.conclusion', label: 'Kết luận (Conclusion)', type: 'textarea' },
  ];

  function build(cfg) {
    const kind = kindOf(cfg), mc = measCols(cfg);
    // bảng tự tính (readonly) không qua lớp nhãn sửa được: lấy nhãn đã sửa (cfg.hdr) cho đề mục cột
    const hdr = (cfg && cfg.hdr) || {};
    const calcCols = mc.map(c => col(c.k, hdr[c.hk] || c.label, { phase: c.phase, hk: c.hk }));
    // 2. Cách điện phần chính: kháng trung tính — một giá trị cuộn dây – đất; kháng hạn dòng — theo pha
    const ir = {
      id: 'kk.ir', title: 'Điện trở cách điện (MΩ)',
      rows: [{ k: 'main', label: 'Cuộn dây – Đất', u: '2500' }],
      cols: [col('u', 'Điện áp đo (V)', { text: true, noEdit: true })].concat(kind === 'ki' ? mc : [col('r', 'Điện trở cách điện (MΩ)')]),
    };
    // 3. R một chiều (mΩ) đo ở nhiệt độ dcr.t; hàng NSX (đã quy về nhiệt độ quy đổi) để so sánh, nếu có
    const dcr = {
      id: 'kk.dcr', title: 'Điện trở một chiều (mΩ)',
      rows: [{ k: 'r', label: 'Điện trở 1 chiều (mΩ)' }, { k: 'fx', label: 'Giá trị NSX / xuất xưởng quy đổi (mΩ)', ref: true }],
      cols: mc,
    };
    const dcr0 = {
      id: 'kk.dcr0', title: 'Quy đổi nhiệt độ (QĐ 1901 Điều 16)', readonly: true,
      rows: [{ k: 'r0', label: 'R quy đổi (mΩ)' }, { k: 'dev', label: 'Lệch so với NSX (%)' }],
      cols: calcCols,
    };
    // 4. Trở kháng, điện cảm ở 50 Hz; trở kháng định mức từng cột (nếu khác giá trị chung ở thông tin chung)
    const imp = {
      id: 'kk.imp', title: 'Trở kháng, điện cảm',
      rows: [{ k: 'z', label: 'Trở kháng (Ω)' }, { k: 'l', label: 'Điện cảm (mH)' }, { k: 'zn', label: 'Trở kháng định mức (Ω)', ref: true }],
      cols: mc,
    };
    const imp0 = {
      id: 'kk.imp0', title: 'Sai lệch so với định mức', readonly: true,
      rows: [{ k: 'dz', label: 'Trở kháng lệch (%)' }, { k: 'dl', label: 'Điện cảm lệch (%)' }],
      cols: calcCols,
    };

    const sections = [
      { id: 'visual', no: 1, title: 'Kiểm tra bên ngoài', en: 'Visual inspection',
        fields: [{ k: 'visual.text', label: 'Kết quả kiểm tra bên ngoài', type: 'textarea' }, { k: 'visual.eval', label: 'Đánh giá', type: 'select', options: EVAL }] },
      { id: 'ir', no: 2, title: 'Đo điện trở cách điện', en: 'Measurement of insulation resistance',
        fields: [{ k: 'ir.t', label: 'Nhiệt độ đo (°C)', num: true }, { k: 'ir.min', label: 'R cách điện tối thiểu theo NSX (MΩ), nếu có', num: true }], grids: [ir] },
      { id: 'dcr', no: 3, title: 'Đo điện trở một chiều', en: 'Measurement of winding resistance',
        fields: [{ k: 'dcr.t', label: 'Nhiệt độ đo (°C)', num: true },
          { k: 'dcr.t0', label: 'Quy đổi về (°C) — 20 °C hoặc nhiệt độ NSX đo xuất xưởng', num: true, placeholder: '20' },
          { k: 'dcr.mat', label: 'Vật liệu dây quấn', type: 'select', options: MATERIALS },
          { k: 'dcr.tol', label: 'Lệch cho phép so với NSX (%), nếu NSX quy định', num: true }],
        grids: [dcr, dcr0] },
      { id: 'imp', no: 4, title: 'Đo trở kháng', en: 'Measurement of impedance',
        fields: [{ k: 'imp.tol', label: 'Phạm vi sai lệch cho phép (theo NSX)', type: 'select', options: Z_TOL }], grids: [imp, imp0] },
    ];
    const head = META_A.concat(kind === 'ki' ? SERIAL_KI : SERIAL_KT, META_B);
    return { sections, head, tail: CLOSING, layout: 'KK', kind, taps: kind === 'kt' ? mc.length : 0, cols: mc.map(c => c.k), phases: kind === 'ki' ? PH3.slice() : [] };
  }

  window.KkSchema = { build, kindOf, tapsOf, measCols, KINDS, REASONS, MATERIALS, Z_TOL, PH3, CLOSING };
})();
