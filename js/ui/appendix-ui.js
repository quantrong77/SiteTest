// Trang phụ lục BBTN: quản lý đồ thị OLTC, báo cáo SFRA và phép đo DFR.
// Trang "Phụ lục BBTN": chụp sóng OLTC và báo cáo SFRA — mở SFRA Analyzer để phân tích, tải báo cáo Word
// về rồi nạp vào đây; khi xuất BBTN báo cáo được nối nguyên văn thành phụ lục. File báo cáo giữ trong kho file của
// trình duyệt (FileStore), đi kèm file .json khi lưu và lên Storage khi lưu CSDL.
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  let opened = { id: null, doc: null }; // báo cáo SFRA đã mở (DocxTemplate)

  const kb = n => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} kB`);
  const when = iso => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleString('vi-VN'); };
  // Cầu nối app DGA (js/domain/dga-bridge.js): cửa sổ DGA đang mở, origin của DGA, biên bản nhận kết quả, ghi chú trạng thái
  const bridge = { popup: null, origin: '', state: null, A: null, note: '', busy: false, listening: false };

  // Bảng kết quả DGA gửi kèm file (chỉ để xem; file .docx mới là phụ lục được nối)
  function dgaResultHTML(x, esc) {
    const d = x.dga || {};
    const extra = [d.status && `Trạng thái: ${d.status}`, d.standard && `Tiêu chuẩn: ${d.standard}`, d.diagnosis && `Chẩn đoán tỷ số khí: ${d.diagnosis}`,
      d.duval && `Tam giác Duval: ${d.duval}`, d.priorDate && `So với lần lấy mẫu ${DgaBridge.vnDate(d.priorDate)}`].filter(Boolean);
    const hasRate = (d.sections || []).some(s => s.rows.some(r => r.rate));
    const table = s => `<table class="ftable appx-dga-table"><caption>${esc(s.title)}</caption><thead><tr><th>Hạng mục</th><th>Đơn vị</th><th>Kết quả</th><th>Tiêu chuẩn</th>${hasRate ? '<th>Tốc độ</th>' : ''}<th>Đánh giá</th></tr></thead><tbody>${
      s.rows.map(r => `<tr><td>${esc(r.item)}</td><td>${esc(r.unit)}</td><td>${esc(r.value)}</td><td>${esc(r.limit)}</td>${hasRate ? `<td>${esc(r.rate)}</td>` : ''}<td>${esc(r.verdict)}</td></tr>`).join('')}</tbody></table>`;
    return `<details class="appx-dga"><summary>Kết quả từ app DGA: ${esc(d.kindLabel || x.name)}${d.thietBi ? ` · ${esc(d.thietBi)}` : ''}${d.phases && d.phases.length ? ` · pha ${esc(d.phases.join(', '))}` : ''} · ${esc(x.sampleDate || '')} · <b>${esc(d.overall || '—')}</b></summary>
      ${extra.length ? `<ul class="appx-dga-meta">${extra.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <div class="ftable-wrap">${(d.sections || []).map(table).join('')}</div>
      ${d.recommendations && d.recommendations.length ? `<p><b>Khuyến cáo:</b></p><ul>${d.recommendations.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</details>`;
  }

  function bridgeSay(text) {
    bridge.note = text;
    const el = document.querySelector('[data-oil-bridge-status]');
    if (el) el.textContent = text;
  }

  // Địa chỉ app DGA. Chỉ khi chạy thử trên máy (localhost) mới cho đổi qua localStorage 'sitetest.dgaUrl'.
  function dgaBridgeUrl() {
    let base = Appendix.DGA_URL;
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      base = LocalStore.get('sitetest.dgaUrl') || base;
    }
    const u = new URL(base, location.href);
    u.searchParams.set('bridge', 'sitetest');
    return u;
  }

  function openDgaBridge(A) {
    const u = dgaBridgeUrl();
    bridge.origin = u.origin; bridge.state = A.state; bridge.A = A;
    if (!bridge.listening) { window.addEventListener('message', onBridgeMessage); bridge.listening = true; }
    // Không dùng noopener: DGA cần window.opener để gửi kết quả về.
    bridge.popup = window.open(u.href, 'sitetest-dga-bridge');
    if (!bridge.popup) return A.toast('Trình duyệt chặn cửa sổ app DGA. Cho phép cửa sổ bật lên với trang này rồi bấm lại.', true);
    try { bridge.popup.focus(); } catch (_) { /* bỏ qua */ }
    bridgeSay('Đã mở app DGA. Đăng nhập, chọn biên bản rồi bấm “Gửi sang SiteTest” ở cửa sổ đó.');
  }

  async function onBridgeMessage(e) {
    if (!DgaBridge.accepts(e, bridge.popup, bridge.origin)) return;
    const A = bridge.A, st = A.state;
    if (DgaBridge.isReady(e.data)) {
      bridge.popup.postMessage(DgaBridge.hello({ tram: st.v['meta.project'], thietBi: st.v['meta.site'] }), bridge.origin);
      bridgeSay('App DGA đã sẵn sàng. Chọn biên bản rồi bấm “Gửi sang SiteTest”.');
      return;
    }
    const res = DgaBridge.parseResult(e.data);
    if (!res || bridge.busy) return;
    if (st !== bridge.state) {
      bridgeSay('Biên bản đang mở đã đổi từ lúc mở app DGA. Bấm “Lấy từ app DGA” lại để gửi vào biên bản này.');
      return A.toast('Không nhận kết quả DGA: biên bản đang mở đã đổi.', true);
    }
    bridge.busy = true;
    try {
      let added = 0;
      for (const r of res.reports) {
        if (await addOilDoc(r.file.name, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', r.file.bytes, A,
          (sum, id) => DgaBridge.toOilItem(r, sum, id))) added++;
      }
      if (bridge.popup && !bridge.popup.closed) bridge.popup.postMessage(DgaBridge.ack(added), bridge.origin);
      A.persist(); A.render();
      const msg = `Đã nhận ${added} biên bản từ app DGA${res.rejected ? `; bỏ ${res.rejected} biên bản không có file hợp lệ` : ''}.`;
      bridgeSay(msg); A.toast(msg, !added);
    } finally {
      bridge.busy = false;
    }
  }
  // phụ lục PDF (PdfAppendixUI) lưu đuôi .pdf, báo cáo Word .docx
  const storagePath = (st, id, type) => `${st.v['meta.serial'] || 'MBA'}/${st.db.sessionId}/appendix/${id}.${/pdf/i.test(type || '') ? 'pdf' : 'docx'}`;
  const attached = st => [st.att && st.att.fra, st.att && st.att.scDoc, st.att && st.att.bctFile, ...((st.att && st.att.oil && st.att.oil.items) || []),
    ...((st.att && st.att.pdfAppx) || [])].filter(Boolean);

  function shortCircuitHTML(A) {
    const st = A.state, esc = A.esc;
    const rows = st.att && st.att.shortCircuit && st.att.shortCircuit.rows || [];
    const results = Appendix.shortCircuitResults(st, A.FX);
    const layout = st.cfg.template === 'custom' ? st.cfg.layout : st.cfg.template || '1P';
    const is3Phase = ['3P', '110'].includes(layout);
    const number = (row, key, label) => `<div class="field"><label>${label}</label><input type="text" inputmode="decimal" data-sc-field="${key}" data-id="${esc(row.id)}" aria-label="${label}" value="${esc(row[key] ?? '')}"></div>`;
    const text = (row, key, label) => `<div class="field"><label>${label}</label><input type="text" data-sc-field="${key}" data-id="${esc(row.id)}" aria-label="${label}" value="${esc(row[key] ?? '')}"></div>`;
    const cardOf = (row, i) => {
      const result = results[i] || {};
      return `<div class="appx-file"><div class="appx-file-head"><b>Phép đo ${i + 1} · ${row.phase ? `pha ${esc(row.phase)} · ` : ''}${esc(row.pair || 'chưa chọn cặp cuộn')} · nấc ${esc(row.tap || '—')}</b>${row.src === 'xls' ? ' <span class="badge st-info">từ Excel</span>' : ''}<span class="spacer"></span><button class="btn small danger" data-act="appxScDel" data-id="${esc(row.id)}" aria-label="Xóa phép đo ${i + 1}">${Icons.svg('x')}</button></div>
      <div class="fields">
        <div class="field"><label>Cặp cuộn dây</label><select data-sc-field="pair" data-id="${esc(row.id)}" aria-label="Cặp cuộn dây phép đo ${i + 1}">${Appendix.shortCircuitPairs.map(x => `<option value="${x}" ${row.pair === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
        ${text(row, 'tap', 'Nấc phân áp')}
        ${is3Phase ? `<div class="field"><label>Pha</label><select data-sc-field="phase" data-id="${esc(row.id)}" aria-label="Pha phép đo ${i + 1}"><option value="">Không áp dụng / tổng 3 pha</option>${['A', 'B', 'C'].map(x => `<option value="${x}" ${row.phase === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>` : ''}
        <div class="field"><label>Trường hợp</label><select data-sc-field="testCase" data-id="${esc(row.id)}" aria-label="Trường hợp thí nghiệm"><option value="new" ${result.testCase === 'new' ? 'selected' : ''}>Sau lắp đặt mới</option><option value="overhaul" ${result.testCase === 'overhaul' ? 'selected' : ''}>Sau đại tu</option><option value="operation" ${result.testCase === 'operation' ? 'selected' : ''}>Trong vận hành</option></select></div>
        <div class="field"><label>Vị trí nấc</label><select data-sc-field="tapRole" data-id="${esc(row.id)}" aria-label="Vị trí nấc"><option value="main" ${result.tapRole === 'main' ? 'selected' : ''}>Nấc chính</option><option value="other" ${result.tapRole === 'other' ? 'selected' : ''}>Nấc khác</option></select></div>
        ${number(row, 'tempC', 'Nhiệt độ đo (°C)')}${number(row, 'frequencyHz', 'Tần số đo (Hz)')}${number(row, 'ratedFrequencyHz', 'Tần số định mức (Hz)')}
        ${number(row, 'ratedVoltageKV', 'Điện áp định mức Un (kV)')}${number(row, 'ratedCurrentA', 'Dòng điện định mức In (A)')}
        <div class="field"><label>Điện áp thử U</label><input type="text" inputmode="decimal" list="scVoltageChoices" data-sc-field="testVoltage" data-id="${esc(row.id)}" aria-label="Điện áp thử U" value="${esc(row.testVoltage ?? row.testVoltageKV ?? '')}"></div>
        <div class="field"><label>Đơn vị U thử</label><select data-sc-field="testVoltageUnit" data-id="${esc(row.id)}" aria-label="Đơn vị điện áp thử"><option value="V" ${(row.testVoltageUnit || (row.testVoltageKV !== undefined ? 'kV' : 'V')) === 'V' ? 'selected' : ''}>V</option><option value="kV" ${(row.testVoltageUnit || (row.testVoltageKV !== undefined ? 'kV' : 'V')) === 'kV' ? 'selected' : ''}>kV</option></select></div>
        ${number(row, 'testCurrentA', 'Dòng điện đo I (A)')}${number(row, 'powerKw', 'Công suất đo P (kW)')}${number(row, 'copperLossKw', 'Thành phần PI²R (kW)')}
        <div class="field"><label>Vật liệu dây dẫn</label><select data-sc-field="tempFactor" data-id="${esc(row.id)}" aria-label="Vật liệu dây dẫn"><option value="">Chưa xác định</option><option value="235" ${String(row.tempFactor) === '235' ? 'selected' : ''}>Đồng (K = 235)</option><option value="225" ${String(row.tempFactor) === '225' ? 'selected' : ''}>Nhôm (K = 225)</option></select></div>
        ${number(row, 'reportTempC', 'Nhiệt độ Pk Test Report (°C)')}
        <div class="field"><label>Uk thí nghiệm (%) (để trống: tính từ U, I)</label><input type="text" inputmode="decimal" data-sc-field="ukPct" data-id="${esc(row.id)}" aria-label="Uk thí nghiệm phép đo ${i + 1}" value="${esc(row.ukPct ?? '')}" placeholder="${result.ukCalcPct != null ? esc(result.ukCalcPct.toFixed(3).replace('.', ',')) : 'nhập hoặc tính từ U, I'}"${result.ukCalcPct != null && result.ukGiven != null ? ` title="${esc(`Tính từ U, I: ${result.ukCalcPct.toFixed(3).replace('.', ',')} %`)}"` : ''}></div>
        ${number(row, 'factoryUkPct', 'Uk% xuất xưởng (để trống: theo Test Report)')}
        ${result.testCase === 'new' ? number(row, 'nameplateUkPct', 'Uk nhãn máy (%)') : number(row, 'initialUkPct', 'Uk ban đầu (%)')}
      </div></div>`;
    };
    const cards = rows.map(cardOf).join('');
    const xlsN = rows.filter(r => r.src === 'xls').length;
    const manualCards = rows.map((r, i) => (r.src === 'xls' ? '' : cardOf(r, i))).join('');
    const xlsCards = rows.map((r, i) => (r.src === 'xls' ? cardOf(r, i) : '')).join('');
    return scDocHTML(A) + `<section class="appx-card"><div class="appx-head"><h3>Số liệu thí nghiệm ngắn mạch</h3>${rows.length ? `<span class="badge st-info">${rows.length} phép đo</span>` : '<span class="badge st-none">Chưa có số liệu</span>'}</div>
      <p>Test Report đang dùng: ${esc(A.FX && A.FX.data.fileName || 'chưa nạp')}. Nhập điện áp thử theo V hoặc kV; có thể nhập 67 V, 220 V, 380 V hoặc giá trị khác. App quy đổi kết quả về Un và In.</p>
      <div class="row-actions"><button class="btn primary" data-act="appxScAdd">Thêm phép đo</button>${rows.length ? '<button class="btn small danger" data-act="appxScClear">Xóa toàn bộ phép đo</button>' : ''}</div>
      ${cards ? (xlsN ? `${manualCards}<details class="sc-xls-cards"><summary>${xlsN} thẻ phép đo đọc từ file Excel (U, I, Uđm, Iđm, nhiệt độ, tần số…) — bấm để xem / sửa chi tiết</summary>${xlsCards}</details>` : cards)
        : '<p>Thêm phép đo để nhập cặp cuộn dây, nấc, pha và thông số đo.</p>'}
      <datalist id="scVoltageChoices"><option value="67"></option><option value="220"></option><option value="380"></option></datalist>
      <p class="hint-text" data-notip>Ghi cặp cuộn dây, nấc, pha, nhiệt độ, tần số, U, I và P. Kết quả so sánh nằm trong tab Đánh giá.${Tip.icon(`Khai báo PI²R và vật liệu dây dẫn nếu cần quy đổi Pk theo nhiệt độ Test Report.`)}</p></section>`;
  }

  function render(A) {
    const st = A.state, esc = A.esc, att = st.att || {}, fra = att.fra, oils = att.oil && att.oil.items || [], osc = att.oltc || {};
    const labels = Object.fromEntries(Appendix.list(st).map(a => [a.kind, a.label]));
    const bridgeNote = bridge.note;
    const oilLabels = Object.fromEntries(Appendix.list(st).filter(a => a.kind === 'oil').map(a => [a.id, a.label]));
    const phases = Object.keys(osc).sort();
    let h = '<div class="panel-head ph"><span class="secno">PL</span><div class="ph-title"><h2>Phụ lục BBTN</h2><span class="en">Appendices</span></div></div>';
    h += '<p class="hint-text">Khi xuất BBTN .docx, các phụ lục dưới đây được nối sau biên bản; mỗi phụ lục bắt đầu trang mới và đánh số trang riêng.</p>';

    h += `<section class="appx-card"><div class="appx-head"><h3>Chụp sóng OLTC</h3>${labels.oltc ? `<span class="badge st-pass">${labels.oltc}</span>` : '<span class="badge st-none">Chưa có</span>'}</div>`
      + (phases.length
        ? `<p>${phases.map(ph => `Pha ${ph}: ${osc[ph].rows.length || osc[ph].waves.length} lần chuyển nấc`).join(' · ')}. Bảng số liệu và đồ thị dựng từ file Haefely 2293.</p>`
        : '<p>Nhập file .csv và .bin của Haefely 2293 ở hạng mục OLTC để có phụ lục chụp sóng.</p>')
      + '<div class="row-actions"><button class="btn" data-nav="oltc">Mở hạng mục OLTC</button></div></section>';

    h += `<section class="appx-card"><div class="appx-head"><h3>Đáp ứng tần số quét (SFRA)</h3>${fra ? `<span class="badge st-pass">${labels.fra}</span>` : '<span class="badge st-none">Chưa có</span>'}</div>
      <ol class="appx-steps">
        <li><div><b>Phân tích trên SFRA Analyzer.</b> Nạp file đo baseline và lần đo (.frax, .sfra, .csv), bấm <i>Xác nhận và tính</i>, rồi ở mục <i>Báo cáo</i> tải báo cáo Word (.docx). Số liệu đo được xử lý ngay trong trình duyệt, không tải lên máy chủ.</div>
          <a class="btn primary" href="${Appendix.SFRA_URL}" target="_blank" rel="noopener">Mở SFRA Analyzer</a></li>
        <li><div><b>Nạp báo cáo vào BBTN.</b> Chọn file .docx vừa tải; nội dung báo cáo (bảng tổng hợp, giản đồ Bode, kết luận) được nối nguyên văn thành phụ lục.</div>
          <button class="btn${fra ? '' : ' primary'}" data-act="appxLoadFra">${fra ? 'Thay báo cáo SFRA…' : 'Nạp báo cáo SFRA (.docx)…'}</button></li>
      </ol>`;
    if (fra) {
      h += `<div class="appx-file"><div class="appx-file-head"><b>${esc(fra.name)}</b><span>${kb(fra.size)} · nạp lúc ${esc(when(fra.importedAt))}</span><span data-frafile class="badge st-none">Đang kiểm tra file…</span>
          <span class="spacer"></span><button class="btn small danger" data-act="appxDelFra">Bỏ phụ lục SFRA</button></div>
        <dl class="kv"><dt>Tiêu đề báo cáo</dt><dd>${esc(fra.title || '—')}</dd><dt>Số phép đo</dt><dd>${fra.measurements || '—'}</dd>
        <dt>Kết luận</dt><dd>${fra.conclusion && fra.conclusion.length ? fra.conclusion.map(esc).join('<br>') : '—'}</dd></dl></div>`;
    }
    h += '</section>';
    const serials = [...new Set([st.v['meta.serial'], ...Object.values(st.cfg.ps || {})].filter(Boolean))].join(' / ');
    h += `<section class="appx-card" id="appx-oil"><div class="appx-head"><h3>Dầu MBA — DGA và lý hóa dầu</h3></div>
      <ol class="appx-steps"><li><div><b>Lấy kết quả từ app DGA.</b> App DGA mở ở cửa sổ mới. Đăng nhập, chọn trạm, thiết bị, pha và biên bản rồi bấm “Gửi sang SiteTest”. Bảng kết quả và file BBTN .docx được đưa thẳng vào đây.</div>
        <div class="row-actions"><button class="btn${oils.length ? '' : ' primary'}" data-act="appxOilBridge">Lấy từ app DGA</button><button class="btn" data-act="appxOilCopy">Chép số chế tạo</button></div>
        <p class="appx-bridge-status" data-oil-bridge-status role="status" aria-live="polite">${esc(bridgeNote)}</p></li>
        <li><div><b>Hoặc nạp file BBTN dầu đã xuất.</b> Có thể chọn nhiều file DGA và lý hóa dầu; các file được nối nguyên văn thành phụ lục riêng. Muốn tự xuất file: <a href="${Appendix.dgaLink(st.v['meta.serial'])}" target="_blank" rel="noopener">mở app DGA</a>.</div><button class="btn" data-act="appxOilLoad">Nạp BBTN dầu (.docx)…</button></li></ol>
      ${oils.length ? `<div class="ftable-wrap"><table class="ftable"><thead><tr><th>Tên file</th><th>Loại</th><th>Số chế tạo</th><th>Ngày lấy mẫu</th><th>Kết luận</th><th>Nối vào BBTN</th><th>Phụ lục</th><th></th></tr></thead><tbody>${oils.map(x => `<tr><td><span data-oilfile="${esc(x.id)}" class="badge st-none">Đang kiểm tra file…</span><br>${esc(x.name)}</td><td>${x.kind === 'dga' ? 'DGA' : x.kind === 'oil' ? 'Lý hóa dầu' : 'Không nhận dạng'}</td><td>${esc(x.serial || '—')}</td><td>${esc(x.sampleDate || '—')}</td><td>${esc((x.conclusion || []).join(' ') || '—')}</td><td><input type="checkbox" aria-label="Nối ${esc(x.name)} vào BBTN" data-oil-use="${esc(x.id)}" ${x.use !== false ? 'checked' : ''}></td><td>${oilLabels[x.id] ? `<span class="badge st-pass">${oilLabels[x.id]}</span>` : '—'}</td><td><button class="btn small danger" data-act="appxOilDel" data-id="${esc(x.id)}">Bỏ</button></td></tr>`).join('')}</tbody></table></div>${oils.filter(x => x.dga).map(x => dgaResultHTML(x, esc)).join('')}` : '<p>Chưa nạp BBTN dầu.</p>'}</section>`;
    const dfr = att.dfr && att.dfr.items || [];
    h += `<section class="appx-card"><div class="appx-head"><h3>Đáp ứng tần số điện môi sứ đầu vào (DFR)</h3>${labels.dfr ? `<span class="badge st-pass">${labels.dfr}</span>` : '<span class="badge st-none">Chưa có</span>'}</div>
      <p>Nạp file DIRANA: CSV hoặc Excel xuất từ Primary Test Manager (mỗi sứ một sheet “SU 500”, “SU 220”, “SU TT”, “SU 35.1”…, pha theo tên job / tên file, vd “Bushing_Pha B.xlsx”); chỉ trình bày số liệu đo, không đánh giá đạt/không đạt.</p><div class="row-actions"><button class="btn" data-act="dfrFiles">Nạp file .csv / .xlsx…</button><button class="btn" data-act="dfrFolder">Nạp cả thư mục…</button>${dfr.length ? '<button class="btn small danger" data-act="dfrClear">Bỏ phụ lục DFR</button>' : ''}</div>
      ${dfr.length ? `<div class="ftable-wrap"><table class="ftable"><thead><tr><th>Phép đo</th><th>Ngày đo</th><th>Phía</th><th>Pha</th><th>15 Hz: tan / C</th><th>400 Hz: tan / C</th><th>Dùng</th><th></th></tr></thead><tbody>${dfr.slice().sort((a,b)=>{const rank=x=>({HV:0,MV:1,N:2,LV1:3,LV2:4}[x]??5);return rank(a.side)-rank(b.side)||Dfr.PHASES.indexOf(a.phase)-Dfr.PHASES.indexOf(b.phase)||Dfr.dateKey(a.date).localeCompare(Dfr.dateKey(b.date));}).map(m=>{const a=Dfr.at(m,15),b=Dfr.at(m,400), id=esc(m.id); const dec=x=>Number(x).toFixed(2).replace('.', (A.state.cfg.decSep||',')==='.'?'.':',');return `<tr><td>${esc(m.name)}</td><td>${esc(m.date)}</td><td><select aria-label="Phía của ${esc(m.name)}" data-dfr="side" data-id="${id}"><option value="">—</option>${Dfr.SIDES.map(x=>`<option ${m.side===x?'selected':''}>${x}</option>`).join('')}</select></td><td><select aria-label="Pha của ${esc(m.name)}" data-dfr="phase" data-id="${id}"><option value="">—</option>${Dfr.PHASES.map(x=>`<option ${m.phase===x?'selected':''}>${x}</option>`).join('')}</select></td><td>${a?`${dec(a.tan)} / ${dec(a.c)}`:'—'}</td><td>${b?`${dec(b.tan)} / ${dec(b.c)}`:'—'}</td><td><input type="checkbox" aria-label="Dùng phép đo ${esc(m.name)}" data-dfr="use" data-id="${id}" ${m.use?'checked':''}></td><td><button class="btn small danger" data-act="dfrDelete" data-id="${id}" aria-label="Xóa phép đo">${Icons.svg('x')}</button></td></tr>`}).join('')}</tbody></table></div><div class="dfr-preview">${Dfr.SIDES.filter(s=>Dfr.table(dfr).some(row=>row.side===s)).map(s=>`<div><b>Đồ thị xếp chồng — ${s}</b><canvas data-dfr-preview="${s}" aria-label="Đồ thị DFR phía ${s}"></canvas></div>`).join('')}</div>` : '<p>Chưa nạp phép đo DFR.</p>'}</section>`;
    // DFR cách điện cuộn dây: nạp ở mục độ ẩm cách điện rắn; ở đây chỉ tóm tắt và mở mục đó
    const dfrw = DfrW.chosen(((att.dfrw || {}).items) || []);
    h += `<section class="appx-card"><div class="appx-head"><h3>Đáp ứng tần số điện môi cách điện cuộn dây (độ ẩm cách điện rắn)</h3>${labels.dfrw ? `<span class="badge st-pass">${labels.dfrw}</span>` : '<span class="badge st-none">Chưa có</span>'}</div>
      <p>${dfrw.length ? `Đồ thị tgδ theo tần số: ${dfrw.map(m => esc(DfrW.title(m))).join(', ')}.` : 'Chưa có phép đo — nạp file CSV DIRANA ở mục độ ẩm cách điện rắn (CHL, CLT; MBA tự ngẫu: CHT).'}</p>
      <div class="row-actions"><button class="btn${dfrw.length ? '' : ' primary'}" data-nav="moisture">Mở mục độ ẩm cách điện rắn</button></div></section>`;
    return `<section class="panel appx">${h}</section>`;
  }

  // Sau khi vẽ: kiểm tra file báo cáo còn trong kho của trình duyệt
  // Bảng Uk của các thẻ phép đo tạo từ Excel: mỗi pha · cặp cuộn một bảng (nấc theo hàng), Uk thí nghiệm / Uk xuất xưởng sửa
  // được (ghi vào đúng thẻ), ΔUk và đánh giá Điều 35; cuối bảng: độ lệch Uk giữa các pha theo cặp cuộn · nấc
  function scCardsTableHTML(A) {
    const st = A.state, esc = A.esc, rows = ((st.att || {}).shortCircuit || {}).rows || [];
    const res = Appendix.shortCircuitResults(st, A.FX), L = Criteria.limits();
    const f = (x, n) => (x === null || x === undefined || !Number.isFinite(Number(x)) ? '—' : Number(x).toFixed(n).replace('.', ','));
    const ST = { pass: 'Đạt', fail: 'Không đạt', warn: 'Cần xem xét', na: '—' };
    const items = rows.map((row, i) => ({ row, x: res[i] || {} })).filter(o => o.row.src === 'xls');
    if (!items.length) return '';
    const groups = new Map();
    items.forEach(o => { const k = `${o.row.phase || ''}|${o.row.pair || ''}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); });
    const inp = (o, key, label) => {
      const fileV = key === 'factoryUkPct' ? o.row.factoryUkFile : undefined;
      const edited = key === 'factoryUkPct' ? String(o.row[key] ?? '') !== String(fileV ?? '') : false;
      return `<input class="sc-ed${edited ? ' is-edited' : ''}" type="text" inputmode="decimal" data-sc-field="${key}" data-id="${esc(o.row.id)}" value="${esc(o.row[key] ?? '')}" placeholder="${key === 'ukPct' && o.x.ukCalcPct != null ? esc(f(o.x.ukCalcPct, 3)) : key === 'factoryUkPct' && o.x.refUkPct != null ? esc(f(o.x.refUkPct, 3)) : 'nhập'}" aria-label="${esc(`${label} pha ${o.row.phase || ''} ${o.row.pair || ''} nấc ${o.row.tap || '—'}`)}">`;
    };
    const tables = Array.from(groups.values()).map(list => {
      const r0 = list[0].row;
      const body = list.map(o => {
        const x = o.x, cls = x.ukStatus === 'fail' ? ' class="num flag-fail"' : ' class="num"';
        return `<tr><td>${esc(o.row.tap || '—')}</td><td class="num">${esc(o.row.testVoltage || '—')}</td><td class="num">${esc(o.row.testCurrentA || '—')}</td>
          <td class="num">${inp(o, 'ukPct', 'Uk thí nghiệm')}</td><td class="num">${inp(o, 'factoryUkPct', 'Uk xuất xưởng')}</td>
          <td${cls}>${x.deltaUkPct != null ? `${x.deltaUkPct > 0 ? '+' : ''}${f(x.deltaUkPct, 2)} %` : '—'}</td><td><span class="badge st-${x.ukStatus || 'none'}">${ST[x.ukStatus] || '—'}</span></td></tr>`;
      }).join('');
      return `<div class="ftable-wrap"><table class="ftable sc-check"><caption>Pha ${esc(r0.phase || '?')}${(st.cfg.ps || {})[r0.phase] ? ` · ${esc(st.cfg.ps[r0.phase])}` : ''} · ${esc(r0.pair || '')}</caption>
        <thead><tr><th>Nấc</th><th>U thử (V)</th><th>I thử (A)</th><th>Uk thí nghiệm (%)</th><th>Uk xuất xưởng (%)</th><th>ΔUk</th><th>Đánh giá</th></tr></thead><tbody>${body}</tbody></table></div>`;
    }).join('');
    // độ lệch Uk giữa các pha theo cặp cuộn · nấc
    const seen = new Set(), phRows = [];
    items.forEach(o => {
      const k = `${o.row.pair}|${o.row.tap}`;
      if (seen.has(k) || o.x.phaseValues === undefined) return;
      seen.add(k);
      const v = o.x.phaseValues || {};
      phRows.push(`<tr><td>${esc(o.row.pair || '')}</td><td>${esc(o.row.tap || '—')}</td>${['A', 'B', 'C'].map(p => `<td class="num">${f(v[p], 3)}</td>`).join('')}
        <td class="num${o.x.phaseStatus === 'fail' ? ' flag-fail' : ''}">${o.x.phaseDeltaPct != null ? `${f(o.x.phaseDeltaPct, 2)} %` : '—'}</td><td><span class="badge st-${o.x.phaseStatus || 'none'}">${ST[o.x.phaseStatus] || '—'}</span></td></tr>`);
    });
    const phase = phRows.length ? `<div class="ftable-wrap"><table class="ftable sc-check"><caption>Độ lệch Uk giữa các pha (≤ ${L.UK_PHASE} % trung bình 3 pha, Điều 35)</caption>
      <thead><tr><th>Cặp cuộn</th><th>Nấc</th><th>Uk pha A (%)</th><th>Uk pha B (%)</th><th>Uk pha C (%)</th><th>Độ lệch</th><th>Đánh giá</th></tr></thead><tbody>${phRows.join('')}</tbody></table></div>` : '';
    const cond = items.some(o => o.x.sameFrequency === false || o.x.currentAdequate === false)
      ? `<p class="hint-text">Dòng thử nhỏ hơn ${L.SC_CURRENT_MIN} % In (hoặc tần số thử khác định mức): ΔUk, độ lệch pha vượt ngưỡng → Không đạt; trong ngưỡng → Cần xem xét (QĐ 1387 Điều 26).</p>` : '';
    return `<p class="hint-text" data-notip>ΔUk = (Uk thí nghiệm − Uk xuất xưởng) / Uk xuất xưởng × 100 (|ΔUk| ≤ ${L.UK_DEV} %, Điều 35).${Tip.icon(`Uk thí nghiệm và Uk xuất xưởng đọc từ file theo pha, cặp cuộn, nấc — sửa trực tiếp trong bảng (chỉ đổi đúng ô đó); để trống Uk thí nghiệm thì tính từ U, I; để trống Uk xuất xưởng thì lấy theo Test Report.`)}</p>${cond}${tables}${phase}`;
  }

  // Phụ lục ngắn mạch dạng Word của đơn vị (vd mẫu 3 pha rời chung BBTN): nối nguyên văn sau BBTN
  function scDocHTML(A) {
    const st = A.state, esc = A.esc, d = st.att && st.att.scDoc, x = st.att && st.att.scXls;
    const label = d && (Appendix.list(st).find(a => a.kind === 'scDoc') || {}).label;
    const mism = d ? Appendix.scDocMismatch(d.phases, st.cfg.ps) : [];
    const body = d ? `<div class="ftable-wrap"><table class="ftable"><thead><tr><th>Tên file</th><th>Máy trong file</th><th>Nối vào BBTN</th><th>Phụ lục</th><th></th></tr></thead><tbody>
        <tr><td><span data-scdocfile class="badge st-none">Đang kiểm tra file…</span><br>${esc(d.name)}</td>
        <td>${(d.phases || []).map(p => `Pha ${esc(p.phase)}${p.serial ? ` · ${esc(p.serial)}` : ''}`).join('<br>') || '—'}</td>
        <td><input type="checkbox" data-scdoc-use aria-label="Nối ${esc(d.name)} vào BBTN" ${d.use !== false ? 'checked' : ''}></td>
        <td>${label ? `<span class="badge st-pass">${esc(label)}</span>` : '—'}</td>
        <td><button class="btn small danger" data-act="appxScDocDel" aria-label="Bỏ phụ lục ngắn mạch">Bỏ</button></td></tr></tbody></table></div>
        ${scCheckHTML(d, esc, A)}
        ${mism.length ? `<div class="callout warn">Số chế tạo trong file khác mục 0: ${mism.map(m => `pha ${esc(m.phase)} file ghi ${esc(m.file)}, biên bản ${esc(m.form)}`).join('; ')}. Kiểm tra lại file trước khi xuất BBTN.</div>` : ''}`
      : '<p>Chưa nạp phụ lục ngắn mạch.</p>';
    const xMism = x ? Appendix.scDocMismatch(Object.entries(x.serials || {}).map(([phase, serial]) => ({ phase, serial })), st.cfg.ps) : [];
    const xls = x ? `<div class="appx-file"><div class="appx-file-head"><b>Excel: ${esc(x.name)}</b><span>${x.tables.length} bảng · pha ${esc((x.phases || []).join(', '))} · ${Object.keys(x.ukRef || {}).length} giá trị Uk xuất xưởng · nạp lúc ${esc(when(x.importedAt))}</span>
        <span class="spacer"></span><button class="btn small danger" data-act="appxScXlsDel" aria-label="Bỏ số liệu Excel ngắn mạch">Bỏ</button></div>
        <p class="hint-text">${x.cards ? `Đã đọc ${((st.att.shortCircuit || {}).rows || []).filter(r => r.src === 'xls').length} phép đo (bảng dưới; chi tiết U, I, Uđm, Iđm, nhiệt độ, tần số ở các thẻ <b>Phép đo</b> mục “Số liệu thí nghiệm ngắn mạch”); đánh giá và bảng xuất BBTN theo các phép đo này.${d ? ' Phụ lục Word vẫn được nối nguyên văn; Uk xuất xưởng trong Excel đã điền vào cột “Uk xuất xưởng” của phụ lục.' : ''}`
          : d ? 'Đang có phụ lục Word: đánh giá theo số liệu phụ lục Word; Uk xuất xưởng trong Excel đã điền vào cột “Uk xuất xưởng”.' : 'Không kèm phụ lục Word: số liệu Excel dùng để đánh giá và ghi thành bảng ở mục ngắn mạch khi xuất BBTN.'}</p>
        ${xMism.length ? `<div class="callout warn">Số chế tạo trong file Excel khác mục 0: ${xMism.map(m => `pha ${esc(m.phase)} file ghi ${esc(m.file)}, biên bản ${esc(m.form)}`).join('; ')}.</div>` : ''}
        ${x.cards ? scCardsTableHTML(A) : d ? '' : scCheckHTML(x, esc, A)}</div>` : '';
    return `<section class="appx-card" id="appx-scdoc"><div class="appx-head"><h3>Số liệu / phụ lục thí nghiệm ngắn mạch (Word, Excel)</h3></div>
      <p>Nạp file Word kết quả ngắn mạch của đơn vị (vd mẫu MBA 3 pha rời chung BBTN: mỗi pha một phần, bảng U, I, tổng trở, Zk theo nấc). Khi xuất BBTN chung, file được nối nguyên văn thành phụ lục; dòng “PHỤ LỤC” đầu file đổi theo số phụ lục. BBTN tách riêng từng pha không kèm file này.</p>
      <div class="row-actions"><button class="btn${d ? '' : ' primary'}" data-act="appxScDocLoad">${d ? 'Thay file phụ lục…' : 'Nạp phụ lục ngắn mạch (.docx)…'}</button><button class="btn" data-act="appxScXlsLoad">${x ? 'Thay file Excel…' : 'Nạp số liệu Excel (.xlsx)…'}</button></div>
      <p class="hint-text" data-notip>File Excel ngắn mạch của đơn vị — lấy Uk thí nghiệm và Uk xuất xưởng để tính ΔUk theo Điều 35.${Tip.icon(`Sheet “Ngắn mạch”: Pha, Đối tượng đo, Nguồn “Lần đo” / “Xuất xưởng”, Vị trí nấc, Iđm, UN measured, Imeasured, Uk(%).`)}</p>
      ${body}${xls}</section>`;
  }

  // Kiểm tra Impedance (Ω) = Utest (V) / Itest (A) trên các bảng của file; lệch quá ngưỡng tô vàng để kiểm tra lại
  function scCheckHTML(d, esc, A) {
    const tables = Appendix.scDocEdited(d);
    if (!tables.length) return '';
    const f = (x, n) => (Number.isFinite(x) ? x.toFixed(n).replace('.', ',') : '—');
    let bad = 0;
    // Zk so Test Report (Điều 35) theo pha · cặp cuộn · nấc
    const uk = Appendix.scDocUkResults(A.state, A.FX);
    const ukOf = (t, c) => uk.rows.find(r => r.ti === t.ti && r.c === c.c);
    const ukBad = uk.rows.filter(r => r.status === 'fail').length, ukMiss = uk.rows.filter(r => r.ref == null).length;
    const phBad = uk.phase.filter(g => g.status === 'fail');
    const html = tables.map(t => {
      const rows = t.cols.map(c => {
        const k = Appendix.scZCheck(c);
        if (k.flag) bad++;
        const cls = k.flag ? ' class="num flag-check"' : ' class="num"';
        const u = ukOf(t, c), ucls = u && u.status === 'fail' ? ' class="num flag-fail"' : ' class="num"';
        // ô sửa được: số trong file (hoặc số đã sửa — tô nền); I theo đơn vị của file (mA hoặc A)
        const ed = (q, val, n, extra = '') => {
          const key = Appendix.scEditKey(t, c, q), raw = (d.edits || {})[key];
          const shown = raw !== undefined ? raw : f(val, n);
          return `<input class="sc-ed${raw !== undefined ? ' is-edited' : ''}" type="text" inputmode="decimal" data-scedit="${esc(key)}" data-orig="${esc(f(val, n))}" value="${esc(shown === '—' ? '' : shown)}" aria-label="${esc(`${q.toUpperCase()} pha ${t.phase || ''} ${t.title} nấc ${c.tap || '—'}`)}"${raw !== undefined ? ' title="Đã sửa — xóa ô để lấy lại số trong file"' : ''}${extra}>`;
        };
        const iShow = t.mA ? c.i * 1000 : c.i;
        // Uk xuất xưởng của đúng ô này (bảng|cột): số đọc từ Excel / nhập trước đây là giá trị gốc; sửa chỉ đổi ô này
        const ukxxIn = (t, c, u) => {
          const key = Appendix.scEditKey(t, c, 'ukxx'), raw = (d.edits || {})[key], orig = u && u.fileUk != null ? f(u.fileUk, 2) : '';
          return `<input class="sc-uk-in sc-ed${raw !== undefined ? ' is-edited' : ''}" type="text" inputmode="decimal" data-scedit="${esc(key)}" data-orig="${esc(orig)}" data-ukkey="${esc(u ? u.key : '')}" value="${esc(raw !== undefined ? raw : orig)}" placeholder="${u && u.trUk != null ? f(u.trUk, 2) : 'nhập'}" aria-label="Uk% xuất xưởng pha ${esc(t.phase || '')} ${esc(t.title)} nấc ${esc(c.tap || '—')}" title="Uk% xuất xưởng của ô này — để trống: theo ${orig ? 'file' : 'Test Report'}">`;
        };
        return `<tr><td>${esc(c.tap || '—')}</td><td class="num">${ed('u', c.u, 2)}</td><td class="num">${ed('i', iShow, t.mA ? 2 : 4)}</td><td${cls}>${ed('z', c.z, 2)}</td><td${cls}>${f(k.zCalc, 2)}</td><td${cls}>${Number.isFinite(k.dev) ? `${k.dev > 0 ? '+' : ''}${f(k.dev, 1)} %` : (k.flag ? 'thiếu Z' : '—')}</td><td${ucls}>${ed('zk', c.zk, 2)}</td><td class="num">${ukxxIn(t, c, u)}${u && u.guarantee ? `<br><small class="muted">bảo đảm ${esc(u.guarantee)}</small>` : ''}</td><td${ucls}>${u && u.dev != null ? `${u.dev > 0 ? '+' : ''}${f(u.dev, 2)} %` : '—'}</td></tr>`;
      }).join('');
      return `<div class="ftable-wrap"><table class="ftable sc-check"><caption>Pha ${esc(t.phase || '?')}${t.serial ? ` · ${esc(t.serial)}` : ''} · ${esc(t.title)}</caption>
        <thead><tr><th>Nấc</th><th>Utest (V)</th><th>I (${t.mA ? 'mA' : 'A'})</th><th>Z (Ω)</th><th>Z = U / I (Ω)</th><th>Lệch Z</th><th>Uk thí nghiệm = Zk (%)</th><th>Uk xuất xưởng (%)</th><th>ΔUk</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    }).join('');
    const head = bad
      ? `<div class="callout warn"><b>${bad} phép đo</b> có tổng trở trong file lệch quá ${Appendix.SC_Z_TOL} % so với Utest / Itest (ô tô vàng) — kiểm tra lại số U, I, Z trong file trước khi xuất BBTN (file được nối nguyên văn).</div>`
      : `<p class="hint-text">Đã kiểm tra Impedance = Utest / Itest cho ${tables.reduce((n, t) => n + t.cols.length, 0)} phép đo: lệch đều ≤ ${Appendix.SC_Z_TOL} %.</p>`;
    const ukHead = ukBad || phBad.length
      ? `<div class="callout bad"><b>Điều 35:</b> ${ukBad ? `${ukBad} phép đo Uk thí nghiệm (Zk) lệch quá ${Criteria.limits().UK_DEV} % so với Uk xuất xưởng (ô đỏ)` : ''}${ukBad && phBad.length ? '; ' : ''}${phBad.length ? `Uk giữa các pha lệch quá ${Criteria.limits().UK_PHASE} % trung bình ở ${phBad.map(g => `${esc(g.pair)} nấc ${esc(g.tap || '—')} (${f(g.dev, 2)} %)`).join(', ')}` : ''}. Xem tab Đánh giá.</div>`
      : uk.rows.length && !ukMiss ? `<p class="hint-text">Uk thí nghiệm (Zk) so với Uk xuất xưởng: lệch đều ≤ ${Criteria.limits().UK_DEV} % (Điều 35).</p>` : '';
    const missNote = ukMiss ? `<p class="hint-text">${ukMiss} phép đo chưa có Uk xuất xưởng (Test Report, file Excel hoặc nhập tay) cùng máy, cặp cuộn, nấc (${esc(A.FX && A.FX.data.fileName || 'chưa nạp Test Report')}) — chưa so được theo Điều 35.</p>` : '';
    return `<details class="sc-check-box"${bad || ukBad || phBad.length || d === (A.state.att || {}).scXls ? ' open' : ''}><summary>Số liệu ngắn mạch (sửa được): Impedance = Utest / Itest; Uk thí nghiệm (Zk) so với xuất xưởng (Điều 35)</summary><p class="hint-text" data-notip>Sửa trực tiếp Utest, I, Z, Zk (= Uk thí nghiệm) và Uk xuất xưởng.${Tip.icon(`Ô đã sửa tô nền, xóa ô để lấy lại số trong file. Khi xuất BBTN, số đã sửa được ghi ${d === (A.state.att || {}).scXls ? 'vào bảng ở mục ngắn mạch' : 'vào đúng ô của phụ lục'}.`)}</p>${head}${ukHead}${missNote}${html}</details>`;
  }

  // Phụ lục BCT dạng Word của đơn vị (mẫu MBA 3 pha rời chung BBTN): nối nguyên văn thay bảng app tự dựng
  function bctFileHTML(A) {
    const st = A.state, esc = A.esc, d = st.att && st.att.bctFile;
    const row = d ? `<div class="bct-file-row"><span data-bctfile class="badge st-none">Đang kiểm tra file…</span><b class="bct-file-name">${esc(d.name)}</b>
        <label class="chk"><input type="checkbox" data-bctfile-use ${d.use !== false ? 'checked' : ''}> Nối vào BBTN</label>
        <button class="btn small danger" data-act="appxBctFileDel" aria-label="Bỏ phụ lục BCT đính kèm">Bỏ</button></div>` : '';
    return `<div class="field wide"><label>Phụ lục BCT đã có (.docx) — đính kèm nguyên văn</label>
      <div class="row-actions bct-file-actions"><button class="btn${d ? '' : ' primary'}" data-act="appxBctFileLoad">${d ? 'Thay file…' : 'Đính kèm phụ lục BCT…'}</button></div>
      <div class="bct-file-info">${row}<div class="hint-text">${d ? `Xuất BBTN chung: file được nối nguyên văn làm phụ lục BCT (thay bảng app tự dựng / mẫu phụ lục); dòng “PHỤ LỤC” đổi theo số phụ lục. BBTN tách từng pha không kèm.` : 'File phụ lục kết quả thí nghiệm BCT của đơn vị (vd “PL BCT MBA 3 pha rời chung BBTN”). Khi nạp, app hỏi có nhập luôn số liệu vào mục này để đánh giá và lưu CSDL.'}</div></div></div>`;
  }

  async function loadBctFile(f, A) {
    const st = A.state, bytes = await f.arrayBuffer();
    let doc;
    try { doc = await DocxTemplate.load(bytes); } catch (_) { A.toast(`${f.name}: không phải file Word .docx`, true); return; }
    const R = BctDocx.read(doc);
    const isBct = R.tables > 0 || doc.lines().some(x => /BIẾN DÒNG CHÂN SỨ|BCT/i.test(x.text));
    if (!isBct && !(await AppDialog.confirm(`${f.name} không thấy nội dung biến dòng chân sứ (BCT). Vẫn đính kèm file này làm phụ lục?`, { ok: 'Vẫn đính kèm' }))) return;
    const old = st.att && st.att.bctFile;
    const id = `bctfile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    await FileStore.put(id, { name: f.name, type: f.type, bytes });
    if (old) FileStore.del(old.id).catch(() => {});
    st.att = st.att || {};
    st.att.bctFile = { id, name: f.name, size: f.size, importedAt: new Date().toISOString(), use: true };
    A.persist();
    // đọc luôn số liệu vào mục BCT (đánh giá, lưu CSDL) bằng bộ đọc BBTN / phụ lục BCT sẵn có
    const X = R.tables ? BctAppendix.toValues(R, st.cfg) : { values: {}, ctNo: {}, cores: {}, skipped: [] };
    const n = Object.keys(X.values).length;
    let imported = 0;
    if (n && (await AppDialog.confirm(`Đã đính kèm ${f.name}. Nhập luôn ${n} ô số liệu BCT trong file vào mục này (để đánh giá và lưu CSDL)? Ô đang có số sẽ được ghi theo file.`, { ok: 'Nhập số liệu', cancel: 'Chỉ đính kèm' }))) {
      await App.track('Nhập phụ lục BCT (.docx)', () => {
        Object.assign(st.cfg.ctNo, X.ctNo);
        Object.assign(st.cfg.bctCores, X.cores);
        A.rebuild(true);
        Object.assign(st.v, X.values);
      });
      imported = n;
    }
    A.rebuild(false);
    A.toast(`Đã đính kèm phụ lục BCT ${f.name} — sẽ nối nguyên văn khi xuất BBTN chung${imported ? `; đã nhập ${imported} ô số liệu` : ''}${X.skipped.length ? `. Không có ô: ${X.skipped.slice(0, 5).join('; ')}` : ''}`, X.skipped.length > 0);
  }

  async function loadScDoc(f, A) {
    const st = A.state, bytes = await f.arrayBuffer();
    let doc;
    try { doc = await DocxTemplate.load(bytes); } catch (_) { A.toast(`${f.name}: không phải file Word .docx`, true); return; }
    const sum = Appendix.scDocSummary(doc.lines());
    if (!sum.isSc && !(await AppDialog.confirm(`${f.name} không thấy tiêu đề “THÍ NGHIỆM NGẮN MẠCH”. Vẫn dùng file này làm phụ lục?`, { ok: 'Vẫn dùng file' }))) return;
    const old = st.att && st.att.scDoc;
    const id = `scdoc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    await FileStore.put(id, { name: f.name, type: f.type, bytes });
    if (old) FileStore.del(old.id).catch(() => {});
    st.att = st.att || {};
    const tables = doc.blocks ? Appendix.scDocTables(doc.blocks()) : [];
    st.att.scDoc = { id, name: f.name, size: f.size, importedAt: new Date().toISOString(), phases: sum.phases, tables, use: true };
    A.persist(); A.render();
    A.toast(`Đã nạp phụ lục ngắn mạch ${f.name}${sum.phases.length ? ` (pha ${sum.phases.map(p => p.phase).join(', ')})` : ''} — sẽ nối thành phụ lục khi xuất BBTN`);
  }

  // Nạp file Excel ngắn mạch: Uk thí nghiệm + Uk xuất xưởng. Có phụ lục Word thì điền Uk xuất xưởng vào phụ lục đó.
  async function loadScXls(f, A) {
    const st = A.state;
    let p;
    await Libs.need('XLSX');
    try { p = MbaScXlsx.parse(IrXlsxFile.read(await f.arrayBuffer())); } catch (e) { A.toast(`${f.name}: không đọc được file Excel (${e.message})`, true); return; }
    if (!p.tables.length) { A.toast(`${f.name}: không thấy sheet ngắn mạch có cột Pha, Nguồn (Lần đo / Xuất xưởng), UN measured, Imeasured, Uk(%).`, true); return; }
    st.att = st.att || {};
    const d = st.att.scDoc;
    let filled = 0;
    if (d) {
      const manual = Object.keys(d.ukRef || {}).filter(k => p.ukRef[k] !== undefined && String(d.ukRef[k]) !== String(p.ukRef[k]));
      if (manual.length && !(await AppDialog.confirm(`${manual.length} ô Uk xuất xưởng đã nhập tay khác số trong Excel sẽ bị ghi đè. Tiếp tục?`, { ok: 'Ghi đè' }))) return;
    }
    const sc = st.att.shortCircuit, oldXls = ((sc && sc.rows) || []).filter(r => r.src === 'xls');
    if (oldXls.length && !(await AppDialog.confirm(`${oldXls.length} thẻ phép đo tạo từ file Excel trước (kể cả số đã sửa trên thẻ) sẽ được thay bằng số liệu file mới. Tiếp tục?`, { ok: 'Thay số liệu' }))) return;
    const reason = String(st.v['meta.reason'] || '').toLowerCase();
    const testCase = /đại tu|sửa chữa/.test(reason) ? 'overhaul' : /định kỳ|bất thường|dự phòng|vận hành/.test(reason) ? 'operation' : 'new';
    const made = MbaScXlsx.cards(p, { testCase }).map((r, i) => Object.assign({ id: `sc-x${Date.now().toString(36)}-${i}` }, r));
    await App.track('Nhập số liệu ngắn mạch từ Excel', () => {
      if (d) { d.ukRef = d.ukRef || {}; Object.entries(p.ukRef).forEach(([k, v]) => { d.ukRef[k] = String(v); filled++; }); }
      st.att.scXls = { name: f.name, size: f.size, importedAt: new Date().toISOString(), use: true, tables: p.tables, cards: true,
        ukRef: Object.fromEntries(Object.entries(p.ukRef).map(([k, v]) => [k, String(v)])), phases: p.phases, serials: p.serials };
      const att = st.att.shortCircuit || (st.att.shortCircuit = { rows: [] });
      att.rows = (att.rows || []).filter(r => r.src !== 'xls').concat(made);
    });
    A.recompute(); A.persist(); A.render();
    A.toast(`Đã nạp ${f.name}: tạo ${made.length} phép đo (pha ${p.phases.join(', ')}; Uk thí nghiệm theo pha, nấc trong file), ${Object.keys(p.ukRef).length} giá trị Uk xuất xưởng${d ? ` — đã điền ${filled} ô Uk xuất xưởng của phụ lục Word` : ''}${p.relabeled ? `; ${p.relabeled} hàng xuất xưởng ghi sai cặp cuộn đã ghép lại theo Iđm` : ''}. Tần số đo chưa có trong file — đang ghi 50 Hz, sửa trên thẻ nếu khác.`);
  }

  async function afterRender(A) {
    const bf = A.state.att && A.state.att.bctFile, bfEl = $('[data-bctfile]');
    if (bf && bfEl) { const rec = await FileStore.get(bf.id).catch(() => null); bfEl.className = `badge ${rec ? 'st-pass' : 'st-warn'}`; bfEl.textContent = rec ? 'File có trên máy này' : 'Thiếu file trên máy này — nạp lại'; }
    const sd = A.state.att && A.state.att.scDoc, sdEl = $('[data-scdocfile]');
    if (sd && sdEl) {
      const rec = await FileStore.get(sd.id).catch(() => null);
      sdEl.className = `badge ${rec ? 'st-pass' : 'st-warn'}`; sdEl.textContent = rec ? 'File có trên máy này' : 'Thiếu file trên máy này — nạp lại';
      // biên bản lưu trước khi có phần kiểm tra Z = U / I: đọc lại bảng từ file đã lưu
      if (rec && (!sd.tables || sd.tables.some(t => t.ti === undefined))) { const doc = await DocxTemplate.load(rec.bytes); sd.tables = Appendix.scDocTables(doc.blocks()); A.persist(); A.render(); return; }
    }
    const fra = A.state.att && A.state.att.fra, el = $('[data-frafile]');
    if (fra && el) { const rec = await FileStore.get(fra.id).catch(() => null); el.className = `badge ${rec ? 'st-pass' : 'st-warn'}`; el.textContent = rec ? 'File có trên máy này' : 'Thiếu file trên máy này — nạp lại báo cáo'; }
    for (const x of (((A.state.att || {}).oil || {}).items || [])) {
      const badge = document.querySelector(`[data-oilfile="${CSS.escape(x.id)}"]`);
      if (!badge) continue;
      const rec = await FileStore.get(x.id).catch(() => null);
      badge.className = `badge ${rec ? 'st-pass' : 'st-warn'}`; badge.textContent = rec ? 'File có trên máy này' : 'Thiếu file';
    }
    const used = ((A.state.att || {}).dfr || {}).items || [];
    document.querySelectorAll('[data-dfr-preview]').forEach(cv => DfrChart.draw(cv, Dfr.table(used).filter(row=>row.side===cv.dataset.dfrPreview).map(row=>row.m), true));
  }

  async function loadOil(files, A) {
    for (const f of files) {
      await addOilDoc(f.name, f.type, await f.arrayBuffer(), A,
        (sum, id) => ({ id, name: f.name, size: f.size, importedAt: new Date().toISOString(), ...sum, use: true }));
    }
    A.persist(); A.render();
  }

  // Kiểm tra 1 file BBTN dầu (đúng .docx, giống BBTN dầu, khớp số chế tạo) rồi cất vào kho file và att.oil.items.
  // makeItem(sum, id) dựng mục Phụ lục. Trả true nếu đã thêm.
  async function addOilDoc(name, type, bytes, A, makeItem) {
    const state = A.state, serials = [state.v['meta.serial'], ...Object.values(state.cfg.ps || {})];
    state.att = state.att || {}; state.att.oil = state.att.oil || { items: [] };
    let doc;
    try { doc = await DocxTemplate.load(bytes); } catch (_) { A.toast(`${name}: không phải file Word .docx`, true); return false; }
    const sum = Appendix.oilSummary(doc.lines());
    if (!sum.kind && !(await AppDialog.confirm(`${name} không giống BBTN dầu xuất từ app DGA. Vẫn dùng file này làm phụ lục?`, { ok: 'Vẫn dùng file', cancel: 'Bỏ qua file này' }))) return false;
    if (sum.serial && !Appendix.serialMatch(sum.serial, serials) && !(await AppDialog.confirm(`Số chế tạo trong file (${sum.serial}) không khớp số chế tạo của biên bản (${serials.filter(Boolean).join(' / ') || 'chưa khai báo'}). Vẫn nạp file?`, { ok: 'Vẫn dùng file', cancel: 'Bỏ qua file này' }))) return false;
    const id = `oil-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    await FileStore.put(id, { name, type, bytes });
    state.att.oil.items.push(makeItem(sum, id));
    return true;
  }

  async function loadFile(f, A) {
    const buf = await f.arrayBuffer();
    let doc;
    try { doc = await DocxTemplate.load(buf); } catch (e) { throw new Error(`${f.name}: không phải file Word .docx`); }
    const sum = Appendix.fraSummary(doc.outline());
    if (!sum.isSfra && !(await AppDialog.confirm(`${f.name} không giống báo cáo SFRA (không thấy SFRA / Rxy / DL/T 911). Vẫn dùng file này làm phụ lục?`, { ok: 'Vẫn dùng file' }))) return;
    const st = A.state, old = st.att && st.att.fra;
    const id = 'fra-' + Date.now().toString(36);
    await FileStore.put(id, { name: f.name, type: f.type, bytes: buf });
    if (old) FileStore.del(old.id).catch(() => {});
    st.att = st.att || {};
    st.att.fra = { id, name: f.name, size: f.size, importedAt: new Date().toISOString(), title: sum.title, measurements: sum.measurements, conclusion: sum.conclusion };
    opened = { id, doc };
    A.persist(); A.render();
    A.toast(`Đã nạp báo cáo SFRA ${f.name}${sum.measurements ? ` (${sum.measurements} phép đo)` : ''} — sẽ nối thành phụ lục khi xuất BBTN`);
  }

  async function action(act, b, A) {
    const st = A.state;
    if (act === 'appxScAdd') {
      const att = st.att || (st.att = {}), sc = att.shortCircuit || (att.shortCircuit = { rows: [] });
      sc.rows = sc.rows || [];
      const layout = st.cfg.template === 'custom' ? st.cfg.layout : st.cfg.template;
      const reason = String(st.v['meta.reason'] || '').toLowerCase();
      const testCase = /đại tu|sửa chữa/.test(reason) ? 'overhaul' : /định kỳ|bất thường|dự phòng|vận hành/.test(reason) ? 'operation' : 'new';
      sc.rows.push({ id: `sc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, pair: 'HV-MV', tap: (st.cfg.taps || [])[0] || '', phase: ['3P', '110'].includes(layout) ? 'A' : '', testCase, tapRole: 'main', testVoltageUnit: 'V' });
      A.recompute(); A.persist(); A.render();
    }
    if (act === 'appxScDel' && st.att && st.att.shortCircuit) {
      st.att.shortCircuit.rows = (st.att.shortCircuit.rows || []).filter(row => row.id !== b.dataset.id);
      if (!st.att.shortCircuit.rows.length) delete st.att.shortCircuit;
      A.recompute(); A.persist(); A.render();
    }
    if (act === 'appxScClear' && st.att && st.att.shortCircuit) {
      if (!(await AppDialog.confirm('Xóa toàn bộ số liệu thí nghiệm ngắn mạch khỏi biên bản?', { ok: 'Xóa số liệu', danger: true }))) return;
      delete st.att.shortCircuit;
      A.recompute(); A.persist(); A.render(); A.toast('Đã xóa số liệu thí nghiệm ngắn mạch');
    }
    if (act === 'appxLoadFra') $('#fileFra').click();
    if (act === 'appxOilLoad') $('#fileOil').click();
    if (act === 'appxOilBridge') openDgaBridge(A);
    if (act === 'appxScDocLoad') $('#fileScDoc').click();
    if (act === 'appxScXlsLoad') $('#fileScXls').click();
    if (act === 'appxScXlsDel' && st.att && st.att.scXls) {
      const nx = ((st.att.shortCircuit || {}).rows || []).filter(r => r.src === 'xls').length;
      if (!(await AppDialog.confirm(`Bỏ số liệu ngắn mạch từ “${st.att.scXls.name}”?${nx ? ` ${nx} thẻ phép đo tạo từ file này cũng bị xóa.` : ''}`, { ok: 'Bỏ số liệu', danger: true }))) return;
      delete st.att.scXls;
      if (nx) {
        st.att.shortCircuit.rows = st.att.shortCircuit.rows.filter(r => r.src !== 'xls');
        if (!st.att.shortCircuit.rows.length) delete st.att.shortCircuit;
      }
      A.recompute(); A.persist(); A.render(); A.toast('Đã bỏ số liệu Excel ngắn mạch');
    }
    if (act === 'appxBctFileLoad') $('#fileBctFile').click();
    if (act === 'appxBctFileDel' && st.att && st.att.bctFile) {
      if (!(await AppDialog.confirm(`Bỏ phụ lục BCT đính kèm “${st.att.bctFile.name}”? Số liệu đã nhập vào mục BCT giữ nguyên; xuất BBTN dùng lại bảng app tự dựng.`, { ok: 'Bỏ phụ lục', danger: true }))) return;
      FileStore.del(st.att.bctFile.id).catch(() => {});
      delete st.att.bctFile;
      A.persist(); A.render(); A.toast('Đã bỏ phụ lục BCT đính kèm');
    }
    if (act === 'appxScDocDel' && st.att && st.att.scDoc) {
      if (!(await AppDialog.confirm(`Bỏ phụ lục ngắn mạch “${st.att.scDoc.name}” khỏi biên bản? File gốc trên máy của anh/chị không bị xóa.`, { ok: 'Bỏ phụ lục', danger: true }))) return;
      FileStore.del(st.att.scDoc.id).catch(() => {});
      delete st.att.scDoc;
      A.persist(); A.render(); A.toast('Đã bỏ phụ lục ngắn mạch');
    }
    if (act === 'appxOilCopy') {
      const sn = [...new Set([st.v['meta.serial'], ...Object.values(st.cfg.ps || {})].filter(Boolean))].join(' / ');
      if (!sn) return A.toast('Chưa khai báo số chế tạo ở mục 0.', 'warn');
      try { await navigator.clipboard.writeText(sn); A.toast(`Đã chép số chế tạo: ${sn}`); } catch (_) { A.toast('Không chép được số chế tạo — kiểm tra quyền clipboard của trình duyệt.', true); }
    }
    if (act === 'appxOilDel' && st.att && st.att.oil) {
      const item = st.att.oil.items.find(x => x.id === b.dataset.id);
      if (!item || !(await AppDialog.confirm(`Bỏ phụ lục dầu “${item.name}” khỏi biên bản? File gốc trên máy của anh/chị không bị xóa.`, { ok: 'Bỏ phụ lục', danger: true }))) return;
      st.att.oil.items = st.att.oil.items.filter(x => x.id !== b.dataset.id);
      if (item) FileStore.del(item.id).catch(() => {});
      A.persist(); A.render();
    }
    if (act === 'appxDelFra' && st.att && st.att.fra) {
      if (!(await AppDialog.confirm('Bỏ phụ lục SFRA khỏi biên bản? File báo cáo gốc trên máy của anh/chị không bị xóa.', { ok: 'Bỏ phụ lục', danger: true }))) return;
      FileStore.del(st.att.fra.id).catch(() => {});
      delete st.att.fra;
      opened = { id: null, doc: null };
      A.persist(); A.render(); A.toast('Đã bỏ phụ lục SFRA');
    }
    if (act === 'dfrFiles') $('#fileDirana').click();
    if (act === 'dfrFolder') $('#diranaFolder').click();
    if (act === 'dfrDelete' || act === 'dfrClear') {
      if (act === 'dfrClear' && !(await AppDialog.confirm('Bỏ phụ lục DFR khỏi biên bản? Các phép đo đã nạp sẽ bị xóa khỏi biên bản.', { ok: 'Bỏ phụ lục DFR', danger: true }))) return;
      const xs = st.att.dfr.items;
      if (act === 'dfrDelete') st.att.dfr.items = xs.filter(m => m.id !== b.dataset.id);
      else delete st.att.dfr;
      A.persist(); A.render(); A.toast('Đã cập nhật phép đo DFR');
    }
  }

  async function loadDirana(files, A) {
    const list = Array.isArray(files) ? files : [files];
    const att = A.state.att || (A.state.att = {}), items = (att.dfr && att.dfr.items) || [];
    const before = items.slice(), parsedNew = [], errors = [];
    let skipped = 0;
    for (const file of list.filter(f => /\.(csv|xlsx)$/i.test(f.name) && !/^~\$/.test(f.name))) {
      try {
        if (/\.xlsx$/i.test(file.name)) {
          // Excel Primary Test Manager: mỗi sứ một sheet ("SU 500", "SU TT", "SU 35.1"…), pha theo tên job / tên file ("Bushing_Pha B");
          // phép đo cách điện cuộn dây (profile H-T / H-L / L-T) thuộc mục độ ẩm cách điện rắn — bỏ qua ở đây
          await Libs.need('XLSX');
          DiranaXlsx.parse(await file.arrayBuffer(), file.name).forEach(m => {
            if (m.ins) { skipped++; return; }
            parsedNew.push(Object.assign(m, Dirana.identify(m.name, { job: m.job, file: file.name })));
          });
        } else Dirana.parse(await file.text(), file.name).forEach(m => parsedNew.push(m));
      } catch (e) {
        if (!/không phải (CSV|file Excel) DIRANA/.test(e.message || '')) errors.push(e.message);
      }
    }
    if (!parsedNew.length) {
      if (errors.length) A.toast(errors.join('\n'), true);
      else A.toast(skipped ? `File chỉ có ${skipped} phép đo cách điện cuộn dây (H-T / H-L / L-T) — nạp ở mục độ ẩm cách điện rắn.` : 'Không tìm thấy phép đo DIRANA trong các file đã chọn.', true);
      return;
    }
    const newId = () => `dfr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    att.dfr = { items: Dirana.merge(before, parsedNew, newId) };
    A.persist(); A.render();
    const noId = parsedNew.filter(m => !m.side && !m.label || !m.phase).length;
    A.toast(`Đã nạp ${parsedNew.length} phép đo từ ${new Set(parsedNew.map(m => m.file)).size} file${noId ? ` — ${noId} phép đo chưa nhận ra phía / pha, chọn ở bảng` : ''}`);
    // sheet đặt tên khác tên phép đo bên trong (vd sheet "SU 35.2", phép đo vẫn tên "SU TT") → lấy theo tên sheet, báo để kiểm tra
    const renamed = parsedNew.filter(m => m.measName);
    if (renamed.length) A.toast(`Kiểm tra tên: ${renamed.map(m => `sheet “${m.name}” có phép đo tên “${m.measName}” (${m.file})`).join('; ')} — app lấy theo tên sheet.`, true);
    if (errors.length) A.toast(errors.join('\n'), true);
  }

  // Đọc lại các file phụ lục khi xuất; thiếu file thì báo và bỏ riêng phụ lục tương ứng
  async function reportAssets(A) {
    const att = A.state.att || {}, fra = att.fra;
    if (fra && opened.id !== fra.id) {
      const rec = await FileStore.get(fra.id).catch(() => null);
      if (!rec) { A.toast(`Thiếu file báo cáo SFRA “${fra.name}” trên máy này — BBTN xuất không có phụ lục SFRA. Nạp lại ở trang Phụ lục.`, 'warn'); opened = { id: null, doc: null }; }
      else opened = { id: fra.id, doc: await DocxTemplate.load(rec.bytes) };
    }
    const oilDocs = {};
    for (const item of ((att.oil && att.oil.items) || []).filter(x => x.use !== false)) {
      const rec = await FileStore.get(item.id).catch(() => null);
      if (!rec) { A.toast(`Thiếu file phụ lục dầu “${item.name}” trên máy này — nạp lại ở trang Phụ lục.`, 'warn'); continue; }
      oilDocs[item.id] = await DocxTemplate.load(rec.bytes);
    }
    let bctFile = null;
    if (att.bctFile && att.bctFile.use !== false) {
      const rec = await FileStore.get(att.bctFile.id).catch(() => null);
      if (rec) bctFile = await DocxTemplate.load(rec.bytes);
      else A.toast(`Thiếu file phụ lục BCT “${att.bctFile.name}” trên máy này — BBTN dùng bảng BCT app tự dựng. Nạp lại ở mục Biến dòng chân sứ.`, 'warn');
    }
    let scDoc = null;
    if (att.scDoc && att.scDoc.use !== false) {
      const rec = await FileStore.get(att.scDoc.id).catch(() => null);
      if (rec) scDoc = await DocxTemplate.load(rec.bytes);
      else A.toast(`Thiếu file phụ lục ngắn mạch “${att.scDoc.name}” trên máy này — BBTN xuất không có phụ lục này. Nạp lại ở hạng mục ngắn mạch.`, 'warn');
    }
    return {
      fraDoc: fra ? opened.doc : null,
      oilDocs,
      scDoc,
      bctFile,
      shortCircuitRows: Appendix.shortCircuitResults(A.state, A.FX),
      scUk: Appendix.scDocUkResults(A.state, A.FX),
      factoryName: A.FX && A.FX.data.fileName || '',
    };
  }

  // ---- đi kèm biên bản: .json (base64), CSDL (Storage)
  async function filesFor(st) {
    const out = {};
    const items = attached(st);
    for (const item of items) {
      const rec = await FileStore.get(item.id).catch(() => null);
      if (rec) out[item.id] = { name: rec.name, type: rec.type, b64: App.abToB64(rec.bytes) };
    }
    return out;
  }
  async function restoreFiles(files) {
    for (const [id, f] of Object.entries(files || {})) {
      const bytes = Uint8Array.from(atob(f.b64), c => c.charCodeAt(0)).buffer;
      await FileStore.put(id, { name: f.name, type: f.type, bytes });
    }
  }
  async function afterDbSave(st) {
    const items = attached(st);
    if (!st.db || !st.db.sessionId) return;
    for (const item of items) {
      const rec = await FileStore.get(item.id).catch(() => null);
      if (!rec) continue;
      const blob = new Blob([rec.bytes], { type: rec.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
      await DB.uploadDoc(st.db.sessionId, st.db.equipmentId || null, 'OTHER', storagePath(st, item.id, rec.type), item.name, blob);
    }
  }
  // Mở biên bản từ CSDL trên máy khác: tải báo cáo SFRA từ Storage về kho file của trình duyệt
  async function ensureFiles(st) {
    const items = attached(st);
    if (!items.length || !st.db || !st.db.sessionId) return;
    const docs = await DB.listDocs(st.db.sessionId);
    for (const item of items) {
      if (await FileStore.get(item.id).catch(() => null)) continue;
      const d = docs.find(x => String(x.storage_path).includes(`/appendix/${item.id}.`));
      if (!d) continue;
      const blob = await DB.downloadDoc(d.storage_path);
      await FileStore.put(item.id, { name: item.name, type: blob.type, bytes: await blob.arrayBuffer() });
    }
  }

  function init(A) {
    $('#fileFra').addEventListener('change', e => A.readFile(e.target, f => loadFile(f, A)));
    $('#fileOil').addEventListener('change', async e => { await loadOil(Array.from(e.target.files || []), A); e.target.value = ''; });
    $('#fileScDoc').addEventListener('change', e => A.readFile(e.target, f => loadScDoc(f, A)));
    $('#fileScXls').addEventListener('change', e => A.readFile(e.target, f => loadScXls(f, A)));
    $('#fileBctFile').addEventListener('change', e => A.readFile(e.target, f => loadBctFile(f, A)));
    // sửa U, I, Z, Zk của phụ lục ngắn mạch Word ngay ở mục 13 (bằng số trong file hoặc để trống → bỏ sửa)
    document.addEventListener('change', e => {
      const el = e.target, d = Appendix.scSource(A.state);
      if (!el.matches || !el.matches('[data-scedit]') || !d) return;
      d.edits = d.edits || {};
      const v = String(el.value || '').trim();
      if (!v || v === el.dataset.orig) delete d.edits[el.dataset.scedit]; else d.edits[el.dataset.scedit] = v;
      // Uk xuất xưởng của phụ lục Word nhập theo khóa cũ (pha|cặp|nấc): xóa ô thì bỏ luôn số cũ của đúng khóa đó
      if (!v && el.dataset.ukkey && d.ukRef && d !== (A.state.att || {}).scXls) delete d.ukRef[el.dataset.ukkey];
      A.recompute(); A.persist(); A.render();
    });
    document.addEventListener('change', e => {
      const el = e.target, d = A.state.att && A.state.att.bctFile;
      if (!el.matches || !el.matches('[data-bctfile-use]') || !d) return;
      d.use = el.checked; A.persist(); A.render();
    });
    document.addEventListener('change', e => {
      const el = e.target, d = A.state.att && A.state.att.scDoc;
      if (!el.matches || !el.matches('[data-scdoc-use]') || !d) return;
      d.use = el.checked; A.persist(); A.render();
    });
    ['fileDirana','diranaFolder'].forEach(id => $('#' + id).addEventListener('change', async e => { await loadDirana(Array.from(e.target.files || []), A); e.target.value = ''; }));
    document.addEventListener('change', e => {
      const el = e.target;
      if (el.dataset.scField) {
        const rows = ((A.state.att || {}).shortCircuit || {}).rows || [];
        const row = rows.find(x => x.id === el.dataset.id);
        if (row) { row[el.dataset.scField] = el.value; A.recompute(); A.persist(); A.render(); }
        return;
      }
      if (!el.dataset.dfr) return;
      const items = A.state.att.dfr.items, m = items.find(x => x.id === el.dataset.id);
      if (!m) return;
      m[el.dataset.dfr] = el.type === 'checkbox' ? el.checked : el.value;
      // chỉnh tay: phía/pha không bị xếp hạng lại khi nạp thêm file; lựa chọn "Dùng" giữ cho cả nhóm phía|pha
      if (el.dataset.dfr === 'side' || el.dataset.dfr === 'phase') m.sideManual = true;
      if (el.dataset.dfr === 'use') items.forEach(x => { if (x.side === m.side && x.phase === m.phase) x.useManual = true; });
      if (m.use) items.forEach(x => { if (x.id !== m.id && x.side === m.side && x.phase === m.phase) x.use = false; });
      A.persist(); A.render();
    });
    document.addEventListener('change', e => {
      const el = e.target;
      if (!el.dataset.oilUse) return;
      const item = ((A.state.att.oil || {}).items || []).find(x => x.id === el.dataset.oilUse);
      if (item) { item.use = el.checked; A.persist(); A.render(); }
    });
  }

  window.AppendixUI = { render, shortCircuitHTML, bctFileHTML, afterRender, action, reportAssets, filesFor, restoreFiles, afterDbSave, ensureFiles, init };
})();
