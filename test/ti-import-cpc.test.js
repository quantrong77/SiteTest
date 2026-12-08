// TI: điền kết quả file XML OMICRON CPC 100 (từ hóa từng cuộn, card tỷ số CTRatio) vào biên bản.
// Số liệu tổng hợp; file đo thật không đưa lên repo.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TI } = require('./harness');

const ctx = () => load(CORE.concat(['js/domain/equipment-specs.js'], TI));

// đường từ hóa tổng hợp: khuỷu ~ 1200 V
const curve = () => {
  const pts = [];
  for (let u = 20; u <= 1500; u += 20) pts.push({ v: u, i: u < 1200 ? u * 1e-5 : 0.012 * Math.pow(u / 1200, 9) });
  return pts;
};
const card = (C, name, core, o = {}) => Object.assign({ name, core, points: curve(), cpcKnee: { v: 1250, i: 0.015 } }, o, C.Cpc100.pick(Object.assign({ points: curve(), cpcKnee: { v: 1250, i: 0.015 } }, o)));

test('TI CPC 100: điền từ hóa theo pha, mở thêm cuộn, bỏ cuộn rỗng', () => {
  const C = ctx();
  const schema = C.TiSchema.build({ cores: 4 });
  const empty = { name: '1S1-1S', core: 1, points: [], picks: [], status: 'empty', use: false };
  const c5 = Object.assign(card(C, '5S1-5S', 5), { use: true });
  const c2 = Object.assign(card(C, '2S1-2S', 2), { use: true });
  const res = C.TiImportCpc.writes([{ file: 'PHA B.xml', phase: 'B', cards: [empty, c2, c5], ratios: [] }], schema);
  assert.equal(res.cores, 5);
  assert.equal(res.writes['ti.ex.B.w2u.p4'], '1250.0');
  assert.equal(res.writes['ti.ex.B.w2i.p4'], '15.000');
  assert.equal(res.writes['ti.ex.B.w2u.p1'], (0.25 * 1250).toFixed(1));
  assert.ok(res.writes['ti.ex.B.w5u.p2']);
  assert.ok(!Object.keys(res.writes).some(k => /\.w1[ui]\./.test(k)), 'cuộn không có số liệu không ghi');
  assert.deepEqual([...res.filled], ['Từ hóa pha B · 2S1-2S', 'Từ hóa pha B · 5S1-5S']);
});

test('TI CPC 100: không xác định được khuỷu → xóa ô khuỷu cũ, mốc theo U max', () => {
  const C = ctx();
  const pts = [];
  for (let u = 10; u <= 100; u += 10) pts.push({ v: u, i: u * 1e-5 }); // tuyến tính, chưa tới khuỷu
  const c = Object.assign({ name: '3S1-3S', core: 3, points: pts, use: true }, C.Cpc100.pick({ points: pts }));
  const res = C.TiImportCpc.writes([{ file: 'x.xml', phase: 'A', cards: [c], ratios: [] }], C.TiSchema.build({ cores: 4 }));
  assert.equal(res.writes['ti.ex.A.w3u.p4'], '');
  assert.equal(res.writes['ti.ex.A.w3u.p3'], '75.0');
});

test('TI CPC 100: tỷ số — gợi ý hàng theo tỷ số định mức, ghi vào pha của file', () => {
  const C = ctx();
  const schema = C.TiSchema.build({ cores: 4, taps: { w1: '2,3' } });
  const rows = schema.sections.find(s => s.id === 'ratio').grids[0].rows;
  const v = { 'ti.ratio.w1s2.n': '800/1', 'ti.ratio.w1s3.n': '1600/1', 'ti.ratio.w2s3.n': '1200/1' };
  const r = { name: 'CTRatio 1', iPriNom: 1600, iSecNom: 1, ratio: 1597.9349, use: true };
  assert.equal(C.TiImportCpc.ratioRowFor(r, rows, v), 'w1s3');
  assert.equal(C.TiImportCpc.ratioRowFor(r, rows, Object.assign({}, v, { 'ti.ratio.w2s2.n': '1600/1' })), '', 'hai hàng khớp → không đoán');
  assert.equal(C.TiImportCpc.ratioRowFor(r, rows, {}), '');
  r.row = 'w1s3';
  const res = C.TiImportCpc.writes([{ file: 'PHA C.xml', phase: 'C', cards: [], ratios: [r] }], schema);
  assert.deepEqual(JSON.parse(JSON.stringify(res.writes)), { 'ti.ratio.w1s3.C': '1597.93' });
  assert.equal(res.skipped.length, 0);
});

test('TI CPC 100: file chưa có pha / hàng tỷ số chưa có trong bảng → báo', () => {
  const C = ctx();
  const schema = C.TiSchema.build({ cores: 2, taps: { w1: '2', w2: '2' } });
  const r = { name: 'CTRatio 1', ratio: 400.1, use: true, row: 'w1s4' };
  const res = C.TiImportCpc.writes([{ file: 'a.xml', phase: '', cards: [], ratios: [r] }, { file: 'b.xml', phase: 'A', cards: [], ratios: [r] }], schema);
  assert.equal(res.writes['ti.ratio.w1s4.A'], '400.10');
  assert.equal(res.skipped.length, 2);
  assert.match(res.skipped[0], /chưa chọn pha/);
  assert.match(res.skipped[1], /w1s4/);
  assert.equal(C.TiImportCpc.phaseOf({ guess: C.Cpc100.guess('may do pha b.xml') }), 'B');
  assert.equal(C.TiImportCpc.phaseOf({ guess: C.Cpc100.guess('ket qua.xml') }), '');
});
