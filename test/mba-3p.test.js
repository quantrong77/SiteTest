// Mẫu BBTN chung 3 pha (tổ 3 máy 1 pha A, B, C trong một biên bản): bố cục biểu mẫu, đánh giá theo từng máy,
// dòng CSDL, phụ lục biến dòng chân sứ. Số liệu giả; mẫu theo pha máy chính được khóa bằng test ảnh chụp.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');
const F = require('./mba-fixture');

const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
const vn = x => String(+x.toFixed(4)).replace('.', ',');

function base(gid, rk, ck) {
  if (/^nl\.[ABC]\.rated$/.test(gid)) return { um: 35.2, ur: 35.0, ia: 3.1, pm: 60 }[ck];
  if (/^ir\.[ABC]\.meas$/.test(gid)) return { r15: 8000, r60: 12000, r180: 16000, r360: 20000, r600: 25000 }[ck];
  if (/^b\.\w+\.meas$/.test(gid)) return { ur: 245, tgd1: 0.35, c1: 450, tgd2: 0.5, c2: 3000 }[rk];
  if (/^wtgd\.[ABC]\.meas$/.test(gid)) return { tgd: 0.25, c: 8000 }[ck];
  if (gid.startsWith('dcr.')) return 150;
  if (gid === 'ratio.hm') return 2.2;
  if (gid === 'ratio.hl') return 9;
  if (gid === 'ratio.ml') return 3.7;
  if (gid === 'moist') return 1.2;
  if (/^bct\.\w+\.ir$/.test(gid)) return 5000;
  if (/^bct\.\w+\.ratio$/.test(gid)) return 1000;
  if (/^bct\.\w+\.dcr$/.test(gid)) return 5;
  return undefined;
}

function state3P(Schema) {
  const cfg = Object.assign(F.defaultCfg(Schema), { template: '3P' });
  const schema = Schema.build(cfg);
  const v = {};
  Schema.eachGrid(schema, g => {
    if (g.readonly) return;
    g.rows.forEach((r, ri) => g.cols.forEach((c, ci) => {
      if (c.calc || (c.auto && !c.read) || (g.skip && g.skip(r.k, c.k))) return;
      const k = `${g.id}.${r.k}.${c.k}`;
      if (g.id === 'visual.items') { v[k] = 'Đạt/Pass'; return; }
      if (r.text || c.text) { v[k] = r.k === 'serial' ? `S-${g.id.split('.')[1]}-${c.k}` : `${r.k}-${c.k}`; return; }
      const b = base(g.id, r.k, c.k);
      if (b !== undefined) v[k] = vn(b * (1 + 0.004 * ri + 0.003 * ci));
    }));
  });
  Object.assign(v, {
    'meta.serial': 'SN-A', 'meta.reason': 'Sau lắp đặt', 'meta.ambT': '30', 'meta.vector': 'YNa0d11', 'vector.result': 'YNa0d11', 'visual.eval': 'Đạt',
    'ir.A.t': '30', 'ir.B.t': '31', 'ir.C.t': '32', 'wtgd.A.t': '35', 'wtgd.B.t': '35', 'wtgd.C.t': '36',
    'dcr.A.t': '30', 'dcr.B.t': '40', 'dcr.C.t': '26',
    'b.hv.t': '35', 'b.hv.kmode': 'Nhập hệ số K', 'b.hv.k': '0,9', 'b.n.kmode': 'Nhập hệ số K', 'b.n.k': '0,9',
    'oltc.type': 'VUCGN 380/1000', 'oltc.eval': 'Đạt', 'bct.polarity': 'Đúng cực tính', 'bct.t_dcr': '30',
  });
  return { state: { v, cfg, att: {}, sum: { tick: {}, ev: {} } }, schema };
}

test('chọn mẫu: template 3P (hoặc template tùy chỉnh nhận dạng 3 pha) → bố cục 3 pha', () => {
  const { Schema } = load(CORE);
  assert.equal(Schema.layoutOf({ template: 'A' }), '1P');
  assert.equal(Schema.layoutOf({ template: '3P' }), '3P');
  assert.equal(Schema.layoutOf({ template: 'custom', layout: '3P' }), '3P');
  assert.equal(Schema.layoutOf({ template: 'A', layout: '3P' }), '1P');
});

test('biểu mẫu 3 pha: hạng mục theo máy lặp cho A, B, C; bảng ánh xạ đúng 28 bảng của mẫu', () => {
  const { Schema } = load(CORE);
  const schema = Schema.build(Object.assign(F.defaultCfg(Schema), { template: '3P' }));
  assert.equal(schema.layout, '3P');
  assert.equal(schema.tables, 28);
  // thí nghiệm ngắn mạch: mục cuối (13); số mục liên tục theo BBTN 3 pha rời xuất chung (11 = SFRA, chỉ phụ lục)
  same(schema.sections.map(s => s.id), ['visual', 'noload', 'ir', 'vector', 'bushing', 'wtgd', 'dcr', 'ratio', 'moisture', 'oltc', 'bct', 'shortCircuit']);
  same(schema.sections.map(s => s.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13]);
  // trang 1: 9 độ ẩm (hàng 20) trước 10 OLTC (hàng 21), 11 SFRA hàng 22, 12 BCT hàng 23
  same([schema.summary.rows.moisture, schema.summary.rows.oltc, schema.summary.fra, schema.summary.rows.bct], [20, 21, 22, 23]);
  const ids = [];
  Schema.eachGrid(schema, g => {
    ids.push(g.id);
    (g.tables || []).forEach(t => assert.ok(t >= 1 && t <= 26, `${g.id}: bảng ${t}`));
  });
  assert.equal(new Set(ids).size, ids.length, 'mã lưới không trùng');
  ['nl', 'ir', 'wtgd'].forEach(p => ['A', 'B', 'C'].forEach(ph => assert.ok(ids.includes(p === 'nl' ? `nl.${ph}.rated` : `${p}.${ph}.meas`), `${p}.${ph}`)));
  same(['b.hv.meas', 'b.mv.meas', 'b.n.meas', 'b.lv.meas', 'b.lv2.meas'].map(id => ids.includes(id)), [true, true, true, true, true]);
  // 17 nấc, R một chiều mΩ không có cột ΔR từng pha trong BBTN
  const dcr = schema.sections.find(s => s.id === 'dcr').groups[0].grids[0];
  assert.equal(dcr.rows.length, 17);
  same(dcr.cols.filter(c => c.doc !== undefined).map(c => [c.k, c.doc]), [['A', 1], ['B', 2], ['C', 3], ['dP', 4]]);
  // biến dòng chân sứ: không có bảng trong thân BBTN
  Schema.eachGrid(schema, (g, s) => { if (s.id === 'bct') assert.equal(g.tables, undefined, g.id); });
  // tổng hợp: mục 3 và 4 lấy theo cách điện, cột ✓ = 6, đánh giá = 7
  same(schema.summary.rows.ir, [13, 14]);
  assert.equal(schema.summary.tick, 6);
});

