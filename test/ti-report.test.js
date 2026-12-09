// C107 GĐ 1.5: xuất BBTN biến dòng điện (TI) — điền trang 1 và dựng bảng số liệu theo số cuộn.
// Template giả lập (không dùng file .docx thật): ghi lại các lần ghi ô / khe / chèn khối để kiểm tra.
// Số liệu giả (số chế tạo, giá trị đo), không lấy từ BBTN thật.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, CORE, TI } = require('./harness');

function setup(v = {}, cfg = {}) {
  const c = load(CORE.concat(['js/domain/equipment-specs.js'], TI));
  const T = c.EquipmentTypes.get('TI');
  const state = { type: 'TI', cfg: T.normalizeCfg(Object.assign({ cores: 2, taps: { w1: '2,3', w2: '2' } }, cfg)), sum: { tick: {}, ev: {} }, v: Object.assign({
    'meta.serial': 'SN-A1', 'meta.serialB': 'SN-B1', 'meta.serialC': 'SN-C1', 'meta.voltage': '245', 'meta.reason': 'Sau lắp đặt', 'meta.date': '15/10/2026',
    'meta.project': 'Trạm thử nghiệm X', 'meta.burden': '30-30', 'meta.ratio': '600/1', 'meta.ambT': '30.5',
  }, v) };
  const schema = T.buildSchema(state.cfg);
  const res = T.evaluate(state, null, schema);
  return { c, T, state, schema, res };
}

// Template giả: các đoạn đề mục như mẫu trống; ô trang 1 ghi theo (hàng, cột)
function fakeTpl(o = {}) {
  const heads = ['Kiểm tra bên ngoài (Visual inspection):', 'Đo điện trở cách điện (MΩ): Đo ở nhiệt độ t =   oC',
    'Hệ số tổn hao điện môi tgδ: Đo ở nhiệt độ t=   oC.', 'Đặc tính từ hoá (Excitation curve):',
    'Kiểm tra ký hiệu đầu cực tính các pha (Verification of terminal markings): ', 'Tỷ số biến (Ratio), (A/A):',
    'Điện trở một chiều cuộn nhị thứ (Ω): Đo ở nhiệt độ t =   oC', 'Thí nghiệm điện thế xoay chiều (Power frequency withstand voltage):',
    'THIẾT BỊ THÍ NGHIỆM (Testing instruments):'].filter(t => !(o.drop || []).some(re => re.test(t)));
  const paras = heads.map(text => ({ text }));
  const log = { fields: [], cells: {}, inserted: [], before: [], appended: [] };
  const tpl = {
    tables: [{ textContent: o.wrong ? 'BIÊN BẢN THÍ NGHIỆM MÁY BIẾN ÁP' : 'BIÊN BẢN THÍ NGHIỆM BIẾN DÒNG ĐIỆN' }],
    bodyPara: re => paras.find(p => re.test(p.text)) || null,
    setSlot(p, re, value) {
      const m = new RegExp(re.source, re.flags + 'd').exec(p.text);
      if (!m) return false;
      const [s, e] = m.indices.groups.v;
      p.text = p.text.slice(0, s) + ' ' + value + ' ' + p.text.slice(e);
      return true;
    },
    writeField(spec, value) { log.fields.push({ r: spec.r, c: spec.c, re: String(spec.re), value }); return true; },
    cell: (t, r, c) => ({ r, c }),
    setCellText(tc, text) { log.cells[`${tc.r},${tc.c}`] = text; return true; },
    insertBlocksAfter(el, blocks) { log.inserted.push({ head: el.text, blocks }); },
    insertBlocksBefore(el, blocks) { log.before.push({ head: el.text, blocks }); },
    appendBlocks(blocks) { log.appended.push(blocks); },
  };
  return { tpl, log, paras };
}
const field = (log, r, c, re) => (log.fields.find(f => f.r === r && f.c === c && (!re || re.test(f.re))) || {}).value;
const blocksOf = (log, re) => (log.inserted.find(x => re.test(x.head)) || { blocks: [] }).blocks;

