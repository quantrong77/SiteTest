import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { AppShell } from './app-shell';
import { ReactPages } from './react-pages';
import { watchHeads } from './nav-icons';
import { registerServiceWorker } from './sw-register';
import { watchStyleVars } from './style-vars';
import { applyTheme, readTheme } from './theme';
import './index.css';
// danh sách script cổ điển: dev = từng file trong src/legacy-scripts.mjs; build = các gói của tools/legacy-bundle.mjs
import legacyScripts from 'virtual:legacy-scripts';


// Chống nhúng vào trang khác (clickjacking): Cloudflare gửi frame-ancestors / X-Frame-Options, GitHub Pages không gửi được
// header → trang khác nhúng app vào khung thì không chạy app, chỉ hiện lối mở trong tab riêng. Cùng nguồn (khung xem PDF,
// khung in) vẫn được.
function framedByOtherSite() {
  if (window.top === window.self) return false;
  try { return window.top?.location.origin !== window.location.origin; } catch { return true; }
}
if (framedByOtherSite()) {
  const link = document.createElement('a');
  link.href = window.location.href; link.target = '_blank'; link.rel = 'noopener';
  link.textContent = 'Mở Site Test Report trong tab riêng';
  const p = document.createElement('p');
  p.textContent = 'Vì an toàn, app không chạy khi bị nhúng trong trang khác. ';
  p.append(link);
  document.body.replaceChildren(p);
  throw new Error('Site Test Report bị nhúng trong trang khác — dừng');
}

// biến CSS động của js/ui (data-sv) → element.style; bật trước khi vẽ shell và nạp mã cổ điển
watchStyleVars();
// bảng màu đã chọn trên máy này — đặt trước khi vẽ để không nháy màu
applyTheme(readTheme());

const rootElement = document.getElementById('app-root');
if (!rootElement) throw new Error('Không tìm thấy vùng gắn ứng dụng #app-root');

flushSync(() => createRoot(rootElement).render(<AppShell />));

// trang React nhúng trong mã cổ điển (js/ui/app.js gọi window.ReactPages.mount)
window.ReactPages = ReactPages;
// icon thay chữ viết tắt ở tiêu đề trang của mã cổ điển
watchHeads();

// Chiều cao thanh trên cùng (đổi khi xuống dòng ở màn hình hẹp) → --shell-header-h cho thanh bước / khung tham khảo dính
const shellHeader = document.querySelector('.shell-header');
if (shellHeader && 'ResizeObserver' in window) {
  new ResizeObserver(([entry]) => {
    document.documentElement.style.setProperty('--shell-header-h', `${Math.round(entry.target.getBoundingClientRect().height)}px`);
  }).observe(shellHeader);
}

const nav = document.getElementById('nav');
const toggle = document.getElementById('navToggle');
const backdrop = document.getElementById('navBackdrop');

function closeNav() {
  nav?.classList.remove('is-open');
  if (backdrop) backdrop.hidden = true;
  toggle?.setAttribute('aria-expanded', 'false');
}

toggle?.addEventListener('click', () => {
  const isOpen = nav?.classList.toggle('is-open') || false;
  if (backdrop) backdrop.hidden = !isOpen;
  toggle.setAttribute('aria-expanded', String(isOpen));
  // mở ngăn điều hướng (điện thoại / máy tính bảng): tiêu điểm vào mục đang chọn để duyệt bằng bàn phím / trình đọc màn hình
  if (isOpen) (nav?.querySelector<HTMLElement>('.nav-item.active, .nav-item') || nav)?.focus();
});
// Esc đóng ngăn điều hướng, trả tiêu điểm về nút mở
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !nav?.classList.contains('is-open') || document.querySelector('dialog[open]')) return;
  closeNav();
  toggle?.focus();
});
backdrop?.addEventListener('click', closeNav);
document.addEventListener('click', event => {
  if ((event.target as Element | null)?.closest?.('[data-nav]')) closeNav();
});
window.addEventListener('resize', () => {
  if (window.matchMedia('(min-width: 1024px)').matches) closeNav();
});

// Nạp ES module (vd three.js) cho script cổ điển: lệnh import() đặt ở đây vì Vite dev chèn `import` vào đầu
// mọi file .js có import() động — script cổ điển (không phải module) sẽ lỗi cú pháp
(window as unknown as { importModule: (url: string) => Promise<unknown> }).importModule = url => import(/* @vite-ignore */ url);
const scriptBase = import.meta.env.BASE_URL;
const failedScripts: string[] = [];
function scriptFor({ path, versioned }: { path: string; versioned: boolean }) {
  const script = document.createElement('script');
  script.async = false;
  // ?v=mã bản build cho file không có mã băm trong tên: mỗi lần triển khai là URL mới → trình duyệt không dùng script cũ
  script.src = new URL(`${scriptBase}${path}${versioned ? `?v=${__BUILD_ID__}` : ''}`, document.baseURI).href;
  return script;
}
// Thư viện lớn không cần lúc mở app (LAZY trong src/legacy-scripts.mjs): js gọi qua Libs.need(tên). Lỗi mạng → lần gọi sau thử lại.
const libs = new Map<string, Promise<void>>();
function loadLib(name: string): Promise<void> {
  const known = libs.get(name), item = legacyScripts.find(s => s.lazy === name);
  if (known) return known;
  if (!item) return Promise.reject(new Error(`Không có thư viện ${name}`));
  const p = new Promise<void>((resolve, reject) => {
    const script = scriptFor(item);
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); libs.delete(name); reject(new Error(`Không nạp được ${item.path}`)); };
    document.body.append(script);
  });
  libs.set(name, p);
  return p;
}
(window as unknown as { loadLib: typeof loadLib }).loadLib = loadLib;
await Promise.all(legacyScripts.filter(s => !s.lazy).map(item => new Promise<void>(resolve => {
  const { path, optional } = item, script = scriptFor(item);
  script.onload = () => resolve();
  script.onerror = () => {
    if (!optional) { console.warn(`Không nạp được script: ${path}`); failedScripts.push(path); }
    resolve();
  };
  document.body.append(script);
})));

// Gói mã chính không tải được (mạng rớt khi mở app, bản triển khai đang thay): báo rõ và cho tải lại, không để vùng trắng.
// Biên bản đang nhập nằm trong bộ nhớ trình duyệt (LocalStore) nên không mất.
const mainArea = document.getElementById('main');
if (failedScripts.length && !('App' in window) && mainArea && !mainArea.children.length) {
  mainArea.innerHTML = `<section class="panel"><div class="panel-head"><h2>Không mở được ứng dụng</h2></div>
    <div class="callout warn state-error" role="alert"><div class="state-msg"><b>Chưa tải được mã ứng dụng${navigator.onLine === false ? ': mất kết nối mạng' : ''}.</b>
    <span>Biên bản đang nhập vẫn lưu trên máy này. Kiểm tra mạng rồi bấm Tải lại trang.</span></div>
    <div class="row-actions"><button type="button" class="btn small primary" id="reloadApp">Tải lại trang</button></div></div></section>`;
  document.getElementById('reloadApp')?.addEventListener('click', () => location.reload());
}

// Tải nền các thư viện còn lại lúc rảnh, lần lượt: tới khi cần thì đã có sẵn, mất mạng giữa chừng vẫn dùng được
const idle = (fn: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 1500));
idle(async () => { for (const s of legacyScripts) if (s.lazy) await loadLib(s.lazy).catch(() => { /* thử lại khi cần */ }); });

// Dùng được khi mất mạng (GĐ 8): đăng ký sau khi mã app đã nạp xong để không tranh băng thông lần mở đầu
void registerServiceWorker();
