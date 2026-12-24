# Sao lưu BBTN từ QLTN (X45) — phần chạy trên máy, đi cùng dấu trang "Tải BBTN từ SiteTest" (trang ẩn Tải BBTN của SiteTest).
#   python -I bbtn.py todo          in số phiếu cần tải và tối đa 800 khóa (dán vào khung trên QLTN)
#   python -I bbtn.py place [giây]  xếp các gói QLTNPACK_*.zip vào Trạm/Ngăn lộ/Thiết bị/Pha (chạy lại nhiều lần, không trùng)
#   python -I bbtn.py excel         lập Thong_ke_BBTN.xlsx và báo đối chiếu
# Trạm, đơn vị quản lý, thư mục đích: bbtn_config.json (tải từ SiteTest, để cạnh tệp này; hoặc biến BBTN_CFG).
# Thư mục tải về của Chrome: biến BBTN_DL (mặc định <thư mục người dùng>/Downloads); thư mục đích: BBTN_OUT hoặc "out" trong cấu hình.
# Cần: Python 3, openpyxl (pip install openpyxl), pdftotext (Poppler) trong PATH.
# Chỉ đọc các tệp đã tải về máy; không kết nối tới QLTN.
import json, os, re, subprocess, zipfile, glob, time, unicodedata, collections, sys, threading, shutil, tempfile
from concurrent.futures import ThreadPoolExecutor
from datetime import date

H = os.path.expanduser('~')
HERE = os.path.dirname(os.path.abspath(__file__))
CFGF = os.environ.get('BBTN_CFG') or os.path.join(HERE, 'bbtn_config.json')
if not os.path.exists(CFGF):
    sys.exit('Không thấy bbtn_config.json (tải ở trang Tải BBTN của SiteTest, để cạnh bbtn.py hoặc đặt biến BBTN_CFG).')
CFG = json.load(open(CFGF, encoding='utf-8'))
if CFG.get('mark') != 'SITETEST-BBTN' or not CFG.get('stations'):
    sys.exit('bbtn_config.json không phải cấu hình Tải BBTN của SiteTest, hoặc chưa chọn trạm.')
D = os.path.join(os.environ.get('BBTN_DL') or os.path.join(H, 'Downloads'), '')
P = os.path.join(os.environ.get('BBTN_OUT') or CFG.get('out') or os.path.join(H, 'Documents', 'Sao_luu_BBTN'), '')
SD = P + '_he_thong/'; S = SD + 'bbtn_state.jsonl'; MF = SD + 'manifest.json'
N = lambda s: unicodedata.normalize('NFC', s or '')
ST = [dict(k, name=N(k['name']), short=N(k.get('short', ''))) for k in CFG['stations']]
OTHER = [N(x) for x in CFG.get('others', [])]
ORG = {k['name']: k.get('org', '') for k in ST}
VIEW = 'Xem biên bản thí nghiệm'


def plain(s):
    s = unicodedata.normalize('NFD', N(s).lower().replace('đ', 'd'))
    return re.sub(r'\s+', ' ', ''.join(c for c in s if not unicodedata.combining(c))).strip()


def _w(s): return ' ' + re.sub(r'[^a-z0-9]+', ' ', plain(s)).strip() + ' '


def _st1(s):
    """Trạm khớp với một đoạn chuỗi — cùng cách với QltnBbtn.match1 (js/domain/qltn-bbtn.js)"""
    p = _w(s)
    hit = sorted((k for k in ST if _w(k['kw']) in p), key=lambda k: -len(k['kw']))
    if not hit: return None
    top = [k for k in hit if k['kw'] == hit[0]['kw']]
    if len(top) == 1 and not top[0].get('needKv'): return top[0]['name']
    kv = [k for k in top if k.get('kv') and re.search(r'(^|\D)' + k['kv'] + r'\s*kv', p, re.I)]
    return kv[0]['name'] if len(kv) == 1 else None


def station(s): return _st1(s.split('#')[0]) or _st1(s)   # phần trạm trước, phần ngăn lộ sau
def clean(s): return re.sub(r'[\\/:*?"<>|]+', '-', re.sub(r'\s+', ' ', s)).strip(' .-')


SHORTS = sorted({k['short'] for k in ST if k['short']} | set(OTHER), key=len, reverse=True)
TAIL = re.compile(r'[\s-]*(TBA|Trạm)?\s*(\d+kV)?\s*(' + '|'.join(re.escape(x) for x in SHORTS) + r')$', re.I) if SHORTS else None


