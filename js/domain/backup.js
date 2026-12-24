// Sao lưu tự động CSDL (X43): danh sách bảng (thứ tự nạp lại: bảng cha trước), tên tiếng Việt, tình trạng sao lưu
// (quá hạn khi lâu chưa có bản thành công), tiến trình một lần sao lưu. Hàm thuần.
// Edge Function supabase/functions/backup/index.ts dùng cùng danh sách bảng (test/backup.test.js kiểm hai danh sách khớp).
(function () {
  'use strict';
  /** key: khóa duyệt trang; order: bảng khóa ghép; heavy: dòng lớn (biểu mẫu app_state) — đọc ít dòng mỗi lần */
  const TABLES = [
    { t: 'equipment_classes', key: 'code', label: 'Loại thiết bị' },
    { t: 'substations', key: 'id', label: 'Trạm' },
    { t: 'bays', key: 'id', label: 'Ngăn lộ' },
    { t: 'equipment', key: 'id', label: 'Thiết bị' },
    { t: 'equipment_location', key: 'id', label: 'Lịch sử vị trí lắp' },
    { t: 'equipment_groups', key: 'id', label: 'Tổ máy' },
    { t: 'equipment_group_members', key: 'id', label: 'Máy trong tổ' },
    { t: 'test_sessions', key: 'id', heavy: true, label: 'Lần thí nghiệm (biểu mẫu)' },
    { t: 'measurements', key: 'id', label: 'Số đo' },
    { t: 'test_findings', key: 'id', label: 'Kết quả đánh giá' },
    { t: 'documents', key: 'id', label: 'Danh sách tài liệu (không gồm tệp)' },
    { t: 'field_assignments', order: 'session_id,user_id', label: 'Giao hiện trường' },
    { t: 'field_edits', key: 'id', label: 'Nhật ký nhập hiện trường' },
    { t: 'criteria_overrides', key: 'key', label: 'Tiêu chí của đơn vị' },
    { t: 'maker_criteria', key: 'id', label: 'Tiêu chí nhà sản xuất' },
    { t: 'bushing_k_tables', key: 'id', label: 'Hệ số quy đổi sứ' },
    { t: 'workflow_guides', order: 'class_code,section_id,kind', label: 'Hướng dẫn đo' },
    { t: 'library_docs', key: 'id', label: 'Thư viện tài liệu (danh sách)' },
    { t: 'app_users', key: 'user_id', label: 'Tài khoản & vai trò' },
  ];
  const OVERDUE_H = 36;
  const KIND = { auto: 'Tự động', manual: 'Bấm tay' };
  const STATUS = { running: 'Đang chạy', done: 'Xong', error: 'Lỗi', cancelled: 'Đã hủy' };
  const labelOf = t => (TABLES.find(x => x.t === t) || { label: t }).label;

  function fmtBytes(b) {
    b = Number(b) || 0;
    if (b >= 1073741824) return `${(b / 1073741824).toFixed(2).replace('.', ',')} GB`;
    if (b >= 1048576) return `${(b / 1048576).toFixed(1).replace('.', ',')} MB`;
    return `${Math.max(b ? 1 : 0, Math.round(b / 1024))} kB`;
  }

  /** Tình trạng chung: lần thành công gần nhất, có đang chạy không, quá hạn
   * @param {{ status: string, started_at: string, finished_at?: string|null, kind: string }[]} runs mới nhất trước @param {Date} now
   * @returns {{ tone: 'pass'|'warn'|'fail'|'run', text: string, last: any, running: any }} */
  function statusOf(runs, now) {
    const list = runs || [];
    const running = list.find(r => r.status === 'running') || null;
    const last = list.find(r => r.status === 'done') || null;
    if (running) return { tone: 'run', text: 'Đang sao lưu', last, running };
    if (!last) return { tone: 'fail', text: 'Chưa có bản sao lưu thành công nào', last, running };
    const h = (now - new Date(last.finished_at || last.started_at)) / 3600000;
    if (h > OVERDUE_H) return { tone: 'fail', text: `Quá hạn: lần thành công gần nhất cách đây ${Math.floor(h / 24) ? `${Math.floor(h / 24)} ngày` : `${Math.round(h)} giờ`}`, last, running };
    const lastErr = list[0] && list[0].status === 'error' ? list[0] : null;
    if (lastErr) return { tone: 'warn', text: 'Lần gần nhất bị lỗi — bản thành công trước đó vẫn còn', last, running };
    return { tone: 'pass', text: 'Đã sao lưu', last, running };
  }

  /** Tiến trình một lần sao lưu (cột progress: { i, tasks: [{ t, rows, done, skipped }] }) */
  function progressOf(run) {
    const p = (run && run.progress) || {}, tasks = p.tasks || [], n = tasks.length || TABLES.length;
    const i = Math.min(p.i || 0, n);
    const cur = tasks[i];
    return { pct: run && run.status === 'done' ? 100 : Math.round((100 * i) / n), i, n, current: cur ? labelOf(cur.t) : '', currentRows: cur ? cur.rows || 0 : 0,
      tasks: tasks.map((k, j) => ({ t: k.t, label: labelOf(k.t), rows: k.rows || 0, done: !!k.done, skipped: k.skipped || '', now: j === i && run.status === 'running' })) };
  }

  /** Lịch sao lưu hằng ngày từ danh sách lịch pg_cron (backup_setup_status().jobs). pg_cron tính giờ UTC; Việt Nam = UTC+7.
   * @param {{ name: string, schedule: string, active?: boolean }[]} jobs
   * @returns {{ enabled: boolean, hour: number|null, raw: string }|null} null: chưa có lịch; hour null: lịch đặt tay khác dạng "0 H * * *" */
  function scheduleOf(jobs) {
    const j = (jobs || []).find(x => x && x.name === 'sao-luu-hang-ngay');
    if (!j) return null;
    const m = /^0 (\d{1,2}) \* \* \*$/.exec(String(j.schedule || '').trim());
    const h = m ? Number(m[1]) : NaN;
    return { enabled: j.active !== false, hour: h >= 0 && h <= 23 ? (h + 7) % 24 : null, raw: String(j.schedule || '') };
  }
  /** Lần chạy tự động kế tiếp (giờ Việt Nam `hour`) sau thời điểm `now` @param {number} hour @param {Date} now */
  function nextRun(hour, now) {
    const d = new Date(now.getTime());
    d.setUTCHours((hour + 17) % 24, 0, 0, 0);
    if (d <= now) d.setUTCDate(d.getUTCDate() + 1);
    return d;
  }

  // ---------------------------------------------------------------- khôi phục (X44)
  /** Lập kế hoạch khôi phục từ tên các tệp (trong .zip của Drive / của app, hoặc các tệp .json chọn lẻ):
   * `<bảng>.<nnnn>.json` xếp theo thứ tự nạp (bảng cha trước), `manifest.json` nếu có.
   * @param {string[]} names @returns {{ manifest: string|null, tables: { t: string, label: string, files: string[] }[], unknown: string[], error?: string }} */
  function restorePlan(names) {
    const list = (names || []).filter(n => n && !/\/$/.test(n) && !/(^|\/)(__MACOSX|\.)/.test(n));
    const mans = list.filter(n => /(^|\/)manifest\.json$/.test(n));
    if (mans.length > 1) return { manifest: null, tables: [], unknown: [], error: 'Tệp có nhiều bản sao lưu (nhiều manifest.json) — chọn một bản' };
    const by = {}, unknown = [];
    list.forEach(n => {
      if (mans[0] === n) return;
      const m = /(?:^|\/)([a-z_]+)\.(\d{4})\.json$/.exec(n);
      if (m && TABLES.some(x => x.t === m[1])) (by[m[1]] = by[m[1]] || []).push(n);
      else unknown.push(n);
    });
    const tables = TABLES.filter(x => by[x.t]).map(x => ({ t: x.t, label: x.label, files: by[x.t].sort() }));
    return { manifest: mans[0] || null, tables, unknown };
  }
  /** Chia các dòng thành từng đợt gửi lên CSDL (giới hạn số dòng và dung lượng; dòng lớn hơn giới hạn đi một mình)
   * @param {any[]} rows @param {number} [maxBytes] @param {number} [maxRows] @returns {any[][]} */
  function chunkRows(rows, maxBytes = 800000, maxRows = 500) {
    const out = [];
    let cur = [], size = 0;
    (rows || []).forEach(r => {
      const b = JSON.stringify(r).length + 1;
      if (cur.length && (cur.length >= maxRows || size + b > maxBytes)) { out.push(cur); cur = []; size = 0; }
      cur.push(r); size += b;
    });
    if (cur.length) out.push(cur);
    return out;
  }
  /** Cộng kết quả một đợt (backup_restore_rows) vào tổng của bảng */
  function addResult(acc, res) {
    const a = acc || { total: 0, inserted: 0, existing: 0, nouser: 0, nulled: 0, failed: 0, errors: {} };
    ['total', 'inserted', 'existing', 'nouser', 'nulled'].forEach(k => { a[k] += Number(res && res[k]) || 0; });
    Object.entries((res && res.errors) || {}).forEach(([m, n]) => { a.errors[m] = (a.errors[m] || 0) + Number(n); });
    return a;
  }

  window.Backup = { TABLES, OVERDUE_H, KIND, STATUS, labelOf, fmtBytes, statusOf, progressOf, scheduleOf, nextRun, restorePlan, chunkRows, addResult };
})();
