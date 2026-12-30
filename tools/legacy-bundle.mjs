// Plugin Vite: đóng gói các mô-đun cổ điển (src/legacy-scripts.mjs) khi build.
//  - Thư viện (js/vendor/*): giữ nguyên nội dung, mỗi file một tên có mã băm → trình duyệt giữ lâu, đổi bản app không tải lại.
//  - js/config.js, js/embedded.js: không gộp; nạp riêng lúc chạy (?v=mã build), có thể không có (sinh khi triển khai / trên máy).
//  - js/domain, js/data, js/ui: nén từng file (tools/legacy-min.cjs), bọc try/catch riêng (một file lỗi lúc nạp không chặn
//    các file sau, như khi còn nạp từng thẻ <script>), nối theo đúng thứ tự thành assets/app-<băm>.js + source map.
//    Gộp được an toàn vì mỗi file chỉ có đúng một IIFE ở cấp ngoài cùng (test/layers.test.js kiểm tra).
// Mã nạp (src/main.tsx) lấy danh sách từ module ảo 'virtual:legacy-scripts': dev = từng file, build = các gói ở trên.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import LIST, { LAZY } from '../src/legacy-scripts.mjs';

const require = createRequire(import.meta.url);
const { minifyClassic } = require('./legacy-min.cjs');

export const RUNTIME = new Set(['js/config.js', 'js/embedded.js']);
const VID = 'virtual:legacy-scripts', RID = '\0' + VID;
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);

export function bundle(root) {
  const order = [], files = [], app = [];
  let stage = 0; // 0 thư viện → 1 cấu hình → 2 mã app: giữ đúng thứ tự nạp
  for (const p of LIST) {
    const kind = p.startsWith('js/vendor/') ? 0 : RUNTIME.has(p) ? 1 : 2;
    if (kind < stage) throw new Error(`legacy-bundle: ${p} nằm sau các file lớp sau — sắp lại src/legacy-scripts.mjs`);
    stage = kind;
    if (kind === 1) { order.push({ path: p, versioned: true, optional: true }); continue; }
    const code = fs.readFileSync(path.join(root, p), 'utf8');
    if (kind === 0) {
      const fileName = `assets/${path.basename(p, '.js')}-${hash(code)}.js`;
      files.push({ fileName, source: code });
      order.push({ path: fileName, versioned: false, optional: false, lazy: LAZY[p] });
    } else app.push([p, code]);
  }
  let out = '', line = 0;
  const sections = [];
  for (const [p, code] of app) {
    const r = minifyClassic(p, code);
    const chunk = `try{\n${r.code.replace(/\n+$/, '')}\n}catch(e){setTimeout(function(){throw e})}\n`;
    sections.push({ offset: { line: line + 1, column: 0 }, map: { ...r.map, sources: ['../' + p] } });
    line += chunk.split('\n').length - 1;
    out += chunk;
  }
  const name = `app-${hash(out)}.js`;
  files.push({ fileName: `assets/${name}`, source: `${out}//# sourceMappingURL=${name}.map\n` });
  files.push({ fileName: `assets/${name}.map`, source: JSON.stringify({ version: 3, file: name, sections }) });
  order.push({ path: `assets/${name}`, versioned: false, optional: false });
  return { order, files };
}

export default function legacyBundle(root) {
  let isBuild = false, out = null;
  return {
    name: 'legacy-bundle',
    configResolved(c) { isBuild = c.command === 'build'; },
    buildStart() { if (isBuild) out = bundle(root); },
    resolveId(id) { return id === VID ? RID : null; },
    load(id) {
      if (id !== RID) return null;
      const list = isBuild ? out.order : LIST.map(p => ({ path: p, versioned: true, optional: RUNTIME.has(p), lazy: LAZY[p] }));
      return `export default ${JSON.stringify(list)};`;
    },
    generateBundle() {
      for (const f of (out && out.files) || []) this.emitFile({ type: 'asset', fileName: f.fileName, source: f.source });
    },
  };
}
