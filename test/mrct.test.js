// Bộ đọc Megger MRCT: file .pdbxml của PowerDB và chữ của báo cáo PDF "CT TEST REPORT".
// Dữ liệu tổng hợp theo đúng cấu trúc file thật (file thật không đưa lên repo).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE } = require('./harness');

const ctx = load(CORE);
const M = ctx.Mrct;
const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);
const near = (a, b, eps = 1e-3) => assert.ok(Math.abs(a - b) <= eps, `${a} ≠ ${b}`);

// ---------------------------------------------------------------- .pdbxml tổng hợp
function cstr(s) {
  const b = Buffer.alloc(4 + 2 * s.length);
  b[0] = 0xff; b[1] = 0xfe; b[2] = 0xff; b[3] = s.length;
  for (let k = 0; k < s.length; k++) b.writeUInt16LE(s.charCodeAt(k), 4 + 2 * k);
  return b;
}
function farr(a, cap = 100) {
  const b = Buffer.alloc(8 + 4 * a.length);
  b.writeInt32LE(cap, 0); b.writeInt32LE(a.length, 4);
  a.forEach((x, k) => b.writeFloatLE(x, 8 + 4 * k));
  return b;
}
function satChart(curves) {
  const parts = [Buffer.from([1, 0, 0, 0])];
  curves.forEach(c => parts.push(cstr(c.tap), farr(c.I), farr(c.V), farr(c.I.map(() => 60))));
  parts.push(cstr(''), farr([], 0), farr([], 0), farr([], 0)); // mục rỗng như file thật
  parts.push(Buffer.from([100, 0, 0, 0, 1, 0, 0, 0])); // phần đuôi
  return Buffer.concat(parts).toString('base64');
}
// đường từ hóa: I tăng chậm rồi nhanh sau khuỷu ~ 400 V
const V = [], I = [];
for (let u = 10; u <= 600; u += 10) { V.push(u); I.push(u < 400 ? u * 1e-4 : 0.04 * Math.pow(u / 400, 8)); }

function pdbxml() {
  const tag = (n, t, v) => `<tag name="${n}" type="${t}">${v}</tag>`;
  const arr = (n, items) => `<array name="${n}">${Object.entries(items).map(([i, v]) => `<arrayitem index="${i}" type="string">${v}</arrayitem>`).join('')}</array>`;
  return `<?xml version="1.0" encoding="UTF-8" ?><powerdb.testdata version="1.0"><form name="ITMS"><test><data>
    ${tag('eqptinventorynumber', 'string', 'Megger MRCT 0000')}${tag('testdate', 'string', '01/02/2026')}
    ${tag('ct1__cttested', 'integer', '1')}${tag('ct1__np_ctname', 'string', 'X')}${tag('ct1__np_ctlbl', 'string', '1S')}${tag('ct1__seccurrent', 'float', '1')}
    ${arr('ct1__np_ratio_prim', { 1: '150', 2: '300' })}${arr('ct1__tap_name', { 1: '1S1-1S2', 2: '1S1-1S3' })}
    ${arr('ct1__tap_kneev', { 2: '398.5' })}${arr('ct1__tap_kneec', { 2: '3.9E-02' })}
    ${arr('ct1__wind_tap_name', { 1: '1S1-1S3' })}${arr('ct1__wind_res', { 1: '5.281056' })}
    ${tag('ct1__satchartdata', 'string', satChart([{ tap: '1S1-1S3', I, V }]))}
    ${tag('ct2__cttested', 'integer', '1')}${tag('ct2__np_ctname', 'string', 'X')}${tag('ct2__np_ctlbl', 'string', '2S')}
    ${arr('ct2__wind_tap_name', { 1: '2S1-2S2' })}${arr('ct2__wind_res', { 1: '0.3285972' })}
    ${tag('ct3__cttested', 'integer', '0')}${tag('ct3__np_ctname', 'string', 'X')}
    ${tag('ct7__cttested', 'integer', '1')}${tag('ct7__np_ctname', 'string', 'XN')}${tag('ct7__np_ctlbl', 'string', '1S')}
    ${arr('ct7__wind_tap_name', { 1: '1S1-1S3' })}${arr('ct7__wind_res', { 1: '3.79' })}
  </data></test></form></powerdb.testdata>`;
}

