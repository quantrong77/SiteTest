// C107 GĐ 0: khai báo mở rộng của loại thiết bị (chức năng, bố trí máy, biến thể, ma trận hạng mục × chu kỳ)
// và danh sách ô loại thiết bị trên trang chính. Dùng một loại giả để chứng minh lõi không phụ thuộc MBA.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');

// Loại giả tối thiểu (không phải nghiệp vụ thật): đủ khóa bắt buộc
function stub(extra) {
  return Object.assign({
    code: 'TI', label: 'Biến dòng điện', classCode: 'TI',
    defaultCfg: () => ({}), normalizeCfg: c => Object.assign({}, c), buildSchema: () => ({ sections: [] }),
    evaluate: () => ({}), autoConclusion: () => '',
    toRows: { fieldRows: () => [] }, report: { fill: () => ({ filled: 0 }) },
  }, extra);
}

test('MBA khai báo chức năng trang con; loại chưa đăng ký không có chức năng nào', () => {
  const { EquipmentTypes: E } = load(CORE);
  for (const f of E.FEATURES) assert.equal(E.feature('MBA', f), true, f);
  assert.equal(E.feature(undefined, 'model3d'), true); // biên bản cũ không ghi loại = MBA
  assert.equal(E.feature('TI', 'model3d'), false);
  assert.deepEqual([...E.get('MBA').units], ['single', 'set3']);
  assert.equal(E.itemsFor('MBA', 'P3'), null); // MBA giữ cách chọn hạng mục cũ
});

test('Loại mới chỉ khai báo khóa bắt buộc: lõi gán mặc định cho khóa tùy chọn', () => {
  const { EquipmentTypes: E } = load(CORE);
  E.register(stub());
  const t = E.get('TI');
  assert.deepEqual([...t.units], ['single']);
  assert.deepEqual({ ...t.features }, {});
  assert.equal(t.variants, null);
  assert.equal(E.feature('TI', 'qltn'), false);
});

test('Ma trận hạng mục × chu kỳ: chọn lần thí nghiệm → hạng mục phải làm', () => {
  const { EquipmentTypes: E } = load(CORE);
  E.register(stub({
    units: ['set3'],
    variants: [{ id: 'oil110', label: 'Kín dầu ≥110 kV' }],
    cycleMatrix: { visual: ['SAT', 'Y1', 'P1', 'P3'], tgd: ['SAT', 'Y1', 'P3'], polarity: ['SAT'], ratio: ['SAT', 'P6'] },
  }));
  assert.deepEqual([...E.itemsFor('TI', 'SAT')], ['visual', 'tgd', 'polarity', 'ratio']);
  assert.deepEqual([...E.itemsFor('TI', 'P3')], ['visual', 'tgd']);
  assert.deepEqual([...E.itemsFor('TI', 'P6')], ['ratio']);
  assert.throws(() => E.itemsFor('TI', 'P2'), /Lần thí nghiệm “P2” không hợp lệ/);
});

test('Khai báo tùy chọn sai bị từ chối khi đăng ký', () => {
  const { EquipmentTypes: E } = load(CORE);
  assert.throws(() => E.register(stub({ features: { scan: true } })), /chức năng “scan”/);
  assert.throws(() => E.register(stub({ units: ['bank'] })), /“units”/);
  assert.throws(() => E.register(stub({ variants: [{ id: 'a' }, { id: 'a' }] })), /trùng “id” biến thể/);
  assert.throws(() => E.register(stub({ cycleMatrix: { ir: ['SAT', 'P2'] } })), /chu kỳ của hạng mục “ir”/);
  assert.equal(E.has('TI'), false);
});

test('Trang chính: MBA sẵn sàng, các loại đã lên kế hoạch hiện "sắp có"; đăng ký gói thì chuyển sang sẵn sàng', () => {
  const { EquipmentTypes: E } = load(CORE);
  const view = () => [...E.catalog()].map(c => `${c.code}:${c.ready ? 'ok' : 'sap-co'}`);
  assert.deepEqual(view(), ['MBA:ok', 'TI:sap-co', 'TU:sap-co', 'KH:sap-co', 'MC:sap-co', 'DCL:sap-co', 'CSV:sap-co']);
  E.register(stub());
  assert.deepEqual(view(), ['MBA:ok', 'TI:ok', 'TU:sap-co', 'KH:sap-co', 'MC:sap-co', 'DCL:sap-co', 'CSV:sap-co']);
});
