// Kho dữ liệu Supabase: kết nối, đăng nhập, ghi/đọc lần thí nghiệm, thiết bị, tài liệu, danh mục.
// Không biết loại thiết bị: các dòng số liệu do mô-đun loại thiết bị dựng sẵn (js/domain/types/*/to-rows.js).
(function () {
  'use strict';
  const LS_CFG = 'bbtn-mba.supabase';
  const BUCKET = 'test-documents';

  // ======================================================================= Supabase I/O
  let client = null, user = null, role = 'none', profile = null;
  // Cấu hình do trang cung cấp (js/config.js, GitHub Pages) luôn được ưu tiên; cấu hình nhập tay chỉ dùng khi trang chưa có
  const siteCfg = () => { const c = window.SUPABASE_CONFIG || {}; return c.url && c.key ? { url: c.url, key: c.key, fromSite: true } : null; };
  const cfgGet = () => {
    const site = siteCfg();
    if (site) { LocalStore.remove(LS_CFG); return site; }
    return LocalStore.getJSON(LS_CFG, {});
  };
  // Kiểm tra URL + key với máy chủ trước khi dùng: trả về null nếu hợp lệ, hoặc câu báo lỗi
  async function checkConfig(url, key) {
    if (!/^https:\/\/[\w-]+\.supabase\.co\/?$/.test(String(url).trim()) && !/^https?:\/\//.test(String(url).trim())) return 'URL không đúng dạng https://<mã-project>.supabase.co';
    try {
      const r = await fetch(String(url).trim().replace(/\/$/, '') + '/auth/v1/settings', { headers: { apikey: String(key).trim() } });
      if (r.status === 401) return 'Key không hợp lệ cho project này. Chép lại key “anon public” (Project Settings → API Keys), không dùng key service_role.';
      if (!r.ok) return `Máy chủ trả mã ${r.status}. Kiểm tra lại URL project.`;
      return null;
    } catch (e) { return 'Không kết nối được tới URL này. Kiểm tra lại URL và mạng.'; }
  }

  // Đếm số yêu cầu mạng đang chạy để giao diện hiện vạch tiến trình
  let inflight = 0;
  const activity = n => { inflight = Math.max(0, inflight + n); document.dispatchEvent(new CustomEvent('db:activity', { detail: inflight })); };
  const trackedFetch = (...args) => { activity(1); return fetch(...args).finally(() => activity(-1)); };

  function connect(url, key) {
    if (url !== undefined && !siteCfg()) LocalStore.setJSON(LS_CFG, { url: String(url).trim(), key: String(key).trim() });
    const c = cfgGet();
    client = null; user = null; role = 'none'; profile = null;
    if (!c.url || !c.key || !window.supabase) return false;
    client = window.supabase.createClient(c.url.trim(), c.key.trim(), {
      // implicit: máy chủ trả phiên thẳng về trang (#access_token), không có bước đổi mã ?code= dễ lỗi trên trang tĩnh
      auth: { persistSession: true, storageKey: 'bbtn-mba-auth', flowType: 'implicit', detectSessionInUrl: true, autoRefreshToken: true },
      global: { fetch: trackedFetch },
    });
    return true;
  }
  const need = () => { if (!client) throw new Error('Chưa cấu hình kết nối Supabase (URL + anon key)'); return client; };
  const chk = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  // Giữ mã lỗi của Supabase Auth để giao diện diễn giải thành thông báo dễ hiểu
  const authChk = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message), { code: error.code, status: error.status }); return data; };

  // Vai trò lần trước của tài khoản trên máy này: chỉ để hiện đúng trang khi hỏi vai trò bị lỗi mạng (quyền thật do CSDL kiểm)
  const LS_ROLE = 'bbtn-mba.lastRole';
  async function refreshUser() {
    if (!client) return null;
    const { data } = await client.auth.getSession();
    user = data && data.session ? data.session.user : null;
    role = 'none'; profile = null;
    if (user) {
      const meta = user.user_metadata || {};
      const r = await client.from('app_users').select('role, full_name, avatar_url').eq('user_id', user.id).maybeSingle();
      let row = r.data || {};
      if (r.error) { const last = LocalStore.getJSON(LS_ROLE, null); if (last && last.id === user.id) row = last; }
      else LocalStore.setJSON(LS_ROLE, { id: user.id, role: row.role || 'none', full_name: row.full_name || null, avatar_url: row.avatar_url || null });
      role = row.role || 'none';
      profile = {
        email: user.email,
        name: row.full_name || meta.full_name || meta.name || (user.email || '').split('@')[0],
        avatar: row.avatar_url || meta.avatar_url || meta.picture || null,
        provider: (user.app_metadata && user.app_metadata.provider) || 'email',
      };
    }
    return user;
  }
  async function signIn(email, password) { authChk(await need().auth.signInWithPassword({ email, password })); return refreshUser(); }
  // Trả về true nếu cần xác nhận email trước khi đăng nhập
  async function signUp(email, password) {
    const d = authChk(await need().auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } }));
    await refreshUser();
    return !d.session;
  }
  const appUrl = () => location.origin + location.pathname;
  async function signInWithGoogle() {
    if (location.protocol === 'file:') {
      throw Object.assign(new Error('file-protocol'), { code: 'file_protocol' });
    }
    // Hỏi trước máy chủ xem Google đã bật chưa — nếu chưa, Supabase chỉ trả trang JSON lỗi sau khi đã chuyển trang
    try {
      const c = cfgGet();
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 4000); // mạng chậm: bỏ qua bước kiểm tra, không giữ người dùng chờ
      const r = await fetch(c.url.trim().replace(/\/$/, '') + '/auth/v1/settings', { headers: { apikey: c.key.trim() }, signal: ctl.signal })
        .finally(() => clearTimeout(timer));
      if (r.ok) {
        const s = await r.json();
        if (s.external && s.external.google === false) throw Object.assign(new Error('google-disabled'), { code: 'google_disabled' });
      }
    } catch (e) { if (e.code === 'google_disabled') throw e; /* lỗi mạng: để bước chuyển trang tự báo */ }
    authChk(await need().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: appUrl(), queryParams: { prompt: 'select_account' } } }));
  }
  async function resetPassword(email) { authChk(await need().auth.resetPasswordForEmail(email, { redirectTo: appUrl() })); }
  async function updatePassword(password) { authChk(await need().auth.updateUser({ password })); }
  async function signOut() { if (client) authChk(await client.auth.signOut()); user = null; role = 'none'; profile = null; }
  // Kết quả khởi tạo phiên (gồm đổi mã ?code= → phiên khi quay về từ Google); trả về lỗi nếu có
  const authInit = async () => (client && client.auth.initialize ? client.auth.initialize() : { error: null });
  const onAuthChange = cb => (client ? client.auth.onAuthStateChange(cb).data.subscription : null);

  // Tạo/cập nhật thiết bị theo (loại, số chế tạo); thiết bị cha trước, chỉ ghi các trường có giá trị
  // bayId: ngăn lộ gắn cho thiết bị chính (không có cha) nếu thiết bị chưa thuộc ngăn nào
  // Thiết bị theo (loại, số chế tạo): khớp đúng chuỗi trước; không có thì khớp bỏ qua khoảng trắng / hoa thường
  // ("1234 567" trong BBTN cũ ≡ "1234567" đã có) — nhiều bản ghi khớp: ưu tiên bản đã gắn ngăn
  const serialPattern = key => key.split('').map(ch => ch.replace(/[%_\\]/g, '\\$&')).join('%');
  async function findEquipment(classCode, serial) {
    const key = Common.serialKey(serial);
    if (!key) return null;
    const cols = 'id, rated, bay_id, serial_no';
    // khớp đúng chuỗi trước (mẫu gần đúng có thể trả nhiều hơn giới hạn và bỏ sót bản đúng → chèn trùng)
    const exact = chk(await need().from('equipment').select(cols).eq('class_code', classCode).eq('serial_no', String(serial).trim()).limit(1));
    const rows = exact.concat(chk(await need().from('equipment').select(cols).eq('class_code', classCode).ilike('serial_no', serialPattern(key)).limit(500)));
    const hits = rows.filter((x, i) => Common.serialKey(x.serial_no) === key && rows.findIndex(y => y.id === x.id) === i);
    // ưu tiên: đã gắn ngăn → cách viết sạch (không dấu câu thừa) → đúng chuỗi → bản đầu
    const rank = x => (x.bay_id ? 4 : 0) + (x.serial_no === Common.cleanSerial(x.serial_no) ? 2 : 0) + (x.serial_no === serial ? 1 : 0);
    return hits.slice().sort((a, b) => rank(b) - rank(a))[0] || null;
  }

  // Thiết bị tạo trước (số chế tạo tạm "TAM-…", Common.isTempSerial) mà máy thật chưa có trong CSDL → nhận máy tạm:
  // 1) máy tạm đã chọn trên app / mã thiết bị của phiếu hiện trường (claim: { A|B|C|'': id }), đúng loại, còn số tạm;
  // 2) không có: máy tạm duy nhất cùng loại, cùng pha trong ngăn của biên bản (pha trống: máy không ghi pha;
  //    máy một pha mà ngăn chỉ có máy tạm không ghi pha → nhận máy đó)
  async function claimTemp(r, bayId, claim) {
    const cols = 'id, rated, bay_id, serial_no, phase, class_code';
    const ph = /^[ABC]$/i.test(String(r.phase || '').trim()) ? String(r.phase).trim().toUpperCase() : '';
    const want = claim && (claim[ph] || claim['']);
    if (want) {
      const x = chk(await need().from('equipment').select(cols).eq('id', want).limit(1))[0];
      if (x && x.class_code === r.class_code && Common.isTempSerial(x.serial_no)) return x;
    }
    if (!bayId) return null;
    const rows = chk(await need().from('equipment').select(cols).eq('bay_id', bayId).eq('class_code', r.class_code)
      .ilike('serial_no', 'TAM-%').is('parent_id', null).is('removed_on', null)).filter(x => Common.isTempSerial(x.serial_no));
    const phOf = x => (/^[ABC]$/i.test(String(x.phase || '').trim()) ? String(x.phase).trim().toUpperCase() : '');
    const same = rows.filter(x => phOf(x) === ph);
    const fit = same.length || !ph ? same : rows.filter(x => !phOf(x));
    return fit.length === 1 ? fit[0] : null;
  }

  async function ensureEquipment(refs, bayId, claim) {
    const ids = {};
    const order = refs.filter(r => !r.parent).concat(refs.filter(r => r.parent));
    for (const r of order) {
      const payload = { class_code: r.class_code, serial_no: r.serial_no };
      ['name', 'position', 'phase', 'manufacturer', 'model', 'year_made'].forEach(k => { if (r[k] !== undefined && r[k] !== null && r[k] !== '') payload[k] = r[k]; });
      if (r.parent) payload.parent_id = ids[r.parent];
      const cur = await findEquipment(r.class_code, r.serial_no);
      // máy tạm được nhận: ghi số chế tạo thật vào máy tạm (giữ ngăn của máy tạm)
      if (!cur && !r.parent && !Common.isTempSerial(r.serial_no)) {
        const tmp = await claimTemp(r, bayId, claim);
        if (tmp) {
          if (tmp.bay_id) delete payload.bay_id; else if (bayId) payload.bay_id = bayId;
          if (r.rated) payload.rated = Object.assign({}, tmp.rated || {}, Object.fromEntries(Object.entries(r.rated).filter(([, x]) => x !== undefined && x !== null && x !== '')));
          chk(await need().from('equipment').update(payload).eq('id', tmp.id));
          ids[r.key] = tmp.id;
          continue;
        }
      }
      if (cur) delete payload.serial_no; // giữ cách viết số chế tạo đã có trong CSDL
      if (bayId && !r.parent && !(cur && cur.bay_id)) payload.bay_id = bayId;
      if (r.rated) payload.rated = Object.assign({}, cur ? cur.rated : {}, Object.fromEntries(Object.entries(r.rated).filter(([, x]) => x !== undefined && x !== null && x !== '')));
      if (cur) { chk(await need().from('equipment').update(payload).eq('id', cur.id)); ids[r.key] = cur.id; }
      else {
        const ins = await need().from('equipment').insert(payload).select('id').single();
        // đã có bản (loại, số chế tạo) mà lượt tìm không thấy → dùng bản đó thay vì báo lỗi trùng khóa
        const dup = ins.error && (ins.error.code === '23505' || /duplicate key/i.test(ins.error.message || ''))
          ? chk(await need().from('equipment').select('id, rated, bay_id').eq('class_code', r.class_code).eq('serial_no', payload.serial_no).limit(1))[0] : null;
        if (dup) {
          delete payload.serial_no;
          if (dup.bay_id) delete payload.bay_id;
          if (r.rated) payload.rated = Object.assign({}, dup.rated || {}, payload.rated);
          chk(await need().from('equipment').update(payload).eq('id', dup.id));
          ids[r.key] = dup.id;
        } else ids[r.key] = chk(ins).id;
      }
    }
    return ids;
  }

  async function writeSession(pack, sessionId, extra = {}) {
    if (!pack.session.test_date) throw new Error('Thiếu/không đọc được ngày thí nghiệm (dd/mm/yyyy)');
    const ids = await ensureEquipment(pack.refs, extra.bayId);
    extra = Object.assign({}, extra);
    delete extra.bayId;
    const body = Object.assign({}, pack.session, extra, { equipment_id: ids[pack.mainRef] });
    // biên bản lập trên app: luôn ghi baseline_reset (null = bỏ cờ "giá trị khởi đầu sau sửa chữa" đã lưu trước đó)
    if (body.source === 'field_app' && !('baseline_reset' in body)) body.baseline_reset = null;
    // CSDL chưa chạy migration 20261118000100 (chưa có cột) → ghi không kèm cột, chỉ báo lỗi khi cần lưu cờ
    const write = async q => {
      const r = await q(body);
      if (r.error && /baseline_reset/.test(r.error.message || '') && body.baseline_reset == null) {
        delete body.baseline_reset;
        return q(body);
      }
      return r;
    };
    let id = sessionId;
    if (id) {
      const upd = chk(await write(b => need().from('test_sessions').update(b).eq('id', id).select('id')));
      if (!upd.length) id = null; // đã bị xóa trên CSDL → tạo mới
    }
    if (!id) id = chk(await write(b => need().from('test_sessions').insert(b).select('id').single())).id;
    // lần thí nghiệm chuyển sang thiết bị khác (sửa số chế tạo): tài liệu đính kèm của lần này đi theo
    if (sessionId && id === sessionId) {
      try { chk(await need().from('documents').update({ equipment_id: ids[pack.mainRef] }).eq('session_id', id).neq('equipment_id', ids[pack.mainRef])); } catch (e) { console.warn('Không chuyển được tài liệu sang thiết bị mới:', e); }
    }
    const rows = pack.rows.map(r => { const o = Object.assign({}, r, { equipment_id: ids[r.eq] }); delete o.eq; return o; });
    const n = chk(await need().rpc('replace_session_data', { p_session_id: id, p_measurements: rows, p_findings: pack.findings || [] }));
    return { id, n, equipmentId: ids[pack.mainRef] };
  }

  // pack: dòng số liệu của biên bản (mô-đun loại thiết bị dựng); state lưu kèm để mở lại biên bản.
  // Lưu qua hàm save_session (migration 20261220000100): một giao dịch, không tạo bản trùng — lưu lại thì cập nhật.
  // opts: { sessionId (thay bản đang mở), newOnly (Lưu thành biên bản mới: không gửi bản đang mở), mode: 'auto'|'same_day_new'|'supersede',
  //   sameDayReason, supersedeId, confirmFinal }. CSDL trả mã cần hỏi người dùng → ném SessionSave.SaveCodeError (err.code, err.info).
  async function saveField(pack, state, status, opts = {}) {
    if (!pack.session.test_date) throw new Error('Thiếu/không đọc được ngày thí nghiệm (dd/mm/yyyy)');
    const appState = JSON.parse(JSON.stringify(state));
    delete appState.db; delete appState.sig; // chỉ dùng trên máy này
    const ids = await ensureEquipment(pack.refs, state.cfg.bayId || null, state.cfg.eqClaim || null);
    const equipmentId = ids[pack.mainRef];
    const session = Object.assign({}, pack.session, { app_state: appState });
    // biên bản lập trên app: luôn ghi baseline_reset (null = bỏ cờ "giá trị khởi đầu sau sửa chữa" đã lưu trước đó)
    if (session.source === 'field_app' && !('baseline_reset' in session)) session.baseline_reset = null;
    const rows = pack.rows.map(r => { const o = Object.assign({}, r, { equipment_id: ids[r.eq] }); delete o.eq; return o; });
    const openId = opts.newOnly ? null : (opts.sessionId || (state.db && state.db.sessionId) || null);
    const res = await need().rpc('save_session', {
      p_equipment_id: equipmentId, p_session: session, p_measurements: rows, p_findings: pack.findings || [],
      p_status: status || 'draft', p_session_id: openId, p_mode: opts.mode || 'auto',
      p_same_day_reason: opts.sameDayReason || null, p_supersede_id: opts.supersedeId || null, p_confirm_final: !!opts.confirmFinal });
    if (res.error && (res.error.code === 'PGRST202' || res.error.code === '42883' || /save_session/.test(res.error.message || '') && /find|exist/i.test(res.error.message || ''))) {
      throw new Error('CSDL chưa cập nhật (thiếu hàm save_session — chạy migration 20261220000100_session_dedupe.sql). Chưa lưu được biên bản.');
    }
    // chốt chặn hiện trường (guard_field_session, mã 55006): bản trên CSDL đang mở nhập hiện trường
    if (res.error && res.error.code === '55006') {
      throw new Error(openId
        ? 'Biên bản đang nhập ở hiện trường: chưa lưu cả biên bản được (sẽ đè số hiện trường). Chờ hiện trường báo Xong hiện trường hoặc bấm Kết thúc hiện trường và lấy số về (trang Lưu nháp & giao hiện trường) rồi mới lưu.'
        : 'Thiết bị này đã có biên bản cùng ngày đang nhập ở hiện trường, nên không lưu biên bản mới chồng lên được. Mở biên bản đó: Trang chủ → Biên bản đang ở hiện trường → Mở xem ở văn phòng.');
    }
    const out = chk(res);
    if (!out || !out.ok) throw new SessionSave.SaveCodeError(out);
    // lần thí nghiệm chuyển sang thiết bị khác (sửa số chế tạo): tài liệu đính kèm của lần này đi theo
    if (out.action === 'updated') {
      try { chk(await need().from('documents').update({ equipment_id: equipmentId }).eq('session_id', out.id).neq('equipment_id', equipmentId)); } catch (e) { console.warn('Không chuyển được tài liệu sang thiết bị mới:', e); }
    }
    return { id: out.id, n: out.n, equipmentId, action: out.action, status: out.status, daySeq: out.day_seq, supersededId: out.superseded_id || null };
  }

  // packs: các lần thí nghiệm xuất xưởng (mỗi máy một lần) do mô-đun loại thiết bị dựng từ file Test report
  async function importFactory(packs, fileName, fileBlob, bayId) {
    const out = [];
    for (const pack of packs) {
      if (!pack.session.test_date) throw new Error('Không đọc được ngày thí nghiệm trong file xuất xưởng');
      const ids = await ensureEquipment(pack.refs, bayId);
      const ex = chk(await need().from('test_sessions').select('id').eq('equipment_id', ids[pack.mainRef]).eq('kind', 'FAT').eq('source', 'factory_import').limit(1));
      const r = await writeSession(pack, ex.length ? ex[0].id : null, { status: 'final', bayId });
      if (fileBlob) await uploadDoc(r.id, r.equipmentId, 'FACTORY_REPORT', `${pack.serial}/factory/${fileName}`, fileName, fileBlob);
      out.push({ serial: pack.serial, id: r.id, n: r.n });
    }
    return out;
  }

  async function uploadDoc(sessionId, equipmentId, kind, path, fileName, blob) {
    const safe = path.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\w./-]+/g, '_');
    chk(await need().storage.from(BUCKET).upload(safe, blob, { upsert: true, contentType: blob.type || undefined }));
    chk(await need().from('documents').upsert({ session_id: sessionId, equipment_id: equipmentId, kind, storage_path: safe, file_name: fileName, size_bytes: blob.size },
      { onConflict: 'storage_path' }));
    return safe;
  }
  // Thư viện tài liệu dùng bucket riêng tư; xóa mục sẽ xóa cả file đã gắn.
  const listLibrary = async () => chk(await need().from('library_docs').select('*').order('priority', { ascending: false }).order('code'));
  const saveLibraryDoc = async row => chk(await need().from('library_docs').upsert(row).select().single());
  async function deleteLibraryDoc(id) {
    const row = chk(await need().from('library_docs').select('*').eq('id', id).maybeSingle());
    // xóa file trước: lỗi Storage thì bản ghi còn nguyên để thử lại (không để file mồ côi)
    const paths = Library.filesOf(row).map(f => f.path);
    if (paths.length) chk(await need().storage.from('library').remove(paths));
    return chk(await need().from('library_docs').delete().eq('id', id).select('id'));
  }
  // Một tài liệu giữ nhiều file (cột files, migration 20261205000100): file mới thêm vào danh sách, trùng tên thì ghi đè đúng file đó.
  // Chưa chạy migration (bản ghi không có cột files): giữ cách cũ — một file, file mới thay file trước.
  async function uploadLibraryFile(id, file) {
    const previous = chk(await need().from('library_docs').select('*').eq('id', id).maybeSingle());
    const multi = !!previous && Object.prototype.hasOwnProperty.call(previous, 'files');
    const safeName = String(file.name || 'tai_lieu').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'tai_lieu';
    // mạch nội bộ: thư mục schematic/ (Editor được tải lên, migration 20261210000100)
    const path = `${previous && previous.kind === 'schematic' ? 'schematic/' : ''}${id}/${safeName}`;
    chk(await need().storage.from('library').upload(path, file, { upsert: true, contentType: file.type || undefined }));
    if (multi) return chk(await need().from('library_docs').update(Library.addFile(previous, { path, name: file.name, size: file.size })).eq('id', id).select().single());
    const saved = chk(await need().from('library_docs').update({ file_path: path, file_name: file.name, size_bytes: file.size }).eq('id', id).select().single());
    if (previous && previous.file_path && previous.file_path !== path) chk(await need().storage.from('library').remove([previous.file_path]));
    return saved;
  }
  // Bỏ một file khỏi tài liệu (xóa trong kho file rồi cập nhật danh sách)
  async function removeLibraryFile(id, path) {
    const row = chk(await need().from('library_docs').select('*').eq('id', id).maybeSingle());
    if (!row) throw new Error('Không tìm thấy tài liệu');
    chk(await need().storage.from('library').remove([path]));
    const cols = Library.removeFile(row, path);
    if (!Object.prototype.hasOwnProperty.call(row, 'files')) delete cols.files;
    return chk(await need().from('library_docs').update(cols).eq('id', id).select().single());
  }
  const libraryFileUrl = async path => chk(await need().storage.from('library').createSignedUrl(path, 600));
  // Hướng dẫn đo do đơn vị chỉnh (Admin) — bảng workflow_guides; chưa chạy migration thì coi như chưa chỉnh
  const listGuides = async classCode => soft(need().from('workflow_guides').select('*').eq('class_code', classCode));
  const saveGuide = async row => chk(await need().from('workflow_guides')
    .upsert(Object.assign({}, row, { updated_by: user && user.id }), { onConflict: 'class_code,section_id,kind' }).select().single());
  const deleteGuide = async (classCode, sectionId, kind) => chk(await need().from('workflow_guides').delete()
    .eq('class_code', classCode).eq('section_id', sectionId).eq('kind', kind).select('section_id'));
  // Ảnh hướng dẫn: bucket riêng tư 'library', thư mục guide/<loại>/ (Admin ghi, mọi vai trò đọc)
  async function uploadGuideImage(path, blob) {
    chk(await need().storage.from('library').upload(path, blob, { upsert: true, contentType: blob.type || 'image/png' }));
    return path;
  }
  // Link tạm (1 giờ) cho nhiều ảnh một lần; ảnh chưa nạp → url rỗng
  async function guideImageUrls(paths) {
    if (!paths.length) return {};
    const r = await need().storage.from('library').createSignedUrls(paths, 3600);
    if (r.error) throw r.error;
    return Object.fromEntries((r.data || []).map(x => [x.path, x.error ? '' : x.signedUrl]));
  }
  async function downloadDoc(path) { return chk(await need().storage.from(BUCKET).download(path)); }

  // max: chỉ cần các lần gần nhất (trang chính); không có → đọc hết theo trang (trước đây cắt ở 500, biên bản cũ hơn không tìm thấy)
  const listSessions = async max => (max
    ? chk(await need().from('v_session_list').select('*').order('test_date', { ascending: false }).order('id').limit(max))
    : pageAll(() => need().from('v_session_list').select('*').order('test_date', { ascending: false }).order('id')));
  // Số liệu xuất xưởng: các lần thí nghiệm FAT; số liệu đo của một lần (kèm số chế tạo / loại / vị trí của thiết bị)
  // Supabase trả tối đa 1000 dòng mỗi lần (limit lớn hơn vẫn bị cắt, không báo lỗi): danh sách có thể dài thì đọc theo trang (pageAll),
  // sắp xếp kèm id để các trang không trùng / sót dòng
  const listFactorySessions = async () => pageAll(() => need().from('v_session_list').select('*').eq('kind', 'FAT').order('test_date', { ascending: false }).order('id'));
  const factoryMeasurements = async sessionId => pageAll(() => need().from('v_trend')
    .select('id, equipment_id, serial_no, class_code, equipment_name, position, item, param, config, phase, tap, value, value_text, unit, temp_c, value_norm, norm_temp_c, note')
    .eq('session_id', sessionId).order('item').order('param').order('config').order('phase').order('tap').order('id'));
  // Sửa tay số liệu xuất xưởng: thông tin lần thí nghiệm + từng dòng đo theo id (RLS: editor / admin)
  async function updateFactory(sessionId, meta, rows) {
    if (meta && Object.keys(meta).length) chk(await need().from('test_sessions').update(meta).eq('id', sessionId).select('id'));
    let n = 0;
    for (const r of rows || []) {
      const out = chk(await need().from('measurements').update({ value: r.value, value_text: r.value_text, value_norm: r.value_norm, note: r.note })
        .eq('id', r.id).eq('session_id', sessionId).select('id'));
      if (!out.length) throw new Error(`Không cập nhật được dòng ${r.id} (không có quyền hoặc đã bị xóa)`);
      n += out.length;
    }
    return n;
  }
  const loadSession = async id => chk(await need().from('test_sessions').select('*').eq('id', id).single());
  const deleteSession = async id => chk(await need().from('test_sessions').delete().eq('id', id).select('id'));
  // Xóa bản nháp vừa nhập (BBTN cũ): chỉ khi còn là nháp; số liệu đo, bản ghi tài liệu theo cascade; file gốc trên Storage xóa sau (lỗi file không chặn)
  async function deleteDraft(id) {
    const row = chk(await need().from('test_sessions').select('id,status').eq('id', id).maybeSingle());
    if (!row) return { deleted: true, files: 0, fileError: '' };
    if (row.status !== 'draft') throw new Error('Biên bản đã chốt — không xóa ở đây (xóa ở trang Biên bản đã lưu nếu có quyền)');
    const docs = await listDocs(id);
    const del = chk(await need().from('test_sessions').delete().eq('id', id).select('id'));
    if (!del.length) throw new Error('Không có quyền xóa (chỉ admin, hoặc editor xóa bản nháp do mình tạo)');
    const paths = docs.map(d => d.storage_path).filter(Boolean);
    let fileError = '';
    if (paths.length) { const r = await need().storage.from(BUCKET).remove(paths); if (r.error) fileError = r.error.message; }
    return { deleted: true, files: paths.length, fileError };
  }
  // Xóa một lần thí nghiệm xuất xưởng (số liệu đo, file đính kèm theo cascade) rồi xóa file gốc trên Storage (RLS: admin)
  async function deleteFactory(sessionId) {
    const docs = await listDocs(sessionId);
    const del = chk(await need().from('test_sessions').delete().eq('id', sessionId).select('id'));
    if (!del.length) throw new Error('Không có quyền xóa — chỉ admin xóa được số liệu xuất xưởng đã lưu');
    const paths = docs.map(d => d.storage_path).filter(Boolean);
    let fileError = '';
    if (paths.length) { const r = await need().storage.from(BUCKET).remove(paths); if (r.error) fileError = r.error.message; }
    return { files: paths.length, fileError };
  }
  // ---------------------------------------------------------------- G2: vị trí lắp đặt, tổ máy, thay thiết bị con
  // CSDL chưa chạy migration G2 (bảng / view chưa có) → danh sách rỗng, không báo lỗi khi chỉ đọc
  const missing = e => /does not exist|schema cache|Could not find/i.test((e && e.message) || '');
  async function soft(q) { const r = await q; if (r.error && missing(r.error)) return []; return chk(r); }
  const listLocations = async equipmentId => soft(need().from('v_equipment_location').select('*').eq('equipment_id', equipmentId).order('from_date'));
  const updateLocation = async (id, patch) => chk(await need().from('equipment_location').update(patch).eq('id', id).select('id'));
  const listGroups = async () => soft(need().from('v_equipment_groups').select('*').order('name'));
  const listGroupMembers = async groupId => soft(need().from('v_equipment_group_members').select('*').eq('group_id', groupId).order('phase').order('from_date'));
  async function createGroup(group, members) {
    const g = chk(await need().from('equipment_groups').insert(group).select('id').single());
    const rows = Object.entries(members || {}).filter(([, id]) => id).map(([phase, equipment_id]) => ({ group_id: g.id, phase, equipment_id }));
    if (rows.length) chk(await need().from('equipment_group_members').insert(rows).select('id'));
    return g.id;
  }
  const replaceGroupMember = async (groupId, phase, equipmentId, date, note) =>
    chk(await need().rpc('replace_group_member', { p_group: groupId, p_phase: phase, p_equipment: equipmentId, p_date: date, p_note: note || null }));
  const replaceComponent = async (oldId, o) => chk(await need().rpc('replace_component', {
    p_old: oldId, p_serial: o.serial, p_date: o.date, p_old_status: o.oldStatus || 'retired', p_model: o.model || null, p_manufacturer: o.manufacturer || null, p_note: o.note || null }));

  // Các lần thí nghiệm cùng số chế tạo máy chính và ngày (nhập BBTN cũ: báo trùng trước khi lưu)
  // Lần thí nghiệm cùng số chế tạo (bỏ qua khoảng trắng / hoa thường) và cùng ngày
  async function findSessions(serial, date) {
    const key = Common.serialKey(serial);
    if (!key) return [];
    const rows = chk(await need().from('v_session_list').select('*')
      .ilike('serial_no', serialPattern(key)).eq('test_date', date).neq('kind', 'FAT').limit(20));
    return rows.filter(r => Common.serialKey(r.serial_no) === key && r.status !== 'superseded').slice(0, 10);
  }
  // Biên bản hiện trường đang hiệu lực của cùng máy: theo số BB chuẩn hóa trước, không có thì theo ngày (lần 1 trong ngày)
  // (nhập BBTN cũ: file đã có trong CSDL → mở bản đã lưu, không lưu thêm bản)
  async function findExisting(serial, reportNo, date) {
    const key = Common.serialKey(serial);
    if (!key) return null;
    const no = SessionSave.normReportNo(reportNo);
    const q = need().from('v_session_list').select('*').ilike('serial_no', serialPattern(key)).neq('kind', 'FAT').neq('status', 'superseded');
    const rows = chk(await (no && date ? q.or(`report_no_norm.eq."${no.replace(/["\\]/g, '\\$&')}",test_date.eq.${date}`) : no ? q.eq('report_no_norm', no) : q.eq('test_date', date)).limit(40))
      .filter(r => Common.serialKey(r.serial_no) === key);
    return (no && rows.find(r => r.report_no_norm === no)) || rows.find(r => date && r.test_date === date && (r.day_seq || 1) === 1) || null;
  }
  // BBTN gần nhất (có biểu mẫu) của thiết bị — nguồn thông số khi CSDL / test report thiếu
  async function latestForm(equipmentId) {
    const r = chk(await need().from('test_sessions').select('id, test_date, app_state').eq('equipment_id', equipmentId)
      .not('app_state', 'is', null).neq('status', 'superseded').order('test_date', { ascending: false }).limit(1));
    return r.length ? { id: r[0].id, date: r[0].test_date, v: (r[0].app_state && r[0].app_state.v) || {}, cfg: (r[0].app_state && r[0].app_state.cfg) || null } : null;
  }
  const listDocs = async sessionId => chk(await need().from('documents').select('*').eq('session_id', sessionId).order('created_at'));
  const listEquipment = async () => pageAll(() => need().from('v_equipment').select('*').order('class_code').order('serial_no').order('id'));
  // Hồ sơ thiết bị (quét mã QR): một thiết bị, các lần thí nghiệm của thiết bị, kết luận của một lần, tài liệu / ảnh của thiết bị
  const equipmentById = async id => chk(await need().from('v_equipment').select('*').eq('id', id).maybeSingle());
  const equipmentSessions = async id => chk(await need().from('v_session_list').select('*').eq('equipment_id', id).order('test_date', { ascending: false }).limit(200));
  const sessionFindings = async sessionId => chk(await need().from('test_findings').select('section, item, location, status, measured, limit_text').eq('session_id', sessionId).in('status', ['fail', 'warn', 'pass']));
  const equipmentDocs = async id => chk(await need().from('documents').select('*').eq('equipment_id', id).order('created_at', { ascending: false }).limit(100));
  // Sao lưu tự động (X43, admin): nhật ký backup_runs, trạng thái cài đặt (lịch, Vault), gọi Edge Function backup
  const backupRuns = async (limit = 30) => chk(await need().from('backup_runs').select('id, kind, status, started_at, finished_at, heartbeat_at, folder_name, folder_url, progress, n_rows, n_bytes, steps, error').order('started_at', { ascending: false }).limit(limit));
  const backupSetup = async () => chk(await need().rpc('backup_setup_status'));
  // Giờ sao lưu hằng ngày (giờ Việt Nam 0–23, null: giữ giờ cũ) và bật / tắt sao lưu tự động — admin
  // Khôi phục (X44, admin): nạp một đợt dòng của một bảng — chỉ thêm dòng còn thiếu; dry: chỉ đếm
  const backupRestoreRows = async (table, rows, dry) => chk(await need().rpc('backup_restore_rows', { p_table: table, p_rows: rows, p_dry: !!dry }));
  /** days: các ngày trong tháng (1–28) — chỉ gửi khi có (hằng ngày / tắt vẫn chạy được với hàm cũ, chưa chạy migration 20261224000200) */
  const backupSetSchedule = async (enabled, hour, days) => chk(await need().rpc('backup_set_schedule',
    Object.assign({ p_enabled: enabled, p_hour: hour == null ? null : hour }, days && days.length ? { p_days: days } : {})));
  // Đọc cả bảng để tải bản sao .zip: duyệt theo khóa (spec.key) hoặc offset (spec.order khóa ghép); onPage(số dòng đã đọc)
  async function backupReadTable(spec, onPage) {
    const rows = [], page = spec.heavy ? 20 : 1000;
    let last = null;
    for (;;) {
      let q = need().from(spec.t).select('*').limit(page);
      if (spec.key) { q = q.order(spec.key, { ascending: true }); if (last !== null) q = q.gt(spec.key, last); }
      else { spec.order.split(',').forEach(c => { q = q.order(c, { ascending: true }); }); q = q.range(rows.length, rows.length + page - 1); }
      const data = chk(await q);
      rows.push(...data);
      if (spec.key && data.length) last = data[data.length - 1][spec.key];
      if (onPage) onPage(rows.length);
      if (data.length < page) return rows;
    }
  }
  async function backupCall(action, extra) {
    const { data, error } = await need().functions.invoke('backup', { body: Object.assign({ action }, extra || {}) });
    if (error) {
      let msg = error.message;
      try { const j = error.context && await error.context.json(); if (j && j.error) msg = j.error; } catch (e) { /* không có nội dung */ }
      if (/Failed to send|NOT_FOUND|404/i.test(msg)) msg = 'Chưa triển khai Edge Function backup trên Supabase (xem hướng dẫn cài đặt)';
      throw new Error(msg);
    }
    if (data && data.ok === false) throw new Error(data.error || 'Không thực hiện được');
    return data;
  }

  // ---------- Danh mục Trạm / Ngăn / Thiết bị (CRUD)
  const listSubstations = async () => pageAll(() => need().from('v_substations').select('*').order('name').order('id'));
  const listBays = async () => pageAll(() => need().from('v_bays').select('*').order('code').order('id'));
  const listClasses = async () => chk(await need().from('equipment_classes').select('*').order('is_component').order('code'));
  // Bảng hệ số quy đổi tgδ sứ (QĐ 1901, theo hãng) — admin cấu hình
  // Bộ tiêu chí đơn vị: ngưỡng chỉnh khác QĐ 1901 (upsert theo khóa, xóa = dùng lại giá trị QĐ 1901)
  const listCriteria = async () => chk(await need().from('criteria_overrides').select('*').order('key'));
  const saveCriteria = async rows => (rows.length ? chk(await need().from('criteria_overrides').upsert(rows, { onConflict: 'key' }).select()) : []);
  const deleteCriteria = async keys => (keys.length ? chk(await need().from('criteria_overrides').delete().in('key', keys).select('key')) : []);
  // C107 GĐ 1.4 — tiêu chuẩn theo hãng (maker_criteria). null: CSDL chưa chạy migration (app dùng bảng mặc định)
  async function listMakerCriteria() {
    const r = await need().from('maker_criteria').select('*').order('class_code').order('maker').order('model_pattern');
    if (r.error && /does not exist|schema cache|Could not find/i.test(r.error.message || '')) return null;
    return chk(r);
  }
  // rows: dòng có id → sửa; không có id → thêm (tách hai lệnh: upsert hàng thiếu id sẽ ghi id rỗng)
  async function saveMakerCriteria(rows) {
    const cols = r => ({ class_code: r.class_code, maker: r.maker, model_pattern: r.model_pattern || null, voltage_kv: r.voltage_kv ?? null, key: r.key, value: r.value, note: r.note || null });
    const upd = rows.filter(r => r.id).map(r => Object.assign({ id: r.id }, cols(r))), ins = rows.filter(r => !r.id).map(cols);
    if (upd.length) chk(await need().from('maker_criteria').upsert(upd, { onConflict: 'id' }).select('id'));
    if (ins.length) chk(await need().from('maker_criteria').insert(ins).select('id'));
    return { updated: upd.length, inserted: ins.length };
  }
  const deleteMakerCriteria = async ids => (ids.length ? chk(await need().from('maker_criteria').delete().in('id', ids).select('id')) : []);
  const listKTables = async () => chk(await need().from('bushing_k_tables').select('*').order('basis', { ascending: false }).order('name'));
  const FK_MSG = { bays: 'ngăn lộ', substations: 'trạm', equipment: 'thiết bị' };
  // bảng danh mục: xóa chỉ admin (RLS, migration 20261217000100_catalog_delete_admin)
  const CATALOG_TABLES = ['substations', 'bays', 'equipment'];
  async function crud(op, table, payload, id) {
    let q = need().from(table);
    if (op === 'insert') q = q.insert(payload).select().single();
    else if (op === 'update') q = q.update(payload).eq('id', id).select();
    else q = q.delete().eq('id', id).select('id');
    const { data, error } = await q;
    if (error) {
      if (error.code === '23503') throw new Error(`Không xóa/sửa được ${FK_MSG[table] || ''}: vẫn còn dữ liệu phụ thuộc (ngăn lộ, thiết bị hoặc số liệu thí nghiệm). Hãy chuyển hoặc xóa dữ liệu đó trước.`);
      if (error.code === '23505') throw new Error('Trùng dữ liệu: mã/tên hoặc (loại, số chế tạo) đã tồn tại.');
      throw new Error(error.message);
    }
    if (op !== 'insert' && Array.isArray(data) && !data.length) throw new Error(op === 'delete' && CATALOG_TABLES.includes(table) ? 'Không có quyền xóa (danh mục: chỉ vai trò Quản trị được xóa)' : 'Không có quyền thực hiện (cần quyền editor/admin)');
    return data;
  }
  // C1 sứ xuất xưởng của MBA 3 pha lưu kèm pha, số đo hiện trường thì không → ghép chung một dãy khi đọc
  const joined = rows => (window.TrendInline ? TrendInline.joinBushingPhase(rows) : rows);
  async function trend(equipmentIds) {
    return joined(await pageAll(() => need().from('v_trend_delta').select('*').in('equipment_id', equipmentIds).order('test_date').order('id')));
  }
  // Thông số định mức đã lưu của một thiết bị (vd MBA: cuộn đặt OLTC) theo loại + số chế tạo; chưa có thì null
  async function equipmentRated(classCode, serial) {
    const r = chk(await need().from('equipment').select('rated').eq('class_code', classCode).eq('serial_no', String(serial || '').trim()).maybeSingle());
    return r ? (r.rated || {}) : null;
  }
  // Lịch sử đo theo số chế tạo (xu hướng tại ô: biên bản có máy chính, máy từng pha, sứ)
  async function trendForSerials(serials) {
    const ids = [...new Set((serials || []).map(x => String(x || '').trim()).filter(Boolean))];
    if (!ids.length) return [];
    return joined(await pageAll(() => need().from('v_trend_delta').select('*').in('serial_no', ids).order('test_date').order('id')));
  }

  // Đọc hết theo trang (Supabase trả tối đa 1000 dòng mỗi lần); mk() dựng lại truy vấn có sắp xếp ổn định
  async function pageAll(mk, size = 1000) {
    const out = [];
    for (let from = 0; ; from += size) {
      const rows = chk(await mk().range(from, from + size - 1)) || [];
      out.push(...rows);
      if (rows.length < size) return out;
    }
  }
  // Thống kê bất thường (js/ui/abnormal-ui.js): thiết bị, lần thí nghiệm hiện trường, dòng đánh giá Không đạt / Cần xem xét
  // của các lần chưa bị thay thế. Chỉ đọc; RLS áp như các trang khác (tài khoản chờ duyệt không đọc được).
  async function abnormalData() {
    const c = need();
    const [equipment, sessions, findings, classes] = await Promise.all([
      pageAll(() => c.from('v_equipment').select('id, class_code, class_name, serial_no, name, substation_name, bay_code, parent_id, is_installed').order('id')),
      pageAll(() => c.from('v_session_list').select('id, equipment_id, test_date, kind, status, report_no, reason, substation_name, bay_code, serial_no, equipment_name, class_code, day_seq, updated_at, has_form')
        .neq('kind', 'FAT').neq('status', 'superseded').order('id')),
      pageAll(() => c.from('test_findings')
        .select('id, session_id, section, item, location, measured, converted, reference, deviation, limit_text, status, basis, note, test_sessions!inner(kind, status)')
        .in('status', ['fail', 'warn']).neq('test_sessions.kind', 'FAT').neq('test_sessions.status', 'superseded').order('id')),
      listClasses(),
    ]);
    // Kết luận (cột conclusion) và Kiến nghị kỹ sư ghi trong báo cáo hiện trường (app_state.v["site.recommend"]) — cột Đề xuất hướng xử lý
    const notes = await pageAll(() => c.from('test_sessions').select('id, conclusion, recommend:app_state->v->>"site.recommend"')
      .neq('kind', 'FAT').neq('status', 'superseded').order('id'));
    const byId = new Map(notes.map(n => [n.id, n]));
    sessions.forEach(s => { const n = byId.get(s.id); s.conclusion = n ? n.conclusion : null; s.recommend = n ? n.recommend : null; });
    findings.forEach(f => { delete f.test_sessions; });
    return { equipment, sessions, findings, classes, loadedAt: new Date().toISOString() };
  }

  // Người dùng (chỉ admin đọc hết / đổi quyền được — RLS app_users_admin_write); 'none' = chờ duyệt
  // field: nhập hiện trường (chỉ ô của biên bản nháp được giao, migration 20261222000100_field_sync.sql)
  const ROLES = ['none', 'viewer', 'field', 'editor', 'admin'];
  async function listUsers() {
    return chk(await need().from('app_users').select('user_id, email, full_name, avatar_url, role, created_at, last_sign_in_at, role_changed_at')
      .order('created_at', { ascending: false }));
  }
  async function setUserRole(userId, newRole) {
    if (!ROLES.includes(newRole)) throw new Error('Vai trò không hợp lệ');
    const res = await need().from('app_users').update({ role: newRole }).eq('user_id', userId).select('user_id, role');
    if (res.error && newRole === 'field' && /app_users_role_check/.test(res.error.message || '')) {
      throw new Error('CSDL chưa có vai trò Hiện trường: chạy migration 20261222000100_field_sync.sql trong SQL Editor rồi cấp lại.');
    }
    const rows = chk(res);
    if (!rows || !rows.length) throw new Error('Không có quyền đổi vai trò (chỉ quản trị viên)');
    if (user && userId === user.id) role = newRole;
    return rows[0];
  }

  // ---------- Nhập hiện trường trên app (migration 20261222000100_field_sync.sql)
  // CSDL chưa chạy migration → báo rõ, không để lỗi PostgREST khó hiểu
  const FIELD_MIG = 'CSDL chưa có phần nhập hiện trường: chạy migration 20261222000100_field_sync.sql trong SQL Editor.';
  const fieldChk = r => {
    if (r.error && (r.error.code === 'PGRST202' || r.error.code === '42883' || r.error.code === '42703' || /field_/.test(r.error.message || '') && /find|exist|schema cache/i.test(r.error.message || ''))) {
      throw new Error(FIELD_MIG);
    }
    return chk(r);
  };
  const fieldRpc = async (fn, args) => fieldChk(await need().rpc(fn, args || {}));
  // Giai đoạn hiện trường của một biên bản: { phase: null|'open'|'done', rev, status, assignees: [user_id] }
  async function fieldStatus(sessionId) {
    const s = fieldChk(await need().from('test_sessions').select('id, status, field_phase, field_rev').eq('id', sessionId).maybeSingle());
    if (!s) return null;
    const a = fieldChk(await need().from('field_assignments').select('user_id').eq('session_id', sessionId));
    return { phase: s.field_phase || null, rev: Number(s.field_rev) || 0, status: s.status, assignees: a.map(x => x.user_id) };
  }
  const fieldPeople = () => fieldRpc('field_people');
  const fieldJobs = all => fieldRpc('field_my_jobs', { p_all: !!all });
  const fieldSetPhase = (sessionId, phase) => fieldRpc('field_set_phase', { p_session_id: sessionId, p_phase: phase });
  const fieldSetAssignees = (sessionId, users) => fieldRpc('field_set_assignees', { p_session_id: sessionId, p_users: users });
  const fieldPull = (sessionId, since) => fieldRpc('field_pull', { p_session_id: sessionId, p_since: since || 0 });
  const fieldPush = (sessionId, edits) => fieldRpc('field_push', { p_session_id: sessionId, p_edits: edits });
  // Ảnh / file từ hiện trường (migration 20261223000100_field_files.sql): chỉ thêm mới, không ghi đè. Gửi lại sau khi mất sóng:
  // file / bản ghi đã có thì coi như đã gửi.
  const FIELD_FILES_MIG = 'CSDL chưa cho gửi file: chạy migration 20261223000100_field_files.sql — hoặc biên bản không còn ở giai đoạn nhập hiện trường.';
  async function fieldUpload(sessionId, equipmentId, path, fileName, kind, blob) {
    const up = await need().storage.from(BUCKET).upload(path, blob, { upsert: false, contentType: blob.type || undefined });
    if (up.error) {
      const m = `${up.error.message || ''} ${up.error.statusCode || ''} ${up.error.error || ''}`;
      if (/row-level security|unauthorized|403/i.test(m)) throw new Error(FIELD_FILES_MIG);
      if (!/exist|duplicate|409/i.test(m)) chk(up);
    }
    const r = await need().from('documents').insert({ session_id: sessionId, equipment_id: equipmentId, kind, storage_path: path, file_name: fileName, size_bytes: blob.size });
    if (r.error && r.error.code === '42501') throw new Error(FIELD_FILES_MIG);
    if (r.error && r.error.code !== '23505') chk(r);
    return path;
  }

  window.DB = {
    fieldStatus, fieldPeople, fieldJobs, fieldSetPhase, fieldSetAssignees, fieldPull, fieldPush, fieldUpload,
    connect, cfgGet, checkConfig, siteCfg, refreshUser, signIn, signUp, signOut, signInWithGoogle, resetPassword, updatePassword, onAuthChange, authInit, saveField, importFactory, findExisting, uploadDoc, downloadDoc,
    listSessions, listFactorySessions, factoryMeasurements, updateFactory, deleteFactory,
    latestForm, findSessions, listLocations, updateLocation, listGroups, listGroupMembers, createGroup, replaceGroupMember, replaceComponent, loadSession, deleteSession, deleteDraft, listDocs, listEquipment, equipmentById, equipmentSessions, sessionFindings, equipmentDocs, backupRuns, backupSetup, backupSetSchedule, backupRestoreRows, backupCall, backupReadTable, equipmentRated, trend, trendForSerials, abnormalData, listSubstations, listBays, listClasses, listKTables, listCriteria, saveCriteria, deleteCriteria, listMakerCriteria, saveMakerCriteria, deleteMakerCriteria, listLibrary, saveLibraryDoc, deleteLibraryDoc, uploadLibraryFile, removeLibraryFile, libraryFileUrl, listGuides, saveGuide, deleteGuide, uploadGuideImage, guideImageUrls, crud, listUsers, setUserRole,
    get client() { return client; }, get user() { return user; }, get role() { return role; }, get profile() { return profile; },
    get busy() { return inflight; },
    canEdit: () => role === 'editor' || role === 'admin',
    // Nút xóa biên bản: admin; editor chỉ bản nháp (CSDL còn kiểm tra bản nháp do chính mình tạo)
    canDeleteSession: s => role === 'admin' || (role === 'editor' && !!s && s.status === 'draft'),
  };
})();
