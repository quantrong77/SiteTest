'use strict';
// Cầu nối nhận kết quả dầu từ app DGA (js/domain/dga-bridge.js): kiểm tra nguồn tin, làm sạch tin, tạo mục Phụ lục.
// Trạm, thiết bị, số liệu đều giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, DOMAIN } = require('./harness');

const plain = x => JSON.parse(JSON.stringify(x));
const B = () => load(DOMAIN).DgaBridge;
const docx = (n = 64) => { const b = new ArrayBuffer(n); const u = new Uint8Array(b); u[0] = 0x50; u[1] = 0x4b; return b; };
const report = extra => Object.assign({
  kind: 'oil-mba', kindLabel: 'Lý-hóa dầu MBA', tram: 'Trạm Thử 1', thietBi: 'MBA-T1', sampleDate: '2026-06-01',
  phases: ['A', 'b', 'X'], overall: 'Không đạt', conclusion: 'Điện áp chọc thủng OLTC pha C không đạt.',
  sections: [{ title: 'Dầu OLTC — pha C', rows: [{ item: 'Điện áp chọc thủng', unit: 'kV', value: 30, limit: '≥ 40', verdict: 'Không đạt' }] }],
  file: { name: 'BBTN_LyHoaDau_MBA-T1_2026-06-01.docx', bytes: docx() },
}, extra);
const result = reports => ({ type: 'dga-bridge:result', protocol: 'sitetest-dga/1', reports });

test('chỉ nhận tin từ đúng cửa sổ DGA và đúng origin', () => {
  const b = B(), popup = {}, other = {};
  assert.equal(b.accepts({ source: popup, origin: 'https://quantrong77.github.io' }, popup, 'https://quantrong77.github.io'), true);
  assert.equal(b.accepts({ source: other, origin: 'https://quantrong77.github.io' }, popup, 'https://quantrong77.github.io'), false);
  assert.equal(b.accepts({ source: popup, origin: 'https://evil.example' }, popup, 'https://quantrong77.github.io'), false);
  assert.equal(b.accepts({ source: popup, origin: 'https://quantrong77.github.io' }, null, 'https://quantrong77.github.io'), false);
});

test('tin chào hỏi mang gợi ý đã làm sạch', () => {
  assert.deepEqual(plain(B().hello({ tram: ' Trạm Thử 1 ', thietBi: 'MBA-T1', pha: 'c' })),
    { type: 'sitetest:hello', protocol: 'sitetest-dga/1', hint: { tram: 'Trạm Thử 1', thietBi: 'MBA-T1', pha: 'C' } });
  assert.equal(B().hello({ pha: 'Z' }).hint.pha, '');
  assert.equal(B().isReady({ type: 'dga-bridge:ready', protocol: 'sitetest-dga/1' }), true);
  assert.equal(B().isReady({ type: 'dga-bridge:ready', protocol: 'khac/2' }), false);
});

test('tin kết quả: làm sạch chuỗi, pha, số; bỏ biên bản không có file .docx', () => {
  const b = B();
  const bad = [
    report({ kind: 'lạ' }),
    report({ file: { name: 'x.docx', bytes: 'không phải bytes' } }),
    report({ file: { name: 'x.docx', bytes: new ArrayBuffer(10) } }), // không bắt đầu bằng PK
  ];
  const out = b.parseResult(result([report({ file: { name: 'a/b:c', bytes: docx() } }), ...bad]));
  assert.equal(out.rejected, 3);
  assert.equal(out.reports.length, 1);
  const r = out.reports[0];
  assert.equal(r.file.name, 'a-b-c.docx');
  assert.deepEqual(plain(r.phases), ['A', 'B']);
  assert.equal(r.sections[0].rows[0].value, '30');
  assert.equal(r.file.size, 64);
});

test('không phải tin kết quả → null; tin rỗng → 0 biên bản', () => {
  assert.equal(B().parseResult({ type: 'khác' }), null);
  assert.equal(B().parseResult(null), null);
  assert.deepEqual(plain(B().parseResult(result('x'))), { reports: [], rejected: 0 });
});

test('mục Phụ lục: loại theo DGA/lý hóa, ngày dd/mm/yyyy, kết luận từ DGA, giữ số chế tạo đọc từ file', () => {
  const b = B();
  const r = b.parseResult(result([report()])).reports[0];
  const item = plain(b.toOilItem(r, { serial: 'SN-0001', title: 'BIÊN BẢN', conclusion: ['cũ'] }, 'oil-1', '2026-12-20T00:00:00.000Z'));
  assert.equal(item.kind, 'oil');
  assert.equal(item.sampleDate, '01/06/2026');
  assert.equal(item.serial, 'SN-0001');
  assert.deepEqual(item.conclusion, ['Điện áp chọc thủng OLTC pha C không đạt.']);
  assert.equal(item.source, 'dga-app');
  assert.equal(item.use, true);
  assert.equal(item.dga.sections[0].rows[0].verdict, 'Không đạt');
  assert.equal('bytes' in item, false);
  const g = plain(b.toOilItem(b.parseResult(result([report({ kind: 'dga', conclusion: '' })])).reports[0], { conclusion: ['Từ file'] }, 'oil-2'));
  assert.equal(g.kind, 'dga');
  assert.deepEqual(g.conclusion, ['Từ file']);
});
