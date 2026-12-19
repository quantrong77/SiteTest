// Lưu biên bản hiện trường không tạo bản trùng (CSDL: hàm save_session, migration 20261220000100_session_dedupe.sql).
// Lớp nghiệp vụ, không chạm giao diện: hỏi người dùng qua các hàm `ask` do giao diện truyền vào.
//   run(save, ask, ctx): gọi save(opts); CSDL trả mã cần hỏi → hỏi → gọi lại với lựa chọn; trả kết quả lưu, hoặc null khi hủy.
//   diffValues / mergeValues: "Đọc lại PDF & so sánh" — các ô khác nhau giữa bản đã lưu và kết quả đọc mới.
(function () {
  'use strict';

  const normReportNo = s => String(s ?? '').replace(/\s+/g, '').toUpperCase();
  function fmtDate(iso) {
    const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
  }

  // Lỗi có mã của save_session (giao diện đọc err.code / err.info)
  class SaveCodeError extends Error {
    constructor(info) {
      super(info && info.message || 'Chưa lưu được biên bản');
      this.name = 'SaveCodeError';
      this.code = info && info.code || 'ERROR';
      this.info = info || {};
    }
  }

  // ask.confirmFinal(info) → true/false; ask.conflict(info, { asNew }) → { choice: 'update'|'same_day_new'|'supersede', reason } | null
  // ctx.asNew: "Lưu thành biên bản mới" — không có lựa chọn "cùng biên bản – cập nhật"; ctx.existing: bản cùng ngày đã biết trước
  // (hỏi ngay, không gửi lần lưu thường vì lần đó sẽ cập nhật bản cũ).
  async function run(save, ask, ctx) {
    ctx = ctx || {};
    let opts = {}, last = null;
    if (ctx.asNew && ctx.existing) {
      last = { code: 'CONFLICT_REPORT_NO', existing: ctx.existing, report_no: ctx.reportNo || '' };
      const c = await ask.conflict(last, { asNew: true });
      if (!c) return null;
      opts = optsOf(c, last);
    } else if (ctx.asNew) opts = { newOnly: true };
    for (let i = 0; i < 6; i++) {
      try { return await save(opts); }
      catch (e) {
        if (!(e instanceof SaveCodeError) && !(e && e.code && e.info)) throw e;
        if (e.code === 'FINAL_EXISTS') {
          if (!(await ask.confirmFinal(e.info))) return null;
          opts = Object.assign({}, opts, { confirmFinal: true });
          continue;
        }
        if (e.code === 'CONFLICT_REPORT_NO' || (e.code === 'NEED_REASON' && last)) {
          if (e.code === 'CONFLICT_REPORT_NO') last = e.info;
          const c = await ask.conflict(last, { asNew: !!ctx.asNew, needReason: e.code === 'NEED_REASON' });
          if (!c) return null;
          opts = optsOf(c, last);
          continue;
        }
        throw e;
      }
    }
    throw new Error('Chưa lưu được sau nhiều lần chọn — tải lại danh sách rồi lưu lại');
  }
  function optsOf(c, info) {
    const id = info && info.existing && info.existing.id;
    if (c.choice === 'update') return { sessionId: id };
    if (c.choice === 'same_day_new') return { mode: 'same_day_new', sameDayReason: String(c.reason || '').trim() };
    if (c.choice === 'supersede') return { mode: 'supersede', supersedeId: id };
    throw new Error('Lựa chọn lưu không hợp lệ: ' + c.choice);
  }
  // Tự lưu nháp hàng loạt: gặp chỗ cần hỏi thì dừng, không hỏi (ghi chú cho từng file)
  const silentAsk = { confirmFinal: async () => false, conflict: async () => null };

  // Câu báo cho người dùng theo mã CSDL
  function describe(info, serial) {
    const ex = info && info.existing || {};
    const st = ex.status === 'final' ? 'đã chốt' : ex.status === 'draft' ? 'nháp' : ex.status || '';
    const seq = ex.day_seq > 1 ? ` (lần ${ex.day_seq} trong ngày)` : '';
    if (info && info.code === 'CONFLICT_REPORT_NO') {
      return `Đã có biên bản ngày ${fmtDate(ex.test_date)} của ${serial || 'thiết bị này'}${seq}, số BB ${ex.report_no || '—'} (${st}). `
        + `Biên bản đang mở có số BB ${info.report_no || '—'}.`;
    }
    if (info && info.code === 'FINAL_EXISTS') {
      return `Biên bản ngày ${fmtDate(ex.test_date)} của ${serial || 'thiết bị này'}${seq}${ex.report_no ? `, số BB ${ex.report_no}` : ''} đã chốt. Cập nhật bản đã chốt?`;
    }
    return info && info.message || '';
  }

  // ---------------------------------------------------------------- so sánh bản đã lưu ↔ đọc lại PDF
  const blank = x => x === undefined || x === null || String(x).trim() === '';
  function same(a, b) {
    const x = String(a ?? '').trim(), y = String(b ?? '').trim();
    if (x === y) return true;
    const nx = Number(x.replace(',', '.')), ny = Number(y.replace(',', '.'));
    return x !== '' && y !== '' && Number.isFinite(nx) && Number.isFinite(ny) && nx === ny;
  }
  // Nhãn ô theo schema: thông tin chung theo nhãn ô; lưới theo "hạng mục · hàng · cột"
  function keyLabels(schema) {
    const out = {};
    if (!schema) return out;
    Common.eachField(schema, (f, s) => { if (f && f.k) out[f.k] = (s ? s.title + ' · ' : '') + (f.label || f.k); });
    Common.eachGrid(schema, (g, s) => (g.rows || []).forEach(r => (g.cols || []).forEach(c => {
      out[`${g.id}.${r.k}.${c.k}`] = [s && s.title, g.title, r.label, c.label].filter(Boolean).join(' · ');
    })));
    return out;
  }
  // Ô có giá trị đọc mới khác bản đã lưu (đọc mới trống thì bỏ qua — không xóa số đã nhập tay).
  // fill: bản đã lưu đang trống (mặc định ghi); không thì chỉ ghi khi người dùng chọn.
  function diffValues(saved, fresh, schema) {
    const labels = keyLabels(schema);
    return Object.keys(fresh || {}).filter(k => !blank(fresh[k]) && !same((saved || {})[k], fresh[k])).sort()
      .map(k => ({ key: k, label: labels[k] || k, saved: (saved || {})[k] ?? '', fresh: fresh[k], fill: blank((saved || {})[k]) }));
  }
  // picked: khóa người dùng chọn ghi đè (mặc định: các ô fill)
  function mergeValues(saved, fresh, picked) {
    const out = Object.assign({}, saved || {});
    const keys = picked ? new Set(picked) : new Set(diffValues(saved, fresh).filter(d => d.fill).map(d => d.key));
    keys.forEach(k => { if (fresh && !blank(fresh[k])) out[k] = fresh[k]; });
    return out;
  }

  window.SessionSave = { run, silentAsk, describe, SaveCodeError, normReportNo, fmtDate, keyLabels, diffValues, mergeValues };
})();
