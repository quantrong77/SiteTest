// MC: đọc file lưu trữ TM1800 (.arc) và điền bảng thời gian vận hành. File .arc tổng hợp ngay trong test
// (luồng PKWARE DCL chỉ gồm ký tự nguyên văn); số liệu giả, file đo thật không đưa lên repo.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, MC } = require('./harness');

const ctx = () => load(CORE.concat(MC));

// Luồng DCL nhị phân chỉ có ký tự nguyên văn: mỗi byte = bit 0 + 8 bit; kết thúc = bit 1, mã độ dài 519 (7 bit 0, 8 bit 1)
function dcl(text) {
  const bytes = Buffer.from(text, 'latin1');
  const out = [0, 6];
  let acc = 0, n = 0;
  const bit = b => { acc |= b << n; n++; if (n === 8) { out.push(acc); acc = 0; n = 0; } };
  const bits = (v, k) => { for (let i = 0; i < k; i++) bit((v >> i) & 1); };
  bytes.forEach(b => { bit(0); bits(b, 8); });
  bit(1); bits(0, 7); bits(255, 8);
  if (n) out.push(acc);
  return Buffer.from(out);
}
function rec(path, name, text) {
  const data = text == null ? Buffer.alloc(0) : dcl(text);
  const h = Buffer.alloc(112);
  Buffer.from([1, 0, 0, 0, 1, 0]).copy(h, 0);
  h.writeUInt32LE(112 + data.length, 6);
  h.writeUInt32LE(text == null ? 0 : Buffer.byteLength(text, 'latin1'), 10);
  h.write(path, 14, 'latin1');
  h.write(name, 94, 'latin1');
  return Buffer.concat([h, data]);
}
const param = (id, label, value, obj, valid = 1) => `PARAMETER BEGIN \r\n\t\tID = ${id}\r\n\t\tLABEL = "${label}"\r\n\t\tVALUE = "${value}"\r\n\t\tUNIT = "ms"\r\n\t\tVALID = ${valid}\r\n\t\tOBJECTID = "${obj}"\r\nPARAMETER END \r\n`;
const pfile = (ps, time) => `\r\nPARAMETER_SECTION BEGIN \r\n${ps.join('')}PARAMETER_SECTION END \r\nRECORDING BEGIN\r\nRECORDING_TIME = "${time}"\r\nRECORDING END\r\n`;
const testId = (id, desc, d, m, y) => `\r\nID_SECTION BEGIN\r\nID = "${id}"\r\nDESCRIPTION = "${desc}"\r\nOPERATOR = "To TN"\r\nYEAR = "${y}"\r\nMONTH = "${m}"\r\nDAY = "${d}"\r\nTIME = "08:00:00"\r\nID_SECTION END\r\n`;
const spc = (breaks, res = 0) => `\r\nSPC BEGIN\r\n\tNR_OF_POLES = 3\r\n\tNR_OF_BREAKS = ${breaks}\r\n\tNR_OF_RESISTORS = ${res}\r\n\tNR_OF_OP_MECHS = 3\r\nSPC END\r\n`;
const per = fn => ['A', 'B', 'C'].flatMap((ph, i) => fn(ph, i));