test('ký hiệu đầu ra, số, tỷ số, góc pha', () => {
  assert.equal(M.parseTap('1.1-1.3').name, '1S1-1S3');
  assert.equal(M.parseTap('2S1-2S4').b, 4);
  assert.equal(M.parseTap('1.1-2.3'), null);
  assert.equal(M.num('1,082.9'), 1082.9);
  assert.equal(M.num('9.149394E-02'), 0.09149394);
  assert.ok(Number.isNaN(M.num('Correct')));
  near(M.ratioOf('2996.82:3').k, 998.94);
  assert.equal(M.phaseOf("0�2'").text, "0°2'");
  assert.equal(M.phaseOf("-0°15'").minutes, -15);
});

test('.pdbxml: CT/lõi, điện trở, điểm khuỷu, đường từ hóa', () => {
  const r = M.parsePdbxml(pdbxml(), 'mau.pdbxml');
  assert.equal(r.kind, 'pdbxml');
  assert.equal(r.hasRatio, false);
  assert.equal(r.date, '01/02/2026');
  same(r.cts.map(c => c.name), ['X', 'XN']);
  const [c1, c2] = r.cts[0].cores;
  assert.equal(c1.code, 1); assert.equal(c2.code, 2);
  assert.equal(c1.rating, '150-300/1 A');
  const t13 = c1.taps.find(t => t.name === '1S1-1S3');
  near(t13.r, 5.281056, 1e-9);
  same(t13.knee, { v: 398.5, i: 0.039 });
  assert.equal(c1.curves[0].tap, '1S1-1S3');
  assert.equal(c1.curves[0].points.length, V.length);
  near(c1.curves[0].points[5].v, 60, 1e-4);
  near(c2.taps[0].r, 0.3285972, 1e-9);
  const ex = M.excitation(c1);
  assert.equal(ex.name, '1S1-1S3');
  assert.equal(ex.status, 'cpc'); // khuỷu do máy tính
  near(ex.picks[3].v, 398.5); near(ex.picks[1].v, 199.25);
  assert.match(ex.how, /MRCT/);
  // người dùng chọn đầu phân dòng khác để lấy đặc tính từ hóa
  const two = Object.assign({}, c1, { curves: c1.curves.concat([{ tap: '1S1-1S2', points: c1.curves[0].points.map(p => ({ v: p.v / 2, i: p.i })) }]) });
  assert.equal(M.excitation(two).name, '1S1-1S3', 'mặc định: đầu có khuỷu');
  assert.equal(M.excitation(two, '1S1-1S2').name, '1S1-1S2');
  assert.equal(M.excitation(two, 'KHONG-CO').name, '1S1-1S3', 'tên không có → tự chọn');
  assert.throws(() => M.parsePdbxml('<x/>', 'a.pdbxml'), /PowerDB/);
});

