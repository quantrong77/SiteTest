// Cầu nối trang React của luồng C105 (bước 2 LS, bước 5 ĐC, bước 8 BC): app.js vẽ khung <section data-react-page="…">,
// mô-đun này gom dữ liệu của biên bản đang mở (qua window.App) thành props và gọi window.ReactPages.mount.
// Tách khỏi app.js (GĐ6): chỉ đọc trạng thái qua App, ghi qua App.persist; dữ liệu dựng ở lớp nghiệp vụ (Compare, SiteReport).
(function () {
  'use strict';
  const T = () => App.type;
  const LS_SIGN = 'bbtn-mba.siteReportSign'; // tên người lập / duyệt dùng lần trước

  // Nhãn ô bảng nhập "hàng · cột" (không thẻ HTML), vd "Cao, Trung - Hạ, Vỏ · R60"
  function gridCellLabel(k) {
    let out = '';
    if (k) Common.eachGrid(App.schema, g => {
      if (out || !k.startsWith(g.id + '.')) return;
      const [rk, ck] = k.slice(g.id.length + 1).split('.');
      const r = g.rows.find(x => x.k === rk), c = g.cols.find(x => x.k === ck);
      if (r && c) out = [r.label || r.defLabel || r.k, c.label || c.defLabel || c.k].map(x => String(x).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()).join(' · ');
    });
    return out;
  }

  // Bước 2: các lần thí nghiệm trước (src/pages/history-page.tsx)
  function historyProps() {
    const state = App.state;
    return {
      serial: String(state.v['meta.serial'] || (state.cfg.ps && state.cfg.ps.A) || ''), date: String(state.v['meta.date'] || ''),
      rows: TrendInlineUI.history(), baseOf: TrendInline.baseOf, loggedIn: !!(window.DB && DB.user), sessionId: (state.db && state.db.sessionId) || null,
      // tải lịch sử từ CSDL: đang tải / lỗi (States.explain: câu dễ hiểu + việc nên làm)
      loading: !!TrendInlineUI.status().loading, loadError: TrendInlineUI.status().error ? States.explain(TrendInlineUI.status().error) : null,
    };
  }

  // Bước 5: bảng đối chiếu — Compare.table ở lớp nghiệp vụ (src/pages/compare-page.tsx)
  function compareProps() {
    const { state, res, schema } = App, FX = App.FXfile;
    let rows = [], error = '';
    try {
      const pack = T().toRows.fieldRows(state, res, schema, { withKey: true });
      const ser = new Map(pack.refs.map(r => [r.key, r.serial_no]));
      const factory = FX && T().toRows.factorySessions ? T().toRows.factorySessions(FX) : [];
      rows = Compare.table({ rows: pack.rows, serialOf: eq => ser.get(eq), history: TrendInlineUI.history(), factory,
        testDate: Common.isoDate(state.v['meta.date']) || '', sessionId: state.db && state.db.sessionId, limits: Criteria.limits() })
        .map(r => Object.assign(r, { label: gridCellLabel(r.key) }));
    } catch (e) { error = `Chưa dựng được bảng đối chiếu: ${e.message}. Chọn thiết bị ở bước 3 (KT).`; }
    return { rows, error, noFactory: !!state.cfg.noFactory };
  }

  // Bước 8: nội dung báo cáo hiện trường lấy từ biên bản đang lập; người lập / duyệt, kiến nghị lưu trong biên bản (site.*),
  // tên người lần trước làm mặc định
  function siteReportInput() {
    const { state, res, schema } = App, v = state.v, last = LocalStore.getJSON(LS_SIGN, {}) || {};
    const meta = {};
    ['site', 'project', 'serial', 'type', 'manuf', 'year', 'power', 'voltage', 'vector', 'date', 'reason', 'ambT', 'hum'].forEach(k => { meta[k] = String(v[`meta.${k}`] ?? ''); });
    const sec = (res && res.sec) || {};
    const att = [];
    if (state.att && state.att.oltc && Object.keys(state.att.oltc).length) att.push('Phụ lục chụp sóng OLTC (trong BBTN).');
    if (state.att && Object.keys(state.att).some(k => k !== 'oltc' && state.att[k] && Object.keys(state.att[k]).length)) att.push('Báo cáo / tệp đo đính kèm BBTN (phụ lục).');
    return {
      device: T().label || 'Thiết bị', meta,
      sections: schema.sections.map(s => ({ id: s.id, no: s.no, title: s.title, status: sec[s.id] && sec[s.id].status, text: sec[s.id] && sec[s.id].text, skipped: !!(sec[s.id] && sec[s.id].skipped) })),
      findings: (res && res.findings) || [],
      conditions: { noFactory: !!state.cfg.noFactory, factoryAvail: App.factoryAvail(), factoryName: App.FX ? App.FX.data.fileName : '', sessions: Readiness.sessions(TrendInlineUI.history(), v['meta.date'], state.db && state.db.sessionId) },
      conclusion: String(v['meta.conclusion'] || '').trim() || T().autoConclusion(res, schema, state) || '',
      recommend: String(v['site.recommend'] || ''), preparer: String(v['site.preparer'] ?? last.preparer ?? ''), approver: String(v['site.approver'] ?? last.approver ?? ''),
      bbtnName: `BBTN_${T().report.filePrefix}_${App.safeName(v['meta.serial'])}_${App.safeName(v['meta.date'])}.docx`,
      attachments: att, criteriaNote: Criteria.changed().length ? Criteria.changedText() : '',
    };
  }
  const separate = () => App.state.cfg.topology === 'bank1p' && App.state.cfg.reportScope === 'separate';
  function siteReportProps() {
    const state = App.state;
    return {
      input: siteReportInput(), separate: separate(), usingAuto: !String(state.v['meta.conclusion'] || '').trim(),
      onField: (k, val) => {
        state.v[`site.${k}`] = val;
        if (k === 'preparer' || k === 'approver') LocalStore.setJSON(LS_SIGN, Object.assign(LocalStore.getJSON(LS_SIGN, {}) || {}, { [k]: val }));
        App.persist();
      },
    };
  }

  // Một tệp .docx: báo cáo (section đầu) + BBTN dựng như nút Xuất BBTN
  async function exportSiteReport() {
    App.recompute();
    if (separate()) { App.toast('Báo cáo hiện trường xuất một tệp kèm BBTN chung — chọn “BBTN chung 3 pha” ở bước 3 (KT) rồi xuất lại.', 'warn'); return; }
    const built = await App.buildBbtn();
    if (!built) return;
    const input = siteReportInput();
    input.bbtnName = built.name;
    built.tpl.prependSection(SiteReport.build(input).blocks);
    const v = App.state.v;
    const name = `Bao_cao_hien_truong_${App.safeName(v['meta.serial'])}_${App.safeName(v['meta.date'])}.docx`;
    App.download(await built.tpl.toBlob(), name);
    App.toast(`Đã xuất ${name}: báo cáo đánh giá + BBTN (${built.cells} ô số liệu) trong một tệp${built.miss.length ? ` — BBTN không định vị được: ${built.miss.slice(0, 4).join(', ')}` : ''}`, built.miss.length > 0);
  }

  const PROPS = { history: historyProps, compare: compareProps, siteReport: siteReportProps };
  // Gắn trang React vào khung của trang đang mở (không phải trang React → bỏ qua)
  function mount(page, main) {
    const el = main && main.querySelector(`[data-react-page="${page}"]`);
    if (!window.ReactPages || !el || !PROPS[page]) return false;
    return ReactPages.mount(page, el, PROPS[page]());
  }

  window.ReactBridge = { mount, exportSiteReport, gridCellLabel, siteReportInput };
})();
