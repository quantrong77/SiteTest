// Cây danh mục Trạm → Ngăn lộ → Thiết bị → thiết bị phụ thuộc (sứ, OLTC, BCT…) cho trang Danh mục thiết bị, kèm bộ lọc:
// tìm kiếm không phân biệt dấu / hoa thường (nhiều từ: mọi từ phải có trong đường dẫn trạm › ngăn › thiết bị), loại thiết bị,
// trạng thái thiết bị. Thuần dữ liệu — js/ui/catalog-ui.js vẽ cây và giữ trạng thái xổ / thu gọn.
(function () {
  'use strict';
  const fold = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const tokens = q => fold(q).split(/\s+/).filter(Boolean);
  const textOf = (...xs) => fold(xs.filter(x => x !== null && x !== undefined && x !== '').join(' '));
  const subText = s => textOf(s.name, s.code, s.region, s.owner_unit, s.voltage_kv && `${s.voltage_kv}kv`);
  const bayText = b => textOf(b.code, b.name, b.bay_type, b.voltage_kv && `${b.voltage_kv}kv`);
  const eqText = e => textOf(e.class_code, e.class_name, e.serial_no, e.name, e.phase && `pha ${e.phase}`, e.position, e.manufacturer, e.model);
  const NO_BAY = '__nobay';
  const AUTO_MAX = 60;
  const key = (type, id) => `${type}:${id}`;

  // data: { subs, bays, eqs }; f: { q, cls, status } → { nodes, auto (Set khóa nên mở do lọc), active, counts }
  // node: { key, type: 'sub' | 'bay' | 'eq', row, hit, kids: [] }; trạm / ngăn ảo NO_BAY gom thiết bị chưa gắn ngăn
  function build(data, f = {}) {
    const T = tokens(f.q), cls = f.cls || '', status = f.status || '';
    const active = !!(T.length || cls || status);
    const has = txt => T.every(t => txt.includes(t));
    const subs = data.subs || [], bays = data.bays || [], eqs = data.eqs || [];
    const kidsOf = new Map();
    eqs.filter(e => e.parent_id).forEach(e => { if (!kidsOf.has(e.parent_id)) kidsOf.set(e.parent_id, []); kidsOf.get(e.parent_id).push(e); });
    const ids = new Set(eqs.map(e => e.id));
    const mains = eqs.filter(e => !e.parent_id || !ids.has(e.parent_id));
    const auto = new Set();
    // thiết bị chính qua bộ lọc loại / trạng thái: chính nó hoặc một thiết bị phụ thuộc đúng loại; trạng thái theo máy chính
    const passEq = (e, kids) => (!cls || e.class_code === cls || kids.some(k => k.class_code === cls)) && (!status || (e.status || 'in_service') === status);
    const eqNode = (e, ctx, parentHit) => {
      const kids = kidsOf.get(e.id) || [];
      if (!passEq(e, kids)) return null;
      const own = ctx + ' ' + eqText(e);
      const hit = T.length > 0 && has(own);
      const kn = kids.map(k => ({ key: key('eq', k.id), type: 'eq', row: k, hit: T.length > 0 && has(own + ' ' + eqText(k)) && !hit, kids: [] }));
      // lọc loại của thiết bị phụ thuộc (vd sứ): tô thiết bị phụ thuộc đúng loại, xổ sẵn máy chính
      if (cls && e.class_code !== cls) kn.forEach(k => { if (k.row.class_code === cls) k.hit = true; });
      const kidHit = kn.some(k => k.hit);
      if (T.length && !parentHit && !hit && !kidHit) return null;
      if (kidHit) auto.add(key('eq', e.id));
      return { key: key('eq', e.id), type: 'eq', row: e, hit, kids: kn };
    };
    const bayNode = (b, sText, subHit, bayEqs) => {
      const ctx = sText + ' ' + bayText(b);
      const hit = T.length > 0 && has(ctx) && !subHit;
      const kids = bayEqs.map(e => eqNode(e, ctx, subHit || hit)).filter(Boolean);
      // lọc loại / trạng thái: ngăn chỉ hiện khi còn thiết bị; tìm kiếm: ngăn trùng tên vẫn hiện dù chưa có thiết bị
      if ((cls || status) && !kids.length) return null;
      if (T.length && !subHit && !hit && !kids.length) return null;
      if (active && kids.some(k => k.hit || auto.has(k.key))) auto.add(key('bay', b.id));
      return { key: key('bay', b.id), type: 'bay', row: b, hit, kids };
    };
    const eqsByBay = new Map();
    mains.forEach(e => { const k = e.bay_id || NO_BAY; if (!eqsByBay.has(k)) eqsByBay.set(k, []); eqsByBay.get(k).push(e); });
    const nodes = [];
    subs.forEach(s => {
      const sText = subText(s), subHit = T.length > 0 && has(sText);
      const kids = bays.filter(b => b.substation_id === s.id).map(b => bayNode(b, sText, subHit, eqsByBay.get(b.id) || [])).filter(Boolean);
      if (active && !kids.length && !(subHit && !cls && !status)) return;
      if (active && kids.some(k => k.hit || auto.has(k.key))) auto.add(key('sub', s.id));
      nodes.push({ key: key('sub', s.id), type: 'sub', row: s, hit: subHit, kids });
    });
    const loose = eqsByBay.get(NO_BAY) || [];
    if (loose.length) {
      const kids = loose.map(e => eqNode(e, '', false)).filter(Boolean);
      if (kids.length) {
        if (active) auto.add(key('sub', NO_BAY));
        nodes.push({ key: key('sub', NO_BAY), type: 'sub', virtual: true, row: { id: NO_BAY, name: 'Thiết bị chưa gắn ngăn lộ' }, hit: false, kids });
      }
    }
    const counts = { subs: 0, bays: 0, eqs: 0 };
    nodes.forEach(s => { if (!s.virtual) counts.subs++; s.kids.forEach(n => { if (n.type === 'bay') { counts.bays++; counts.eqs += n.kids.length; } else counts.eqs++; }); });
    // lọc loại / trạng thái cho kết quả gọn (≤ AUTO_MAX thiết bị): mở sẵn các trạm, ngăn có kết quả
    if ((cls || status) && counts.eqs <= AUTO_MAX) nodes.forEach(sn => { auto.add(sn.key); sn.kids.forEach(n => { if (n.type === 'bay') auto.add(n.key); }); });
    return { nodes, auto, active, counts };
  }

  window.CatalogTree = { fold, tokens, build, key, NO_BAY };
})();
