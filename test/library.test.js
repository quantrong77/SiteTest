'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, DOMAIN } = require('./harness');
test('đọc danh mục theo tên cột, ưu tiên và trạng thái', () => {
  const { Library } = load(DOMAIN);
  const rows = [['Ghi chú', 'Trạng thái', 'Tên tiêu chuẩn (tiếng Anh)', 'Số hiệu', 'Ưu tiên (★★★)', 'STT', 'Nhóm thiết bị', 'Phiên bản (năm)', 'Nội dung chính', 'Dùng cho (hạng mục / app)', 'TCVN tương đương'], ['ghi chú giả', 'Đã có bản cũ', 'Tiêu chuẩn giả A', 'IEC 000', '★★★', 1, 'MBA', 2024, 'Nội dung giả', 'Mục 2 không tải', 'TCVN giả']];
  const docs = Library.parseCatalog(rows);
  assert.equal(docs.length, 1); assert.equal(docs[0].priority, 3); assert.equal(docs[0].status, 'old'); assert.equal(docs[0].code, 'IEC 000');
});
test('liên kết hạng mục theo số và từ khóa, nhóm và sắp xếp tài liệu', () => {
  const { Library } = load(DOMAIN);
  const sections = [{ id: 'dcr', no: 7, title: 'Điện trở một chiều' }, { id: 'ratio', no: 8, title: 'Tỷ số biến' }];
  assert.deepEqual(Array.from(Library.sectionsFromText('Mục 2 không tải, 7 R một chiều, 8 tỷ số', sections)), ['dcr', 'ratio']);
  const docs = [{ kind: 'standard', code: 'B', priority: 1, sections: ['dcr'] }, { kind: 'standard', code: 'A', priority: 3, sections: ['dcr'] }, { kind: 'manual', code: 'M', priority: 1, sections: [], class_codes: ['MBA'] }];
  const got = Library.forSection(docs, 'dcr', 'MBA'); assert.deepEqual(Array.from(got.standard, x => x.code), ['A', 'B']); assert.equal(got.manual.length, 1);
  // tiêu chuẩn chung (chưa gắn hạng mục) không hiện ở khung tham khảo
  assert.equal(Library.forSection(docs.concat([{ kind: 'standard', code: 'G', sections: [], class_codes: ['MBA'] }]), 'dcr', 'MBA').standard.length, 2);
});

test('nhóm thiết bị trong danh mục ánh xạ sang mã loại thiết bị', () => {
  const { Library } = load(DOMAIN);
  const of = g => Array.from(Library.classCodesOf(g));
  assert.deepEqual(of('Máy biến áp'), ['MBA']);
  assert.deepEqual(of('Dầu cách điện…'), ['MBA']);
  assert.deepEqual(of('Máy biến dòng điện'), ['TI']);
  assert.deepEqual(of('Biến điện áp'), ['TU']);
  assert.deepEqual(of('Kháng điện'), ['KH']);
  assert.deepEqual(of('Máy cắt'), ['MC']);
  assert.deepEqual(of('Dao cách ly'), ['DCL']);
  assert.deepEqual(of('Chống sét van'), ['CSV']);
  assert.deepEqual(of('Rơle bảo vệ'), []);
});

