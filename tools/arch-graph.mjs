// Graph kiến thức của mã nguồn: đọc các tệp thật (không ghi tay) → docs/kien-truc/graph.json (cho máy / agent đọc)
// và docs/kien-truc/GRAPH.md (sơ đồ Mermaid + bảng tra từng mô-đun). Tài liệu kiến trúc: docs/KIEN_TRUC.md.
//
//   node tools/arch-graph.mjs          # dựng lại hai tệp
//   node tools/arch-graph.mjs --check  # chỉ kiểm tra: tệp đã lưu còn khớp mã không (mã thoát 1 nếu lệch) — chạy trước khi phát hành
//
// Nút (node):
//   module   — tệp js/ cổ điển (IIFE gán window.X), tệp src/ React, Apps Script, Edge Function
//   type     — loại thiết bị đăng ký bằng EquipmentTypes.register (MBA, TI, TU, KH, MC, DCL, CSV, KK)
//   table / view / rpc — bảng, view, hàm SQL khai báo trong supabase/migrations
//   page     — trang React nhúng vào trang cổ điển (src/react-pages.tsx)
// Cạnh (edge):
//   uses     — mô-đun A gọi global do mô-đun B khai báo (window.B, B.x)
//   belongs  — mô-đun thuộc loại thiết bị (js/domain|ui/types/<loại>/)
//   db       — mô-đun đọc / ghi bảng, view (.from('…')) hoặc gọi hàm (.rpc('…'))
//   mounts   — src/react-pages.tsx gắn trang React
// Không có dấu thời gian trong tệp xuất: chạy lại trên cùng mã cho đúng cùng nội dung (để --check so được).
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join, dirname, relative, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = join(ROOT, 'docs', 'kien-truc');
const rel = p => relative(ROOT, p).split('\\').join('/');
const read = p => readFileSync(join(ROOT, p), 'utf8');

// ---------------------------------------------------------------- đọc mã
// Bỏ chú thích (giữ chuỗi): tránh nhận nhầm "DB." trong lời giải thích là lời gọi.
function stripComments(src) {
  let out = '', i = 0, q = null;
  while (i < src.length) {
    const c = src[i], n = src[i + 1];
    if (q) {
      out += c;
      if (c === '\\') { out += n || ''; i += 2; continue; }
      if (c === q) q = null;
      i++; continue;
    }
    if (c === '"' || c === "'" || c === '`') { q = c; out += c; i++; continue; }
    if (c === '/' && n === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
    if (c === '/' && n === '/') { const e = src.indexOf('\n', i); i = e < 0 ? src.length : e; continue; }
    out += c; i++;
  }
  return out;
}

// Mô tả = các dòng chú thích liền nhau ở đầu tệp (bỏ @ts-check / @ts-nocheck), rút gọn
function headerDesc(src) {
  const lines = src.split(/\r?\n/), out = [];
  for (const raw of lines) {
    const l = raw.trim();
    if (!l && !out.length) continue;
    const m = /^\/\/\s?(.*)$/.exec(l) || /^<!--\s*(.*?)\s*(-->)?$/.exec(l);
    if (!m) break;
    const t = m[1].trim();
    if (/^@ts-(no)?check/.test(t) || /^[=\-–]{5,}$/.test(t)) continue;
    if (t) out.push(t);
    if (out.join(' ').length > 260) break;
  }
  const s = out.join(' ').replace(/\s+/g, ' ').trim();
  return s.length > 240 ? s.slice(0, 237).replace(/\s+\S*$/, '') + '…' : s;
}

const layerOf = p => (p.startsWith('js/vendor/') ? 'vendor'
  : /^js\/(config|embedded)\.js$/.test(p) ? 'config'
  : p.startsWith('js/domain/') ? 'domain'
  : p.startsWith('js/data/') ? 'data'
  : p.startsWith('js/ui/') ? 'ui'
  : p.startsWith('src/') ? 'react'
  : p.startsWith('tools/gsheet/') ? 'gsheet'
  : p.startsWith('supabase/functions/') ? 'edge'
  : 'other');
const typeDirOf = p => { const m = /^js\/(?:domain|ui)\/types\/([a-z0-9]+)\//.exec(p); return m ? m[1] : null; };
const lineCount = s => s.split(/\r?\n/).length - (s.endsWith('\n') ? 1 : 0);

// ---------------------------------------------------------------- tập tệp
async function legacyList() {
  const mod = await import(pathToFileURL(join(ROOT, 'src', 'legacy-scripts.mjs')).href);
  return mod.default;
}
function listDir(dir, re) {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true }).flatMap(d => {
    const p = `${dir}/${d.name}`;
    return d.isDirectory() ? listDir(p, re) : re.test(d.name) ? [p] : [];
  }).sort();
}

