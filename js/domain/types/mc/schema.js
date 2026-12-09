// Máy cắt SF6 ≥110 kV (MC) — biểu mẫu nhập liệu theo template BBTN MC của đơn vị (một template chung cho MC 1, 2, 3, 4 chỗ cắt
// mỗi pha, có / không tụ phân áp). Hạng mục theo QĐ 1901 Điều 12 Bảng 19 mục II; tiêu chí sau Bảng 19, Bảng 20.
// Cấu hình: số chỗ cắt mỗi pha, số bộ truyền động (1 / 3 / 3 bộ hai trụ mỗi pha), số cuộn cắt, điện trở đóng trước (PIR),
// tụ phân áp, kiểu truyền động (lò xo / thủy lực / khí nén). Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 4.
(function () {
  'use strict';

  const col = (k, label, doc, o = {}) => Object.assign({ k, label, doc }, o);
  const PH3 = ['A', 'B', 'C'];
  const MAX_BREAKS = 4;
  const DRIVES = { 1: '3 pha 1 bộ truyền động', 3: '3 pha 3 bộ truyền động', '3x2': '3 bộ truyền động, hai trụ truyền động mỗi pha' };
  const MECHS = { spring: 'Lò xo', hydraulic: 'Thủy lực', pneumatic: 'Khí nén' };
  // Tiếp điểm phụ: A — dòng định mức 2–10 A (cầu đo 10 mA, 6 V DC, ≤50 Ω); B — 200 mA (≤10 mA, ≤30 mV DC, ≤1 Ω)
  const AUX_TYPES = { A: 'Dòng định mức 2–10 A (≤50 Ω)', B: 'Dòng định mức 200 mA (≤1 Ω)' };
  const REASONS = ['Sau lắp đặt', '1 năm sau lắp đặt', 'Định kỳ 3 năm', 'Định kỳ 6 năm', 'Tăng cường', 'Đột xuất', 'Sau sửa chữa/đại tu'];
  const EVAL = ['', 'Đạt', 'Không đạt'];

  const META = [
    { k: 'meta.project', label: 'Tên dự án / tên trạm' },
    { k: 'meta.site', label: 'Vị trí lắp đặt' },
    { k: 'meta.manuf', label: 'Hãng sản xuất' },
    { k: 'meta.serial', label: 'Số chế tạo (pha A hoặc cả máy cắt)', serial: true },
    { k: 'meta.serialB', label: 'Số chế tạo pha B (nếu riêng)', serial: true },
    { k: 'meta.serialC', label: 'Số chế tạo pha C (nếu riêng)', serial: true },
    { k: 'meta.year', label: 'Năm sản xuất' },
    { k: 'meta.type', label: 'Kiểu loại' },
    { k: 'meta.voltage', label: 'Điện áp định mức (kV)', placeholder: 'vd: 245' },
    { k: 'meta.current', label: 'Dòng định mức (A)', placeholder: 'vd: 3150' },
    { k: 'meta.isc', label: 'Dòng cắt ngắn mạch định mức (kA)', placeholder: 'vd: 40' },
    { k: 'meta.mech', label: 'Kiểu truyền động (ghi trên BBTN)', placeholder: 'vd: Lò xo, 3 pha truyền động riêng' },
    { k: 'meta.reason', label: 'Lý do kiểm định, thí nghiệm', type: 'select', options: REASONS },
    { k: 'meta.date', label: 'Ngày thí nghiệm' },
    { k: 'meta.ambT', label: 'Nhiệt độ môi trường (°C)', num: true },
    { k: 'meta.hum', label: 'Độ ẩm (%)', num: true },
  ];
  const CLOSING = [
    { k: 'meta.remark', label: 'Ghi chú (Remark)', type: 'textarea' },
    { k: 'meta.conclusion', label: 'Kết luận (Conclusion)', type: 'textarea' },
  ];

  const clampBreaks = n => Math.min(MAX_BREAKS, Math.max(1, Math.round(+n) || 1));
  const drivesOf = cfg => (['1', '3', '3x2'].includes(String(cfg && cfg.drives)) ? String(cfg.drives) : '3');
  // Máy cắt luôn có 2 cuộn cắt (chủ dự án 09/12/2026); khóa cfg.trips giữ để mở biên bản cũ, mọi giá trị coi là 2
  const tripsOf = () => 2;
  const on = x => x === true || x === '1';
  // Cột của bảng cuộn đóng/cắt và động cơ: 1 bộ truyền động → một cột chung; 3 bộ → theo pha
  const driveCols = cfg => (drivesOf(cfg) === '1' ? [{ k: 'ABC', label: 'Bộ truyền động chung' }] : PH3.map(p => ({ k: p, label: `Pha ${p}` })));
  // Cuộn đóng / cắt: [{ k, coil: 'close' | 'trip1' | 'trip2', pole, label }]; hai trụ mỗi pha → mỗi cuộn hai hàng (trụ 1, trụ 2)
  function coilsOf(cfg) {
    const base = [['close', 'Cuộn đóng'], ['trip1', 'Cuộn cắt 1']].concat(tripsOf(cfg) === 2 ? [['trip2', 'Cuộn cắt 2']] : []);
    if (drivesOf(cfg) !== '3x2') return base.map(([k, label]) => ({ k, coil: k, pole: 0, label }));
    return base.flatMap(([k, label]) => [1, 2].map(p => ({ k: `${k}_p${p}`, coil: k, pole: p, label: `${label} – trụ ${p}` })));
  }
  // Hàng bảng thời gian: pha × chỗ cắt ("A1", "A2"…); 1 chỗ cắt: "A1" ghi nhãn "Pha A"
  const contactsOf = n => PH3.flatMap(p => Array.from({ length: n }, (_, i) => ({ k: `${p}${i + 1}`, ph: p, b: i + 1, label: n > 1 ? `${p}${i + 1}` : `Pha ${p}` })));

  function build(cfg) {
    const n = clampBreaks(cfg.breaks);
    const trips = tripsOf(cfg);
    const pir = on(cfg.pir), cap = on(cfg.gradCap);
    const mech = MECHS[cfg.mech] ? cfg.mech : 'spring';
    const coils = coilsOf(cfg);
    const dcols = driveCols(cfg);
    const pcol = p => col(p, `Pha ${p}`, undefined, { phase: true });

    const op = {
      id: 'mc.op', title: 'Thao tác đóng cắt',
      rows: [{ k: 'man', label: 'Thao tác đóng mở bằng tay 3 lần' }, { k: 'close', label: 'Thao tác đóng bằng điện ở điện áp thấp' }, { k: 'open', label: 'Thao tác cắt bằng điện ở điện áp thấp' }],
      cols: [col('u', 'Mức điện áp (% UĐK)', undefined, { text: true }), col('eval', 'Đánh giá', undefined, { options: ['Đạt', 'Không đạt'] })],
      skip: (r, c) => r === 'man' && c === 'u',
    };
    // Cách điện: sơ cấp – đất; giữa tiếp điểm khi cắt (từng chỗ cắt); mạch điều khiển; cuộn đóng/cắt; động cơ
    const openRows = n > 1 ? Array.from({ length: n }, (_, i) => ({ k: `open${i + 1}`, label: `Giữa các tiếp điểm khi MC cắt – chỗ cắt ${i + 1}`, b: i + 1, main: true }))
      : [{ k: 'open1', label: 'Giữa các tiếp điểm khi MC cắt', b: 1, main: true }];
    const irRows = [{ k: 'main', label: 'Phần dẫn điện sơ cấp – Đất', main: true, u: '5000' }].concat(openRows.map(r => Object.assign({ u: '5000' }, r)),
      [{ k: 'ctrl', label: 'Mạch điều khiển', ctrl: true, u: '500' }],
      coils.map(c => ({ k: c.k, label: c.label, ctrl: true, coil: c.coil, pole: c.pole, u: '500' })),
      [{ k: 'motor', label: 'Động cơ tích năng', ctrl: true, u: '500' }]);
    const ir = {
      id: 'mc.ir', title: `Điện trở cách điện (MΩ) — MC ${n} tiếp điểm/1 pha`,
      rows: irRows,
      cols: [col('u', 'Điện áp đo (V DC)', undefined, { text: true, placeholder: '' })].concat(PH3.map(pcol)),
    };
    const coil = {
      id: 'mc.coil', title: 'Điện trở một chiều cuộn đóng, cuộn cắt (Ω)',
      rows: coils.map(c => ({ k: c.k, label: c.label, coil: c.coil, pole: c.pole })),
      cols: dcols.map(c => col(c.k, c.label)),
    };
    const motor = {
      id: 'mc.motor', title: 'Động cơ tích năng / nạp áp lực',
      rows: [{ k: 'r', label: 'Điện trở một chiều (Ω)', unit: 'Ω' }, { k: 'i', label: 'Dòng tích năng (A)', unit: 'A' }, { k: 't', label: 'Thời gian tích năng (s)', unit: 's' }],
      cols: dcols.map(c => col(c.k, c.label)),
    };
    // Thời gian và R tiếp xúc: hàng = pha × chỗ cắt; độ không đồng thời tự tính (ô để trống: theo giá trị tính)
    const tCols = [col('rc', 'R tiếp xúc (µΩ)'), col('o1', trips === 2 ? 'Cắt cuộn 1 (ms)' : 'Thời gian cắt (ms)')]
      .concat(trips === 2 ? [col('o2', 'Cắt cuộn 2 (ms)')] : [], [col('c', 'Thời gian đóng (ms)')],
        pir ? [col('pir', 'Tham gia điện trở đóng trước (ms)')] : [], [col('co', 'Tiếp xúc trong chu trình CO (ms)'), col('dead', 'Ngừng tiếp xúc O–0,3 s–CO (ms)')]);
    const timing = { id: 'mc.t', title: 'Thời gian vận hành và R tiếp xúc mạch chính', rows: contactsOf(n), cols: tCols };
    const syncRows = [{ k: 'o1', label: trips === 2 ? 'Cuộn cắt 1' : 'Cắt', kind: 'o' }].concat(trips === 2 ? [{ k: 'o2', label: 'Cuộn cắt 2', kind: 'o' }] : [],
      [{ k: 'c', label: 'Đóng', kind: 'c' }], pir ? [{ k: 'pir', label: 'Tiếp điểm điện trở đóng trước (khi đóng)', kind: 'pir' }] : []);
    const syncIn = {
      id: 'mc.syncp', title: 'Độ không đồng thời trong 1 pha (ms) — ô trống: tự tính từ bảng thời gian',
      rows: syncRows, cols: PH3.map(p => col(p, `Pha ${p}`, undefined, { auto: true })),
    };
    const syncPh = {
      id: 'mc.synca', title: 'Độ không đồng thời giữa các pha (ms) — ô trống: tự tính',
      rows: syncRows, cols: [col('v', 'Giữa các pha', undefined, { auto: true })],
    };
    const auxN = Math.min(40, Math.max(1, Math.round(+cfg.auxRows) || 8));
    const aux = {
      id: 'mc.aux', title: 'Điện trở tiếp xúc tiếp điểm phụ',
      rows: Array.from({ length: auxN }, (_, i) => ({ k: `r${i + 1}`, label: String(i + 1) })),
      cols: [col('clamp', 'Hàng kẹp', undefined, { text: true, placeholder: 'vd X1: 111-112' }), col('ab', 'Tiếp điểm', undefined, { options: ['a', 'b'] }),
        col('r', 'Điện trở (Ω)', undefined, { text: true, placeholder: 'vd 0,4 hoặc 0,3/0,3/0,5' })],
    };
    const sf6 = {
      id: 'mc.sf6', title: 'Kiểm tra khí SF6',
      rows: [
        { k: 'p', label: 'Áp lực khí SF6 (bar)' }, { k: 'ppm', label: 'Độ ẩm khí (ppmv)' }, { k: 'dew', label: 'Nhiệt độ điểm sương (°C)' },
        { k: 'pur', label: 'Độ tinh khiết (%)' }, { k: 'so2', label: 'Thành phần SO2 + SOF2 (ppmv)' }, { k: 'hf', label: 'Thành phần HF (ppmv)' },
        { k: 'lv1', label: 'Tiếp điểm áp lực khí cấp 1 (bar)' }, { k: 'lv2', label: 'Tiếp điểm áp lực khí cấp 2 (bar)' },
      ],
      cols: PH3.map(pcol),
    };
    const capG = {
      id: 'mc.cap', title: 'Điện dung tụ phân áp (pF)',
      rows: Array.from({ length: n }, (_, i) => ({ k: `c${i + 1}`, label: `Tụ ${i + 1}`, b: i + 1 })),
      cols: PH3.map(pcol),
    };
    const hyd = {
      id: 'mc.hyd', title: `Đặc tính áp lực bộ truyền động ${MECHS[mech].toLowerCase()}`,
      rows: [{ k: 'loss', label: 'Tổn hao áp lực một lần đóng cắt và thời gian nạp lại ∆P/t (bar/s)' }, { k: 'fill', label: 'Thời gian nạp áp lực từ P = 0 đến Pđm (s)' }],
      cols: dcols.map(c => col(c.k, c.label, undefined, { text: true })),
    };

    const sections = [
      {
        id: 'visual', no: 1, title: 'Kiểm tra sơ bộ', en: 'Visual inspection',
        fields: [
          { k: 'visual.text', label: 'Kết quả kiểm tra bên ngoài', type: 'textarea' },
          { k: 'visual.eval', label: 'Đánh giá', type: 'select', options: EVAL },
          { k: 'op.src', label: 'Nguồn điều khiển', type: 'select', options: ['DC', 'AC'] },
        ],
        grids: [op],
      },
      { id: 'ir', no: 2, title: 'Đo điện trở cách điện', en: 'Insulation resistance', fields: [{ k: 'ir.t', label: 'Nhiệt độ đo (°C)', num: true }], grids: [ir] },
      { id: 'coil', no: 3, title: 'Đo điện trở một chiều cuộn đóng, cuộn cắt', en: 'DC resistance of close / trip coils', fields: [{ k: 'coil.t', label: 'Nhiệt độ đo (°C)', num: true }], grids: [coil] },
      { id: 'motor', no: 4, title: 'Kiểm tra động cơ tích năng', en: 'Motor testing', grids: [motor] },
      { id: 'timing', no: 5, title: 'Đo thời gian vận hành và điện trở tiếp xúc mạch chính', en: 'Operating times and main contact resistance',
        fields: [{ k: 'timing.u', label: 'Điện áp điều khiển khi đo (V DC)', placeholder: 'vd 220' }], grids: [timing].concat(n > 1 ? [syncIn] : [], [syncPh]) },
      { id: 'aux', no: 6, title: 'Đo điện trở tiếp xúc tiếp điểm phụ', en: 'Auxiliary contacts resistance', grids: [aux] },
      { id: 'sf6', no: 7, title: 'Kiểm tra khí SF6', en: 'SF6 gas', grids: [sf6] },
    ];
    if (cap) sections.push({ id: 'cap', no: 8, title: 'Đo điện dung tụ phân áp', en: 'Grading capacitors',
      fields: [{ k: 'cap.cn', label: 'Điện dung định mức mỗi tụ (pF)', num: true }, { k: 'cap.tol', label: 'Sai lệch cho phép của NSX (± %)', num: true }], grids: [capG] });
    sections.push({ id: 'hv', no: 9, title: 'Thí nghiệm điện áp xoay chiều tăng cao tần số công nghiệp', en: 'Power frequency withstand voltage',
      fields: [{ k: 'hv.u', label: 'Điện áp thử (kV)', num: true }, { k: 'hv.time', label: 'Thời gian (s)', num: true, placeholder: '60' },
        { k: 'hv.text', label: 'Kết quả', type: 'textarea' }, { k: 'hv.eval', label: 'Đánh giá', type: 'select', options: EVAL },
        // dòng thứ hai của phiếu QLTN: giữa 2 tiếp điểm ở trạng thái mở
        { k: 'hv.ou', label: 'Giữa 2 tiếp điểm mở: điện áp thử (kV)', num: true }, { k: 'hv.otime', label: 'Giữa 2 tiếp điểm mở: thời gian (s)', num: true, placeholder: '60' },
        { k: 'hv.oeval', label: 'Giữa 2 tiếp điểm mở: đánh giá', type: 'select', options: EVAL }] });
    if (mech !== 'spring') sections.push({ id: 'hyd', no: 10, title: 'Kiểm tra đặc tính áp lực làm việc của bộ truyền động thủy lực, khí nén', en: 'Hydraulic / pneumatic pressure characteristic', grids: [hyd] });
    return { sections, head: META, tail: CLOSING, layout: 'MC', breaks: n, trips, pir, cap, mech, drives: drivesOf(cfg), phases: PH3.slice(), coils, driveCols: dcols };
  }

  window.McSchema = {
    build, clampBreaks, drivesOf, tripsOf, coilsOf, driveCols, contactsOf, on,
    META, CLOSING, REASONS, PH3, DRIVES, MECHS, AUX_TYPES, MAX_BREAKS,
  };
})();
