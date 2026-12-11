// Khởi tạo BBTN theo danh mục: tổ 3 máy 1 pha / máy đơn trong ngăn; thông số kỹ thuật theo thứ tự CSDL → test report → nhập tay.
// Số liệu giả.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');

const ctx = load(CORE.concat(['js/domain/equipment-specs.js']));
const ES = ctx.EquipmentSpecs;
const J = x => JSON.parse(JSON.stringify(x));

const eqs = [
  { id: 'a', bay_id: 'b1', class_code: 'MBA', phase: 'A', serial_no: 'SN-A', name: 'AT1 pha A' },
  { id: 'b', bay_id: 'b1', class_code: 'MBA', phase: 'B', serial_no: 'SN-B' },
  { id: 'c', bay_id: 'b1', class_code: 'MBA', phase: 'C', serial_no: 'SN-C' },
  { id: 'a1', bay_id: 'b1', class_code: 'SU', parent_id: 'a', serial_no: 'BU-1' },
  { id: 's', bay_id: 'b1', class_code: 'MBA', serial_no: 'SN-DP', name: 'Máy dự phòng' },
  { id: 't', bay_id: 'b2', class_code: 'MBA', serial_no: 'SN-T', phase: '' },
];

test('ngăn: tổ 3 máy 1 pha rời (A/B/C), máy đơn, ngăn trống; bỏ thành phần (sứ)', () => {
  const r = J(ES.bayUnits(eqs, 'b1', 'MBA'));
  assert.deepEqual(Object.keys(r.bank).sort(), ['A', 'B', 'C']);
  assert.equal(r.bank.B.serial_no, 'SN-B');
  assert.deepEqual(r.singles.map(e => e.serial_no), ['SN-DP']);
  const r2 = J(ES.bayUnits(eqs, 'b2', 'MBA'));
  assert.equal(r2.bank, null);
  assert.deepEqual(r2.singles.map(e => e.serial_no), ['SN-T']);
  assert.deepEqual(J(ES.bayUnits(eqs, 'khong-co', 'MBA')), { bank: null, banks: [], singles: [], cands: { A: [], B: [], C: [] } });
  // chỉ một máy có pha → không phải tổ
  assert.equal(ES.bayUnits([{ id: 'x', bay_id: 'b3', class_code: 'MBA', phase: 'A', serial_no: 'X' }], 'b3', 'MBA').bank, null);
});

test('thông số: CSDL ưu tiên, test report bù ô thiếu, nối HV/MV/LV', () => {
  const eq = { name: 'AT1 pha A', manufacturer: 'Hãng CSDL', model: '', year_made: 2020, rated: { power_mva: '100/100/30', voltage: '' } };
  const fx = { manufacturer: 'Hãng TR', type: 'KIEU-TR', power: { HV: '90' }, voltage: { HV: '220', MV: '115', LV: '23' }, current: { HV: '262', LV: '' }, vector: 'YNa0d11' };
  const f = J(ES.headFrom(eq, fx, { substation: 'Trạm Thử', bay: 'AT1' }));
  assert.deepEqual(f['meta.project'], { value: 'Trạm Thử', src: 'CSDL' });
  assert.deepEqual(f['meta.site'], { value: 'AT1 pha A', src: 'CSDL' });
  assert.deepEqual(f['meta.manuf'], { value: 'Hãng CSDL', src: 'CSDL' });
  assert.deepEqual(f['meta.type'], { value: 'KIEU-TR', src: 'Test report' }, 'CSDL trống → test report');
  assert.deepEqual(f['meta.year'], { value: '2020', src: 'CSDL' });
  assert.deepEqual(f['meta.power'], { value: '100/100/30', src: 'CSDL' });
  assert.deepEqual(f['meta.voltage'], { value: '220/115/23', src: 'Test report' });
  assert.deepEqual(f['meta.current'], { value: '262', src: 'Test report' });
  assert.deepEqual(f['meta.vector'], { value: 'YNa0d11', src: 'Test report' });
  // thiết bị mới, không có test report → chỉ trạm / ngăn
  assert.deepEqual(Object.keys(J(ES.headFrom(null, null, { substation: 'T', bay: 'N' }))), ['meta.project', 'meta.site']);
});

test('chỉ ghi ô trống hoặc còn giá trị mặc định của template; không đè ô người dùng đã nhập', () => {
  const fills = { 'meta.manuf': { value: 'H1', src: 'CSDL' }, 'meta.type': { value: 'K1', src: 'CSDL' }, 'meta.year': { value: '2020', src: 'CSDL' }, 'meta.power': { value: '100', src: 'CSDL' } };
  const v = { 'meta.manuf': 'Hãng mẫu', 'meta.type': 'Người dùng gõ', 'meta.year': '', 'meta.power': '100' };
  const plan = J(ES.fillPlan(v, fills, { 'meta.manuf': 'Hãng mẫu', 'meta.type': 'Kiểu mẫu' }));
  assert.deepEqual(Object.keys(plan).sort(), ['meta.manuf', 'meta.year']);
});

