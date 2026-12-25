// CSDL giả cho ảnh hướng dẫn: thay window.DB bằng bản sao có người dùng admin giả và dữ liệu mẫu (không gọi mạng)
(hist) => {
  const O = window.DB;
  const F = {};
  Object.getOwnPropertyNames(O).forEach(k => { const d = Object.getOwnPropertyDescriptor(O, k); if (!d.get) F[k] = O[k]; });
  const chain = () => { const q = new Proxy(function () {}, { get: (t, p) => (p === 'then' ? (res) => res({ data: [], error: null }) : chain), apply: () => q }); return q; };
  Object.assign(F, {
    client: { from: () => chain(), auth: { getSession: async () => ({ data: { session: null } }) } },
    user: { id: 'u-demo', email: 'demo@example.com' }, role: 'admin', profile: { full_name: 'Người dùng thử', role: 'admin' }, busy: 0,
    canEdit: () => true,
    // ảnh không lộ địa chỉ dự án Supabase thật (bản build đọc js/config.js của máy chụp)
    cfgGet: () => Object.assign({}, O.cfgGet ? O.cfgGet() : {}, { url: 'https://demo-project.supabase.co', key: '' }),
  });
  const SUB = [{ id: 's1', name: 'Trạm Thử', code: 'TT', n_bays: 2 }, { id: 's2', name: 'Trạm Mẫu', code: 'TM', n_bays: 1 }];
  const BAYS = [
    { id: 'b1', substation_id: 's1', code: 'AT1', name: 'Ngăn MBA AT1', bay_type: 'MBA', voltage_kv: 500, status: 'in_service', substation_name: 'Trạm Thử', n_equipment: 3 },
    { id: 'b2', substation_id: 's1', code: 'AT2', name: 'Ngăn MBA AT2', bay_type: 'MBA', voltage_kv: 500, status: 'in_service', substation_name: 'Trạm Thử', n_equipment: 0 },
    { id: 'b3', substation_id: 's2', code: 'T1', name: 'Ngăn MBA T1', bay_type: 'MBA', voltage_kv: 220, status: 'in_service', substation_name: 'Trạm Mẫu', n_equipment: 0 },
  ];
  const PH = ['A', 'B', 'C'];
  const EQ = PH.map((p, i) => ({ id: 'e' + p, class_code: 'MBA', class_name: 'Máy biến áp', serial_no: 'SN-' + p, name: 'AT1 pha ' + p, position: 'pha ' + p,
    bay_id: 'b1', substation_id: 's1', substation_name: 'Trạm Thử', bay_code: 'AT1', bay_name: 'Ngăn MBA AT1', parent_id: null, root_id: 'e' + p,
    n_sessions: 3, is_installed: true, rated: {}, manufacturer: 'Hãng mẫu', year: 2018, removed_on: null, installed_on: '2018-09-01' }));
  const eqOf = s => EQ.find(e => e.serial_no === s) || EQ[0];
  const sess = (id, date, kind, reason, extra) => Object.assign({ id, test_date: date, kind, status: 'final', report_no: kind === 'FAT' ? 'TR-DEMO-01' : 'BB-' + date.slice(0, 4),
    reason, source: kind === 'FAT' ? 'factory' : 'field', updated_at: date + 'T08:00:00Z', equipment_id: 'eA', serial_no: 'SN-A', equipment_name: 'AT1 pha A', class_code: 'MBA',
    substation_name: 'Trạm Thử', bay_code: 'AT1', n_values: kind === 'FAT' ? 186 : 412, n_fail: 0, has_form: kind !== 'FAT', current_substation_name: 'Trạm Thử', current_bay_code: 'AT1' }, extra || {});
  const SESS = [
    sess('s-2023-06-20', '2023-06-20', 'PERIODIC', 'Định kỳ 3 năm', { n_fail: 1 }),
    sess('s-2018-09-15', '2018-09-15', 'SAT', 'Sau lắp đặt'),
    sess('s-2018-05-10', '2018-05-10', 'FAT', 'Xuất xưởng'),
  ].concat(['B', 'C'].map(p => sess('s-fat-' + p, '2018-05-10', 'FAT', 'Xuất xưởng', { equipment_id: 'e' + p, serial_no: 'SN-' + p, equipment_name: 'AT1 pha ' + p })));
  // lịch sử đo: dòng v_trend_delta (mốc khởi đầu = xuất xưởng)
  const key = r => [r.serial_no, r.item, r.param, r.config, r.phase, r.tap, r.cmp_basis].join('|');
  const base = new Map();
  hist.filter(r => r.kind === 'FAT').forEach(r => base.set(key(r), r));
  const TREND = hist.map((r, i) => { const b = base.get(key(r)); const e = eqOf(r.serial_no);
    return Object.assign({ id: 'm' + i, equipment_id: e.id, class_code: 'MBA', equipment_name: e.name, report_no: '', session_status: 'final', value: r.value_cmp, unit: r.unit || '',
      temp_c: null, value_norm: r.cmp_basis === 'norm' ? r.value_cmp : null, norm_temp_c: r.cmp_basis === 'norm' ? 20 : null, status: 'pass', note: null, baseline_reset: null,
      base_value: b ? b.value_cmp : null, base_date: b ? b.test_date : null, base_kind: b ? 'FAT' : null,
      change_pct: b && b.value_cmp ? (r.value_cmp - b.value_cmp) / Math.abs(b.value_cmp) * 100 : null }, r); });
  const USERS = [
    { user_id: 'u-new', email: 'ky.thuat.moi@example.com', full_name: 'Kỹ thuật viên mới', role: 'none', created_at: '2026-12-07T02:10:00Z', last_sign_in_at: '2026-12-07T02:10:00Z', role_changed_at: null },
    { user_id: 'u-demo', email: 'demo@example.com', full_name: 'Người dùng thử', role: 'admin', created_at: '2026-10-01T01:00:00Z', last_sign_in_at: '2026-12-08T01:00:00Z', role_changed_at: null },
    { user_id: 'u-ed', email: 'nhap.lieu@example.com', full_name: 'Nhân viên nhập liệu', role: 'editor', created_at: '2026-10-05T01:00:00Z', last_sign_in_at: '2026-12-06T07:30:00Z', role_changed_at: '2026-10-05T03:00:00Z' },
    { user_id: 'u-vi', email: 'xem@example.com', full_name: 'Người xem', role: 'viewer', created_at: '2026-11-02T01:00:00Z', last_sign_in_at: '2026-11-30T07:30:00Z', role_changed_at: '2026-11-02T03:00:00Z' },
    { user_id: 'u-ht1', email: 'hien.truong1@example.com', full_name: 'Người đo 1', role: 'field', created_at: '2026-12-20T01:00:00Z', last_sign_in_at: '2026-12-22T07:30:00Z', role_changed_at: '2026-12-20T03:00:00Z' },
    { user_id: 'u-ht2', email: 'hien.truong2@example.com', full_name: 'Người đo 2', role: 'field', created_at: '2026-12-20T01:00:00Z', last_sign_in_at: '2026-12-22T07:40:00Z', role_changed_at: '2026-12-20T03:00:00Z' },
  ];
  const ok = v => async () => JSON.parse(JSON.stringify(v));
  Object.assign(F, {
    connect: async () => {}, authInit: async () => {}, refreshUser: async () => {}, checkConfig: async () => true,
    listSubstations: ok(SUB), listBays: ok(BAYS), listEquipment: ok(EQ), listClasses: ok([{ code: 'MBA', name_vi: 'Máy biến áp', is_component: false }]),
    listSessions: ok(SESS), listFactorySessions: ok(SESS.filter(s => s.kind === 'FAT')), findSessions: ok([]),
    factoryMeasurements: async id => TREND.filter(r => r.session_id === 's-2018-05-10' && (id === 's-2018-05-10' || r.serial_no === 'SN-' + String(id).slice(-1))),
    trend: async ids => TREND.filter(r => ids.includes(r.equipment_id) || (ids.includes('eA') && /^SN-[BC]$/.test(r.serial_no))), /* tổ 3 máy 1 pha: hiện cả 3 pha */ trendForSerials: async s => TREND.filter(r => s.includes(r.serial_no)),
    listLocations: ok([{ equipment_id: 'eA', substation_name: 'Trạm Thử', bay_code: 'AT1', from_date: '2018-09-01', to_date: null }]),
    listGroups: ok([]), listGroupMembers: ok([]), latestForm: async () => null, listDocs: ok([]), equipmentRated: async () => ({}),
    listCriteria: ok([]), listKTables: ok([]), listLibrary: ok([]), listGuides: ok([]), guideImageUrls: async () => ({}),
    listUsers: ok(USERS), setUserRole: async () => true,
  });
  // Nhập hiện trường (biên bản giả ft-1 của AT1 pha A đang nhập; ft-2 máy cắt đã báo xong)
  const now = Date.now(), ago = m => new Date(now - m * 60000).toISOString();
  const JOBS = [
    { id: 'ft-1', equipment_id: 'eA', class_code: 'MBA', serial_no: 'SN-A', name: 'AT1 pha A', substation: 'Trạm Thử', bay: 'AT1', phase: 'open', rev: 46, updated_at: ago(3), assignees: ['Người đo 1', 'Người đo 2'] },
    { id: 'ft-2', equipment_id: 'eMC', class_code: 'MC', serial_no: 'SN-MC-171', name: 'MC 171', substation: 'Trạm Mẫu', bay: '171', phase: 'done', rev: 58, updated_at: ago(95), assignees: ['Người đo 2'] },
  ];
  const FDOCS = [
    { storage_path: 'field/ft-1/20261222-091502_a1_Su_HV_pha_A.jpg', file_name: 'Su_HV_pha_A.jpg', kind: 'PHOTO', size_bytes: 512000 },
    { storage_path: 'field/ft-1/20261222-093011_a2_Bien_ten_may.jpg', file_name: 'Bien_ten_may.jpg', kind: 'PHOTO', size_bytes: 468000 },
    { storage_path: 'field/ft-1/20261222-101540_a3_DCR_HV.xml', file_name: 'DCR_HV.xml', kind: 'OTHER', size_bytes: 18000 },
  ];
  Object.assign(F, {
    fieldJobs: async () => JSON.parse(JSON.stringify(JOBS)),
    fieldStatus: async id => (id === 'ft-1' ? { phase: 'open', rev: 46, status: 'draft', assignees: ['u-ht1', 'u-ht2'] } : null),
    fieldPeople: ok(USERS.filter(u => ['field', 'editor', 'admin'].includes(u.role)).map(u => ({ user_id: u.user_id, name: u.full_name, role: u.role }))),
    fieldPull: async (id, since) => (since ? { ok: true, full: false, rev: 46, phase: 'open', status: 'draft', changes: [] }
      : { ok: true, full: true, rev: 46, phase: 'open', status: 'draft', updated_at: ago(3), app_state: JSON.parse(localStorage.getItem('bbtn-mba.state.v1') || '{}') }),
    fieldPush: async edits => ({ ok: true, rev: 46, applied: [], conflicts: [], errors: [] }),
    fieldSetPhase: async () => ({ ok: true }), fieldSetAssignees: async () => ({ ok: true }), fieldUpload: async (sid, eq, path) => path,
    listDocs: async id => (id === 'ft-1' ? JSON.parse(JSON.stringify(FDOCS)) : []),
    // biên bản mới lưu trên app (ảnh động Lưu nháp & giao): lưu nháp → giao → hiện ở Biên bản đang ở hiện trường
    saveField: async (pack, state, status) => { const id = 'ft-new'; FS[id] = FS[id] || { phase: null, rev: 0, status: status || 'draft', assignees: [] };
      FS[id].app = JSON.parse(JSON.stringify(state)); delete FS[id].app.db;
      return { ok: true, id, action: 'inserted', status: status || 'draft', n: pack.rows.length, day_seq: 1, equipmentId: 'eA' }; },
  });
  const FS = {};
  const st0 = F.fieldStatus, sa0 = F.fieldSetAssignees, sp0 = F.fieldSetPhase, jobs0 = F.fieldJobs;
  Object.assign(F, {
    fieldStatus: async id => (FS[id] ? JSON.parse(JSON.stringify(Object.assign({}, FS[id], { app: undefined }))) : st0(id)),
    loadSession: async id => (FS[id] ? { id, status: FS[id].status, app_state: JSON.parse(JSON.stringify(FS[id].app)) } : null),
    fieldSetAssignees: async (id, ids) => { if (FS[id]) FS[id].assignees = ids.slice(); return sa0(id, ids); },
    fieldSetPhase: async (id, ph) => { if (FS[id]) { FS[id].phase = ph; FS[id].rev = ph ? 1 : FS[id].rev; } return Object.assign(await sp0(id, ph), { rev: 1 }); },
    fieldJobs: async () => { const j = await jobs0(); const n = FS['ft-new'];
      if (n && n.phase) j.unshift({ id: 'ft-new', equipment_id: 'eA', class_code: 'MBA', serial_no: 'SN-A', name: 'AT1 pha A', substation: 'Trạm Thử', bay: 'AT1', phase: n.phase, rev: 1, updated_at: new Date().toISOString(),
        assignees: USERS.filter(u => n.assignees.includes(u.user_id)).map(u => u.full_name) });
      return j; },
  });
  window.DB = F;
  if (window.Records && Records.setRepo) Records.setRepo(F);
  document.dispatchEvent(new CustomEvent('auth:changed'));
  return true;
}
