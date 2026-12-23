// Icon thay chữ viết tắt đầu mục (XX, LS, NB, DB, KT, HT, ĐC, BC, PL…) trên thanh bên và ở tiêu đề trang.
// Hạng mục thí nghiệm đánh số 1…13 giữ số như BBTN. Mã cổ điển (js/ui/*.js) vẫn ghi chữ viết tắt trong <span class="secno">;
// iconizeHeads() thay chữ đó bằng SVG tĩnh của cùng icon (dựng một lần, lưu đệm).
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import {
  Archive, AudioWaveform, CircuitBoard, BookOpenCheck, Box, Calculator, CircleHelp, ClipboardCheck, ClipboardList, Factory, FileCheck2, FileInput, GitCompareArrows,
  HardHat, History, QrCode, ScanQrCode, DatabaseBackup, LayoutGrid, Library, Network, Paperclip, Scale, Send, Smartphone, TrendingUp, TriangleAlert, UserCheck, UserCog, type LucideIcon,
} from 'lucide-react';

/** Mã trang → icon */
export const NAV_ICONS: Record<string, LucideIcon> = {
  home: LayoutGrid, factory: Factory, history: History, importReport: FileInput, db: Archive, general: ClipboardList, field: HardHat, model3d: Box,
  compare: GitCompareArrows, summary: ClipboardCheck, trend: TrendingUp, siteReport: FileCheck2, qltn: Send, oltcAppx: AudioWaveform, appendix: Paperclip,
  catalog: Network, abnormal: TriangleAlert, users: UserCog, criteria: Scale, kconf: Calculator, standards: Library, schematics: CircuitBoard, guidecfg: BookOpenCheck, help: CircleHelp,
  fieldSheet: Smartphone, fieldTrip: UserCheck, equipment: ScanQrCode, labels: QrCode, backup: DatabaseBackup,
};

/** Chữ viết tắt cũ ở tiêu đề trang (mã cổ điển) → mã trang */
export const ABBR_PAGE: Record<string, string> = {
  TN: 'home', XX: 'factory', LS: 'history', NB: 'importReport', DB: 'db', KT: 'general', HT: 'field', '3D': 'model3d', 'ĐC': 'compare',
  'Σ': 'summary', '↗': 'trend', BC: 'siteReport', QL: 'qltn', SO: 'oltcAppx', PL: 'appendix', '≡': 'catalog', BT: 'abnormal', ND: 'users', TC: 'criteria', K: 'kconf', TV: 'standards', MN: 'schematics', HD: 'guidecfg',
  PH: 'fieldSheet', GH: 'fieldTrip', HS: 'equipment', QR: 'labels', SL: 'backup',
};

/** Icon của mục trên thanh bên; hạng mục thí nghiệm (1…13, không có trong NAV_ICONS) và mục 11 SFRA (mở trang Phụ lục) giữ số */
export function navIcon(id: string, no: string): LucideIcon | undefined {
  if (id === 'appendix' && /^\d+$/.test(String(no).trim())) return undefined;
  return NAV_ICONS[id];
}

/** Icon ở ô tiêu đề trang React (thay <span className="secno">LS</span>) */
export function PageIcon({ page }: { page: string }) {
  const Icon = NAV_ICONS[page];
  return <span className="secno secno-ic" aria-hidden="true">{Icon ? <Icon /> : null}</span>;
}

const svgCache = new Map<string, string>();
function svgOf(page: string): string {
  const hit = svgCache.get(page);
  if (hit !== undefined) return hit;
  const Icon = NAV_ICONS[page];
  let html = '';
  if (Icon) {
    const div = document.createElement('div');
    const root = createRoot(div);
    flushSync(() => root.render(<Icon aria-hidden="true" />));
    html = div.innerHTML;
    root.unmount();
  }
  svgCache.set(page, html);
  return html;
}

/** Thay chữ viết tắt trong .secno của mã cổ điển bằng icon (giữ chữ cũ ở title để tra cứu) */
export function iconizeHeads(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('.secno:not([data-ic])').forEach(el => {
    const abbr = (el.textContent || '').trim();
    const page = ABBR_PAGE[abbr];
    if (!page) return;
    const svg = svgOf(page);
    if (!svg) return;
    el.dataset.ic = abbr;
    el.classList.add('secno-ic');
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = svg;
  });
}

/** Theo dõi trang được vẽ lại (innerHTML) để thay icon ngay */
export function watchHeads() {
  let queued = false;
  const run = () => { queued = false; iconizeHeads(document); };
  new MutationObserver(() => { if (!queued) { queued = true; queueMicrotask(run); } })
    .observe(document.body, { childList: true, subtree: true });
  run();
}
