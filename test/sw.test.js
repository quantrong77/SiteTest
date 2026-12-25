// Service worker (src/sw.js) và bước sinh dist/sw.js (tools/build-sw.mjs): dùng được khi mất mạng mà không bao giờ
// trả số liệu CSDL từ bộ nhớ, không giữ phiên bản cũ sau khi người dùng nhận bản mới.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'src/sw.js'), 'utf8');
const SCOPE = 'https://app.test/SiteTest/';

// ---------------------------------------------------------------- môi trường service worker giả
function fakeResponse(body, init = {}) {
  return {
    body, redirected: !!init.redirected, headers: {}, async blob() { return body; }, ok: (init.status ?? 200) >= 200 && (init.status ?? 200) < 300, status: init.status ?? 200, type: init.type || 'basic',
    clone() { return fakeResponse(body, init); },
  };
}
function makeEnv({ precache = [], version = 'v1', server = {} } = {}) {
  const stores = new Map();
  const keyOf = r => (typeof r === 'string' ? r : r.url);
  const open = name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      async match(r) { return m.get(keyOf(r)); },
      async put(r, res) { m.set(keyOf(r), res); },
      async addAll(reqs) {
        for (const r of reqs) {
          const res = await env.fetch(r);
          if (!res.ok) throw new Error('addAll ' + r.url);
          m.set(r.url, res);
        }
      },
    };
  };
  const handlers = {};
  const env = {
    online: true, fetched: [], redirects: {}, skipped: 0, claimed: 0,
    stores, handlers,
    async fetch(r) {
      const url = keyOf(r);
      env.fetched.push({ url, cache: r.cache });
      if (!env.online) throw new TypeError('Failed to fetch');
      if (env.redirects[url]) return fakeResponse(server[env.redirects[url]], { redirected: true });
      if (url in server) return fakeResponse(server[url], server[url] && server[url].opaque ? { status: 0, type: 'opaque' } : {});
      return fakeResponse('404', { status: 404 });
    },
  };
  const self = {
    location: new URL(SCOPE + 'sw.js'),
    registration: { scope: SCOPE },
    clients: { claim: async () => { env.claimed++; } },
    skipWaiting: () => { env.skipped++; },
    addEventListener: (t, fn) => { handlers[t] = fn; },
  };
  const ctx = {
    self, URL, Set, Promise, decodeURIComponent,
    caches: {
      open: async n => open(n),
      keys: async () => [...stores.keys()],
      delete: async n => stores.delete(n),
    },
    fetch: r => env.fetch(r),
    Request: class { constructor(url, init = {}) { this.url = url; this.cache = init.cache; this.method = 'GET'; } },
    Response: class { constructor(body, init) { return { ...fakeResponse(body, { status: init.status }), clean: true }; } },
  };
  const code = SRC
    .replace("const VERSION = 'dev';", `const VERSION = ${JSON.stringify(version)};`)
    .replace('const PRECACHE = [];', `const PRECACHE = ${JSON.stringify(precache)};`);
  vm.runInNewContext(code, ctx);
  env.open = open;
  return env;
}
async function waitUntil(env, type, data) {
  let p = null;
  env.handlers[type]({ data, waitUntil: x => { p = x; } });
  await p;
}
// trả lời yêu cầu như trình duyệt: null = service worker không chặn (đi thẳng mạng)
async function request(env, url, { method = 'GET', mode = 'no-cors' } = {}) {
  let p = null;
  env.handlers.fetch({ request: { url, method, mode }, respondWith: x => { p = x; } });
  return p ? await p : null;
}

const FILES = ['', 'assets/app-abc.js', 'assets/index-x.css', 'js/config.js']; // '' = vỏ app (trang gốc)
const SERVER = Object.fromEntries(FILES.map(f => [SCOPE + f, 'v1:' + (f || 'index.html')]));
async function installed(extra = {}) {
  const env = makeEnv({ precache: FILES, server: { ...SERVER, ...extra } });
  await waitUntil(env, 'install');
  await waitUntil(env, 'activate');
  return env;
}

