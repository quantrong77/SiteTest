// Chống sét van không khe hở (CSV) — biểu mẫu nhập liệu theo mẫu BBTN chống sét van của đơn vị (bộ 3 pha, mỗi pha 1–4
// phần tử / tầng). Hạng mục theo QĐ 1901 Điều 15 Bảng 26 mục II; mục 6 "Đo tổn hao công suất" theo mẫu của đơn vị (QĐ không
// nêu ngưỡng). Mục số 1–6 trùng thứ tự bảng hạng mục trang 1 của mẫu BBTN. Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 6.
// sheetRule ở hàng bảng: quy tắc đánh giá nhanh của phiếu nhập liệu hiện trường (tools/gsheet), chỉ dùng ngưỡng QĐ 1901.
(function () {
  'use strict';

  const col = (k, label, o = {}) => Object.assign({ k, label }, o);
  const PH3 = ['A', 'B', 'C'];
  const MAX_ELEMS = 4;
  const REASONS = ['Sau lắp đặt', '1 năm sau lắp đặt', 'Định kỳ 1 năm', 'Định kỳ 3 năm', 'Sau giông bão', 'Tăng cường', 'Đột xuất', 'Sau sửa chữa/đại tu'];
  const EVAL = ['', 'Đạt', 'Không đạt'];
  const OKNG = ['Đạt', 'Không đạt'];

  const META = [
    { k: 'meta.project', label: 'Tên dự án / tên trạm' },
    { k: 'meta.site', label: 'Vị trí lắp đặt' },
    { k: 'meta.manuf', label: 'Hãng sản xuất' },
    { k: 'meta.type', label: 'Kiểu loại' },
    { k: 'meta.year', label: 'Năm sản xuất' },
    { k: 'meta.voltage', label: 'Điện áp định mức Ur (kV)', placeholder: 'vd: 192' },
    { k: 'meta.idn', label: 'Dòng phóng danh định (kA)', placeholder: 'vd: 10' },
    { k: 'meta.uc', label: 'Điện áp vận hành liên tục Uc (kV)', placeholder: 'vd: 154' },
    { k: 'meta.serial', label: 'Số chế tạo pha A (hoặc cả bộ)', serial: true },
    { k: 'meta.serialB', label: 'Số chế tạo pha B', serial: true },
    { k: 'meta.serialC', label: 'Số chế tạo pha C', serial: true },
    { k: 'meta.counter', label: 'Kiểu bộ đếm sét / đồng hồ dòng rò', placeholder: 'vd: 3EX5 050' },
    { k: 'meta.reason', label: 'Lý do kiểm định, thí nghiệm', type: 'select', options: REASONS },
    { k: 'meta.date', label: 'Ngày thí nghiệm' },
    { k: 'meta.ambT', label: 'Nhiệt độ môi trường (°C)', num: true },
    { k: 'meta.hum', label: 'Độ ẩm (%)', num: true },
  ];
  const CLOSING = [
    { k: 'meta.remark', label: 'Ghi chú (Remark)', type: 'textarea' },
    { k: 'meta.conclusion', label: 'Kết luận (Conclusion)', type: 'textarea' },
  ];

  const clampElems = n => Math.min(MAX_ELEMS, Math.max(1, Math.round(+n) || 2));
  // Tên phần tử theo mẫu BBTN: 2 phần tử "Tầng dưới (phần tử 1)", "Tầng trên (phần tử 2)"; còn lại "Phần tử k"
  const elemLabel = (i, n) => (n === 2 ? (i === 1 ? 'Tầng dưới (phần tử 1)' : 'Tầng trên (phần tử 2)') : n === 1 ? 'Cả chống sét van (1 phần tử)' : `Phần tử ${i}${i === 1 ? ' (dưới cùng)' : i === n ? ' (trên cùng)' : ''}`);
  const elemsOf = n => Array.from({ length: n }, (_, i) => ({ k: `e${i + 1}`, e: i + 1, label: elemLabel(i + 1, n) }));

  function build(cfg) {
    const n = clampElems(cfg.elems);
    const pcol = p => col(p, `Pha ${p}`, { phase: true });

    // 1. Bên ngoài + nhiệt độ 3 pha (soi phát nhiệt, CSV đang vận hành)
    const therm = {
      id: 'csv.therm', title: 'Nhiệt độ thân chống sét van khi soi phát nhiệt (°C) — CSV đang vận hành',
      rows: [{ k: 't', label: 'Nhiệt độ điểm nóng nhất (°C)', sheetRule: { range: 10, unit: '°C' } }],
      cols: PH3.map(pcol),
    };
    // 2. Cách điện: cả bộ (khi đo được), từng phần tử, phần đế
    const irRows = (n > 1 ? [{ k: 'all', label: 'Toàn bộ chống sét van', main: true, u: '5000' }] : [])
      .concat(elemsOf(n).map(r => Object.assign({ main: true, u: '5000' }, r)), [{ k: 'base', label: 'Phần đế chống sét', base: true, u: '1000' }])
      .map(r => Object.assign(r, { sheetRule: r.base ? { min: 2, unit: 'MΩ', cols: PH3 } : { min: 1000, unit: 'MΩ', cols: PH3 } }));
    const ir = {
      id: 'csv.ir', title: 'Điện trở cách điện (MΩ)',
      rows: irRows,
      cols: PH3.map(pcol).concat([col('u', 'Điện áp đo (V DC)', { text: true })]),
    };
    // 3. Dòng rò ở điện áp vận hành: tổng, thành phần điện trở, sóng hài bậc 3
    const leak = {
      id: 'csv.leak', title: 'Dòng điện rò ở điện áp vận hành',
      rows: [
        { k: 'it', label: 'Dòng rò tổng Irò đo được (mA)', unit: 'mA', sheetRule: { leak: [2, 2.8], ref: 'i0' } },
        { k: 'im', label: 'Irò đọc trên đồng hồ dòng rò (mA)', unit: 'mA', sheetRule: { leak: [2, 2.8], ref: 'i0' } },
        { k: 'i0', label: 'Irò* ngay sau khi đóng điện lần đầu (mA)', unit: 'mA' },
        { k: 'ir', label: 'Thành phần điện trở Ir (µA)', unit: 'µA', sheetRule: { times: 4, ref: 'ir0' } },
        { k: 'ir0', label: 'Ir giá trị khởi đầu (µA)', unit: 'µA' },
        { k: 'i3', label: 'Thành phần sóng hài bậc 3 (µA)', unit: 'µA' },
      ],
      cols: PH3.map(pcol),
    };
    // 4. Điện áp tham chiếu tại dòng tham chiếu (theo NSX)
    const ref = {
      id: 'csv.ref', title: 'Điện áp tại dòng điện tham chiếu',
      rows: [{ k: 'iref', label: 'Dòng điện tham chiếu Iref (mA)', unit: 'mA' }, { k: 'uref', label: 'Điện áp tham chiếu Uref đo được (kV)', unit: 'kV' }],
      cols: PH3.map(pcol),
    };
    // 5. Bộ đếm sét, đồng hồ dòng rò
    const cnt = {
      id: 'csv.cnt', title: 'Số chỉ bộ đếm sét',
      rows: [{ k: 'before', label: 'Số đếm trước khi thử' }, { k: 'after', label: 'Số đếm sau khi thử' }],
      cols: PH3.map(p => col(p, `Pha ${p}`, { phase: true, text: true })),
    };
    const cntOk = {
      id: 'csv.cntok', title: 'Kết quả kiểm tra',
      rows: [{ k: 'meter', label: 'Đồng hồ đo dòng rò', sheetRule: { ok: 'Đạt' } }, { k: 'cnt', label: 'Bộ đếm sét', sheetRule: { ok: 'Đạt' } }],
      cols: PH3.map(p => col(p, `Pha ${p}`, { phase: true, options: OKNG })),
    };
    // 6. Tổn hao công suất: hàng = pha × phần tử
    const loss = {
      id: 'csv.loss', title: 'Tổn hao công suất',
      rows: PH3.flatMap(ph => elemsOf(n).map(r => ({ k: `${ph}${r.e}`, ph, e: r.e, label: `Pha ${ph} – phần tử ${r.e}` }))),
      cols: [col('i', 'I (µA)'), col('p', 'P (mW)'), col('c', 'C (pF)'), col('u', 'Điện áp đo (kV AC)'), col('mode', 'Sơ đồ đo', { options: ['UST', 'GST', 'GAR'] })],
    };

    const sections = [
      { id: 'visual', no: 1, title: 'Kiểm tra bên ngoài', en: 'Visual inspection',
        fields: [{ k: 'visual.text', label: 'Kết quả kiểm tra bên ngoài', type: 'textarea' }, { k: 'visual.eval', label: 'Đánh giá', type: 'select', options: EVAL }],
        grids: [therm] },
      { id: 'ir', no: 2, title: 'Đo điện trở cách điện', en: 'Insulation resistance', fields: [{ k: 'ir.t', label: 'Nhiệt độ đo (°C)', num: true }], grids: [ir] },
      { id: 'leak', no: 3, title: 'Đo dòng rò tổng, thành phần điện trở, sóng hài bậc 3 ở điện áp vận hành', en: 'Leakage current at continuous operating voltage',
        fields: [{ k: 'leak.u', label: 'Điện áp đặt khi đo (kV)', num: true }, { k: 'leak.online', label: 'Cách đo', type: 'select', options: ['', 'Online (CSV mang điện áp lưới)', 'Nguồn thí nghiệm'] }],
        grids: [leak] },
      { id: 'ref', no: 4, title: 'Đo điện áp AC/DC tại dòng điện tham chiếu', en: 'Voltage at reference current',
        fields: [{ k: 'ref.kind', label: 'Loại điện áp', type: 'select', options: ['', 'AC (giá trị đỉnh/√2)', 'DC'] },
          { k: 'ref.min', label: 'Uref tối thiểu theo NSX (kV), nếu có', num: true }],
        grids: [ref] },
      { id: 'counter', no: 5, title: 'Kiểm tra thiết bị đếm sét và đồng hồ đo dòng rò', en: 'Counter and leakage meter check', grids: [cnt, cntOk] },
      { id: 'loss', no: 6, title: 'Đo tổn hao công suất', en: 'Power loss', grids: [loss] },
    ];
    return { sections, head: META, tail: CLOSING, layout: 'CSV', elems: n, phases: PH3.slice() };
  }

  window.CsvSchema = { build, clampElems, elemsOf, META, CLOSING, REASONS, PH3, MAX_ELEMS };
})();