test('merge Excel giữ chỉnh sửa thủ công và bỏ qua dòng không đổi', () => {
  const { Library } = load(DOMAIN);
  const existing = [{ id: 'doc-1', kind: 'standard', code: 'IEC 1', edition: '2020', title: 'Tên cũ', sections: ['admin-picked'], summary_md: 'Tóm tắt', file_path: 'doc-1/a.pdf', file_name: 'a.pdf', size_bytes: 10, class_codes: ['MBA'], status: 'have', note: 'ghi chú cũ' }];
  const incoming = [{ kind: 'standard', code: ' iec  1 ', edition: ' 2020 ', title: 'Tên mới', scope: 'Phạm vi', sections: [], class_codes: [], status: 'missing', note: '', _sectionsText: 'Mục 7' }];
  const result = Library.mergeImport(existing, incoming, [{ id: 'auto', no: 7, title: 'Hạng mục' }]);
  assert.equal(result.updated, 1);
  assert.equal(result.rows[0].id, 'doc-1');
  assert.deepEqual(Array.from(result.rows[0].sections), ['admin-picked']);
  assert.equal(result.rows[0].status, 'have');
  assert.equal(result.rows[0].summary_md, 'Tóm tắt');
  assert.equal(result.rows[0].file_path, 'doc-1/a.pdf');
  assert.equal(result.rows[0].title, 'Tên mới');
  const same = Library.mergeImport(result.rows, [Object.assign({}, incoming[0], { title: 'Tên mới', scope: 'Phạm vi', note: null })], []);
  assert.equal(same.unchanged, 1);
  assert.equal(same.rows.length, 1);
});

test('nhập Excel: dòng trùng khóa chỉ tính một lần (dòng sau thắng); khóa có ký tự | không đụng nhau', () => {
  const { Library } = load(DOMAIN);
  const a = { kind: 'standard', code: 'IEC 1', edition: '2000', title: 'Cũ', status: 'missing' };
  const r = Library.mergeImport([], [a, Object.assign({}, a, { code: ' iec 1 ', title: 'Mới' })], []);
  assert.deepEqual([r.rows.length, r.added, r.duplicates, r.rows[0].title], [1, 1, 1, 'Mới']);
  const x = Library.mergeImport([{ id: '1', kind: 'standard', code: 'A|B', edition: '', title: 't', status: 'missing' }],
    [{ kind: 'standard', code: 'A', edition: 'B|', title: 't2', status: 'missing' }], []);
  assert.equal(x.added, 1);
});

