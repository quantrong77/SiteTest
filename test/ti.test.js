// C107 GĐ 1: gói Biến dòng điện (TI) kín dầu ≥110 kV — biểu mẫu, đánh giá theo QĐ 1901 Điều 10, dòng CSDL.
// Số liệu giả (số chế tạo, trạm, giá trị đo), không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TI } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TI));
function setup(v = {}, cfg = {}) {
  const c = ctx();
  const T = c.EquipmentTypes.get('TI');
  const state = { type: 'TI', cfg: T.normalizeCfg(Object.assign({}, cfg)), v: Object.assign({
    'meta.serial': 'SN-A1', 'meta.serialB': 'SN-B1', 'meta.serialC': 'SN-C1', 'meta.voltage': '245', 'meta.reason': 'Sau lắp đặt', 'meta.date': '15/10/2026',
  }, v) };
  const schema = T.buildSchema(state.cfg);
  const res = opts => T.evaluate(state, null, schema, opts);
  return { c, T, state, schema, res };
}
const find = (r, pred) => Array.from(r.findings.filter(pred));

test('Đăng ký TI: bộ 3 máy 1 pha (SET_3P), ma trận hạng mục Bảng 9 mục II', () => {
  const { c, T } = setup();
  assert.equal(T.groupKind, 'SET_3P');
  assert.deepEqual([...T.units], ['set3']);
  const E = c.EquipmentTypes;
  assert.deepEqual([...E.itemsFor('TI', 'SAT')], ['visual', 'ir', 'tgd', 'ex', 'pol', 'ratio', 'dcr', 'hv']);
  assert.deepEqual([...E.itemsFor('TI', 'Y1')], ['visual', 'ir', 'tgd', 'ex', 'pol', 'ratio', 'dcr']);
  assert.deepEqual([...E.itemsFor('TI', 'P1')], []);
  assert.deepEqual([...E.itemsFor('TI', 'P3')], ['visual', 'ir', 'tgd', 'dcr']);
  assert.deepEqual([...E.itemsFor('TI', 'P6')], ['visual', 'ir', 'tgd', 'ex', 'ratio', 'dcr']);
  // ma trận khớp đúng các hạng mục của biểu mẫu
  const { schema } = setup();
  assert.deepEqual(Object.keys(T.cycleMatrix).sort(), Array.from(schema.sections, s => s.id).sort());
  assert.equal(T.criteriaKeys.length, 9);
});

test('Biểu mẫu: số cuộn 1–8, đầu phân dòng theo cuộn, hàng sơ cấp trước các cuộn thứ cấp', () => {
  const { schema, c, T } = setup();
  const g = id => c.Common.findGrid(schema, id);
  assert.equal(schema.cores, 4);
  assert.deepEqual(Array.from(g('ti.ir').rows, r => r.k), ['p', 'w1', 'w2', 'w3', 'w4']);
  assert.equal(g('ti.ratio').rows.length, 20); // 4 cuộn × S1-S2…S1-S6
  assert.equal(g('ti.ratio').cols[0].k, 'n');
  assert.equal(g('ti.ex.A').rows[0].label, '1S1-1S6: U (V)');
  const s2 = T.buildSchema(T.normalizeCfg({ cores: 12, taps: { w1: '2-3', w2: '4' } }));
  assert.equal(s2.cores, 8);
  const rows = Array.from(c.Common.findGrid(s2, 'ti.dcr').rows, r => r.k);
  assert.deepEqual(rows.slice(0, 3), ['w1s2', 'w1s3', 'w2s4']);
  assert.equal(T.buildSchema(T.normalizeCfg({ cores: '1' })).cores, 1);
  assert.equal(T.buildSchema(T.normalizeCfg({ cores: 'x' })).cores, 4);
});

