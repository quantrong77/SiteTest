// So hai bộ CSS sau khi nén bằng lightningcss: giống nhau nghĩa là chỉ khác khoảng trắng / chú thích / cách chia file.
// node tools/css_same.mjs "a1.css,a2.css" "b1.css,b2.css,b3.css"   (mỗi bên: các file nối theo thứ tự)
import { readFileSync } from 'node:fs';
import { transform } from 'lightningcss';

const min = list => transform({
  filename: 'x.css', minify: true,
  code: Buffer.from(list.split(',').map(f => readFileSync(f, 'utf8')).join('\n')),
}).code.toString();
const [a, b] = [min(process.argv[2]), min(process.argv[3])];
if (a === b) { console.log(`GIỐNG (${a.length} ký tự sau nén)`); process.exit(0); }
let i = 0; while (a[i] === b[i]) i++;
console.log(`KHÁC tại ký tự ${i}:\n  cũ: …${a.slice(Math.max(0, i - 80), i + 80)}\n  mới: …${b.slice(Math.max(0, i - 80), i + 80)}`);
process.exit(1);
