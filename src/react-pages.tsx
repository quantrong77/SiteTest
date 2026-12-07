// Cầu nối: mã cổ điển (js/ui/app.js, vẽ trang bằng chuỗi HTML) nhúng trang React viết mới (C105, chuyển dần sang React + TS).
// app.js vẽ một khung trống rồi gọi window.ReactPages.mount(tên trang, khung, props). Mỗi lần vẽ lại trang, khung cũ bị
// thay bằng innerHTML → gốc React của khung đã rời trang được gỡ ở lần mount kế tiếp.
// Nút trong trang React dùng data-nav / data-act như mã cũ: app.js bắt theo ủy quyền sự kiện trên document.
import { createRoot, type Root } from 'react-dom/client';
import type { ComponentType } from 'react';
import { HistoryPage, type HistoryPageProps } from './pages/history-page';
import { ComparePage, type ComparePageProps } from './pages/compare-page';
import { SiteReportPage, type SiteReportPageProps } from './pages/site-report-page';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPage = ComponentType<any>;

export interface ReactPagesApi {
  mount(name: 'history', el: Element | null, props: HistoryPageProps): boolean;
  mount(name: 'compare', el: Element | null, props: ComparePageProps): boolean;
  mount(name: 'siteReport', el: Element | null, props: SiteReportPageProps): boolean;
  mount(name: string, el: Element | null, props: object): boolean;
  names(): string[];
}

const PAGES: Record<string, AnyPage> = {
  history: HistoryPage,
  compare: ComparePage,
  siteReport: SiteReportPage,
};

const roots = new Map<Element, Root>();

function sweep() {
  roots.forEach((root, el) => {
    if (!el.isConnected) { root.unmount(); roots.delete(el); }
  });
}

export const ReactPages: ReactPagesApi = {
  mount(name: string, el: Element | null, props: object) {
    sweep();
    const Page = PAGES[name];
    if (!Page || !el) return false;
    let root = roots.get(el);
    if (!root) { root = createRoot(el); roots.set(el, root); }
    root.render(<Page {...props} />);
    return true;
  },
  names: () => Object.keys(PAGES),
};
