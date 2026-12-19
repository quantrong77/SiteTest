'use strict';
// Thống kê bất thường (js/domain/abnormal-stats.js): lọc lần thí nghiệm, đọc pha, đếm theo loại / trạm, bảng Excel.
// Trạm, số chế tạo, số liệu đều giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, DOMAIN } = require('./harness');

const plain = x => JSON.parse(JSON.stringify(x));
const CLASSES = [
  { code: 'MBA', name_vi: 'Máy biến áp lực', is_component: false },
  { code: 'KH', name_vi: 'Kháng điện dầu', is_component: false },
  { code: 'MC', name_vi: 'Máy cắt', is_component: false },
  { code: 'SU', name_vi: 'Sứ xuyên', is_component: true },
];
const eq = (id, cls, sub, extra) => Object.assign({ id, class_code: cls, serial_no: 'SN-' + id, name: '', substation_name: sub, bay_code: 'B1', parent_id: null, is_installed: true }, extra);
const ss = (id, equipment_id, test_date, extra) => Object.assign({ id, equipment_id, test_date, kind: 'PERIODIC', status: 'final', report_no: 'BB-' + id, day_seq: 1, updated_at: test_date + 'T08:00:00Z', has_form: true }, extra);
const fd = (session_id, status, extra) => Object.assign({ session_id, section: 'ir', item: 'R60', location: 'pha A', measured: '100', limit_text: '≥ 300', status }, extra);

function data() {
  return {
    classes: CLASSES,
    equipment: [
      eq('m1', 'MBA', 'Trạm X'), eq('m2', 'MBA', 'Trạm Y'), eq('m3', 'MBA', 'Trạm Y', { is_installed: false }),
      eq('k1', 'KH', 'Trạm X'), eq('c1', 'MC', 'Trạm X'), eq('c2', 'MC', 'Trạm Y'), eq('s1', 'SU', 'Trạm X', { parent_id: 'm1' }),
    ],
    sessions: [
      ss('a1', 'm1', '2025-05-01', { substation_name: 'Trạm X', class_code: 'MBA' }),
      ss('a2', 'm1', '2026-05-01', { substation_name: 'Trạm X', class_code: 'MBA', status: 'draft' }),
      ss('b1', 'm2', '2026-03-01', { substation_name: 'Trạm Y', class_code: 'MBA', recommend: 'Đo lại tỷ số sau khi kiểm tra OLTC', conclusion: 'Không đạt mục 8' }),
      ss('c1s', 'c1', '2026-04-01', { substation_name: 'Trạm X', class_code: 'MC' }),
      ss('f1', 'k1', '2026-01-01', { substation_name: 'Trạm X', class_code: 'KH', kind: 'FAT' }),
      ss('x1', 'c2', '2026-04-02', { substation_name: 'Trạm Y', class_code: 'MC', status: 'superseded' }),
    ],
    findings: [
      fd('a1', 'fail'), // lần cũ của m1
      fd('a2', 'warn', { location: 'cao áp (HV) – B [S-hv-B]', section: 'bush', item: 'tgδ C1', note: 'tăng so với lần trước' }),
      fd('b1', 'fail', { location: 'Nấc 5', section: 'ratio', item: 'Độ lệch tỷ số giữa các pha' }),
      fd('b1', 'warn', { location: 'hạ áp (LV) – c [S-lv-c]' }),
      fd('c1s', 'fail', { location: 'Buồng cắt pha C', section: 'time', item: 'Thời gian cắt' }),
      fd('f1', 'fail'), // FAT: không tính
      fd('x1', 'fail'), // bản đã thay thế: không tính
    ],
  };
}