// Lần thử 1: MC 2 chỗ cắt, 2 cuộn cắt, có PIR; lần thử 2: 1 pha (chỉ kênh A)
function archive() {
  const T = 'test\\1\\test\\', U = 'test\\2\\test\\';
  const close = (base, time) => pfile(per((ph, i) => [1, 2].flatMap(b => [param(1, `Close time ${ph} 0${b}M `, (base + i + b / 10).toFixed(3), `C${ph} 0${b}M`),
    param(1, `Close time ${ph} 0${b}R `, (base - 8 + i).toFixed(3), `C${ph} 0${b}R`)]))
    .concat(per(ph => [param(406, `Cls Coil R ${ph}CCIR1`, '150.5', `O${ph}CCIR1`)]), [param(404, 'C contr. V  CCMD1', '     220.4', 'O CCMD1')]), time);
  // thời gian cắt của tiếp điểm điện trở (…R) có trong file nhưng không phải cột PIR — app phải bỏ
  const open = (coil, base, time) => pfile(per((ph, i) => [1, 2].flatMap(b => [param(4, `Open time  ${ph} 0${b}M `, (base + i + b / 10).toFixed(3), `C${ph} 0${b}M`),
    param(4, `Open time  ${ph} 0${b}R `, '77.000', `C${ph} 0${b}R`)]))
    .concat(per(ph => [param(54, `Pk current ${ph}TCIR${coil}`, '1.5', `O${ph}TCIR${coil}`), param(407, `Opn Coil R ${ph}TCIR${coil}`, String(140 + coil), `O${ph}TCIR${coil}`)])), time);
  const buf = Buffer.concat([
    Buffer.from('header junk'),
    rec('', 'breaker.id', '\r\nID_SECTION BEGIN\r\n\tSTATION = "TRAM X"\r\nID_SECTION END\r\n'),
    rec(T, 'CLOSE.P01', close(160, '09:00:00')), // lần đầu hỏng (điện áp thấp)
    rec(T, 'CLOSE.P02', close(60, '09:10:00')),
    rec(T, 'CLOSE.X01', 'sóng không đọc'),
    rec(T, 'OPEN.P01', open(1, 20, '09:01:00')),
    rec(T, 'OPEN.P02', open(2, 22, '09:02:00')),
    rec(T, 'CLS-OPN.P01', pfile(per((ph, i) => [param(8, `CO time    ${ph}     `, (40 + i).toFixed(3), `C${ph}`)]), '09:03:00')),
    rec(T, 'O-C-O.P01', pfile(per((ph, i) => [1, 2].flatMap(b => [param(92, `OC time    ${ph} 0${b}M `, (300 + i).toFixed(3), `C${ph} 0${b}M`),
      param(100, `CO time    ${ph} 0${b}M `, '99.000', `C${ph} 0${b}M`)])), '09:04:00')),
    rec(T, 'OPN-CLS.P01', pfile(per(ph => [param(65, `OC time    ${ph}     `, '-- -- --', `C${ph}`, 0)]), '09:05:00')),
    rec(T, 'NOTEBOOK.TXT', null),
    rec('test\\1\\', 'test.id', testId('MC 271', 'Dinh ky', '5', '3', '2026')),
    rec('test\\1\\', 'breaker.spc', spc(2, 1)),
    rec('TEST\\1\\', 'BREAKER.ID', '\r\nID_SECTION BEGIN\r\n  COMPARTMENT = "E07 " \r\n  BREAKER = "SN 1234 " \r\nID_SECTION END\r\n'),
    rec(U, 'CLOSE.P01', pfile([param(1, 'Close time A 01M ', '30.050', 'CA 01M'), param(406, 'Cls Coil R  CCIR1', '215.5', 'O CCIR1')], '10:00:00')),
    rec(U, 'OPEN.P01', pfile([param(4, 'Open time  A 01M ', '25.100', 'CA 01M'), param(407, 'Opn Coil R  TCIR1', '223.0', 'O TCIR1')], '10:01:00')),
    rec(U, 'O-C-O.P01', pfile([param(92, 'OC time    A 01M ', '-- -- --', 'CA 01M', 0)], '10:02:00')),
    rec(U, 'OPN-CLS.P01', pfile([param(65, 'OC time    A     ', '283.700', 'CA')], '10:03:00')),
    rec('test\\2\\', 'test.id', testId('MC 272', 'Sau lap dat', '6', '3', '2026')),
    rec('test\\2\\', 'breaker.spc', spc(1)),
    // lần thử 3: máy cắt 2 cuộn cắt, cả hai lần đo cắt đều qua kênh TCIR1 (TM1800 không phân biệt cuộn)
    rec('test\\3\\test\\', 'OPEN.P01', open(1, 30, '11:00:00')),
    rec('test\\3\\test\\', 'OPEN.P02', pfile([param(4, 'Open time  A 01M ', '-- -- --', 'CA 01M', 0)], '11:01:00')),
    rec('test\\3\\test\\', 'OPEN.P03', open(1, 33, '11:02:00')),
    rec('test\\3\\', 'test.id', testId('MC 273', 'Dinh ky', '7', '3', '2026')),
    rec('test\\', 'EMPTY_DIR', null),
  ]);
  return new Uint8Array(buf);
}

