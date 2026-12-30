"""Ảnh mốc giao diện để refactor CSS / đóng gói mà không làm giao diện đổi ngoài ý muốn (docs/KE_HOACH_PRODUCTION.md, GĐ 0).

Chụp các màn chính ở 3 cỡ màn hình bằng Playwright cho Python, rồi so điểm ảnh giữa hai lần chụp.

    python tools/visual_baseline.py capture [THƯ_MỤC] [--url http://127.0.0.1:5173/] [--only mba,catalog]
    python tools/visual_baseline.py compare THƯ_MỤC_CŨ THƯ_MỤC_MỚI [--diff THƯ_MỤC_ẢNH_KHÁC] [--max 0.1]

capture: không có --url thì tự chạy vite ở một cổng trống trong thư mục repo và tắt khi xong. Mặc định lưu vào
tmp/visual/<mã commit>/ (tmp/ không đưa lên git). Repo công khai nên ảnh chỉ chứa số liệu giả:
- chặn js/embedded.js và js/config.js (template, Test report xuất xưởng, khóa Supabase của máy này);
- chặn mọi yêu cầu ra ngoài máy (phông Be Vietnam Pro đã tự lưu trữ trong css/fonts);
- CSDL giả lập trong trình duyệt bằng tên trạm, số chế tạo giả; không đăng nhập CSDL thật.
Đồng hồ cố định, tắt hiệu ứng chuyển động, localStorage trống → hai lần chụp cùng mã cho ảnh giống nhau.

compare: báo % điểm ảnh khác (bỏ qua chênh màu nhỏ do khử răng cưa) cho từng màn; màn đổi kích thước báo riêng.
Mã thoát 1 nếu có màn khác quá --max % (mặc định 0,1 %) hoặc thiếu ảnh.

Cần: pip install playwright pillow && playwright install chromium; npm ci (để có vite).
"""
import argparse
import datetime as dt
import os
import pathlib
import re
import socket
import subprocess
import sys
import time
import urllib.request

sys.stdout.reconfigure(encoding='utf-8')
APP = pathlib.Path(__file__).resolve().parents[1]

VIEWPORTS = {'1440': (1440, 900), '1024': (1024, 768), '390': (390, 844)}
FIXED_NOW = dt.datetime(2026, 1, 15, 9, 0, 0)
BLOCKED_LOCAL = re.compile(r'/js/(embedded|config)\.js(\?|$)')
ALLOWED_HOSTS = ('127.0.0.1', 'localhost')  # phông đã tự lưu trữ (css/fonts) — không cho phép máy chủ ngoài nào

# Số liệu giả cho MBA để bảng có ô đạt / không đạt (không phải số liệu thật)
MBA_FAKE = {
    'meta.project': 'Dự án kiểm thử', 'meta.site': 'TBA Thử Nghiệm', 'meta.serial': 'FAKE-0001', 'meta.date': '15/01/2026',
    'meta.ambT': '30', 'meta.hum': '70',
}

