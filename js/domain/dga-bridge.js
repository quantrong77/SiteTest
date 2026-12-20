// Cầu nối nhận kết quả dầu từ app DGA (https://quantrong77.github.io/dga-webapp/?bridge=sitetest). Phụ lục mở DGA ở
// cửa sổ riêng; người dùng đăng nhập DGA, chọn Trạm/Thiết bị/Pha và biên bản rồi bấm "Gửi sang SiteTest". DGA gửi
// bảng kết quả và file BBTN .docx qua postMessage. File này chỉ kiểm tra và làm sạch tin nhận về (thuần, không DOM);
// mở cửa sổ và nghe tin nằm ở js/ui/appendix-ui.js.
//
// Giao thức "sitetest-dga/1":
//   DGA → SiteTest  { type: 'dga-bridge:ready', protocol }
//   SiteTest → DGA  { type: 'sitetest:hello', protocol, hint: { tram, thietBi, pha } }
//   DGA → SiteTest  { type: 'dga-bridge:result', protocol, reports: [...] }
//   SiteTest → DGA  { type: 'sitetest:ack', protocol, count }
// DGA và SiteTest có thể cùng origin (quantrong77.github.io), nên phải kiểm tra cả event.source lẫn event.origin.
(function () {
  'use strict';
  const PROTOCOL = 'sitetest-dga/1';
  const KINDS = ['dga', 'oil-mba', 'oil-ti'];
  const MAX_REPORTS = 20;
  const MAX_FILE = 20 * 1024 * 1024;
  const MAX_SECTIONS = 20;
  const MAX_ROWS = 200;

  function text(v, max) {
    if (v === null || v === undefined) return '';
    if (typeof v !== 'string' && typeof v !== 'number') return '';
    return String(v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max || 300);
  }

  function isoDate(v) {
    const s = text(v, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
  }

  function fileName(v, kind) {
    let s = text(v, 150).replace(/[\\/:*?"<>|]+/g, '-');
    if (!/\.docx$/i.test(s)) s = (s || `BBTN_${kind}`) + '.docx';
    return s;
  }

  // Tin chỉ được nhận khi đến từ đúng cửa sổ DGA đã mở và đúng origin của DGA.
  function accepts(event, popup, dgaOrigin) {
    return !!event && !!popup && event.source === popup && event.origin === dgaOrigin;
  }

  function hello(hint) {
    const h = hint || {};
    const ph = String(h.pha || '').trim().toUpperCase();
    return { type: 'sitetest:hello', protocol: PROTOCOL,
      hint: { tram: text(h.tram, 200), thietBi: text(h.thietBi, 200), pha: ['A', 'B', 'C'].includes(ph) ? ph : '' } };
  }

  function ack(count) {
    return { type: 'sitetest:ack', protocol: PROTOCOL, count: Number(count) || 0 };
  }

  function isReady(msg) {
    return !!msg && typeof msg === 'object' && msg.type === 'dga-bridge:ready' && msg.protocol === PROTOCOL;
  }

  // Làm sạch 1 biên bản; trả null nếu thiếu file .docx hợp lệ hoặc loại lạ.
  function cleanReport(r) {
    if (!r || typeof r !== 'object' || !KINDS.includes(r.kind)) return null;
    const f = r.file || {};
    const bytes = f.bytes;
    if (Object.prototype.toString.call(bytes) !== '[object ArrayBuffer]' || bytes.byteLength < 4 || bytes.byteLength > MAX_FILE) return null;
    const head = new Uint8Array(bytes, 0, 2);
    if (head[0] !== 0x50 || head[1] !== 0x4b) return null; // .docx là file zip: bắt đầu bằng "PK"
    const sections = (Array.isArray(r.sections) ? r.sections : []).slice(0, MAX_SECTIONS).map(s => ({
      title: text(s && s.title, 200),
      rows: (Array.isArray(s && s.rows) ? s.rows : []).slice(0, MAX_ROWS).map(x => ({
        item: text(x && x.item, 200), unit: text(x && x.unit, 40), value: text(x && x.value, 60),
        limit: text(x && x.limit, 200), rate: text(x && x.rate, 60), verdict: text(x && x.verdict, 120),
      })),
    }));
    const phases = (Array.isArray(r.phases) ? r.phases : []).map(p => String(p || '').toUpperCase()).filter(p => ['A', 'B', 'C'].includes(p));
    return {
      kind: r.kind, kindLabel: text(r.kindLabel, 120), tram: text(r.tram, 200), thietBi: text(r.thietBi, 200),
      sampleDate: isoDate(r.sampleDate), phases: [...new Set(phases)], overall: text(r.overall, 200),
      status: text(r.status, 200), standard: text(r.standard, 400), diagnosis: text(r.diagnosis, 600), duval: text(r.duval, 200),
      priorDate: isoDate(r.priorDate), conclusion: text(r.conclusion, 3000),
      recommendations: (Array.isArray(r.recommendations) ? r.recommendations : []).slice(0, 20).map(x => text(x, 800)).filter(Boolean),
      sections,
      file: { name: fileName(f.name, r.kind), bytes, size: bytes.byteLength },
    };
  }

  // Tin kết quả → { reports, rejected } ; null nếu không phải tin kết quả của giao thức này.
  function parseResult(msg) {
    if (!msg || typeof msg !== 'object' || msg.type !== 'dga-bridge:result' || msg.protocol !== PROTOCOL) return null;
    const list = Array.isArray(msg.reports) ? msg.reports.slice(0, MAX_REPORTS) : [];
    const reports = list.map(cleanReport).filter(Boolean);
    return { reports, rejected: list.length - reports.length };
  }

  // Ngày yyyy-mm-dd → dd/mm/yyyy (cột Ngày lấy mẫu ở Phụ lục hiển thị như BBTN)
  function vnDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
  }

  // Mục att.oil.items cho 1 biên bản nhận từ DGA. sum = Appendix.oilSummary() của chính file .docx (số chế tạo, ...).
  function toOilItem(report, sum, id, now) {
    const s = sum || {};
    return {
      id, name: report.file.name, size: report.file.size, importedAt: now || new Date().toISOString(),
      kind: report.kind === 'dga' ? 'dga' : 'oil', title: s.title || '', serial: s.serial || '',
      sampleDate: s.sampleDate || vnDate(report.sampleDate), project: s.project || report.tram,
      conclusion: report.conclusion ? [report.conclusion] : (s.conclusion || []), use: true, source: 'dga-app',
      dga: {
        kind: report.kind, kindLabel: report.kindLabel, tram: report.tram, thietBi: report.thietBi, phases: report.phases,
        sampleDate: report.sampleDate, overall: report.overall, status: report.status, standard: report.standard,
        diagnosis: report.diagnosis, duval: report.duval, priorDate: report.priorDate,
        recommendations: report.recommendations, sections: report.sections,
      },
    };
  }

  window.DgaBridge = { PROTOCOL, KINDS, MAX_FILE, accepts, hello, ack, isReady, parseResult, cleanReport, toOilItem, vnDate };
})();
