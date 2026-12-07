-- =====================================================================================
-- Duyệt tài khoản mới: người đăng ký (email hoặc Google) ở trạng thái 'none' (chờ duyệt) — không xem được số liệu
-- cho tới khi admin cấp quyền viewer / editor / admin trên trang CSDL của app.
-- Tài khoản đã có giữ nguyên vai trò. Các chính sách đọc dữ liệu đã dùng current_role_name() <> 'none' nên không cần sửa.
-- =====================================================================================

alter table public.app_users drop constraint if exists app_users_role_check;
alter table public.app_users
  add constraint app_users_role_check check (role in ('none', 'viewer', 'editor', 'admin')),
  alter column role set default 'none',
  add column if not exists role_changed_at timestamptz,
  add column if not exists role_changed_by uuid references auth.users (id) on delete set null;

comment on column public.app_users.role is
  'none: chờ duyệt (không xem được số liệu); viewer: chỉ xem; editor: nhập liệu; admin: quản trị';

-- Ghi lại ai đổi quyền, lúc nào; không cho bỏ admin cuối cùng (tránh khóa hệ thống)
create or replace function public.guard_app_user_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.role is distinct from old.role then
    new.role_changed_at := now();
    new.role_changed_by := auth.uid();
  end if;
  if old.role = 'admin' and (tg_op = 'DELETE' or new.role <> 'admin')
     and not exists (select 1 from public.app_users where role = 'admin' and user_id <> old.user_id) then
    raise exception 'Phải còn ít nhất một tài khoản quản trị' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

drop trigger if exists app_users_role_guard on public.app_users;
create trigger app_users_role_guard before update or delete on public.app_users
  for each row execute function public.guard_app_user_role();
