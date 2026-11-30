'use strict';
// Phụ lục BCT dạng Word của đơn vị (mẫu MBA 3 pha rời chung BBTN) đính kèm nguyên văn: thay bảng BCT app tự dựng,
// dòng "PHỤ LUC / PHỤ LỤC" đổi theo số phụ lục, BBTN tách từng pha không kèm. Template giả, không cần file thật.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const F = require('./mba-fixture');
const ctx = load(CORE);

test('SC_LABEL_RE nhận "PHỤ LUC" gõ thiếu dấu và "PHU LUC"', () => {
  const re = ctx.Appendix.SC_LABEL_RE;
  assert.equal(re.exec('PHỤ LUC').groups.v, 'PHỤ LUC');
  assert.equal(re.exec('PHU LUC 2').groups.v, 'PHU LUC 2');
  assert.equal(re.exec('PHỤ LỤC').groups.v, 'PHỤ LỤC');
  assert.equal(re.test('PHỤ LỤC KẾT QUẢ'), false);
});

function fakeTpl() {
  const calls = [];
  return { calls, appendSection: b => calls.push(['section', b.length]), importBody: d => calls.push(['import', d.name]),
    bodyPara: () => null, insertBlocksBefore: () => {}, insertRowAfter: () => null, rows: () => [], tables: [],
    cell: () => null, setCellText: () => true, readField: () => '', writeField: () => true, paraBefore: () => null };
}
function fakeDoc(name) {
  const p = { text: 'PHỤ LUC' };
  return { name, p, bodyPara: re => (re.test(p.text) ? p : null), setSlot: (para, re, v) => { para.text = v; return true; } };
}

test('xuất BBTN chung 3 pha: phụ lục BCT đính kèm thay bảng app tự dựng, kể cả khi mục BCT chưa có số liệu', () => {
  const cfg = Object.assign(F.defaultCfg(ctx.Schema), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const schema = ctx.Schema.build(cfg);
  const state = { type: 'MBA', v: { 'meta.serial': 'SN-A' }, cfg, sum: { tick: {}, ev: {} }, att: { bctFile: { id: 'b1', name: 'PL BCT.docx', use: true } }, db: {} };
  const res = ctx.Evaluate.evaluate(state, null, schema);
  const tpl = fakeTpl(), doc = fakeDoc('PL BCT.docx');
  ctx.MbaReport.fill(tpl, { state, res, schema, assets: { bctFile: doc } });
  assert.ok(tpl.calls.some(c => c[0] === 'import' && c[1] === 'PL BCT.docx'), 'nối nguyên văn file');
  assert.match(doc.p.text, /^PHỤ LỤC/, 'dòng PHỤ LUC đổi theo số phụ lục');
  // bỏ chọn "Nối vào BBTN" hoặc thiếu file trên máy: không nối file
  state.att.bctFile.use = false;
  const t2 = fakeTpl();
  ctx.MbaReport.fill(t2, { state, res, schema, assets: { bctFile: fakeDoc('PL BCT.docx') } });
  assert.ok(!t2.calls.some(c => c[0] === 'import'));
});

test('BBTN tách riêng từng pha không kèm phụ lục BCT Word (file gồm cả ba máy)', () => {
  const cfg3 = Object.assign(F.defaultCfg(ctx.Schema), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const M = ctx.EquipmentTypes.get('MBA');
  const tgt = M.buildSchema(Object.assign(M.defaultCfg(), { template: 'C', topology: 'bank1p' }));
  const st = { type: 'MBA', v: { 'meta.serial': 'SN-A' }, cfg: cfg3, sum: { tick: {}, ev: {} }, att: { bctFile: { id: 'b1', name: 'x.docx' } } };
  const out = ctx.MbaReport.phaseState(st, M.buildSchema(cfg3), tgt, 'A');
  assert.equal(out.att.bctFile, undefined);
  assert.ok(st.att.bctFile);
});