def canon(s, c):
    if TAIL: s = TAIL.sub('', s).strip(' -')
    s = re.sub(r'^(TU|TI|CS|TD|KI|KT|KH) (?=[\dCTK])', r'\1', s); s = re.sub(r'^CSV ?(?=[\dCTK])', 'CS', s)
    s = re.sub(r'^(MC|DCL) ?(?=\d)', '', s)
    if c in ('MC', 'SF6') and not s.startswith('MC'): s = 'MC ' + s
    elif c == 'DCL' and not s.startswith('DCL'): s = 'DCL ' + s
    elif re.match(r'(AT|T)\d(?!\d)', s): s = 'MBA ' + s
    return s


def dev(r):
    s = re.sub(r'\(.*', '', r['tb']); s = re.sub(r'\s*-\s*Bộ máy cắt.*', '', s, flags=re.I); ph = None
    m = re.search(r'\bpha\s*([ABC])\b', s, re.I)
    if m: ph = m[1].upper(); s = s[:m.start()] + s[m.end():]
    a = re.search(r'Pha:\s*([^;#)]*)', r['tb']); pa = a[1].strip() if a else ''
    if pa in ('A', 'B', 'C'): ph = pa
    return canon(re.sub(r'^(Bộ|MBA)\s+', '', clean(s.split('#')[0])), r['cat']) or 'Không rõ thiết bị', ph, pa


def src(r): return r['tb'].split('#', 1)[1] if '#' in r['tb'] else ''


def bay(r):
    if not src(r) or 'Không tìm' in src(r): return ''
    q = src(r).split('#'); b = q[1] if len(q) > 1 else q[0]
    return re.sub(r'^TD (?=\d)', 'TD', clean(re.sub(r'\(.*', '', b)))


def key(r): return '%s_%s' % (r['w'], r['t'])


def text(p): return N(subprocess.run(['pdftotext', '-layout', p, '-'], capture_output=True).stdout.decode('utf8', 'replace'))


def issued(t, ng):
    t0 = date(*map(int, ng.split('-')))
    for rx in (r'ngày\s*(\d ?\d?)\s*tháng\s*(\d ?\d?)\s*năm\s*(\d{4})', r'\bng\S{1,3}\s*(\d{1,2})\s*th\S{2,4}\s*(\d{1,2})\s*n\S{1,3}\s*(\d{4})'):
        for x in re.findall(rx, t, re.I)[::-1]:
            try: v = date(*(int(y.replace(' ', '')) for y in x[::-1]))
            except ValueError: continue
            if 0 <= (v - t0).days <= 400: return v.isoformat()
    return ''


def testdate(r):
    d, m, y = re.match(r'(\d+)/(\d+)/(\d+)', r['ngay']).groups(); return '%s-%02d-%02d' % (y, int(m), int(d))


def load():
    os.makedirs(SD, exist_ok=True); old = {}
    if os.path.exists(MF): old = {r['id']: r for r in json.load(open(MF, encoding='utf-8'))}
    for f in sorted(glob.glob(D + 'QLTNPACK_manifest*.json'), key=os.path.getmtime):
        for r in json.load(open(f, encoding='utf-8')):
            for k in ('tb', 'so', 'dm', 'loai'): r[k] = N(r[k])
            r['id'] = key(r) if r.get('w') else '|'.join((r['so'], r['tb'], r['ngay']))
            if r['inn']:
                if r.get('w'): old.pop('|'.join((r['so'], r['tb'], r['ngay'])), None)
                old[r['id']] = r
    json.dump(list(old.values()), open(MF, 'w', encoding='utf-8'), ensure_ascii=False); return list(old.values())


def state(): return [json.loads(l) for l in open(S, encoding='utf-8')] if os.path.exists(S) else []


def todo():
    R = load(); have = {a['k'] for a in state()}
    x = [r for r in R if VIEW in r['btn'] and r.get('w') and key(r) not in have]
    print('phieu trong pham vi', len(R), 'co file', sum(VIEW in r['btn'] for r in R), 'da co', len(have), 'can tai', len(x))
    print(' '.join(key(r) for r in x[:800]))


