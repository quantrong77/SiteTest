// Đăng ký service worker (dist/sw.js, sinh từ src/sw.js) và báo "Có bản mới" khi triển khai bản mới.
// Không tự tải lại trang: người dùng có thể đang nhập dở — chỉ tải lại khi họ bấm nút (số liệu đã lưu vào LocalStore lúc rời trang).
// Chạy dev: không đăng ký, và gỡ service worker cũ nếu có (tránh lấy mã cũ từ bộ nhớ khi đang sửa code).

type NotifyApi = {
  show(o: { id?: string; type?: string; title?: string; msg?: string; timeout?: number; action?: { label: string; run: () => void } }): string;
  dismiss(id: string): void;
};

const UPDATE_ID = 'swUpdate';
const CHECK_EVERY_MS = 60 * 60 * 1000; // app mở cả ngày ở hiện trường: hỏi bản mới mỗi giờ và khi quay lại tab

export function offerUpdate(worker: ServiceWorker, notify: NotifyApi | undefined, onAccept: () => void) {
  const run = () => { onAccept(); worker.postMessage({ type: 'SKIP_WAITING' }); };
  if (!notify) return;
  notify.show({
    id: UPDATE_ID, type: 'info', timeout: 0, title: 'Có bản mới của app',
    msg: 'Tải lại để dùng bản mới. Số liệu đang nhập vẫn giữ nguyên.',
    action: { label: 'Tải lại', run },
  });
}

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  if (!import.meta.env.PROD) {
    const regs = await sw.getRegistrations().catch(() => []);
    await Promise.all(regs.map(r => r.unregister()));
    return;
  }
  let reg: ServiceWorkerRegistration;
  try {
    reg = await sw.register(new URL('sw.js', document.baseURI).href, { scope: './' });
  } catch (err) {
    console.warn('Không đăng ký được service worker (app vẫn chạy, nhưng chưa dùng được khi mất mạng):', err);
    return;
  }
  let accepted = false;
  let reloading = false;
  const notify = () => (window as unknown as { Notify?: NotifyApi }).Notify;
  const offer = (w: ServiceWorker | null) => {
    // lần cài đầu tiên (trang chưa do service worker nào điều khiển) không phải "bản mới"
    if (w && sw.controller) offerUpdate(w, notify(), () => { accepted = true; });
  };
  offer(reg.waiting);
  reg.addEventListener('updatefound', () => {
    const w = reg.installing;
    w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
  });
  sw.addEventListener('controllerchange', () => {
    if (!accepted || reloading) return;
    reloading = true;
    location.reload();
  });
  const check = () => { reg.update().then(() => offer(reg.waiting)).catch(() => { /* mất mạng: thử lại lần sau */ }); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  setInterval(check, CHECK_EVERY_MS);
}