test('ô thông số không có nguồn nào mà còn giá trị mẫu của template → cần xóa để nhập tay', () => {
  const tpl = { 'meta.voltage': 'Điện áp mẫu', 'meta.current': 'Dòng mẫu', 'meta.vector': '', 'meta.serial': 'SN mẫu' };
  const v = { 'meta.voltage': 'Điện áp mẫu', 'meta.current': 'Người dùng gõ', 'meta.vector': '', 'meta.serial': 'SN mẫu' };
  const fills = { 'meta.power': { value: '100', src: 'CSDL' } };
  assert.deepEqual(J(ES.staleKeys(v, fills, tpl)), ['meta.voltage'], 'giữ ô người dùng đã nhập, ô trống; không đụng số chế tạo');
});

test('tổ máy khai trong CSDL (equipment_groups) được ưu tiên; máy thanh lý không tính', () => {
  const list = [
    { id: 'a', bay_id: 'b1', class_code: 'MBA', phase: 'A', serial_no: 'SN-A' },
    { id: 'b', bay_id: 'b1', class_code: 'MBA', phase: 'B', serial_no: 'SN-B' },
    { id: 'b2', bay_id: 'b1', class_code: 'MBA', phase: 'B', serial_no: 'SN-B-DP', name: 'Máy dự phòng' },
    { id: 'c', bay_id: 'b1', class_code: 'MBA', phase: 'C', serial_no: 'SN-C' },
    { id: 'x', bay_id: 'b1', class_code: 'MBA', serial_no: 'SN-OLD', status: 'retired' },
  ];
  const groups = [{ id: 'g1', bay_id: 'b1', class_code: 'MBA', name: 'Tổ MBA AT1', eq_a: 'a', eq_b: 'b2', eq_c: 'c' }];
  const r = J(ES.bayUnits(list, 'b1', 'MBA', groups));
  assert.equal(r.bank.B.serial_no, 'SN-B-DP', 'pha B theo tổ máy (máy dự phòng đã thay)');
  assert.deepEqual(r.bank.group, { id: 'g1', name: 'Tổ MBA AT1' });
  assert.deepEqual(r.singles.map(e => e.serial_no), ['SN-B'], 'máy cũ pha B là máy đơn; máy thanh lý không hiện');
  assert.equal(J(ES.bayUnits(list, 'b1', 'MBA')).bank.B.serial_no, 'SN-B', 'không có tổ trong CSDL: suy theo pha như cũ');
});

test('nguồn thông số: BBTN lịch sử bù ô CSDL / test report không có; điện áp, dòng: test report đủ cuộn trước CSDL', () => {
  const eq = { name: 'AT1 pha A', manufacturer: 'Hãng CSDL', rated: { voltage: '220', current_a: '' } };
  const hist = { date: '2023-05-10', v: { 'meta.type': 'KIEU-BBTN', 'meta.voltage': '220/115/23', 'meta.current': '262/500/1500', 'meta.manuf': 'Hãng BBTN' } };
  const f = J(ES.headFrom(eq, null, { substation: 'Trạm Thử' }, hist));
  assert.deepEqual(f['meta.manuf'], { value: 'Hãng CSDL', src: 'CSDL' }, 'CSDL trước BBTN');
  assert.deepEqual(f['meta.type'], { value: 'KIEU-BBTN', src: 'BBTN 10/05/2023' });
  assert.deepEqual(f['meta.voltage'], { value: '220/115/23', src: 'BBTN 10/05/2023' }, 'BBTN đủ cuộn trước CSDL chỉ có cuộn cao áp');
  assert.deepEqual(f['meta.current'], { value: '262/500/1500', src: 'BBTN 10/05/2023' });
  const g = J(ES.headFrom(eq, { voltage: { HV: '225', MV: '115', LV: '23' } }, {}, hist));
  assert.deepEqual(g['meta.voltage'], { value: '225/115/23', src: 'Test report' }, 'test report trước BBTN');
  assert.deepEqual(J(ES.headFrom(eq, null, {}, null))['meta.voltage'], { value: '220', src: 'CSDL' });
});

