import { navIcon } from './nav-icons';
import { Check, ChevronDown, ChevronsLeft, ChevronsRight, Database, FileSpreadsheet, FileText, FolderOpen, HelpCircle, Menu, Palette, Plus, Save } from 'lucide-react';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { THEMES, applyTheme, readTheme, type ThemeId } from './theme';

// Trạng thái giao diện theo từng máy (không phải dữ liệu biên bản) — localStorage có thể bị chặn nên luôn bọc try/catch
const LS_SIDEBAR = 'bbtn-ui.sidebar';
const LS_GROUPS = 'bbtn-ui.navGroups';
const SIDEBAR_MIN = 200;
const SIDEBAR_MAX = 360;
const SIDEBAR_DEFAULT = 272;

/** Một mục trên thanh bên — do js/ui/app.js (renderNav) phát qua sự kiện 'legacy:navigation' */
export interface NavItem {
  id: string;
  no: string;
  title: string;
  groupId: string;
  group: string;
  /** gợi ý trạng thái của bước luồng (vd "có XX", "3 không đạt") */
  groupHint?: string;
  groupTone?: '' | 'ok' | 'warn' | 'fail' | 'todo';
  collapsible: boolean;
  /** vùng của thanh bên: work (Công việc) · rec (Biên bản đang mở) · ref (Tra cứu & công cụ) */
  zone?: string;
  zoneLabel?: string;
  /** tóm tắt cạnh tiêu đề vùng (vd biên bản đang mở: loại · thiết bị · ngày · tình trạng lưu) */
  zoneHint?: string;
  status: string;
  flip: boolean;
  tip: string;
  workflow: string;
  workflowLabel: string;
  failCount: number;
  current: boolean;
}
interface Navigation { items: NavItem[]; progressHTML: string }
interface NavGroup { id: string; label: string; hint: string; tone: string; collapsible: boolean; items: NavItem[] }
interface NavZone { id: string; label: string; hint: string; groups: NavGroup[] }
interface SidebarState { collapsed: boolean; width: number }
interface MenuItem { label: string; hint?: string; act?: string; nav?: string; icon?: ReactNode; onSelect?: () => void; checked?: boolean }
type ButtonVariant = 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost';

function readJson<T extends object>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // trình duyệt chặn lưu trữ: giao diện vẫn chạy, chỉ không nhớ trạng thái
  }
}

const clampWidth = (width: number) => Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(width)));

function BrandMark() {
  return (
    <span className="brand-mark grid place-items-center" aria-hidden="true">
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true">
        <circle cx="9" cy="12" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
        <circle cx="15" cy="12" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    </span>
  );
}

