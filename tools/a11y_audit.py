"""Kiểm truy cập WCAG 2.1 A / AA tự động bằng axe-core trên các màn của bộ ảnh mốc (docs/KE_HOACH_PRODUCTION.md, GĐ 6).

Dùng lại danh sách màn, CSDL giả và cách chặn kết nối ra ngoài của tools/visual_baseline.py (dữ liệu giả, không gửi đi đâu).
axe-core nằm trong devDependencies (npm ci). axe chỉ bắt được một phần tiêu chí; phần còn lại (bàn phím, thứ tự tiêu điểm,
nội dung đọc được) kiểm tay theo docs/KE_HOACH_PRODUCTION.md.

  python tools/a11y_audit.py                     # 1440 và 390 px, mọi màn
  python tools/a11y_audit.py --only mba,catalog  # chỉ các màn có tên bắt đầu bằng
  python tools/a11y_audit.py --url http://127.0.0.1:4173/   # máy chủ đang chạy (vd vite preview)
  python tools/a11y_audit.py --json tmp/a11y.json           # ghi kết quả chi tiết
Mã thoát 1 nếu còn vi phạm.
"""
import argparse
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import visual_baseline as vb  # noqa: E402

AXE = vb.APP / 'node_modules' / 'axe-core' / 'axe.min.js'
TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']
WIDTHS = {'1440': (1440, 900), '390': (390, 844)}


def run(args):
    from playwright.sync_api import sync_playwright
    if not AXE.exists():
        sys.exit('Thiếu node_modules/axe-core — chạy npm ci')
    only = set(filter(None, (args.only or '').split(',')))
    proc, url = (None, args.url) if args.url else vb.start_vite()
    found = {}  # rule → {impact, help, url, where: {màn: [selector…]}}
    broken = []
    try:
        with sync_playwright() as p:
            b = p.chromium.launch()
            for vw, (w, h) in WIDTHS.items():
                ctx = b.new_context(viewport={'width': w, 'height': h}, locale='vi-VN', timezone_id='Asia/Ho_Chi_Minh', reduced_motion='reduce')
                ctx.route('**/*', vb.route)
                ctx.add_init_script('try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}')
                for name, prep in vb.SCREENS:
                    if only and not any(name.startswith(o) for o in only):
                        continue
                    pg = ctx.new_page()
                    pg.clock.set_fixed_time(vb.FIXED_NOW)
                    pg.goto(url)
                    pg.wait_for_function('() => window.App && App.state && document.querySelector("#main, main")', timeout=30000)
                    pg.add_style_tag(content=vb.FREEZE_CSS.replace('.toasts { display: none !important; }', ''))
                    try:
                        if prep(pg) == 'skip':
                            pg.close()
                            continue
                        pg.wait_for_timeout(300)
                        pg.add_script_tag(path=str(AXE))
                        res = pg.evaluate("""tags => axe.run(document, { runOnly: { type: 'tag', values: tags }, resultTypes: ['violations'] })
                          .then(r => r.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, url: v.helpUrl,
                            nodes: v.nodes.map(n => ({ target: n.target.join(' '), summary: n.failureSummary })) })))""", TAGS)
                    except Exception as e:  # màn không mở được: báo riêng
                        broken.append(f'{vw}-{name}: {str(e).splitlines()[0][:160]}')
                        pg.close()
                        continue
                    for v in res:
                        r = found.setdefault(v['id'], {'impact': v['impact'], 'help': v['help'], 'url': v['url'], 'where': {}})
                        r['where'][f'{vw}-{name}'] = [n['target'] for n in v['nodes']]
                        for n in v['nodes']:
                            r.setdefault('detail', {}).setdefault(n['target'], n['summary'])
                    print(f'  {vw}-{name}: {sum(len(v["nodes"]) for v in res)} vi phạm' if res else f'  {vw}-{name}: đạt')
                    pg.close()
                ctx.close()
            b.close()
    finally:
        if proc:
            vb.stop_vite(proc)
    print()
    for rid, r in sorted(found.items(), key=lambda kv: -len(kv[1]['where'])):
        targets = sorted({t for ts in r['where'].values() for t in ts})
        print(f'[{r["impact"]}] {rid} — {r["help"]} ({len(r["where"])} màn, {len(targets)} phần tử khác nhau)')
        for t in targets[:8]:
            print(f'    {t}')
        if len(targets) > 8:
            print(f'    … và {len(targets) - 8} phần tử khác')
    if args.json:
        pathlib.Path(args.json).write_text(json.dumps(found, ensure_ascii=False, indent=1), encoding='utf-8')
    if broken:
        print('Màn không mở được:\n  ' + '\n  '.join(broken))
    print(f'\n{len(found)} luật bị vi phạm' if found else '\nKhông còn vi phạm WCAG 2.1 A / AA mà axe kiểm được')
    return 1 if found or broken else 0


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--url')
    ap.add_argument('--only')
    ap.add_argument('--json')
    sys.exit(run(ap.parse_args()))