// ---------------------------------------------------------------- PDF tổng hợp (chữ + tọa độ như pdf.js)
function pdfPage() {
  const it = [];
  const row = (y, cells) => cells.forEach(([x, s]) => it.push({ str: s, x, y, w: s.length * 4 }));
  row(759, [[230, 'CT TEST REPORT']]);
  row(709, [[351, 'DATE'], [375, '31/12/2025'], [452, 'PAGE'], [513, '1']]);
  row(617, [[70, 'CT: 9.9.B1'], [155, 'Core1'], [227, 'NAMEPLATE DATA']]);
  row(590, [[48, 'ASSET ID'], [199, 'ACCURACY CLASS'], [336, 'Protection'], [398, 'SATURATION STD'], [469, 'ANSI 45']]);
  row(554, [[405, 'Phase '], [489, 'Resist. ']]);
  row(549, [[29, 'Tap'], [446, 'Polarity']]);
  row(547, [[408, 'Dev.'], [489, '(Ohms)']]);
  row(542, [[57, ' Nameplate'], [104, 'Measured'], [150, '% Error'], [188, 'Test V (V)'], [232, 'Test I (A)'], [273, 'Prim V (V)'], [321, 'Volt.(V)'], [364, 'Cur.(A)']]);
  row(529, [[24, '1.1-1.2'], [64, '1600:1'], [104, '1598.14:1'], [152, '-0.116'], [193, '32.335'], [236, '0.0012'], [279, '0.0202'], [322, '190.73'], [364, '0.0032'], [409, "0�2'"], [447, 'Correct'], [490, '10.950']]);
  // hàng thiếu điểm khuỷu (ô trống) — các cột sau vẫn đúng chỗ
  row(516, [[24, '1.1-1.3'], [64, '2000:1'], [104, '1997.77:1'], [152, '-0.112'], [193, '40.421'], [236, '0.0009'], [279, '0.0202'], [409, "0�2'"], [447, 'Reversed'], [490, '13.833']]);
  row(502, [[24, '1.2-1.3'], [66, '400:1'], [104, '399.628:1'], [152, '-0.093'], [193, '8.0859'], [236, '0.0047'], [279, '0.0202'], [322, '1,047.8'], [364, '0.0131'], [409, "0�2'"], [447, 'Correct'], [492, '2.883']]);
  row(199, [[25, '#'], [46, 'Voltage/Current'], [118, '1.1-1.2'], [163, '1.1-1.3']]);
  let y = 189;
  [[10, 12, 0.0001, 0.0001], [100, 120, 0.001, 0.0008], [200, 240, 0.003, 0.002], [250, 300, 0.02, 0.01]].forEach(([v1, v2, i1, i2], k) => {
    row(y, [[52, 'VOLTAGE (volts)'], [122, String(v1)]].concat(k === 3 ? [] : [[167, String(v2)]])); // điểm cuối cột 2 trống
    row(y - 5, [[25, String(k + 1)]]);
    row(y - 7, [[51, 'CURRENT (amps)'], [122, String(i1)]].concat(k === 3 ? [] : [[167, String(i2)]]));
    y -= 14;
  });
  row(59, [[20, 'TEST EQUIPMENT USED:'], [106, 'Megger MRCT 0000'], [334, 'TESTED BY:']]);
  return it;
}

test('PDF: bảng tỷ số theo cột, ô trống, đặc tính từ hóa', () => {
  const r = M.parsePdfItems([pdfPage()], 'bao-cao.pdf');
  assert.equal(r.kind, 'pdf');
  assert.equal(r.hasRatio, true);
  assert.equal(r.device, 'Megger MRCT 0000');
  assert.equal(r.date, '31/12/2025');
  assert.equal(r.cts.length, 1);
  assert.equal(r.cts[0].name, '9.9.B1');
  const c = r.cts[0].cores[0];
  assert.equal(c.code, 1);
  assert.equal(c.std, 'ANSI 45');
  const [a, b, d] = c.taps;
  assert.equal(a.name, '1S1-1S2'); near(a.ratio.k, 1598.14); near(a.err, -0.116); assert.equal(a.phase.text, "0°2'");
  assert.equal(a.polarity, 'Correct'); near(a.r, 10.95); same(a.knee, { v: 190.73, i: 0.0032 });
  assert.equal(b.knee, null); assert.equal(b.polarity, 'Reversed'); near(b.r, 13.833);
  assert.equal(d.name, '1S2-1S3'); near(d.knee.v, 1047.8);
  assert.equal(c.rating, '1600:1; 2000:1');
  const cv = Object.fromEntries(c.curves.map(k => [k.tap, k.points.length]));
  assert.deepEqual(cv, { '1S1-1S2': 4, '1S1-1S3': 3 });
  assert.throws(() => M.parsePdfItems([[{ str: 'Hello', x: 0, y: 0, w: 10 }]], 'x.pdf'), /CT TEST REPORT/);
});

test('từ hóa: ưu tiên cặp đầu ra có đủ đường cong và điểm khuỷu do máy tính', () => {
  const pts = V.map((v, k) => ({ v, i: I[k] }));
  const core = { code: 1, std: 'ANSI 45', curves: [{ tap: '1S1-1S3', points: pts }, { tap: '1S1-1S2', points: pts }],
    taps: [{ name: '1S1-1S2', knee: { v: 300, i: 0.03 } }, { name: '1S1-1S3', knee: null }] };
  const ex = M.excitation(core);
  assert.equal(ex.name, '1S1-1S2'); assert.equal(ex.status, 'cpc'); near(ex.picks[3].v, 300);
  core.taps[0].knee = null; // không cặp nào đủ: lấy cặp S1-S lớn nhất, không tự tính khuỷu, 3 mốc theo U lớn nhất
  const nk = M.excitation(core);
  assert.equal(nk.name, '1S1-1S3'); assert.equal(nk.status, 'noknee'); assert.equal(nk.picks.length, 3);
  near(nk.picks[2].v, 0.75 * 600); assert.match(nk.how, /Không có/);
});