test('một tài liệu giữ nhiều file: thêm, ghi đè cùng tên, bỏ một file; bản ghi cũ chỉ có file_path', () => {
  const { Library } = load(DOMAIN);
  const plain = x => JSON.parse(JSON.stringify(x));
  const old = { id: 'doc-1', file_path: 'doc-1/a.pdf', file_name: 'a.pdf', size_bytes: 10 };
  assert.deepEqual(plain(Library.filesOf(old)), [{ path: 'doc-1/a.pdf', name: 'a.pdf', size: 10 }]);
  assert.deepEqual(plain(Library.filesOf({ id: 'x' })), []);
  // thêm file thứ hai: file cũ vẫn còn, cột file_path giữ file đầu
  const two = Object.assign({}, old, Library.addFile(old, { path: 'doc-1/b.pdf', name: 'b.pdf', size: 20 }));
  assert.deepEqual(plain(two.files).map(f => f.name), ['a.pdf', 'b.pdf']);
  assert.equal(two.file_path, 'doc-1/a.pdf');
  // tải lại cùng tên: thay đúng file đó, không nhân đôi
  const re = Object.assign({}, two, Library.addFile(two, { path: 'doc-1/a.pdf', name: 'a.pdf', size: 15 }));
  assert.equal(re.files.length, 2);
  assert.equal(re.files.find(f => f.path === 'doc-1/a.pdf').size, 15);
  // bỏ file đầu: file_path chuyển sang file còn lại; bỏ hết: null
  const one = Object.assign({}, re, Library.removeFile(re, 'doc-1/b.pdf'));
  const rest = Object.assign({}, re, Library.removeFile(re, 'doc-1/a.pdf'));
  assert.equal(rest.file_path, 'doc-1/b.pdf');
  const none = Library.removeFile(one, 'doc-1/a.pdf');
  assert.equal(none.file_path, null); assert.equal(none.files.length, 0);
});
test('mạch nội bộ: gợi ý theo loại, hãng, kiểu, cấp điện áp; không lẫn vào khung hạng mục', () => {
  const { Library } = load(DOMAIN);
  const f = { path: 'schematic/x/a.pdf', name: 'a.pdf', size: 1 };
  const docs = [
    { id: 'g', kind: 'schematic', class_codes: ['MC'], manufacturer: 'HangA', model: null, voltage_kv: null, title: 'Chung hãng', files: [f] },
    { id: 'k', kind: 'schematic', class_codes: ['MC'], manufacturer: 'HangA', model: null, voltage_kv: 500, title: 'Theo cấp', files: [f] },
    { id: 'm', kind: 'schematic', class_codes: ['MC'], manufacturer: 'hanga', model: 'XY 1', voltage_kv: 500, title: 'Theo kiểu', files: [f] },
    { id: 'o', kind: 'schematic', class_codes: ['MC'], manufacturer: 'HangA', model: 'ZZ', voltage_kv: null, title: 'Kiểu khác', files: [f] },
    { id: 'v', kind: 'schematic', class_codes: ['MC'], manufacturer: 'HangA', model: null, voltage_kv: 220, title: 'Cấp khác', files: [f] },
    { id: 'b', kind: 'schematic', class_codes: ['MC'], manufacturer: 'HangAB', title: 'Hãng khác (chỉ trùng tiền tố)', files: [f] },
    { id: 't', kind: 'schematic', class_codes: ['TI'], manufacturer: 'HangA', title: 'Loại khác', files: [f] },
  ];
  const ids = eq => Array.from(Library.schematicsFor(docs, eq), d => d.id);
  assert.deepEqual(ids({ cls: 'MC', maker: 'HangA Ltd', model: 'XY-1 FI', kv: '500 kV' }), ['m', 'k', 'g']);
  assert.deepEqual(ids({ cls: 'MC', maker: 'HangA', model: '', kv: 220 }), ['v', 'g']);
  assert.deepEqual(ids({ cls: 'MC', maker: '', kv: 500 }), [], 'chưa ghi hãng → không gợi ý');
  // điện áp định mức của thiết bị (Ur) khớp cấp lưới của bản vẽ: 550 kV ≡ cấp 500 kV, 245 kV ≡ cấp 220 kV
  assert.deepEqual(ids({ cls: 'MC', maker: 'HangA', model: 'XY1', kv: '550' }), ['m', 'k', 'g']);
  assert.deepEqual(ids({ cls: 'MC', maker: 'HangA', kv: 245 }), ['v', 'g']);
  assert.equal(Library.kvClass(123), 110); assert.equal(Library.kvClass(40.5), 35); assert.equal(Library.kvClass(500), 500);
  const fc = Library.schematicFacets(docs);
  assert.deepEqual(Array.from(fc.kvs), [220, 500]);
  assert.equal(fc.makers.filter(m => m.toUpperCase() === 'HANGA').length, 1, 'gộp cách viết hoa / thường');
  // mạch nội bộ không hiện trong nhóm quy trình / hướng dẫn của khung hạng mục
  assert.deepEqual(Object.keys(Library.forSection(docs, 'any', 'MC')), []);
});
test('khung Tài liệu tham khảo: tài liệu không có số hiệu hiện tên loại (không lỗi khởi tạo kindName)', () => {
  const { Workflow } = load(DOMAIN.concat(['js/ui/workflow.js']));
  const docs = [{ id: 'a', kind: 'standard', code: null, title: 'TC giả không số hiệu', sections: ['x'], class_codes: ['MBA'] },
    { id: 'b', kind: 'manual', code: '', title: 'HD giả', sections: [], class_codes: ['MBA'] }];
  const h = Workflow.referencesHTML({ references: {} }, 'x', s => String(s), docs, 'MBA', null, { maker: '', model: '', kv: '' });
  assert.ok(h.includes('TC giả không số hiệu') && h.includes('Tiêu chuẩn') && h.includes('Hướng dẫn máy đo'));
});
