"""Sinh SQL thêm Trạm và Ngăn lộ vào Supabase từ file danh mục thiết bị TNĐK (.xlsx, sheet "Cập nhật 2027").

    python tools/catalog_sql.py "<file danh mục>.xlsx" "<file ra>.sql" [--sheet "Cập nhật 2027"]

- Chỉ lấy dòng có "Mã TB" thuộc thiết bị nhất thứ: MBA (MB), Kháng (KH), Kháng trung tính (KT), Kháng hạn dòng (KI),
  MC, TI, TU, CSV (CS), DCL (DC), MBA tự dùng (TD).
- Sheet không có số chế tạo nên chỉ tạo Trạm và Ngăn lộ. Thiết bị được tạo khi lập BBTN hoặc nạp test report có số chế tạo.
- Tên trạm thống nhất theo file: so theo tên bỏ chữ "Trạm" / "TBA" ở đầu, bỏ dấu, không phân biệt hoa thường, bỏ khoảng trắng
  (vd "Trạm 220kV Sông Xanh" = "TBA 220KV SongXanh"); trạm đã có mà viết khác thì ĐỔI TÊN theo file, chưa có thì thêm.
  Ngăn lộ chỉ THÊM ngăn còn thiếu. Không xóa gì. Chạy lại không tạo trùng.
- File SQL chứa tên trạm thật: KHÔNG đặt trong repo (repo công khai). Chạy trong Supabase SQL Editor.
"""
import argparse
import collections
import re
import sys
import unicodedata

import openpyxl

TYPES = {'MB': 'MBA', 'KH': 'Kháng', 'KT': 'Kháng', 'KI': 'Kháng', 'MC': 'MC', 'TI': 'TI', 'TU': 'TU', 'CS': 'CSV', 'DC': 'DCL', 'TD': 'Tự dùng'}
# Loại ngăn suy từ thiết bị trong ngăn (chỉ các trường hợp rõ ràng; còn lại để trống, người dùng bổ sung trên trang Danh mục)
BAY_TYPE = [('MB', 'MBA'), ('KH', 'Kháng điện'), ('TD', 'Tự dùng')]
COL = {'ttd': 1, 'tram': 2, 'ngan': 3, 'ma': 5, 'ten': 6}

# Chữ có dấu tiếng Việt → không dấu (dùng chung cho Python và hàm translate() trong SQL để hai bên so khớp như nhau)
VN_FROM = ''.join(sorted({ch for ch in (chr(c) for c in range(0x00C0, 0x1EFA)) if unicodedata.category(ch).startswith('L')
                          and unicodedata.normalize('NFD', ch)[0].isascii() and len(unicodedata.normalize('NFD', ch)) > 1} | {'đ', 'Đ'}))
VN_TO = ''.join('d' if ch in 'đĐ' else unicodedata.normalize('NFD', ch)[0] for ch in VN_FROM)


def key(s):
    s = str(s).translate(str.maketrans(VN_FROM, VN_TO)).lower()
    return re.sub(r'[^a-z0-9]', '', s)


def sub_key(name):
    """Khóa tên trạm: bỏ chữ "Trạm" / "TBA" ở đầu (CSDL cũ có trạm ghi "Trạm 220kV …", file ghi "TBA 220kV …")."""
    return key(re.sub(r'^\s*(trạm|tram|tba)\s+', '', str(name), flags=re.I))


