// Lưu biên bản và Test report xuất xưởng: mô-đun loại thiết bị dựng các dòng số liệu, rồi giao cho kho dữ liệu
// (repo, mặc định js/data/db.js) ghi. Lớp nghiệp vụ chỉ biết giao tiếp của repo, không biết Supabase.
(function () {
  'use strict';
  let repo = null;
  const need = () => { if (!repo) throw new Error('Chưa gắn kho dữ liệu'); return repo; };
  const typeOf = state => EquipmentTypes.get(EquipmentTypes.codeOf(state));

  // repo: { saveField(pack, state, status, opts), importFactory(packs, fileName, fileBlob, bayId) }
  function setRepo(r) { repo = r; }

  // Máy tạo trước trong danh mục (số chế tạo tạm "TAM-…", cfg.eqTempSn: ô → số tạm): bản NHÁP được lưu khi ô số chế tạo
  // còn trống — dựng dòng số liệu theo số tạm (CSDL gắn đúng máy đó), app_state vẫn để trống để người ở hiện trường nhập số thật.
  // Ô: khóa state.v (meta.serial, meta.serialB…) hoặc "ps.A|B|C" (số chế tạo từng pha của tổ máy một pha). Hàm thuần.
  function withTempSerials(state) {
    const map = (state.cfg && state.cfg.eqTempSn) || {};
    const slots = Object.keys(map).filter(k => Common.isTempSerial(map[k]));
    if (!slots.length) return state;
    const out = JSON.parse(JSON.stringify(state));
    slots.forEach(k => {
      const m = /^ps\.([ABC])$/.exec(k);
      if (m) { out.cfg.ps = out.cfg.ps || {}; if (!String(out.cfg.ps[m[1]] || '').trim()) out.cfg.ps[m[1]] = map[k]; }
      else if (!String(out.v[k] || '').trim()) out.v[k] = map[k];
    });
    return out;
  }

  // Biên bản hiện trường → dòng CSDL → lưu (nháp hoặc đã chốt). opts: lựa chọn chống trùng (js/domain/session-save.js)
  // Chốt (final) cần số chế tạo thật: không dùng số tạm
  async function saveField(state, res, schema, status, opts) {
    const draft = (status || 'draft') === 'draft';
    let pack;
    try {
      pack = typeOf(state).toRows.fieldRows(draft ? withTempSerials(state) : state, res, schema);
    } catch (e) {
      if (!draft && /số chế tạo/.test(e.message || '') && Object.keys((state.cfg && state.cfg.eqTempSn) || {}).length) {
        throw new Error(`${e.message}. Máy trong danh mục chưa có số chế tạo thật — lưu nháp được, nhập số thật trước khi chốt.`);
      }
      throw e;
    }
    return need().saveField(pack, state, status, opts || {});
  }

  // File Test report xuất xưởng → mỗi máy một lần thí nghiệm FAT
  // serials (tùy chọn): chỉ lưu các máy này (file có nhiều máy của các ngăn khác nhau)
  // meta (tùy chọn): { test_date: 'yyyy-mm-dd', report_no } người dùng nhập tay — thay giá trị đọc từ file (file không ghi / đọc sai)
  async function importFactory(state, FX, fileBlob, bayId, serials, meta) {
    const T = typeOf(state);
    if (!T.toRows.factorySessions) throw new Error(`${T.label}: chưa hỗ trợ nhập Test report xuất xưởng vào CSDL`);
    const want = serials && serials.length ? new Set(serials.map(s => String(s).trim().toUpperCase())) : null;
    const packs = T.toRows.factorySessions(FX).filter(p => !want || want.has(String(p.serial).trim().toUpperCase()));
    if (!packs.length) throw new Error('Không có máy nào được chọn để lưu');
    const date = meta && String(meta.test_date || '').trim(), no = meta && String(meta.report_no || '').trim();
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Ngày thí nghiệm “${date}” không hợp lệ`);
    packs.forEach(p => { if (date) p.session.test_date = date; if (no) p.session.report_no = no; });
    if (packs.some(p => !p.session.test_date)) throw new Error('Không đọc được ngày thí nghiệm trong file xuất xưởng — nhập tay ngày thí nghiệm rồi lưu');
    return need().importFactory(packs, FX.data.fileName, fileBlob, bayId);
  }

  // Gói lần thí nghiệm FAT dựng sẵn (vd test report sứ — HitachiBushing.factoryPacks) → lưu như test report xuất xưởng
  async function importPacks(packs, fileName, fileBlob) {
    if (!packs || !packs.length) throw new Error('Không có thiết bị nào được chọn để lưu');
    if (packs.some(p => !p.session.test_date)) throw new Error('Thiếu ngày thí nghiệm — nhập tay ngày thí nghiệm rồi lưu');
    return need().importFactory(packs, fileName, fileBlob, null);
  }

  window.Records = { setRepo, saveField, importFactory, importPacks, withTempSerials };
})();
