// Báo cáo đánh giá tại hiện trường (bước 8, C105): bố cục 6 mục + khung ký, tách tiêu chuẩn / xu hướng. Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');

const input = over => Object.assign({
  device: 'Máy biến áp',
  meta: { site: 'Trạm thử – Ngăn T1', serial: 'SN-TEST', date: '05/12/2026', reason: 'Định kỳ', ambT: '28', hum: '70', vector: 'YNd11' },
  sections: [{ id: 'ir', no: 1, title: 'Cách điện', status: 'fail', text: 'Không đạt' }, { id: 'dcr', no: 2, title: 'R một chiều', status: 'pass', text: 'Đạt' },
    { id: 'oltc', no: 3, title: 'OLTC', skipped: true }],
  findings: [
    { sec: 'ir', item: 'R60 HV-LV+E', status: 'fail', meas: '100', limit: '≥ 300', basis: 'QĐ 1901 Điều 29' },
    { sec: 'ir', item: 'PI HV', status: 'pass', meas: '2,1' },
    { sec: 'dcr', item: 'R AB', status: 'pass', meas: '0,5' },
    { sec: 'ir', item: 'Xu hướng R60@20 HV', status: 'fail', trend: true, trendFail: true, conv: '100', ref: '400 (XX 2019)', dev: '−75 %', limit: 'giảm ≤ 30 %' },
  ],
  conditions: { noFactory: false, factoryAvail: true, factoryName: 'TR-test.xlsx', sessions: [{ date: '2019-01-10', kind: 'FAT' }, { date: '2023-03-02', kind: 'PERIODIC' }] },
  conclusion: 'Hạng mục chưa đạt: 1. Cách điện.', recommend: 'Đo lại R60.', preparer: 'Người A', approver: 'Người B', bbtnName: 'BBTN_MBA_SN-TEST.docx',
}, over || {});

const ctx = load(CORE.concat(['js/domain/site-report.js', 'js/data/docx.js']));
const texts = blocks => blocks.filter(b => b.type === 'p').map(b => b.text);

test('Báo cáo hiện trường: đủ 6 mục theo thứ tự và khung ký cuối báo cáo', () => {
  const { title, blocks } = ctx.SiteReport.build(input());
  assert.match(title, /BÁO CÁO ĐÁNH GIÁ/);
  const heads = blocks.filter(b => b.type === 'p' && b.bold && b.keepNext && /^\d\. /.test(b.text)).map(b => b.text.slice(0, 2));
  assert.deepEqual(Array.from(heads), ['1.', '2.', '3.', '4.', '5.', '6.']);
  const last = blocks[blocks.length - 1];
  assert.equal(last.type, 'sign');
  assert.equal(last.left.title, 'NGƯỜI DUYỆT');
  assert.equal(last.left.name, 'Người B');
  assert.equal(last.right.title, 'NGƯỜI LẬP');
  assert.equal(last.right.name, 'Người A');
  assert.equal(last.right.place, 'Trạm thử, ngày 05 tháng 12 năm 2026');
});

test('Báo cáo hiện trường: mục 3 chỉ dòng tiêu chuẩn, mục 4 chỉ dòng xu hướng', () => {
  const { blocks } = ctx.SiteReport.build(input());
  const tables = blocks.filter(b => b.type === 'table');
  const [info, secs, bad, trend] = tables;
  assert.ok(info.rows.some(r => r[0] === 'Số chế tạo' && r[1] === 'SN-TEST'));
  assert.ok(info.rows.some(r => r[0] === 'Ngày thí nghiệm' && r[1] === '05/12/2026'));
  // hạng mục: đếm theo dòng tiêu chuẩn (dòng xu hướng không tính), hạng mục không thực hiện
  assert.deepEqual(Array.from(secs.rows[0]), ['1', 'Cách điện', 'Không đạt', '1 / 0 / 1 / 0']);
  assert.deepEqual(Array.from(secs.rows[2]), ['3', 'OLTC', 'Không thực hiện', '—']);
  assert.equal(bad.rows.length, 1);
  assert.match(bad.rows[0][1], /^R60 HV-LV\+E/);
  assert.equal(trend.rows.length, 1);
  assert.match(trend.rows[0][0], /^Xu hướng R60@20/);
  assert.equal(trend.rows[0][3], '−75 %');
  const t = texts(blocks).join('\n');
  assert.match(t, /1 vượt ngưỡng xu hướng/);
  assert.match(t, /Kiến nghị: Đo lại R60\./);
  assert.match(t, /người có thẩm quyền/);
  assert.match(t, /Phụ lục: Biên bản thí nghiệm \(BBTN_MBA_SN-TEST\.docx\)/);
  assert.match(t, /2 lần trước — Xuất xưởng 10\/01\/2019; Định kỳ 02\/03\/2023/);
});

test('Báo cáo hiện trường: không có dòng xấu / xu hướng / lịch sử → câu thay thế', () => {
  const { blocks } = ctx.SiteReport.build(input({ findings: [{ sec: 'dcr', item: 'R AB', status: 'pass' }], conditions: { noFactory: true, factoryAvail: false, sessions: [] }, preparer: '', approver: '' }));
  const t = texts(blocks).join('\n');
  assert.match(t, /Không có chỉ tiêu không đạt hoặc cần xem xét/);
  assert.match(t, /Chưa có chỉ tiêu xu hướng/);
  assert.match(t, /chưa có lần thí nghiệm trước/);
  assert.match(t, /Số liệu xuất xưởng: chưa có — giá trị khởi đầu/);
  assert.equal(blocks.filter(b => b.type === 'table').length, 2);
  assert.equal(blocks[blocks.length - 1].left.name, '');
});

test('Báo cáo hiện trường: ngày ký khi thiếu / dạng ISO', () => {
  assert.equal(ctx.SiteReport.signDate('2026-12-05'), 'ngày 05 tháng 12 năm 2026');
  assert.equal(ctx.SiteReport.signDate(''), 'ngày … tháng … năm …');
});

test('docx: khối khung ký không viền và cột căn trái trong bảng', () => {
  const D = Object.create(ctx.DocxTemplate.prototype);
  const sign = D.blockXml({ type: 'sign', left: { title: 'NGƯỜI DUYỆT', name: 'B' }, right: { title: 'NGƯỜI LẬP', name: 'A', place: 'X, ngày' } });
  assert.match(sign, /<w:top w:val="nil"\/>/);
  assert.ok(sign.indexOf('NGƯỜI DUYỆT') < sign.indexOf('NGƯỜI LẬP'), 'người duyệt cột trái, người lập cột phải');
  const tbl = D.blockXml({ type: 'table', head: ['a', 'b'], rows: [['x', 'y']], widths: [1000, 1000], left: [1] });
  const cells = [...tbl.matchAll(/<w:tc>(.*?)<\/w:tc>/g)].map(m => (m[1].match(/<w:jc w:val="(\w+)"/) || [])[1]);
  assert.deepEqual(cells, ['center', 'center', 'center', 'left']);
  // bảng cũ (không có left) giữ căn giữa
  const old = D.blockXml({ type: 'table', head: ['a'], rows: [['x']], widths: [1000] });
  assert.doesNotMatch(old, /w:val="left"/);
});
