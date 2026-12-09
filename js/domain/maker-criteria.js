// Tiêu chuẩn theo hãng (C107 GĐ 1.4): giới hạn của nhà sản xuất theo hãng / kiểu / cấp điện áp, vd R cách điện cuộn
// thứ cấp TI, TU. Bảng CSDL maker_criteria (Admin sửa ở trang Bộ tiêu chí, nạp qua js/data/maker-criteria-repo.js);
// chưa nạp được (chưa đăng nhập, chưa chạy migration) thì dùng bảng mặc định dưới đây (cùng số liệu với migration).
// Thứ tự tra giới hạn ở lớp đánh giá: nhập riêng cho thiết bị → dòng khớp nhất ở đây → ngưỡng QĐ 1901 (Criteria.limits()).
(function () {
  'use strict';

  // Khóa giới hạn theo loại thiết bị (cột key)
  const KEYS = {
    SEC_IR_MIN: { label: 'R cách điện cuộn thứ cấp tối thiểu', unit: 'MΩ', classes: ['TI', 'TU'] },
    // Máy cắt (GĐ 4): thời gian, R tiếp xúc mỗi chỗ cắt, R cuộn đóng/cắt, thời gian tích năng, áp lực SF6 cảnh báo
    T_OPEN_MIN: { label: 'Thời gian cắt tối thiểu', unit: 'ms', classes: ['MC'] },
    T_OPEN_MAX: { label: 'Thời gian cắt tối đa', unit: 'ms', classes: ['MC'] },
    T_CLOSE_MIN: { label: 'Thời gian đóng tối thiểu', unit: 'ms', classes: ['MC'] },
    T_CLOSE_MAX: { label: 'Thời gian đóng tối đa', unit: 'ms', classes: ['MC'] },
    RC_MAX: { label: 'R tiếp xúc tiếp điểm chính tối đa (mỗi chỗ cắt)', unit: 'µΩ', classes: ['MC'] },
    COIL_R_MIN: { label: 'R một chiều cuộn đóng/cắt tối thiểu', unit: 'Ω', classes: ['MC'] },
    COIL_R_MAX: { label: 'R một chiều cuộn đóng/cắt tối đa', unit: 'Ω', classes: ['MC'] },
    MOTOR_T_MAX: { label: 'Thời gian tích năng tối đa', unit: 's', classes: ['MC'] },
    SF6_P_ALARM: { label: 'Áp lực SF6 cảnh báo (bar, 20 °C)', unit: 'bar', classes: ['MC'] },
  };

  const row = (class_code, maker, model_pattern, key, value, note) => ({ class_code, maker, model_pattern, voltage_kv: null, key, value, note });
  // Bảng R cách điện thứ cấp theo hãng (đo 1000 V DC; thiết bị dưới 1 kV đo 500 V DC) — docs/KE_HOACH_THIET_BI.md
  const DEFAULTS = [
    row('TI', 'ABB, Hitachi', 'IMB', 'SEC_IR_MIN', 1, 'Giới hạn NSX'),
    row('TI', 'Arteche', 'CA, UT, KA', 'SEC_IR_MIN', 200, 'Giới hạn NSX'),
    row('TI', 'Emek', null, 'SEC_IR_MIN', 50, 'Giới hạn NSX (kiểu mới)'),
    row('TI', 'Sieyuan', 'LVB', 'SEC_IR_MIN', 3000, 'Giới hạn NSX (kiểu mới)'),
    row('TI', 'Areva', 'IT', 'SEC_IR_MIN', 50, 'Giới hạn NSX'),
    row('TI', 'GE', 'IOSK', 'SEC_IR_MIN', 25, 'Giới hạn NSX'),
    row('TU', 'ABB, Hitachi', 'WN, WP, WS, KN, KP', 'SEC_IR_MIN', 5, 'Giới hạn NSX'),
    row('TU', 'Arteche', 'DDB, DFK, DDN, DFN', 'SEC_IR_MIN', 200, 'Giới hạn NSX'),
    row('TU', 'Sieyuan', 'TYD', 'SEC_IR_MIN', 1000, 'Giới hạn NSX (kiểu mới)'),
    row('TU', 'Areva', 'CCV', 'SEC_IR_MIN', 50, 'Giới hạn NSX'),
    row('TU', 'Alstom', 'CCV', 'SEC_IR_MIN', 25, 'Giới hạn NSX'),
    row('TU', 'GE', 'CCV', 'SEC_IR_MIN', 50, 'Giới hạn NSX'),
  ];

  let rows = DEFAULTS.slice(), source = 'default';

  // list: dòng maker_criteria (CSDL hoặc bản sao trên máy); dòng thiếu hãng / khóa / giá trị số bị bỏ qua
  function setRows(list, from) {
    rows = (list || []).filter(r => r && String(r.maker || '').trim() && r.key && Number.isFinite(Number(r.value)))
      .map(r => Object.assign({}, r, { value: Number(r.value), voltage_kv: r.voltage_kv === null || r.voltage_kv === '' || r.voltage_kv === undefined ? null : Number(r.voltage_kv) }));
    source = from || 'db';
  }
  const reset = () => { rows = DEFAULTS.slice(); source = 'default'; };

  const up = s => String(s ?? '').toUpperCase().normalize('NFC');
  const parts = s => String(s ?? '').split(/[,;|/]/).map(x => x.trim()).filter(Boolean);
  const compact = s => up(s).replace(/[^A-Z0-9]/g, '');
  // Hãng: một tên của dòng xuất hiện như một từ / cụm từ trong tên hãng của thiết bị ("GE" khớp "GE Grid", không khớp "GEC")
  const makerHit = (r, maker) => {
    const m = ` ${up(maker).replace(/[^A-Z0-9]+/g, ' ').trim()} `;
    return parts(r.maker).some(n => m.includes(` ${up(n).replace(/[^A-Z0-9]+/g, ' ').trim()} `));
  };
  // Kiểu: kiểu máy (bỏ dấu cách, gạch) bắt đầu bằng một tiền tố của dòng; dòng không ghi kiểu khớp mọi kiểu
  const modelHit = (r, model) => !String(r.model_pattern || '').trim() || parts(r.model_pattern).some(p => compact(model).startsWith(compact(p)));
  const kvHit = (r, kv) => r.voltage_kv === null || (Number.isFinite(kv) && Math.abs(r.voltage_kv - kv) < 1e-6);

  /**
   * Giới hạn của hãng cho thiết bị: dòng khớp nhất (có kiểu > chỉ hãng; có cấp điện áp > mọi cấp).
   * @param {string} cls  mã loại (TI, TU…)
   * @param {string} key  khóa giới hạn (SEC_IR_MIN…)
   * @param {{maker?: string, model?: string, kv?: number}} eq thông tin thiết bị (hãng, kiểu, điện áp định mức kV)
   * @returns {?{value: number, row: object, label: string}}
   */
  function find(cls, key, eq) {
    eq = eq || {};
    if (!String(eq.maker || '').trim()) return null;
    let best = null, bestScore = -1;
    rows.forEach(r => {
      if (r.class_code !== cls || r.key !== key || !makerHit(r, eq.maker) || !modelHit(r, eq.model) || !kvHit(r, eq.kv)) return;
      const score = (String(r.model_pattern || '').trim() ? 2 : 0) + (r.voltage_kv !== null ? 1 : 0);
      if (score > bestScore) { best = r; bestScore = score; }
    });
    if (!best) return null;
    const label = [parts(best.maker)[0], String(best.model_pattern || '').trim(), best.voltage_kv !== null ? `${best.voltage_kv} kV` : ''].filter(Boolean).join(' ');
    return { value: best.value, row: best, label };
  }

  const list = cls => rows.filter(r => !cls || r.class_code === cls);
  const keysFor = cls => Object.keys(KEYS).filter(k => KEYS[k].classes.includes(cls));

  window.MakerCriteria = { find, list, setRows, reset, keysFor, KEYS, DEFAULTS, get source() { return source; } };
})();