test('.pdbxml: khối nhị phân hỏng không làm hỏng cả file; CT ở chỉ số lớn vẫn đọc', () => {
  const good = Buffer.from(satChart([{ tap: '1S1-1S3', I, V }]), 'base64');
  const cut = Buffer.concat([good.subarray(0, 4), Buffer.from([0xff, 0xfe, 0xff, 40, 0x31, 0x00])]); // tên bị cắt
  assert.equal(M.satCurves(new Uint8Array(cut)).length, 0);
  assert.equal(M.satCurves(new Uint8Array(good.subarray(0, 300))).length, 0); // mảng bị cắt
  const x = pdbxml().replace(/ct7__/g, 'ct121__');
  const r = M.parsePdbxml(x, 'mau.pdbxml');
  same(r.cts.map(c => c.name), ['X', 'XN']);
});

test('PDF: "CoreN" nằm ở dòng riêng sau "CT:"', () => {
  const items = pdfPage().map(it => (it.str === 'Core1' ? Object.assign({}, it, { y: 611 }) : it));
  const r = M.parsePdfItems([items], 'bao-cao.pdf');
  assert.equal(r.cts[0].name, '9.9.B1');
  same(r.cts[0].cores.map(c => c.code), [1]);
  assert.equal(r.cts[0].cores[0].taps.length, 3);
});

test('mục chữ gộp nhiều số được tách theo vị trí', () => {
  const L = M.lines([{ str: '0.6479  0.8095', x: 120, y: 10, w: 56 }, { str: 'VOLTAGE (volts)', x: 50, y: 10, w: 60 }]);
  assert.equal(L.length, 1);
  same(L[0].t.map(t => t.s), ['VOLTAGE (volts)', '0.6479', '0.8095']);
  assert.ok(L[0].t[2].x > 140);
});

// ---------------------------------------------------------------- tỷ số trong .pdbxml; gộp nhiều file theo tên file
// file giả theo cấu trúc PowerDB: ct<i>__np_ctname / np_ctlbl, mảng ratio_* (tỷ số), wind_* (điện trở), satchartdata (từ hóa)
function pdb(slots) {
  const tag = (n, v) => `<tag name="${n}" type="string">${v}</tag>`;
  const arr = (n, a) => `<array name="${n}">${a.map((v, i) => `<arrayitem index="${i + 1}" type="string">${v}</arrayitem>`).join('')}</array>`;
  return `<?xml version="1.0" ?><powerdb.testdata version="1.0"><form><test><data>${slots.map((s, k) => {
    const P = `ct${k + 1}__`, c = s.lbl, J = s.joined; // joined: PowerDB viết liền "141-142"
    return tag(P + 'cttested', '1') + tag(P + 'np_ctname', s.ct) + tag(P + 'np_ctlbl', `${c}.`) + tag(P + 'seccurrent', '1')
      + (s.ratio ? arr(P + 'ratio_tap_name', [J ? `${c}1-${c}2` : `${c}.1-${c}.2`]) + arr(P + 'ratio_trueratio_primary', [String(s.ratio)]) + arr(P + 'ratio_expratio_primary', ['1000'])
        + arr(P + 'ratio_expratio_secondary', ['1']) + arr(P + 'ratio_ratio_error', [String((s.ratio - 1000) / 10)]) + arr(P + 'ratio_phase', ['359°58&apos;']) + arr(P + 'ratio_polarity', ['Correct']) : '')
      + (s.r ? arr(P + 'wind_tap_name', [J ? `${c}1-${c}2` : `${c}S1-${c}S2`]) + arr(P + 'wind_res', [String(s.r)]) : '')
      + (s.ex ? tag(P + 'satchartdata', satChart([{ tap: `${c}S1-${c}S2`, I: I.map(x => x * s.ex), V }])) : '');
  }).join('')}</data></test></form></powerdb.testdata>`;
}