test('cài: lưu sẵn mọi tệp trong PRECACHE, bỏ qua bộ nhớ HTTP', async () => {
  const env = await installed();
  const app = env.stores.get('sitetest-app-v1');
  assert.deepEqual([...app.keys()].sort(), FILES.map(f => SCOPE + f).sort());
  assert.ok(env.fetched.every(f => f.cache === 'reload'), 'cache: reload khi cài');
  assert.equal(env.claimed, 1, 'điều khiển trang ngay lần cài đầu');
});

test('cài: phản hồi đã chuyển hướng được lưu bản sạch; tệp lỗi làm hỏng cả lần cài (giữ bản cũ)', async () => {
  const env = makeEnv({ precache: ['', 'a.js'], server: { [SCOPE + 'a.js']: 'a', [SCOPE + 'index.html']: 'shell' } });
  env.redirects[SCOPE] = SCOPE + 'index.html';
  await waitUntil(env, 'install');
  const shell = env.stores.get('sitetest-app-v1').get(SCOPE);
  assert.equal(shell.body, 'shell');
  assert.ok(shell.clean && !shell.redirected, 'không mang cờ redirected');
  const bad = makeEnv({ precache: ['', 'thieu.js'], server: { [SCOPE]: 'shell' } });
  await assert.rejects(waitUntil(bad, 'install'), /thieu\.js: HTTP 404/);
});

test('mất mạng: mở trang gốc, index.html, gói JS, js/config.js?v=… từ bộ nhớ', async () => {
  const env = await installed();
  env.online = false;
  assert.equal((await request(env, SCOPE, { mode: 'navigate' })).body, 'v1:index.html');
  assert.equal((await request(env, SCOPE + '?code=abc', { mode: 'navigate' })).body, 'v1:index.html', 'quay về từ đăng nhập Google');
  assert.equal((await request(env, SCOPE + 'index.html', { mode: 'navigate' })).body, 'v1:index.html');
  assert.equal((await request(env, SCOPE + 'assets/app-abc.js')).body, 'v1:assets/app-abc.js');
  assert.equal((await request(env, SCOPE + 'js/config.js?v=123')).body, 'v1:js/config.js');
});

test('có mạng vẫn dùng vỏ app của đúng phiên bản đã cài (vỏ và gói JS luôn cùng bản)', async () => {
  const env = await installed();
  env.fetched.length = 0;
  assert.equal((await request(env, SCOPE, { mode: 'navigate' })).body, 'v1:index.html');
  assert.equal(env.fetched.length, 0, 'không gọi mạng');
});

test('không chặn: Supabase, máy chủ khác, POST, sw.js', async () => {
  const env = await installed();
  assert.equal(await request(env, 'https://abc.supabase.co/rest/v1/sessions?select=*'), null);
  assert.equal(await request(env, 'https://abc.supabase.co/auth/v1/token', { method: 'POST' }), null);
  assert.equal(await request(env, SCOPE + 'assets/app-abc.js', { method: 'POST' }), null);
  assert.equal(await request(env, 'https://app.test/other/', { mode: 'navigate' }), null, 'ngoài phạm vi app');
  assert.equal(await request(env, SCOPE + 'sw.js'), null);
});

test('thư viện CDN có số phiên bản: lưu lần đầu, mất mạng vẫn dùng được; không có số phiên bản thì không lưu', async () => {
  const pdf = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js';
  const env = await installed({ [pdf]: { opaque: true } });
  assert.equal((await request(env, pdf)).status, 0);
  env.online = false;
  assert.equal((await request(env, pdf)).status, 0, 'lấy bản đã lưu (opaque) khi mất mạng');
  assert.equal(await request(env, 'https://cdn.jsdelivr.net/npm/pdfjs-dist/build/pdf.min.js'), null);
  assert.equal(await request(env, 'https://cdn.jsdelivr.net/npm/pdfjs-dist@latest/build/pdf.min.js'), null, '@latest đổi nội dung');
});

