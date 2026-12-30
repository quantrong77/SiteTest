// Phần giống hệt nhau giữa các loại thiết bị (CSV, DCL, KH, KK, MC, TI, TU). MBA có bản riêng vì phần theo pha khác hẳn.
//   sections(state, schema, findings, { recheck }) → { id: { status, counts, text, skipped } }  tổng hợp theo hạng mục
//   conclusion(res, schema, { code, passed, trend, extra }) → câu kết luận tự soạn
//   placeBlocks(tpl, o)                            chèn khối kết quả vào sau đề mục của biểu mẫu
//   statusByKey(findings), sessionOf(...), findingRows(res)   dòng ghi lên CSDL
//   qltnGroups(list, schema, ids), qltnPayload(state, list, o) gói dán sang QLTN
(function () {
  'use strict';

  const { RANK, worst, toNum, ok, str, kindOf, isoDate } = Common;

  // ---------------------------------------------------------------- đánh giá
  const TEXT = { fail: 'Không đạt', warn: 'Cần xem xét', missing: 'Thiếu dữ liệu' };

  /** Bỏ các dòng của hạng mục không thực hiện khỏi `findings` (sửa tại chỗ) rồi tổng hợp từng hạng mục. */
  function sections(state, schema, findings, { recheck = false } = {}) {
    const sec = {};
    for (let i = findings.length - 1; i >= 0; i--) if (Report.isSkipped(state, findings[i].sec)) findings.splice(i, 1);
    schema.sections.forEach(s => { sec[s.id] = { status: null, counts: { pass: 0, warn: 0, fail: 0, missing: 0, info: 0 } }; });
    findings.forEach(f => { const S = sec[f.sec]; if (!S) return; S.counts[f.status]++; S.status = worst(S.status, f.status); });
    Object.values(sec).forEach(S => { S.text = !S.status ? '' : TEXT[S.status] || 'Đạt'; });
    // R cách điện thứ cấp chờ đo lại (không còn dòng không đạt nào khác của hạng mục): ghi "Kiểm tra lại"
    if (recheck && sec.ir && sec.ir.status === 'warn' && findings.some(f => f.sec === 'ir' && f.recheck)) sec.ir.text = 'Kiểm tra lại';
    schema.sections.forEach(s => { if (Report.isSkipped(state, s.id)) Object.assign(sec[s.id], { skipped: true, text: 'Không thực hiện' }); });
    return sec;
  }

  /** @param {{ code: string, passed: string, trend?: boolean, extra?: string }} o passed: câu khi mọi hạng mục đạt; extra: câu riêng của loại */
  function conclusion(res, schema, { code, passed, trend = false, extra = '' }) {
    const by = st => schema.sections.filter(s => res.sec[s.id] && res.sec[s.id].status === st).map(s => `${s.no}. ${s.title}`);
    const failed = by('fail'), warned = by('warn'), missing = by('missing');
    if (!schema.sections.some(s => res.sec[s.id] && res.sec[s.id].status)) return '';
    const parts = [];
    if (failed.length) parts.push(`Hạng mục chưa đạt: ${failed.join('; ')}. Đề nghị kiểm tra, thí nghiệm bổ sung và báo cáo người có thẩm quyền xem xét trước khi đóng điện.`);
    const trendBad = trend ? [...new Set(res.findings.filter(f => f.trendFail).map(f => f.item.replace(/^Xu hướng /, '')))] : [];
    if (trendBad.length) parts.push(`Xu hướng vượt tiêu chí QĐ 1901 so với giá trị khởi đầu: ${trendBad.join('; ')}.`);
    if (warned.length) parts.push(`Hạng mục cần theo dõi/xem xét: ${warned.join('; ')}.`);
    if (missing.length) parts.push(`Hạng mục còn thiếu dữ liệu đánh giá: ${missing.join('; ')}.`);
    if (!failed.length && !warned.length && !missing.length) parts.push(passed);
    if (extra) parts.push(extra);
    const own = Criteria.changedText(code);
    if (own) parts.push(own);
    return parts.join(' ');
  }

  // ---------------------------------------------------------------- báo cáo Word
  /**
   * Chèn khối kết quả vào ngay sau đề mục; biểu mẫu không có đề mục thì chèn trước `before` (phần thiết bị thí nghiệm) và ghi vào miss.
   * @param {{ heads: object, blocks: object, before: RegExp, p: function, titleOf: (id: string) => string, miss: string[] }} o
   */
  function placeBlocks(tpl, { heads, blocks, before, p, titleOf, miss }) {
    const fallback = tpl.bodyPara(before);
    Object.keys(heads).reverse().forEach(id => {
      const list = blocks[id];
      if (!list || !list.length) return;
      const el = tpl.bodyPara(heads[id]);
      if (el) { tpl.insertBlocksAfter(el, list); return; }
      const all = [p(`${titleOf(id)}:`, { bold: true, keepNext: true })].concat(list);
      if (fallback) tpl.insertBlocksBefore(fallback, all); else tpl.appendBlocks(all);
      miss.push(`đề mục "${titleOf(id)}" (đã chèn trước phần thiết bị thí nghiệm)`);
    });
  }
  const titleIn = schema => id => { const s = schema.sections.find(x => x.id === id); return s ? s.title : id; };

  // ---------------------------------------------------------------- ghi CSDL
  /** Trạng thái nặng nhất của từng ô số liệu. */
  function statusByKey(findings) {
    const out = {};
    findings.forEach(f => (f.keys || []).forEach(k => { if (!out[k] || RANK[f.status] > RANK[out[k]]) out[k] = f.status; }));
    return out;
  }

  function sessionOf(state, res, code, autoText) {
    const v = state.v, amb = toNum(v['meta.ambT']), hum = toNum(v['meta.hum']);
    return {
      kind: kindOf(v['meta.reason']), test_date: isoDate(v['meta.date']), report_no: (state.imported && state.imported.reportNo) || null, reason: str(v['meta.reason']) || null,
      ambient_temp_c: ok(amb) ? amb : null, humidity_pct: ok(hum) ? hum : null,
      source: state.imported ? 'manual' : 'field_app', ...(state.imported ? { source_file: state.imported.file || null } : {}), template_code: code,
      conclusion: str(v['meta.conclusion']) || autoText || null, remark: str(v['meta.remark']) || null,
      summary: Object.fromEntries(Object.entries(res.sec).map(([k, s]) => [k, { status: s.status, text: s.text, counts: s.counts }])),
    };
  }

  const findingRows = res => res.findings.map(f => ({
    section: f.sec, item: f.item, location: f.loc || null, measured: f.meas || null, converted: f.conv || null, reference: f.ref || null,
    deviation: f.dev || null, limit_text: f.limit || null, status: f.status, basis: f.basis || null, note: f.note || null,
  }));

  // ---------------------------------------------------------------- QLTN
  /** Nhóm theo hạng mục để người dùng tích chọn phần cần điền. */
  function qltnGroups(list, schema, ids) {
    const secs = (schema && schema.sections) || [];
    return ['head'].concat(ids).map(id => {
      const s = secs.find(x => x.id === id);
      return { id, label: id === 'head' ? 'Đầu phiếu (nhiệt độ, độ ẩm, ghi chú, kết luận)' : s ? `${s.no}. ${s.title}` : id, n: list.filter(x => x.group === id).length };
    }).filter(g => g.n);
  }

  /** Gói dán sang QLTN (cùng định dạng với MBA để dấu trang dùng chung). serials: khóa meta của các số chế tạo ghi trên phiếu. */
  function qltnPayload(state, list, { form, pick, serials = ['meta.serial', 'meta.serialB', 'meta.serialC'] }) {
    const only = pick ? new Set(pick) : null, v = state.v || {};
    const trim = x => String(x ?? '').trim();
    return { mark: MbaQltn.MARK, ver: 1, form, serial: serials.map(k => trim(v[k])).filter(Boolean).join(', '),
      site: [trim(v['meta.project']), trim(v['meta.site'])].filter(Boolean).join(' – '), date: trim(v['meta.date']), created: new Date().toISOString(),
      values: Object.fromEntries(list.filter(x => !only || only.has(x.name)).map(x => [x.name, x.value])) };
  }

  window.TypeCommon = { sections, conclusion, placeBlocks, titleIn, statusByKey, sessionOf, findingRows, qltnGroups, qltnPayload };
})();
