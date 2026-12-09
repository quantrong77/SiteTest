// TI, TU, KH (lõi BCT): bảng R một chiều quy về 75 °C ngay dưới bảng số đo — tự tính khi có nhiệt độ đo, chỉ xem, không in.
// R75 = R·(235+75)/(235+t). Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TI, TU, KH } = require('./harness');

const r75 = (r, t) => r * 310 / (235 + t);
const num = s => Number(String(s).replace(',', '.'));

function setup(code, pkg, v, cfg = {}) {
  const c = load(CORE.concat(['js/domain/equipment-specs.js'], pkg));
  const T = c.EquipmentTypes.get(code);
  const state = { type: code, cfg: T.normalizeCfg(cfg), sum: { tick: {}, ev: {} }, att: {}, v };
  const schema = T.buildSchema(state.cfg);
  return { c, schema, res: () => T.evaluate(state, null, schema, {}) };
}

for (const [code, pkg, src, tKey, unit] of [['TI', TI, 'ti.dcr', 'dcr.t', 'Ω'], ['TU', TU, 'tu.dcr', 'dcr.t', 'mΩ'], ['KH', KH, 'bct.dcr', 'bct.t_dcr', 'Ω']]) {
  test(`${code}: bảng ${src}75 ngay dưới bảng đo, tự tính khi có nhiệt độ, không in`, () => {
    const probe = setup(code, pkg, {});
    const sec = probe.schema.sections.find(s => (s.grids || []).some(g => g.id === src));
    const ids = sec.grids.map(g => g.id);
    assert.equal(ids[ids.indexOf(src) + 1], `${src}75`, 'bảng quy đổi ngay sau bảng đo');
    const g = sec.grids.find(x => x.id === `${src}75`), gm = sec.grids.find(x => x.id === src);
    assert.ok(g.readonly && g.nodoc, 'chỉ xem, không in');
    assert.match(g.title, new RegExp(`75 °C \\(${unit}`));
    assert.deepEqual(g.rows.map(r => r.k), gm.rows.map(r => r.k));
    assert.ok(g.cols.every(c => c.calc));
    const r = gm.rows[0].k, ph = gm.cols[0].k;
    const key = `${src}.${r}.${ph}`;
    // chưa có nhiệt độ: không tính
    assert.equal(setup(code, pkg, { [key]: '2,5' }).res().calc[`${src}75.${r}.${ph}`], undefined);
    const calc = setup(code, pkg, { [key]: '2,5', [tKey]: '30' }).res().calc;
    assert.ok(Math.abs(num(calc[`${src}75.${r}.${ph}`]) - r75(2.5, 30)) < 0.01, calc[`${src}75.${r}.${ph}`]);
  });
}