test('mẫu chung 3 pha: sứ xuyên từng máy A, B, C từ CSDL và BBTN cũ theo pha → đúng cột pha của máy', () => {
  const F = require('./mba-fixture');
  const schema = ctx.Schema.build(Object.assign(F.defaultCfg(ctx.Schema), { template: '3P' }));
  const histB = { date: '2023-05-01', cfg: { template: 'B' }, v: {
    'b.hv.meas.serial.B': 'HV-B', 'b.hv.meas.type.B': 'GOE-B', 'b.mv.meas.serial.B': 'MV-B', 'b.mv.meas.serial.N': 'N-B',
    'b.lv.meas.serial.a': 'LV31-B', 'b.lv.meas.serial.b': 'LV32-B', 'b.hv.meas.serial.A': 'KHONG-LAY' } };
  const hist3P = { date: '2024-01-01', cfg: { template: '3P' }, v: { 'b.hv.meas.serial.A': 'HV-A3P', 'b.hv.meas.serial.B': 'KHONG-LAY', 'b.lv2.meas.serial.a': 'LV32-A' } };
  const kidsC = [{ class_code: 'SU', position: '1.1', serial_no: 'HV-C-DB', model: 'GOE-C' }, { class_code: 'SU', position: '2', serial_no: 'N-C-DB' },
    { class_code: 'SU', position: '3.2', serial_no: 'LV32-C-DB' }];
  const out = J(ES.bankBushingFrom([{ phase: 'A', hist: hist3P }, { phase: 'B', hist: histB }, { phase: 'C', kids: kidsC, hist: histB }], schema));
  const v = k => out[k] && out[k].value;
  assert.equal(v('b.hv.meas.serial.A'), 'HV-A3P');
  assert.equal(v('b.lv2.meas.serial.a'), 'LV32-A');
  assert.equal(v('b.hv.meas.serial.B'), 'HV-B'); assert.equal(v('b.hv.meas.type.B'), 'GOE-B');
  assert.equal(v('b.mv.meas.serial.B'), 'MV-B'); assert.equal(v('b.n.meas.serial.B'), 'N-B');
  assert.equal(v('b.lv.meas.serial.b'), 'LV31-B'); assert.equal(v('b.lv2.meas.serial.b'), 'LV32-B');
  // CSDL trước BBTN cũ; BBTN của máy B không ghi đè cột máy C bằng số máy B
  assert.equal(v('b.hv.meas.serial.C'), 'HV-C-DB'); assert.equal(out['b.hv.meas.serial.C'].src, 'CSDL');
  assert.equal(v('b.n.meas.serial.C'), 'N-C-DB'); assert.equal(v('b.lv2.meas.serial.c'), 'LV32-C-DB');
  assert.equal(out['b.hv.meas.serial.B'].src, 'BBTN 01/05/2023');
  // không phải bảng sứ mẫu 3 pha → không điền
  assert.deepEqual(J(ES.bankBushingFrom([{ phase: 'B', hist: histB }], ctx.Schema.build(F.defaultCfg(ctx.Schema)))), {});
});

test('nhãn cột sứ của BBTN theo pha không chép sang mẫu 3 pha', () => {
  const cfg = { template: '3P', hdr: {} };
  ES.cfgFromHist(cfg, { template: 'A', hdr: { 'b.lv.meas.a': '3.1', 'bct.hv.x': 'BCT1' } });
  assert.equal(cfg.hdr['b.lv.meas.a'], undefined);
  assert.equal(cfg.hdr['bct.hv.x'], 'BCT1');
  const cfg1 = { template: 'B', hdr: {} };
  ES.cfgFromHist(cfg1, { template: 'A', hdr: { 'b.lv.meas.a': '3.1' } });
  assert.equal(cfg1.hdr['b.lv.meas.a'], '3.1');
});

test('ngăn có hai bộ máy A/B/C (không khai báo tổ): chọn máy từng pha cho tổ', () => {
  const two = [
    { id: 'a1', bay_id: 'b9', class_code: 'MBA', phase: 'A', serial_no: 'X-A1' },
    { id: 'b1', bay_id: 'b9', class_code: 'MBA', phase: 'B', serial_no: 'X-B1' },
    { id: 'c1', bay_id: 'b9', class_code: 'MBA', phase: 'C', serial_no: 'X-C1' },
    { id: 'a2', bay_id: 'b9', class_code: 'MBA', phase: 'A', serial_no: 'Y-A2' },
    { id: 'b2', bay_id: 'b9', class_code: 'MBA', phase: 'B', serial_no: 'Y-B2' },
    { id: 'c2', bay_id: 'b9', class_code: 'MBA', phase: 'C', serial_no: 'Y-C2' },
  ];
  const u = ES.bayUnits(two, 'b9', 'MBA');
  assert.deepEqual(['A', 'B', 'C'].map(p => u.cands[p].map(e => e.id)), [['a1', 'a2'], ['b1', 'b2'], ['c1', 'c2']]);
  assert.equal(u.singles.length, 3);
  // hai bộ, ghép theo thứ tự số chế tạo: mỗi bộ một tổ
  assert.deepEqual(J(u.banks.map(k => ['A', 'B', 'C'].map(p => k[p].id).join())), ['a1,b1,c1', 'a2,b2,c2']);
  // số máy mỗi pha không đều → chỉ một tổ mặc định
  assert.equal(ES.bayUnits(two.slice(0, 5), 'b9', 'MBA').banks.length, 1);
  const bank = ES.pickBank(u, { A: 'a2', B: 'b2', C: 'c2' });
  assert.deepEqual(['A', 'B', 'C'].map(p => bank[p].serial_no), ['Y-A2', 'Y-B2', 'Y-C2']);
  // id không thuộc pha đó → giữ máy mặc định
  assert.equal(ES.pickBank(u, { A: 'b2' }).A.id, 'a1');
  assert.equal(ES.pickBank({ bank: null }, {}), null);
});
