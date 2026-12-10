// Bộ thiết bị gợi ý của ngăn lộ (EquipmentSpecs.bayTemplate). Tên ngăn, số chế tạo giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');

const S = () => load(CORE.concat(['js/domain/equipment-specs.js'])).EquipmentSpecs;
const names = rows => Array.from(rows, r => `${r.class_code} ${r.name}`);

test('Ngăn kháng KH505: kháng, máy cắt, DCL, chống sét, kháng trung tính', () => {
  const rows = S().bayTemplate({ code: 'KH505', bay_type: 'Kháng điện' }, []);
  assert.deepEqual(names(rows), ['KH KH505', 'MC K505', 'DCL K505-6', 'CSV CSKH505', 'KH KT505']);
  assert.ok(rows.every(r => r.serial_no === ''));
});

test('Bỏ dòng đã có trong ngăn (cùng loại, cùng tên vận hành); tách 3 pha', () => {
  const E = S();
  const rows = E.bayTemplate({ code: 'KH505' }, [{ class_code: 'MC', name: 'K505', serial_no: 'X1' }, { class_code: 'KH', name: 'KH505 pha A', serial_no: 'X2' }]);
  assert.deepEqual(names(rows), ['DCL K505-6', 'CSV CSKH505', 'KH KT505']);
  const ph = E.splitPhases(rows[1]);
  assert.deepEqual(Array.from(ph, r => `${r.name}/${r.phase}`), ['CSKH505/A', 'CSKH505/B', 'CSKH505/C']);
});

test('Ngăn đường dây, MBA, loại khác', () => {
  const E = S();
  assert.deepEqual(names(E.bayTemplate({ code: '571', bay_type: 'Đường dây' })), ['MC 571', 'DCL 571-1', 'DCL 571-7', 'TI TI571', 'TU TU571', 'CSV CS571']);
  assert.equal(E.bayTemplate({ code: 'AT1', bay_type: 'MBA' })[0].class_code, 'MBA');
  assert.ok(E.bayTemplate({ code: 'X' }).length >= 3);
});