test('thư viện tải khi dùng (lib/ cùng app) và dữ liệu ngôn ngữ trên CDN: lưu lần đầu, mất mạng vẫn dùng được', async () => {
  const urls = [
    SCOPE + 'lib/pdfjs-dist@3.11.174/pdf.worker.min.js',
    SCOPE + 'lib/tesseract.js@7.0.0/worker.min.js',
    SCOPE + 'lib/tesseract.js-core@7.0.0/tesseract-core-relaxedsimd-lstm.wasm.js',
    SCOPE + 'lib/three@0.160.0/three.module.js',
    'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  ];
  const env = await installed(Object.fromEntries(urls.map(u => [u, 'x'])));
  for (const u of urls) assert.equal((await request(env, u)).body, 'x', u);
  env.online = false;
  for (const u of urls) assert.equal((await request(env, u)).body, 'x', 'mất mạng: ' + u);
});

test('tệp khác cùng nguồn (ảnh Hướng dẫn): mạng trước, mất mạng dùng bản đã xem', async () => {
  const img = SCOPE + 'docs/img/01-man-hinh-chinh.webp';
  const env = await installed({ [img]: 'ảnh' });
  assert.equal((await request(env, img)).body, 'ảnh');
  env.online = false;
  assert.equal((await request(env, img)).body, 'ảnh');
  await assert.rejects(request(env, SCOPE + 'docs/img/chua-xem.webp'), /Failed to fetch/);
});

test('kích hoạt bản mới: xóa bộ nhớ app bản cũ, giữ ảnh / thư viện CDN đã lưu', async () => {
  const env = await installed();
  await env.open('sitetest-runtime');
  await env.open('sitetest-cdn');
  await env.open('sitetest-app-old');
  await env.open('khac-cua-trang-khac');
  await waitUntil(env, 'activate');
  assert.deepEqual([...env.stores.keys()].sort(), ['khac-cua-trang-khac', 'sitetest-app-v1', 'sitetest-cdn', 'sitetest-runtime']);
});

test('bản mới chỉ thay khi app gửi SKIP_WAITING (người dùng bấm Tải lại)', async () => {
  const env = await installed();
  assert.equal(env.skipped, 0, 'không tự skipWaiting khi cài');
  env.handlers.message({ data: { type: 'khac' } });
  assert.equal(env.skipped, 0);
  env.handlers.message({ data: { type: 'SKIP_WAITING' } });
  assert.equal(env.skipped, 1);
});

// ---------------------------------------------------------------- tools/build-sw.mjs
function fakeDist() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-'));
  const put = (f, s) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), s); };
  put('src/sw.js', SRC);
  for (const f of ['index.html', 'assets/app-1.js', 'assets/app-1.js.map', 'assets/f.woff2', '_headers', '.nojekyll',
    'docs/HUONG_DAN_SU_DUNG.md', 'docs/img/a.webp', 'js/config.js', 'manifest.webmanifest', 'lib/three@0.160.0/three.module.js']) put('dist/' + f, f);
  return { root, put };
}
const loadBuild = () => import(pathToFileURL(path.join(ROOT, 'tools/build-sw.mjs')).href);

test('build-sw: lưu sẵn vỏ app, gói, phông, cấu hình; bỏ source map, _headers, ảnh Hướng dẫn, thư viện lib/', async () => {
  const { buildSw } = await loadBuild();
  const { root } = fakeDist();
  const { list, version } = await buildSw(root);
  assert.deepEqual(list, ['assets/app-1.js', 'assets/f.woff2', 'docs/HUONG_DAN_SU_DUNG.md', '', 'js/config.js', 'manifest.webmanifest'], 'index.html → trang gốc');
  const out = fs.readFileSync(path.join(root, 'dist/sw.js'), 'utf8');
  assert.ok(out.includes(`const VERSION = "${version}";`));
  assert.ok(out.includes(`const PRECACHE = ${JSON.stringify(list)};`));
  fs.rmSync(root, { recursive: true, force: true });
});

test('build-sw: đổi một tệp → mã phiên bản đổi (trình duyệt nhận bản mới); không đổi → giữ nguyên', async () => {
  const { buildSw } = await loadBuild();
  const { root, put } = fakeDist();
  const a = (await buildSw(root)).version;
  assert.equal((await buildSw(root)).version, a, 'build lại không đổi gì');
  put('dist/js/config.js', 'cấu hình khác');
  assert.notEqual((await buildSw(root)).version, a);
  fs.rmSync(root, { recursive: true, force: true });
});

test('build-sw: báo lỗi khi chưa build (thiếu index.html)', async () => {
  const { buildSw } = await loadBuild();
  const { root } = fakeDist();
  fs.rmSync(path.join(root, 'dist/index.html'));
  await assert.rejects(buildSw(root), /index\.html/);
  fs.rmSync(root, { recursive: true, force: true });
});