test('Trang 1: thông tin chung, số chế tạo 3 pha, đơn vị, ngày, nhiệt độ môi trường, ngày ký', () => {
  const { T, state, schema, res } = setup();
  const { tpl, log } = fakeTpl();
  T.report.fill(tpl, { state, res, schema });
  assert.equal(field(log, 2, 0), 'Trạm thử nghiệm X');
  assert.equal(field(log, 4, 2), 'SN-A1, SN-B1, SN-C1');
  assert.equal(field(log, 6, 0), '30-30 VA');
  assert.equal(field(log, 6, 2), '245 kV');
  assert.equal(field(log, 8, 0), '600/1 (A/A)');
  assert.equal(field(log, 9, 2), '15/10/2026');
  assert.equal(field(log, 10, 0, /Temp/), '30,5');
  assert.equal(field(log, 22, 0, /ngày/), '15');
  assert.equal(field(log, 22, 0, /^\/năm/), '2026');
  assert.equal(field(log, 22, 0, /^\/tháng/), '10');
});

test('Bảng hạng mục: ✓ theo hạng mục có số liệu, đánh giá theo app hoặc người dùng chọn; không thực hiện để trống', () => {
  const { T, state, schema } = setup({ 'visual.text': 'Bình thường', 'visual.eval': 'Đạt', 'ti.ir.w1.A': '150' }, { skip: { tgd: true } });
  state.sum.ev.visual = 'Cần xem xét';
  const res = T.evaluate(state, null, schema);
  const { tpl, log } = fakeTpl();
  T.report.fill(tpl, { state, res, schema });
  assert.equal(log.cells['12,3'], '✓');
  assert.equal(log.cells['12,4'], 'Cần xem xét');
  assert.equal(log.cells['13,3'], '✓');
  assert.equal(log.cells['13,4'], 'Không đạt'); // 150 MΩ < 200 MΩ
  assert.equal(log.cells['14,3'], ''); // tgδ không thực hiện
  assert.equal(log.cells['14,4'], '');
  assert.equal(log.cells['19,3'], ''); // chưa có số liệu thử AC
  assert.match(field(log, 21, 0), /Hạng mục chưa đạt: 2\. Điện trở cách điện/); // kết luận trống → kết luận tự động
  // hạng mục không thực hiện: ghi "Không thực hiện." sau đề mục
  assert.equal(blocksOf(log, /^Hệ số tổn hao/)[0].text, 'Không thực hiện.');
});

test('Bảng tỷ số: hàng theo cuộn / đầu phân dòng đã cấu hình, sai số tự tính, tiêu đề 2 tầng', () => {
  const { T, state, schema, res } = setup({ 'ti.ratio.w1s3.n': '600/1', 'ti.ratio.w1s3.A': '601.2', 'ti.ratio.w1s3.B': '600' });
  const { tpl, log } = fakeTpl();
  T.report.fill(tpl, { state, res, schema });
  const [tbl] = blocksOf(log, /^Tỷ số biến/);
  assert.equal(tbl.type, 'table');
  assert.deepEqual(Array.from(tbl.rows, r => r[0] + '|' + r[1]), ['1|1S1-1S2', '|1S1-1S3', '2|2S1-2S2']);
  assert.equal(tbl.rows[1][2], '601,2');
  assert.equal(tbl.rows[1][3], '-0,200'); // IEC 61869-2: 600 / 601,2 − 1
  assert.deepEqual(Array.from(tbl.mergeHead, x => Array.from(x)), [[2, 2], [4, 2], [6, 2]]);
  assert.equal(tbl.head2.length, 8);
});