def place(lim):
    if not shutil.which('pdftotext'): sys.exit('Không thấy pdftotext: cài Poppler for Windows và thêm thư mục bin vào PATH.')
    T0 = time.time(); M = {key(r): r for r in load() if r.get('w')}; done = {a['k'] for a in state()}; KB = {}
    for r in M.values():
        s = station(src(r))
        if s and bay(r): KB.setdefault((s, dev(r)[0]), bay(r))

    def guess(s, d):
        if (s, d) in KB: return KB[s, d]
        m = re.search(r'(?<!\d)(\d{3})(?!\d)', d) or re.search(r'(AT\d|C\d\d|KH\d+|TD\d+|T\d)$', d)
        return m[1] if m else 'Không rõ ngăn lộ'

    def one(j):
        z, n = j; k = n.rsplit('.', 1)[0]; r = M[k]
        with Z[z][0]: b = Z[z][1].read(n)
        fd, tmp = tempfile.mkstemp(suffix='_' + n)
        with os.fdopen(fd, 'wb') as f: f.write(b)
        try: t = text(tmp) if n.endswith('.pdf') else ''
        finally: os.remove(tmp)
        note = []; s = station(src(r))
        if not s:
            m = re.search(r'(?:Project|tên trạm)[^:\n]*:\s*(.+)', t); s = (station(m[1]) if m else None)
            o = next((x for x in OTHER if not s and m and plain(x) in plain(m[1])), None)
            if o: s = '_Ngoài danh sách trạm/' + clean(o)
            s = s or station('\n'.join(t.split('\n')[:45])); note.append('Trạm lấy từ nội dung PDF' if s else 'Chưa xác định trạm')
        d, ph, pa = dev(r)
        if not ph and '3 pha' not in pa:
            m = re.search(r'(?:Site|Vị trí lắp đặt)[^:\n]*:\s*([^\n]+)', t); q = re.findall(r'\bpha\s*([ABC])\b(?!\s*[,&+-]\s*[ABC]\b)', m[1], re.I) if m else []
            q = q or re.findall(r'Sampling position[^\n]*\bpha ([ABC])\b(?!\s*[,&+-]\s*[ABC]\b)', t)
            if len({x.upper() for x in q}) == 1: ph = q[0].upper(); note.append('Pha lấy từ nội dung PDF')
        by = bay(r) or guess(s, d); ng = testdate(r)
        if not t.strip(): note.append('PDF dạng ảnh, không đọc được chữ')
        fn = '%s_%s_%s_%s.%s' % (ng, clean(r['so'])[:50], clean(r['cat']), re.sub(r'\D', '', k.split('_')[0]), n.rsplit('.', 1)[1])
        p = '/'.join([clean(s) if s and not s.startswith('_') else (s or '_Chưa xác định trạm'), by, d] + (['Pha ' + ph] if ph else []) + [fn])
        os.makedirs(os.path.dirname(P + p), exist_ok=True)
        if os.path.exists(P + p) and os.path.getsize(P + p) != len(b): p = p.rsplit('.', 1)[0] + '_' + k.split('_')[1] + '.' + n.rsplit('.', 1)[1]
        open(P + p, 'wb').write(b)
        return dict(k=k, p=p, s=s, bay=by, d=d, ph=ph or '', pa=pa, iss=issued(t, ng), ng=ng, note='; '.join(note), hit=re.sub(r'\s', '', r['so'])[:5] in re.sub(r'\s', '', t), n=len(b))

    Z = {}; jobs = []
    for z in sorted(glob.glob(D + 'QLTNPACK_*_[0-9][0-9][0-9].zip')):
        try: Z[z] = (threading.Lock(), zipfile.ZipFile(z))
        except zipfile.BadZipFile: print('chua xong', os.path.basename(z)); continue
        for n in Z[z][1].namelist():
            k = n.rsplit('.', 1)[0]
            if k in M and k not in done: done.add(k); jobs.append((z, n))
    c = 0
    with open(S, 'a', encoding='utf-8') as out, ThreadPoolExecutor(8) as ex:
        for i in range(0, len(jobs), 80):
            if time.time() - T0 > lim: break
            for x in ex.map(one, jobs[i:i + 80]): out.write(json.dumps(x, ensure_ascii=False) + '\n'); c += 1
            out.flush()
    for z in Z.values(): z[1].close()
    A = state()
    print('moi', c, 'tong', len(A), 'con', len(jobs) - c, 'khong khop so', sum(not a['hit'] for a in A), 'thieu ngay ban hanh', sum(not a['iss'] for a in A),
          collections.Counter(a['note'] for a in A).most_common(8))


