// Cây danh mục Trạm → Ngăn → Thiết bị → thiết bị phụ thuộc và bộ lọc (tìm không dấu, loại, trạng thái). Dữ liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const data = {
  subs: [{ id: 's1', name: 'TBA 500kV Thử Nghiệm', voltage_kv: 500 }, { id: 's2', name: 'TBA 220kV Đồng Giả' }, { id: 's3', name: 'TBA Trống' }],
  bays: [{ id: 'b1', substation_id: 's1', code: 'AT1', bay_type: 'MBA' }, { id: 'b2', substation_id: 's1', code: 'KH505', bay_type: 'Kháng điện' },
    { id: 'b3', substation_id: 's2', code: '271', bay_type: 'Đường dây' }],
  eqs: [
    { id: 'e1', bay_id: 'b1', class_code: 'MBA', serial_no: 'FAKE-001', name: 'AT1 pha A', manufacturer: 'Hãng Giả', status: 'in_service' },
    { id: 'e1s', bay_id: 'b1', parent_id: 'e1', class_code: 'SU', serial_no: 'SU-XYZ-9', position: '1.1' },
    { id: 'e2', bay_id: 'b2', class_code: 'KH', serial_no: 'FAKE-KH', status: 'spare' },
    { id: 'e3', bay_id: 'b3', class_code: 'MC', serial_no: 'FAKE-MC', name: 'Máy cắt 271' },
    { id: 'e4', bay_id: null, class_code: 'TI', serial_no: 'FAKE-TI' },
  ],
};
const ids = ns => JSON.parse(JSON.stringify(ns.map(n => n.row.id)));

test('cây đủ cấp khi không lọc: trạm → ngăn → thiết bị chính → thiết bị phụ thuộc; thiết bị chưa gắn ngăn gom riêng', () => {
  const { CatalogTree } = load(['js/domain/catalog-tree.js']);
  const T = CatalogTree.build(data, {});
  assert.equal(T.active, false);
  assert.deepEqual(ids(T.nodes), ['s1', 's2', 's3', CatalogTree.NO_BAY]);
  const at1 = T.nodes[0].kids[0];
  assert.deepEqual(ids(at1.kids), ['e1']);
  assert.deepEqual(ids(at1.kids[0].kids), ['e1s'], 'sứ nằm dưới MBA, không nằm ngang hàng');
  assert.deepEqual(ids(T.nodes[3].kids), ['e4']);
  assert.equal(T.auto.size, 0);
});

test('tìm không phân biệt dấu / hoa thường, nhiều từ ghép theo đường dẫn trạm › ngăn › thiết bị', () => {
  const { CatalogTree } = load(['js/domain/catalog-tree.js']);
  let T = CatalogTree.build(data, { q: 'dong gia' });
  assert.deepEqual(ids(T.nodes), ['s2']);
  assert.ok(T.nodes[0].hit);
  assert.deepEqual(ids(T.nodes[0].kids), ['b3'], 'trạm khớp → hiện mọi ngăn của trạm');
  T = CatalogTree.build(data, { q: 'THU NGHIEM kh505' });
  assert.deepEqual(ids(T.nodes), ['s1']);
  assert.deepEqual(ids(T.nodes[0].kids), ['b2']);
  assert.ok(T.nodes[0].kids[0].hit && T.auto.has('sub:s1'));
  T = CatalogTree.build(data, { q: 'may cat' });
  assert.deepEqual(ids(T.nodes), ['s2']);
  assert.ok(T.auto.has('sub:s2') && T.auto.has('bay:b3'), 'nhánh có kết quả tự mở');
});

test('tìm thiết bị phụ thuộc: hiện máy chính, tự xổ máy chính; thiết bị chưa gắn ngăn vẫn tìm được', () => {
  const { CatalogTree } = load(['js/domain/catalog-tree.js']);
  let T = CatalogTree.build(data, { q: 'xyz' });
  const e1 = T.nodes[0].kids[0].kids[0];
  assert.equal(e1.row.id, 'e1');
  assert.ok(!e1.hit && e1.kids[0].hit);
  assert.ok(T.auto.has('eq:e1') && T.auto.has('bay:b1') && T.auto.has('sub:s1'));
  T = CatalogTree.build(data, { q: 'fake-ti' });
  assert.deepEqual(ids(T.nodes), [CatalogTree.NO_BAY]);
  T = CatalogTree.build(data, { q: 'khong co gi' });
  assert.equal(T.nodes.length, 0);
});

test('lọc loại / trạng thái: chỉ nhánh có thiết bị khớp; loại của thiết bị phụ thuộc giữ máy chính', () => {
  const { CatalogTree } = load(['js/domain/catalog-tree.js']);
  let T = CatalogTree.build(data, { cls: 'KH' });
  assert.deepEqual(ids(T.nodes), ['s1']);
  assert.deepEqual(ids(T.nodes[0].kids), ['b2']);
  T = CatalogTree.build(data, { cls: 'SU' });
  assert.deepEqual(ids(T.nodes[0].kids[0].kids), ['e1']);
  assert.ok(T.nodes[0].kids[0].kids[0].kids[0].hit && T.auto.has('eq:e1'), 'sứ được tô, MBA xổ sẵn');
  T = CatalogTree.build(data, { status: 'spare' });
  assert.deepEqual(ids(T.nodes), ['s1']);
  assert.deepEqual(ids(T.nodes[0].kids[0].kids), ['e2']);
  assert.ok(T.auto.has('sub:s1') && T.auto.has('bay:b2'), 'kết quả ít → mở sẵn');
  T = CatalogTree.build(data, { q: 'tba', cls: 'MC' });
  assert.deepEqual(ids(T.nodes), ['s2'], 'trạm khớp tên nhưng không có thiết bị đúng loại thì ẩn');
  assert.deepEqual(JSON.parse(JSON.stringify(T.counts)), { subs: 1, bays: 1, eqs: 1 });
});
