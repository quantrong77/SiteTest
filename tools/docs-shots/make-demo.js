// Số liệu giả cho ảnh hướng dẫn: biên bản từ test/mba-fixture (S/N SN-A/B/C) + 2 lần đo trước giả (xuất xưởng 2018, định kỳ 2023).
// node tools/docs-shots/make-demo.js <thư mục repo> <thư mục ra>  → <thư mục ra>/trend-demo.json
const path=require('path'); const root=path.resolve(process.argv[2] || '.');
const { load, CORE } = require(path.join(root,'test/harness'));
const F = require(path.join(root,'test/mba-fixture'));
const ctx = load(CORE.concat(['js/domain/trend-inline.js']));
const { state, schema } = F.fullState(ctx.Schema, { reason: 'Định kỳ 3 năm' });
state.v['meta.date']='15/10/2026';
const blank = ctx.Evaluate.evaluate(state, null, schema);
const pack = ctx.MbaRows.fieldRows(state, blank, schema, { withKey: true });
const ser = new Map(pack.refs.map(r => [r.key, r.serial_no]));
const hist=[]; let i=0;
for (const r of pack.rows) { const norm=Number.isFinite(r.value_norm)?r.value_norm:null; const val=norm!==null?norm:r.value; if(!Number.isFinite(val)) continue; i++;
  const f1 = [0.6,0.97,1.4,1.02,0.9][i%5], f2=[0.8,0.99,1.2,1.0,0.95][i%5];
  for (const [date,kind,f] of [['2018-05-10','FAT',f1],['2023-06-20','PERIODIC',f2]])
    hist.push({ serial_no: ser.get(r.eq), item:r.item, param:r.param, config:r.config, phase:r.phase, tap:r.tap, value_cmp: val*f, cmp_basis: norm!==null?'norm':'raw', kind, test_date: date, session_id:'s-'+date });
}
const res = ctx.Evaluate.evaluate(state, null, schema, { history: hist });
console.log('dòng xu hướng', res.findings.filter(f=>f.trend).length, 'hist', hist.length);
require('fs').writeFileSync(path.join(process.argv[3],'trend-demo.json'), JSON.stringify({state, hist}));
