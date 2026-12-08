// Biến dòng điện (TI): điền kết quả file XML OMICRON CPC 100 vào biên bản (hàm thuần, không đụng trình duyệt).
// Đầu vào là kết quả bộ đọc js/data/instruments/cpc100.js đã gán pha: mỗi file một pha A/B/C.
//  - Đặc tính từ hóa (card "Excitation", tên "2S1-2S…"): mốc 25/50/75 % và điểm khuỷu → ti.ex.<pha>.w<cuộn>u|i.p1..p4.
//  - Tỷ số (card "CTRatio"): card không ghi đầu cuộn đo → người dùng chọn hàng (row = 'w1s2'…); app tự gợi ý hàng
//    có tỷ số định mức trùng dòng định mức của card. Sai số app tự tính từ tỷ số định mức như khi nhập tay.
// Kế hoạch: docs/KE_HOACH_THIET_BI.md, GĐ 1.8.
(function () {
  'use strict';
  const ok = Number.isFinite;
  const PH = ['A', 'B', 'C'];

  // Pha của file theo tên ("PHA A.xml", "TI 131 pha b.xml"); không đoán được → ''
  const phaseOf = f => {
    const p = String(((f && f.guess) || {}).phase || '').toUpperCase();
    return PH.includes(p) ? p : '';
  };

  // Hàng tỷ số gợi ý cho một card: tỷ số định mức của hàng (ô ti.ratio.<hàng>.n, vd "1600/1") = IPrimNom / ISecNom.
  // Đúng một hàng khớp mới gợi ý; không có / nhiều hàng khớp → '' (người dùng tự chọn).
  function ratioRowFor(card, rows, v) {
    if (!card || !ok(card.iPriNom) || !ok(card.iSecNom) || card.iSecNom <= 0) return '';
    const want = card.iPriNom / card.iSecNom;
    const hits = rows.filter(r => {
      const n = TiEvaluate.nominal((v || {})[`ti.ratio.${r.k}.n`]);
      return n && Math.abs(n.ratio - want) <= want * 1e-6;
    });
    return hits.length === 1 ? hits[0].k : '';
  }

  /**
   * Danh sách ô cần ghi.
   * @param {object[]} files  [{ file, phase, cards: [{ core, name, picks, status, how, use }], ratios: [{ use, row, ratio, name }] }]
   * @param {object} schema   schema TI đang dùng (để lấy hàng tỷ số)
   * @returns {{ writes: object, cores: number, filled: string[], skipped: string[] }}
   *   cores: số cuộn tối thiểu cần có để chứa các cuộn đã chọn (UI mở thêm cuộn nếu lớn hơn cấu hình).
   */
  function writes(files, schema) {
    const out = {}, filled = [], skipped = [];
    let cores = 0;
    const ratioRows = (((schema.sections || []).find(s => s.id === 'ratio') || {}).grids || [])[0];
    const rowKeys = new Set(((ratioRows && ratioRows.rows) || []).map(r => r.k));
    files.forEach(f => {
      if (!PH.includes(f.phase)) { skipped.push(`${f.file}: chưa chọn pha`); return; }
      (f.cards || []).forEach(c => {
        if (!c.use || !c.picks || !c.picks.length) return;
        if (!(c.core >= 1 && c.core <= TiSchema.MAX_CORES)) { skipped.push(`${f.file} · ${c.name}: không đọc được số cuộn`); return; }
        cores = Math.max(cores, c.core);
        const g = `ti.ex.${f.phase}`;
        [0, 1, 2, 3].forEach(k => { // ghi cả ô trống: lần này không xác định được khuỷu thì xóa giá trị cũ
          const p = c.picks[k];
          out[`${g}.w${c.core}u.p${k + 1}`] = p ? p.v.toFixed(1) : '';
          out[`${g}.w${c.core}i.p${k + 1}`] = p ? (p.i * 1000).toFixed(3) : '';
        });
        filled.push(`Từ hóa pha ${f.phase} · ${c.name}`);
      });
      (f.ratios || []).forEach(r => {
        if (!r.use || !r.row || !ok(r.ratio)) return;
        const m = /^w(\d+)s\d+$/.exec(r.row);
        if (!m) return;
        cores = Math.max(cores, +m[1]);
        // hàng chưa có trong lưới (đầu phân dòng chưa khai) vẫn ghi; UI báo để người dùng thêm đầu phân dòng
        if (!rowKeys.has(r.row)) skipped.push(`${f.file} · ${r.name}: hàng ${r.row} chưa có trong bảng tỷ số — kiểm tra đầu phân dòng`);
        out[`ti.ratio.${r.row}.${f.phase}`] = r.ratio.toFixed(2);
        filled.push(`Tỷ số pha ${f.phase} · ${r.row.replace(/^w(\d+)s(\d+)$/, '$1S1-$1S$2')}`);
      });
    });
    return { writes: out, cores, filled, skipped };
  }

  window.TiImportCpc = { writes, ratioRowFor, phaseOf };
})();