test('R cách điện sơ cấp theo Bảng 10 (>66 kV, nội suy nhiệt độ); thứ cấp ≥200 MΩ hoặc giới hạn NSX', () => {
  let { res } = setup({ 'ir.t': '30', 'ti.ir.p.A': '5000', 'ti.ir.p.B': '500', 'ti.ir.p.C': '> 2000', 'ti.ir.w1.A': '150', 'ti.ir.w1.B': '250' });
  let r = res();
  const pri = find(r, f => f.item === 'R cách điện cuộn sơ cấp');
  assert.deepEqual(pri.map(f => f.status), ['pass', 'fail', 'pass']);
  assert.match(pri[0].limit, /≥ 600 MΩ \(Bảng 10, Cao hơn 66 kV, 30 °C\)/);
  const sec = find(r, f => f.item === 'R cách điện cuộn thứ cấp');
  assert.deepEqual(sec.map(f => f.status), ['fail', 'pass']);
  // 35 °C: nội suy giữa 600 (30 °C) và 300 (40 °C) → 450
  ({ res } = setup({ 'ir.t': '35', 'ti.ir.p.A': '449' }));
  assert.match(find(res(), f => f.item === 'R cách điện cuộn sơ cấp')[0].limit, /≥ 450 MΩ/);
  // giới hạn NSX nhập theo thiết bị
  ({ res } = setup({ 'ir.t': '30', 'ti.ir.w1.A': '150' }, { irSecMin: '50' }));
  r = find(res(), f => f.item === 'R cách điện cuộn thứ cấp')[0];
  assert.equal(r.status, 'pass');
  assert.match(r.limit, /50 MΩ \(NSX, nhập cho thiết bị\)/);
  // thiếu nhiệt độ → thiếu dữ liệu, không tự đặt ngưỡng
  ({ res } = setup({ 'ti.ir.p.A': '5000' }));
  assert.equal(find(res(), f => f.item === 'R cách điện cuộn sơ cấp')[0].status, 'missing');
});

test('tgδ Bảng 11: TI mới ≤0,5 %, vận hành ≤1 %, từ 0,7 % cần đo hằng năm', () => {
  let { res } = setup({ 'tgd.s2.A.tgd': '0.3', 'tgd.s2.B.tgd': '0.6' });
  assert.deepEqual(find(res(), f => f.sec === 'tgd').map(f => f.status), ['pass', 'fail']);
  ({ res } = setup({ 'meta.reason': 'Định kỳ 3 năm', 'tgd.s1.A.tgd': '0.6', 'tgd.s1.B.tgd': '0.8', 'tgd.s1.C.tgd': '1.2' }));
  const t = find(res(), f => f.sec === 'tgd');
  assert.deepEqual(t.map(f => f.status), ['pass', 'warn', 'fail']);
  assert.match(t[1].note, /1 năm\/lần/);
  assert.match(t[0].loc, /GST/);
});

test('Tỷ số: sai số so với tỷ số định mức, giới hạn theo cấp chính xác từng cuộn', () => {
  const { res } = setup({ 'ti.ratio.w1s2.n': '600/1', 'ti.ratio.w1s2.A': '600.6', 'ti.ratio.w1s2.B': '603', 'ti.ratio.w2s2.A': '600' },
    { cls: { w1: '0,2' } });
  const r = res();
  const f = find(r, x => x.sec === 'ratio');
  assert.equal(r.calc['ti.ratio.w1s2.Ae'], '0,100');
  assert.deepEqual(f.map(x => x.status), ['pass', 'fail', 'info']);
  assert.equal(f[0].ref, 'Định mức 600/1');
  assert.match(f[2].note, /Chưa nhập tỷ số định mức cho 2S1-2S2/);
});