test('R một chiều quy về 75 °C khi có nhiệt độ đo; đề mục ghi "t = 25 oC, quy đổi về 75 oC"', () => {
  const { T, state, schema, res } = setup({ 'dcr.t': '25', 'ti.dcr.w1s2.A': '0.260' });
  const { tpl, log, paras } = fakeTpl();
  T.report.fill(tpl, { state, res, schema });
  const [tbl] = blocksOf(log, /^Điện trở một chiều/);
  assert.equal(tbl.rows[0][2], '0,310'); // 0,260 × 310 / 260
  assert.match(paras.find(p => /^Điện trở một chiều/.test(p.text)).text, /t = 25 oC, quy đổi về 75 +oC/);
  // thiếu nhiệt độ: ghi giá trị đo, báo thiếu
  const b = setup({ 'ti.dcr.w1s2.A': '0.260' });
  const f = fakeTpl();
  const out = b.T.report.fill(f.tpl, { state: b.state, res: b.res, schema: b.schema });
  assert.equal(blocksOf(f.log, /^Điện trở một chiều/)[0].rows[0][2], '0,260');
  assert.ok(out.miss.some(m => /chưa quy về 75/.test(m)));
});

test('Cách điện, tgδ, từ hóa, thử AC: bảng chỉ có hàng có số liệu; nhiệt độ đo ghi vào đề mục', () => {
  const { T, state, schema, res } = setup({
    'ir.t': '30', 'ti.ir.p.A': '5000', 'tgd.t': '28', 'tgd.s1.A.tgd': '0.3', 'tgd.s1.A.u': '10',
    'ti.ex.B.w1u.p1': '100', 'ti.ex.B.w1i.p1': '12', 'hv.meas.C.u': '3', 'hv.meas.C.t': '60', 'hv.meas.C.res': 'Đạt', 'pol.text': 'Đúng ký hiệu',
  });
  const { tpl, log, paras } = fakeTpl();
  const out = T.report.fill(tpl, { state, res, schema });
  const ir = blocksOf(log, /^Đo điện trở/);
  assert.equal(ir[0].rows.length, 3); // sơ cấp + 2 cuộn thứ cấp
  assert.equal(ir[0].rows[0][1], '5000');
  assert.match(paras.find(p => /^Đo điện trở/.test(p.text)).text, /t = +30 +oC/);
  const tg = blocksOf(log, /^Hệ số tổn hao/);
  assert.equal(tg[0].text, 'Sơ đồ 1:');
  assert.deepEqual(Array.from(tg[1].rows[0]), ['A', '10', '0,3', '', 'GST']);
  assert.equal(tg.length, 2); // sơ đồ 2 không có số liệu
  const ex = blocksOf(log, /^Đặc tính từ/);
  assert.equal(ex[0].text, '+ Pha B');
  assert.equal(ex[1].head.length, 4); // không có điểm khuỷu → 3 cột số liệu
  assert.deepEqual(Array.from(blocksOf(log, /^Thí nghiệm điện thế/)[0].rows[0]), ['C', '3', '60', 'Đạt']);
  assert.match(paras.find(p => /markings/.test(p.text)).text, /Đúng ký hiệu/);
  assert.deepEqual(Array.from(out.miss), []);
});

test('Mẫu thiếu đề mục: check báo thiếu; bảng chèn trước "THIẾT BỊ THÍ NGHIỆM"', () => {
  const { T, state, schema, res } = setup({ 'hv.meas.A.u': '3', 'hv.meas.A.res': 'Đạt' });
  const f = fakeTpl({ drop: [/^Thí nghiệm điện thế/] });
  assert.deepEqual(Array.from(T.report.check(f.tpl)), ['đề mục "Thí nghiệm điện thế xoay chiều"']);
  const out = T.report.fill(f.tpl, { state, res, schema });
  assert.equal(f.log.before.length, 1);
  assert.equal(f.log.before[0].blocks[0].text, 'Thử điện áp xoay chiều tăng cao cuộn thứ cấp:');
  assert.ok(out.miss.some(m => /đề mục/.test(m)));
  // mẫu của loại khác (MBA) bị từ chối
  assert.match(T.report.check(fakeTpl({ wrong: true }).tpl)[0], /BIẾN DÒNG/);
});
