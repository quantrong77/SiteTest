// Bảng màu giao diện (docs/KE_HOACH_GIAO_DIEN_V2.md): "evn" (xanh điện lực + cam, mặc định) · "su" (Sứ — slate + coban).
// Lưu theo máy (không phải dữ liệu biên bản). Đặt data-theme trên <html> trước khi vẽ để không nháy màu.
export type ThemeId = 'evn' | 'su';
export const THEMES: { id: ThemeId; label: string; hint: string; swatch: [string, string] }[] = [
  { id: 'evn', label: 'Điện lực', hint: 'Xanh điện lực, nút chính màu cam', swatch: ['#0b3c7a', '#f29200'] },
  { id: 'su', label: 'Sứ', hint: 'Nền sáng, xám đá, điểm nhấn coban', swatch: ['#1b2330', '#3b5bdb'] },
];
const KEY = 'bbtn-ui.theme';
// màu thanh trình duyệt trên điện thoại theo bảng màu (index.html đặt sẵn giá trị của "evn")
const BAR: Record<ThemeId, string> = { evn: '#0b3c7a', su: '#f5f6f8' };

export function readTheme(): ThemeId {
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'su' ? 'su' : 'evn';
  } catch {
    return 'evn';
  }
}

export function applyTheme(id: ThemeId, remember = false) {
  const root = document.documentElement;
  if (id === 'evn') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', id);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[id]);
  if (remember) {
    try { window.localStorage.setItem(KEY, id); } catch { /* trình duyệt chặn lưu trữ: chỉ đổi cho lần mở này */ }
  }
  window.dispatchEvent(new CustomEvent('ui:theme', { detail: id }));
}
