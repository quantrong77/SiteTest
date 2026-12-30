'use strict';
// Kết quả OCR MinerU (docvortex.middle) → trang cho bộ đọc bảng MbaScanReport. Số liệu giả.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, DOMAIN } = require('./harness');
const J = x => JSON.parse(JSON.stringify(x));
const ctx = load(DOMAIN);
const { MineruPages: M } = ctx;

const text = (content, y, type = 'text') => ({ type, bbox: [0.1, y, 0.9, y + 0.02], content: [{ type: 'text', content }] });
const table = (html, y, y1, caption, foot) => ({ type: 'table', bbox: [0.1, y, 0.9, y1], content: [
  ...(caption ? [{ type: 'table_caption', bbox: [0.1, y, 0.5, y + 0.01], content: [{ type: 'text', content: caption }] }] : []),
  { type: 'table_body', bbox: [0.1, y + 0.02, 0.9, y1], content: html },
  ...(foot ? [{ type: 'table_footnote', bbox: [0.1, y1, 0.5, y1 + 0.01], content: [{ type: 'text', content: foot }] }] : []),
] });
const middle = (...pages) => ({ schema: 'docvortex.middle', schema_version: '2.1', pages: pages.map((blocks, i) => ({ page_idx: i, blocks })) });
const row = (...c) => '<tr>' + c.map(x => (Array.isArray(x) ? `<td ${x[1]}>${x[0]}</td>` : `<td>${x}</td>`)).join('') + '</tr>';

test('bảng HTML: rowspan / colspan đặt ô đúng cột; ô rỗng giữ nguyên; hàng trống bị bỏ', () => {
  const html = '<table>' + row(['', 'colspan="4"']) + row(['Pha', 'colspan="2"'], 'A', 'B') + row(['Lõi', 'rowspan="2"'], 'tgδ (%)', '0,41', '0,42') + row('C1 (pF)', '401', '') + '</table>';
  const t = M.toPages(middle([table(html, 0.2, 0.6)]))[0].tables[0];
  assert.deepEqual(J(t.rows.map(r => r.map(c => c.text))), [['Pha', 'A', 'B'], ['Lõi', 'tgδ (%)', '0,41', '0,42'], ['C1 (pF)', '401', '']]);
  const [head, r1, r2] = t.rows;
  // "C1" nằm ở cột 2 vì cột 1 bị ô gộp chiếm; 401 thẳng cột A
  assert.equal(r2[0].x0, r1[1].x0);
  assert.equal(r2[1].x0, head[1].x0);
  assert.equal(r1[0].rowspan, 2);
  assert.ok(r1[0].y1 > r2[0].y0);
});

test('bảng nối sang trang sau thừa một cột nhãn bên trái: các cột số liệu vẫn thẳng nhau', () => {
  const p1 = '<table>' + row('Pha', 'A', 'B', 'C', 'Điện áp đo') + '</table>';
  const p2 = '<table>' + row('Lõi', 'C1', '401', '402', '403', '10') + '</table>';
  const [a, b] = M.toPages(middle([table(p1, 0.8, 0.9)], [table(p2, 0.05, 0.1)]));
  const xs = t => t.rows[0].map(c => c.x0);
  assert.deepEqual(J(xs(a.tables[0]).slice(1)), J(xs(b.tables[0]).slice(2)));
  assert.equal(a.tables[0].x1, b.tables[0].x1);
  assert.equal(a.pageWidth, b.pageWidth);
});

test('công thức → chữ thường: nhiệt độ, ký hiệu, tiêu đề tỷ số biến', () => {
  const f = M.plainMath;
  assert.equal(f('30^{\\circ} C'), '30°C');
  assert.equal(f('t = 30^{0}C'), 't = 30°C');
  assert.equal(f('t = 38\\ ^{\\circ} C'), 't = 38°C');
  assert.equal(f('\\Omega'), 'Ω');
  assert.equal(f('U_{AO}/U_{AmO}'), 'UAO/UAmO');
  assert.equal(f('U _ { \\mathrm { B m O } } / U _ { \\mathrm { b a } }'), 'UBmO/Uba');
  assert.equal(f('\\Delta K_{\\max} (\\%)'), 'Δ Kmax (%)');
  const p = M.toPages(middle([{ type: 'text', bbox: [0.1, 0.1, 0.9, 0.12], content: [
    { type: 'text', content: 'Đo ở nhiệt độ 31' }, { type: 'equation_inline', content: '^{0}' }, { type: 'text', content: 'C' }] }]))[0];
  assert.equal(p.lines[0].text, 'Đo ở nhiệt độ 31°C');
  assert.equal(ctx.MbaScanReport.temperature(p.lines[0].text), '31');
  const t = M.toPages(middle([table('<table>' + row('<eq>R_{15}</eq>&quot;', 'a &lt; b &amp; c', '<eq>C_{1}</eq>(pF)') + '</table>', 0.1, 0.2)]))[0].tables[0];
  assert.deepEqual(J(t.rows[0].map(c => c.text)), ['R15"', 'a < b & c', 'C1(pF)']);
});

