// TI: điền số liệu Megger MRCT (đã đọc bằng js/data/instruments/mrct.js, gộp bằng Mrct.mergeFiles) vào biên bản.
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
const tap = (code, a, b, o = {}) => Object.assign({ core: code, a, b, name: `${code}S${a}-${code}S${b}`, nominal: null, ratio: null, err: NaN, phase: null, polarity: '', r: NaN, knee: null }, o);
const ratio = (p, s, np) => ({ ratio: { p, s, k: p / s, text: `${p}:${s}` }, nominal: { p: np, s: 1, k: np, text: `${np}:1` }, err: (p / s - np) / np * 100, polarity: 'Correct' });
// một file PowerDB đã đọc: lõi `code` có tỷ số + R ở S1-S2, S1-S3, cặp S2-S3 (không có hàng trong BBTN TI), đường từ hóa S1-S3
const file = (name, code, o = {}) => ({
  file: name, kind: 'pdbxml', device: 'MRCT', date: '', cts: [{ name: 'CT1', cores: [{
    code, label: `${code}S`, rating: '', std: '',
    taps: [
      tap(code, 1, 2, Object.assign(ratio(599.1, 1, 600), { r: 1.23456 })),
      tap(code, 1, 3, Object.assign(ratio(1198.2, 1, 1200), { r: 2.5, knee: { v: 1250, i: 0.015 } }, o.t13 || {})),
      tap(code, 2, 3, Object.assign(ratio(599, 1, 600), { r: 1.2 })),
    ],
    curves: [{ tap: `${code}S1-${code}S3`, points: curve() }],
  }] }],
});

const run = (C, list, cfg, v) => {
  const M = C.Mrct.mergeFiles(list, {});
  const cts = M.cts.map(ct => C.TiImportMrct.prepare(ct, c => C.Mrct.excitation(c)));
  return { cts, res: C.TiImportMrct.writes(cts, C.TiSchema.build(cfg), v || {}) };
};

test('TI MRCT: pha theo tên file, điền tỷ số, sai số, định mức, R một chiều, từ hóa, cực tính', () => {
  const C = ctx();
  const { cts, res } = run(C, [file('TI131A-Core2TSB.pdbxml', 2), file('TI131C-Core2TSB.pdbxml', 2)], { cores: 4 }, { 'ti.ratio.w2s3.n': '1200/1' });
  assert.equal(cts.map(c => c.phase).join(), 'A,C');
  const w = res.writes;
  assert.equal(w['ti.ratio.w2s2.A'], '599.1');
  assert.equal(w['ti.ratio.w2s2.Ae'], '-0.15');
  assert.equal(w['ti.ratio.w2s2.n'], '600/1', 'ô định mức trống → lấy theo máy');
  assert.equal(w['ti.ratio.w2s3.n'], undefined, 'ô định mức đã có → giữ');
  assert.equal(w['ti.dcr.w2s2.C'], '1.2346');
  assert.ok(!Object.keys(w).some(k => /s3\.[ABC]$/.test(k) && w[k] === '599'), 'cặp S2-S3 không vào hàng S1-Sk');
  assert.equal(w['ti.ex.A.w2u.p4'], '1250.0');
  assert.equal(w['ti.ex.A.w2i.p4'], '15.000');
  assert.equal(w['ti.ex.C.w2u.p1'], (0.25 * 1250).toFixed(1));
  assert.equal(w['pol.text'], 'Đúng cực tính (MRCT: Correct tất cả các cặp đầu ra)');
  assert.equal(w['pol.eval'], 'Đạt');
  assert.equal(res.cores, 2);
  assert.equal(res.skipped.length, 0);
  assert.equal(res.clash.length, 0);
});

test('TI MRCT: lõi mã lớn xếp cuộn kế tiếp, mở thêm cuộn; sai cực tính; cực tính đã nhập giữ nguyên', () => {
  const C = ctx();
  const list = [file('TI131B-Core1TSB.pdbxml', 1), file('TI131B-Core14TSB.pdbxml', 14, { t13: { polarity: 'Reversed' } })];
  const { cts, res } = run(C, list, { cores: 1 });
  assert.equal(cts.length, 1);
  assert.equal(cts[0].cores.map(c => `${c.code}->${c.w}`).join(), '1->1,14->2');
  assert.equal(res.cores, 2);
  assert.equal(res.writes['ti.ratio.w2s3.B'], '1198.2');
  assert.match(res.writes['pol.text'], /Sai cực tính.*14S1-14S3/);
  assert.equal(res.writes['pol.eval'], 'Không đạt');
  const kept = C.TiImportMrct.writes(cts, C.TiSchema.build({ cores: 2 }), { 'pol.text': 'đã ghi' });
  assert.equal(kept.writes['pol.text'], undefined);
});

test('TI MRCT: hai CT cùng pha cùng cuộn → chỉ điền CT đầu; chưa chọn pha / hàng chưa khai → cảnh báo', () => {
  const C = ctx();
  const { cts } = run(C, [file('TI131A-Core1TSB.pdbxml', 1), file('TI132A-Core1TSB.pdbxml', 1)], { cores: 1 });
  assert.equal(cts.map(c => c.phase).join(), 'A,A');
  let res = C.TiImportMrct.writes(cts, C.TiSchema.build({ cores: 1 }), {});
  assert.equal(res.clash.length, 1);
  cts[1].phase = '';
  res = C.TiImportMrct.writes(cts, C.TiSchema.build({ cores: 1 }), {});
  assert.equal(res.clash.length, 0);
  assert.match(res.skipped[0], /chưa chọn pha/);
  // cuộn 1 chỉ khai đầu S2 → hàng 1S1-1S3 chưa có
  res = C.TiImportMrct.writes([cts[0]], C.TiSchema.build({ cores: 1, taps: { w1: '2' } }), {});
  assert.ok(res.skipped.some(s => /1S1-1S3 chưa có/.test(s)));
});

test('TI MRCT: đoán pha theo tên CT khi tên file không có pha', () => {
  const C = ctx();
  assert.equal(C.TiImportMrct.phaseOf({ name: 'V' }), 'B');
  assert.equal(C.TiImportMrct.phaseOf({ name: 'TI pha C' }), 'C');
  assert.equal(C.TiImportMrct.phaseOf({ name: 'CT1', phase: 'N' }), '');
});