test('đánh giá 3 pha: mỗi máy so với xuất xưởng của chính nó, nhiệt độ riêng từng máy', () => {
  const ctx = load(CORE);
  const { state, schema } = state3P(ctx.Schema);
  const res = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema);
  const by = sec => res.findings.filter(f => f.sec === sec);
  // không tải: P0 của 3 máy, mỗi máy tham chiếu P0 xuất xưởng riêng (58 / 59 / 61 kW)
  const p0 = by('noload').filter(f => /P0/.test(f.item) && /lần 1/.test(f.item));
  same(p0.map(f => f.ref), ['58,00 kW (XX)', '59,00 kW (XX)', '61,00 kW (XX)']);
  assert.ok(p0.every((f, i) => f.loc.startsWith(['SN-A', 'SN-B', 'SN-C'][i])));
  // cách điện: R60 quy đổi theo nhiệt độ từng máy; K1 và số chế tạo ghi vào BBTN theo pha
  const r60 = by('ir').filter(f => /^R60 Cao, Trung ~ Hạ/.test(f.item));
  same(r60.map(f => /@(\d+),0 °C/.exec(f.meas)[1]), ['30', '31', '32']);
  assert.ok(res.notes['ir.A.k1'] && res.notes['ir.C.k1']);
  assert.equal(res.notes['ir.B.sn'], ' SN-B');
  assert.ok(res.calc['ir.A.c20.r0.r180'], 'R180 quy đổi 20 °C');
  // tgδ cuộn dây: cột tgδ@20 °C trong cùng bảng, nhiệt độ ở tiêu đề cột
  assert.ok(res.calc['wtgd.A.meas.r4.t20']);
  assert.equal(res.notes['wtgd.C.th'], ' 36,0');
  assert.equal(by('wtgd').filter(f => /^tgδ/.test(f.item)).length, 18);
  // R một chiều: quy đổi 75 °C theo nhiệt độ từng máy
  const d1 = by('dcr').filter(f => /^R một chiều Cuộn cao áp/.test(f.item) && /^Nấc 1 –/.test(f.loc));
  same(d1.map(f => /@(\d+),0 °C/.exec(f.meas)[1]), ['30', '40', '26']);
  // ẩm theo máy, OLTC theo bảng số vòng pha, bên ngoài theo 9 hạng mục
  same(by('moisture').map(f => f.keys[0]), ['moist.r.A', 'moist.r.B', 'moist.r.C']);
  assert.ok(by('oltc').some(f => /12 lần chuyển nấc/.test(f.meas)));
  assert.equal(by('visual').find(f => /hạng mục/.test(f.item)).status, 'pass');
  // sứ: 5 nhóm, nhóm để trống nhiệt độ lấy theo sứ cao áp
  assert.ok(by('bushing').some(f => /trung tính/.test(f.loc)));
  assert.ok(by('bushing').some(f => /x$|x \[/.test(f.loc)));
});

test('CSDL 3 pha: số liệu theo máy gắn vào đúng máy A, B, C', () => {
  const ctx = load(CORE);
  const { state, schema } = state3P(ctx.Schema);
  const res = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema);
  const out = ctx.MbaRows.fieldRows(state, res, schema);
  const eqOf = s => out.refs.find(r => r.serial_no === s).key;
  const rows = (item, param) => out.rows.filter(r => r.item === item && r.param === param);
  same([...new Set(rows('IR', 'R180').map(r => r.eq))].sort(), ['SN-A', 'SN-B', 'SN-C'].map(eqOf).sort());
  same(rows('MOISTURE', 'WC').map(r => r.eq), ['SN-A', 'SN-B', 'SN-C'].map(eqOf));
  assert.equal(rows('NOLOAD', 'I0_A').length, 6);
  assert.equal(rows('OLTC', 'ROUNDS_K').length, 36);
  const dcrB = rows('DCR', 'R').find(r => r.phase === 'B' && r.config === 'HV' && r.tap === '1');
  assert.equal(dcrB.temp_c, 40);
  assert.ok(rows('BUSHING', 'TGD1').some(r => r.config === '3.2'), 'sứ x, y, z (vị trí 3.2)');
});

test('phụ lục biến dòng chân sứ (mẫu 3 pha): bảng theo phía, chỉ hàng có số liệu', () => {
  const ctx = load(CORE);
  const { state, schema } = state3P(ctx.Schema);
  const res = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema);
  assert.ok(ctx.MbaReport.hasBct(state));
  assert.equal(ctx.MbaReport.hasBct({ v: { 'bct.polarity': 'x' } }), false);
  const blocks = ctx.MbaReport.bctAppendix(state, schema, res, x => x, 'PHỤ LỤC 2');
  assert.equal(blocks[0].type, 'page');
  assert.equal(blocks[1].text, 'PHỤ LỤC 2');
  const tables = blocks.filter(b => b.type === 'table');
  assert.ok(tables.length >= 9, `${tables.length} bảng`);
  tables.forEach(t => t.rows.forEach(r => assert.equal(r.length, t.head.length)));
  same(ctx.Appendix.list({ att: {} }, { bct: true }).map(a => a.kind), ['bct']);
  same(ctx.Appendix.list({ att: {} }, {}).map(a => a.kind), []);
});

