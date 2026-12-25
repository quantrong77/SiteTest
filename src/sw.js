/* Service worker của Site Test Report (GĐ 8 — dùng được khi mất mạng).
 *
 * Nguồn này không qua Vite: tools/build-sw.mjs chép sang dist/sw.js sau khi build, thay VERSION và PRECACHE bằng
 * danh sách tệp thật trong dist/ (vỏ app, gói JS có mã băm, phông, biểu tượng, js/config.js và js/embedded.js nếu có
 * — mẫu BBTN nằm trong embedded.js). VERSION là mã băm nội dung các tệp đó: triển khai bản mới → sw.js khác →
 * trình duyệt cài bản mới ở trạng thái chờ, app hiện "Có bản mới — Tải lại" (src/sw-register.ts).
 *
 * Cách trả lời yêu cầu:
 *  - Vỏ app (trang gốc hoặc index.html — lưu một bản theo trang gốc) và tệp trong PRECACHE: lấy từ bộ nhớ của đúng phiên bản này trước — vỏ app và gói JS
 *    luôn cùng một bản, mở được khi mất mạng. Bản mới chỉ dùng khi người dùng bấm Tải lại.
 *  - Tệp khác cùng nguồn (ảnh trong Hướng dẫn…): mạng trước, lưu bản sao; mất mạng thì dùng bản đã lưu.
 *  - Thư viện tải khi dùng trong lib/ (PDF.js, Tesseract, three.js — ~15 MB, không lưu sẵn) và tệp có số phiên bản trên
 *    cdn.jsdelivr.net (dữ liệu ngôn ngữ OCR): lưu lần đầu dùng, sau đó lấy từ bộ nhớ.
 *  - Supabase và mọi yêu cầu khác (POST, máy chủ khác): không chặn, đi thẳng mạng — số liệu CSDL không bao giờ lấy từ bộ nhớ.
 * Số liệu đang nhập vẫn ở LocalStore (localStorage) và FileStore (IndexedDB) như trước; service worker không đụng tới.
 */
const VERSION = 'dev';
const PRECACHE = [];

const PREFIX = 'sitetest-';
const APP_CACHE = `${PREFIX}app-${VERSION}`;
const RUNTIME_CACHE = `${PREFIX}runtime`;
const CDN_CACHE = `${PREFIX}cdn`;
const CDN_HOST = 'cdn.jsdelivr.net';
// đường dẫn có số phiên bản → nội dung cố định: lib/pdfjs-dist@3.11.174/…, lib/tesseract.js-core@7.0.0/… (lõi wasm),
// @tesseract.js-data/eng/4.0.0_best_int/… trên CDN (dữ liệu ngôn ngữ: phiên bản nằm ở tên thư mục)
const VERSIONED = /@v?\d+\.\d+|\/v?\d+\.\d+\.\d+[\w.-]*\//;
// vỏ app lưu theo đường dẫn gốc của app ('' = phạm vi): Cloudflare chuyển /index.html → / (307), và trình duyệt không nhận
// phản hồi đã chuyển hướng cho yêu cầu mở trang
const SHELL = '';

const scope = () => new URL(self.registration ? self.registration.scope : './', self.location.href);
// đường dẫn tương đối trong phạm vi app (bỏ ?v=…): 'assets/app-….js', 'js/config.js', '' = trang gốc
const relPath = url => {
  const base = scope();
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return null;
  return decodeURIComponent(url.pathname.slice(base.pathname.length));
};
const PRE = new Set(PRECACHE);
const isShell = path => path === SHELL || path === 'index.html';

self.addEventListener('install', event => {
  // cache: 'reload' — bỏ qua bộ nhớ HTTP, lấy đúng bản trên máy chủ; một tệp lỗi thì cả lần cài lỗi (giữ bản cũ)
  event.waitUntil(caches.open(APP_CACHE).then(cache => Promise.all(PRECACHE.map(async p => {
    const req = new Request(new URL(p, scope()).href, { cache: 'reload' });
    const res = await fetch(req);
    if (!res.ok) throw new Error(`Không lưu sẵn được ${p}: HTTP ${res.status}`);
    // phản hồi đã qua chuyển hướng: lưu bản sạch (không cờ redirected) để dùng được cho yêu cầu mở trang
    await cache.put(req, res.redirected
      ? new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers })
      : res);
  }))));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys
      .filter(k => k.startsWith(`${PREFIX}app-`) && k !== APP_CACHE)
      .map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// app gửi khi người dùng bấm "Tải lại" trên thông báo có bản mới
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function fromApp(path, request) {
  const cache = await caches.open(APP_CACHE);
  const hit = await cache.match(new URL(path, scope()).href);
  if (hit) return hit;
  return fetch(request);
}

async function networkFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await cache.match(request);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CDN_CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  // opaque (status 0): script tải không-CORS — vẫn dùng lại được cho thẻ <script>
  if (res.ok || res.type === 'opaque') cache.put(request, res.clone()).catch(() => {});
  return res;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.hostname === CDN_HOST) {
    if (VERSIONED.test(url.pathname)) event.respondWith(cacheFirst(request));
    return;
  }
  const path = relPath(url);
  if (path === null) return; // Supabase, máy chủ khác
  if (isShell(path)) {
    event.respondWith(fromApp(SHELL, request));
    return;
  }
  if (PRE.has(path)) {
    event.respondWith(fromApp(path, request));
    return;
  }
  if (path === 'sw.js') return;
  if (path.startsWith('lib/') && VERSIONED.test(path)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  event.respondWith(networkFirst(request));
});
