import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { AppShell } from './app-shell';
import { ReactPages } from './react-pages';
import { watchHeads } from './nav-icons';
import './index.css';

const legacyScripts = [
  'js/vendor/jszip.min.js',
  'js/vendor/xlsx.full.min.js',
  'js/vendor/supabase.js',
  'js/config.js',
  'js/embedded.js',
  'js/domain/common.js',
  'js/domain/qd1901.js',
  'js/domain/criteria.js',
  'js/domain/maker-criteria.js',
  'js/domain/test-items.js',
  'js/domain/trend-inline.js',
  'js/domain/trend-forecast.js',
  'js/domain/readiness.js',
  'js/domain/finding-kind.js',
  'js/domain/compare.js',
  'js/domain/site-report.js',
  'js/domain/bushing-hitachi.js',
  'js/domain/bushing-k.js',
  'js/domain/equipment-types.js',
  'js/domain/report.js',
  'js/domain/records.js',
  'js/domain/factory-tree.js',
  'js/domain/equipment-specs.js',
  'js/domain/oltc-wave.js',
  'js/domain/edit-history.js',
  'js/domain/appendix.js',
  'js/domain/dfr.js',
  'js/domain/dfr-winding.js',
  'js/domain/vn-number.js',
  'js/domain/field-entry.js',
  'js/domain/library.js',
  'js/domain/catalog-tree.js',
  'js/domain/blocks/ct-core.js',
  'js/domain/blocks/report-blocks.js',
  'js/domain/types/mba/factory.js',
  'js/domain/types/mba/schema.js',
  'js/domain/types/mba/model3d-map.js',
  'js/domain/types/mba/tap-range.js',
  'js/domain/types/mba/evaluate.js',
  'js/domain/types/mba/to-rows.js',
  'js/domain/types/mba/phase-fill.js',
  'js/domain/types/mba/bct-appendix.js',
  'js/domain/types/mba/report.js',
  'js/domain/types/mba/qltn.js',
  'js/domain/types/mba/import-2293.js',
  'js/domain/types/mba/import-ir-xlsx.js',
  'js/domain/types/mba/import-sc-xlsx.js',
  'js/domain/types/mba/doble-map.js',
  'js/domain/types/mba/nameplate.js',
  'js/domain/types/mba/import-report.js',
  'js/domain/types/mba/import-report-pdf.js',
  'js/domain/types/mba/guide.js',
  'js/domain/types/mba/index.js',
  // Biến dòng điện (C107 GĐ 1): đang phát triển (preview) — trang chính chưa mở ô TI
  'js/domain/types/ti/schema.js',
  'js/domain/types/ti/evaluate.js',
  'js/domain/types/ti/to-rows.js',
  'js/domain/types/ti/report.js',
  'js/domain/types/ti/import-report.js',
  'js/domain/types/ti/import-cpc.js',
  'js/domain/types/ti/import-mrct.js',
  'js/domain/types/ti/qltn.js',
  'js/domain/types/ti/index.js',
  // Biến điện áp kiểu tụ (C107 GĐ 2)
  'js/domain/types/tu/schema.js',
  'js/domain/types/tu/evaluate.js',
  'js/domain/types/tu/to-rows.js',
  'js/domain/types/tu/report.js',
  'js/domain/types/tu/import-report.js',
  'js/domain/types/tu/import-m4000.js',
  'js/domain/types/tu/qltn.js',
  'js/domain/types/tu/index.js',
  // Kháng điện dầu (C107 GĐ 3)
  'js/domain/types/kh/schema.js',
  'js/domain/types/kh/evaluate.js',
  'js/domain/types/kh/to-rows.js',
  'js/domain/types/kh/report.js',
  'js/domain/types/kh/import-report.js',
  'js/domain/types/kh/qltn.js',
  'js/domain/types/kh/index.js',
  'js/domain/types/mc/schema.js',
  'js/domain/types/mc/evaluate.js',
  'js/domain/types/mc/to-rows.js',
  'js/domain/types/mc/report.js',
  'js/domain/types/mc/import-report.js',
  'js/domain/types/mc/import-tm1800.js',
  'js/domain/types/mc/qltn.js',
  'js/domain/types/mc/index.js',
  'js/data/local-store.js',
  'js/data/docx.js',
  'js/data/bct-docx.js',
  'js/data/file-store.js',
  'js/data/ocr.js',
  'js/data/pdf-text.js',
  'js/data/db.js',
  'js/data/bushing-k-repo.js',
  'js/data/criteria-repo.js',
  'js/data/maker-criteria-repo.js',
  'js/data/instruments/cpc100.js',
  'js/data/instruments/tm1800.js',
  'js/data/instruments/wa2293.js',
  'js/data/instruments/mrct.js',
  'js/data/instruments/doble-m4000.js',
  'js/data/instruments/dirana.js',
  'js/data/instruments/dirana-xlsx.js',
  'js/data/instruments/ir-xlsx.js',
  'js/ui/dialog.js',
  'js/ui/workflow.js',
  'js/ui/flow.js',
  'js/ui/auth-ui.js',
  'js/ui/users-ui.js',
  'js/ui/db-ui.js',
  'js/ui/factory-ui.js',
  'js/ui/setup-ui.js',
  'js/ui/catalog-ui.js',
  'js/ui/kconf-ui.js',
  'js/ui/criteria-ui.js',
  'js/ui/standards-ui.js',
  'js/ui/appendix-ui.js',
  'js/ui/pdf-appendix-ui.js',
  'js/ui/import-report-ui.js',
  'js/ui/qltn-ui.js',
  'js/ui/types/mba/cpc-dialog.js',
  'js/ui/types/mba/mrct-dialog.js',
  'js/ui/types/mba/doble-dialog.js',
  'js/ui/types/mba/oltc-chart.js',
  'js/ui/types/mba/dfr-chart.js',
  'js/ui/types/mba/moist-dfr-ui.js',
  'js/ui/types/mba/wa2293-dialog.js',
  'js/ui/types/mba/nameplate-dialog.js',
  'js/ui/types/mba/ui.js',
  'js/ui/types/ti/cpc-dialog.js',
  'js/ui/types/ti/mrct-dialog.js',
  'js/ui/types/ti/ui.js',
  'js/ui/types/tu/ui.js',
  'js/ui/types/kh/ui.js',
  'js/ui/types/mc/tm1800-dialog.js',
  'js/ui/types/tu/m4000-dialog.js',
  'js/ui/types/mc/ui.js',
  'js/ui/types/mba/model3d-ui.js',
  'js/ui/voice-input.js',
  'js/ui/field-ui.js',
  'js/ui/trend-inline-ui.js',
  'js/ui/help-ui.js',
  'js/ui/back-to-top.js',
  'js/ui/mobile-ui.js',
  'js/ui/tips-ui.js',
  'js/ui/guide-ui.js',
  'js/ui/home-ui.js',
  'js/ui/react-bridge.js',
  'js/ui/app.js',
];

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
});
backdrop?.addEventListener('click', closeNav);
document.addEventListener('click', event => {
  if ((event.target as Element | null)?.closest?.('[data-nav]')) closeNav();
});
window.addEventListener('resize', () => {
  if (window.matchMedia('(min-width: 1024px)').matches) closeNav();
});

const scriptBase = import.meta.env.BASE_URL;
const optionalScripts = new Set(['js/config.js', 'js/embedded.js']);
await Promise.all(legacyScripts.map(path => new Promise<void>(resolve => {
  const script = document.createElement('script');
  script.async = false;
  // ?v=mã bản build: mỗi lần triển khai là URL mới → trình duyệt không dùng script cũ trong cache
  script.src = new URL(`${scriptBase}${path}?v=${__BUILD_ID__}`, document.baseURI).href;
  script.onload = () => resolve();
  script.onerror = () => {
    if (!optionalScripts.has(path)) console.warn(`Không nạp được script: ${path}`);
    resolve();
  };
  document.body.append(script);
})));