test('TM1800: đọc file .arc — trạm, lần thử, thao tác, tham số', () => {
  const C = ctx();
  const a = C.Tm1800.parse(archive(), 'x.arc');
  assert.deepEqual([...a.warnings], []);
  assert.equal(a.station, 'TRAM X');
  assert.equal(a.tests.length, 3);
  const [t1, t2] = a.tests;
  assert.equal(t1.id, 'MC 271');
  assert.equal(t1.date, '05/03/2026');
  assert.equal(t1.operator, 'To TN');
  assert.equal(t1.spc.breaks, 2);
  assert.deepEqual([...t1.recs.map(r => `${r.op}${r.n}`)], ['C1', 'C2', 'O1', 'O2', 'CO1', 'OC1', 'OCO1']);
  assert.equal(t1.recs[1].at, '09:10:00');
  const p = t1.recs[1].params.find(x => x.label === 'Close time B 02M');
  assert.equal(p.value, 61.2);
  assert.equal(t1.serial, 'SN 1234');
  assert.equal(t1.bay, 'E07');
  assert.equal(t2.id, 'MC 272');
  assert.throws(() => C.Tm1800.parse(new Uint8Array(200), 'y.arc'), /không phải file lưu trữ TM1800/);
});

test('TM1800: điền 2 chỗ cắt, 2 cuộn cắt, PIR; mặc định lần ghi cuối; mở thêm cấu hình', () => {
  const C = ctx();
  const M = C.McImportTm1800;
  const t = C.Tm1800.parse(archive(), 'x.arc').tests[0];
  const picks = M.defaults(t);
  assert.equal(picks.C, 1, 'lần ghi đóng cuối');
  assert.equal(picks.OC, -1, 'lần ghi O–C không có số hợp lệ');
  const res = M.writes(t, picks, { breaks: '1', trips: '1', drives: '3' }, { 'meta.date': '' }, {});
  assert.deepEqual({ ...res.cfg }, { breaks: '2', trips: '2', pir: '1' });
  const w = res.writes;
  assert.equal(w['mc.t.A1.c'], '60.1');
  assert.equal(w['mc.t.C2.c'], '62.2');
  assert.equal(w['mc.t.B2.pir'], '53.0');
  assert.equal(w['mc.t.A1.o1'], '20.1');
  assert.equal(w['mc.t.B2.o2'], '23.2');
  assert.ok(!Object.values(w).includes('77.0'), 'thời gian cắt tiếp điểm điện trở không ghi vào cột PIR');
  // CO chỉ có theo pha → ghi cho mọi chỗ cắt, có ghi chú; O–C–O cho thời gian ngừng, không đè CO của lần ghi C–O
  assert.equal(w['mc.t.C1.co'], '42.0');
  assert.equal(w['mc.t.C2.co'], '42.0');
  assert.equal(w['mc.t.B2.dead'], '301.0');
  assert.ok(res.skipped.some(s => /theo pha/.test(s)));
  assert.equal(w['meta.date'], '05/03/2026');
  assert.ok(!Object.keys(w).some(k => k.startsWith('mc.coil.')), 'R cuộn dây mặc định không ghi');
  assert.ok(!Object.keys(w).some(k => /\.rc$/.test(k)), 'TM1800 không đo R tiếp xúc');
  // mọi ô ghi đều có trong biểu mẫu sau khi mở cấu hình
  const keys = new Set();
  C.McSchema.build({ breaks: '2', trips: '2', pir: '1', drives: '3' }).sections.forEach(s => (s.grids || []).forEach(g => g.rows.forEach(r => g.cols.forEach(c => keys.add(`${g.id}.${r.k}.${c.k}`)))));
  Object.keys(w).filter(k => k.startsWith('mc.')).forEach(k => assert.ok(keys.has(k), k));
  // bỏ lần ghi C–O → CO lấy từ O–C–O; ngày đã có thì không đè
  const r2 = M.writes(t, { ...picks, CO: -1 }, { breaks: '2', trips: '2', pir: '1', drives: '3' }, { 'meta.date': '01/01/2026' }, { coilR: true });
  assert.equal(r2.writes['mc.t.A2.co'], '99.0');
  assert.equal(r2.writes['meta.date'], undefined);
  assert.equal(r2.writes['mc.coil.close.B'], '150.5');
  assert.equal(r2.writes['mc.coil.trip2.C'], '142.0');
});