# Danh mục giả (giống test/catalog-*.test.js): trạm, ngăn, thiết bị, thiết bị phụ thuộc
CATALOG_STUB = """() => {
  Object.defineProperty(DB, 'user', { get: () => ({ id: 'u-fake', email: 'fake@example.test' }), configurable: true });
  Object.defineProperty(DB, 'role', { get: () => 'admin', configurable: true });
  const now = x => Promise.resolve(x);
  DB.listSubstations = () => now([{ id: 's1', name: 'TBA 500kV Thử Nghiệm', code: 'TN5', n_bays: 2 }, { id: 's2', name: 'TBA 220kV Đồng Giả', n_bays: 1 }]);
  DB.listBays = () => now([{ id: 'b1', substation_id: 's1', code: 'AT1', n_equipment: 2 }, { id: 'b2', substation_id: 's1', code: 'KH505', n_equipment: 1 },
    { id: 'b3', substation_id: 's2', code: '271', n_equipment: 2 }]);
  DB.listEquipment = () => now([
    { id: 'e1', bay_id: 'b1', substation_id: 's1', class_code: 'MBA', serial_no: 'FAKE-001', manufacturer: 'Hãng Giả', n_sessions: 3 },
    { id: 'e1s', bay_id: 'b1', substation_id: 's1', parent_id: 'e1', class_code: 'SU', serial_no: 'SU-FAKE', n_sessions: 0 },
    { id: 'e2', bay_id: 'b2', substation_id: 's1', class_code: 'KH', serial_no: 'FAKE-KH', n_sessions: 1 },
    { id: 'e3', bay_id: 'b3', substation_id: 's2', class_code: 'MC', serial_no: 'FAKE-MC', n_sessions: 0 },
    { id: 'e4', bay_id: 'b3', substation_id: 's2', class_code: 'TI', serial_no: 'FAKE-TI', n_sessions: 2 }]);
  DB.listClasses = () => now([{ code: 'MBA', name_vi: 'Máy biến áp' }, { code: 'KH', name_vi: 'Kháng điện' }, { code: 'MC', name_vi: 'Máy cắt' },
    { code: 'TI', name_vi: 'Biến dòng điện' }, { code: 'TU', name_vi: 'Biến điện áp' }, { code: 'SU', name_vi: 'Sứ xuyên', is_component: true }]);
  DB.listGroups = () => now([]);
  if (window.Catalog && Catalog.reset) Catalog.reset();
}"""

# CSDL giả cho trang Biên bản đã lưu, Xu hướng, Người dùng (đăng nhập giả quyền Quản trị; số liệu giả)
DB_STUB = """() => {
  (""" + CATALOG_STUB + """)();
  const now = x => Promise.resolve(x);
  DB.listEquipment = () => now([{ id: 'e1', serial_no: 'FAKE-001', class_code: 'MBA', name: 'MBA giả', bay_code: 'AT1', substation_name: 'TBA 500kV Thử Nghiệm' },
    { id: 'e1s', parent_id: 'e1', serial_no: 'SU-FAKE', class_code: 'SU', bay_code: 'AT1', substation_name: 'TBA 500kV Thử Nghiệm' }]);
  DB.listSessions = () => now([
    { id: 'x1', test_date: '2025-06-10', kind: 'PERIODIC', serial_no: 'FAKE-001', equipment_id: 'e1', equipment_name: 'MBA giả', bay_code: 'AT1', substation_name: 'TBA 500kV Thử Nghiệm', status: 'final', n_values: 412, n_fail: 2, source: 'field', has_form: true },
    { id: 'x2', test_date: '2023-05-02', kind: 'SAT', serial_no: 'FAKE-001', equipment_id: 'e1', status: 'draft', n_values: 380, n_fail: 0, source: 'manual', has_form: false },
    { id: 'x3', test_date: '2022-11-20', kind: 'FAT', serial_no: 'FAKE-001', equipment_id: 'e1', status: 'final', n_values: 120, n_fail: 0, source: 'factory_import', has_form: false }]);
  DB.listUsers = () => now([
    { id: 'u1', email: 'admin@example.test', full_name: 'Quản trị giả', role: 'admin', created_at: '2025-01-02T03:04:05Z' },
    { id: 'u2', email: 'editor@example.test', full_name: 'Người nhập giả', role: 'editor', created_at: '2025-02-02T03:04:05Z' },
    { id: 'u3', email: 'new@example.test', full_name: 'Chờ duyệt giả', role: 'none', created_at: '2025-03-02T03:04:05Z' }]);
  const rows = [];
  const base = { A: 152.1, B: 153.0, C: 154.2 }, dates = [['2019-03-01', 'FAT'], ['2020-01-15', 'SAT'], ['2022-04-10', 'PERIODIC'], ['2024-05-20', 'PERIODIC']];
  ['A', 'B', 'C'].forEach((ph, k) => dates.forEach(([d, kind], i) => { const v = base[ph] * (1 + i * 0.004 + k * 0.001);
    rows.push({ item: 'DCR', param: 'R', config: 'HV', tap: '1', serial_no: 'FAKE-001', phase: ph, test_date: d, kind, value: v, value_cmp: v, unit: 'mΩ',
      temp_c: 75, base_value: base[ph], base_date: '2019-03-01', change_pct: i * 0.4, cmp_basis: '75C', session_id: 's' + i }); }));
  [[ '2019-03-01', 'FAT', 9800 ], [ '2020-01-15', 'SAT', 9100 ], [ '2021-06-01', 'AFTER_REPAIR', 8800 ], [ '2023-04-11', 'PERIODIC', 8300 ], [ '2025-06-10', 'PERIODIC', 7900 ]].forEach(([d, kind, v], i) =>
    rows.push({ item: 'IR', param: 'R60', config: 'HV-LV+E', tap: '', serial_no: 'FAKE-001', phase: '', test_date: d, kind, value: v, value_cmp: v, unit: 'MΩ', temp_c: 20,
      base_value: 8800, base_date: '2021-06-01', baseline_reset: d === '2021-06-01', change_pct: (v / 8800 - 1) * 100, cmp_basis: '20C', session_id: 'i' + i }));
  DB.trend = () => now(rows);
}"""