test('sứ mẫu 3 pha: nhiệt độ riêng từng sứ dùng để quy đổi 20 °C, trống thì theo nhiệt độ chung', () => {
  const ctx = load(CORE);
  const { state, schema } = state3P(ctx.Schema);
  // nhập K theo nhiệt độ: dùng bảng QĐ 1901 để K phụ thuộc nhiệt độ sứ
  Object.assign(state.v, { 'b.hv.kmode': 'Theo QĐ 1901 – bảng hệ số K', 'b.hv.btype': 'OIP', 'b.hv.mount': 'Đã lắp', 'b.hv.t': '35', 'b.hv.meas.t.B': '20' });
  const res = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema);
  const conv = ph => res.findings.find(f => f.item === 'tgδ C1 sứ' && f.keys[0] === `b.hv.meas.tgd1.${ph}`);
  // sứ B đo ở 20 °C: K = 1, tgδ20 = tgδ đo; sứ A, C theo nhiệt độ chung 35 °C
  const n = s => Number(String(s).replace(',', '.'));
  assert.ok(Math.abs(n(res.calc['b.hv.c20.tgd1.B']) - n(state.v['b.hv.meas.tgd1.B'])) < 0.001, 'sứ B: K = 1 ở 20 °C');
  assert.ok(Math.abs(n(res.calc['b.hv.c20.tgd1.A']) - n(state.v['b.hv.meas.tgd1.A'])) > 0.005, 'sứ A: quy đổi theo 35 °C');
  assert.match(conv('B').note, /nhiệt độ sứ 20,0 °C/);
  assert.doesNotMatch(conv('A').note, /nhiệt độ sứ/);
  const out = ctx.MbaRows.fieldRows(state, res, schema);
  const tB = out.rows.filter(r => r.item === 'BUSHING' && r.param === 'TGD1' && r.config === '1.1').map(r => r.temp_c);
  assert.ok(tB.length === 3 && new Set(tB).size === 2, `nhiệt độ sứ trong CSDL: ${tB}`);
});

test('xuất BBTN: chèn hàng nhiệt độ sứ khi template chưa có, đã có thì giữ nguyên', () => {
  const ctx = load(CORE);
  const schema = ctx.Schema.build(Object.assign(F.defaultCfg(ctx.Schema), { template: '3P' }));
  // bảng 11: chưa có hàng nhiệt độ; 12: đã có đúng vị trí; 13: có chữ "Nhiệt độ" ở hàng khác (vẫn phải chèn)
  const tables = { 11: ['Số chế tạo', 'Kiểu loại', 'Mã hiệu', 'Điện áp định mức', 'Dòng điện định mức', 'tg C1'],
    12: ['Số chế tạo', 'Kiểu loại', 'Mã hiệu', 'Điện áp định mức', 'Dòng điện định mức', 'Nhiệt độ đo (°C)', 'tg C1'],
    13: ['Số chế tạo (đo ở nhiệt độ môi trường)', 'Kiểu loại', 'Mã hiệu', 'Điện áp định mức', 'Dòng điện định mức', 'tg C1'] };
  const ins = [];
  const tpl = {
    rows: t => (tables[t[0]] || ['x']).map(s => ({ textContent: s })),
    insertRowAfter: (t, after, label) => { ins.push([t, after, label.split('\n')[0]]); return true; },
  };
  ctx.Report.prepare(tpl, schema);
  same(ins.filter(x => x[0] === 11), [[11, 4, 'Nhiệt độ đo (°C)']]);
  assert.equal(ins.filter(x => x[0] === 12).length, 0, 'bảng đã có hàng nhiệt độ');
  same(ins.map(x => x[0]).filter(t => t >= 11).sort((a, b) => a - b), [11, 13, 14, 15]);
});

test('điện trở cách điện mẫu 3 pha: template cũ (4 hàng cuộn dây) → chèn hàng HV,MV~E và LV~E sau hàng HV,MV~LV; template mới giữ nguyên', () => {
  const ctx = load(CORE);
  const schema = ctx.Schema.build(Object.assign(F.defaultCfg(ctx.Schema), { template: '3P' }));
  const head = 'Đối tượng đo';
  const W4 = ['Cao, trung/Hạ,Vỏ (HV,MV/LV& E)', 'Hạ/Cao, trung,Vỏ (LV/HV,MV& E)', 'Cao, trung,Hạ/ Vỏ (HV,MV,LV& E)', 'Cao, trung/Hạ (HV,MV/LV)'];
  const CORE3 = ['Lõi từ - Gông từ +Vỏ', 'Gông từ - Lõi từ +Vỏ', 'Lõi từ + Gông từ'];
  const NEW2 = ['Cao, trung/ Vỏ (HV,MV/ E)', 'Hạ/ Vỏ (LV/ E)'];
  const run = (meas, c20) => {
    const rows = {}, ins = [];
    [5, 7, 9].forEach(t => { rows[t] = [head].concat(meas); rows[t + 1] = [head].concat(c20); });
    const tpl = {
      rows: t => (rows[t[0]] || [head, 'Số chế tạo', 'Kiểu loại', 'Mã hiệu', 'Điện áp định mức', 'Dòng điện định mức', 'Nhiệt độ đo (°C)']).map(s => ({ textContent: s })),
      insertRowAfter: (t, after, label) => { (rows[t] || []).splice(after + 1, 0, label); ins.push([t, after, label.split('\n')[1]]); return true; },
    };
    ctx.Report.prepare(tpl, schema);
    return { rows, ins: ins.filter(x => x[0] >= 5 && x[0] <= 10) };
  };
  const old = run(W4.concat(CORE3), W4);
  same(old.ins.filter(x => x[0] === 5), [[5, 4, '(HV,MV/ E)'], [5, 5, '(LV/ E)']]);
  assert.equal(old.ins.length, 12, '6 bảng × 2 hàng');
  // sau khi chèn: hàng 7, 8, 9 của bảng đo là lõi từ – gông từ đúng như schema (doc 7, 8, 9)
  const g = ctx.Common.findGrid(schema, 'ir.A.meas');
  same(g.rows.map(r => [r.k, r.doc]), [['r0', 1], ['r1', 2], ['r2', 3], ['r3', 4], ['r4', 5], ['r5', 6], ['r6', 7], ['r7', 8], ['r8', 9]]);
  assert.match(old.rows[5][7], /^Lõi từ - Gông từ/);
  assert.match(old.rows[6][6], /\(LV\/ E\)/);
  // template mới đã có 2 hàng: không chèn
  assert.equal(run(W4.concat(NEW2, CORE3), W4.concat(NEW2)).ins.length, 0);
});