test('TM1800: lần thử 1 pha ghi vào pha chọn; O–C thay O–C–O hỏng; đoán lần thử theo vị trí', () => {
  const C = ctx();
  const M = C.McImportTm1800;
  const a = C.Tm1800.parse(archive(), 'x.arc');
  const t = a.tests[1];
  assert.deepEqual([...M.channels(t)], ['A']);
  const res = M.writes(t, M.defaults(t), { breaks: '1', trips: '2', drives: '1' }, {}, { phaseMap: { A: 'C' }, coilR: true });
  assert.equal(res.writes['mc.t.C1.c'], '30.05');
  assert.equal(res.writes['mc.t.C1.o1'], '25.1');
  assert.equal(res.writes['mc.t.C1.dead'], '283.7');
  assert.equal(res.writes['mc.t.A1.c'], undefined);
  assert.equal(res.writes['mc.coil.close.ABC'], '215.5', '1 bộ truyền động → cột chung');
  assert.equal(M.guessTest(a.tests, { 'meta.site': 'Ngăn MC-272' }), 1);
  assert.equal(M.guessTest(a.tests, { 'meta.site': 'khác' }), 2, 'không khớp → lần thử cuối có số liệu');
  assert.equal(M.guessTest(a.tests, { 'meta.site': 'MC271' }), 0);
  assert.equal(M.guessTest(a.tests, { 'meta.serial': 'SN1234', 'meta.site': 'MC 272' }), 0, 'số chế tạo ưu tiên hơn tên');
  assert.equal(M.guessTest(a.tests, { 'meta.site': 'Ngăn E07' }), 0, 'theo ngăn');
});

test('TM1800: 2 cuộn cắt cùng kênh TCIR1 — cuộn 1 lần ghi đầu, cuộn 2 lần ghi cuối; 1 cuộn — lần ghi cuối', () => {
  const C = ctx();
  const M = C.McImportTm1800;
  const t = C.Tm1800.parse(archive(), 'x.arc').tests[2];
  assert.equal(M.groups(t, 1).O2, undefined);
  assert.deepEqual([...M.groups(t, 2).O2], [0, 1, 2], 'cuộn 2 chọn trong cùng danh sách lần ghi cắt');
  assert.ok(M.sharedTrip(t, 2));
  const p1 = M.defaults(t, 1);
  assert.equal(p1.O1, 2);
  assert.equal(p1.O2, undefined);
  const p2 = M.defaults(t, 2);
  assert.equal(p2.O1, 0, 'cuộn 1: lần ghi hợp lệ đầu');
  assert.equal(p2.O2, 2, 'cuộn 2: lần ghi hợp lệ cuối (bỏ lần ghi hỏng)');
  const res = M.writes(t, p2, { breaks: '2', trips: '2', drives: '3' }, {}, { coilR: true });
  assert.equal(res.writes['mc.t.A1.o1'], '30.1');
  assert.equal(res.writes['mc.t.C2.o2'], '35.2');
  assert.equal(res.writes['mc.coil.trip1.A'], '141.0');
  assert.equal(res.writes['mc.coil.trip2.A'], '141.0', 'R cuộn của lần ghi cuộn 2 ghi vào cuộn 2');
  assert.deepEqual({ ...res.cfg }, {});
  const same = M.writes(t, { O1: 2, O2: 2 }, { breaks: '2', trips: '2', drives: '3' }, {}, {});
  assert.ok(same.skipped.some(s => /cùng một lần ghi/.test(s)));
});
