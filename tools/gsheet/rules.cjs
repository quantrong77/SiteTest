// Quy tắc "Đánh giá nhanh" (cột L) của phiếu hiện trường cho MBA, KH, MC, TU, TI, KK — build-spec.cjs ghi vào Spec.gs.
// CSV, DCL khai báo sheetRule ngay ở hàng bảng của biểu mẫu app; các loại còn lại khai báo ở đây để không đụng biểu mẫu.
// Chỉ ngưỡng QĐ 1901 đang dùng trong app (Criteria.limits(), QD.BUSHING_TGD_NEW). Phiếu chỉ thấy số của lần đo này:
// không so với giá trị khởi đầu / lần trước, không quy đổi nhiệt độ, không tra bảng theo cấp điện áp (Bảng 5, 10, 15).
// Kiểu quy tắc: xem evalRule / evalAcross trong apps-script/Code.gs.
'use strict';

function makeRules(ctx) {
  const L = ctx.Criteria.limits();
  const B52 = ctx.QD.BUSHING_TGD_NEW;
  const phaseKeys = cols => cols.map(c => c.k).filter(k => /^[A-Ca-cN]$/.test(k));
  const has = (cols, k) => cols.some(c => c.k === k);
  const bushingTgd = field => ({ maxByField: { field, map: B52, label: 'Bảng 52, ', ask: 'loại cách điện sứ' }, unit: '%' });

  // tpl: { type, cfg, schema }; g: lưới; r: hàng; cols: các cột có trên phiếu
  return function ruleFor(tpl, g, r, cols) {
    const type = tpl.type, id = g.id;
    if (type === 'MBA' || type === 'KH') {
      if (/^ir(\.[ABC])?\.meas$/.test(id) || id === 'kh.ir') {
        if (r.core) return { min: [L.CORE_NEW, L.CORE_OLD], strict: true, unit: 'MΩ', cols: ['r60'] };
        return { cols: ['r15', 'r60'], ratio: { num: 'r60', den: 'r15', min: L.KHT_HEALTHY, label: 'Kht = R60/R15', why: ' (cách điện không ẩm: 1,3–2 ở 10–30 °C)' } };
      }
      if (/^wtgd(\.[ABC])?\.meas$/.test(id) || id === 'kh.wtgd') return { cols: ['tgd'], max: L.WINDING_TGD_OK, soft: true, unit: '%', what: ' (số đo chưa quy về 20 °C)' };
      if (/^dcr\.(hv|mv|lv)$/.test(id) || id === 'kh.dcr') return { spreadAvg: L.DCR_DEV };
      if (/^ratio\.(hm|hl|ml)$/.test(id)) return { spreadAvg: L.RATIO_DEV };
      const bm = /^b\.(hv|mv|lv|lv2|n)\.meas$/.exec(id);
      if (bm && r.k === 'tgd1') return Object.assign({ cols: phaseKeys(cols) }, bushingTgd(`b.${bm[1]}.btype`));
      if (id === 'kh.b' && r.k === 'tgd1') {
        return Object.assign({ cols: phaseKeys(cols), ref: 'tgd1n', rise: { warn: L.BUSHING_TGD_RISE_WARN, fail: L.BUSHING_TGD_RISE_FAIL } }, bushingTgd('b.btype'));
      }
      if (id === 'kh.b' && r.k === 'c1') return { cols: phaseKeys(cols), ref: 'c1n', devRef: { tol: L.BUSHING_C1_DEV, name: 'nhãn / xuất xưởng' } };
      return null;
    }
    if (type === 'MC') {
      if (id === 'mc.op') return { cols: ['eval'], ok: 'Đạt' };
      if (id === 'mc.ir' && r.k === 'main') return { min: L.MC_IR_MAIN_MIN, unit: 'MΩ', cols: ['A', 'B', 'C'] };
      if (id === 'mc.ir' && r.ctrl) return { min: L.MC_IR_CTRL_MIN, unit: 'MΩ', cols: ['A', 'B', 'C'] };
      if (id === 'mc.t' && r === g.rows[g.rows.length - 1]) {
        const o2 = has(cols, 'o2');
        const sync = [['o1', o2 ? 'cắt (cuộn 1)' : 'cắt', L.MC_SYNC_O_IN, L.MC_SYNC_O_PH]]
          .concat(o2 ? [['o2', 'cắt (cuộn 2)', L.MC_SYNC_O_IN, L.MC_SYNC_O_PH]] : [], [['c', 'đóng', L.MC_SYNC_C_IN, L.MC_SYNC_C_PH]],
            has(cols, 'pir') ? [['pir', 'tiếp điểm điện trở đóng trước', L.MC_SYNC_PIR_IN, L.MC_SYNC_PIR_PH]] : []);
        return { across: { rows: g.rows.map(x => [x.k, x.ph, x.b]), breaks: Math.max(...g.rows.map(x => x.b || 1)), rc: L.MC_RC_PHASE, sync } };
      }
      if (id === 'mc.aux') return { cols: ['r'], auxR: [L.MC_AUX_R_B, L.MC_AUX_R_A] };
      if (id === 'mc.sf6') {
        if (r.k === 'ppm') return { max: L.MC_SF6_PPM, strict: true, unit: 'ppmv' };
        if (r.k === 'dew') return { max: L.MC_SF6_DEW, unit: '°C' };
        if (r.k === 'pur') return { min: [L.MC_SF6_PUR_NEW, L.MC_SF6_PUR_OPER], strict: true, unit: '%' };
        if (r.k === 'so2') return { max: [L.MC_SO2_NEW, L.MC_SO2_OPER], strict: true, unit: 'ppmv' };
      }
      return null;
    }
    if (type === 'TU') {
      if (id === 'tu.ir') {
        if (r.primary) return tpl.schema.variant === 'ind' ? null : { min: L.TU_PRI_IR_MIN, unit: 'MΩ', what: ' (TU kiểu tụ, NSX không quy định)' };
        return { min: L.TU_SEC_IR_MIN, unit: 'MΩ', what: ' (NSX không quy định)' };
      }
      // sơ đồ 1: tgδ toàn bộ TU (gồm khối điện từ); sơ đồ khác: giới hạn theo loại điện môi của tụ — chưa đưa lên phiếu
      if (id === 'tgd.s1') return { cols: ['tgd'], max: L.TU_TGD_TOTAL, warnAt: L.TU_TGD_YEARLY, unit: '%' };
      return null;
    }
    if (type === 'TI') {
      if (id === 'ti.ir' && !r.primary) return { min: L.TI_SEC_IR_MIN, unit: 'MΩ', what: ' (NSX không quy định)' };
      if (/^tgd\.s[12]$/.test(id)) return { cols: ['tgd'], max: [L.TI_TGD_NEW, L.TI_TGD_OPER], warnAt: L.TI_TGD_YEARLY, unit: '%' };
      if (id === 'hv.meas') return { cols: ['res'], ok: 'Đạt' };
      return null;
    }
    if (type === 'KK') {
      if (id === 'kk.ir') return { minField: 'ir.min', unit: 'MΩ', cols: cols.map(c => c.k).filter(k => k !== 'u') };
      if (id === 'kk.imp' && r.k === 'z') {
        return { ref: 'zn', devRef: { symField: 'imp.tol', sym: L.KK_Z_TOL_SYM, lo: 0, up: L.KK_Z_TOL_UP, refField: 'meta.zr', refFieldAll: has(cols, 'A'), name: 'trở kháng định mức' } };
      }
      return null;
    }
    return null;
  };
}

module.exports = { makeRules };