test('R một chiều: quy về 75 °C; chưa có lịch sử → giá trị khởi đầu; có lần sau lắp đặt → so ≤5 %', () => {
  let { res } = setup({ 'dcr.t': '25', 'ti.ratio.w1s2.n': '', 'ti.dcr.w1s2.A': '1.000' });
  let d = find(res(), f => f.sec === 'dcr');
  assert.equal(d.length, 1);
  assert.equal(d[0].status, 'info');
  assert.match(d[0].conv, /1,192 Ω @75 °C/);
  assert.match(d[0].note, /lưu làm giá trị khởi đầu/);
  // lịch sử: lần sau lắp đặt 2024, R@75 = 1,1000 Ω → lệch +8,4 % → không đạt
  const hist = [{ item: 'TI_DCR', param: 'R', config: '1S1-1S2', phase: 'A', tap: '', serial_no: 'SN-A1', value_cmp: 1.1, cmp_basis: 'norm', kind: 'SAT', test_date: '2024-05-01', session_id: 's0' }];
  ({ res } = setup({ 'meta.reason': 'Định kỳ 3 năm', 'dcr.t': '25', 'ti.dcr.w1s2.A': '1.000' }));
  const r = res({ history: hist });
  const tr = find(r, f => f.trend);
  assert.equal(tr.length, 1);
  assert.equal(tr[0].status, 'fail');
  assert.match(tr[0].ref, /sau lắp đặt 01\/05\/2024/);
  assert.equal(r.sec.dcr.status, 'fail');
  assert.match(find(r, f => f.item === 'R một chiều cuộn thứ cấp')[0].note, /xem dòng Xu hướng/);
  // máy khác số chế tạo: không so
  assert.equal(find(res({ history: hist.map(h => Object.assign({}, h, { serial_no: 'KHAC' })) }), f => f.trend).length, 0);
});

test('Thử AC cuộn thứ cấp 3 kV / 1 phút (mới), 2,4 kV khi đã vận hành; từ hóa ≤3000 / 2400 V', () => {
  let { res } = setup({ 'hv.meas.A.u': '3', 'hv.meas.A.t': '60', 'hv.meas.A.res': 'Đạt', 'hv.meas.B.u': '2.4', 'hv.meas.B.t': '60', 'hv.meas.B.res': 'Đạt',
    'hv.meas.C.u': '3', 'hv.meas.C.res': 'Không đạt' });
  assert.deepEqual(find(res(), f => f.sec === 'hv').map(f => f.status), ['pass', 'warn', 'fail']);
  ({ res } = setup({ 'meta.reason': 'Định kỳ 3 năm', 'hv.meas.B.u': '2.4', 'hv.meas.B.t': '60', 'hv.meas.B.res': 'Đạt',
    'ti.ex.A.w1u.p1': '100', 'ti.ex.A.w1u.p3': '2500', 'ti.ex.B.w1u.p1': '120' }));
  const r = res();
  assert.equal(find(r, f => f.sec === 'hv')[0].status, 'pass');
  assert.deepEqual(find(r, f => f.sec === 'ex').map(f => f.status), ['warn', 'info']);
});

test('Tổng hợp, kết luận, hạng mục không thực hiện', () => {
  const { res, T, state, schema } = setup({ 'visual.eval': 'Đạt', 'pol.eval': 'Không đạt', 'ir.t': '30', 'ti.ir.p.A': '5000' }, { skip: { hv: true } });
  const r = res();
  assert.equal(r.sec.visual.text, 'Đạt');
  assert.equal(r.sec.pol.status, 'fail');
  assert.equal(r.sec.hv.text, 'Không thực hiện');
  const t = T.autoConclusion(r, schema, state);
  assert.match(t, /Hạng mục chưa đạt: 5\. Kiểm tra ký hiệu đầu cực tính/);
});

