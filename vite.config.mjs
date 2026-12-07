import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const rootDir = dirname(fileURLToPath(import.meta.url));
// Mã bản build gắn vào đường dẫn các script js/*.js (?v=…): GitHub Pages cache file 10 phút, không có mã này thì sau khi
// triển khai trình duyệt có thể vẫn chạy script cũ (tải lại thường không đủ). CI: mã commit; máy cá nhân: thời điểm build.
const buildId = (process.env.GITHUB_SHA || process.env.CF_PAGES_COMMIT_SHA || '').slice(0, 10) || Date.now().toString(36);

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  resolve: {
    alias: {
      '@': resolve(rootDir, 'src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 8000,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
