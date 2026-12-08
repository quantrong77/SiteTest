-- =====================================================================================
-- C107 GĐ 1.4 — Tiêu chuẩn theo hãng (docs/KE_HOACH_THIET_BI.md, mục "R cách điện thứ cấp TI, TU").
-- Giới hạn do nhà sản xuất quy định, theo hãng / kiểu / cấp điện áp. App tra theo thứ tự:
--   giới hạn nhập riêng cho thiết bị → dòng khớp nhất ở bảng này → ngưỡng QĐ 1901 (bảng criteria_overrides / mã nguồn).
-- maker        : tên hãng, nhiều tên cách nhau dấu phẩy (vd 'ABB, Hitachi'); khớp không phân biệt hoa thường, theo từ.
-- model_pattern: tiền tố kiểu máy cách nhau dấu phẩy (vd 'CA, UT, KA'); null = mọi kiểu của hãng.
-- voltage_kv   : cấp điện áp; null = mọi cấp.
-- key          : khóa giới hạn (vd SEC_IR_MIN = R cách điện cuộn thứ cấp tối thiểu, MΩ).
-- Mọi người dùng đã đăng nhập được đọc; chỉ admin thêm / sửa / xóa. Chạy lại an toàn (idempotent).
-- =====================================================================================

create table if not exists public.maker_criteria (
  id             uuid primary key default gen_random_uuid(),
  class_code     text not null references public.equipment_classes (code),
  maker          text not null check (btrim(maker) <> ''),
  model_pattern  text,
  voltage_kv     numeric check (voltage_kv is null or voltage_kv > 0),
  key            text not null check (key ~ '^[A-Z0-9_]+$'),
  value          numeric not null,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  updated_by     uuid default auth.uid() references auth.users (id) on delete set null
);
create unique index if not exists maker_criteria_uq on public.maker_criteria
  (class_code, lower(btrim(maker)), lower(coalesce(btrim(model_pattern), '')), coalesce(voltage_kv, -1), key);
drop trigger if exists maker_criteria_touch on public.maker_criteria;
create trigger maker_criteria_touch before update on public.maker_criteria
  for each row execute function public.touch_updated_at();

comment on table public.maker_criteria is
  'Tiêu chuẩn theo hãng: giới hạn của nhà sản xuất theo hãng / kiểu / cấp điện áp (vd R cách điện cuộn thứ cấp TI, TU). App dùng khi thiết bị không có giới hạn nhập riêng; không khớp dòng nào thì dùng QĐ 1901.';

alter table public.maker_criteria enable row level security;
drop policy if exists maker_criteria_read on public.maker_criteria;
create policy maker_criteria_read on public.maker_criteria for select to authenticated
  using (public.current_role_name() <> 'none');
drop policy if exists maker_criteria_admin on public.maker_criteria;
create policy maker_criteria_admin on public.maker_criteria for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.maker_criteria to authenticated;

-- Giá trị mặc định: R cách điện cuộn thứ cấp theo hãng (đo 1000 V DC; thiết bị dưới 1 kV đo 500 V DC).
-- Dòng đã có (kể cả đã sửa giá trị) giữ nguyên.
insert into public.maker_criteria (class_code, maker, model_pattern, key, value, note) values
  ('TI', 'ABB, Hitachi', 'IMB',                'SEC_IR_MIN',    1, 'Giới hạn NSX'),
  ('TI', 'Arteche',      'CA, UT, KA',         'SEC_IR_MIN',  200, 'Giới hạn NSX'),
  ('TI', 'Emek',         null,                 'SEC_IR_MIN',   50, 'Giới hạn NSX (kiểu mới)'),
  ('TI', 'Sieyuan',      'LVB',                'SEC_IR_MIN', 3000, 'Giới hạn NSX (kiểu mới)'),
  ('TI', 'Areva',        'IT',                 'SEC_IR_MIN',   50, 'Giới hạn NSX'),
  ('TI', 'GE',           'IOSK',               'SEC_IR_MIN',   25, 'Giới hạn NSX'),
  ('TU', 'ABB, Hitachi', 'WN, WP, WS, KN, KP', 'SEC_IR_MIN',    5, 'Giới hạn NSX'),
  ('TU', 'Arteche',      'DDB, DFK, DDN, DFN', 'SEC_IR_MIN',  200, 'Giới hạn NSX'),
  ('TU', 'Sieyuan',      'TYD',                'SEC_IR_MIN', 1000, 'Giới hạn NSX (kiểu mới)'),
  ('TU', 'Areva',        'CCV',                'SEC_IR_MIN',   50, 'Giới hạn NSX'),
  ('TU', 'Alstom',       'CCV',                'SEC_IR_MIN',   25, 'Giới hạn NSX'),
  ('TU', 'GE',           'CCV',                'SEC_IR_MIN',   50, 'Giới hạn NSX')
on conflict do nothing;
