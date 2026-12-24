// Sinh tools/gsheet/apps-script/Spec.gs: danh sách mẫu phiếu nhập liệu hiện trường (Google Sheet) lấy từ biểu mẫu
// của app (EquipmentTypes.buildSchema). Mỗi ô nhập mang đúng khóa số liệu của app, để phiếu tải về nhập lại vào app.
//   node tools/gsheet/build-spec.cjs          # ghi lại Spec.gs
//   node tools/gsheet/build-spec.cjs --check  # chỉ so sánh (test dùng hàm buildSpecText)
// Chỉ lấy ô người thí nghiệm nhập tại hiện trường: bỏ bảng tự tính, cột tự tính / gợi ý, cột giá trị tham chiếu.
'use strict';
const fs = require('fs');
const path = require('path');
const h = require('../../test/harness.js');

const OUT = path.join(__dirname, 'apps-script', 'Spec.gs');
const { makeRules } = require('./rules.cjs');

// Danh sách mẫu phiếu và chu kỳ lấy từ js/domain/field-sheet.js (app dùng chung khi nhập phiếu)
const strip = s => String(s == null ? '' : s).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
// Danh sách lựa chọn: chữ hiện trên phiếu; lựa chọn có giá trị khác chữ hiện ([giá trị, chữ]) giữ cặp để nhập lại đúng giá trị
const opts = o => (Array.isArray(o)
  ? o.map(x => (Array.isArray(x) ? (String(x[0]) === String(x[1]) ? String(x[0]) : [String(x[0]), strip(x[1])]) : String(x)))
    .filter(x => x !== '' && !(Array.isArray(x) && x[0] === ''))
  : null);

function fieldRow(f) {
  if (f.readonly || f.calc) return null;
  const r = ['F', f.k, strip(f.label)];
  const o = opts(f.options);
  if (o && o.length) r.push(o);
  else if (f.type === 'textarea') r.push('long');
  else if (f.num) r.push('num'); // form nhập trên điện thoại (NhapLieu.gs): bật bàn phím số
  return r;
}

// rule(g, r, cols): quy tắc đánh giá nhanh của loại không khai báo sheetRule trong biểu mẫu (tools/gsheet/rules.cjs)
function gridRows(g, rule) {
  if (g.readonly) return [];
  const cols = g.cols.filter(c => !c.calc && !c.auto && !c.read && !c.ref);
  const rows = g.rows.filter(r => !r.auto);
  if (!cols.length || !rows.length) return [];
  const out = [['G', g.id, strip(g.title), cols.map(c => c.k), cols.map(c => strip(c.label || c.defLabel || c.k)), cols.map(c => opts(c.options)),
    // kiểu ô theo cột cho form nhập trên điện thoại: n = số (bàn phím số), t = chữ
    cols.map(c => (c.text || opts(c.options) ? 't' : 'n')).join('')]];
  rows.forEach(r => {
    const mask = cols.map(c => (g.skip && g.skip(r.k, c.k) ? '0' : '1')).join('');
    // sheetRule: quy tắc đánh giá nhanh của phiếu (cột L), khai báo ở hàng bảng của biểu mẫu app (chỉ ngưỡng QĐ 1901)
    // hàng chữ (vd kiểu loại, số chế tạo sứ): phần tử thứ 7 = 't' (phần tử thứ 6 là quy tắc hoặc null)
    const sr = r.sheetRule || (rule ? rule(g, r, cols) : null);
    if (mask.includes('1')) out.push(['R', g.id, r.k, strip(r.label || r.defLabel || r.k), mask].concat(sr || r.text ? [sr || null] : [], r.text ? ['t'] : []));
  });
  return out.length > 1 ? out : [];
}

function sectionRows(sec, rule) {
  const rows = [];
  const add = r => { if (r) rows.push(r); };
  (sec.fields || []).forEach(f => add(fieldRow(f)));
  (sec.grids || []).forEach(g => rows.push(...gridRows(g, rule)));
  (sec.groups || []).forEach(gr => {
    const inner = [];
    (gr.fields || []).forEach(f => { const r = fieldRow(f); if (r) inner.push(r); });
    (gr.grids || []).forEach(g => inner.push(...gridRows(g, rule)));
    if (inner.length) rows.push(['P', strip(gr.title)], ...inner);
  });
  return rows;
}

function buildSpec() {
  const ctx = h.load(h.CORE.concat(h.TI, h.TU, h.KH, h.MC, h.DCL, h.CSV, h.KK));
  const ET = ctx.EquipmentTypes;
  const { TEMPLATES, CYCLES } = ctx.FieldSheet;
  const ruleFor = makeRules(ctx);
  const templates = TEMPLATES.map(t => {
    const T = ET.get(t.type);
    const cfg = T.normalizeCfg(Object.assign(T.defaultCfg(), t.cfg));
    const schema = T.buildSchema(cfg);
    const head = schema.head.map(fieldRow).filter(Boolean);
    const tpl = { type: t.type, cfg, schema };
    const rule = (g, r, cols) => ruleFor(tpl, g, r, cols);
    const sections = schema.sections.map(sec => ({ id: sec.id, no: sec.no, title: strip(sec.title), rows: sectionRows(sec, rule) }))
      .filter(s => s.rows.length);
    const remark = (schema.tail || []).filter(f => f.k === 'meta.remark').map(fieldRow).filter(Boolean);
    return {
      id: t.id, type: t.type, label: t.label, cfg: t.cfg,
      cycles: T.cycleMatrix ? Object.fromEntries(sections.map(s => [s.id, T.cycleMatrix[s.id] || []])) : null,
      head, sections, remark,
    };
  });
  return { version: 1, cycles: CYCLES.map(c => c.slice()), templates };
}

function buildSpecText() {
  const spec = buildSpec();
  return '// Tự sinh bởi tools/gsheet/build-spec.cjs từ biểu mẫu của app — không sửa tay.\n'
    + '// Chạy lại khi biểu mẫu app đổi: node tools/gsheet/build-spec.cjs\n'
    + 'var SPEC = ' + JSON.stringify(spec) + ';\n';
}

if (require.main === module) {
  const text = buildSpecText();
  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== text) { console.error('Spec.gs đã cũ: chạy node tools/gsheet/build-spec.cjs'); process.exit(1); }
    console.log('Spec.gs khớp biểu mẫu app.');
  } else {
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, text);
    console.log(`Đã ghi ${path.relative(process.cwd(), OUT)} (${(text.length / 1024).toFixed(0)} KB)`);
  }
}

module.exports = { buildSpec, buildSpecText, OUT };