async function build() {
  // js/config.js, js/embedded.js: không có trên Git (tạo lúc triển khai / trên máy) → nút cố định, không đọc nội dung
  const CONFIG = { 'js/config.js': { exports: ['SUPABASE_CONFIG'], desc: 'Cấu hình Supabase (URL + anon key), tạo lúc triển khai từ biến Actions / Cloudflare (tools/write-config.mjs) — không commit' },
    'js/embedded.js': { exports: ['EMBEDDED'], desc: 'Template BBTN và số liệu xuất xưởng nhúng sẵn, tạo bởi tools/build_embedded.py từ thư mục ngoài repo — không commit, có thể không có' } };
  const all0 = await legacyList();
  const legacy = all0.filter(p => !CONFIG[p] && existsSync(join(ROOT, p)));
  const extra = [
    ...listDir('src', /\.(tsx?|js|mjs)$/).filter(p => p !== 'src/legacy-scripts.mjs'),
    ...listDir('tools/gsheet/apps-script', /\.(gs|html)$/),
    ...listDir('supabase/functions', /\.ts$/),
  ];
  const files = [...legacy, ...extra];

  // --- mô-đun và global khai báo
  const nodes = [], edges = [], owner = {}, owners = {};
  const srcOf = {};
  Object.entries(CONFIG).forEach(([p, c]) => { c.exports.forEach(g => { owner[g] = p; }); nodes.push({ id: p, kind: 'module', layer: 'config', type: null, lines: null, exports: c.exports, desc: c.desc }); });
  for (const p of files) {
    const raw = read(p), code = stripComments(raw);
    srcOf[p] = code;
    const layer = layerOf(p);
    const exports = layer === 'vendor' ? [] : [...new Set([...code.matchAll(/\bwindow\.([A-Z][A-Za-z0-9_]*)\s*=(?!=)/g)].map(m => m[1]))].sort();
    // thư viện: global theo tên tệp (JSZip, XLSX, supabase, QRCode)
    const vendorGlobals = { 'jszip.min.js': ['JSZip'], 'xlsx.full.min.js': ['XLSX'], 'supabase.js': ['supabase'], 'qrcode.js': ['QRCode'] }[basename(p)] || [];
    const all = layer === 'vendor' ? vendorGlobals : exports;
    all.forEach(g => { (owners[g] = owners[g] || []).push(p); if (!owner[g]) owner[g] = p; });
    nodes.push({
      id: p, kind: 'module', layer, type: typeDirOf(p) ? typeDirOf(p).toUpperCase() : null,
      lines: lineCount(raw), exports: all, desc: layer === 'vendor' ? 'Thư viện đóng gói sẵn (không sửa)' : headerDesc(raw),
    });
  }

  // Global nhiều tệp cùng gán (sổ đăng ký dùng chung, vd TypeUI.MBA, TypeUI.TI…): không gán cho một tệp, không vẽ cạnh
  const shared = Object.keys(owners).filter(g => owners[g].length > 1).sort();
  shared.forEach(g => delete owner[g]);
  // --- lời gọi giữa mô-đun: B.x, window.B, typeof B, new B(
  const globals = Object.keys(owner).sort((a, b) => b.length - a.length);
  for (const p of files) {
    if (layerOf(p) === 'vendor') continue;
    const code = srcOf[p], used = new Set();
    for (const g of globals) {
      if (owner[g] === p) continue;
      const re = new RegExp(`(?<![\\w$.])(?:window\\.)?${g.replace(/\$/g, '\\$')}(?=\\s*[.(\\[]|\\s*\\?\\.)`);
      const reWin = new RegExp(`\\bwindow\\.${g}\\b`);
      if (re.test(code) || reWin.test(code)) used.add(owner[g]);
    }
    [...used].sort().forEach(to => edges.push({ from: p, to, kind: 'uses' }));
  }

  // --- loại thiết bị
  const types = [];
  for (const p of files.filter(f => /^js\/domain\/types\/[a-z0-9]+\/index\.js$/.test(f))) {
    const code = read(p);
    const m = /EquipmentTypes\.register\(\{[\s\S]*?code:\s*'([^']+)',\s*label:\s*'([^']+)'/.exec(code);
    if (!m) continue;
    const feat = /features:\s*\{([^}]*)\}/.exec(code);
    const variants = [...code.matchAll(/\{\s*id:\s*'([^']+)',\s*label:\s*'([^']+)'(?:,\s*qd1901:\s*'([^']+)')?/g)].map(v => ({ id: v[1], label: v[2], qd1901: v[3] || null }));
    const node = {
      id: `type:${m[1]}`, kind: 'type', code: m[1], label: m[2], dir: typeDirOf(p),
      features: feat ? [...feat[1].matchAll(/(\w+):\s*true/g)].map(x => x[1]).sort() : [],
      variants,
    };
    types.push(node); nodes.push(node);
  }
  for (const n of nodes.filter(x => x.kind === 'module' && x.type)) {
    const t = types.find(x => x.dir === n.type.toLowerCase());
    if (t) edges.push({ from: n.id, to: t.id, kind: 'belongs' });
  }

  // --- CSDL: bảng, view, hàm trong migrations
  const migs = listDir('supabase/migrations', /\.sql$/);
  const db = { table: new Map(), view: new Map(), rpc: new Map() };
  for (const p of migs) {
    const sql = read(p);
    const add = (kind, re) => { for (const m of sql.matchAll(re)) { const n = m[1].replace(/^public\./, '').toLowerCase(); if (!db[kind].has(n)) db[kind].set(n, basename(p)); } };
    add('table', /create\s+table\s+(?:if\s+not\s+exists\s+)?([a-z_.]+)/gi);
    add('view', /create\s+(?:or\s+replace\s+)?view\s+([a-z_.]+)/gi);
    add('rpc', /create\s+(?:or\s+replace\s+)?function\s+([a-z_.]+)/gi);
  }
  for (const kind of ['table', 'view', 'rpc']) {
    [...db[kind].keys()].sort().forEach(n => nodes.push({ id: `${kind}:${n}`, kind, name: n, migration: db[kind].get(n) }));
  }
  for (const p of files) {
    const code = srcOf[p], hit = new Set();
    for (const m of code.matchAll(/\.from\(\s*['"`]([a-z_]+)['"`]/g)) {
      const n = m[1]; if (db.table.has(n)) hit.add(`table:${n}`); else if (db.view.has(n)) hit.add(`view:${n}`);
    }
    for (const m of code.matchAll(/\.rpc\(\s*['"`]([a-z_]+)['"`]/g)) if (db.rpc.has(m[1])) hit.add(`rpc:${m[1]}`);
    // Edge Function sao lưu: danh sách bảng { t: '…' }
    if (layerOf(p) === 'edge') for (const m of code.matchAll(/\{\s*t:\s*'([a-z_]+)'/g)) if (db.table.has(m[1])) hit.add(`table:${m[1]}`);
    [...hit].sort().forEach(to => edges.push({ from: p, to, kind: 'db' }));
  }

  // --- trang React
  const rp = existsSync(join(ROOT, 'src/react-pages.tsx')) ? read('src/react-pages.tsx') : '';
  for (const m of rp.matchAll(/mount\(name:\s*'([a-zA-Z]+)'/g)) {
    const id = `page:${m[1]}`;
    if (nodes.some(n => n.id === id)) continue;
    const file = files.find(f => f.startsWith('src/pages/') && new RegExp(`${m[1].replace(/[A-Z]/g, c => '-' + c.toLowerCase())}-page\\.tsx$`).test(f));
    nodes.push({ id, kind: 'page', name: m[1], file: file || null });
    edges.push({ from: 'src/react-pages.tsx', to: id, kind: 'mounts' });
    if (file) edges.push({ from: id, to: file, kind: 'uses' });
  }

  // cạnh từ src/react-pages.tsx tới trang qua import đã có ở trên; thêm import ES giữa các tệp src/
  for (const p of extra.filter(f => f.startsWith('src/'))) {
    for (const m of srcOf[p].matchAll(/from\s+['"](\.{1,2}\/[^'"]+|@\/[^'"]+)['"]/g)) {
      let t = m[1].startsWith('@/') ? 'src/' + m[1].slice(2) : rel(join(ROOT, dirname(p), m[1]));
      const cand = [t, t + '.tsx', t + '.ts', t + '.js', t + '.mjs', t + '/index.tsx'].find(c => files.includes(c));
      if (cand && cand !== p && !edges.some(e => e.from === p && e.to === cand)) edges.push({ from: p, to: cand, kind: 'uses' });
    }
  }

  edges.sort((a, b) => (a.from + a.to + a.kind).localeCompare(b.from + b.to + b.kind));
  return { nodes, edges, types, files, legacy: all0, shared: Object.fromEntries(shared.map(g => [g, owners[g]])) };
}

// ---------------------------------------------------------------- xuất
const LAYER_VI = { vendor: 'Thư viện', config: 'Cấu hình nhúng', domain: 'Nghiệp vụ', data: 'Dữ liệu', ui: 'Giao diện cổ điển', react: 'Vỏ React', gsheet: 'Phiếu Google Sheet', edge: 'Edge Function' };

// Gói = nhóm tệp để vẽ sơ đồ tổng (≈ 25 nút thay vì ≈ 250 tệp)
function pkgOf(n) {
  const p = n.id;
  if (n.layer === 'vendor' || n.layer === 'config') return 'vendor';
  if (n.type) return `${n.layer}/types/${n.type.toLowerCase()}`;
  if (n.layer === 'domain') return p.startsWith('js/domain/blocks/') ? 'domain/blocks' : 'domain/core';
  if (n.layer === 'data') return p.startsWith('js/data/instruments/') ? 'data/instruments' : p === 'js/data/db.js' ? 'data/db' : 'data/io';
  if (n.layer === 'ui') return p === 'js/ui/app.js' ? 'ui/app' : 'ui/pages';
  if (n.layer === 'react') return p.startsWith('src/pages/') ? 'react/pages' : 'react/shell';
  return n.layer;
}
const mid = s => s.replace(/[^A-Za-z0-9]/g, '_');

function markdown(g) {
  const mods = g.nodes.filter(n => n.kind === 'module');
  const byId = Object.fromEntries(g.nodes.map(n => [n.id, n]));
  const uses = g.edges.filter(e => e.kind === 'uses');
  const out = [];
  const L = s => out.push(s);
  const count = k => g.nodes.filter(n => n.kind === k).length;

  L('# Graph kiến thức mã nguồn');
  L('');
  L('> Tệp sinh tự động bởi `node tools/arch-graph.mjs` từ mã nguồn — **không sửa tay**. Dữ liệu đầy đủ cho máy đọc: [graph.json](graph.json).');
  L('> Kiến trúc và tính năng diễn giải: [../KIEN_TRUC.md](../KIEN_TRUC.md). Kiểm tra còn khớp mã: `node tools/arch-graph.mjs --check`.');
  L('');
  L('## Số liệu');
  L('');
  L('| Thành phần | Số lượng |');
  L('|---|---:|');
  const layers = ['domain', 'data', 'ui', 'react', 'gsheet', 'edge', 'vendor', 'config'];
  layers.forEach(l => { const ms = mods.filter(m => m.layer === l); if (ms.length) L(`| Tệp ${LAYER_VI[l]} (\`${l}\`) | ${ms.length} tệp · ${ms.reduce((s, m) => s + (m.lines || 0), 0).toLocaleString('vi-VN')} dòng |`); });
  L(`| Global \`window.X\` khai báo | ${mods.reduce((s, m) => s + m.exports.length, 0)} |`);
  L(`| Loại thiết bị | ${count('type')} |`);
  L(`| Bảng / view / hàm SQL | ${count('table')} / ${count('view')} / ${count('rpc')} |`);
  L(`| Cạnh \`uses\` / \`db\` | ${uses.length} / ${g.edges.filter(e => e.kind === 'db').length} |`);
  L('');

  // sơ đồ gói
  L('## Sơ đồ phụ thuộc theo gói');
  L('');
  L('Mũi tên A → B: tệp trong gói A gọi mô-đun của gói B (số trên mũi tên = số cặp tệp). Gói theo loại thiết bị gộp chung vào `domain/types/*` và `ui/types/*` để sơ đồ đọc được; chi tiết từng loại ở mục sau.');
  L('');
  const pk = n => { const p = pkgOf(n); return p.replace(/^(domain|ui)\/types\/[a-z0-9]+$/, '$1/types/*'); };
  const agg = {};
  uses.forEach(e => { const a = byId[e.from], b = byId[e.to]; if (!a || !b || a.kind !== 'module' || b.kind !== 'module') return; const x = pk(a), y = pk(b); if (x === y || y === 'vendor') return; agg[`${x}|${y}`] = (agg[`${x}|${y}`] || 0) + 1; });
  const pkgs = [...new Set(mods.map(pk))].filter(p => p !== 'vendor').sort();
  L('```mermaid');
  L('flowchart TD');
  const sub = { react: ['react/shell', 'react/pages'], ui: ['ui/app', 'ui/pages', 'ui/types/*'], data: ['data/db', 'data/io', 'data/instruments'], domain: ['domain/core', 'domain/blocks', 'domain/types/*'] };
  Object.entries(sub).forEach(([k, list]) => {
    L(`  subgraph ${k}["${LAYER_VI[k]}"]`);
    list.filter(p => pkgs.includes(p)).forEach(p => L(`    ${mid(p)}["${p}"]`));
    L('  end');
  });
  pkgs.filter(p => !Object.values(sub).flat().includes(p)).forEach(p => L(`  ${mid(p)}["${p}"]`));
  Object.entries(agg).sort().forEach(([k, n]) => { const [a, b] = k.split('|'); L(`  ${mid(a)} -->|${n}| ${mid(b)}`); });
  L('```');
  L('');

  // loại thiết bị
  L('## Loại thiết bị');
  L('');
  L('| Mã | Tên | Tính năng bật | Biến thể (căn cứ QĐ 1901) | Tệp nghiệp vụ | Tệp giao diện |');
  L('|---|---|---|---|---:|---:|');
  g.types.forEach(t => {
    const fs = mods.filter(m => m.type === t.code);
    L(`| ${t.code} | ${t.label} | ${t.features.join(', ') || '—'} | ${t.variants.map(v => v.label + (v.qd1901 ? ` (${v.qd1901})` : '')).join('; ') || '—'} | ${fs.filter(m => m.layer === 'domain').length} | ${fs.filter(m => m.layer === 'ui').length} |`);
  });
  L('');
  L('Mỗi loại có cùng bộ tệp nghiệp vụ: `schema.js` (biểu mẫu ↔ ô DOCX), `evaluate.js` (đánh giá), `to-rows.js` (dòng CSDL), `report.js` (xuất DOCX), `import-report.js` (đọc BBTN cũ), `index.js` (đăng ký). Thêm `qltn.js` khi có phiếu QLTN, `import-<máy đo>.js` khi có bộ đọc máy đo.');
  L('');

  // CSDL
  L('## Cơ sở dữ liệu: ai đọc / ghi gì');
  L('');
  L('| Đối tượng | Loại | Khai báo ở migration | Mô-đun dùng |');
  L('|---|---|---|---|');
  g.nodes.filter(n => ['table', 'view', 'rpc'].includes(n.kind)).forEach(n => {
    const by = g.edges.filter(e => e.kind === 'db' && e.to === n.id).map(e => `\`${e.from.replace(/^js\//, '').replace(/^supabase\/functions\/([^/]+)\/index\.ts$/, 'Edge Function $1')}\``);
    if (n.kind === 'rpc' && !by.length) return; // hàm nội bộ (trigger, RLS): không gọi từ app
    L(`| \`${n.name}\` | ${{ table: 'bảng', view: 'view', rpc: 'hàm (RPC)' }[n.kind]} | \`${n.migration}\` | ${by.join(', ') || '— (chỉ SQL nội bộ)'} |`);
  });
  const internal = g.nodes.filter(n => n.kind === 'rpc' && !g.edges.some(e => e.kind === 'db' && e.to === n.id)).map(n => `\`${n.name}\``);
  L('');
  L(`Hàm SQL chỉ dùng trong CSDL (trigger, chính sách RLS, gọi từ hàm khác): ${internal.join(', ')}.`);
  L('');

  if (Object.keys(g.shared).length) {
    L('## Global dùng chung (sổ đăng ký)');
    L('');
    L('Nhiều tệp cùng gán vào một global (mỗi tệp thêm một khóa). Graph không vẽ cạnh tới các global này.');
    L('');
    Object.entries(g.shared).forEach(([k, fs]) => L(`- \`${k}\`: ${fs.map(f => `\`${f}\``).join(', ')}`));
    L('');
  }
  // bảng tra mô-đun
  L('## Bảng tra mô-đun');
  L('');
  L('Mỗi dòng: tệp, global khai báo, mô-đun nó gọi (→) và mô-đun gọi nó (←), mô tả lấy từ chú thích đầu tệp.');
  L('');
  layers.filter(l => l !== 'vendor').forEach(l => {
    const ms = mods.filter(m => m.layer === l);
    if (!ms.length) return;
    L(`### ${LAYER_VI[l]} (\`${l}\`)`);
    L('');
    L('| Tệp | Dòng | Khai báo | Gọi → | ← Được gọi bởi | Mô tả |');
    L('|---|---:|---|---|---|---|');
    ms.forEach(m => {
      const to = uses.filter(e => e.from === m.id && byId[e.to] && byId[e.to].kind === 'module' && byId[e.to].layer !== 'vendor').map(e => byId[e.to].exports[0] || basename(e.to));
      const from = uses.filter(e => e.to === m.id).length;
      const short = s => s.replace(/\|/g, '\\|');
      L(`| \`${m.id}\` | ${m.lines == null ? '—' : m.lines} | ${m.exports.map(x => `\`${x}\``).join(' ') || '—'} | ${to.slice(0, 12).join(', ')}${to.length > 12 ? ` … (+${to.length - 12})` : ''} | ${from || '—'} | ${short(m.desc || '')} |`);
    });
    L('');
  });
  return out.join('\n') + '\n';
}

function jsonOut(g) {
  return JSON.stringify({
    about: 'Graph kiến thức Site Test Report — sinh bởi tools/arch-graph.mjs, không sửa tay. Kiến trúc: docs/KIEN_TRUC.md.',
    schema: {
      nodeKinds: { module: 'tệp mã', type: 'loại thiết bị', table: 'bảng CSDL', view: 'view CSDL', rpc: 'hàm SQL', page: 'trang React' },
      edgeKinds: { uses: 'A gọi mô-đun B', belongs: 'tệp thuộc loại thiết bị', db: 'đọc / ghi bảng, gọi hàm SQL', mounts: 'gắn trang React' },
      layers: LAYER_VI,
    },
    loadOrder: g.legacy,
    sharedGlobals: g.shared,
    nodes: g.nodes,
    edges: g.edges,
  }, null, 1) + '\n';
}

const g = await build();
const files = { 'graph.json': jsonOut(g), 'GRAPH.md': markdown(g) };
const check = process.argv.includes('--check');
let stale = [];
for (const [name, text] of Object.entries(files)) {
  const p = join(OUT_DIR, name);
  const old = existsSync(p) ? readFileSync(p, 'utf8').replace(/\r\n/g, '\n') : null;
  if (old === text) continue;
  stale.push(name);
  if (!check) { mkdirSync(OUT_DIR, { recursive: true }); writeFileSync(p, text); }
}
const mods = g.nodes.filter(n => n.kind === 'module').length;
if (check) {
  if (stale.length) { console.error(`Graph kiến thức đã cũ: ${stale.join(', ')}. Chạy: node tools/arch-graph.mjs`); process.exit(1); }
  console.log(`Graph kiến thức khớp mã (${mods} tệp, ${g.edges.length} cạnh).`);
} else {
  console.log(`${stale.length ? 'Đã ghi ' + stale.join(', ') : 'Không đổi'} — ${mods} tệp, ${g.types.length} loại thiết bị, ${g.edges.length} cạnh.`);
}
