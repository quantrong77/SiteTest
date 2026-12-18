import { cp, copyFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const output = resolve(root, 'dist');

// js/ và css/ đã được Vite gộp vào dist/assets (tools/legacy-bundle.mjs, src/index.css) — không chép mã nguồn nữa
for (const directory of ['icons', 'img']) {
  await cp(resolve(root, directory), resolve(output, directory), { recursive: true, force: true });
}
// nạp riêng lúc chạy, chỉ có khi đã sinh: js/config.js (tools/write-config.mjs / CI), js/embedded.js (tools/build_embedded.py)
await mkdir(resolve(output, 'js'), { recursive: true });
for (const file of ['js/config.js', 'js/embedded.js']) {
  if (existsSync(resolve(root, file))) await copyFile(resolve(root, file), resolve(output, file));
}

await copyFile(resolve(root, 'manifest.webmanifest'), resolve(output, 'manifest.webmanifest'));
await mkdir(resolve(output, 'docs'), { recursive: true });
await copyFile(resolve(root, 'docs/HUONG_DAN_SU_DUNG.md'), resolve(output, 'docs/HUONG_DAN_SU_DUNG.md'));
// ảnh minh họa của Hướng dẫn sử dụng (số liệu giả)
await cp(resolve(root, 'docs/img'), resolve(output, 'docs/img'), { recursive: true, force: true });
await writeFile(resolve(output, '.nojekyll'), '');
