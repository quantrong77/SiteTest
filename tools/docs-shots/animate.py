# Ảnh động Hướng dẫn sử dụng (docs/img/*.webp, WebP động): các bước thao tác trên bản build dist, số liệu giả và CSDL giả
# (fakedb.js — không đọc / ghi CSDL thật). Mỗi khung: chú thích bước ở đầu, khung đỏ quanh chỗ cần bấm.
#   npm run build
#   node tools/docs-shots/make-demo.js . <thư mục tạm>
#   python tools/docs-shots/animate.py dist <thư mục tạm>/trend-demo.json docs/img
import functools, http.server, io, json, pathlib, sys, threading
from PIL import Image
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')
DIST, DEMO, OUT = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
HERE = pathlib.Path(__file__).parent
FAKEDB = (HERE / 'fakedb.js').read_text(encoding='utf-8')
demo = json.loads(pathlib.Path(DEMO).read_text(encoding='utf-8'))

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=DIST))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_address[1]}/index.html'
READY = '() => { try { return !!(window.App && App.go && App.state && App.schema && window.DbUI); } catch (e) { return false; } }'
TIDY = """() => {
  const box = document.getElementById('account');
  if (box) box.innerHTML = '<button class="acct"><span class="lamp on"></span><span class="av ini">NT</span><span class="acct-name">Người dùng thử</span><span class="caret"></span></button>';
  document.querySelectorAll('.toast, .notify, [class*="toast"]').forEach(e => { if (e.id === 'toasts') e.replaceChildren(); else if (!e.querySelector('#toasts')) e.remove(); });
}"""
# chú thích bước (dải trên cùng) + khung đỏ quanh phần tử cần bấm; vẽ bằng DOM để dùng phông của app
MARK = """([text, sel]) => {
  document.querySelectorAll('[data-anim]').forEach(e => e.remove());
  const cap = document.createElement('div');
  cap.dataset.anim = '1';
  cap.textContent = text;
  Object.assign(cap.style, { position: 'fixed', left: '0', right: '0', bottom: '0', zIndex: 99999, padding: '12px 20px', font: '600 19px/1.35 system-ui, sans-serif',
    color: '#fff', background: 'rgba(16, 42, 84, 0.93)', textAlign: 'center' });
  document.body.appendChild(cap);
  const el = sel && document.querySelector(sel);
  if (el) {
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    const box = document.createElement('div');
    box.dataset.anim = '1';
    Object.assign(box.style, { position: 'fixed', left: (r.left - 5) + 'px', top: (r.top - 5) + 'px', width: (r.width + 10) + 'px', height: (r.height + 10) + 'px',
      border: '3px solid #e0262b', borderRadius: '8px', zIndex: 99998, pointerEvents: 'none', boxShadow: '0 0 0 4000px rgba(0, 0, 0, 0.12)' });
    document.body.appendChild(box);
  }
}"""
CLEAR = "() => document.querySelectorAll('[data-anim]').forEach(e => e.remove())"
wait = lambda ms: f'new Promise(r => setTimeout(r, {ms}))'
# chọn giá trị đầu tiên có thật của ô chọn (bỏ ô trống, "thiết bị mới")
PICK = """async (label) => {
  const s = [...document.querySelectorAll('select')].find(x => x.offsetParent && [...x.options].some(o => o.text.includes(label)));
  const o = s && [...s.options].find(o => o.value && o.value !== 'new');
  if (!o) throw new Error('không có lựa chọn: ' + label);
  s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true }));
  await """ + wait(700) + """;
}"""