// Menu điều hướng: mục nhóm theo item.groupId (app.js navItems). Nhóm collapsible đóng / mở được (nhớ lựa chọn); chưa chọn thì
// mở khi chứa mục đang xem; chuyển sang mục của nhóm đang đóng (vd nút Tiếp) thì tự mở để thấy mục đang xem.
function SidebarNavigation({ collapsed }: { collapsed: boolean }) {
  const [navigation, setNavigation] = useState<Navigation>({ items: [], progressHTML: '' });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => readJson<Record<string, boolean>>(LS_GROUPS, {}));

  useLayoutEffect(() => {
    const update = (event: Event) => setNavigation((event as CustomEvent<Navigation>).detail);
    window.addEventListener('legacy:navigation', update);
    return () => window.removeEventListener('legacy:navigation', update);
  }, []);

  const setGroup = (id: string, open: boolean) => setOpenGroups(prev => {
    if (prev[id] === open) return prev;
    const next = { ...prev, [id]: open };
    writeJson(LS_GROUPS, next);
    return next;
  });
  const currentItem = navigation.items.find(item => item.current);
  const currentKey = currentItem ? `${currentItem.groupId}:${currentItem.id}` : '';
  useLayoutEffect(() => {
    // mở trang nằm trong vùng Tra cứu đang thu gọn: mở vùng để thấy mục đang xem
    if (currentItem && currentItem.zone === 'ref' && openGroups['zone:ref'] === false) setGroup('zone:ref', true);
    if (currentItem && currentItem.collapsible && openGroups[currentItem.groupId] === false) setGroup(currentItem.groupId, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey]);

  const groups: NavGroup[] = [];
  const zones: NavZone[] = [];
  navigation.items.forEach(item => {
    const last = groups[groups.length - 1];
    if (last && last.id === item.groupId) { last.items.push(item); return; }
    const group = { id: item.groupId, label: item.group, hint: item.groupHint || '', tone: item.groupTone || '', collapsible: item.collapsible, items: [item] };
    groups.push(group);
    const zone = zones[zones.length - 1];
    const zid = item.zone || '';
    if (zone && zone.id === zid) zone.groups.push(group);
    else zones.push({ id: zid, label: item.zoneLabel || '', hint: item.zoneHint || '', groups: [group] });
  });

  const renderGroup = (group: NavGroup) => {
        const hasCurrent = group.items.some(item => item.current);
        const pref = openGroups[group.id];
        const open = !group.collapsible || collapsed || (pref === undefined ? hasCurrent : pref);
        const listId = `nav-group-${group.id}`;
        return (
          <Fragment key={group.id}>
            {group.label && (group.collapsible && !collapsed ? (
              <button type="button" className="nav-group nav-group-toggle" aria-expanded={open} aria-controls={listId}
                title={open ? 'Thu gọn' : 'Mở rộng'} onClick={() => setGroup(group.id, !open)}>
                <span>{group.label}</span>
                {group.hint && <span className={`nav-group-hint tone-${group.tone || 'none'}`}>{group.hint}</span>}
                <ChevronDown className={`nav-group-chevron${open ? ' open' : ''}`} aria-hidden="true" />
              </button>
            ) : (
              <div className="nav-group">
                <span>{group.label}</span>
                {group.hint && !collapsed && <span className={`nav-group-hint tone-${group.tone || 'none'}`}>{group.hint}</span>}
              </div>
            ))}
            <div id={listId} hidden={!open}>
              {group.items.map(item => { const Icon = navIcon(item.id, item.no); return (
                <button key={item.id} className={`nav-item${item.current ? ' active' : ''}${item.workflow === 'skip' ? ' skipped' : ''}`}
                  data-nav={item.id} type="button" aria-current={item.current ? 'page' : undefined}
                  title={collapsed ? `${Icon ? '' : `${item.no} · `}${item.title}${item.tip ? ` — ${item.tip}` : ''}` : undefined}>
                  <span className={`brk${item.status ? ` st-${item.status}` : ''}${item.flip ? ' flip' : ''}`} title={collapsed ? undefined : item.tip || undefined} aria-hidden="true" />
                  <span className={`nav-no${Icon ? ' nav-no-ic' : ''}`}>{Icon ? <Icon aria-hidden="true" /> : item.no}</span>
                  <span className="nav-t">
                    {item.title}
                    {item.failCount > 0 && <span className="cnt">{item.failCount} lỗi</span>}
                    {item.workflow && <span className={`nav-st st-${item.workflow}`}>{item.workflowLabel}</span>}
                  </span>
                  {item.tip && <span className="sr-only">{item.tip}</span>}
                </button>
              ); })}
            </div>
          </Fragment>
        );
  };

  // Vùng: tiêu đề vùng + các nhóm; thanh bên thu gọn chỉ còn vạch ngăn giữa các vùng.
  // Biên bản đang mở: tiến độ nhập + sơ đồ một sợi (thanh cái dọc, mỗi mục một máy cắt) — điểm nhấn duy nhất của thanh bên.
  // Tra cứu & công cụ: thu gọn được (mặc định đóng, tự mở khi đang xem một mục trong đó).
  return (
    <>
      {zones.map(zone => {
        const isRec = zone.id === 'rec';
        const foldable = zone.id === 'ref' && !collapsed;
        const zkey = `zone:${zone.id}`;
        const hasCurrent = zone.groups.some(g => g.items.some(item => item.current));
        const zpref = openGroups[zkey];
        const zopen = !foldable || (zpref === undefined ? hasCurrent : zpref);
        const bodyId = `nav-zone-${zone.id || 'z'}`;
        return (
          <section key={zone.id || 'z'} className="nav-zone" data-zone={zone.id || undefined} aria-label={zone.label || undefined}>
            {zone.label && (collapsed ? <hr className="nav-zone-sep" /> : foldable ? (
              <button type="button" className="nav-zone-head nav-zone-toggle" aria-expanded={zopen} aria-controls={bodyId} onClick={() => setGroup(zkey, !zopen)}>
                <span className="nav-zone-t">{zone.label}</span>
                <ChevronDown className={`nav-group-chevron${zopen ? ' open' : ''}`} aria-hidden="true" />
              </button>
            ) : (
              <div className="nav-zone-head">
                <span className="nav-zone-t">{zone.label}</span>
                {zone.hint && zone.id !== 'rec' && <span className="nav-zone-hint">{zone.hint}</span>}
              </div>
            ))}
            {isRec && navigation.progressHTML && !collapsed && <div className="sidebar-progress" dangerouslySetInnerHTML={{ __html: navigation.progressHTML }} />}
            <div id={bodyId} className={isRec && !collapsed ? 'sld' : undefined} hidden={!zopen}>
              {isRec && !collapsed && <span className="bus" aria-hidden="true" />}
              {zone.groups.map(renderGroup)}
            </div>
          </section>
        );
      })}
    </>
  );
}

