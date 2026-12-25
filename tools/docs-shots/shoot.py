# Chụp ảnh Hướng dẫn sử dụng (docs/img/*.webp) từ bản build dist, số liệu giả (test/mba-fixture + lịch sử giả) và CSDL giả
# (fakedb.js: thay window.DB trong trình duyệt, chặn mạng tới Supabase — không đọc / ghi CSDL thật).
# Cần: Python 3 + playwright (pip install playwright pillow; playwright install chromium).
#   npm run build
#   node tools/docs-shots/make-demo.js . <thư mục tạm>          → <thư mục tạm>/trend-demo.json
#   python tools/docs-shots/shoot.py dist <thư mục tạm>/trend-demo.json docs/img [01-man-hinh-chinh,21-xu-huong,...]
# Ảnh động (34-ht-giao-dong): tools/docs-shots/animate.py, cùng tham số.
# Thêm / bớt ảnh: sửa SHOTS bên dưới và docs/HUONG_DAN_SU_DUNG.md (test/help.test.js kiểm tra ảnh nào cũng được dùng).
import functools, http.server, io, json, pathlib, sys, threading
from PIL import Image
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')
DIST, DEMO, OUT = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
ONLY = set(sys.argv[4].split(',')) if len(sys.argv) > 4 else None
OUT.mkdir(parents=True, exist_ok=True)
HERE = pathlib.Path(__file__).parent
FAKEDB = (HERE / 'fakedb.js').read_text(encoding='utf-8')
demo = json.loads(pathlib.Path(DEMO).read_text(encoding='utf-8'))

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=DIST))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
READY = '() => { try { return !!(window.App && App.go && App.state && App.schema && window.DbUI); } catch (e) { return false; } }'
# sau khi nạp CSDL giả: ô tài khoản đã đăng nhập, ẩn thông báo
TIDY = """() => {
  const box = document.getElementById('account');
  if (box) box.innerHTML = '<button class="acct"><span class="lamp on"></span><span class="av ini">NT</span><span class="acct-name">Người dùng thử</span><span class="caret"></span></button>';
  // giữ khung #toasts (thông báo sau đó còn chỗ hiện), chỉ xóa từng thông báo
  document.querySelectorAll('.toast, .notify, [class*="toast"]').forEach(e => { if (e.id === 'toasts') e.replaceChildren(); else if (!e.querySelector('#toasts')) e.remove(); });
}"""