# (tên ảnh, [(thao tác trước khi chụp (JS), chú thích, phần tử khoanh, giữ khung ms)])
ANIMS = [
    ('34-ht-giao-dong', [
        (f"async () => {{ App.go('home'); await {wait(900)}; }}",
         '1. Trang chủ → bấm ô loại thiết bị để lập biên bản mới', '.home-grid', 2600),
        (f"async () => {{ App.go('general'); App.setupGo && App.setupGo('device'); await {wait(1500)}; }}",
         '2. Khởi tạo → Thiết bị: chọn Trạm → Ngăn → Thiết bị', '.setup-steps', 2200),
        ("async () => { await (" + PICK + ")('Chọn trạm'); await (" + PICK + ")('Chọn ngăn'); await (" + PICK + ")('Chọn thiết bị');"
         " const b = [...document.querySelectorAll('button')].find(x => /Chọn thiết bị này/.test(x.textContent)); if (b) b.setAttribute('data-anim-target', ''); }",
         '2. Chọn xong thì bấm “Chọn thiết bị này”', '[data-anim-target]', 2800),
        (f"async () => {{ const b = [...document.querySelectorAll('button')].find(x => /Chọn thiết bị này/.test(x.textContent)); if (b) b.click(); await {wait(1500)}; App.setupGo('test'); await {wait(900)}; }}",
         '3. Lần thí nghiệm: kiểm tra lý do (vd Định kỳ 3 năm), ngày thí nghiệm', '.setup-steps .wf-step.on', 2800),
        (f"async () => {{ App.go('fieldTrip'); await {wait(1200)}; }}",
         '4. Thanh bên, bước Khởi tạo → Lưu nháp & giao hiện trường', '.workspace-sidebar [data-nav="fieldTrip"]', 2800),
        ('async () => {}',
         '5. ① Bấm Lưu lên CSDL (bản nháp)', '#ftSave [data-act="dbSave"]', 2400),
        (f"async () => {{ document.querySelector('#ftSave [data-act=\"dbSave\"]').click(); await {wait(2200)}; }}",
         '5. Đã lưu CSDL — sang ② chọn người nhập', '#ftSave', 2200),
        (f"async () => {{ const c = document.querySelector('[data-ft-user=\"u-ht1\"]'); if (c && !c.checked) c.click(); await {wait(500)}; }}",
         '6. ② Tích người nhập ở hiện trường (chọn được nhiều người)', '#ftPanel .sec-checklist', 2600),
        ('async () => {}',
         '7. Bấm Giao và mở nhập hiện trường', '#ftPanel [data-ft="assign"]', 2400),
        (f"async () => {{ document.querySelector('#ftPanel [data-ft=\"assign\"]').click(); await {wait(2200)}; }}",
         '7. Đang nhập ở hiện trường — văn phòng không lưu đè cả biên bản cho tới khi kết thúc', '#ftPanel', 3200),
        (f"async () => {{ App.go('home'); await {wait(1800)}; }}",
         '8. Trang chủ → Biên bản đang ở hiện trường: theo dõi; xong thì Kết thúc hiện trường và lấy số về', '[data-fs-jobs]', 3800),
    ]),
]

errs = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    for name, steps in ANIMS:
        ctx = b.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
        ctx.route('**/*supabase.co/**', lambda r: r.abort())
        ctx.add_init_script('localStorage.setItem("bbtn-mba.state.v1", ' + json.dumps(json.dumps(demo['state'])) + ');')
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.goto(URL)
        pg.wait_for_function(READY, timeout=30000)
        pg.wait_for_timeout(3100)
        pg.evaluate(FAKEDB, demo['hist'])
        pg.wait_for_timeout(1200)
        frames, durs = [], []
        for i, (act, cap, sel, ms) in enumerate(steps):
            try:
                pg.evaluate(CLEAR)
                pg.evaluate(act)
                pg.wait_for_timeout(500)
                pg.evaluate(TIDY)
                pg.evaluate(MARK, [cap, sel])
                pg.wait_for_timeout(250)
                frames.append(Image.open(io.BytesIO(pg.screenshot())).convert('RGB'))
                durs.append(ms)
                print(name, i + 1, cap)
            except Exception as e:
                errs.append(f'{name} bước {i + 1}: {str(e)[:200]}')
        ctx.close()
        if frames:
            frames[0].save(OUT / f'{name}.webp', 'WEBP', save_all=True, append_images=frames[1:], duration=durs, loop=0, quality=72, method=6)
            print(name, len(frames), 'khung', (OUT / f'{name}.webp').stat().st_size // 1024, 'kB')
    b.close()
srv.shutdown()
print('loi:', errs[:10])
