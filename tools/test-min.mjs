// npm run test:min — chạy toàn bộ test trên mã cổ điển đã nén như bản build (test/harness.js đọc TEST_MINIFIED).
import { spawnSync } from 'node:child_process';

const r = spawnSync(process.execPath, ['--test', 'test/*.test.js'], { stdio: 'inherit', env: { ...process.env, TEST_MINIFIED: '1' } });
process.exit(r.status ?? 1);