test('phaseOf: đọc pha từ vị trí', () => {
  const { AbnormalStats: A } = load(DOMAIN);
  assert.equal(A.phaseOf('pha A – SN-A'), 'A');
  assert.equal(A.phaseOf('Phía cao áp (HV) – pha C – Thứ cấp 1'), 'C');
  assert.equal(A.phaseOf('cao áp (HV) – B [S-hv-B]'), 'B');
  assert.equal(A.phaseOf('hạ áp (LV) – c [S-lv-c]'), 'c');
  assert.equal(A.phaseOf('trung áp và trung tính (MV, N) – N [S-mv-N]'), 'N');
  assert.equal(A.phaseOf('trung áp và trung tính (MV, N) – Am [S-mv-A]'), 'A');
  assert.equal(A.phaseOf('Sứ b'), 'b');
  assert.equal(A.phaseOf('Nấc 5'), '');
  assert.equal(A.phaseOf('Pha An toàn'), '', 'chữ "Pha" đứng trước một từ không phải tên pha');
  assert.equal(A.phaseOf(''), '');
});

test('build: mặc định lần gần nhất mỗi thiết bị; bỏ FAT, bản đã thay thế; đếm theo loại', () => {
  const { AbnormalStats: A } = load(DOMAIN);
  const r = A.build(data(), {});
  // m1 lấy lần 2026 (nháp, chỉ Cần xem xét), m2 (1 fail + 1 warn), c1 (fail)
  assert.deepEqual(plain(r.rows.map(x => [x.serial, x.status, x.phase])), [
    ['SN-m1', 'warn', 'B'], ['SN-c1', 'fail', 'C'], ['SN-m2', 'fail', ''], ['SN-m2', 'warn', 'c'],
  ], 'trạm → ngăn → loại → số chế tạo');
  assert.equal(r.sessions, 3);
  const by = Object.fromEntries(r.byClass.map(c => [c.code, plain(c)]));
  assert.deepEqual(plain(Object.keys(by)), ['MBA', 'KH', 'MC'], 'theo thứ tự danh mục loại; không đếm sứ');
  // MBA: m1, m2 đang lắp (m3 đã tháo, không có biên bản trong phạm vi)
  assert.deepEqual(by.MBA, { code: 'MBA', name: 'Máy biến áp lực', total: 2, tested: 2, fail: 1, warn: 1, findings: 3 });
  assert.deepEqual(by.KH, { code: 'KH', name: 'Kháng điện dầu', total: 1, tested: 0, fail: 0, warn: 0, findings: 0 });
  assert.deepEqual(by.MC, { code: 'MC', name: 'Máy cắt', total: 2, tested: 1, fail: 1, warn: 0, findings: 1 });
  assert.deepEqual(plain(r.totals), { total: 5, tested: 3, fail: 2, warn: 1, findings: 4 });
  assert.deepEqual(plain(r.bySub), [{ sub: 'Trạm X', equipment: 2, fail: 1, warn: 1 }, { sub: 'Trạm Y', equipment: 1, fail: 1, warn: 1 }]);
});

test('build: mọi lần, chỉ Không đạt, chỉ bản đã chốt, trạm, loại, ngày, tìm nhanh', () => {
  const { AbnormalStats: A } = load(DOMAIN);
  const rows = o => plain(A.build(data(), o).rows.map(x => x.sessionId));
  assert.deepEqual(rows({ scope: 'all', level: 'fail' }), ['a1', 'c1s', 'b1']);
  assert.deepEqual(rows({ finalOnly: true }), ['a1', 'c1s', 'b1', 'b1'], 'bỏ bản nháp → lần gần nhất đã chốt của m1 là a1');
  assert.deepEqual(rows({ sub: 'Trạm Y' }), ['b1', 'b1']);
  assert.deepEqual(rows({ cls: 'MC' }), ['c1s']);
  assert.deepEqual(rows({ scope: 'all', from: '2026-01-01', to: '2026-03-31' }), ['b1', 'b1']);
  assert.deepEqual(rows({ q: 'do lech ty so' }), ['b1'], 'tìm không dấu');
  assert.deepEqual(rows({ q: 'tram y' }), ['b1', 'b1']);
  const r = A.build(data(), { sub: 'Trạm Y' });
  assert.deepEqual(plain(r.byClass.map(c => [c.code, c.total])), [['MBA', 1], ['MC', 1]], 'đếm theo trạm đã chọn');
});