test('Dòng CSDL: mỗi pha một thiết bị TI, lần thí nghiệm gắn máy pha A, R một chiều quy về 75 °C', () => {
  const { T, state, schema, res } = setup({ 'meta.manuf': 'Hãng X', 'dcr.t': '25', 'ti.dcr.w1s2.B': '1.000', 'tgd.s2.C.tgd': '0.3', 'tgd.s2.C.c': '250', 'ir.t': '30', 'ti.ir.p.A': '5000' });
  const pack = T.toRows.fieldRows(state, res(), schema);
  assert.deepEqual(JSON.parse(JSON.stringify(pack.refs.map(r => [r.serial_no, r.phase, r.class_code]))), [['SN-A1', 'A', 'TI'], ['SN-B1', 'B', 'TI'], ['SN-C1', 'C', 'TI']]);
  assert.equal(pack.mainRef, 'TI|SN-A1');
  const dcr = pack.rows.find(x => x.item === 'TI_DCR');
  assert.equal(dcr.eq, 'TI|SN-B1');
  assert.equal(dcr.config, '1S1-1S2');
  assert.ok(Math.abs(dcr.value_norm - 1.1923) < 1e-4);
  assert.equal(pack.rows.find(x => x.item === 'TI_TGD' && x.param === 'C').config, 'UST');
  assert.equal(pack.rows.find(x => x.item === 'TI_IR').config, 'P-S+E');
  assert.equal(pack.session.template_code, 'TI');
  assert.equal(pack.session.kind, 'SAT');
  state.v['meta.serial'] = '';
  assert.throws(() => T.toRows.fieldRows(state, res(), schema), /số chế tạo pha A/);
});

test('Bộ tiêu chí: ngưỡng TI tách khỏi danh sách và câu kết luận của MBA', () => {
  const { c } = setup();
  const C = c.Criteria;
  assert.ok(C.list().every(x => !x.key.startsWith('TI_')));
  assert.equal(C.list('TI').length, 9);
  C.setOverrides([{ key: 'TI_DCR_DEV', value: 3 }]);
  assert.equal(C.changedText(), '');
  assert.match(C.changedText('TI'), /3 %/);
  assert.equal(C.limits().TI_DCR_DEV, 3);
});

test('Gói đang phát triển (preview): trang chính chưa mở ô TI, không mở được biên bản TI', () => {
  const { c } = setup();
  const E = c.EquipmentTypes;
  assert.equal(E.has('TI'), true);
  assert.equal(E.ready('TI'), false);
  assert.equal(E.ready('MBA'), true);
  const tile = E.catalog().find(t => t.code === 'TI');
  assert.equal(tile.ready, false);
  assert.equal(tile.dev, true);
  assert.equal(E.catalog().filter(t => t.code === 'TI').length, 1);
});

test('Khởi tạo: thông số TI từ CSDL / BBTN cũ; cấu hình cuộn lấy theo BBTN TI gần nhất', () => {
  const { c, T } = setup();
  const S = c.EquipmentSpecs;
  const fills = S.headFrom({ manufacturer: 'Hãng X', rated: { ratio: '600-1200/1', accuracy_class: '0,5-5P20', burden_va: '30-30', voltage: '245' } }, null, {}, null);
  assert.equal(fills['meta.ratio'].value, '600-1200/1');
  assert.equal(fills['meta.class'].src, 'CSDL');
  assert.equal(fills['meta.voltage'].value, '245');
  const cfg = T.normalizeCfg({ cls: { w1: '0,2' } });
  const n = S.cfgFromHist(cfg, { template: 'TI', cores: 5, taps: { w2: '2-4' }, cls: { w1: '0,5', w2: '5P20' }, irSecMin: '50' });
  assert.equal(n, 4);
  assert.equal(cfg.cores, 5);
  assert.equal(cfg.cls.w1, '0,2'); // ô đã nhập giữ nguyên
  assert.equal(cfg.cls.w2, '5P20');
  assert.equal(cfg.irSecMin, '50');
  // BBTN MBA không đổ cấu hình TI
  const mba = T.normalizeCfg({});
  S.cfgFromHist(mba, { template: 'A', taps: ['1', '2'] });
  assert.deepEqual(JSON.parse(JSON.stringify(mba.taps)), {});
});