test('.pdbxml: tỷ số đo, sai số, góc lệch (359°58\' = −0°2\'), cực tính', () => {
  const r = M.parsePdbxml(pdb([{ ct: '1.1', lbl: 1, ratio: 995.3 }]), 'BCT500A-T-Core1TSB.pdbxml');
  assert.equal(r.hasRatio, true);
  const t = r.cts[0].cores[0].taps[0];
  assert.equal(t.name, '1S1-1S2');
  near(t.ratio.k, 995.3); assert.equal(t.nominal.k, 1000); near(t.err, -0.47);
  assert.equal(t.phase.minutes, -2); assert.equal(t.polarity, 'Correct');
});

test('tên file MRCT: vị trí, pha, lõi, hạng mục; phía MBA theo cấp điện áp', () => {
  same(M.nameHint('BCT500A-T-Core2TSB.pdbxml'), { pos: '500', phase: 'A', core: 2, kind: 'ratio' });
  same(M.nameHint('BCT3.1B-T-Core1tuhoa.pdbxml'), { pos: '3.1', phase: 'B', core: 1, kind: 'ex' });
  same(M.nameHint('BCT220C-T-Core3Rdc.pdbxml'), { pos: '220', phase: 'C', core: 3, kind: 'r' });
  assert.equal(M.nameHint('BCT_X503DL.pdbxml').pos, '');
  assert.equal(M.sideOf('500', [500, 225, 35]), 'hv');
  assert.equal(M.sideOf('220', [500, 225, 35]), 'mv');
  assert.equal(M.sideOf('3.1', []), 'lv');
  assert.equal(M.sideOf('220', [220, 110, 22]), 'hv');
});

test('gộp nhiều file: bỏ file không số liệu, lấy theo tên file, lõi chưa chỉnh → theo tên file + cảnh báo', () => {
  const P = (name, slots) => M.parsePdbxml(pdb(slots), name);
  const list = [
    // lưu giữa phiên: file Core2 còn chứa lõi 1 → lõi 1 lấy theo file Core1
    P('BCT500A-T-Core1TSB.pdbxml', [{ ct: '1.1', lbl: 1, ratio: 995 }]),
    P('BCT500A-T-Core2TSB.pdbxml', [{ ct: '1.1', lbl: 1, ratio: 990 }, { ct: '1.1', lbl: 2, ratio: 998 }]),
    P('BCT500A-T-Core2Rdc.pdbxml', [{ ct: '1.1', lbl: 2, r: 3.2 }]),
    // pha B: file gốc chưa chỉnh tên CT (còn của pha A) và mã lõi (còn lõi 3)
    P('BCT3.1B-T-Core1.pdbxml', [{ ct: '3.1A', lbl: 3, ex: 1 }]),
    P('BCT3.1B-T-Core3.pdbxml', [{ ct: '3.1A', lbl: 3, ex: 2 }]),
  ];
  const m = M.mergeFiles(list, { kvs: [500, 225, 35] });
  const hv = m.cts.find(c => c.name === '500A'), lv = m.cts.find(c => c.name === '3.1B');
  assert.equal(hv.side, 'hv'); assert.equal(hv.phase, 'A'); assert.equal(lv.side, 'lv');
  const [c1, c2] = hv.cores;
  near(c1.taps[0].ratio.k, 995); assert.equal(c1.src.ratio, 'BCT500A-T-Core1TSB.pdbxml');
  near(c2.taps[0].ratio.k, 998); near(c2.taps[0].r, 3.2); assert.equal(c2.src.r, 'BCT500A-T-Core2Rdc.pdbxml');
  same(hv.cores.map(c => c.warn.length), [0, 0]);
  same(lv.cores.map(c => c.code), [1, 3]);
  assert.match(lv.cores[0].warn.join(' '), /file ghi lõi 3, tên file ghi lõi 1 → nhập theo tên file/);
  assert.match(lv.cores[0].warn.join(' '), /tên CT trong file “3.1A” khác pha B/);
  assert.equal(lv.cores[0].curves[0].tap, '1S1-1S2', 'đổi tên cặp đầu ra theo lõi của tên file');
  const rp = Object.fromEntries(m.report.map(r => [r.file, r.status]));
  assert.equal(rp['BCT3.1B-T-Core1.pdbxml'], 'used');
  assert.ok(m.report.find(r => r.file === 'BCT3.1B-T-Core1.pdbxml').warn.length === 2);
});