def excel():
    try:
        from openpyxl import Workbook
        from openpyxl.styles import Font, PatternFill, Alignment
        from openpyxl.utils import get_column_letter as L
    except ImportError: sys.exit('Thiếu openpyxl: chạy  pip install openpyxl')
    R = load(); M = {r['id']: r for r in R}; A = state(); dt = lambda s: date(*map(int, s.split('-'))) if s else None
    order = [k['name'] for k in ST]; ix = lambda s: order.index(s) if s in order else 99
    dv = lambda r, s: ORG.get(s) or r.get('org', '')
    A.sort(key=lambda a: (ix(a['s']), a['s'] or 'zz', a['bay'], a['d'], a['ph'], a['ng'])); rows = []
    for i, a in enumerate(A, 1):
        r = M[a['k']]; n = a['note'] + ('' if a['iss'] else ('; ' if a['note'] else '') + 'Không đọc được ngày ban hành')
        rows.append([i, dv(r, a['s']), (a['s'] or 'Chưa xác định').replace('_Ngoài danh sách trạm/', 'Ngoài danh sách: '), r['so'], dt(a['iss']), r['dm'], a['d'], a['ph'] or a['pa'],
                     a['bay'], dt(a['ng']), r['loai'], os.path.basename(a['p']), n, a['p']])
    nf = []
    for r in R:
        if VIEW in r['btn']: continue
        s = station(src(r)); d, ph, pa = dev(r)
        nf.append([0, dv(r, s), s or 'Không có trên hệ thống', r['so'], r['dm'], d, ph or pa, bay(r), dt(testdate(r)), r['loai'], 'Hoàn thành' if r['green'] else 'Đang thực hiện'])
    nf.sort(key=lambda x: (ix(x[2]), x[7], x[5]))
    for i, x in enumerate(nf, 1): x[0] = i
    wb = Workbook(); w0 = wb.active; w0.title = 'Tổng hợp'; F = lambda **k: Font(name='Arial', size=10, **k)

    def sheet(ws, Hd, W, data, dates=(), link=None):
        ws.append(Hd)
        for r in data: ws.append(r[:len(Hd)])
        for c in ws[1]: c.font = F(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor='1F4E78'); c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        for row in ws.iter_rows(min_row=2):
            for c in row:
                c.font = F()
                if c.column in dates: c.number_format = 'dd/mm/yyyy'
        if link:
            for i, r in enumerate(data, 2): c = ws.cell(i, link); c.hyperlink = r[-1].replace('%', '%25').replace('#', '%23'); c.font = F(color='0563C1', underline='single')
        for i, w in enumerate(W, 1): ws.column_dimensions[L(i)].width = w
        ws.freeze_panes = 'A2'; ws.auto_filter.ref = ws.dimensions

    names = order + sorted(({x[2] for x in rows} | {x[2] for x in nf}) - set(order)); a, b = len(rows) + 1, len(nf) + 1; e = len(names) + 1
    sheet(w0, ['STT', 'Trạm', 'BBTN đã tải', 'Phiếu chưa có file', 'Tổng phiếu'], (7, 34, 16, 18, 14),
          [[i, s, f"=COUNTIF('Danh sách BBTN'!$C$2:$C${a},B{i + 1})", f"=COUNTIF('Phiếu chưa có file'!$C$2:$C${b},B{i + 1})", f'=C{i + 1}+D{i + 1}'] for i, s in enumerate(names, 1)]
          + [[None, 'Tổng cộng', f'=SUM(C2:C{e})', f'=SUM(D2:D{e})', f'=SUM(E2:E{e})']])
    sheet(wb.create_sheet('Danh sách BBTN'), ['STT', 'Đơn vị quản lý', 'Trạm', 'Số BBTN', 'Ngày ban hành', 'Tên BBTN', 'Thiết bị', 'Pha', 'Ngăn lộ', 'Ngày thí nghiệm', 'Loại thí nghiệm', 'File', 'Ghi chú'],
          (7, 17, 24, 24, 13, 48, 16, 8, 14, 13, 20, 52, 40), rows, (5, 10), 12)
    sheet(wb.create_sheet('Phiếu chưa có file'), ['STT', 'Đơn vị quản lý', 'Trạm', 'Số phiếu', 'Tên BBTN', 'Thiết bị', 'Pha', 'Ngăn lộ', 'Ngày thí nghiệm', 'Loại thí nghiệm', 'Trạng thái'],
          (7, 17, 24, 24, 48, 16, 10, 14, 13, 20, 16), nf, (9,))
    wb.save(P + 'Thong_ke_BBTN.xlsx')
    exp = {key(r) for r in R if VIEW in r['btn'] and r.get('w')}; h = {x['k'] for x in A}
    print('ky vong', len(exp), 'chua tai', len(exp - h), 'mat file/sai kich thuoc', sum(not os.path.exists(P + x['p']) or os.path.getsize(P + x['p']) != x['n'] for x in A),
          'trung duong dan', len(A) - len({x['p'].lower() for x in A}), 'chua co file', len(nf))
    print(collections.Counter(x[2] for x in rows))
    print('Đã lưu', P + 'Thong_ke_BBTN.xlsx')


if __name__ == '__main__':
    try: sys.stdout.reconfigure(encoding='utf-8')
    except Exception: pass
    c = sys.argv[1] if len(sys.argv) > 1 else ''
    os.makedirs(SD, exist_ok=True)
    if c == 'todo': todo()
    elif c == 'place': place(float(sys.argv[2]) if len(sys.argv) > 2 else 130)
    elif c == 'excel': excel()
    else: sys.exit('Dùng: python -I bbtn.py todo | place [giây] | excel')
