// Sinh dist/sw.js từ src/sw.js sau khi build (npm run build: vite build → copy-static → build-sw).
// PRECACHE = mọi tệp app cần để mở và làm việc khi mất mạng; VERSION = mã băm nội dung các tệp đó (đổi bất kỳ tệp nào
// → sw.js khác → trình duyệt nhận bản mới). Ảnh minh họa Hướng dẫn (docs/img, ~2 MB) không lưu sẵn: lưu khi xem lần đầu.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, relative, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const SKIP = [
  /^_headers$/, /^\.nojekyll$/, /^sw\.js$/, // cấu hình máy chủ, chính service worker
  /\.map$/,                                 // source map: chỉ cho công cụ nhà phát triển
  /^docs\/img\//,                           // ảnh Hướng dẫn: lưu khi xem
  /^lib\//,                                 // PDF.js, Tesseract, three.js (~15 MB): lưu khi dùng lần đầu (src/sw.js)
];

async function walk(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = resolve(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(p));
    else out.push(p);
  }
  return out;
}

export async function precacheList(dist) {
  const files = (await walk(dist)).map(p => relative(dist, p).split(sep).join('/'));
  return files.filter(f => !SKIP.some(re => re.test(f))).sort();
}

export async function buildSw(root = process.cwd()) {
  const dist = resolve(root, 'dist');
  const list = await precacheList(dist);
  if (!list.includes('index.html')) throw new Error('build-sw: dist/index.html chưa có — chạy vite build trước');
  const h = createHash('sha256');
  for (const f of list) h.update(f).update('\0').update(await readFile(resolve(dist, f))).update('\0');
  const src = await readFile(resolve(root, 'src/sw.js'), 'utf8');
  const version = h.update(src).digest('hex').slice(0, 12);
  // vỏ app lưu theo trang gốc của app ('') thay vì index.html: Cloudflare chuyển /index.html → / (src/sw.js, SHELL)
  const entries = list.map(f => (f === 'index.html' ? '' : f));
  const out = src
    .replace("const VERSION = 'dev';", `const VERSION = ${JSON.stringify(version)};`)
    .replace('const PRECACHE = [];', `const PRECACHE = ${JSON.stringify(entries)};`);
  if (out === src || !out.includes(version)) throw new Error('build-sw: không thay được VERSION / PRECACHE trong src/sw.js');
  await writeFile(resolve(dist, 'sw.js'), out);
  return { version, list: entries };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version, list } = await buildSw();
  console.log(`sw.js ${version}: ${list.length} tệp lưu sẵn`);
}