# (tên ảnh, chuẩn bị (JS), vùng chụp, khung nhìn)
SHOTS = [
    ('01-man-hinh-chinh', "() => { Workflow.setStep('ir', 'data'); App.go('ir'); }", 'viewport', (1280, 760)),
    ('02-khoi-tao', "() => App.setupGo('device')", 'panel', None),
    ('03-thong-so', "() => App.setupGo('specs')", 'panel', None),
    ('04-nhap-so-lieu', "() => { Workflow.setStep('ir', 'data'); App.go('ir'); }", 'panel', None),
    ('05-danh-gia', "() => { Workflow.setStep('ir', 'eval'); App.go('ir'); }", 'panel', None),
    ('06-huong-dan-do', "() => { Workflow.setStep('wtgd', 'guide'); App.go('wtgd'); }", 'panel', None),
    ('07-hien-truong', "async () => { App.go('field'); await new Promise(r => setTimeout(r, 500)); const b = [...document.querySelectorAll('#main button')].find(x => /Điện trở cách điện/.test(x.textContent)); if (b) b.click(); }", 'viewport', (390, 1500)),
    ('08-xuat-xuong', "() => App.go('factory')", 'panel', None),
    ('09-nhap-bbtn-cu', "() => App.go('importReport')", 'panel', None),
    ('10-phu-luc', "() => App.go('appendix')", 'panel', None),
    ('11-csdl', "() => App.go('db')", 'panel', None),
    ('12-tong-hop', "() => App.go('summary')", 'panel', None),
    ('13-cau-hinh-hd', "() => App.go('guidecfg')", 'panel', None),
    ('14-bo-tieu-chi', "() => App.go('criteria')", 'panel', None),
    ('15-he-so-su', "() => App.go('kconf')", 'panel', None),
    ('16-mo-hinh-3d', "() => { LocalStore.setJSON('bbtn-mba.m3d.view', '3d'); App.go('model3d'); }", 'panel', None),
    ('17-menu', "() => App.go('compare')", '#nav', (1280, 1090)),
    ('18-thanh-buoc', "() => { Workflow.setStep('ir', 'data'); App.go('ir'); }", 'nav.wf-steps', None),
    ('19-giong-noi', "() => { Workflow.setStep('ir', 'data'); App.go('ir'); }", '.panel-head', None),
    ('20-doi-chieu', "() => App.go('compare')", 'panel', None),
    ('21-xu-huong', "async () => { App.go('trend'); await new Promise(r => setTimeout(r, 800)); const s = document.getElementById('trEq'); s.value = 'eA'; s.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 1200)); document.getElementById('trCharts').scrollIntoView(); }", '#trCharts', None),
    ('22-bao-cao', "() => App.go('siteReport')", 'panel', None),
    ('23-nguoi-dung', "() => App.go('users')", 'panel', None),
    ('24-lan-truoc', "async () => { App.go('ir'); await new Promise(r => setTimeout(r, 2000)); App.go('history'); }", 'panel', None),
    ('25-anh-mba', "() => { LocalStore.setJSON('bbtn-mba.m3d.view', 'photo'); App.go('model3d'); }", '.m3d-visual', None),
    ('26-trang-chinh', "() => App.go('home')", 'panel', None),
    # Nhập hiện trường trên app (CSDL giả: biên bản ft-1 đang nhập, ft-2 đã báo xong)
    ('29-ht-giao', "async () => { App.state.db = { sessionId: 'ft-1', equipmentId: 'eA', savedAt: new Date().toISOString() }; App.go('fieldTrip'); await new Promise(r => setTimeout(r, 1500)); }", '#ftPanel', None),
    ('30-ht-tien-do', "async () => { document.dispatchEvent(new CustomEvent('auth:changed')); App.go('home'); await new Promise(r => setTimeout(r, 800)); }", '[data-fs-jobs]', None),
    ('31-ht-phieu', "async () => { DB.role = 'field'; DB.canEdit = () => false; document.dispatchEvent(new CustomEvent('auth:changed')); App.go('home'); await new Promise(r => setTimeout(r, 800)); }", '[data-fs-jobs]', (390, 1500)),
    ('32-ht-nhap', "async () => { App.state.db = { sessionId: 'demo' }; document.querySelector('[data-fs-open=\"ft-1\"]').click(); await new Promise(r => setTimeout(r, 1800)); }", 'viewport', (390, 1500)),
    ('33-ht-xung-dot', "async () => { const S = FieldSyncUI.store.s['ft-1']; const sec = App.schema.sections.find(x => FieldEntry.cells(App.schema, x.id).length); const k = FieldEntry.cells(App.schema, sec.id)[0].key; S.conflicts = [{ k: 'v:' + k, cur: '1250', val: '1260', by: 'Người đo 2', at: new Date(Date.now() - 120000).toISOString() }]; App.go('field'); await new Promise(r => setTimeout(r, 500)); document.querySelector('[data-fs=\"conf\"]').click(); await new Promise(r => setTimeout(r, 300)); }", '[data-fs-bar]', (390, 1500)),
]
MAXH = 1400
CROP = {'21-xu-huong': 640, '07-hien-truong': 1300, '32-ht-nhap': 1100}

def save(png, name):
    im = Image.open(io.BytesIO(png)).convert('RGB')
    h = CROP.get(name, MAXH)
    if im.height > h: im = im.crop((0, 0, im.width, h))
    im.save(OUT / f'{name}.webp', 'WEBP', quality=82, method=6)
    return im.size

errs = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    def page(vw, vh):
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=1)
        ctx.route('**/*supabase.co/**', lambda r: r.abort())
        ctx.add_init_script('localStorage.setItem("bbtn-mba.state.v1", ' + json.dumps(json.dumps(demo['state'])) + ');')
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto(URL)
        pg.wait_for_function(READY, timeout=30000)
        pg.wait_for_timeout(600)
        pg.wait_for_timeout(2500)  # chờ khởi tạo đăng nhập thật (bị chặn mạng) xong rồi mới thay CSDL giả
        pg.evaluate(FAKEDB, demo['hist'])
        pg.wait_for_function('() => TrendInlineUI.history().length > 0', timeout=15000)
        pg.wait_for_timeout(800)
        return pg
    pages = {}
    for name, prep, area, vp in SHOTS:
        if ONLY and name not in ONLY: continue
        vw, vh = vp or (1280, 3200)
        key = (vw, vh)
        if key not in pages: pages[key] = page(vw, vh)
        pg = pages[key]
        try:
            pg.evaluate(prep)
            pg.wait_for_timeout(3500 if name == '16-mo-hinh-3d' else 1300)
            pg.evaluate(TIDY)
            pg.evaluate('() => window.scrollTo(0, 0)')
            if area == 'viewport':
                size = save(pg.screenshot(), name)
            else:
                sel = '#main section.panel' if area == 'panel' else area
                # thanh đầu trang dính (sticky) đè lên ảnh khi phải cuộn: tạm cho đứng yên
                pg.evaluate("() => document.querySelectorAll('body *').forEach(e => { const p = getComputedStyle(e).position; if ((p === 'sticky' || p === 'fixed') && !e.closest('#nav')) e.style.position = 'static'; })")
                el = pg.locator(sel).first
                el.scroll_into_view_if_needed()
                size = save(el.screenshot(), name)
            print(name, size)
        except Exception as e:
            errs.append(f'{name}: {str(e)[:200]}')
    b.close()
srv.shutdown()
print('loi:', errs[:10])