def trend(series):
    def prep(pg):
        pg.evaluate(DB_STUB)
        go(pg, 'trend')
        pg.wait_for_selector('#trCharts svg', timeout=10000)
        pg.evaluate("k => { TrendUI._state.picked = []; TrendUI.pick(k); }", series)
        pg.wait_for_selector('#trCharts svg', timeout=10000)
        pg.wait_for_timeout(300)
    return prep


def db_list(pg):
    pg.evaluate(DB_STUB)
    go(pg, 'db')
    pg.wait_for_selector('[data-act="dbOpen"]', timeout=10000)
    pg.wait_for_timeout(300)


def users(pg):
    pg.evaluate(DB_STUB)
    go(pg, 'users')
    pg.wait_for_selector('.usr-table', timeout=10000)
    pg.wait_for_timeout(300)


FREEZE_CSS = """*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }
html, body { scroll-behavior: auto !important; overflow-anchor: none !important; }
.toasts { display: none !important; }"""


def free_port():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]


def start_vite():
    port = free_port()
    cmd = f'npx vite --port {port} --host 127.0.0.1 --strictPort'
    proc = subprocess.Popen(cmd, cwd=APP, shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                            creationflags=getattr(subprocess, 'CREATE_NEW_PROCESS_GROUP', 0))
    url = f'http://127.0.0.1:{port}/'
    for _ in range(120):
        try:
            urllib.request.urlopen(url, timeout=1)
            return proc, url
        except OSError:
            time.sleep(0.5)
    stop_vite(proc)
    sys.exit('Không chạy được vite (đã chạy npm ci chưa?)')


