// Kháng điện dầu (KH) — biểu mẫu nhập liệu theo template BBTN kháng dầu 500 kV của đơn vị. Hai cấu hình dùng chung một mẫu:
// "3 pha chung" (một máy, cuộn A, B, C, N) và "3 pha rời" (tổ 3 máy 1 pha, mỗi máy một BBTN: cột pha của máy và N).
// Hạng mục theo QĐ 1901 Điều 9 Bảng 3; tiêu chí theo Chương VII (Điều 57–63 áp dụng tương tự Điều 28–31, 38, 39 của MBA).
// Biến dòng chân sứ dùng khối Lõi TI (js/domain/blocks/ct-core.js). Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 3.
(function () {
  'use strict';

  const col = (k, label, doc, o = {}) => Object.assign({ k, label, doc }, o);
  const PH3 = ['A', 'B', 'C'];
  const MIN_CORES = 4, MAX_CORES = 7, N_CORES = 3; // BCT: 4–7 cuộn nhị thứ như template; trung tính tối đa 3 cuộn
  const BTYPES = ['OIP', 'RIP', 'RIS', 'RBP', 'GIF', 'Khác'];
  const TGD_MODES = ['UST', 'GAR', 'GND'];
  // Vật liệu cuộn dây → hằng số quy đổi R một chiều theo nhiệt độ: R2 = R1 × (K + t2) / (K + t1)
  const MATS = ['Đồng (Cu)', 'Nhôm (Al)'];
  const matK = m => (/^Nhôm|Al/i.test(String(m || '')) ? 245 : 235);
  // Sứ: điện áp đo (kV) và sơ đồ đo mặc định theo hàng như template
  const UD = { tgd1: ['10', 'UST'], r1: ['2.5', ''], tgd2: ['0.5', 'GAR'], r2: ['1', ''] };
  const REASONS = ['Sau lắp đặt', '1 năm sau lắp đặt', 'Định kỳ 3 năm', 'Định kỳ 6 năm', 'Tăng cường', 'Đột xuất', 'Sau sửa chữa/đại tu'];

  // Thông tin chung (trang 1 của template)
  const META = [
    { k: 'meta.project', label: 'Tên dự án / tên trạm' },
    { k: 'meta.site', label: 'Vị trí lắp đặt' },
    { k: 'meta.manuf', label: 'Hãng sản xuất' },
    { k: 'meta.serial', label: 'Số chế tạo', serial: true },
    { k: 'meta.year', label: 'Năm sản xuất' },
    { k: 'meta.type', label: 'Kiểu loại' },
    { k: 'meta.power', label: 'Công suất (MVAr)', placeholder: 'vd: 91' },
    { k: 'meta.voltage', label: 'Điện áp định mức (kV)', placeholder: 'vd: 550/√3' },
    { k: 'meta.current', label: 'Dòng định mức (A)' },
    { k: 'meta.vector', label: 'Tổ đấu dây', placeholder: 'YN' },
    { k: 'meta.imp', label: 'Trở kháng định mức (Ω)', num: true, placeholder: 'theo nameplate' },
    { k: 'meta.L', label: 'Điện cảm định mức (H) — khi nameplate không ghi Ω', num: true, placeholder: 'Zđm = 2π·50·L' },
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
  // Pha của máy đang lập (3 pha rời: 'A' | 'B' | 'C'); '' = máy 3 pha chung
  const unitOf = cfg => (['A', 'B', 'C'].includes(String((cfg && cfg.unit) || '').toUpperCase()) ? String(cfg.unit).toUpperCase() : '');
  // Pha cuộn dây của máy: 3 pha chung A, B, C; 3 pha rời: pha của máy
  const phasesOf = cfg => (unitOf(cfg) ? [unitOf(cfg)] : PH3.slice());
  // Cột sứ / BCT: các pha của máy và trung tính N
  const colsOf = cfg => phasesOf(cfg).concat('N');
  const objText = cfg => `(${colsOf(cfg).join(',')}) – Vỏ`;
  const coreOn = cfg => String((cfg && cfg.coreGround) || '') === '1';
  // Đầu phân dòng BCT như template: cuộn 1..n-1 có S1-S2..S1-S5, cuộn n chỉ S1-S2
  const tapsOf = n => w => (w < n ? [2, 3, 4, 5] : [2]);

  function build(cfg) {
    const unit = unitOf(cfg), PH = phasesOf(cfg), COLS = colsOf(cfg), cores = clampCores(cfg.bctCores);
    const hdrOf = (gid, k, def) => ((cfg.hdr || {})[`${gid}.${k}`]) || def;
    // R một chiều, trở kháng: luôn đủ AN, BN, CN như template; 3 pha rời: cột của máy khác trong tổ để so sánh giữa 3 máy
    const pairCol = (gid, p, x) => col(p, hdrOf(gid, p, unit && p !== unit ? `${p}N (máy ${p} của tổ)` : `${p}N`), undefined,
      Object.assign({ phase: true, ph: p, other: !!unit && p !== unit, defLabel: `${p}N`, hk: `${gid}.${p}` }, x));

    const IR_COLS = [col('r15', 'R15″ (MΩ)'), col('r60', 'R60″ (MΩ)'), col('r600', 'R600″ (MΩ)'),
      col('kht', 'Kht = R60/R15', undefined, { auto: true }), col('pi', 'PI = R600/R60', undefined, { auto: true }), col('u', 'Điện áp đo (V)', undefined, { text: true, placeholder: '5000' })];
    const irRow = { k: 'w', label: hdrOf('kh.ir', 'w', objText(cfg)), defLabel: objText(cfg) };
    const ir = { id: 'kh.ir', title: 'Số liệu đo', rows: [irRow], cols: IR_COLS };
    const ir20 = { id: 'kh.ir20', title: 'Quy đổi về 20 °C (tự tính)', readonly: true, rows: [irRow], cols: IR_COLS.map(c => Object.assign({}, c, { calc: true, auto: false })) };
    // Lõi từ / gông từ: chỉ khi có điểm nối đất đưa ra ngoài vỏ (Bảng 3 ghi chú a); đo R60 ở 2500 V
    const core = {
      id: 'kh.core', title: 'Lõi từ, gông từ (MΩ)',
      rows: [{ k: 'core', label: 'Lõi từ – Vỏ (Core – Earth)' }, { k: 'clamp', label: 'Gông từ – Vỏ (Clamp – Earth)' }, { k: 'cc', label: 'Lõi từ – Gông từ (Core – Clamp)' }],
      cols: [col('r60', 'R60″ (MΩ)'), col('u', 'Điện áp đo (V)', undefined, { text: true, placeholder: '2500' })],
    };
    // Sứ đầu vào: hàng = thông số, cột = sứ (pha của máy + N); điện áp và sơ đồ đo theo hàng như template
    const bCols = COLS.map(p => col(p, hdrOf('kh.b', p, p), undefined, { phase: true, defLabel: p, hk: `kh.b.${p}` }));
    const bRows = [
      { k: 'type', label: 'Kiểu loại (Type)', text: true }, { k: 'manuf', label: 'Hãng sản xuất', text: true }, { k: 'serial', label: 'Số chế tạo sứ', text: true, serial: true },
      { k: 'tgd1', label: 'Lõi – ty sứ: tgδ (%)' }, { k: 'c1', label: 'Lõi – ty sứ: C1 (pF)' }, { k: 'r1', label: 'Lõi – ty sứ: Rcđ (MΩ)' },
      { k: 'tgd2', label: 'Ty sứ – vỏ: tgδ (%)' }, { k: 'c2', label: 'Ty sứ – vỏ: C2 (pF)' }, { k: 'r2', label: 'Ty sứ – vỏ: Rcđ (MΩ)' },
      // số liệu nhãn sứ / xuất xưởng để so sánh (không in vào BBTN)
      { k: 'c1n', label: 'C1 nhãn sứ / xuất xưởng (pF)', nodoc: true }, { k: 'tgd1n', label: 'tgδ C1 nhãn sứ / xuất xưởng (%)', nodoc: true },
    ];
    const bushing = {
      id: 'kh.b', title: 'Số liệu đo', transposed: true, editHdr: true, rows: bRows,
      cols: bCols.concat([col('u', 'U đo (kV)', undefined, { text: true }), col('d', 'Sơ đồ đo', undefined, { text: true, options: TGD_MODES })]),
      skip: (r, c) => (c === 'u' && !UD[r]) || (c === 'd' && !(UD[r] && UD[r][1])),
    };
    const b20 = {
      id: 'kh.b20', title: 'Quy đổi về 20 °C (tự tính)', transposed: true, readonly: true,
      rows: bRows.filter(r => !['r1', 'r2', 'c1n', 'tgd1n'].includes(r.k)).map(r => Object.assign({}, r, { label: r.label.replace('(%)', '@20 °C (%)') })),
      cols: bCols.map(c => Object.assign({}, c, { calc: true })),
    };
    const wRow = { k: 'w', label: 'Cuộn dây – vỏ' };
    const WT_COLS = [col('tgd', 'tgδ (%)'), col('c', 'C (pF)'), col('u', 'U đo (kV)', undefined, { text: true, placeholder: '10' }),
      col('d', 'Sơ đồ đo', undefined, { text: true, options: TGD_MODES, placeholder: 'GND' })];
    const wtgd = { id: 'kh.wtgd', title: 'Số liệu đo', rows: [wRow], cols: WT_COLS };
    const wtgd20 = { id: 'kh.wtgd20', title: 'Quy đổi về 20 °C (tự tính, K2 Bảng 7)', readonly: true, rows: [wRow], cols: WT_COLS.map(c => Object.assign({}, c, { calc: true })) };
    // R một chiều (mΩ): AN, ∆RAN, BN, ∆RBN, CN, ∆RCN, ∆R(A,B,C) như template; ∆R pha = lệch so với xuất xưởng cùng nhiệt độ
    const dcr = {
      id: 'kh.dcr', title: 'Điện trở một chiều (mΩ)', editHdr: true, rows: [{ k: 'm', label: 'Đo' }],
      cols: PH3.flatMap(p => [pairCol('kh.dcr', p), col(`d${p}`, `∆R${p}N (%)`, undefined, { auto: true })]).concat([col('dabc', '∆R(A,B,C) (%)', undefined, { auto: true })]),
    };
    const dcrxx = {
      id: 'kh.dcrxx', title: 'Xuất xưởng / giá trị khởi đầu (mΩ) — để so sánh, không in', nodoc: true,
      rows: [{ k: 'xx', label: 'Xuất xưởng' }], cols: PH3.map(p => pairCol('kh.dcrxx', p)),
    };
    // R một chiều quy về nhiệt độ so sánh (mặc định 75 °C) theo vật liệu cuộn dây — số trung gian, không in
    const dcrConv = {
      id: 'kh.dcrc', title: 'Quy đổi nhiệt độ (tự tính, không in)', readonly: true, nodoc: true,
      rows: [{ k: 'c', label: 'R quy về nhiệt độ so sánh (mΩ)' }], cols: PH3.map(p => col(p, `${p}N`, undefined, { calc: true })),
    };
    // Trở kháng: nhập Z (Ω) đo trực tiếp, hoặc điện cảm L (H) đo được → Z = 2π·50·L·√(1 + tan²φ); tanφ (%) → R tác dụng
    const imp = {
      id: 'kh.imp', title: 'Trở kháng (Ω)', editHdr: true,
      rows: [{ k: 'z', label: 'Trở kháng Z (Ω)' }, { k: 'l', label: 'Điện cảm L đo (H) — khi máy đo cho L', nodoc: true }, { k: 'tan', label: 'tanφ (%)', nodoc: true }],
      cols: PH3.map(p => pairCol('kh.imp', p, { auto: true })),
    };
    const impc = {
      id: 'kh.impc', title: 'Tính trung gian (tự tính, không in)', readonly: true, nodoc: true,
      rows: [{ k: 'xl', label: 'Điện kháng XL (Ω)' }, { k: 'r', label: 'Điện trở tác dụng R = XL·tanφ (Ω)' }],
      cols: PH3.map(p => col(p, `${p}N`, undefined, { calc: true })),
    };

    // Biến dòng chân sứ: tỷ số định mức và cấp chính xác theo đầu phân dòng (không in), rồi lưới Lõi TI (cách điện, tỷ số, R một chiều, từ hóa)
    const taps = tapsOf(cores);
    const bctRated = {
      id: 'bct.rated', title: 'Tỷ số định mức & cấp chính xác (không in)', nodoc: true,
      rows: CtCore.tapRows(cores, 1, taps).map(r => Object.assign({}, r, { label: `Cuộn ${r.w} · S1-S${r.s}` })),
      cols: [col('kn', 'Tỷ số định mức', undefined, { text: true, placeholder: 'vd 2000/1' }), col('cls', 'Cấp chính xác', undefined, { text: true, placeholder: 'vd 5P20 / 0,5' })],
    };
    const ct = CtCore.grids({ prefix: 'bct', phases: COLS, cores, cfg, labelKey: kind => `bctLbl_${kind}`, exPhases: PH, exLastS: 4, tapsOf: taps });
    ct.splice(ct.findIndex(g => g.id === 'bct.dcr') + 1, 0, CtCore.r75Grid(ct.find(g => g.id === 'bct.dcr'), 'Ω'));
    ct.push(CtCore.exGrid('bct.ex.N', 'Đặc tính từ hóa — Trung tính N', undefined, Math.min(N_CORES, cores), 4));

    const KMODES = (typeof BushingK !== 'undefined' ? BushingK.modeOptions() : ['Nhập hệ số K']).filter(m => (typeof BushingK === 'undefined' ? true : BushingK.resolve(m).kind !== 'hitachi'));
    const sections = [
      {
        id: 'visual', no: 1, title: 'Kiểm tra bên ngoài', en: 'Visual inspection',
        fields: [{ k: 'visual.text', label: 'Kết quả kiểm tra', type: 'textarea' }, { k: 'visual.eval', label: 'Đánh giá', type: 'select', options: ['', 'Đạt', 'Không đạt'] }],
      },
      {
        id: 'ir', no: 2, title: 'Điện trở cách điện các cuộn dây', en: 'Winding insulation resistance',
        fields: [{ k: 'ir.t', label: 'Nhiệt độ đo (°C)', num: true }, { k: 'ir.r60xx', label: 'R60 xuất xưởng / khởi đầu (MΩ) — để so sánh', num: true },
          { k: 'ir.txx', label: 'Nhiệt độ đo R60 xuất xưởng (°C)', num: true }],
        grids: [ir, ir20],
      },
    ];
    if (coreOn(cfg)) sections.push({ id: 'core', no: 2, title: 'Điện trở cách điện lõi từ và gông từ', en: 'Core, clamp insulation resistance', grids: [core] });
    sections.push(
      {
        id: 'bushing', no: 3, title: 'Trị số tgδ các sứ đầu vào', en: 'Tgδ of bushings',
        fields: [
          { k: 'b.t', label: 'Nhiệt độ đo (°C)', num: true },
          { k: 'b.btype', label: 'Loại cách điện sứ', type: 'select', options: BTYPES },
          { k: 'b.kmode', label: 'Cách quy đổi về 20 °C', type: 'select', options: KMODES },
          { k: 'b.k', label: 'Hệ số K (tgδ20 = tgδ × K) — khi chọn nhập K', num: true },
        ],
        grids: [bushing, b20],
      },
      {
        id: 'wtgd', no: 4, title: 'Trị số tgδ các cuộn dây', en: 'Tgδ of windings',
        fields: [{ k: 'wtgd.t', label: 'Nhiệt độ đo (°C)', num: true }, { k: 'wtgd.obj', label: 'Đối tượng đo', placeholder: objText(cfg) },
          { k: 'wtgd.cref', label: 'C xuất xưởng / khởi đầu (pF) — để so sánh', num: true }],
        grids: [wtgd, wtgd20],
      },
      { id: 'dcr', no: 5, title: 'Điện trở một chiều các cuộn dây', en: 'Winding resistance', fields: [{ k: 'dcr.t', label: 'Nhiệt độ đo (°C)', num: true },
        { k: 'dcr.txx', label: 'Nhiệt độ đo xuất xưởng (°C)', num: true, placeholder: '75' },
        { k: 'dcr.mat', label: 'Vật liệu cuộn dây (hằng số quy đổi 235 / 245)', type: 'select', options: MATS }], grids: [dcr, dcrConv, dcrxx] },
      { id: 'imp', no: 6, title: 'Đo trở kháng', en: 'Impedance', grids: [imp, impc] },
      {
        id: 'moisture', no: 7, title: 'Đo hàm lượng ẩm trong cách điện cứng', en: 'Moisture in solid insulation',
        fields: [{ k: 'moist.val', label: 'Độ ẩm cách điện cứng (%)', num: true }, { k: 'moist.method', label: 'Phương pháp / thiết bị', placeholder: 'vd: FDS/PDC – Omicron Dirana' }],
      },
      {
        id: 'bct', no: 8, title: 'Kiểm tra biến dòng chân sứ', en: 'Bushing CT',
        fields: [
          { k: 'bct.visual', label: 'Kiểm tra bên ngoài', placeholder: 'Bình thường' },
          { k: 'bct.t_ir', label: 'Nhiệt độ đo cách điện (°C)', num: true },
          { k: 'bct.polarity', label: 'Kết quả kiểm tra cực tính', placeholder: 'vd: Đúng cực tính (S1-S2)' },
          { k: 'bct.t_dcr', label: 'Nhiệt độ đo điện trở 1 chiều (°C)', num: true },
        ],
        grids: [bctRated].concat(ct),
      },
    );
    return { sections, head: META, tail: CLOSING, layout: 'KH', unit, phases: PH, cols: COLS, cores, coreGround: coreOn(cfg) };
  }

  window.KhSchema = { build, UD, MATS, matK, clampCores, unitOf, phasesOf, colsOf, objText, coreOn, tapsOf, META, CLOSING, REASONS, BTYPES, PH3, MIN_CORES, MAX_CORES, N_CORES };
})();