// Nút có menu thả xuống; mục menu mang data-act / data-nav của mã cũ (app.js onClick bắt theo ủy quyền sự kiện)
function MenuButton({ label, icon, variant = 'outline', items, title, iconOnly = false }: { label: string; icon: ReactNode; variant?: ButtonVariant; items: MenuItem[]; title?: string; iconOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        rootRef.current?.querySelector<HTMLElement>('[aria-haspopup]')?.focus();
      }
    };
    document.addEventListener('pointerdown', onDoc);
    document.addEventListener('keydown', onKey);
    rootRef.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
    return () => {
      document.removeEventListener('pointerdown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const onMenuKey = (event: ReactKeyboardEvent) => {
    if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    if (!rootRef.current) return;
    const list = [...rootRef.current.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    const i = list.indexOf(document.activeElement as HTMLElement);
    list[(i + (event.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length]?.focus();
  };

  return (
    <div className="menu-root" ref={rootRef}>
      {iconOnly ? (
        <Button className="h-9 w-9 shrink-0 p-0" variant={variant} size="icon" type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} title={title}
          onClick={() => setOpen(v => !v)}>{icon}</Button>
      ) : (
        <Button variant={variant} size="sm" type="button" aria-haspopup="menu" aria-expanded={open} title={title} onClick={() => setOpen(v => !v)}>
          {icon}<span className="btn-label">{label}</span><ChevronDown className="menu-caret" aria-hidden="true" />
        </Button>
      )}
      {open && (
        <div className="menu-pop" role="menu" onKeyDown={onMenuKey}>
          {items.map(item => (
            <button key={item.label} type="button" role={item.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.checked}
              className="menu-item" data-act={item.act} data-nav={item.nav}
              onClick={() => { item.onSelect?.(); setTimeout(() => setOpen(false), 0); }}>
              {item.icon}
              <span>
                <span className="menu-item-label">{item.label}</span>
                {item.hint && <span className="menu-item-hint">{item.hint}</span>}
              </span>
              {item.checked && <Check className="menu-item-check" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Chọn bảng màu (src/theme.ts): Điện lực (mặc định) · Sứ · Nổi mềm
function ThemeMenu() {
  const [theme, setTheme] = useState<ThemeId>(() => readTheme());
  const pick = (id: ThemeId) => { applyTheme(id, true); setTheme(id); };
  return (
    <MenuButton label="Bảng màu giao diện" iconOnly variant="ghost" icon={<Palette />} title="Bảng màu giao diện" items={THEMES.map(t => ({
      label: t.label, hint: t.hint, checked: theme === t.id, onSelect: () => pick(t.id),
      icon: <span className="theme-swatch" aria-hidden="true" data-sv={`--sw-a:${t.swatch[0]};--sw-b:${t.swatch[1]}`} />,
    }))} />
  );
}

export function AppShell() {
  const [sidebar, setSidebar] = useState<SidebarState>(() => {
    const s = readJson<SidebarState>(LS_SIDEBAR, { collapsed: false, width: SIDEBAR_DEFAULT });
    return { collapsed: !!s.collapsed, width: clampWidth(Number(s.width) || SIDEBAR_DEFAULT) };
  });
  const drag = useRef<{ x: number; w: number } | null>(null);

  const update = useCallback((patch: Partial<SidebarState>) => setSidebar(prev => {
    const next = { ...prev, ...patch };
    writeJson(LS_SIDEBAR, next);
    return next;
  }), []);
  const toggleCollapsed = useCallback(() => setSidebar(prev => {
    const next = { ...prev, collapsed: !prev.collapsed };
    writeJson(LS_SIDEBAR, next);
    return next;
  }), []);

  // Ctrl+B (⌘B): thu gọn / mở sidebar trên máy tính
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'b') {
        if (!window.matchMedia('(min-width: 1024px)').matches) return;
        event.preventDefault();
        toggleCollapsed();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toggleCollapsed]);

  const onResizeDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (sidebar.collapsed) return;
    event.preventDefault();
    drag.current = { x: event.clientX, w: sidebar.width };
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.classList.add('is-resizing');
  };
  const onResizeMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    setSidebar(prev => ({ ...prev, width: clampWidth(d.w + event.clientX - d.x) }));
  };
  const onResizeUp = () => {
    if (!drag.current) return;
    drag.current = null;
    document.body.classList.remove('is-resizing');
    setSidebar(prev => { writeJson(LS_SIDEBAR, prev); return prev; });
  };
  const onResizeKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 40 : 16;
    if (event.key === 'ArrowLeft') { event.preventDefault(); update({ width: clampWidth(sidebar.width - step) }); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); update({ width: clampWidth(sidebar.width + step) }); }
    else if (event.key === 'Home') { event.preventDefault(); update({ width: SIDEBAR_DEFAULT }); }
  };

  const collapsed = sidebar.collapsed;
  return (
    <div className={`app-shell${collapsed ? ' sidebar-collapsed' : ''}`} style={{ '--sidebar-w-user': `${sidebar.width}px` } as CSSProperties}>
      <aside className="workspace-sidebar" id="nav" aria-label="Điều hướng biên bản">
        <div className="sidebar-brand">
          <BrandMark />
          <div className="sidebar-brand-text">
            <div className="brand-title">Site Test Report</div>
            <div className="brand-sub">Thí nghiệm hiện trường</div>
          </div>
          <button type="button" className="sidebar-collapse" onClick={toggleCollapsed} aria-pressed={collapsed}
            aria-label={collapsed ? 'Mở rộng thanh điều hướng (Ctrl+B)' : 'Thu gọn thanh điều hướng (Ctrl+B)'}
            title={collapsed ? 'Mở rộng (Ctrl+B)' : 'Thu gọn (Ctrl+B)'}>
            {collapsed ? <ChevronsRight aria-hidden="true" /> : <ChevronsLeft aria-hidden="true" />}
          </button>
        </div>
        <nav className="sidenav" aria-label="Các phần biên bản">
          <div id="navItems"><SidebarNavigation collapsed={collapsed} /></div>
        </nav>
        {!collapsed && (
          <div className="sidebar-resizer" role="separator" aria-orientation="vertical" tabIndex={0}
            aria-label="Đổi độ rộng thanh điều hướng (mũi tên trái / phải)" aria-valuemin={SIDEBAR_MIN} aria-valuemax={SIDEBAR_MAX} aria-valuenow={sidebar.width}
            onPointerDown={onResizeDown} onPointerMove={onResizeMove} onPointerUp={onResizeUp} onPointerCancel={onResizeUp}
            onKeyDown={onResizeKey} onDoubleClick={() => update({ width: SIDEBAR_DEFAULT })} />
        )}
      </aside>

      <button className="sidebar-backdrop" id="navBackdrop" type="button" aria-label="Đóng điều hướng" hidden />

      <div className="workspace-column">
        <header className="shell-header">
          {/* Một hàng: điều hướng · biên bản đang lập · thao tác · xuất · tài khoản · bảng màu · trợ giúp.
              Hẹp quá thì thao tác xuống hàng dưới (điện thoại: .header-break ép xuống hàng). */}
          <div className="header-bar">
            <Button id="navToggle" className="menu-toggle" variant="outline" size="icon" type="button" aria-label="Mở điều hướng" aria-expanded="false">
              <Menu />
            </Button>
            <div className="record" id="recordChip" aria-live="polite" aria-label="Biên bản đang lập" />
            <div className="actions" aria-label="Thao tác biên bản">
              <Button variant="outline" size="sm" data-act="new" title="Tạo biên bản mới (chọn loại thiết bị)">
                <Plus /><span className="btn-label">Mới</span>
              </Button>
              <MenuButton label="Mở" icon={<FolderOpen />} title="Mở biên bản đã lưu" items={[
                { label: 'Biên bản trong CSDL', hint: 'Danh sách biên bản đã lưu', nav: 'db', icon: <Database aria-hidden="true" /> },
                { label: 'File .json trên máy', hint: 'File đã lưu bằng “Lưu file .json”', act: 'open', icon: <FolderOpen aria-hidden="true" /> },
              ]} />
              <MenuButton label="Lưu" icon={<Save />} title="Lưu biên bản" items={[
                { label: 'Lưu lên CSDL', hint: 'Số liệu, đánh giá → xu hướng các lần sau', act: 'dbSave', icon: <Database aria-hidden="true" /> },
                { label: 'Lưu file .json', hint: 'Bản sao trên máy, mở lại khi không có mạng', act: 'save', icon: <Save aria-hidden="true" /> },
              ]} />
            </div>
            <div className="actions actions-export" aria-label="Xuất biên bản">
              <Button size="sm" data-act="docx" title="Điền dữ liệu vào template và tải BBTN (.docx)">
                <FileText /><span className="btn-label">Xuất BBTN</span>
              </Button>
              <MenuButton label="Xuất khác" iconOnly icon={<FileSpreadsheet />} variant="secondary" title="Các bản xuất khác" items={[
                { label: 'Bảng so sánh – đánh giá .xlsx', hint: 'Toàn bộ dòng đánh giá, giới hạn, căn cứ', act: 'xlsx', icon: <FileSpreadsheet aria-hidden="true" /> },
              ]} />
            </div>
            <span className="header-break" aria-hidden="true" />
            <div className="account" id="account" />
            <ThemeMenu />
            <Button className="h-9 w-9 shrink-0 p-0" variant="ghost" size="icon" data-act="help" aria-label="Hướng dẫn sử dụng" title="Hướng dẫn sử dụng (phím F1)">
              <HelpCircle />
            </Button>
          </div>
          <div className="netbar" id="netbar" aria-hidden="true" />
        </header>

        <div className="page-wrap">
          <main id="main" className="legacy-main" tabIndex={-1} />
        </div>
      </div>
    </div>
  );
}