test('số liệu BCT đưa vào mục 13 (mẫu 3 pha): chèn ngay sau đề mục, bỏ chữ "đính kèm Phụ lục"', () => {
  const ctx = load(CORE);
  const { state, schema } = state3P(ctx.Schema);
  const res = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema);
  // cấu hình mặc định (và biên bản cũ chưa có khóa): phụ lục như trước
  assert.equal(ctx.EquipmentTypes.get('MBA').normalizeCfg({}).bctPlace, 'appendix');
  // nội dung mục 13 giống phụ lục nhưng đánh số 13.1, 13.2…, không có trang mới / tiêu đề phụ lục / chữ ký
  const body = ctx.MbaReport.bctBlocks(state, schema, res, x => x, n => `13.${n}`);
  const appx = ctx.MbaReport.bctAppendix(state, schema, res, x => x, 'PHỤ LỤC');
  assert.ok(body.every(b => b.type !== 'page'));
  assert.equal(body.filter(b => b.type === 'table').length, appx.filter(b => b.type === 'table').length);
  assert.match(body.find(b => /^13\.1 /.test(b.text || '')).text, /^13\.1 /);
  assert.ok(!body.some(b => /Người thí nghiệm|PHỤ LỤC/.test(b.text || '')));
  // template giả: đoạn đề mục 13 trong thân biên bản
  const heading = { text: '13. Kiểm tra biến dòng chân sứ (Bushing type current transformer testing)/ đính kèm Phụ lục biến dòng chân sứ' };
  const calls = [];
  const tpl = {
    bodyPara: re => (re.test(heading.text) ? heading : null),
    setSlot: (p, re, value) => { const m = re.exec(p.text); p.text = p.text.slice(0, m.index) + value; return true; },
    insertBlocksAfter: (p, blocks) => calls.push([p, blocks.length]),
  };
  assert.equal(ctx.MbaReport.bctToBody(tpl, state, schema, res, x => x), true);
  assert.equal(heading.text, '13. Kiểm tra biến dòng chân sứ (Bushing type current transformer testing)/ ');
  same(calls.map(c => c[1]), [body.length]);
  assert.equal(calls[0][0], heading);
  // template mới (BBTN 3 pha rời xuất chung): đề mục 12 → số liệu đánh 12.1, 12.2…
  const h12 = { text: '12. Kiểm tra biến dòng chân sứ (Bushing type current transformer testing)/ đính kèm Phụ lục biến dòng chân sứ' };
  let got = null;
  ctx.MbaReport.bctToBody(Object.assign({}, tpl, { bodyPara: re => (re.test(h12.text) ? h12 : null), insertBlocksAfter: (p, blocks) => { got = blocks; } }), state, schema, res, x => x);
  assert.ok(got && got.some(b => /^12\.1 /.test(b.text || '')), 'đánh số theo đề mục 12');
  // template không có đề mục BCT → báo không chèn được (fill sẽ xuất phụ lục)
  assert.equal(ctx.MbaReport.bctToBody({ bodyPara: () => null }, state, schema, res, x => x), false);
});

test('Vị trí lắp đặt: BBTN chung tổ 3 máy bỏ chữ "pha X", BBTN theo pha đổi đúng pha; không có chữ pha thì giữ nguyên', () => {
  const { Common } = load(CORE);
  const f = Common.sitePhase;
  assert.equal(f('Máy biến áp 500kV AT9 PHA A (Trạm Thử)', ''), 'Máy biến áp 500kV AT9 (Trạm Thử)');
  assert.equal(f('Máy biến áp 500kV AT9 PHA A (Trạm Thử)', 'C'), 'Máy biến áp 500kV AT9 PHA C (Trạm Thử)');
  assert.equal(f('AT9 pha A', ''), 'AT9');
  assert.equal(f('AT9 pha A', 'B'), 'AT9 pha B');
  assert.equal(f('AT9 - Pha B', ''), 'AT9');
  assert.equal(f('MBA AT9 (Trạm Thử)', 'B'), 'MBA AT9 (Trạm Thử)', 'không tự thêm pha');
  assert.equal(f('Trạm Pha Lai AT9', ''), 'Trạm Pha Lai AT9', 'tên trạm có chữ "Pha" không phải ký hiệu pha');
  assert.equal(f('Pha Ánh AT9', ''), 'Pha Ánh AT9');
  assert.equal(f('', ''), '');
});

