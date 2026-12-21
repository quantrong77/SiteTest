// Tiêu chí & phép quy đổi theo QĐ 1901/QĐ-EVNNPT (29/09/2025).
// Mọi ngưỡng ở đây đều trích từ văn bản gốc; chỗ nào QĐ dẫn về nhà sản xuất thì
// ngưỡng NSX được đọc từ file xuất xưởng / cấu hình, không tự tạo.
(function () {
  'use strict';

  // Bảng 4 (Điều 9 mục 4; trùng Bảng 45 Điều 29) — Hệ số quy đổi điện trở cách điện K1 theo độ chênh nhiệt độ
  const K1 = [[1, 1.04], [2, 1.08], [3, 1.13], [4, 1.17], [5, 1.22], [10, 1.5], [15, 1.84], [20, 2.25], [25, 2.75], [30, 3.4]];
  // Bảng 7 (Điều 9 mục 5; trùng Bảng 47 Điều 30) — Hệ số quy đổi tgδ K2 theo độ chênh nhiệt độ.
  // Cột 16 °C → 2,4 là đúng nguyên văn (đã đối chiếu bản giấy QĐ 1901), không phải lỗi đánh máy.
  const K2 = [[1, 1.05], [2, 1.10], [3, 1.15], [4, 1.20], [5, 1.25], [10, 1.55], [15, 1.95], [16, 2.4]];

  // Hiệu nhiệt độ không có trong bảng: nhân các hệ số tương ứng (vd ∆t=9 → K(5)×K(4)).
  // ∆t lẻ được làm tròn về số nguyên gần nhất; cách phân tích được trả về để hiển thị.
  function tableFactor(table, dt) {
    let rest = Math.round(Math.abs(dt));
    // Ô có trong bảng thì dùng thẳng; ngoài bảng thì nhân các cột (theo `ruleFor` của từng bảng)
    const exact = table.find(r => r[0] === rest);
    if (exact) return { k: exact[1], dt: rest, expr: `K(${rest})` };
    if (table.composeFrom) table = table.composeFrom(rest);
    const parts = [];
    let k = 1;
    while (rest > 0) {
      let pick = table[0];
      for (const row of table) if (row[0] <= rest) pick = row;
      k *= pick[1];
      parts.push(pick[0]);
      rest -= pick[0];
    }
    return { k, dt: Math.round(Math.abs(dt)), expr: parts.length ? parts.map(p => `K(${p})`).join('×') : '1' };
  }

  // Điện trở cách điện về 20 °C: đo ở t > 20 °C → R20 = R(t) × K1 (Bảng 4); đo ở t < 20 °C → R20 = R(t) ÷ K1.
  function convIR(r, tFrom, tTo) {
    const f = tableFactor(K1, tTo - tFrom);
    const val = tTo < tFrom ? r * f.k : r / f.k;
    return { val, k: f.k, expr: f.expr, dt: f.dt };
  }

  // tgδ về 20 °C: đo ở t > 20 °C → tgδ20 = tgδ(t) ÷ K2 (Bảng 7); đo ở t < 20 °C → tgδ20 = tgδ(t) × K2.
  // Quy ước đơn vị (đã xác nhận): chênh đúng 16 °C dùng K2 = 2,4; chênh > 16 °C tính bằng tích các cột còn lại (1…15),
  // không dùng cột 16 — vd 18 °C = K(15)×K(3).
  K2.composeFrom = dt => (dt > 16 ? K2.filter(r => r[0] !== 16) : K2);
  // Điều 30 mục 3 (sau Bảng 47): tgδ(t2) = K2 × tgδ(t1) khi t2 > t1. Ghi chú của QĐ in "t2 < t1 thì tgδ(t2) = tgδ(t1)/K1" là
  // NHẦM — đúng là chia cho K2 (K1 là hệ số điện trở cách điện, Bảng 4). Chủ dự án xác nhận 19/11/2026; convTgd luôn dùng K2.

  function convTgd(v, tFrom, tTo) {
    const f = tableFactor(K2, tTo - tFrom);
    const val = tTo > tFrom ? v * f.k : v / f.k;
    return { val, k: f.k, expr: f.expr, dt: f.dt };
  }

  // Điện trở một chiều: R2 = R1 (235 + t2)/(235 + t1) (Điều 9 mục 7, Điều 31)
  function convDCR(r, t1, t2) { return r * (235 + t2) / (235 + t1); }

  function interp(xs, ys, x) {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
    for (let i = 1; i < xs.length; i++) {
      if (x <= xs[i]) return ys[i - 1] + (ys[i] - ys[i - 1]) * (x - xs[i - 1]) / (xs[i] - xs[i - 1]);
    }
    return ys[ys.length - 1];
  }
  const T10_70 = [10, 20, 30, 40, 50, 60, 70];

  // Bảng 5 — R cách điện tối thiểu (MΩ), MBA 110 kV trở lên mọi công suất.
  const IR_MIN_110 = [900, 600, 400, 260, 180, 120, 80];
  const irMin = t => interp(T10_70, IR_MIN_110, t);

  // Điều 10 Bảng 10 — R cách điện cuộn dây sơ cấp TI tối thiểu (MΩ) theo điện áp danh định và nhiệt độ dầu 20–60 °C
  // (khi NSX không quy định). Nội suy tuyến tính giữa các cột như Bảng 5; ngoài 20–60 °C dùng cột biên.
  const T20_60 = [20, 30, 40, 50, 60];
  const TI_IR_PRI = [
    { over: 66, label: 'Cao hơn 66 kV', v: [1200, 600, 300, 150, 75] },
    { over: 15, label: '20–35 kV', v: [1000, 500, 250, 125, 65] },
    { over: 9.99, label: '10–15 kV', v: [800, 400, 200, 100, 50] },
    { over: -1, label: 'Thấp hơn 10 kV', v: [400, 200, 100, 50, 25] },
  ];
  // kv: điện áp danh định (kV); null nếu không đọc được điện áp
  function tiIrPriMin(kv, t) {
    if (!Number.isFinite(kv) || !Number.isFinite(t)) return null;
    const row = TI_IR_PRI.find(r => kv > r.over);
    return { min: interp(T20_60, row.v, t), cls: row.label };
  }
  // Điều 10 Bảng 13 — điện áp thử tăng cao tần số công nghiệp 1 phút phía sơ cấp TI mới theo Um (kV); TI đã vận hành: 80 %
  const TI_HV_TABLE = [[0.72, 3], [1.2, 6], [3.6, 10], [7.2, 20], [12, 28], [17.5, 38], [24, 50], [36, 70], [38.5, 75], [40.5, 80]];

  // Bảng 46 — tgδ lớn nhất cho phép cuộn dây MBA ngâm dầu (dùng khi không có giá trị khởi đầu)
  const TGD_MAX = { '110-220': [0.8, 1, 1.3, 1.7, 2.3, 3, 4], '330-500': [0.8, 1.0, 1.3, 1.7, 2.2, 2.9, 3.8] };
  const tgdMax = (t, cls) => interp(T10_70, TGD_MAX[cls || '330-500'], t);
  // MBA không có giá trị khởi đầu (Điều 30 mục 3): so với Bảng 46 — quy tgδ đo ở t1 về nhiệt độ cột Bảng 46 gần nhất (t2)
  // bằng K2 (Bảng 47, nhân các hệ số khi ∆t không có trong bảng); không nội suy Bảng 46.
  // Quy ước: cách đều hai cột (vd 15 °C) chọn cột cao hơn (chặt hơn); ngoài 10–70 °C dùng cột biên.
  function tgdTable46(tg, t1, cls) {
    const row = TGD_MAX[cls];
    if (!row || !Number.isFinite(tg) || !Number.isFinite(t1)) return null;
    let i = 0;
    T10_70.forEach((t, j) => { if (Math.abs(t - t1) <= Math.abs(T10_70[i] - t1)) i = j; });
    const t2 = T10_70[i], cv = convTgd(tg, t1, t2);
    return { t2, max: row[i], val: cv.val, k: cv.k, expr: cv.expr, dt: cv.dt, ok: cv.val <= row[i] };
  }

  // Bảng 52 — tgδ cho phép sứ mới ở 10–40 °C (Điều 38)
  const BUSHING_TGD_NEW = { OIP: 0.7, RIP: 0.7, RIS: 0.7, RBP: 1.5, GIF: 0.5 };

  // Hệ số hiệu chỉnh fc cho sứ RIP (HD vận hành sứ Hitachi Energy, Bảng 13) — tanδ20 = tanδ/fc
  const RIP_FC = { t: [0, 10, 20, 30, 40, 50, 60, 70, 80], fc: [1.45, 1.20, 1.00, 0.85, 0.77, 0.75, 0.77, 0.82, 0.90] };
  const ripFc = t => interp(RIP_FC.t, RIP_FC.fc, t);

  // Điều 29 — Hệ số phân cực PI
  function classifyPI(pi) {
    if (pi < 1) return { status: 'fail', text: 'PI<1: Nguy hiểm' };
    if (pi < 1.1) return { status: 'fail', text: '1≤PI<1,1: Kém' };
    if (pi < 1.25) return { status: 'warn', text: '1,1≤PI<1,25: Có vấn đề' };
    if (pi <= 2) return { status: 'pass', text: '1,25≤PI≤2: Tương đối tốt' };
    return { status: 'pass', text: 'PI>2: Tốt' };
  }

  // Điều 28 — Độ ẩm cách điện cứng
  function classifyMoisture(m) {
    if (m < 2.2) return { status: 'pass', text: '<2,2%: cách điện khô' };
    if (m <= 3.7) return { status: 'warn', text: '2,2–3,7%: độ ẩm trung bình (có dấu hiệu nhiễm ẩm)' };
    if (m <= 4.8) return { status: 'fail', text: '3,7–4,8%: cách điện bị ẩm' };
    return { status: 'fail', text: '>4,8%: cách điện bị nhiễm ẩm cao' };
  }

  // Độ lệch pha ∆R(%) = (Rmax − Rmin)/RTB × 100 (Điều 9 mục 7) — dùng chung cho tỷ số biến
  function phaseSpread(vals) {
    const v = vals.filter(x => Number.isFinite(x));
    if (v.length < 2) return null;
    const max = Math.max(...v), min = Math.min(...v), avg = v.reduce((a, b) => a + b, 0) / v.length;
    return (max - min) / avg * 100;
  }

  // ===== Bảng tra tiêu chuẩn IEC/IEEE mà QĐ 1901 dẫn chiếu (G5) =====
  // Chỉ ghi số hiệu tiêu chuẩn và nơi QĐ 1901 nhắc tới — KHÔNG đưa ngưỡng nào từ tiêu chuẩn vào đánh giá.
  // ok: true  = QĐ 1901 dẫn chiếu ngay trong điều khoản của hạng mục (ghi ở `where`);
  // ok: false = chỉ có trong danh mục tài liệu áp dụng (Phụ lục, mục III) → "cần xác nhận" khả năng áp dụng cho hạng mục.
  const PL3 = 'Phụ lục — III. Các tài liệu liên quan áp dụng';
  const S = (code, scope, where, ok) => ({ code, scope, where, ok: !!ok });
  const IEC60076 = S('bộ IEC 60076', 'MBA điện lực (yêu cầu chung, phương pháp thử)', `${PL3}, mục 18`, false);
  const C57_152 = S('IEEE C57.152', 'hướng dẫn thử nghiệm hiện trường MBA ngâm dầu', `${PL3}, mục 19`, false);
  const STANDARDS = {
    visual: [],
    noload: [S('IEC 60076-1', 'phương pháp đo, độ không đảm bảo đo; yêu cầu thiết bị đo', 'Điều 34 mục 2, 3', true),
      S('IEC 60076-19', 'độ không đảm bảo đo tổn hao', 'Điều 34 mục 2, 3', true)],
    ir: [C57_152, IEC60076],
    core: [C57_152],
    pi: [S('IEEE C57.152', 'đánh giá hệ số phân cực PI', 'Điều 9 Bảng 1 ghi chú d', true)],
    vector: [IEC60076],
    bushing: [S('IEC 60137', 'thí nghiệm tgδ sứ ở nhiệt độ môi trường 10–40 °C', 'Điều 38 mục 2', true),
      S('IEEE C57.12.200', 'đo đáp ứng điện môi DFR sứ có test tap', 'Điều 38 mục 2', true),
      S('bộ IEEE C57.19', 'sứ xuyên', `${PL3}, mục 19`, false)],
    bushingAC: [S('IEC 60137', 'sứ xuyên điện áp trên 1 kV', `${PL3}, mục 18 (Điều 38 chỉ dẫn cho thí nghiệm tgδ)`, false),
      S('bộ IEEE C57.19', 'sứ xuyên', `${PL3}, mục 19`, false)],
    wtgd: [C57_152, IEC60076],
    dcr: [IEC60076, C57_152],
    ratio: [IEC60076, C57_152],
    oltc: [],
    moisture: [C57_152],
    shortCircuit: [IEC60076],
    bct: [S('bộ IEC 61869', 'máy biến đổi đo lường (TI)', `${PL3}, mục 18`, false),
      S('bộ IEEE C57.13', 'máy biến đổi đo lường (TI)', `${PL3}, mục 19`, false)],
  };
  // Hạng mục chưa có trong app nhưng QĐ 1901 dẫn chiếu tiêu chuẩn ngay trong điều — để tra cứu
  const STANDARDS_EXTRA = [
    { item: 'Đo đáp ứng tần số quét (SFRA)', ref: 'Điều 44',
      std: [S('IEC 60076-18', 'đo đáp ứng tần số', 'Điều 44', true), S('IEEE C57.149-2012', 'phân tích SFRA', 'Điều 44', true),
        S('CIGRE WG A2.26', 'brochure FRA', 'Điều 44', true), S('DL/T 911-2004', 'phân tích, đánh giá (hoặc tương đương)', 'Điều 44', true)] },
    { item: 'Phân tích khí hòa tan trong dầu (DGA)', ref: 'Điều 54',
      std: [S('IEC 60599', 'diễn giải kết quả DGA', 'Điều 54', true), S('IEEE C57.104', 'diễn giải kết quả DGA', 'Điều 54', true)] },
    { item: 'Điện trở suất dầu MBA', ref: 'Điều 56', std: [S('IEC 60247', 'đo điện trở suất dầu', 'Điều 56', true)] },
  ];
  const STANDARDS_NOTE = {
    visual: 'QĐ 1901 không dẫn chiếu tiêu chuẩn riêng',
    oltc: 'QĐ 1901 không dẫn chiếu tiêu chuẩn riêng — đánh giá theo kết quả thí nghiệm và hướng dẫn NSX (Điều 37)',
  };
  const STANDARDS_LABEL = {
    visual: 'Kiểm tra bên ngoài', noload: 'Tổn hao và dòng điện không tải', ir: 'Điện trở cách điện cuộn dây, R60/R15',
    core: 'Cách điện lõi từ, gông từ', pi: 'Hệ số phân cực PI', vector: 'Cực tính, tổ đấu dây', bushing: 'Sứ xuyên: tgδ, điện dung, DFR',
    bushingAC: 'Sứ xuyên: thử điện áp AC', wtgd: 'tgδ và điện dung cuộn dây', dcr: 'Điện trở một chiều', ratio: 'Tỷ số biến',
    oltc: 'Bộ điều áp dưới tải', moisture: 'Độ ẩm cách điện cứng', shortCircuit: 'Tổn thất và điện áp ngắn mạch', bct: 'Biến dòng chân sứ',
  };
  // Danh mục tiêu chuẩn QĐ 1901 liệt kê (Phụ lục — III, mục 17–21), nguyên văn số hiệu
  const CITED = [
    { no: 17, list: ['ASTM D3612-02', 'ASTM D971', 'ASTM D3487'] },
    { no: 18, list: ['IEC 60247', 'IEC 60137', 'IEC 60599', 'IEC 60567', 'IEC 61198', 'IEC 61868', 'IEC 60156', 'IEC 62021-1', 'IEC 61620', 'IEC 61125',
      'IEC 60367', 'IEC 60840', 'IEC 60385-1', 'IEC 60480', 'IEC 62067', 'IEC 60229', 'IEC 60168', 'IEC 60383', 'IEC 60305', 'IEC 61109', 'IEC 61952',
      'IEC 62217', 'bộ IEC 60076', 'bộ IEC 61869', 'bộ IEC 62271', 'bộ IEC 60099', 'bộ IEC 60143', 'bộ IEC 60871', 'bộ IEC 60071', 'bộ IEC 60502',
      'bộ IEC 61557', 'bộ IEC 60060', 'bộ IEC 60383'] },
    { no: 19, list: ['IEEE C57.152', 'IEEE C57.104', 'IEEE Std 81', 'bộ IEEE C57.19', 'bộ IEEE C57.13', 'bộ IEEE Std 400'] },
    { no: 20, list: ['CIGRE 445', 'CIGRE 394', 'CIGRE 531', 'CIGRE TB 797'] },
    { no: 21, list: ['ISO 2719', 'ISO 3104', 'ISO 3675', 'ISO 12185', 'ISO 2049'] },
  ];
  const stdCode = s => s.code + (s.ok ? '' : ' (cần xác nhận)');
  // Dòng ngắn cho cột "Căn cứ": tiêu chuẩn dẫn chiếu trong điều trước, "cần xác nhận" sau
  function stdText(key) {
    const list = STANDARDS[key];
    if (!list) return '';
    if (!list.length) return STANDARDS_NOTE[key] || '';
    return [...list.filter(s => s.ok), ...list.filter(s => !s.ok)].map(stdCode).join('; ');
  }
  // Khóa bảng tra của một dòng đánh giá: theo căn cứ (vd R.pi, R.core) rồi theo hạng mục
  function stdKey(f, ref) {
    const R = ref || QD.REF;
    const k = Object.keys(R).find(x => R[x] === f.basis);
    return k || (STANDARDS[f.sec] ? f.sec : '');
  }
  // Tiêu chuẩn dẫn chiếu của một dòng đánh giá (tra lúc hiển thị / xuất, không ghi vào kết quả đánh giá)
  const stdOf = f => (f ? stdText(stdKey(f)) : '');

  window.QD = {
    STANDARDS, STANDARDS_EXTRA, STANDARDS_NOTE, STANDARDS_LABEL, CITED, stdText, stdKey, stdCode, stdOf,
    tiIrPriMin, TI_IR_PRI, TI_HV_TABLE,
    K1, K2, tableFactor, convIR, convTgd, convDCR, irMin, tgdMax, tgdTable46, BUSHING_TGD_NEW, ripFc, classifyPI,
    classifyMoisture, phaseSpread,
    LIMITS: {
      DCR_DEV: 2,          // Điều 9 mục 7 — ±2% so với pha khác & số liệu NSX cùng nhiệt độ
      RATIO_DEV: 0.5,      // Điều 9 mục 6, Điều 33 — 0,5%
      WINDING_C_DEV: 5,    // Điều 9 mục 5 — điện dung cuộn dây ±5% so với khởi đầu
      WINDING_TGD_OK: 1,   // tgδ hiện trường ≤1% (quy về 20 °C) coi là đạt
      WINDING_TGD_RISE: 30,// Điều 30 — tgδ quy đổi cùng nhiệt độ không tăng quá 30%
      IR_DROP: 30,         // Điều 9 mục 4 — R60@20°C không giảm quá 30%
      BUSHING_C1_DEV: 5,   // Điều 38.3.c — C1 không thay đổi quá 5% (khi NSX không quy định)
      BUSHING_TGD_RISE_FAIL: 100, BUSHING_TGD_RISE_WARN: 70, // Điều 38.3.a — trong vận hành
      CORE_NEW: 500, CORE_OLD: 100, // Điều 9 Bảng 1 ghi chú a
      NOLOAD_1PH_NEW: 10,  // Điều 34 — MBA 1 pha ≥110 kV sau lắp đặt/sửa chữa: ±10% giá trị khởi đầu
      NOLOAD_OPER: 15,     // Điều 34 — trong vận hành: ±15%
      NOLOAD_3PH_NEW: 5,   // Điều 34 mục 3 — MBA 3 pha ≥110 kV sau lắp đặt/sửa chữa: ±5% giá trị xuất xưởng
      NOLOAD_I0_NSX: 30,   // Điều 34 mục 3 — MBA 3 pha: dòng không tải không vượt quá 30% số liệu NSX
      NOLOAD_LV_PHASE: 5,  // Điều 34 mục 3 — MBA 3 pha, đo điện áp thấp: Po, Io (nguồn bc, ngắn mạch a) và (nguồn ab, ngắn mạch c) lệch ≤5%
      UK_PHASE: 3,         // Điều 35 — MBA 3 pha: Uk từng pha lệch ≤3% giá trị trung bình 3 pha
      UK_DEV: 3,           // Điều 35 — Uk sai số cho phép 3% so với giá trị ghi trên mác máy (đối chiếu Test Report)
      PK_RISE: 15,         // Điều 35 — tổn thất ngắn mạch (quy về cùng điều kiện) không lớn hơn 15% số liệu NSX
      SC_CURRENT_MIN: 25,  // QĐ 1387/QĐ-EVNNPT Điều 26 — dòng thử ngắn mạch tối thiểu (% In)
      UK1387_NEW: 5,       // QĐ 1387/QĐ-EVNNPT Điều 27 — sau lắp mới: Uk tại nấc chính lệch ≤5% so với nhãn máy
      UK1387_INIT: 3,      // QĐ 1387/QĐ-EVNNPT Điều 27 — đại tu / vận hành: Uk lệch ≤3% so với Uk ban đầu
      BCT_IR_MIN: 200,     // Điều 39 — TI chân sứ ≥200 MΩ (khi NSX không quy định)
      BUSHING_AC_PCT: 85,  // Điều 38 — thử AC 1 phút = 85% giá trị xuất xưởng
      KHT_HEALTHY: 1.3,    // Điều 29 — MBA không ẩm: R60/R15 từ 1,3–2 (10–30 °C)
      // ---- Biến dòng điện (TI), Điều 10 ----
      TI_SEC_IR_MIN: 200,  // R cách điện cuộn thứ cấp ≥200 MΩ (Mêgômmet 1000 V DC) khi NSX không quy định
      TI_TGD_NEW: 0.5,     // Bảng 11 — TI mới
      TI_TGD_OPER: 1,      // Bảng 11 — TI trong vận hành
      TI_TGD_YEARLY: 0.7,  // tgδ ≥ 0,7 % → đo tgδ 1 năm/lần để đánh giá xu hướng
      TI_DCR_DEV: 5,       // R một chiều quy cùng nhiệt độ lệch ≤5 % so với xuất xưởng
      TI_EXC_U_NEW: 3000,  // từ hóa V~A: điện áp không quá 3000 V (TI mới)
      TI_EXC_U_OPER: 2400, // … không quá 2400 V (TI đã vận hành)
      TI_SEC_HV_KV: 3,     // thử điện áp xoay chiều cuộn thứ cấp 3 kV / 1 phút (TI mới)
      TI_HV_OPER_PCT: 80,  // TI đã vận hành: 80 % mức điện áp thử
      // ---- Biến điện áp kiểu tụ (TU), Điều 11 ----
      TU_PRI_IR_MIN: 50,   // R cách điện sơ cấp loại tụ điện / cách điện khô > 50 MΩ
      TU_SEC_IR_MIN: 200,  // R cách điện cuộn thứ cấp > 200 MΩ khi NSX không quy định
      TU_DCR_DEV: 5,       // R một chiều quy cùng nhiệt độ lệch ≤5 % so với xuất xưởng
      TU_TGD_N1_NEW: 0.5,  // Bảng 16 — khối tụ TU mới, điện môi N.1 (giấy)
      TU_TGD_N23_NEW: 0.2, // Bảng 16 — N.2, N.3 (film-giấy-film, giấy-film-giấy)
      TU_TGD_N4_NEW: 0.1,  // Bảng 16 — N.4 (film)
      TU_TGD_N1_OPER: 0.8, // TU đã vận hành — N.1
      TU_TGD_N23_OPER: 0.3,// TU đã vận hành — N.2, N.3
      TU_TGD_N4_OPER: 0.15,// TU đã vận hành — N.4
      TU_TGD_TOTAL: 1,     // tgδ toàn bộ TU (gồm khối điện từ EMU) ≤1 %
      TU_TGD_YEARLY: 0.7,  // tgδ ≥ 0,7 % → đo tgδ 1 năm/lần
      TU_C_DEV: 5,         // điện dung lệch ≤5 % so với xuất xưởng / giá trị khởi đầu
      TU_C_NP_LOW: -5,     // điện dung trong −5 % … +10 % giá trị định mức (nameplate)
      TU_C_NP_HIGH: 10,
      // ---- Kháng điện dầu (KH), Điều 9 Bảng 3 (các tiêu chí khác như MBA: Chương VII áp dụng tương tự) ----
      KH_IMP_NP: 5,        // ghi chú c — trở kháng đo lệch ≤ ±5 % trở kháng định mức (nameplate)
      KH_IMP_PHASE: 2,     // ghi chú c — lệch ≤ ±2 % trở kháng trung bình 3 pha
      // ---- Máy cắt SF6 (MC), Điều 12 (sau Bảng 19, Bảng 20) — chỉ dùng khi NSX không quy định ----
      MC_IR_MAIN_MIN: 1000, // R cách điện đường dẫn sơ cấp – đất (Mêgômmet ≥2500 V) ≥1000 MΩ
      MC_IR_CTRL_MIN: 2,   // R cách điện mạch điều khiển – đất (Mêgômmet 500 V) ≥2 MΩ
      MC_SYNC_C_PH: 5,     // Bảng 20 — đóng: không đồng thời giữa các pha ≤5 ms
      MC_SYNC_C_IN: 3.3,   // Bảng 20 — đóng: giữa các tiếp điểm trong một pha ≤3,3 ms
      MC_SYNC_PIR_PH: 10,  // Bảng 20 — tiếp điểm điện trở đóng trước giữa các pha ≤10 ms
      MC_SYNC_PIR_IN: 6.7, // Bảng 20 — nhiều tiếp điểm điện trở đóng trước nối tiếp, trong một pha ≤6,7 ms
      MC_SYNC_O_PH: 3.3,   // Bảng 20 — cắt: giữa các pha ≤3,3 ms
      MC_SYNC_O_IN: 2.5,   // Bảng 20 — cắt: giữa các tiếp điểm trong một pha ≤2,5 ms
      MC_RC_PHASE: 50,     // R tiếp xúc tiếp điểm chính giữa các pha lệch ≤50 %
      MC_AUX_R_A: 50,      // R tiếp xúc tiếp điểm phụ loại 2–10 A (cầu đo 10 mA, 6 V DC) ≤50 Ω
      MC_AUX_R_B: 1,       // … loại 200 mA (≤10 mA, ≤30 mV DC) ≤1 Ω
      MC_OP_CLOSE: 85,     // đóng bằng điện ở 85 % điện áp định mức
      MC_OP_OPEN: 70,      // cắt bằng điện ở 70 % (nguồn DC; 85 % với nguồn AC)
      MC_SF6_PPM: 200,     // độ ẩm khí SF6 < 200 ppmv
      MC_SF6_DEW: -5,      // hoặc nhiệt độ điểm sương (20 °C, áp suất định mức) ≤ −5 °C
      MC_SF6_PUR_NEW: 98.5,// độ tinh khiết > 98,5 % — MC mới
      MC_SF6_PUR_OPER: 97, // > 97 % — MC đã qua vận hành
      MC_SO2_NEW: 2,       // SO2 < 2 ppmv — MC mới
      MC_SO2_OPER: 12,     // SO2 < 12 ppmv — MC đã qua vận hành
      // Dao cách ly, dao tiếp địa — Điều 13 (sau Bảng 22)
      DCL_IR_MAIN_MIN: 1000, // R cách điện phần dẫn điện sơ cấp – đất, giữa các cực (Mêgômmet ≥2500 V) ≥1000 MΩ
      DCL_IR_CTRL_MIN: 2,    // R cách điện mạch điều khiển – đất (Mêgômmet 500 V) ≥2 MΩ
      DCL_RC_PHASE: 50,      // R tiếp xúc mạch chính giữa các pha lệch ≤50 % (khi NSX không quy định)
      DCL_RC_I_MIN: 100,     // dòng đo R tiếp xúc mạch chính ≥100 A DC
      DCL_AUX_R_A: 50,       // R tiếp xúc tiếp điểm phụ loại 2–10 A ≤50 Ω
      DCL_AUX_R_B: 1,        // … loại 200 mA ≤1 Ω
      // Kháng lõi không khí (kháng khô) — Điều 16 (sau Bảng 27): kết quả theo NSX; R một chiều quy về 20 °C (hoặc nhiệt độ NSX
      // đo xuất xưởng) theo R0 = Rm × (T0 + Tk) / (Tm + Tk); trở kháng lệch so với định mức trong −0/+10 % hoặc ±5 % (theo NSX)
      KK_Z_TOL_UP: 10,     // phạm vi −0/+10 %: giới hạn trên
      KK_Z_TOL_SYM: 5,     // phạm vi ±5 %
      KK_DCR_T0: 20,       // nhiệt độ quy đổi R một chiều (°C)
      KK_TK_CU: 234.5,     // Tk dây quấn đồng (°C)
      KK_TK_AL: 225,       // Tk dây quấn nhôm (°C)
      // Chống sét van không khe hở — Điều 15 (sau Bảng 26)
      CSV_IR_MAIN_MIN: 1000, // R cách điện phần chính (Mêgômmet ≥2500 V) ≥1000 MΩ
      CSV_IR_BASE_MIN: 2,    // R cách điện phần đế (Mêgômmet 1000 V) ≥2 MΩ
      CSV_LEAK_OK: 2,        // Irò ≤2 mA (hoặc ≤1,3 × Irò*): vận hành bình thường
      CSV_LEAK_REF_X: 1.3,   // hệ số so với Irò* ngay sau đóng điện lần đầu
      CSV_LEAK_WARN: 2.8,    // 2 < Irò ≤2,8 mA: cảnh báo; >2,8 mA: tách khỏi vận hành đo cách điện
      CSV_IR_RES_X: 4,       // dòng rò thành phần điện trở ≤4 lần giá trị khởi đầu
      CSV_TEMP_SPREAD: 10,   // nhiệt độ 3 pha cùng ngăn lộ lệch ≤10 °C
    },
    // Mô tả từng ngưỡng cho trang Bộ tiêu chí (Admin chỉnh theo đơn vị; giá trị trong LIMITS luôn là giá trị gốc QĐ 1901)
    LIMIT_INFO: {
      NOLOAD_1PH_NEW: { sec: 'noload', label: 'Tổn hao không tải MBA 1 pha ≥110 kV — sau lắp đặt / sửa chữa, lệch tối đa so với giá trị khởi đầu', unit: '%', source: 'Điều 34' },
      NOLOAD_3PH_NEW: { sec: 'noload', label: 'Tổn hao không tải MBA 3 pha ≥110 kV — sau lắp đặt / sửa chữa, lệch tối đa so với giá trị xuất xưởng', unit: '%', source: 'Điều 34 mục 3' },
      NOLOAD_OPER: { sec: 'noload', label: 'Tổn hao không tải — trong vận hành, lệch tối đa so với giá trị khởi đầu', unit: '%', source: 'Điều 34' },
      NOLOAD_I0_NSX: { sec: 'noload', label: 'Dòng điện không tải MBA 3 pha — vượt tối đa so với số liệu nhà sản xuất', unit: '%', source: 'Điều 34 mục 3' },
      NOLOAD_LV_PHASE: { sec: 'noload', label: 'MBA 3 pha, đo ở điện áp thấp — Po, Io hai pha biên (nguồn bc / ab) lệch tối đa', unit: '%', source: 'Điều 34 mục 3' },
      UK_PHASE: { sec: 'shortCircuit', label: 'MBA 3 pha — Uk từng pha lệch tối đa so với trung bình 3 pha', unit: '%', source: 'Điều 35' },
      UK_DEV: { sec: 'shortCircuit', label: 'Điện áp ngắn mạch Uk — sai số tối đa so với mác máy / Test Report', unit: '%', source: 'Điều 35' },
      PK_RISE: { sec: 'shortCircuit', label: 'Tổn thất ngắn mạch Pk (quy cùng điều kiện) — lớn hơn số liệu NSX tối đa', unit: '%', source: 'Điều 35' },
      SC_CURRENT_MIN: { sec: 'shortCircuit', label: 'Dòng thử ngắn mạch tối thiểu so với dòng định mức', unit: '% In', source: 'QĐ 1387/QĐ-EVNNPT Điều 26' },
      UK1387_NEW: { sec: 'shortCircuit', label: 'Sau lắp mới — Uk tại nấc chính lệch tối đa so với nhãn máy', unit: '%', source: 'QĐ 1387/QĐ-EVNNPT Điều 27' },
      UK1387_INIT: { sec: 'shortCircuit', label: 'Đại tu / vận hành — Uk lệch tối đa so với Uk ban đầu', unit: '%', source: 'QĐ 1387/QĐ-EVNNPT Điều 27' },
      IR_DROP: { sec: 'ir', label: 'R60 quy về 20 °C cách điện cuộn dây giảm tối đa so với giá trị khởi đầu / lần trước (không áp cho lõi từ / gông từ)', unit: '%', source: 'Điều 9 mục 4' },
      KHT_HEALTHY: { sec: 'ir', label: 'Hệ số hấp thụ R60/R15 tối thiểu (MBA không ẩm, 10–30 °C)', unit: '', source: 'Điều 29' },
      CORE_NEW: { sec: 'ir', label: 'R cách điện lõi từ / gông từ tối thiểu — MBA mới, sau lắp đặt', unit: 'MΩ', source: 'Điều 9 Bảng 1 ghi chú a' },
      CORE_OLD: { sec: 'ir', label: 'R cách điện lõi từ / gông từ tối thiểu — trong vận hành', unit: 'MΩ', source: 'Điều 9 Bảng 1 ghi chú a' },
      BUSHING_C1_DEV: { sec: 'bushing', label: 'Điện dung C1 sứ thay đổi tối đa (khi NSX không quy định)', unit: '%', source: 'Điều 38 mục 3c' },
      BUSHING_TGD_RISE_WARN: { sec: 'bushing', label: 'tgδ sứ tăng so với khởi đầu — từ mức này: cần xem xét', unit: '%', source: 'Điều 38 mục 3a' },
      BUSHING_TGD_RISE_FAIL: { sec: 'bushing', label: 'tgδ sứ tăng so với khởi đầu — trên mức này: không đạt', unit: '%', source: 'Điều 38 mục 3a' },
      BUSHING_AC_PCT: { sec: 'bushing', label: 'Điện áp thử AC 1 phút sứ so với giá trị xuất xưởng', unit: '%', source: 'Điều 38 mục 2' },
      WINDING_TGD_OK: { sec: 'wtgd', label: 'tgδ cuộn dây quy về 20 °C tối đa', unit: '%', source: 'Điều 9 mục 5' },
      WINDING_TGD_RISE: { sec: 'wtgd', label: 'tgδ cuộn dây (quy cùng nhiệt độ) tăng tối đa so với xuất xưởng', unit: '%', source: 'Điều 30' },
      WINDING_C_DEV: { sec: 'wtgd', label: 'Điện dung cuộn dây thay đổi tối đa so với giá trị khởi đầu', unit: '%', source: 'Điều 9 mục 5' },
      DCR_DEV: { sec: 'dcr', label: 'Điện trở một chiều — lệch tối đa so với NSX và giữa các pha', unit: '%', source: 'Điều 9 mục 7' },
      RATIO_DEV: { sec: 'ratio', label: 'Tỷ số biến — lệch tối đa so với nameplate và giữa các pha', unit: '%', source: 'Điều 9 mục 6; Điều 33' },
      BCT_IR_MIN: { sec: 'bct', label: 'R cách điện TI chân sứ tối thiểu (khi NSX không quy định)', unit: 'MΩ', source: 'Điều 39' },
      // type: loại thiết bị của ngưỡng (không ghi = MBA) — trang Bộ tiêu chí và câu kết luận chỉ lấy ngưỡng của loại đang lập
      TI_SEC_IR_MIN: { type: 'TI', sec: 'ir', label: 'R cách điện cuộn thứ cấp tối thiểu (khi NSX không quy định)', unit: 'MΩ', source: 'Điều 10' },
      TI_TGD_NEW: { type: 'TI', sec: 'tgd', label: 'tgδ cuộn sơ cấp tối đa — TI mới', unit: '%', source: 'Điều 10 Bảng 11' },
      TI_TGD_OPER: { type: 'TI', sec: 'tgd', label: 'tgδ cuộn sơ cấp tối đa — TI trong vận hành', unit: '%', source: 'Điều 10 Bảng 11' },
      TI_TGD_YEARLY: { type: 'TI', sec: 'tgd', label: 'tgδ từ mức này: đo tgδ 1 năm/lần để đánh giá xu hướng', unit: '%', source: 'Điều 10' },
      TI_DCR_DEV: { type: 'TI', sec: 'dcr', label: 'R một chiều (quy cùng nhiệt độ) lệch tối đa so với xuất xưởng / giá trị khởi đầu', unit: '%', source: 'Điều 10' },
      TI_EXC_U_NEW: { type: 'TI', sec: 'ex', label: 'Từ hóa V~A — điện áp nâng tối đa, TI mới', unit: 'V', source: 'Điều 10' },
      TI_EXC_U_OPER: { type: 'TI', sec: 'ex', label: 'Từ hóa V~A — điện áp nâng tối đa, TI đã vận hành', unit: 'V', source: 'Điều 10' },
      TI_SEC_HV_KV: { type: 'TI', sec: 'hv', label: 'Điện áp thử xoay chiều cuộn thứ cấp 1 phút — TI mới', unit: 'kV', source: 'Điều 10' },
      TI_HV_OPER_PCT: { type: 'TI', sec: 'hv', label: 'Điện áp thử TI đã vận hành so với mức TI mới', unit: '%', source: 'Điều 10' },
      TU_PRI_IR_MIN: { type: 'TU', sec: 'ir', label: 'R cách điện sơ cấp tối thiểu — TU kiểu tụ (khi NSX không quy định)', unit: 'MΩ', source: 'Điều 11' },
      TU_SEC_IR_MIN: { type: 'TU', sec: 'ir', label: 'R cách điện cuộn thứ cấp tối thiểu (khi NSX không quy định)', unit: 'MΩ', source: 'Điều 11' },
      TU_DCR_DEV: { type: 'TU', sec: 'dcr', label: 'R một chiều (quy cùng nhiệt độ) lệch tối đa so với xuất xưởng / giá trị khởi đầu', unit: '%', source: 'Điều 11' },
      TU_TGD_N1_NEW: { type: 'TU', sec: 'tgd', label: 'tgδ khối tụ tối đa — TU mới, điện môi N.1', unit: '%', source: 'Điều 11 Bảng 16' },
      TU_TGD_N23_NEW: { type: 'TU', sec: 'tgd', label: 'tgδ khối tụ tối đa — TU mới, điện môi N.2 / N.3', unit: '%', source: 'Điều 11 Bảng 16' },
      TU_TGD_N4_NEW: { type: 'TU', sec: 'tgd', label: 'tgδ khối tụ tối đa — TU mới, điện môi N.4', unit: '%', source: 'Điều 11 Bảng 16' },
      TU_TGD_N1_OPER: { type: 'TU', sec: 'tgd', label: 'tgδ khối tụ tối đa — TU đã vận hành, N.1', unit: '%', source: 'Điều 11' },
      TU_TGD_N23_OPER: { type: 'TU', sec: 'tgd', label: 'tgδ khối tụ tối đa — TU đã vận hành, N.2 / N.3', unit: '%', source: 'Điều 11' },
      TU_TGD_N4_OPER: { type: 'TU', sec: 'tgd', label: 'tgδ khối tụ tối đa — TU đã vận hành, N.4', unit: '%', source: 'Điều 11' },
      TU_TGD_TOTAL: { type: 'TU', sec: 'tgd', label: 'tgδ toàn bộ TU (gồm khối điện từ) tối đa', unit: '%', source: 'Điều 11' },
      TU_TGD_YEARLY: { type: 'TU', sec: 'tgd', label: 'tgδ từ mức này: đo tgδ 1 năm/lần để đánh giá xu hướng', unit: '%', source: 'Điều 11' },
      TU_C_DEV: { type: 'TU', sec: 'tgd', label: 'Điện dung lệch tối đa so với xuất xưởng / giá trị khởi đầu', unit: '%', source: 'Điều 11' },
      TU_C_NP_LOW: { type: 'TU', sec: 'tgd', label: 'Điện dung — lệch dưới tối đa so với định mức (nameplate)', unit: '%', source: 'Điều 11' },
      TU_C_NP_HIGH: { type: 'TU', sec: 'tgd', label: 'Điện dung — lệch trên tối đa so với định mức (nameplate)', unit: '%', source: 'Điều 11' },
      KH_IMP_NP: { type: 'KH', sec: 'imp', label: 'Trở kháng — lệch tối đa so với trở kháng định mức (nameplate)', unit: '%', source: 'Điều 9 Bảng 3 ghi chú c' },
      KH_IMP_PHASE: { type: 'KH', sec: 'imp', label: 'Trở kháng — lệch tối đa so với trung bình 3 pha', unit: '%', source: 'Điều 9 Bảng 3 ghi chú c' },
      MC_IR_MAIN_MIN: { type: 'MC', sec: 'ir', label: 'R cách điện đường dẫn sơ cấp – đất tối thiểu (Mêgômmet ≥2500 V)', unit: 'MΩ', source: 'Điều 12' },
      MC_IR_CTRL_MIN: { type: 'MC', sec: 'ir', label: 'R cách điện mạch điều khiển, cuộn đóng/cắt, động cơ – đất tối thiểu (500 V)', unit: 'MΩ', source: 'Điều 12' },
      MC_SYNC_C_PH: { type: 'MC', sec: 'timing', label: 'Đóng — không đồng thời giữa các pha tối đa', unit: 'ms', source: 'Điều 12 Bảng 20' },
      MC_SYNC_C_IN: { type: 'MC', sec: 'timing', label: 'Đóng — không đồng thời giữa các tiếp điểm trong một pha tối đa', unit: 'ms', source: 'Điều 12 Bảng 20' },
      MC_SYNC_PIR_PH: { type: 'MC', sec: 'timing', label: 'Tiếp điểm điện trở đóng trước — không đồng thời giữa các pha tối đa', unit: 'ms', source: 'Điều 12 Bảng 20' },
      MC_SYNC_PIR_IN: { type: 'MC', sec: 'timing', label: 'Tiếp điểm điện trở đóng trước nối tiếp — không đồng thời trong một pha tối đa', unit: 'ms', source: 'Điều 12 Bảng 20' },
      MC_SYNC_O_PH: { type: 'MC', sec: 'timing', label: 'Cắt — không đồng thời giữa các pha tối đa', unit: 'ms', source: 'Điều 12 Bảng 20' },
      MC_SYNC_O_IN: { type: 'MC', sec: 'timing', label: 'Cắt — không đồng thời giữa các tiếp điểm trong một pha tối đa', unit: 'ms', source: 'Điều 12 Bảng 20' },
      MC_RC_PHASE: { type: 'MC', sec: 'timing', label: 'R tiếp xúc tiếp điểm chính — lệch giữa các pha tối đa (khi NSX không quy định)', unit: '%', source: 'Điều 12' },
      MC_AUX_R_A: { type: 'MC', sec: 'aux', label: 'R tiếp xúc tiếp điểm phụ tối đa — loại dòng định mức 2–10 A', unit: 'Ω', source: 'Điều 12' },
      MC_AUX_R_B: { type: 'MC', sec: 'aux', label: 'R tiếp xúc tiếp điểm phụ tối đa — loại dòng định mức 200 mA', unit: 'Ω', source: 'Điều 12' },
      MC_OP_CLOSE: { type: 'MC', sec: 'visual', label: 'Thao tác đóng bằng điện ở điện áp thấp — mức điện áp tối đa (khi NSX không quy định)', unit: '% Uđm', source: 'Điều 12' },
      MC_OP_OPEN: { type: 'MC', sec: 'visual', label: 'Thao tác cắt bằng điện ở điện áp thấp — mức điện áp tối đa, nguồn DC (AC: theo mức đóng)', unit: '% Uđm', source: 'Điều 12' },
      MC_SF6_PPM: { type: 'MC', sec: 'sf6', label: 'Độ ẩm khí SF6 tối đa (khi NSX không quy định)', unit: 'ppmv', source: 'Điều 12' },
      MC_SF6_DEW: { type: 'MC', sec: 'sf6', label: 'Nhiệt độ điểm sương khí SF6 tối đa (ở 20 °C, áp suất định mức)', unit: '°C', source: 'Điều 12' },
      MC_SF6_PUR_NEW: { type: 'MC', sec: 'sf6', label: 'Độ tinh khiết khí SF6 tối thiểu — MC mới', unit: '%', source: 'Điều 12' },
      MC_SF6_PUR_OPER: { type: 'MC', sec: 'sf6', label: 'Độ tinh khiết khí SF6 tối thiểu — MC đã qua vận hành', unit: '%', source: 'Điều 12' },
      MC_SO2_NEW: { type: 'MC', sec: 'sf6', label: 'Nồng độ SO2 tối đa — MC mới', unit: 'ppmv', source: 'Điều 12' },
      MC_SO2_OPER: { type: 'MC', sec: 'sf6', label: 'Nồng độ SO2 tối đa — MC đã qua vận hành', unit: 'ppmv', source: 'Điều 12' },
      DCL_IR_MAIN_MIN: { type: 'DCL', sec: 'ir', label: 'R cách điện phần dẫn điện sơ cấp – đất, giữa các cực tối thiểu (Mêgômmet ≥2500 V)', unit: 'MΩ', source: 'Điều 13' },
      DCL_IR_CTRL_MIN: { type: 'DCL', sec: 'ir', label: 'R cách điện mạch điều khiển – đất tối thiểu (500 V)', unit: 'MΩ', source: 'Điều 13' },
      DCL_RC_PHASE: { type: 'DCL', sec: 'rc', label: 'R tiếp xúc mạch chính — lệch giữa các pha tối đa (khi NSX không quy định)', unit: '%', source: 'Điều 13' },
      DCL_RC_I_MIN: { type: 'DCL', sec: 'rc', label: 'Dòng điện một chiều tối thiểu khi đo R tiếp xúc mạch chính', unit: 'A', source: 'Điều 13' },
      DCL_AUX_R_A: { type: 'DCL', sec: 'aux', label: 'R tiếp xúc tiếp điểm phụ tối đa — loại dòng định mức 2–10 A', unit: 'Ω', source: 'Điều 13' },
      DCL_AUX_R_B: { type: 'DCL', sec: 'aux', label: 'R tiếp xúc tiếp điểm phụ tối đa — loại dòng định mức 200 mA', unit: 'Ω', source: 'Điều 13' },
      KK_Z_TOL_UP: { type: 'KK', sec: 'imp', label: 'Trở kháng — sai lệch tối đa so với định mức, phạm vi −0/+10 % (theo NSX)', unit: '%', source: 'Điều 16' },
      KK_Z_TOL_SYM: { type: 'KK', sec: 'imp', label: 'Trở kháng — sai lệch tối đa so với định mức, phạm vi ±5 % (theo NSX)', unit: '%', source: 'Điều 16' },
      KK_DCR_T0: { type: 'KK', sec: 'dcr', label: 'Nhiệt độ quy đổi điện trở một chiều (khi không dùng nhiệt độ NSX đo xuất xưởng)', unit: '°C', source: 'Điều 16' },
      KK_TK_CU: { type: 'KK', sec: 'dcr', label: 'Hằng số Tk quy đổi nhiệt độ — dây quấn đồng', unit: '°C', source: 'Điều 16' },
      KK_TK_AL: { type: 'KK', sec: 'dcr', label: 'Hằng số Tk quy đổi nhiệt độ — dây quấn nhôm', unit: '°C', source: 'Điều 16' },
      CSV_IR_MAIN_MIN: { type: 'CSV', sec: 'ir', label: 'R cách điện phần chính tối thiểu (Mêgômmet ≥2500 V)', unit: 'MΩ', source: 'Điều 15' },
      CSV_IR_BASE_MIN: { type: 'CSV', sec: 'ir', label: 'R cách điện phần đế tối thiểu (Mêgômmet 1000 V)', unit: 'MΩ', source: 'Điều 15' },
      CSV_LEAK_OK: { type: 'CSV', sec: 'leak', label: 'Dòng rò tổng Irò — vận hành bình thường tối đa (khi NSX không quy định)', unit: 'mA', source: 'Điều 15' },
      CSV_LEAK_REF_X: { type: 'CSV', sec: 'leak', label: 'Dòng rò tổng — hệ số tối đa so với Irò* ngay sau đóng điện lần đầu', unit: 'lần', source: 'Điều 15' },
      CSV_LEAK_WARN: { type: 'CSV', sec: 'leak', label: 'Dòng rò tổng — ngưỡng cảnh báo trên (vượt: tách CSV khỏi vận hành)', unit: 'mA', source: 'Điều 15' },
      CSV_IR_RES_X: { type: 'CSV', sec: 'leak', label: 'Dòng rò thành phần điện trở — tối đa so với giá trị khởi đầu', unit: 'lần', source: 'Điều 15' },
      CSV_TEMP_SPREAD: { type: 'CSV', sec: 'visual', label: 'Nhiệt độ 3 pha CSV cùng ngăn lộ — chênh lệch tối đa', unit: '°C', source: 'Điều 15' },
    },
    REF: {
      visual: 'Điều 9 Bảng 1',
      noload: 'Điều 34 mục 3',
      ir: 'Điều 9 mục 4, Bảng 4 (K1), Bảng 5',
      core: 'Điều 9 Bảng 1 ghi chú a',
      pi: 'Điều 29 (PI); Điều 9 ghi chú d',
      vector: 'Điều 32 mục 3',
      bushing: 'Điều 38 mục 3, Bảng 52',
      bushingAC: 'Điều 38 mục 2, Bảng 50',
      wtgd: 'Điều 9 mục 5, Bảng 7 (K2); tgδ@20 °C ≤ 1 %',
      dcr: 'Điều 9 mục 7; Điều 31',
      ratio: 'Điều 9 mục 6; Điều 33 mục 3',
      oltc: 'Điều 37 mục 3',
      moisture: 'Điều 28 mục 3',
      shortCircuit: 'Điều 35',
      bct: 'Điều 39',
    },
  };
})();
