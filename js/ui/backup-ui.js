// Trang "Sao lưu dữ liệu" (X43, admin; menu tài khoản → Quản trị): tình trạng sao lưu tự động sang Google Drive,
// Sao lưu ngay / Hủy / Chạy tiếp, tiến trình theo bảng (tự cập nhật khi đang chạy), lịch sử, kiểm tra cài đặt,
// tải bản sao về máy (.zip, cùng định dạng). Admin đăng nhập: lâu chưa có bản thành công → thông báo nhắc.
// Edge Function supabase/functions/backup/index.ts làm việc sao lưu; quy tắc ở js/domain/backup.js.
(function () {
  'use strict';
  const esc = s => App.esc(s);
  const B = () => window.Backup;
  const LS_NAG = 'bbtn-mba.backupNag';
  const POLL_MS = 3000;
  /** sched: lịch sao lưu (Backup.scheduleOf) — undefined: chưa tải; null: chưa có lịch; schedDb: backup_setup_status (pg_cron có chưa)
   * @type {{ runs: any[]|null, err: any, setup: any, setupErr: string, checking: boolean, busy: string, zip: any, timer: any, sched: any, schedDb: any, schedBusy: boolean }} */
  const S = { runs: null, err: null, setup: null, setupErr: '', checking: false, busy: '', zip: null, timer: null, sched: undefined, schedDb: null, schedBusy: false };
  /** Ô chọn lịch đang sửa (chưa lưu): mode 'daily' | 'days', ngày trong tháng đã chọn, giờ (Việt Nam) */
  const F = { mode: 'daily', days: /** @type {number[]} */ ([]), hour: 2 };
  /** Nhận lịch mới từ CSDL, đặt lại ô chọn theo lịch đó */
  function setSched(sc) {
    S.sched = sc;
    F.mode = sc && sc.days ? 'days' : 'daily';
    F.days = sc && sc.days ? sc.days.filter(d => d <= 28) : [];
    F.hour = sc && sc.hour != null ? sc.hour : 2;
  }

  const isAdmin = () => !!(window.DB && DB.user && DB.role === 'admin');
  const vnTime = t => { const d = new Date(t); return isNaN(+d) ? '' : d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }); };
  const num = n => Number(n || 0).toLocaleString('vi-VN');
  const dur = (a, b) => durMs(new Date(b || Date.now()) - new Date(a));
  function durMs(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    return s >= 3600 ? `${Math.floor(s / 3600)} giờ ${Math.round((s % 3600) / 60)} phút` : s >= 60 ? `${Math.floor(s / 60)} phút ${s % 60} giây` : `${s} giây`;
  }

  async function load() {
    if (!isAdmin()) return;
    try { S.runs = await DB.backupRuns(30); S.err = null; } catch (err) { S.runs = []; S.err = err; }
    if (S.sched === undefined && !S.err) await loadSched();
    paint();
    schedule();
  }
  function schedule() {
    clearTimeout(S.timer);
    const running = (S.runs || []).some(r => r.status === 'running');
    if (running && App.currentSection() === 'backup') S.timer = setTimeout(load, POLL_MS);
  }
  async function loadSched() {
    try { S.schedDb = await DB.backupSetup(); setSched(B().scheduleOf(S.schedDb.jobs)); } catch (err) { S.schedDb = null; setSched(null); }
    const box = document.getElementById('blSched');
    if (box) box.outerHTML = schedHTML();
  }
  function paint() {
    if (App.currentSection() !== 'backup') return;
    const box = document.getElementById('blBody');
    if (box) box.innerHTML = bodyHTML(); else App.renderMain();
  }

  // ---------------------------------------------------------------- vẽ trang
  const HEAD = '<div class="panel-head ph"><span class="secno">SL</span><div class="ph-title"><h2>Sao lưu dữ liệu</h2><span class="en">Backup</span></div></div>';
  function render() {
    if (!isAdmin()) return `<section class="panel">${HEAD}${States.empty('Chỉ tài khoản Quản trị xem và chạy sao lưu.')}</section>`;
    return `<section class="panel bl">${HEAD}<p>Mỗi ngày (giờ chọn ở mục Lịch sao lưu tự động), CSDL tự sao lưu toàn bộ dữ liệu thô (danh mục, biên bản, số đo, đánh giá…) thành tệp JSON vào Google Drive của chủ dự án. `
      + 'Không gồm tệp .docx / .pdf. Giữ mọi bản 30 ngày gần nhất và bản đầu tiên mỗi tháng trong 12 tháng.</p>'
      + `<div id="blBody">${bodyHTML()}</div>${schedHTML()}${setupHTML()}${zipHTML()}${restoreHTML()}</section>`;
  }

  function bodyHTML() {
    if (S.err) {
      const miss = /backup_runs|does not exist|schema cache/i.test(S.err.message || '');
      return miss ? '<div class="callout warn" role="alert"><b>Chưa cài sao lưu tự động.</b> Chạy migration 20261223000200_backup_runs.sql và làm theo hướng dẫn cài đặt (mục Kiểm tra cài đặt bên dưới).</div>'
        : States.error('Không tải được nhật ký sao lưu', S.err, { action: { label: 'Thử lại', attrs: 'data-bl="reload"' } });
    }
    if (!S.runs) return States.loading('Đang tải nhật ký sao lưu…');
    const st = B().statusOf(S.runs, new Date(), B().overdueH(S.sched));
    const last = st.last, run = st.running, lastErr = S.runs[0] && S.runs[0].status === 'error' ? S.runs[0] : null;
    let h = `<div class="bl-status st-${st.tone}" role="status"><div class="bl-status-v">${esc(st.text)}</div>`;
    if (last) {
      h += `<div class="bl-status-s">Lần thành công gần nhất: <b>${esc(vnTime(last.finished_at))}</b> · ${num(last.n_rows)} dòng · ${esc(B().fmtBytes(last.n_bytes))} · ${esc(B().KIND[last.kind] || last.kind)}`
        + (last.folder_url ? ` · <a href="${esc(last.folder_url)}" target="_blank" rel="noopener">Mở thư mục trên Drive</a>` : '') + '</div>';
    }
    h += '</div>';
    if (run) h += runHTML(run);
    else if (lastErr) h += `<div class="callout warn" role="alert"><b>Lần sao lưu ${esc(vnTime(lastErr.started_at))} bị lỗi:</b> ${esc(lastErr.error || 'không rõ')}. Bấm Chạy tiếp để làm nốt từ chỗ dừng.</div>`;
    h += '<div class="row-actions">'
      + (run ? `<button type="button" class="btn" data-bl="cancel" data-id="${esc(run.id)}" ${S.busy ? 'disabled' : ''}>Hủy lần đang chạy</button>`
        : `<button type="button" class="btn primary" data-bl="start" ${S.busy ? 'disabled' : ''}>${S.busy === 'start' ? 'Đang bắt đầu…' : 'Sao lưu ngay lên Drive'}</button>`
          + (lastErr ? `<button type="button" class="btn" data-bl="retry" data-id="${esc(lastErr.id)}" ${S.busy ? 'disabled' : ''}>Chạy tiếp lần bị lỗi</button>` : ''))
      + '<button type="button" class="btn small" data-bl="reload">Làm mới</button></div>';
    h += historyHTML();
    return h;
  }

  // Đồng hồ máy này có thể lệch giờ máy chủ: không so heartbeat_at (giờ máy chủ) với Date.now(). Ghi lúc (giờ máy này) thấy
  // heartbeat_at đổi; quá 3 phút không đổi → chậm. Thời gian chạy = (heartbeat − bắt đầu, cùng giờ máy chủ) + thời gian từ lúc thấy.
  const seen = { id: '', hb: '', at: 0 };
  function runClock(run) {
    if (seen.id !== run.id || seen.hb !== run.heartbeat_at) { seen.id = run.id; seen.hb = run.heartbeat_at; seen.at = Date.now(); }
    const since = Date.now() - seen.at;
    return { ms: Math.max(0, new Date(run.heartbeat_at) - new Date(run.started_at)) + since, stale: since > 180000 };
  }
  function runHTML(run) {
    const p = B().progressOf(run);
    const clk = runClock(run), stale = clk.stale;
    let h = `<div class="bl-run"><div class="bl-run-h"><b>Đang sao lưu… ${p.pct} %</b> <span class="note">${esc(B().KIND[run.kind] || run.kind)} · bắt đầu ${esc(vnTime(run.started_at))} · ${esc(durMs(clk.ms))}</span></div>`
      + `<progress class="bl-bar" max="100" value="${p.pct}" aria-label="Tiến trình sao lưu">${p.pct} %</progress>`
      + `<div>Bảng ${Math.min(p.i + 1, p.n)}/${p.n}: <b>${esc(p.current)}</b> — ${num(p.currentRows)} dòng · tổng ${num(run.n_rows)} dòng, ${esc(B().fmtBytes(run.n_bytes))}</div>`
      + (run.error ? `<div class="note">Bước vừa rồi lỗi, sẽ tự thử lại: ${esc(run.error)}</div>` : '')
      + (stale ? '<div class="note">Chưa thấy cập nhật hơn 3 phút — CSDL tự kiểm tra 5 phút một lần và chạy tiếp.</div>' : '');
    h += '<ul class="bl-tasks">' + p.tasks.map(k => `<li class="${k.now ? 'now' : k.skipped ? 'skip' : ''}"><span>${esc(k.label)}</span><span>${k.skipped ? 'bỏ qua' : k.done ? `${Icons.svg('check', 'ic-sm')} ${num(k.rows)}` : k.now ? `… ${num(k.rows)}` : ''}</span></li>`).join('') + '</ul></div>';
    return h;
  }

  function historyHTML() {
    if (!S.runs.length) return '<p class="note">Chưa có lần sao lưu nào.</p>';
    return `<h3>Lịch sử (${S.runs.length} lần gần nhất)</h3><ul class="bl-hist">` + S.runs.map(r => `<li><div><b>${esc(vnTime(r.started_at))}</b> · ${esc(B().KIND[r.kind] || r.kind)} · `
      + `<span class="badge st-${r.status === 'done' ? 'pass' : r.status === 'running' ? 'info' : r.status === 'error' ? 'fail' : 'warn'}">${esc(B().STATUS[r.status] || r.status)}</span>`
      + `<div class="note">${num(r.n_rows)} dòng · ${esc(B().fmtBytes(r.n_bytes))}${r.finished_at ? ` · ${esc(dur(r.started_at, r.finished_at))}` : ''}${r.error && r.status !== 'done' ? ` · ${esc(r.error)}` : ''}</div></div>`
      + (r.folder_url && r.status === 'done' ? `<a class="btn small" href="${esc(r.folder_url)}" target="_blank" rel="noopener">Drive</a>` : '') + '</li>').join('') + '</ul>';
  }

  // ---------------------------------------------------------------- lịch sao lưu tự động: mỗi ngày hoặc các ngày trong tháng, giờ Việt Nam, bật / tắt
  const hh = h => `${h}:00`;
  function schedHTML() {
    const sc = S.sched, dbs = S.schedDb;
    let h = '<div id="blSched" class="bl-sched"><h3>Lịch sao lưu tự động</h3>';
    if (sc === undefined) return h + '<p class="note">Đang đọc lịch…</p></div>';
    if (!sc) {
      const why = dbs && !dbs.cron ? 'Chưa bật tiện ích pg_cron trên Supabase' : 'Chưa có lịch sao lưu hằng ngày';
      return h + `<p class="note">${esc(why)} — xem mục Kiểm tra cài đặt bên dưới. Vẫn sao lưu được bằng nút Sao lưu ngay.</p></div>`;
    }
    if (!sc.enabled) h += '<div class="callout warn" role="alert"><b>Sao lưu tự động đang tắt.</b> Chỉ sao lưu khi bấm Sao lưu ngay. Bật lại ở dưới.</div>';
    else if (sc.hour != null) {
      const nx = B().nextRun(sc.hour, new Date(), sc.days);
      h += `<p>${esc(B().daysText(sc.days))} lúc <b>${hh(sc.hour)}</b> (giờ Việt Nam).${nx ? ` Lần tự động tiếp theo: <b>${esc(vnTime(nx))}</b>.` : ''}</p>`;
    } else h += `<p>Lịch đang đặt bằng SQL: <code>${esc(sc.raw)}</code> (giờ UTC). Chọn lịch dưới đây để đặt lại.</p>`;
    const dis = S.schedBusy ? ' disabled' : '', daysMode = F.mode === 'days';
    h += '<fieldset class="bl-sched-m"><legend>Tần suất</legend>'
      + `<label><input type="radio" name="blMode" value="daily"${daysMode ? '' : ' checked'}${dis}> Mỗi ngày</label>`
      + `<label><input type="radio" name="blMode" value="days"${daysMode ? ' checked' : ''}${dis}> Các ngày trong tháng</label></fieldset>`;
    if (daysMode) {
      h += '<div class="bl-days" role="group" aria-label="Ngày sao lưu trong tháng">'
        + Array.from({ length: 28 }, (_, i) => i + 1).map(d => {
          const on = F.days.includes(d);
          return `<button type="button" class="bl-day${on ? ' on' : ''}" data-bl="sched-day" data-d="${d}" aria-pressed="${on}"${dis}>${d}</button>`;
        }).join('') + '</div>'
        + `<p class="note">${F.days.length ? `Đã chọn ${F.days.length} ngày: ${F.days.join(', ')}.` : 'Bấm chọn ít nhất một ngày.'} Không có ngày 29–31 vì tháng thiếu ngày đó sẽ bị bỏ qua.</p>`;
    }
    const can = !daysMode || F.days.length > 0;
    h += '<div class="bl-sched-f"><label for="blHour">Giờ sao lưu</label>'
      + `<select id="blHour"${dis}>${Array.from({ length: 24 }, (_, i) => `<option value="${i}"${i === F.hour ? ' selected' : ''}>${hh(i)}</option>`).join('')}</select>`
      + `<button type="button" class="btn small primary" data-bl="sched-save"${dis}${can ? '' : ' disabled'}>${sc.enabled ? 'Lưu lịch' : 'Bật lại với lịch này'}</button>`
      + (sc.enabled ? `<button type="button" class="btn small" data-bl="sched-off"${dis}>Tắt sao lưu tự động</button>` : '')
      + '</div></div>';
    return h;
  }
  function paintSched() { const box = document.getElementById('blSched'); if (box) box.outerHTML = schedHTML(); }
  async function saveSched(enabled) {
    const hour = enabled ? F.hour : null, days = enabled && F.mode === 'days' ? F.days.slice() : null;
    if (enabled && days && !days.length) return;
    if (!enabled && !(await AppDialog.confirm('Tắt sao lưu tự động? CSDL sẽ không tự sao lưu nữa cho tới khi bật lại. Nút Sao lưu ngay vẫn dùng được; bản sao lưu cũ trên Drive giữ nguyên.', { ok: 'Tắt sao lưu tự động', danger: true }))) return;
    S.schedBusy = true; App.renderMain();
    try {
      const j = await DB.backupSetSchedule(enabled, hour, days);
      setSched(B().scheduleOf([j]));
      App.toast(enabled ? `Đã đặt sao lưu tự động: ${B().daysText(days)} lúc ${hh(hour)}` : 'Đã tắt sao lưu tự động');
    } catch (err) {
      const fn = /backup_set_schedule|does not exist|schema cache|PGRST202/i.test(err.message);
      const msg = fn ? (days ? 'Chưa chạy migration 20261224000200_backup_schedule_days.sql' : 'Chưa chạy migration 20261223000300_backup_schedule.sql') : err.message;
      App.toast('Không đổi được lịch: ' + msg, true);
    }
    S.schedBusy = false; App.renderMain();
  }

  // ---------------------------------------------------------------- kiểm tra cài đặt
  function setupHTML() {
    let h = '<details class="bl-setup"><summary>Kiểm tra cài đặt</summary><p class="note">Các bước cài một lần: docs/SAO_LUU_TU_DONG.md. Trang chỉ báo đã có hay chưa, không hiện giá trị khóa.</p>'
      + `<div class="row-actions"><button type="button" class="btn small" data-bl="check" ${S.checking ? 'disabled' : ''}>${S.checking ? 'Đang kiểm tra…' : 'Kiểm tra'}</button></div>`;
    if (S.setupErr) h += `<div class="callout warn">${esc(S.setupErr)}</div>`;
    if (S.setup) {
      const o = S.setup, db = o.db || {}, fn = o.fn || {}, sec = fn.secrets || {};
      const jobs = (db.jobs || []).map(j => j.name);
      const item = (ok, text, hint) => `<li class="${ok ? 'ok' : 'bad'}">${Icons.svg(ok ? 'check' : 'x')} ${esc(text)}${!ok && hint ? `<div class="note">${esc(hint)}</div>` : ''}</li>`;
      h += '<ul class="bl-check">'
        + item(db.cron, 'Tiện ích pg_cron', 'Database → Extensions → bật pg_cron, rồi chạy lại migration')
        + item(db.net, 'Tiện ích pg_net', 'Database → Extensions → bật pg_net, rồi chạy lại migration')
        + item(db.url && db.secret, 'Bí mật Vault: backup_project_url, backup_cron_secret', 'Tạo trong SQL Editor theo hướng dẫn')
        + item(jobs.includes('sao-luu-hang-ngay') && jobs.includes('sao-luu-kiem-tra'), 'Lịch chạy: hằng ngày và kiểm tra 5 phút', 'Chạy lại migration sau khi bật pg_cron, pg_net')
        + item(!o.fnErr, 'Edge Function backup đã triển khai', o.fnErr || '')
        + item(sec.GOOGLE_CLIENT_ID && sec.GOOGLE_CLIENT_SECRET && sec.GOOGLE_REFRESH_TOKEN, 'Bí mật Google: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN', 'Edge Functions → Secrets')
        + item(sec.BACKUP_CRON_SECRET, 'Bí mật BACKUP_CRON_SECRET (giống backup_cron_secret trong Vault)', 'Edge Functions → Secrets')
        + item(fn.google, 'Kết nối Google Drive', fn.googleError || '')
        + '</ul>';
      if (fn.root) h += `<p><a href="${esc(fn.root)}" target="_blank" rel="noopener">Mở thư mục “Sao lưu Site Test Report” trên Drive</a></p>`;
    }
    return h + '</details>';
  }
  async function check() {
    S.checking = true; S.setupErr = ''; App.renderMain();
    const o = {};
    try { o.db = await DB.backupSetup(); } catch (err) { o.db = {}; S.setupErr = /backup_setup_status|does not exist|schema cache/i.test(err.message) ? 'Chưa chạy migration 20261223000200_backup_runs.sql' : err.message; }
    try { o.fn = await DB.backupCall('check'); } catch (err) { o.fn = {}; o.fnErr = err.message; }
    S.setup = o; S.checking = false;
    if (o.db && o.db.jobs) { S.schedDb = o.db; setSched(B().scheduleOf(o.db.jobs)); }
    App.renderMain();
    const d = document.querySelector('.bl-setup'); if (d) d.setAttribute('open', '');
  }

  // ---------------------------------------------------------------- tải bản sao về máy (.zip)
  function zipHTML() {
    const z = S.zip;
    let h = '<details class="bl-zip"' + (z ? ' open' : '') + '><summary>Tải bản sao về máy (.zip)</summary>'
      + '<p class="note" data-notip>Tải một tệp .zip toàn bộ dữ liệu (cùng định dạng thư mục trên Drive).' + Tip.icon('Đọc bằng tài khoản đang đăng nhập. Dùng khi chưa cài Drive hoặc cần một bản cầm tay. Có thể mất vài phút.') + '</p>';
    if (z && z.running) h += `<progress class="bl-bar" max="${z.n}" value="${z.i}" aria-label="Tiến trình tải bản sao">${z.i}/${z.n}</progress><div>Đang đọc <b>${esc(z.label)}</b> — ${num(z.rows)} dòng</div>`;
    else if (z && z.err) h += `<div class="callout warn">Không tạo được bản sao: ${esc(z.err)}</div>`;
    else if (z && z.done) h += `<div class="callout">Đã tải ${esc(z.name)} — ${num(z.total)} dòng.</div>`;
    return h + `<div class="row-actions"><button type="button" class="btn small" data-bl="zip" ${z && z.running ? 'disabled' : ''}>Tải bản sao .zip</button></div></details>`;
  }
  async function zip() {
    if (!window.JSZip) throw new Error('Thiếu thư viện nén .zip');
    const zf = new JSZip(), list = B().TABLES, man = { app: 'site-test-report', kind: 'supabase-raw-backup', version: 1, source: 'app-zip', started: new Date().toISOString(), tables: [] };
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '_');
    S.zip = { running: true, i: 0, n: list.length, label: '', rows: 0 };
    let total = 0;
    for (let i = 0; i < list.length; i++) {
      const spec = list[i];
      S.zip.i = i; S.zip.label = spec.label; S.zip.rows = 0; App.renderMain();
      let rows = [], skipped = '';
      try {
        rows = await DB.backupReadTable(spec, n => { S.zip.rows = n; if (n % 5000 < 1000) App.renderMain(); });
      } catch (err) {
        if (/does not exist|schema cache|PGRST205|42P01/i.test(err.message)) skipped = 'Chưa có trên CSDL'; else throw err;
      }
      const name = `${spec.t}.0001.json`;
      if (!skipped) zf.file(`${stamp}/${name}`, JSON.stringify(rows));
      man.tables.push({ table: spec.t, rows: rows.length, files: skipped ? [] : [name], skipped: skipped || undefined });
      total += rows.length;
    }
    man.finished = new Date().toISOString();
    zf.file(`${stamp}/manifest.json`, JSON.stringify(man, null, 1));
    S.zip.label = 'nén tệp'; App.renderMain();
    const blob = await zf.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    const fname = `SaoLuu_SiteTest_${stamp}.zip`;
    App.download(blob, fname);
    S.zip = { done: true, name: fname, total };
  }

  // ---------------------------------------------------------------- khôi phục từ bản sao lưu .zip / .json (X44)
  // Chỉ thêm dòng còn thiếu (hàm backup_restore_rows): dòng đã có giữ nguyên. Xem trước chỉ đếm, không ghi.
  /** src: tên tệp → đọc chữ; plan: Backup.restorePlan; man: manifest; phase: đang chạy ('read' | 'dry' | 'run'); done: lần chạy xong gần nhất;
   * res: { bảng: tổng (Backup.addResult) }; cur: { i, n, label, rows } */
  const R = { src: null, plan: null, man: null, name: '', phase: '', done: '', res: {}, cur: null, err: '' };
  const rsSum = k => Object.values(R.res).reduce((a, x) => a + (Number(x[k]) || 0), 0);
  function restoreHTML() {
    const busy = !!R.phase, open = R.plan || R.err || busy ? ' open' : '';
    let h = `<details class="bl-restore"${open}><summary>Khôi phục từ bản sao lưu (.zip / .json)</summary>`
      + '<p class="note">Chọn tệp .zip của một bản sao lưu (nút Tải bản sao .zip ở trên, hoặc trên Drive bấm Tải xuống thư mục bản sao — Drive tự nén .zip), '
      + 'hoặc chọn các tệp .json của bản sao. <b>Chỉ thêm dòng còn thiếu</b>: dòng đã có trong CSDL giữ nguyên, không ghi đè, không xóa. '
      + 'Không khôi phục tệp Word / PDF và tài khoản đăng nhập.</p>'
      + `<label class="field"><span>Tệp bản sao lưu</span><input type="file" id="blRestoreFile" accept=".zip,.json,application/zip,application/json" multiple${busy ? ' disabled' : ''}></label>`;
    if (R.err) h += `<div class="callout warn" role="alert">${esc(R.err)}</div>`;
    if (R.phase === 'read') h += '<p class="note">Đang đọc tệp…</p>';
    if (R.plan && !R.err) {
      const m = R.man || {}, rowsOf = t => { const x = (m.tables || []).find(y => y.table === t); return x ? x.rows : null; };
      h += `<p>Bản sao lưu: <b>${esc(m.started ? vnTime(m.started) : R.name)}</b>${m.source === 'app-zip' ? ' (tải từ app)' : m.started ? ' (Drive)' : ''} · ${R.plan.tables.length} bảng`
        + (R.plan.unknown.length ? ` · bỏ qua ${R.plan.unknown.length} tệp không phải dữ liệu bảng` : '') + '</p>';
      if (R.cur && busy) h += `<progress class="bl-bar" max="${R.cur.n}" value="${R.cur.i}" aria-label="Tiến trình khôi phục">${R.cur.i}/${R.cur.n}</progress>`
        + `<div>${R.phase === 'dry' ? 'Đang xem trước' : 'Đang khôi phục'} <b>${esc(R.cur.label)}</b> — ${num(R.cur.rows)} dòng</div>`;
      const verb = R.done === 'run' || R.phase === 'run' ? 'đã thêm' : 'sẽ thêm';
      h += '<ul class="bl-hist bl-rs">' + R.plan.tables.map(x => {
        const r = R.res[x.t], n = rowsOf(x.t);
        const detail = r ? `${verb} <b>${num(r.inserted)}</b> · đã có ${num(r.existing)}`
          + (r.nouser ? ` · bỏ qua ${num(r.nouser)} (tài khoản không còn)` : '') + (r.nulled ? ` · ${num(r.nulled)} ô người sửa để trống` : '')
          + (r.failed ? ` · <span class="st-fail">${num(r.failed)} dòng thiếu dòng cha</span>` : '')
          + Object.entries(r.errors).map(([e, c]) => ` · <span class="st-fail">${num(c)} lỗi: ${esc(e)}</span>`).join('')
          : (n != null ? `${num(n)} dòng trong bản sao` : `${x.files.length} tệp`);
        return `<li><div><b>${esc(x.label)}</b><div class="note">${detail}</div></div></li>`;
      }).join('') + '</ul>';
      if (R.done && !busy) {
        const fail = rsSum('failed') + Object.values(R.res).reduce((a, x) => a + Object.values(x.errors).reduce((p, c) => p + c, 0), 0);
        h += R.done === 'dry'
          ? `<div class="callout">Xem trước: sẽ thêm <b>${num(rsSum('inserted'))}</b> dòng, ${num(rsSum('existing'))} dòng đã có (giữ nguyên). Chưa ghi gì vào CSDL.</div>`
          : `<div class="callout${fail ? ' warn' : ''}">Đã khôi phục: thêm <b>${num(rsSum('inserted'))}</b> dòng, ${num(rsSum('existing'))} dòng đã có giữ nguyên${fail ? `, <b>${num(fail)} dòng không nạp được</b> (xem từng bảng)` : ''}. Tải lại trang (F5) để thấy dữ liệu.</div>`;
      }
      h += `<div class="row-actions"><button type="button" class="btn small" data-bl="rs-dry"${busy ? ' disabled' : ''}>Xem trước</button>`
        + `<button type="button" class="btn small primary" data-bl="rs-run"${busy ? ' disabled' : ''}>Khôi phục</button>`
        + `<button type="button" class="btn small" data-bl="rs-clear"${busy ? ' disabled' : ''}>Bỏ chọn tệp</button></div>`;
    }
    return h + '</details>';
  }
  async function rsPick(files) {
    Object.assign(R, { src: null, plan: null, man: null, name: '', done: '', res: {}, cur: null, err: '', phase: 'read' });
    App.renderMain();
    try {
      const list = Array.from(files || []);
      if (!list.length) throw new Error('Chưa chọn tệp');
      const src = {};
      for (const f of list) {
        if (/\.zip$/i.test(f.name)) {
          if (!window.JSZip) throw new Error('Thiếu thư viện đọc .zip');
          const z = await JSZip.loadAsync(f);
          Object.values(z.files).forEach(e => { if (!e.dir) src[e.name] = () => e.async('string'); });
        } else if (/\.json$/i.test(f.name)) src[f.name] = () => f.text();
      }
      const plan = B().restorePlan(Object.keys(src));
      if (plan.error) throw new Error(plan.error);
      if (!plan.tables.length) throw new Error('Không thấy tệp dữ liệu bảng (<bảng>.0001.json) trong tệp đã chọn');
      R.src = src; R.plan = plan; R.name = list.map(f => f.name).join(', ');
      if (plan.manifest) { try { R.man = JSON.parse(await src[plan.manifest]()); } catch (e) { R.man = null; } }
    } catch (err) { R.err = err.message; }
    R.phase = '';
    App.renderMain();
  }
  async function rsGo(dry) {
    if (!dry) {
      const msg = `Khôi phục ${R.plan.tables.length} bảng từ bản sao lưu ${R.man && R.man.started ? vnTime(R.man.started) : R.name}? `
        + 'Chỉ thêm các dòng còn thiếu; dòng đã có trong CSDL giữ nguyên, không bị ghi đè hay xóa.';
      if (!(await AppDialog.confirm(msg, { ok: 'Khôi phục' }))) return;
    }
    R.phase = dry ? 'dry' : 'run'; R.done = ''; R.res = {}; R.err = '';
    const n = R.plan.tables.length;
    try {
      for (let i = 0; i < n; i++) {
        const x = R.plan.tables[i];
        R.cur = { i, n, label: x.label, rows: 0 }; App.renderMain();
        let acc = B().addResult(null, {}), retry = [];
        for (const f of x.files) {
          const rows = JSON.parse(await R.src[f]());
          if (!Array.isArray(rows)) throw new Error(`Tệp ${f} không phải danh sách dòng`);
          for (const part of B().chunkRows(rows)) {
            const r = await DB.backupRestoreRows(x.t, part, dry);
            acc = B().addResult(acc, r); retry = retry.concat(r.retry || []);
            R.cur.rows += part.length; R.res[x.t] = acc; App.renderMain();
          }
        }
        // Dòng thiếu dòng cha (vd máy con nằm trước máy mẹ trong tệp): gửi lại tới khi không thêm được nữa
        while (retry.length && !dry) {
          let more = [], added = 0;
          for (const part of B().chunkRows(retry)) {
            const r = await DB.backupRestoreRows(x.t, part, false);
            added += Number(r.inserted) || 0; acc.inserted += Number(r.inserted) || 0; acc.existing += Number(r.existing) || 0; more = more.concat(r.retry || []);
          }
          retry = more;
          if (!added) break;
        }
        acc.failed = retry.length; R.res[x.t] = acc;
      }
      R.done = dry ? 'dry' : 'run';
      if (!dry) App.toast(`Đã khôi phục: thêm ${num(rsSum('inserted'))} dòng`);
    } catch (err) {
      R.err = (dry ? 'Xem trước dừng: ' : 'Khôi phục dừng giữa chừng (các dòng đã thêm vẫn giữ; chạy lại sẽ chỉ thêm phần còn thiếu): ')
        + (/backup_restore_rows|PGRST202|schema cache/i.test(err.message) ? 'Chưa chạy migration 20261224000100_backup_restore.sql' : err.message);
    }
    R.phase = ''; R.cur = null;
    App.renderMain();
  }

  // ---------------------------------------------------------------- sự kiện
  async function action(act, b) {
    if (act === 'reload') { await load(); return; }
    if (act === 'check') { await check(); return; }
    if (act === 'rs-dry' || act === 'rs-run') { if (R.plan && !R.phase) await rsGo(act === 'rs-dry'); return; }
    if (act === 'rs-clear') { Object.assign(R, { src: null, plan: null, man: null, name: '', done: '', res: {}, cur: null, err: '' }); App.renderMain(); return; }
    if (act === 'sched-save' || act === 'sched-off') { await saveSched(act === 'sched-save'); return; }
    if (act === 'sched-day') {
      const d = Number(b.dataset.d);
      F.days = F.days.includes(d) ? F.days.filter(x => x !== d) : [...F.days, d].sort((x, y) => x - y);
      paintSched(); return;
    }
    if (act === 'zip') {
      try { await zip(); } catch (err) { S.zip = { err: err.message }; }
      App.renderMain(); return;
    }
    if (act === 'start' || act === 'retry') {
      S.busy = act; paint();
      try {
        const r = act === 'start' ? await DB.backupCall('start') : await DB.backupCall('retry', { id: b.dataset.id });
        App.toast(r && r.existing ? 'Đang có lần sao lưu chạy — hiện tiến trình lần đó' : 'Đã bắt đầu sao lưu lên Google Drive');
      } catch (err) { App.toast('Không bắt đầu được sao lưu: ' + err.message, true); }
      S.busy = ''; await load(); return;
    }
    if (act === 'cancel') {
      if (!(await AppDialog.confirm('Hủy lần sao lưu đang chạy? Thư mục dở dang trên Drive chuyển vào Thùng rác. Bản sao lưu cũ không bị ảnh hưởng.', { ok: 'Hủy sao lưu', danger: true }))) return;
      S.busy = 'cancel'; paint();
      try { await DB.backupCall('cancel', { id: b.dataset.id }); App.toast('Đã hủy lần sao lưu'); } catch (err) { App.toast('Không hủy được: ' + err.message, true); }
      S.busy = ''; await load();
    }
  }
  document.addEventListener('click', e => {
    const b = /** @type {HTMLElement|null} */ (e.target instanceof Element ? e.target.closest('[data-bl]') : null);
    if (!b || !b.dataset.bl) return;
    action(b.dataset.bl, b).catch(err => App.toast('Lỗi: ' + err.message, true));
  });
  document.addEventListener('change', e => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (t && t.id === 'blRestoreFile' && t.files) rsPick(t.files).catch(err => App.toast('Lỗi: ' + err.message, true));
    if (t && t.id === 'blHour') F.hour = Number(t.value);
    if (t && t.name === 'blMode') { F.mode = t.value === 'days' ? 'days' : 'daily'; paintSched(); }
  });
  function afterRender() { if (!S.runs && isAdmin()) load(); else schedule(); }
  function reset() { clearTimeout(S.timer); S.runs = null; S.err = null; S.setup = null; S.setupErr = ''; S.sched = undefined; S.schedDb = null; }

  /** Admin đăng nhập: quá hạn sao lưu → nhắc (mỗi ngày tối đa một lần trên máy này); chưa cài thì im lặng */
  async function nag() {
    if (!isAdmin()) return;
    const today = new Date().toISOString().slice(0, 10);
    if (LocalStore.get(LS_NAG) === today) return;
    let runs;
    try { runs = await DB.backupRuns(5); } catch (e) { return; }
    let lim;
    try { lim = B().overdueH(B().scheduleOf((await DB.backupSetup()).jobs)); } catch (e) { lim = undefined; }
    const st = B().statusOf(runs, new Date(), lim);
    if (st.tone !== 'fail' || !runs.length) return;
    LocalStore.set(LS_NAG, today);
    Notify.show({ type: 'warn', title: 'Sao lưu dữ liệu', msg: st.text, timeout: 0, action: { label: 'Xem', run: () => App.go('backup') } });
  }
  document.addEventListener('auth:changed', () => { reset(); setTimeout(nag, 1500); });

  window.BackupUI = { render, afterRender, reset, nag, _state: S, _form: F, _restore: R };
})();