def text(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return re.sub(r'\s+', ' ', str(v)).strip()


def region(ttd):
    t = text(ttd)
    m = re.match(r'^TTĐ\s+(.+)$', t)
    return f'Truyền tải điện {m.group(1)}' if m else ('' if len(t) < 3 else t)


def voltage(name):
    m = re.search(r'(\d{2,3})\s*kv', name, re.I)
    return int(m.group(1)) if m else None


def pick(names):
    """Cách viết hay gặp nhất trong nhóm cùng khóa (cùng số lần: chuỗi dài hơn — thường đủ dấu, đủ khoảng trắng)."""
    c = collections.Counter(names)
    return sorted(c, key=lambda s: (-c[s], -len(s), s))[0]


def read(path, sheet):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    if sheet not in wb.sheetnames:
        sys.exit(f'Không có sheet "{sheet}". Các sheet: {", ".join(wb.sheetnames)}')
    rows = []
    for r in wb[sheet].iter_rows(min_row=3, values_only=True):
        if not r or len(r) <= COL['ten']:
            continue
        ma = text(r[COL['ma']])
        tram, ngan = text(r[COL['tram']]), text(r[COL['ngan']])
        if ma not in TYPES or not tram or not ngan or ngan == '0':
            continue
        rows.append({'ttd': text(r[COL['ttd']]), 'tram': tram, 'ngan': ngan, 'ma': ma})
    return rows


def build(rows):
    subs = collections.defaultdict(lambda: {'names': [], 'ttd': [], 'bays': collections.defaultdict(lambda: {'codes': [], 'ma': set()})})
    for r in rows:
        s = subs[sub_key(r['tram'])]
        s['names'].append(r['tram'])
        if region(r['ttd']):
            s['ttd'].append(region(r['ttd']))
        b = s['bays'][key(r['ngan'])]
        b['codes'].append(r['ngan'])
        b['ma'].add(r['ma'])
    out = []
    for k, s in subs.items():
        name = pick(s['names'])
        bays = []
        for bk, b in s['bays'].items():
            bt = next((t for m, t in BAY_TYPE if m in b['ma']), None)
            bays.append({'code': pick(b['codes']), 'variants': sorted(set(b['codes'])), 'type': bt, 'n': len(b['codes'])})
        bays.sort(key=lambda b: key(b['code']))
        out.append({'name': name, 'variants': sorted(set(s['names'])), 'region': pick(s['ttd']) if s['ttd'] else None,
                    'voltage': voltage(name), 'bays': bays})
    out.sort(key=lambda s: key(s['name']))
    return out


def q(v):
    return 'null' if v is None else ("'" + str(v).replace("'", "''") + "'" if not isinstance(v, (int, float)) else str(v))


def sql(subs, src):
    n_bays = sum(len(s['bays']) for s in subs)
    L = [
        f'-- Thêm Trạm và Ngăn lộ từ danh mục thiết bị TNĐK ({src}) — sinh bởi tools/catalog_sql.py',
        f'-- {len(subs)} trạm, {n_bays} ngăn lộ (thiết bị nhất thứ). Chỉ THÊM bản ghi còn thiếu; không sửa, không xóa; chạy lại không tạo trùng.',
        '-- NÊN chạy thử trước: đổi "commit;" ở cuối thành "rollback;", xem bảng kết quả (nhất là Tên trạm thêm mới), rồi mới chạy thật.',
        'begin;',
        '',
        '-- khóa so trùng: bỏ dấu, chữ thường, chỉ giữ chữ và số (khớp tools/catalog_sql.py)',
        'create or replace function pg_temp.vn_key(t text) returns text language sql immutable as $$',
        f"  select regexp_replace(lower(translate(coalesce(t, ''), {q(VN_FROM)}, {q(VN_TO)})), '[^a-z0-9]', '', 'g')",
        '$$;',
        '-- khóa tên trạm: bỏ chữ "Trạm" / "TBA" ở đầu',
        'create or replace function pg_temp.sub_key(t text) returns text language sql immutable as $$',
        "  select pg_temp.vn_key(regexp_replace(coalesce(t, ''), '^\\s*(trạm|tram|tba)\\s+', '', 'i'))",
        '$$;',
        '',
        'create temp table _imp_sub (name text, region text, voltage_kv numeric) on commit drop;',
        'create temp table _imp_bay (sub text, code text, bay_type text) on commit drop;',
        '',
        'insert into _imp_sub (name, region, voltage_kv) values',
        ',\n'.join(f"  ({q(s['name'])}, {q(s['region'])}, {q(s['voltage'])})" for s in subs) + ';',
        '',
        'insert into _imp_bay (sub, code, bay_type) values',
        ',\n'.join(f"  ({q(s['name'])}, {q(b['code'])}, {q(b['type'])})" for s in subs for b in s['bays']) + ';',
        '',
        '-- trạm đã có (cùng khóa tên) mà viết khác file: đổi tên theo file (chỉ khi đúng một trạm khớp; nhiều trạm khớp → gộp bằng',
        '-- supabase/queries/gop_tram_trung.sql trước). Biên bản đã lưu không đổi; danh sách / danh mục hiện tên mới.',
        'create temp table _ren on commit drop as',
        '  select s.id, s.name as old_name, i.name as new_name from public.substations s',
        '  join _imp_sub i on pg_temp.sub_key(s.name) = pg_temp.sub_key(i.name)',
        '  where s.name <> i.name',
        '    and (select count(*) from public.substations y where pg_temp.sub_key(y.name) = pg_temp.sub_key(i.name)) = 1;',
        'update public.substations s set name = r.new_name from _ren r where r.id = s.id;',
        '',
        '-- trạm chưa có thì thêm',
        'create temp table _new_sub on commit drop as',
        '  select i.* from _imp_sub i where not exists (select 1 from public.substations s where pg_temp.sub_key(s.name) = pg_temp.sub_key(i.name));',
        'insert into public.substations (name, region, voltage_kv) select name, nullif(region, \'\'), voltage_kv from _new_sub;',
        '',
        '-- ngăn: gắn vào trạm cùng khóa tên; ngăn đã có (cùng khóa mã) thì giữ nguyên',
        'create temp table _new_bay on commit drop as',
        '  select distinct on (s.id, pg_temp.vn_key(b.code)) s.id as substation_id, s.name as sub, b.code, b.bay_type',
        '  from _imp_bay b join public.substations s on s.name = b.sub',
        '  where not exists (select 1 from public.bays x where x.substation_id = s.id and pg_temp.vn_key(x.code) = pg_temp.vn_key(b.code))',
        '  order by s.id, pg_temp.vn_key(b.code);',
        'insert into public.bays (substation_id, code, bay_type) select substation_id, code, bay_type from _new_bay;',
        '',
        '-- kết quả',
        "select 'Trạm trong file' as muc, count(*)::text as ket_qua from _imp_sub",
        "union all select 'Trạm đổi tên theo file', count(*)::text from _ren",
        "union all select 'Đổi tên', coalesce(string_agg(old_name || ' → ' || new_name, '; ' order by new_name), '—') from _ren",
        "union all select 'Trạm thêm mới', count(*)::text from _new_sub",
        "union all select 'Tên trạm thêm mới', coalesce(string_agg(name, '; ' order by name), '—') from _new_sub",
        "union all select 'Ngăn lộ trong file', count(*)::text from _imp_bay",
        "union all select 'Ngăn lộ thêm mới', count(*)::text from _new_bay",
        "union all select 'Trạm trùng tên (cần chạy supabase/queries/gop_tram_trung.sql)', coalesce(string_agg(k, '; '), '0') from (",
        '  select string_agg(name, \' = \') as k from public.substations group by pg_temp.sub_key(name) having count(*) > 1) d;',
        '',
        'commit;',
        '',
    ]
    return '\n'.join(L)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('xlsx')
    ap.add_argument('out')
    ap.add_argument('--sheet', default='Cập nhật 2027')
    a = ap.parse_args()
    sys.stdout.reconfigure(encoding='utf-8')
    rows = read(a.xlsx, a.sheet)
    subs = build(rows)
    with open(a.out, 'w', encoding='utf-8', newline='\n') as f:
        f.write(sql(subs, a.sheet))
    print(f'{len(rows)} dòng thiết bị nhất thứ → {len(subs)} trạm, {sum(len(s["bays"]) for s in subs)} ngăn lộ. Đã ghi {a.out}')
    for s in subs:
        if len(s['variants']) > 1:
            print(f'  gộp tên trạm: {" | ".join(s["variants"])} → {s["name"]}')
        for b in s['bays']:
            if len(b['variants']) > 1:
                print(f'  gộp ngăn ({s["name"]}): {" | ".join(b["variants"])} → {b["code"]}')


if __name__ == '__main__':
    main()