test('tiêu đề bảng đứng trước bảng, chú thích đứng sau; bỏ con dấu, số trang, chân trang; giữ đầu trang', () => {
  const p = M.toPages(middle([
    text('Số biên bản: 1', 0.01, 'header'), text('DẤU ĐỎ', 0.5, 'aside_text'), text('Page 1', 0.95, 'page_number'), text('quét bằng máy', 0.97, 'footer'),
    { type: 'image', bbox: [0, 0, 0.1, 0.1], content: [{ type: 'image_body', bbox: [0, 0, 0.1, 0.1], content: 'x' }] },
    table('<table>' + row('Nấc', 'A-N') + '</table>', 0.3, 0.4, '7. Điện trở một chiều t = 40°C', '8. Mục kế tiếp'),
  ]))[0];
  assert.deepEqual(J(p.lines.map(l => l.text)), ['Số biên bản: 1', '7. Điện trở một chiều t = 40°C', '8. Mục kế tiếp']);
  assert.ok(p.lines[1].y0 < p.tables[0].y0 && p.lines[2].y0 > p.tables[0].y0);
  assert.equal(p.scanned, true);
  // mảng chữ: y tính từ đáy trang → dòng ở trên có y lớn hơn
  assert.ok(p.find(w => w.str === 'Số biên bản: 1').y > p.find(w => w.str === 'A-N').y);
});

test('sai schema hoặc phiên bản → báo lỗi rõ ràng', () => {
  assert.throws(() => M.toPages({ schema: 'khac', schema_version: '2.1', pages: [{}] }), /docvortex\.middle 2\.x/);
  assert.throws(() => M.toPages(Object.assign(middle([]), { schema_version: '3.0' })), /3\.0/);
  assert.throws(() => M.toPages(null), /docvortex\.middle/);
  assert.throws(() => M.toPages({ schema: 'docvortex.middle', schema_version: '2.1', pages: [] }), /không có trang/);
});

test('tệp kèm: tên ghép theo thư mục, kiểm tra định dạng và mã băm', () => {
  assert.equal(M.isSidecar('BB AT1.MINERU.json'), true);
  assert.equal(M.isSidecar('khac.json'), false);
  assert.equal(M.pairKey('a/BB Trạm.pdf'), M.pairKey('a/BB Trạm'.normalize('NFD') + '.mineru.json'));
  assert.notEqual(M.pairKey('a/x.pdf'), M.pairKey('b/x.mineru.json'));
  const sha = 'a'.repeat(64);
  const ok = { format: 'sitetest.mineru', version: 1, source: { name: 'x.pdf', sha256: sha.toUpperCase() }, middle: middle([]) };
  assert.equal(M.open('\uFEFF' + JSON.stringify(ok)).sha256, sha);
  assert.throws(() => M.open('{'), /hỏng/);
  assert.throws(() => M.open(JSON.stringify(ok.middle)), /ocr-mineru/);
  assert.throws(() => M.open(JSON.stringify(Object.assign({}, ok, { source: {} }))), /mã băm/);
});

// ---------- ghép với PDF khi nhập BBTN cũ ----------
const { createHash } = require('node:crypto');
const io = load(DOMAIN.concat(['js/data/pdf-text.js']));
const fakeFile = (name, body, dir) => ({ name, webkitRelativePath: dir ? `${dir}/${name}` : '', text: async () => body, arrayBuffer: async () => new Uint8Array(Buffer.from(body)).buffer });
const sidecarOf = (name, pdfBody, dir) => fakeFile(name, JSON.stringify({ format: 'sitetest.mineru', version: 1,
  source: { name: 'x.pdf', sha256: createHash('sha256').update(pdfBody).digest('hex') },
  middle: Object.assign(middle([text('Dòng giả', 0.1)]), { extensions: { mineru: { tier: 'standard' } } }) }), dir);

test('ghép tệp kèm: đúng thư mục và tên; tệp kèm không có PDF được liệt kê', () => {
  const pdf = fakeFile('BB 1.pdf', 'a', 'x'), other = fakeFile('BB 1.pdf', 'b', 'y'), side = sidecarOf('BB 1.mineru.json', 'a', 'x'), lone = sidecarOf('BB 2.mineru.json', 'c', 'x');
  const r = M.pair([pdf, side, other, lone]);
  assert.equal(r.of.get(pdf), side);
  assert.equal(r.of.has(other), false);
  assert.equal(r.alone.length, 1);
  assert.equal(r.alone[0], lone);
});

test('đọc tệp kèm: đúng mã băm → trang; sai mã băm hoặc tệp hỏng → báo lý do', async () => {
  const pdf = fakeFile('a.pdf', 'nội dung PDF');
  const r = await io.PdfText.readSidecar(pdf, sidecarOf('a.mineru.json', 'nội dung PDF'));
  assert.equal(r.engine, 'mineru-standard');
  assert.equal(r.pages[0].lines[0].text, 'Dòng giả');
  await assert.rejects(io.PdfText.readSidecar(pdf, sidecarOf('a.mineru.json', 'PDF khác')), /mã băm không khớp/);
  await assert.rejects(io.PdfText.readSidecar(pdf, fakeFile('a.mineru.json', '{')), /hỏng/);
});

test('chỉ loại có chức năng ocrSidecar nhận tệp kèm', () => {
  assert.equal(ctx.EquipmentTypes.feature('MBA', 'ocrSidecar'), true);
  ['TI', 'TU', 'MC'].forEach(t => assert.equal(ctx.EquipmentTypes.feature(t, 'ocrSidecar'), false, t));
});

test('đề mục kế tiếp bị gán làm tiêu đề bảng phía trên: vẫn đứng sau bảng', () => {
  const t = table('<table>' + row('Nấc', 'a-c') + '</table>', 0.3, 0.4);
  t.content.push({ type: 'table_caption', bbox: [0.1, 0.42, 0.5, 0.44], content: [{ type: 'text', content: '9. Mục kế tiếp' }] });
  const p = M.toPages(middle([t]))[0];
  assert.ok(p.lines[0].y0 > p.tables[0].y0);
});
