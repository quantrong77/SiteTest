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

test('thiết bị tạo trước (TAM-…): tách một máy thành tổ 3 máy một pha, gộp tổ về một máy 3 pha chung; đã thí nghiệm thì không đổi', () => {
  const ES = S();
  const one = { id: 'k1', class_code: 'KK', bay_id: 'b1', name: 'KI302', phase: null, serial_no: 'TAM-ABC', status: 'in_service', n_sessions: 0 };
  const sp = ES.tempPhasePlan(one, [one]);
  assert.strictEqual(sp.kind, 'split');
  assert.strictEqual(JSON.stringify(sp.update), JSON.stringify({ phase: 'A', name: 'KI302 pha A', serial_no: 'TAM-ABC-A' }));
  assert.strictEqual(sp.inserts.map(r => `${r.phase}|${r.name}|${r.serial_no}|${r.bay_id}|${r.class_code}`).join(','),
    'B|KI302 pha B|TAM-ABC-B|b1|KK,C|KI302 pha C|TAM-ABC-C|b1|KK');
  const bank = ['A', 'B', 'C'].map(p => ({ id: `k${p}`, class_code: 'KH', bay_id: 'b2', name: `KH505 pha ${p}`, phase: p, serial_no: `TAM-XYZ-${p}`, n_sessions: 0 }));
  const mg = ES.tempPhasePlan(bank[1], bank.concat([{ id: 'o', class_code: 'KH', bay_id: 'b2', phase: 'A', serial_no: 'TAM-OTHER-A' }]));
  assert.strictEqual(mg.kind, 'merge');
  assert.strictEqual(mg.keep, 'kA');
  assert.strictEqual(mg.drop.join(','), 'kB,kC');
  assert.strictEqual(JSON.stringify(mg.update), JSON.stringify({ phase: null, name: 'KH505', serial_no: 'TAM-XYZ' }));
  bank[2].n_sessions = 1;
  assert.ok(ES.tempPhasePlan(bank[0], bank).blocked);
  assert.strictEqual(ES.tempPhasePlan(Object.assign({}, one, { serial_no: 'REAL-1' }), []), null);
});
