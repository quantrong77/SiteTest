// Plugin Vite (chỉ khi build): chép CSP trong public/_headers vào <meta http-equiv="Content-Security-Policy"> đầu index.html.
// GitHub Pages bỏ qua _headers → bản Pages vẫn có CSP. Cloudflare gửi header và trang có meta: hai chính sách giống nhau,
// trình duyệt áp cả hai nên không lệch. Meta không nhận frame-ancestors (trình duyệt bỏ qua và cảnh báo) → bỏ khỏi bản meta;
// chống nhúng trên Pages do src/main.tsx (framedByOtherSite) lo.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const META_IGNORED = new Set(['frame-ancestors', 'report-uri', 'report-to', 'sandbox']);

export function cspFromHeaders(text) {
  const line = text.split(/\r?\n/).find(l => /^\s+Content-Security-Policy(-Report-Only)?:/i.test(l));
  if (!line) throw new Error('csp-meta: public/_headers không có Content-Security-Policy');
  return line.slice(line.indexOf(':') + 1).trim();
}

export function cspForMeta(csp) {
  return csp.split(';').map(s => s.trim()).filter(Boolean)
    .filter(d => !META_IGNORED.has(d.split(/\s+/)[0].toLowerCase())).join('; ');
}

export default function cspMeta(rootDir) {
  return {
    name: 'csp-meta',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const csp = cspForMeta(cspFromHeaders(readFileSync(resolve(rootDir, 'public/_headers'), 'utf8')));
        return html.replace(/<meta charset="[^"]*">/i, m => `${m}\n  <meta http-equiv="Content-Security-Policy" content="${csp.replace(/"/g, '&quot;')}">`);
      },
    },
  };
}