test('build: tên hạng mục, chi tiết bất thường', () => {
  const { AbnormalStats: A } = load(DOMAIN);
  const r = A.build(data(), {}, (cls, id) => (cls === 'MBA' && id === 'bush' ? '5. Sứ đầu vào' : ''));
  const m1 = r.rows.find(x => x.serial === 'SN-m1');
  assert.equal(m1.sectionTitle, '5. Sứ đầu vào');
  assert.equal(m1.detail, 'Đo: 100; giới hạn: ≥ 300 — tăng so với lần trước');
  assert.equal(r.rows.find(x => x.serial === 'SN-c1').sectionTitle, 'time', 'không có tên → giữ mã');
});

test('titler: tên hạng mục từ gói MBA', () => {
  const { AbnormalStats: A } = load(DOMAIN);
  const t = A.titler();
  assert.match(t('MBA', 'ir'), /^\d+\. .*cách điện/i);
  assert.equal(t('MBA', 'khong-co'), '');
});

test('sheets: 3 bảng cho Excel', () => {
  const { AbnormalStats: A } = load(DOMAIN);
  const r = A.build(data(), { level: 'fail' });
  const sh = A.sheets(r, { exportedAt: '20/12/2026' });
  assert.equal(sh.summary[0][0], 'THỐNG KÊ THIẾT BỊ CÓ KẾT QUẢ BẤT THƯỜNG');
  assert.match(sh.summary[1][0], /Lần thí nghiệm gần nhất.*chỉ Không đạt/);
  assert.deepEqual(plain(sh.summary[sh.summary.length - 1]), ['', 'Tổng', 5, 3, 2, 0, 2]);
  assert.equal(sh.detail.length, 1 + r.rows.length);
  assert.deepEqual(plain(sh.detail[0].slice(0, 5)), ['STT', 'Trạm', 'Ngăn lộ', 'Loại', 'Số chế tạo']);
  assert.deepEqual(plain(sh.detail[1].slice(0, 7)), [1, 'Trạm X', 'B1', 'MC', 'SN-c1', '', '01/04/2026']);
  assert.equal(sh.detail[1][15], 'Không đạt');
  assert.deepEqual(plain(sh.bySub[0]), ['Trạm', 'Số thiết bị bất thường', 'Dòng Không đạt', 'Dòng Cần xem xét']);
});

test('đề xuất hướng xử lý: lấy nguyên văn kiến nghị, kết luận của biên bản; chưa ghi thì trống', () => {
  const { AbnormalStats: A } = load(DOMAIN);
  const r = A.build(data(), {});
  const m2 = r.rows.filter(x => x.serial === 'SN-m2');
  assert.deepEqual(plain(m2.map(x => [x.recommend, x.conclusion])), [['Đo lại tỷ số sau khi kiểm tra OLTC', 'Không đạt mục 8'], ['Đo lại tỷ số sau khi kiểm tra OLTC', 'Không đạt mục 8']]);
  assert.equal(r.rows.find(x => x.serial === 'SN-c1').recommend, '');
  assert.deepEqual(plain(A.build(data(), { q: 'kiem tra oltc' }).rows.map(x => x.serial)), ['SN-m2', 'SN-m2'], 'tìm được theo kiến nghị');
  const sh = A.sheets(r);
  const head = sh.detail[0];
  assert.deepEqual(plain(head.slice(-2)), ['Đề xuất hướng xử lý (kiến nghị trong biên bản)', 'Kết luận biên bản']);
  const row = sh.detail.find(x => x[4] === 'SN-m2');
  assert.deepEqual(plain(row.slice(-2)), ['Đo lại tỷ số sau khi kiểm tra OLTC', 'Không đạt mục 8']);
});
