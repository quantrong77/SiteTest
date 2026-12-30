// Nhập hiện trường trên app (giai đoạn điện thoại): hàng chờ gửi từng ô, so ảnh dữ liệu, xử lý kết quả gửi / lấy số.
// Hàm thuần, không biết CSDL / giao diện / localStorage. CSDL: field_push, field_pull (migration 20261222000100_field_sync.sql,
// cấu hình thiết bị: 20261230000100_field_cfg.sql).
//
// Ảnh dữ liệu (snapshot): { 'v:<khóa ô>': 'giá trị', 'skip:<mã hạng mục>': '1', 'cfg:<tên>': 'JSON' } — ô trống, hạng mục
// có thực hiện thì không có khóa. Cấu hình thiết bị (cuộn đặt OLTC, số cuộn nhị thứ…): hiện trường đổi được, gửi cả giá trị dạng JSON.
// Phiên đồng bộ của một biên bản (S):
//   sid, rev        — biên bản, phiên bản hiện trường máy này đã lấy về
//   base            — ảnh dữ liệu máy này coi là “đã có trên CSDL” (sau khi hàng chờ gửi xong)
//   queue           — [{ cid, k, old, val, force?, tries }] ô sửa chưa được CSDL xác nhận (theo thứ tự sửa)
//   conflicts       — [{ k, cur, val, by, at }] ô người khác đã sửa khác: chờ người nhập chọn giữ số nào
//   errors          — [{ k, message }] ô CSDL không nhận (khóa lạ, quá dài) — chỉ báo, không gửi lại
//   cfg             — CSDL nhận được cấu hình (field_pull trả cfg: true); CSDL cũ: ô cấu hình đổi nằm ở hold, chưa gửi
//   cb              — base đã có phần cấu hình (phiên tạo trước khi có tính năng: chưa)
//   hold            — { 'cfg:<tên>': { old, val } } cấu hình đổi trên máy này mà CSDL chưa nhận được
//   phase, status   — giai đoạn hiện trường, trạng thái biên bản theo lần lấy số gần nhất
//   stop            — { code, message } CSDL từ chối cả biên bản (đã chốt, đã báo xong…): giữ hàng chờ, ngừng gửi
(function () {
  'use strict';

  const KEY_RE = /^(v|skip|cfg):[A-Za-z0-9_.:\-]{1,200}$/;
  const MAX_VAL = 4000;
  const BATCH = 200;

  const norm = x => { const s = x == null ? '' : String(x); return s.trim() === '' ? '' : s; };

  // Khóa cấu hình chỉ dùng trên máy / ở văn phòng (chọn trạm ngăn, template riêng của máy): không gửi. skip có khóa riêng.
  const CFG_LOCAL = /^(skip|layout|bayId|pick[A-Z]\w*|eqClaim|eqTempSn)$/;
  // JSON với khóa sắp thứ tự: cùng nội dung thì cùng chữ (CSDL jsonb trả khóa theo thứ tự khác)
  function canon(x) {
    if (Array.isArray(x)) return `[${x.map(y => canon(y === undefined ? null : y)).join(',')}]`;
    if (x && typeof x === 'object') return `{${Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canon(x[k])}`).join(',')}}`;
    return JSON.stringify(x);
  }
  const parse = s => { try { return JSON.parse(s); } catch (e) { return undefined; } };
  const isCfg = k => k.startsWith('cfg:');
  // giá trị CSDL trả về của một khóa → dạng dùng trong ảnh dữ liệu
  const normOf = (k, x) => { const s = norm(x); if (!isCfg(k) || s === '') return s; const o = parse(s); return o === undefined ? '' : canon(o); };

  /** Ảnh dữ liệu của biên bản (app_state) */
  function snapshot(st) {
    const out = {};
    Object.entries((st && st.v) || {}).forEach(([k, x]) => { const s = norm(x); if (s !== '') out['v:' + k] = s; });
    Object.entries(((st && st.cfg) || {}).skip || {}).forEach(([k, on]) => { if (on) out['skip:' + k] = '1'; });
    const cfg = (st && st.cfg) || {};
    Object.keys(cfg).forEach(k => {
      if (CFG_LOCAL.test(k) || cfg[k] === undefined || cfg[k] === null || (k === 'template' && cfg[k] === 'custom')) return;
      out['cfg:' + k] = canon(cfg[k]);
    });
    return out;
  }
  const get = (snap, k) => (snap && Object.prototype.hasOwnProperty.call(snap, k) ? snap[k] : '');
  const put = (snap, k, val) => { if (val === '') delete snap[k]; else snap[k] = val; };

  /** Ô khác nhau từ base sang cur → { edits: [{ k, old, val }], bad: [khóa không gửi được] } */
  function diff(base, cur) {
    const edits = [], bad = [];
    new Set([...Object.keys(base || {}), ...Object.keys(cur || {})]).forEach(k => {
      const old = get(base, k), val = get(cur, k);
      if (old === val) return;
      if (!KEY_RE.test(k) || val.length > MAX_VAL) bad.push(k);
      else edits.push({ k, old, val });
    });
    edits.sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0));
    return { edits, bad: bad.sort() };
  }

  /** Phiên đồng bộ mới khi mở biên bản (app_state lấy từ field_pull đầy đủ) */
  function create(sid, rev, appState) {
    return { sid, rev: Number(rev) || 0, base: snapshot(appState), cfg: false, cb: true, hold: {}, queue: [], conflicts: [], errors: [], files: [], sentFiles: 0, phase: null, status: 'draft', stop: null };
  }

  /**
   * Biên bản trên máy đã sửa → { edits, bad } để đưa vào hàng chờ. Cấu hình đổi mà CSDL chưa nhận được (chưa chạy migration):
   * ghi vào S.hold, base giữ nguyên → CSDL cập nhật xong thì lượt sau tự gửi.
   */
  function capture(S, snap) {
    if (!S.cb) { // phiên cũ chưa có phần cấu hình trong base: lấy cấu hình hiện tại làm mốc
      Object.keys(snap).filter(isCfg).forEach(k => { S.base[k] = snap[k]; });
      S.cb = true;
    }
    const d = diff(S.base, snap);
    S.hold = {};
    if (S.cfg) return d;
    d.edits.filter(e => isCfg(e.k)).forEach(e => { S.hold[e.k] = { old: e.old, val: e.val }; });
    return { edits: d.edits.filter(e => !isCfg(e.k)), bad: d.bad };
  }
  /** Mốc so sánh mới sau khi app nạp cả biên bản (app có thể chuẩn hóa vài ô); cấu hình chưa gửi được vẫn tính là đã đổi */
  function rebase(S, snap) {
    S.base = snap; S.cb = true;
    Object.keys(S.hold || {}).forEach(k => put(S.base, k, S.hold[k].old));
  }

  const isPending = (S, k) => S.queue.some(q => q.k === k) || S.conflicts.some(c => c.k === k);

  /**
   * Đưa các ô vừa sửa vào hàng chờ. Ô chưa gửi lần nào: gộp vào lượt sửa trước của ô đó (sửa về như cũ thì bỏ).
   * Ô đã gửi (có thể CSDL đã ghi mà máy chưa nhận trả lời): thêm lượt mới, old = giá trị lượt trước.
   * Ô đang có xung đột: chỉ đổi “số của tôi” trong xung đột — người nhập vẫn phải chọn.
   * mkCid(): mã duy nhất của mỗi lượt sửa (gửi lại khi mất sóng không ghi hai lần).
   */
  function enqueue(S, edits, mkCid) {
    edits.forEach(e => {
      const c = S.conflicts.find(x => x.k === e.k);
      if (c) { c.val = e.val; put(S.base, e.k, e.val); return; }
      let last = null;
      for (let i = S.queue.length - 1; i >= 0; i--) if (S.queue[i].k === e.k) { last = S.queue[i]; break; }
      if (last && !last.tries) {
        last.val = e.val;
        if (last.val === last.old && !last.force) S.queue.splice(S.queue.indexOf(last), 1);
      } else {
        S.queue.push({ cid: mkCid(), k: e.k, old: e.old, val: e.val, tries: 0 });
      }
      put(S.base, e.k, e.val);
    });
    return S;
  }

  /** Lượt gửi kế tiếp (tối đa BATCH ô) → mảng gửi cho field_push; đánh dấu đã thử gửi */
  function batch(S) {
    if (S.stop) return [];
    return S.queue.slice(0, BATCH).map(q => {
      q.tries = (q.tries || 0) + 1;
      const o = { cid: q.cid, k: q.k, old: q.old, val: q.val };
      if (q.force) o.force = true;
      return o;
    });
  }

  /** Kết quả field_push → S (bỏ ô đã ghi, chuyển ô xung đột / lỗi ra khỏi hàng chờ) */
  function afterPush(S, res) {
    if (!res) return S;
    if (res.ok === false) { S.stop = { code: res.code || 'ERROR', message: res.message || 'CSDL không nhận số' }; return S; }
    S.stop = null;
    const done = new Set(res.applied || []);
    (res.conflicts || []).forEach(c => {
      done.add(c.cid);
      S.conflicts = S.conflicts.filter(x => x.k !== c.k);
      S.conflicts.push({ k: c.k, cur: normOf(c.k, c.cur), val: normOf(c.k, c.val), by: c.by || '', at: c.at || '' });
    });
    (res.errors || []).forEach(e => {
      done.add(e.cid);
      S.errors = S.errors.filter(x => x.k !== e.k).concat([{ k: e.k || '', message: e.message || 'Ô không hợp lệ' }]);
    });
    S.queue = S.queue.filter(q => !done.has(q.cid));
    return S;
  }

  /**
   * Kết quả field_pull → { full, state, apply }.
   *   full: CSDL trả cả biên bản (mở lần đầu / văn phòng mở lại): state = app_state đè số đang chờ gửi của máy này lên.
   *   delta: apply = [{ k, val, by, at }] ô người khác vừa nhập, máy này cần ghi vào biên bản đang mở.
   * Ô đang chờ gửi hoặc đang xung đột: giữ số trên máy (CSDL sẽ báo xung đột khi gửi nếu khác).
   * Gọi enqueue(diff(base, ảnh hiện tại)) ngay trước đó để không ghi đè ô vừa gõ.
   */
  function afterPull(S, res) {
    if (!res) return { full: false, state: null, apply: [] };
    if (res.ok === false) { S.stop = { code: res.code || 'ERROR', message: res.message || 'Không lấy được số' }; return { full: false, state: null, apply: [] }; }
    S.phase = res.phase || null;
    S.cfg = !!res.cfg;
    S.status = res.status || S.status;
    if (S.stop && S.phase === 'open' && S.status === 'draft') S.stop = null; // văn phòng mở lại: gửi tiếp
    if (res.full) {
      const st = JSON.parse(JSON.stringify(res.app_state || {}));
      st.v = st.v || {};
      st.cfg = st.cfg || {};
      const mine = {};
      Object.keys(S.hold || {}).forEach(k => { mine[k] = S.hold[k].val; });
      S.queue.forEach(q => { mine[q.k] = q.val; });
      S.conflicts.forEach(c => { mine[c.k] = c.val; });
      S.base = snapshot(st);
      S.conflicts.forEach(c => { c.cur = get(S.base, c.k); });
      S.conflicts = S.conflicts.filter(c => c.cur !== c.val);
      Object.keys(mine).forEach(k => { setIn(st, k, mine[k]); put(S.base, k, mine[k]); });
      S.rev = Number(res.rev) || 0;
      return { full: true, state: st, apply: [] };
    }
    const apply = [];
    (res.changes || []).forEach(ch => {
      const val = normOf(ch.k, ch.val);
      // ô đang xung đột: người khác sửa tiếp → cập nhật “số trên CSDL” để người nhập chọn theo số mới nhất; trùng số của tôi thì hết xung đột
      const c = S.conflicts.find(x => x.k === ch.k);
      if (c) {
        if (val === c.val) S.conflicts = S.conflicts.filter(x => x !== c);
        else Object.assign(c, { cur: val, by: ch.by || '', at: ch.at || '' });
        return;
      }
      if (isPending(S, ch.k)) return;
      if (get(S.base, ch.k) === val) return;
      put(S.base, ch.k, val);
      apply.push({ k: ch.k, val, by: ch.by || '', at: ch.at || '' });
    });
    S.rev = Math.max(S.rev, Number(res.rev) || 0);
    return { full: false, state: null, apply };
  }

  /** Ghi một ô ('v:…' / 'skip:…' / 'cfg:…') vào app_state */
  function setIn(st, k, val) {
    const i = k.indexOf(':'), kind = k.slice(0, i), name = k.slice(i + 1);
    if (kind === 'v') { st.v = st.v || {}; if (val === '') delete st.v[name]; else st.v[name] = val; }
    else if (kind === 'skip') {
      st.cfg = st.cfg || {};
      st.cfg.skip = Object.assign({}, st.cfg.skip);
      if (val === '') delete st.cfg.skip[name]; else st.cfg.skip[name] = true;
    } else if (kind === 'cfg') {
      st.cfg = st.cfg || {};
      const o = val === '' ? undefined : parse(val);
      if (o === undefined) delete st.cfg[name]; else st.cfg[name] = o;
    }
  }

  /** Xung đột: 'mine' — gửi lại số của tôi (ghi đè, có ghi nhật ký); 'theirs' — nhận số đang có trên CSDL. → ô cần ghi vào biên bản */
  function resolve(S, k, choice, mkCid) {
    const c = S.conflicts.find(x => x.k === k);
    if (!c) return null;
    S.conflicts = S.conflicts.filter(x => x !== c);
    if (choice === 'mine') {
      S.queue.push({ cid: mkCid(), k, old: c.cur, val: c.val, force: true, tries: 0 });
      put(S.base, k, c.val);
      return null;
    }
    put(S.base, k, c.cur);
    return { k, val: c.cur };
  }

  /** Tình trạng gửi để hiện trên thanh: 'stop' | 'conflict' | 'pending' | 'synced' */
  function state(S) {
    if (!S) return 'synced';
    if (S.stop) return 'stop';
    if (S.conflicts.length) return 'conflict';
    if (S.queue.length) return 'pending';
    return 'synced';
  }

  /** Báo xong hiện trường: chỉ khi đã gửi hết và không còn xung đột → '' hoặc lý do */
  function finishBlock(S) {
    if (!S) return 'Chưa mở biên bản hiện trường.';
    if (S.conflicts.length) return `Còn ${S.conflicts.length} ô xung đột: chọn giữ số nào trước khi báo xong.`;
    if (S.queue.length) return `Còn ${S.queue.length} ô chưa gửi lên CSDL (mất sóng?). Bấm Gửi ngay khi có sóng rồi báo xong.`;
    if ((S.files || []).length) return `Còn ${S.files.length} ảnh / file chưa gửi lên CSDL. Chờ gửi xong (hoặc bỏ file lỗi) rồi báo xong.`;
    if (S.phase && S.phase !== 'open') return 'Biên bản không còn ở giai đoạn nhập hiện trường.';
    return '';
  }

  // Ảnh / file gửi từ hiện trường: field/<mã biên bản>/<thời điểm>_<mã>_<tên không dấu> (CSDL: field_path_session)
  function fileName(name) {
    const s = String(name || 'file').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
      .replace(/[^\w.-]+/g, '_').replace(/^[_.]+|_+$/g, '');
    const dot = s.lastIndexOf('.'), ext = dot > 0 ? s.slice(dot).slice(0, 12) : '', stem = (dot > 0 ? s.slice(0, dot) : s).slice(0, 80).replace(/_+$/, '');
    return (stem || 'file') + ext;
  }
  function filePath(sid, name, when, tag) {
    const d = when instanceof Date ? when : new Date(when);
    const p2 = n => String(n).padStart(2, '0');
    const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
    return `field/${sid}/${stamp}_${String(tag || '').replace(/[^\w-]/g, '').slice(0, 24)}_${fileName(name)}`;
  }
  const fileKind = type => (/^image\//.test(String(type || '')) ? 'PHOTO' : 'OTHER');

  window.FieldSync = { canon, CFG_LOCAL, capture, rebase, fileName, filePath, fileKind, KEY_RE, BATCH, snapshot, diff, create, enqueue, batch, afterPush, afterPull, setIn, resolve, state, finishBlock };
})();