test('mẫu chung 3 pha → BBTN riêng từng pha: Vị trí lắp đặt "PHA A" đổi theo pha đang tách', () => {
  const ctx = load(CORE);
  const M = ctx.EquipmentTypes.get('MBA');
  const cfg3 = Object.assign(M.defaultCfg(), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const v = { 'meta.serial': 'SN-A', 'meta.site': 'MBA 500kV AT9 PHA A (Trạm Thử)' };
  const tgt = M.buildSchema(Object.assign(M.defaultCfg(), { template: 'C', topology: 'bank1p' }));
  const out = ctx.MbaReport.phaseState({ type: 'MBA', v, cfg: cfg3, sum: { tick: {}, ev: {} }, att: {} }, M.buildSchema(cfg3), tgt, 'C').v;
  assert.equal(out['meta.site'], 'MBA 500kV AT9 PHA C (Trạm Thử)');
  assert.equal(out['meta.serial'], 'SN-C');
});

test('mẫu chung 3 pha → BBTN riêng từng pha: nhiệt độ sứ theo pha, ô chung trống lấy sứ cao áp; kiểm tra bên ngoài tóm tắt từ bảng', () => {
  const ctx = load(CORE);
  const M = ctx.EquipmentTypes.get('MBA');
  const cfg3 = Object.assign(M.defaultCfg(), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const src = M.buildSchema(cfg3), tgt = M.buildSchema(Object.assign(M.defaultCfg(), { template: 'B', topology: 'bank1p' }));
  const proj = v => ctx.MbaReport.phaseState({ type: 'MBA', v, cfg: cfg3, sum: { tick: {}, ev: {} }, att: {} }, src, tgt, 'B').v;
  // chỉ có nhiệt độ chung sứ cao áp → cả ba phía
  let out = proj({ 'b.hv.t': '35' });
  same(['hv', 'mv', 'lv'].map(s => out[`b.${s}.t`]), ['35', '35', '35']);
  // nhiệt độ riêng sứ của pha B (cột b của sứ hạ áp) ưu tiên; ô chung trung áp có giá trị thì dùng khi pha B trống
  out = proj({ 'b.hv.t': '35', 'b.mv.t': '33', 'b.hv.meas.t.A': '40', 'b.hv.meas.t.B': '36', 'b.lv2.meas.t.b': '31' });
  same(['hv', 'mv', 'lv'].map(s => out[`b.${s}.t`]), ['36', '33', '31']);
  // kiểm tra bên ngoài
  const items = {};
  src.sections.find(s => s.id === 'visual').grids[0].rows.forEach(r => { items[`visual.items.${r.k}.e`] = 'Đạt/Pass'; });
  assert.equal(proj(items)['visual.text'], 'Đạt/Pass');
  assert.match(proj(Object.assign({}, items, { 'visual.items.i9.e': 'Không đạt' }))['visual.text'], /Cánh tản nhiệt: Đạt\/Pass; Độ kín: Đạt\/Pass; Tiếp địa: Không đạt$/);
  assert.equal(proj(Object.assign({}, items, { 'visual.text': 'Bình thường' }))['visual.text'], 'Bình thường', 'ô chữ đã nhập thì giữ');
});

test('mẫu chung 3 pha → BBTN riêng từng pha: số vòng quay OLTC của pha theo chiều đã chọn, chung cho 3 pha', () => {
  const ctx = load(CORE);
  const M = ctx.EquipmentTypes.get('MBA');
  const cfg3 = Object.assign(M.defaultCfg(), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const src = M.buildSchema(cfg3), tgt = M.buildSchema(Object.assign(M.defaultCfg(), { template: 'B', topology: 'bank1p' }));
  const v = { 'oltc.r.up1.tap': '10', 'oltc.r.up1.kB': '5', 'oltc.r.up1.cB': '33', 'oltc.r.up2.tap': '11', 'oltc.r.up2.kA': '6',
    'oltc.r.dn1.tap': '9', 'oltc.r.dn1.kB': '4', 'oltc.r.dn1.cB': '32' };
  const rounds = dirs => ctx.MbaReport.phaseState({ type: 'MBA', v, cfg: Object.assign({}, cfg3, { oltcSplitDirs: dirs }), sum: { tick: {}, ev: {} }, att: {} }, src, tgt, 'B').att.oltcRounds;
  // lần tăng nấc 2 chỉ có số liệu pha A → không vào BBTN pha B
  same(rounds(undefined), [{ label: 'Tăng nấc 1', tap: '10', k: '5', cyc: '33' }, { label: 'Giảm nấc 1', tap: '9', k: '4', cyc: '32' }]);
  same(rounds('up').map(x => x.label), ['Tăng nấc 1']);
  same(rounds('down').map(x => x.label), ['Giảm nấc 1']);
  // nhãn hàng sửa được (cfg.oltcLbl): khóa số liệu giữ nguyên, BBTN riêng từng pha in nhãn đã sửa
  const cfgL = Object.assign({}, cfg3, { oltcLbl: { up1: 'Tăng nấc 9' } });
  const srcL = M.buildSchema(cfgL), og = srcL.sections.find(x => x.id === 'oltc').grids[0];
  assert.equal(og.editLabels, true);
  same(og.rows.slice(0, 2).map(r => [r.k, r.label, r.defLabel]), [['up1', 'Tăng nấc 9', 'Tăng nấc 1'], ['up2', 'Tăng nấc 2', 'Tăng nấc 2']]);
  same(ctx.MbaReport.phaseState({ type: 'MBA', v, cfg: cfgL, sum: { tick: {}, ev: {} }, att: {} }, srcL, tgt, 'B').att.oltcRounds.map(x => x.label), ['Tăng nấc 9', 'Giảm nấc 1']);
});

test('mẫu chung 3 pha → BBTN riêng từng pha: %Uđm không tải, hàng sứ chỉ mẫu 3 pha có, K riêng của sứ trung tính', () => {
  const ctx = load(CORE);
  const M = ctx.EquipmentTypes.get('MBA');
  const cfg3 = Object.assign(M.defaultCfg(), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const src = M.buildSchema(cfg3), tgt = M.buildSchema(Object.assign(M.defaultCfg(), { template: 'B', topology: 'bank1p' }));
  const v = { 'nl.B.rated.r0.pu': '100', 'nl.A.rated.r0.pu': '90', 'nl.B.rated.r1.pu': '105',
    'b.hv.meas.code.B': 'MH-B', 'b.hv.meas.code.A': 'MH-A', 'b.hv.meas.ir.B': '1250', 'b.n.meas.code.B': 'MH-NB', 'b.n.meas.t.B': '34',
    'b.lv.meas.ur.b': '40,5', 'b.lv2.meas.ur.b': '36',
    'b.mv.kmode': 'Nhập hệ số K', 'b.mv.k': '0,9', 'b.n.kmode': 'Nhập hệ số K', 'b.n.k': '0,8', 'b.n.btype': 'OIP',
    'b.mv.meas.tgd1.B': '0,4', 'b.n.meas.tgd1.B': '0,5' };
  const st = ctx.MbaReport.phaseState({ type: 'MBA', v, cfg: cfg3, sum: { tick: {}, ev: {} }, att: {} }, src, tgt, 'B');
  assert.equal(st.cfg.splitFrom, '3P');
  same(st.att.nlPu, { r0: '100', r1: '105' });
  const rows = Object.fromEntries(st.att.bushingRows.map(x => [x.grid, x.rows]));
  same(rows['b.hv.meas'], [{ label: 'Mã hiệu (Code)', vals: { B: 'MH-B' } }, { label: 'Dòng điện định mức (A)', vals: { B: '1250' } }]);
  same(rows['b.mv.meas'], [{ label: 'Mã hiệu (Code)', vals: { N: 'MH-NB' } }, { label: 'Nhiệt độ đo (°C)', vals: { N: '34' } }]);
  same(rows['b.lv.meas'], [{ label: 'Điện áp định mức (kV)', vals: { a: '40,5', b: '36' } }]);
  // đánh giá BBTN pha B: cột N quy đổi bằng K của sứ trung tính (0,8), cột Bm bằng K phía trung áp (0,9)
  const res = M.evaluate(st, null, tgt);
  assert.equal(res.calc['b.mv.c20.tgd1.B'], '0,360');
  assert.equal(res.calc['b.mv.c20.tgd1.N'], '0,400');
  assert.match(res.notes['b.mv.kN'], /^sứ trung tính \(N, OIP\): K = 0,8/);
  // BBTN pha không tách từ mẫu 3 pha: cột N theo phía trung áp như cũ
  const plain = M.evaluate({ type: 'MBA', v: Object.assign({}, st.v, { 'b.mv.meas.tgd1.N': '0,5' }), cfg: Object.assign({}, st.cfg, { splitFrom: undefined }), sum: { tick: {}, ev: {} }, att: {} }, null, tgt);
  assert.equal(plain.calc['b.mv.c20.tgd1.N'], '0,450');
  assert.equal(plain.notes['b.mv.kN'], undefined);
});

test('BCT mẫu 3 pha: trung tính có cột N của từng máy A, B, C; lưu vào đúng máy, pha N', () => {
  const ctx = load(CORE);
  const { Schema } = ctx;
  const s3 = Schema.build(Object.assign(F.defaultCfg(Schema), { template: '3P' }));
  same(ctx.Common.findGrid(s3, 'bct.mv.ratio').cols.filter(c => c.phase).map(c => c.k), ['A', 'B', 'C']);
  const g3 = ctx.Common.findGrid(s3, 'bct.n.ratio');
  same(g3.cols.filter(c => c.phase).map(c => c.k), ['NA', 'NB', 'NC']);
  assert.equal(g3.cols.find(c => c.k === 'NB').label, 'Pha N máy B');
  // nhập liệu theo hạng mục như mẫu BBTN BCT, mỗi hạng mục chia theo phía
  const sec = s3.sections.find(s => s.id === 'bct');
  same(sec.groups.map(g => g.id), ['ir', 'ex', 'ratio', 'dcr']);
  same(sec.groups[0].grids.map(g => g.id), ['bct.hv.ir', 'bct.mv.ir', 'bct.n.ir', 'bct.lv.ir']);
  const { state, schema } = state3P(Schema);
  assert.ok(['bct.n.ex.NA', 'bct.n.ex.NB', 'bct.n.ex.NC'].every(id => ctx.Common.findGrid(schema, id)));
  // mẫu theo pha giữ một cột N
  const g1 = ctx.Common.findGrid(Schema.build(Object.assign(F.defaultCfg(Schema), { template: 'A' })), 'bct.mv.ratio');
  same(g1.cols.filter(c => c.phase).map(c => c.k), ['A', 'B', 'C', 'N']);
  state.v['bct.n.ex.NC.w1u.p1'] = '120';
  const res = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema);
  assert.ok(res.findings.some(f => f.sec === 'bct' && / pha N máy C – .* – SN-C$/.test(f.loc)), 'tra XX theo máy C');
  const out = ctx.MbaRows.fieldRows(state, res, schema);
  const eqOf = s => out.refs.find(r => r.serial_no === s).key;
  const nRat = out.rows.filter(r => r.item === 'BCT_RATIO' && r.param === 'RATIO' && r.phase === 'N');
  same([...new Set(nRat.map(r => r.eq))].sort(), ['SN-A', 'SN-B', 'SN-C'].map(eqOf).sort());
  const ex = out.rows.find(r => r.item === 'BCT_EXC' && r.value === 120);
  assert.equal(ex.eq, eqOf('SN-C')); assert.equal(ex.phase, 'N');
});

test('phụ lục BCT theo mẫu đơn vị: nội dung theo phía / CT / đầu phân dòng; nhận dạng đoạn văn của mẫu', () => {
  const ctx = load(CORE);
  const { state, schema } = state3P(ctx.Schema);
  Object.assign(state.cfg.ctNo, { hv: '1,2,3,4,14', n: '5,6' });
  Object.assign(state.v, { 'bct.t_ir': '32', 'bct.visual': 'Bình thường', 'bct.n.ratio.w1s2.NB': '999', 'bct.n.ex.NA.w1u.p1': '300', 'bct.n.ex.NA.w1i.p1': '6,5',
    'bct.hv.ex.A.w1u.p1': '394', 'bct.hv.ex.A.tap.w1': '1S1-1S4 (mốc theo % U max)' });
  const res = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema);
  const M = ctx.BctAppendix.model(state, schema, res, x => x);
  assert.equal(M.tIr, '32');
  assert.equal(M.ir.hv[0].label, `Cuộn 1 – (Cuộn ${[2, 3, 4].slice(0, M.ir.hv.length - 1).join(', ')} + Vỏ)`);
  assert.equal(M.ir.hv[0].vals.length, 3);
  const r = M.ratio.hv;
  same(r.slice(0, 2).map(x => [x.ct, x.tap]), [['CT1', 'S1-S2'], ['CT1', 'S1-S3']]);
  assert.equal(r[0].vals.length, 6, 'tỷ số và sai số từng pha');
  assert.ok(M.dcr.lv.length > 0);
  // trung tính: cột N của máy A/B/C, mã lõi theo cấu hình trung tính
  const nb = M.ratio.n.find(x => x.vals[2] === '999');
  assert.equal(nb.ct, 'CT5');
  same(M.ex.n[0][0], { tap: '5S1 - 5S4', u: ['300', '', ''], i: ['6,5', '', ''] });
  assert.equal(M.ex.hv[0][0].tap, '1S1 - 1S4', 'đầu thực đo, bỏ ghi chú');
  // nhận dạng đoạn văn
  const C = ctx.BctAppendix;
  assert.equal(C.classify('a. Đo điện trở cách điện ở (Insulation resistance) t =30oC').part, 'ir');
  assert.equal(C.classify('e. Điện trở một chiều ở nhiệt độ t = 75oC').part, 'dcr');
  assert.equal(C.classify('+ BCT sứ xuyên trung tính (BCT neutral bushing)').side, 'n');
  assert.equal(C.classify('+ BCT sứ xuyên 220kV ( BCT 220kV bushing)').kv, 220);
  assert.equal(C.classify('  + Pha B').phase, 1);
  assert.ok(C.classify('PHỤ LUC').title);
  const side = C.sideMap([500, 220, 35, 500]);
  same([500, 220, 35].map(side), ['hv', 'mv', 'lv']);
});

test('BBTN BCT rời: phần đầu theo thông tin chung; nhập .docx → ô nhập liệu, mã lõi CT theo file', () => {
  const ctx = load(CORE);
  const { state, schema } = state3P(ctx.Schema);
  Object.assign(state.v, { 'meta.project': 'TRAM-X', 'meta.date': '01/02/2026', 'bct.visual': 'Bình thường', 'bct.polarity': 'Sai cực tính lõi 2' });
  const res = ctx.Evaluate.evaluate(state, F.fakeFactory(), schema);
  const H = ctx.BctAppendix.header(state, res);
  assert.equal(H.vals.project, 'TRAM-X');
  same(H.items.visual, { tick: '✓', ev: 'Đạt/Pass' });
  assert.equal(H.items.pol.ev, 'Không đạt/Fail');
  assert.equal(ctx.BctAppendix.itemOf('5. Tỷ số biến (Ratio)'), 'ratio');
  // số liệu đọc từ file (giả): cao áp 5 lõi CT1..4, CT14; trung tính CT5, 6
  const R = { visual: 'Bình thường', tIr: '32', tDcr: '30', tables: 4,
    ir: { hv: [1, 2, 3, 4, 5].map(w => ({ w, vals: ['>2000', '>2000', '>2000'] })) },
    ratio: { hv: [{ ct: 'CT1', tap: 'S1-S3', vals: ['1195', '-0,4', '1196', '-0,3', '1197', '-0,2'] }, { ct: 'CT14', tap: 'S1-S2', vals: ['1799', '-0,03', '', '', '', ''] }] },
    dcr: { n: [{ ct: 'CT6', tap: 'S1-S4', vals: ['10,5', '10,7', '10,6'] }], hv: [{ ct: 'CT4', tap: 'S1-S3', vals: ['1', '1', '1'] }] },
    ex: { hv: [[{ tap: '14S1 - 14S2', u: ['12', '22', '34'], i: ['1,8', '2,5', '5,4'] }], [], []] } };
  const X = ctx.BctAppendix.toValues(R, state.cfg);
  same(X.ctNo, { hv: '1,14,4', n: '6' });
  assert.equal(X.cores.hv, 5, 'cách điện có cuộn 5');
  assert.equal(X.values['bct.hv.ratio.w1s3.B'], '1196');
  assert.equal(X.values['bct.hv.ratio.w1s3.Ce'], '-0,2');
  assert.equal(X.values['bct.hv.ratio.w2s2.A'], '1799', 'CT14 → cuộn 2');
  assert.equal(X.values['bct.n.dcr.w1s4.NB'], '10,7');
  assert.equal(X.values['bct.hv.ex.A.w2u.p3'], '34');
  assert.equal(X.values['bct.hv.ex.A.tap.w2'], '14S1-14S2');
  assert.equal(X.values['bct.hv.ir.w5.A'], '>2000');
  same(X.skipped, []);
  // trung áp chỉ tối đa 5 cuộn: cuộn 6 không có ô → báo
  const Y = ctx.BctAppendix.toValues({ ir: { mv: [{ w: 6, vals: ['1', '1', '1'] }] }, ratio: {}, dcr: {}, ex: {} }, state.cfg);
  assert.ok(Y.skipped.some(s => /cuộn 6/.test(s)));
  assert.equal(X.values['bct.t_ir'], '32');
});

test('mẫu chung 3 pha → BBTN riêng từng pha: điện trở một chiều, tỷ số biến giữ số liệu cả 3 pha để so sánh', () => {
  const ctx = load(CORE);
  const M = ctx.EquipmentTypes.get('MBA');
  const cfg3 = Object.assign(M.defaultCfg(), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const src = M.buildSchema(cfg3);
  const cfgB = Object.assign(M.defaultCfg(), { template: 'B', topology: 'bank1p', ps: cfg3.ps });
  const tgt = M.buildSchema(cfgB);
  const v = { 'meta.serial': 'SN-A', 'dcr.A.t': '30', 'dcr.B.t': '32', 'dcr.C.t': '34',
    'dcr.hv.t1.A': '100', 'dcr.hv.t1.B': '101', 'dcr.hv.t1.C': '102', 'ratio.hm.t1.A': '1,9', 'ratio.hm.t1.B': '1,91', 'ratio.hm.t1.C': '1,92',
    'b.hv.meas.r1.A': 'x', 'b.hv.meas.r1.B': 'y' };
  const st = ctx.MbaReport.phaseState({ type: 'MBA', v, cfg: cfg3, sum: { tick: {}, ev: {} }, att: {} }, src, tgt, 'B');
  const out = st.v;
  same(['A', 'B', 'C'].map(p => out[`dcr.hv.t1.${p}`]), ['100', '101', '102']);
  same(['A', 'B', 'C'].map(p => out[`ratio.hm.t1.${p}`]), ['1,9', '1,91', '1,92']);
  assert.equal(out['dcr.hv.t'], '32', 'ô nhiệt độ của BBTN: nhiệt độ máy pha B');
  same(['A', 'B', 'C'].map(p => out[`dcr.hv.t${p}`]), ['30', '32', '34']);
  // đánh giá BBTN pha B: độ lệch R giữa 3 pha tính sau khi quy cùng nhiệt độ
  const res = M.evaluate(st, null, tgt);
  assert.ok(res.calc['dcr.hv.t1.dP'], 'có độ lệch R giữa các pha');
  assert.ok(res.calc['ratio.hm.t1.dP'] !== undefined || res.findings.some(f => f.sec === 'ratio'), 'có so sánh tỷ số');
});

test('mẫu chung 3 pha → BBTN riêng từng pha: TI chân sứ chỉ của máy đang tách (cả trung tính N); phụ lục PDF theo máy', () => {
  const ctx = load(CORE);
  const M = ctx.EquipmentTypes.get('MBA');
  const cfg3 = Object.assign(M.defaultCfg(), { template: '3P', ps: { A: 'SN-A', B: 'SN-B', C: 'SN-C' } });
  const src = M.buildSchema(cfg3), tgt = M.buildSchema(Object.assign(M.defaultCfg(), { template: 'B', topology: 'bank1p' }));
  const v = { 'bct.t_dcr': '30', 'bct.polarity': 'Đúng cực tính' };
  ctx.Schema.eachGrid(src, g => {
    if (!/^bct\./.test(g.id)) return;
    g.rows.forEach(r => g.cols.forEach(c => { if (!c.calc) v[`${g.id}.${r.k}.${c.k}`] = `${g.id.split('.').pop()}-${c.k}`; }));
  });
  Object.assign(v, { 'bct.hv.ex.A.tap.w1': '1S1-1S3', 'bct.hv.ex.B.tap.w1': '1S1-1S4', 'bct.n.ex.NB.tap.w1': '1S1-1S2' });
  const pdfAppx = [{ id: 'p1', name: 'A.pdf', phases: ['A'] }, { id: 'p2', name: 'B.pdf', phases: ['B', 'C'] }, { id: 'p3', name: 'chung.pdf' }];
  const st = ctx.MbaReport.phaseState({ type: 'MBA', v, cfg: cfg3, sum: { tick: {}, ev: {} }, att: { pdfAppx } }, src, tgt, 'B');
  const out = st.v;
  assert.equal(out['bct.hv.ir.w1.B'], 'ir-B');
  assert.equal(out['bct.hv.ir.w1.A'], undefined);
  assert.equal(out['bct.hv.ratio.w1s2.Be'], 'ratio-Be');
  assert.equal(out['bct.hv.ratio.w1s2.Ae'], undefined, 'sai số tỷ số của máy khác không lọt sang');
  assert.equal(out['bct.lv.dcr.w1s2.b'], 'dcr-b');
  assert.equal(out['bct.lv.dcr.w1s2.a'], undefined);
  // trung tính: N của máy B → cột N phía trung áp và bảng từ hóa trung tính
  assert.equal(out['bct.mv.ir.w1.N'], 'ir-NB');
  assert.equal(out['bct.mv.ratio.w1s2.Ne'], 'ratio-NBe');
  const exN = Object.entries(out).filter(([k]) => k.startsWith('bct.n.ex.N.') && !/\.(tap|src)\./.test(k));
  assert.ok(exN.length && exN.every(([, x]) => /^NB-/.test(x)), 'từ hóa trung tính của máy B');
  const exB = Object.entries(out).filter(([k]) => k.startsWith('bct.hv.ex.B.') && !/\.(tap|src)\./.test(k));
  assert.ok(exB.length && exB.every(([, x]) => /^B-/.test(x)), 'từ hóa pha B');
  assert.ok(!Object.keys(out).some(k => /^bct\.(hv|mv|lv)\.ex\.[AaCc]\./.test(k)), 'không có từ hóa máy khác');
  assert.equal(out['bct.hv.ex.B.tap.w1'], '1S1-1S4');
  assert.equal(out['bct.hv.ex.A.tap.w1'], undefined, 'nhãn đầu cuộn từ hóa của máy khác không sang');
  assert.equal(out['bct.n.ex.N.tap.w1'], '1S1-1S2');
  assert.equal(out['bct.polarity'], 'Đúng cực tính');
  same(st.att.pdfAppx.map(x => x.id), ['p2', 'p3']);
  const res = ctx.Evaluate.evaluate(st, null, tgt);
  assert.ok(res.findings.some(f => f.sec === 'bct'), 'đánh giá BCT của BBTN pha có số liệu');
});
