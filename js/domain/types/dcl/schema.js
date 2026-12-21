// Dao cách ly, dao tiếp địa (DCL) — biểu mẫu nhập liệu theo mẫu BBTN dao cách ly của đơn vị (một bộ 3 pha). Hạng mục theo
// QĐ 1901 Điều 13 Bảng 22; mục số 1–7 trùng thứ tự bảng hạng mục trang 1 của mẫu BBTN. Cấu hình: số bộ truyền động
// (3 pha 1 bộ / 3 bộ), số dao tiếp địa (0–2), có động cơ, số dòng bảng tiếp điểm phụ. Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 5.
// sheetRule ở hàng bảng: quy tắc đánh giá nhanh của phiếu nhập liệu hiện trường (tools/gsheet), chỉ dùng ngưỡng QĐ 1901.
(function () {
  'use strict';

  const col = (k, label, o = {}) => Object.assign({ k, label }, o);
  const PH3 = ['A', 'B', 'C'];
  const DRIVES = { 1: 'Dao cách ly 3 pha 1 bộ truyền động', 3: 'Dao cách ly 3 pha 3 bộ truyền động' };
  const AUX_TYPES = ['Dòng định mức 2–10 A (≤50 Ω)', 'Dòng định mức 200 mA (≤1 Ω)'];
  const REASONS = ['Sau lắp đặt', '1 năm sau lắp đặt', 'Định kỳ 3 năm', 'Định kỳ 6 năm', 'Tăng cường', 'Đột xuất', 'Sau sửa chữa/đại tu'];
  const EVAL = ['', 'Đạt', 'Không đạt'];
  const OKNG = ['Đạt', 'Không đạt'];

  const META = [
    { k: 'meta.project', label: 'Tên dự án / tên trạm' },
    { k: 'meta.site', label: 'Vị trí lắp đặt' },
    { k: 'meta.manuf', label: 'Hãng sản xuất' },
    { k: 'meta.serial', label: 'Số chế tạo pha A (hoặc cả bộ)', serial: true },
    { k: 'meta.serialB', label: 'Số chế tạo pha B', serial: true },
    { k: 'meta.serialC', label: 'Số chế tạo pha C', serial: true },
    { k: 'meta.year', label: 'Năm sản xuất' },
    { k: 'meta.type', label: 'Kiểu loại' },
    { k: 'meta.voltage', label: 'Điện áp định mức (kV)', placeholder: 'vd: 123' },
    { k: 'meta.current', label: 'Dòng định mức (A)', placeholder: 'vd: 2000' },
    { k: 'meta.reason', label: 'Lý do kiểm định, thí nghiệm', type: 'select', options: REASONS },
    { k: 'meta.date', label: 'Ngày thí nghiệm' },
    { k: 'meta.ambT', label: 'Nhiệt độ môi trường (°C)', num: true },
    { k: 'meta.hum', label: 'Độ ẩm (%)', num: true },
  ];
  const CLOSING = [
    { k: 'meta.remark', label: 'Ghi chú (Remark)', type: 'textarea' },
    { k: 'meta.conclusion', label: 'Kết luận (Conclusion)', type: 'textarea' },
  ];

  const drivesOf = cfg => (String(cfg && cfg.drives) === '1' ? '1' : '3');
  const esOf = cfg => Math.min(2, Math.max(0, Math.round(+(cfg && cfg.es)) || 0));
  const on = x => x === true || x === '1';
  const auxRowsOf = cfg => Math.min(30, Math.max(1, Math.round(+(cfg && cfg.auxRows)) || 12));
  // Cột theo bộ truyền động: 1 bộ → một cột chung; 3 bộ → theo pha
  const driveCols = cfg => (drivesOf(cfg) === '1' ? [{ k: 'ABC', label: 'Bộ truyền động chung' }] : PH3.map(p => ({ k: p, label: `Pha ${p}` })));

  function build(cfg) {
    const drives = drivesOf(cfg), es = esOf(cfg), motor = on(cfg.motor), auxN = auxRowsOf(cfg);
    const pcol = p => col(p, `Pha ${p}`, { phase: true });
    const dcols = driveCols(cfg);

    // 2. Hoạt động cơ khí: thao tác, liên động, tiếp điểm phụ; thời gian thao tác
    const op = {
      id: 'dcl.op', title: 'Kiểm tra sự hoạt động cơ khí',
      rows: [
        { k: 'man', label: 'Thao tác đóng mở bằng tay 3 lần', sheetRule: { ok: 'Đạt' } },
        { k: 'rem', label: 'Thao tác đóng mở từ xa 3 lần', sheetRule: { ok: 'Đạt' } },
        { k: 'lock', label: 'Liên động giữa lưỡi chính của DCL với lưỡi của dao tiếp địa', sheetRule: { ok: 'Đạt' } },
        { k: 'auxw', label: 'Sự hoạt động của các tiếp điểm phụ', sheetRule: { ok: 'Đạt' } },
      ],
      cols: PH3.map(p => col(p, `Pha ${p}`, { phase: true, options: OKNG })),
    };
    const time = {
      id: 'dcl.time', title: 'Thời gian thao tác (s)',
      rows: [{ k: 'close', label: 'Đóng (Close)' }, { k: 'open', label: 'Mở (Open)' }],
      cols: PH3.map(pcol),
    };
    // 3. Cách điện: sơ cấp – đất; mạch điều khiển (1 bộ truyền động: một giá trị, ghi ở cột pha A)
    const ir = {
      id: 'dcl.ir', title: 'Điện trở cách điện (MΩ)',
      rows: [
        { k: 'main', label: 'Phần dẫn điện sơ cấp – Đất', main: true, u: '5000', sheetRule: { min: 1000, unit: 'MΩ', cols: PH3 } },
        { k: 'ctrl', label: drives === '1' ? 'Mạch điều khiển (bộ truyền động chung: ghi ở cột pha A)' : 'Mạch điều khiển', ctrl: true, u: '500', sheetRule: { min: 2, unit: 'MΩ', cols: PH3 } },
      ],
      cols: [col('u', 'Điện áp đo (V DC)', { text: true })].concat(PH3.map(pcol)),
      skip: (r, c) => drives === '1' && r === 'ctrl' && (c === 'B' || c === 'C'),
    };
    // 4. Điện trở tiếp xúc: dòng đo, tiếp điểm chính, dao tiếp địa 1–2
    const rc = {
      id: 'dcl.rc', title: 'Điện trở tiếp xúc',
      rows: [
        { k: 'i', label: 'Dòng đo (A DC)', unit: 'A' },
        { k: 'main', label: 'Tiếp điểm chính (µΩ)', unit: 'µΩ', sheetRule: { spreadMin: 50, maxField: 'rc.max' } },
      ].concat(Array.from({ length: es }, (_, i) => ({ k: `es${i + 1}`, label: `Dao tiếp địa ${i + 1} (µΩ)`, unit: 'µΩ', es: i + 1, sheetRule: { maxField: 'rc.esMax' } }))),
      cols: PH3.map(pcol),
    };
    // 5. Động cơ: cách điện cuộn dây 1000 V DC, R một chiều cuộn dây
    const mot = {
      id: 'dcl.motor', title: 'Thí nghiệm động cơ',
      rows: [{ k: 'ir', label: 'Điện trở cách điện cuộn dây ở 1000 V DC (MΩ)', unit: 'MΩ' }, { k: 'r', label: 'Điện trở một chiều cuộn dây (Ω)', unit: 'Ω' }],
      cols: dcols.map(c => col(c.k, c.label)).concat([col('note', 'Ghi chú', { text: true })]),
    };
    // 7. Tiếp điểm phụ: 1 bộ truyền động → một bảng; 3 bộ → bảng riêng mỗi pha (hàng "A1".."An")
    const auxRows = drives === '1'
      ? Array.from({ length: auxN }, (_, i) => ({ k: `r${i + 1}`, label: String(i + 1), ph: '' }))
      : PH3.flatMap(ph => Array.from({ length: auxN }, (_, i) => ({ k: `${ph}${i + 1}`, label: `Pha ${ph} – ${i + 1}`, ph })));
    const aux = {
      id: 'dcl.aux', title: 'Điện trở tiếp xúc tiếp điểm phụ',
      rows: auxRows.map(r => Object.assign(r, { sheetRule: { maxOpt: 'aux.type', limits: [50, 1], unit: 'Ω', cols: ['r'] } })),
      cols: [col('clamp', 'Hàng kẹp', { text: true, placeholder: 'vd X1: 21-22' }), col('ab', 'Tiếp điểm', { options: ['a', 'b'] }),
        col('r', 'Điện trở (Ω)', { text: true, placeholder: 'vd 0,3' })],
    };

    const sections = [
      { id: 'visual', no: 1, title: 'Kiểm tra bên ngoài', en: 'Visual inspection',
        fields: [{ k: 'visual.text', label: 'Kết quả kiểm tra bên ngoài', type: 'textarea' }, { k: 'visual.eval', label: 'Đánh giá', type: 'select', options: EVAL }] },
      { id: 'op', no: 2, title: 'Kiểm tra sự hoạt động cơ khí', en: 'Mechanical operations test', grids: [op, time] },
      { id: 'ir', no: 3, title: 'Đo điện trở cách điện', en: 'Insulation resistance', fields: [{ k: 'ir.t', label: 'Nhiệt độ đo (°C)', num: true }], grids: [ir] },
      { id: 'rc', no: 4, title: 'Đo điện trở tiếp xúc', en: 'Contact resistance',
        fields: [{ k: 'rc.max', label: 'R tiếp xúc mạch chính tối đa theo NSX (µΩ), nếu có', num: true }]
          .concat(es ? [{ k: 'rc.esMax', label: 'R tiếp xúc dao tiếp địa tối đa theo NSX (µΩ), nếu có', num: true }] : []),
        grids: [rc] },
    ];
    if (motor) sections.push({ id: 'motor', no: 5, title: 'Thí nghiệm động cơ', en: 'Motor testing', grids: [mot] });
    sections.push(
      { id: 'hv', no: 6, title: 'Thí nghiệm điện áp xoay chiều tăng cao tần số công nghiệp', en: 'Power frequency withstand voltage',
        fields: [{ k: 'hv.u', label: 'Điện áp thử (kV)', num: true }, { k: 'hv.time', label: 'Thời gian (s)', num: true, placeholder: '60' },
          { k: 'hv.text', label: 'Kết quả', type: 'textarea' }, { k: 'hv.eval', label: 'Đánh giá', type: 'select', options: EVAL }] },
      { id: 'aux', no: 7, title: 'Đo điện trở tiếp xúc tiếp điểm phụ', en: 'Auxiliary contacts resistance',
        fields: [{ k: 'aux.type', label: 'Loại tiếp điểm phụ', type: 'select', options: AUX_TYPES }], grids: [aux] },
    );
    return { sections, head: META, tail: CLOSING, layout: 'DCL', drives, es, motor, phases: PH3.slice(), driveCols: dcols, auxRows: auxN };
  }

  window.DclSchema = { build, drivesOf, esOf, auxRowsOf, driveCols, on, META, CLOSING, REASONS, PH3, DRIVES, AUX_TYPES };
})();