test('gộp nhiều file: hai lõi nhận cùng số liệu (lưu trùng file) → cảnh báo', () => {
  const P = (name, slots) => M.parsePdbxml(pdb(slots), name);
  const m = M.mergeFiles([P('BCT3.1C-T-Core1.pdbxml', [{ ct: '3.1A', lbl: 3, ex: 1 }]), P('BCT3.1C-T-Core2.pdbxml', [{ ct: '3.1A', lbl: 3, ex: 1 }])], {});
  assert.ok(m.cts[0].cores.every(c => c.warn.some(w => /lõi 1 và lõi 2 cùng số liệu từ hóa/.test(w))));
});

test('lõi mã 14 (cấp đo nhiệt độ cuộn dây): cặp đầu ra viết liền "141-142" vẫn đọc được tỷ số, điện trở', () => {
  assert.equal(M.parseTap('141-142', 14).name, '14S1-14S2');
  assert.equal(M.parseTap('141-142'), null, 'không biết mã lõi thì không đoán');
  assert.equal(M.parseTap('12-13', 14), null);
  const r = M.parsePdbxml(pdb([{ ct: '1.1', lbl: 4, ratio: 600 }, { ct: '1.1', lbl: 14, ratio: 598.2, r: 1.7, joined: true }]), 'BCT500C-T-Core14TSB.pdbxml');
  const c = r.cts[0].cores.find(k => k.code === 14);
  same(c.taps.map(t => t.name), ['14S1-14S2']);
  near(c.taps[0].ratio.k, 598.2); near(c.taps[0].r, 1.7);
});

test('gộp nhiều file: lõi của CT này trùng số liệu lõi CT khác (file còn sót lõi đo ở CT khác) → cảnh báo', () => {
  const P = (name, slots) => M.parsePdbxml(pdb(slots), name);
  const m = M.mergeFiles([P('BCT500A-T-Core14TSB.pdbxml', [{ ct: '1.1', lbl: 14, ratio: 599.8 }]),
    P('BCT220A-T-Core1TSB.pdbxml', [{ ct: '2.1', lbl: 1, ratio: 1999 }, { ct: '2.1', lbl: 14, ratio: 599.8 }])], { kvs: [500, 225, 35] });
  const w = m.cts.find(c => c.name === '220A').cores.find(c => c.code === 14).warn.join(' ');
  assert.match(w, /CT 500A lõi 14 và CT 220A lõi 14 cùng số liệu tỷ số|CT 220A lõi 14 và CT 500A lõi 14 cùng số liệu tỷ số/);
  same(m.cts.find(c => c.name === '220A').cores.find(c => c.code === 1).warn, []);
});

test('PDF TI trung thế: đầu ra "S1-S2" không ghi số lõi (lõi theo "Core2"), pha theo ô PHASE của nameplate', () => {
  const S = { '1.1-1.2': 'S1-S2', '1.1-1.3': 'S1-S3', '1.2-1.3': 'S2-S3' };
  const items = pdfPage().map(it => (S[it.str] ? Object.assign({}, it, { str: S[it.str] }) : it.str === 'Core1' ? Object.assign({}, it, { str: 'Core2' }) : it))
    .concat([{ str: 'PHASE', x: 60, y: 575, w: 20 }, { str: 'C', x: 200, y: 575, w: 5 }, { str: 'Phase', x: 405, y: 560, w: 20 }]);
  const r = M.parsePdfItems([items], 'ti-trung-the.pdf');
  assert.equal(r.cts[0].phase, 'C');
  const c = r.cts[0].cores[0];
  assert.equal(c.code, 2);
  same(c.taps.map(t => t.name), ['2S1-2S2', '2S1-2S3', '2S2-2S3']);
  near(c.taps[0].ratio.k, 1598.14); near(c.taps[2].knee.v, 1047.8);
  same(Object.fromEntries(c.curves.map(k => [k.tap, k.points.length])), { '2S1-2S2': 4, '2S1-2S3': 3 });
  // tên file không ghi pha → nhóm CT lấy pha trên báo cáo
  assert.equal(M.mergeFiles([r]).cts[0].phase, 'C');
  // không biết số lõi thì không nhận "S1-S2"
  assert.equal(M.parseTap('S1-S2'), null);
  assert.equal(M.parseTap('S1-S3', 4).name, '4S1-4S3');
});