def stop_vite(proc):
    if os.name == 'nt':
        subprocess.run(f'taskkill /PID {proc.pid} /T /F', shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        proc.terminate()


def git_sha():
    try:
        return subprocess.check_output(['git', 'rev-parse', '--short', 'HEAD'], cwd=APP, text=True).strip()
    except (OSError, subprocess.CalledProcessError):
        return 'nogit'


# ---------------------------------------------------------------- màn cần chụp
# (tên, hàm chuẩn bị). Mỗi màn chụp từ trạng thái mới (localStorage trống) để không phụ thuộc màn trước.
def go(pg, page_id):
    pg.evaluate('id => App.go(id)', page_id)
    pg.wait_for_timeout(250)


def new_record(pg, code, fake=None):
    go(pg, 'home')
    pg.click(f'[data-newtype="{code}"]')
    pg.wait_for_function("code => App.type && App.type.code === code", arg=code, timeout=15000)
    pg.wait_for_timeout(300)
    if fake:
        pg.evaluate('v => { Object.assign(App.state.v, v); App.rebuild(false); }', fake)
        pg.wait_for_timeout(200)


def first_section(pg):
    """Mục thí nghiệm đầu tiên của loại thiết bị (nút số trên thanh bên)."""
    return pg.evaluate("""() => { const s = App.schema && App.schema.sections || [];
      const x = s.find(x => !/^(meta|visual)$/.test(x.id)) || s[0]; return x && x.id; }""")


def type_screens(code, pages, fake=None, with_section=True):
    out = []
    for p in pages:
        def prep(pg, p=p):
            new_record(pg, code, fake)
            go(pg, p)
        out.append((f'{code.lower()}-{p}', prep))
    if with_section:
        def prep_sec(pg):
            new_record(pg, code, fake)
            sec = first_section(pg)
            if sec:
                go(pg, sec)
        out.append((f'{code.lower()}-section', prep_sec))
    return out


def catalog(pg):
    pg.evaluate(CATALOG_STUB)
    go(pg, 'catalog')
    pg.wait_for_selector('.cat-tree', timeout=10000)
    pg.wait_for_timeout(300)


def catalog_selected(pg):
    catalog(pg)
    pg.locator('.cat-node-lbl', has_text='AT1').first.click()
    pg.wait_for_timeout(300)


def help_dialog(pg):
    go(pg, 'home')
    pg.keyboard.press('F1')
    pg.wait_for_timeout(600)
    return 'viewport'  # trang Hướng dẫn dài hàng chục nghìn px và đổi theo tài liệu: chỉ chụp phần đầu


def nav_open_mobile(pg):
    go(pg, 'home')
    if not pg.locator('#navToggle').is_visible():
        return 'skip'  # màn rộng: thanh bên luôn hiện, đã có trong ảnh các màn khác
    pg.click('#navToggle')
    pg.wait_for_timeout(300)
    return 'viewport'


def view_screen(page, screen, view):
    """Kiểu hiển thị tùy chọn (js/ui/view-prefs.js) với vài số liệu giả để có đủ trạng thái."""
    def prep(pg):
        new_record(pg, 'MBA', MBA_FAKE)
        pg.evaluate("""([s, v]) => { FieldEntry.cells(App.schema, 'dcr').forEach(c => { App.state.v[c.key] = c.kind === 'field' ? '30' : c.row === 3 && c.col > 4 ? '215' : c.row === 5 ? '2l0' : '200'; });
          App.rebuild(false); ViewPrefs.set(s, v); }""", [screen, view])
        if page == 'field':
            pg.evaluate("() => { FieldUI.open('dcr'); FieldUI.go(20); }")
        else:
            go(pg, page)
    return prep


SCREENS = (
    [('home', lambda pg: go(pg, 'home')), ('catalog', catalog), ('catalog-selected', catalog_selected)]
    + type_screens('MBA', ['general', 'field', 'compare', 'summary', 'trend', 'siteReport'], MBA_FAKE)
    + [(f'kieu-{v}', view_screen(p, s, v)) for p, s, v in (('field', 'field', 'pad'), ('field', 'field', 'row'), ('dcr', 'grid', 'compact'),
                                                           ('dcr', 'grid', 'inline'), ('summary', 'summary', 'list'), ('summary', 'summary', 'page'))]
    + type_screens('TI', ['general'])
    + type_screens('TU', ['general'])
    + type_screens('KH', ['general'])
    + type_screens('MC', ['general'])
    + [('criteria', lambda pg: go(pg, 'criteria')), ('kconf', lambda pg: go(pg, 'kconf')),
       ('standards', lambda pg: go(pg, 'standards')), ('guidecfg', lambda pg: go(pg, 'guidecfg')),
       ('db', lambda pg: go(pg, 'db')), ('help', help_dialog), ('nav-mobile', nav_open_mobile),
       ('db-list', db_list), ('trend-3ph', trend('DCR|R|HV|1')), ('trend-1', trend('IR|R60|HV-LV+E|')), ('users', users)]
)


def settle(pg):
    """Về đầu trang và chờ thanh trên (điện thoại: ẩn khi cuộn xuống, hiện lại khi về đầu) đứng yên ở vị trí cuối."""
    # thanh trên hiện lại làm trang cuộn bù vài px → cuộn về 0 lặp lại tới khi đứng yên
    for _ in range(10):
        pg.evaluate('() => window.scrollTo(0, 0)')
        pg.wait_for_timeout(120)
        if pg.evaluate('() => window.scrollY') == 0:
            break
    pg.wait_for_function("""() => window.scrollY === 0 && !document.querySelector('.shell-header.hdr-hidden')""", timeout=5000)
    pg.evaluate("""() => new Promise(done => { let last = '', same = 0;
      const tick = () => { const h = document.querySelector('.shell-header'), b = document.querySelector('.mnav, .mobile-nav, nav[aria-label]');
        const k = [h, b].map(e => e ? JSON.stringify(e.getBoundingClientRect()) : '').join('|');
        same = k === last ? same + 1 : 0; last = k;
        if (same >= 5) done(); else requestAnimationFrame(tick); };
      requestAnimationFrame(tick); setTimeout(done, 2000); })""")
    pg.wait_for_timeout(150)


def route(r):
    u = r.request.url
    host = re.sub(r'^\w+://([^/:]+).*$', r'\1', u)
    if host not in ALLOWED_HOSTS or BLOCKED_LOCAL.search(u):
        return r.abort()
    return r.continue_()


def capture(args):
    from playwright.sync_api import sync_playwright
    out = pathlib.Path(args.out or APP / 'tmp' / 'visual' / git_sha())
    out.mkdir(parents=True, exist_ok=True)
    only = set(filter(None, (args.only or '').split(',')))
    proc, url = (None, args.url) if args.url else start_vite()
    problems = []
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            viewports = VIEWPORTS if not args.widths else {w: (int(w), 900) for w in args.widths.split(',')}
            for vw, (w, h) in viewports.items():
                ctx = b.new_context(viewport={'width': w, 'height': h}, locale='vi-VN', timezone_id='Asia/Ho_Chi_Minh',
                                    device_scale_factor=1, reduced_motion='reduce')
                ctx.route('**/*', route)
                # localStorage trống trước khi script của app chạy (app tự lưu lại khi rời trang nên không xóa sau được)
                ctx.add_init_script('try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}')
                if args.theme:  # bảng màu (src/theme.ts) — đặt sau khi xóa để app đọc được lúc khởi động
                    ctx.add_init_script("try { localStorage.setItem('bbtn-ui.theme', %r); } catch (e) {}" % args.theme)
                # vi phạm CSP (khi chạy trên máy chủ có public/_headers, vd. wrangler dev): kể cả chế độ Report-Only
                ctx.add_init_script("window.__csp = []; document.addEventListener('securitypolicyviolation', "
                                    "e => window.__csp.push(e.effectiveDirective + ' ← ' + (e.blockedURI || 'inline')))")
                for name, prep in SCREENS:
                    if only and not any(name.startswith(o) for o in only):
                        continue
                    pg = ctx.new_page()
                    errs = []
                    pg.on('pageerror', lambda e, errs=errs: errs.append(str(e)))
                    pg.clock.set_fixed_time(FIXED_NOW)
                    pg.goto(url)
                    pg.wait_for_function('() => window.App && App.state && document.querySelector("#main, main")', timeout=30000)
                    pg.add_style_tag(content=FREEZE_CSS)
                    pg.evaluate('() => document.fonts && document.fonts.ready')
                    pg.wait_for_timeout(400)
                    try:
                        mode = prep(pg)
                        if mode == 'skip':
                            pg.close()
                            continue
                        settle(pg)
                        pg.screenshot(path=str(out / f'{vw}-{name}.png'), full_page=mode != 'viewport')
                        errs += [f'CSP: {v}' for v in pg.evaluate('() => window.__csp || []')]
                        # lỗi trang đã được bắt (khung báo lỗi thay trang, js/ui/states.js) — vẫn tính là vấn đề
                        errs += [f'States: {e}' for e in pg.evaluate("() => (window.States ? States.errors : []).map(e => e.where + ': ' + e.msg)")]
                        print(f'  {vw}-{name}' + (f'  ⚠ lỗi trang: {errs[0][:120]}' if errs else ''))
                        if errs:
                            problems.append(f'{vw}-{name}: {errs[0][:200]}')
                    except Exception as e:  # màn không mở được: ghi lại, chụp tiếp màn khác
                        problems.append(f'{vw}-{name}: {str(e).splitlines()[0][:200]}')
                        print(f'  {vw}-{name}  ✖ {str(e).splitlines()[0][:120]}')
                    pg.close()
                ctx.close()
            b.close()
    finally:
        if proc:
            stop_vite(proc)
    print(f'Đã lưu ảnh vào {out}')
    if problems:
        print('Có vấn đề:\n  ' + '\n  '.join(problems))
    return 1 if problems else 0


def compare(args):
    from PIL import Image, ImageChops
    a, b = pathlib.Path(args.old), pathlib.Path(args.new)
    diff_dir = pathlib.Path(args.diff) if args.diff else None
    if diff_dir:
        diff_dir.mkdir(parents=True, exist_ok=True)
    names = sorted({f.name for f in a.glob('*.png')} | {f.name for f in b.glob('*.png')})
    bad = 0
    for n in names:
        fa, fb = a / n, b / n
        if not fa.exists() or not fb.exists():
            print(f'  {n:40s} thiếu ở {"cũ" if not fa.exists() else "mới"}')
            bad += 1
            continue
        ia, ib = Image.open(fa).convert('RGB'), Image.open(fb).convert('RGB')
        if ia.size != ib.size:
            print(f'  {n:40s} đổi kích thước {ia.size[0]}×{ia.size[1]} → {ib.size[0]}×{ib.size[1]}')
            bad += 1
            if diff_dir:
                w, h = max(ia.width, ib.width), max(ia.height, ib.height)
                pa, pb = Image.new('RGB', (w, h), 'white'), Image.new('RGB', (w, h), 'white')
                pa.paste(ia), pb.paste(ib)
                ia, ib = pa, pb
            else:
                continue
        d = ImageChops.difference(ia, ib).convert('L').point(lambda v: 255 if v > args.tol else 0)
        changed = sum(d.histogram()[255:])
        pct = 100 * changed / (d.width * d.height)
        mark = '' if pct <= args.max else '  ← khác'
        if pct > args.max and ia.size == ib.size:
            bad += 1
        print(f'  {n:40s} {pct:7.3f} %{mark}')
        if diff_dir and changed:
            red = Image.new('RGB', ib.size, (220, 30, 30))
            Image.composite(red, ib.point(lambda v: 150 + v * 105 // 255), d).save(diff_dir / n)
    print(f'{len(names)} màn, {bad} màn khác hoặc thiếu (ngưỡng {args.max} %)')
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest='cmd', required=True)
    c = sub.add_parser('capture')
    c.add_argument('out', nargs='?')
    c.add_argument('--url')
    c.add_argument('--widths', help='chụp ở các độ rộng khác (px, phân cách bằng dấu phẩy), vd: 640,720,1010 — khi sửa mốc @media')
    c.add_argument('--theme', help='bảng màu giao diện: evn (mặc định) hoặc su')
    c.add_argument('--only', help='chỉ chụp các màn có tên bắt đầu bằng (phân cách bằng dấu phẩy), vd: mba,catalog')
    k = sub.add_parser('compare')
    k.add_argument('old')
    k.add_argument('new')
    k.add_argument('--diff', help='thư mục lưu ảnh tô đỏ chỗ khác')
    k.add_argument('--max', type=float, default=0.1, help='%% điểm ảnh khác tối đa cho mỗi màn (mặc định 0.1)')
    k.add_argument('--tol', type=int, default=24, help='chênh độ sáng bỏ qua (khử răng cưa), 0–255')
    args = ap.parse_args()
    sys.exit(capture(args) if args.cmd == 'capture' else compare(args))


if __name__ == '__main__':
    main()
