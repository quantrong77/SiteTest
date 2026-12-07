// @ts-check
// Luồng công việc của một lần thí nghiệm (C105): thanh bên nhóm theo 8 bước thay vì theo kiểu màn hình.
//   1 Xuất xưởng · 2 Lịch sử · 3 Khởi tạo lần TN · 4 Nhập số liệu · 5 Đối chiếu · 6 Đánh giá theo tiêu chuẩn · 7 Đánh giá xu hướng · 8 Báo cáo & xuất
// Mô-đun chỉ sắp xếp và mô tả (không đánh giá): trạng thái Đạt / Không đạt lấy từ res của lớp nghiệp vụ.
// Bước chưa có trang (vd 5 Đối chiếu) không hiện cho tới khi có mục.
(function () {
  'use strict';

  /** @typedef {{ id: string, no: string, label: string }} FlowStep */
  /** @type {FlowStep[]} */
  const STEPS = [
    { id: 'f1', no: '1', label: 'Xuất xưởng' },
    { id: 'f2', no: '2', label: 'Lịch sử thí nghiệm' },
    { id: 'f3', no: '3', label: 'Khởi tạo lần thí nghiệm' },
    { id: 'f4', no: '4', label: 'Nhập số liệu' },
    { id: 'f5', no: '5', label: 'Đối chiếu số liệu' },
    { id: 'f6', no: '6', label: 'Đánh giá theo tiêu chuẩn' },
    { id: 'f7', no: '7', label: 'Đánh giá xu hướng' },
    { id: 'f8', no: '8', label: 'Báo cáo & xuất' },
  ];
  const isFlowGroup = (/** @type {string} */ id) => /^f\d$/.test(id);

  /**
   * @typedef {Object} FlowCtx
   * @property {boolean} noFactory   biên bản đã chọn "Chưa có số liệu xuất xưởng"
   * @property {boolean} hasFactory  có số liệu xuất xưởng của thiết bị (file / CSDL)
   * @property {boolean} hasSerial
   * @property {boolean} hasDate
   * @property {number} historyCount số lần thí nghiệm trước đã lưu CSDL (đã tải)
   * @property {boolean} historyLoaded
   * @property {{ done: number, n: number, fail: number, warn: number }} items tiến độ hạng mục (không tính hạng mục không thực hiện)
   * @property {number} trendFail  số dòng xu hướng vượt ngưỡng
   * @property {number} trendCount số dòng xu hướng
   */
  /** @typedef {{ text: string, tone: 'ok' | 'warn' | 'fail' | 'todo' | '' }} Hint */

  /** Gợi ý ngắn cạnh tên bước trên thanh bên
   * @param {string} id @param {FlowCtx} c @returns {Hint} */
  function hint(id, c) {
    switch (id) {
      case 'f1': return c.noFactory ? { text: 'không so XX', tone: 'warn' } : c.hasFactory ? { text: 'có XX', tone: 'ok' } : { text: 'chưa có XX', tone: 'todo' };
      case 'f2': return !c.historyLoaded ? { text: '', tone: '' } : c.historyCount ? { text: `${c.historyCount} lần trước`, tone: 'ok' } : { text: 'chưa có', tone: 'todo' };
      case 'f3': return c.hasSerial && c.hasDate ? { text: 'đã khởi tạo', tone: 'ok' } : { text: c.hasSerial ? 'thiếu ngày TN' : 'thiếu thiết bị', tone: 'todo' };
      case 'f4': return { text: `${c.items.done}/${c.items.n}`, tone: c.items.n && c.items.done >= c.items.n ? 'ok' : 'todo' };
      case 'f6': return c.items.fail ? { text: `${c.items.fail} không đạt`, tone: 'fail' } : c.items.warn ? { text: `${c.items.warn} cần xem xét`, tone: 'warn' }
        : c.items.done ? { text: 'đạt', tone: 'ok' } : { text: '', tone: '' };
      case 'f7': return c.trendFail ? { text: `${c.trendFail} vượt ngưỡng`, tone: 'fail' } : c.trendCount ? { text: `${c.trendCount} chỉ tiêu`, tone: 'ok' } : { text: '', tone: '' };
      default: return { text: '', tone: '' };
    }
  }

  /** Số lần thí nghiệm trước (phiên khác nhau) trong lịch sử đã tải
   * @param {Array<{ session_id?: string, test_date?: string }>} rows @returns {number} */
  const sessions = rows => new Set((rows || []).map(r => r.session_id || r.test_date).filter(Boolean)).size;

  /** Trang trước / sau theo thứ tự luồng (chỉ các mục thuộc 8 bước)
   * @template {{ id: string, groupId: string }} T
   * @param {T[]} items @param {string} current @returns {{ prev: T | null, next: T | null }} */
  function pager(items, current) {
    const flow = items.filter(it => isFlowGroup(it.groupId));
    // một trang có thể xuất hiện hai lần (vd Phụ lục ở mục 11 và ở bước 8): lấy lần đầu
    const i = flow.findIndex(it => it.id === current);
    if (i < 0) return { prev: null, next: null };
    let j = i + 1;
    while (j < flow.length && flow[j].id === current) j++;
    return { prev: i > 0 ? flow[i - 1] : null, next: j < flow.length ? flow[j] : null };
  }

  window.Flow = { STEPS, isFlowGroup, hint, sessions, pager };
})();
