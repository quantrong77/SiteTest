-- =====================================================================================
-- Nhập hiện trường trực tiếp trên app: nhiều người nhập chung một biên bản, trạm có lúc mất sóng.
--   - Văn phòng lập biên bản nháp (save_session), bật giai đoạn hiện trường (field_set_phase 'open') và giao người (field_set_assignees).
--   - Điện thoại gửi TỪNG Ô kèm số cũ (field_push): ô đã bị người khác đổi thì không ghi đè, trả về để người nhập chọn.
--     Mỗi lần sửa có mã do máy tạo (cid): mất sóng gửi lại không ghi hai lần.
--   - Điện thoại hỏi số mới theo số phiên bản (field_pull); lịch sử sửa giữ trong field_edits (ai, lúc nào, số cũ → số mới).
--   - Đang nhập hiện trường thì không lưu đè cả biên bản (chốt chặn trigger): văn phòng chờ "Xong hiện trường" rồi mới lưu.
-- Vai trò mới 'field': xem như viewer, chỉ nhập được ô của biên bản nháp được giao, không lưu / chốt / xóa biên bản.
-- Ô ghi vào app_state.v[khóa] (số liệu biểu mẫu) và app_state.cfg.skip[mục] (hạng mục không thực hiện).
-- Bảng số liệu dạng dài (measurements) không đổi ở đây: văn phòng lưu biên bản thì app dựng lại như mọi lần.
-- =====================================================================================

-- ---------------------------------------------------------------- 1. vai trò 'field'
alter table public.app_users drop constraint if exists app_users_role_check;
alter table public.app_users
  add constraint app_users_role_check check (role in ('none', 'viewer', 'field', 'editor', 'admin'));
comment on column public.app_users.role is
  'none: chờ duyệt (không xem được số liệu); viewer: chỉ xem; field: nhập hiện trường (chỉ ô của biên bản được giao); editor: nhập liệu; admin: quản trị';

-- ---------------------------------------------------------------- 2. giai đoạn hiện trường của biên bản
alter table public.test_sessions
  add column field_phase text check (field_phase in ('open', 'done')),
  add column field_rev bigint not null default 0,
  add column field_reset_rev bigint not null default 0;
comment on column public.test_sessions.field_phase is
  'null: không nhập hiện trường trên app; open: đang nhập ở hiện trường; done: hiện trường báo xong, văn phòng làm tiếp';
comment on column public.test_sessions.field_rev is 'Số phiên bản tăng mỗi lần ghi ô từ hiện trường (điện thoại hỏi số mới theo số này)';
comment on column public.test_sessions.field_reset_rev is
  'Phiên bản lúc mở lại giai đoạn hiện trường: máy có số phiên bản nhỏ hơn phải tải lại cả biên bản';

-- ---------------------------------------------------------------- 3. giao việc
create table public.field_assignments (
  session_id  uuid not null references public.test_sessions (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  assigned_by uuid default auth.uid() references auth.users (id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index field_assignments_user_idx on public.field_assignments (user_id);
alter table public.field_assignments enable row level security;
create policy field_assignments_read on public.field_assignments for select to authenticated
  using (user_id = auth.uid() or public.can_edit());
create policy field_assignments_write on public.field_assignments for all to authenticated
  using (public.can_edit()) with check (public.can_edit());

-- ---------------------------------------------------------------- 4. lịch sử sửa ô (chỉ ghi qua field_push)
create table public.field_edits (
  id         bigint generated always as identity primary key,
  session_id uuid not null references public.test_sessions (id) on delete cascade,
  rev        bigint not null,
  client_id  text not null,                      -- mã lần sửa do máy tạo: gửi lại không ghi hai lần
  k          text not null,                      -- 'v:<khóa ô>' | 'skip:<mã hạng mục>'
  old_val    text,
  new_val    text,
  user_id    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (session_id, client_id)
);
create index field_edits_session_rev_idx on public.field_edits (session_id, rev);
create index field_edits_session_k_idx on public.field_edits (session_id, k, rev);
alter table public.field_edits enable row level security;

-- Được nhập biên bản này: văn phòng (editor / admin) hoặc người hiện trường được giao
create or replace function public.field_can_access(p_session_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.can_edit()
      or (public.current_role_name() = 'field'
          and exists (select 1 from public.field_assignments a where a.session_id = p_session_id and a.user_id = auth.uid()));
$$;

create policy field_edits_read on public.field_edits for select to authenticated
  using (public.field_can_access(session_id));
-- không có chính sách insert / update / delete: chỉ field_push (security definer) ghi được

-- ---------------------------------------------------------------- 5. chốt chặn: đang nhập hiện trường thì không lưu đè cả biên bản
create or replace function public.guard_field_session() returns trigger
language plpgsql as $$
begin
  if old.field_phase = 'open' and new.app_state is distinct from old.app_state
     and coalesce(current_setting('app.field_push', true), '') <> '1' then
    raise exception 'Biên bản đang nhập ở hiện trường: chờ báo Xong hiện trường (hoặc kết thúc giai đoạn hiện trường) rồi mới lưu cả biên bản'
      using errcode = '55006';
  end if;
  return new;
end $$;
create trigger test_sessions_field_guard before update on public.test_sessions
  for each row execute function public.guard_field_session();

-- ---------------------------------------------------------------- 6. gửi ô từ hiện trường
-- p_edits: [{ cid, k: 'v:<khóa>' | 'skip:<mục>', old, val, force }] — old = số máy thấy lúc sửa; skip: val '1' = không thực hiện, '' = thực hiện.
-- Trả về { ok, rev, applied: [cid], conflicts: [{ cid, k, cur, val, by, at }], errors: [{ cid, k, message }] }
--   hoặc { ok: false, code: BAD_INPUT | NOT_FOUND | FINAL | CLOSED | NOT_FIELD, message }.
create or replace function public.field_push(p_session_id uuid, p_edits jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.test_sessions;
  st jsonb;
  e jsonb;
  v_cid text; v_k text; v_kind text; v_name text; v_cur text; v_old text; v_val text;
  v_rev bigint;
  v_by text; v_at timestamptz;
  applied jsonb := '[]'::jsonb;
  conflicts jsonb := '[]'::jsonb;
  errors jsonb := '[]'::jsonb;
begin
  if not public.field_can_access(p_session_id) then
    raise exception 'Không có quyền nhập biên bản này' using errcode = '42501';
  end if;
  if p_edits is null or jsonb_typeof(p_edits) <> 'array' or jsonb_array_length(p_edits) > 500 then
    return jsonb_build_object('ok', false, 'code', 'BAD_INPUT', 'message', 'Danh sách ô gửi lên không hợp lệ (tối đa 500 ô một lần)');
  end if;
  select * into s from public.test_sessions where id = p_session_id for update;
  if s.id is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Không thấy biên bản (đã bị xóa?)');
  end if;
  if s.status <> 'draft' then
    return jsonb_build_object('ok', false, 'code', 'FINAL', 'message', 'Biên bản đã chốt hoặc đã được thay thế: không nhập thêm từ hiện trường');
  end if;
  if s.field_phase is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_FIELD', 'message', 'Biên bản không ở giai đoạn nhập hiện trường');
  end if;
  if s.field_phase <> 'open' and not public.can_edit() then
    return jsonb_build_object('ok', false, 'code', 'CLOSED', 'message', 'Biên bản đã báo xong hiện trường: văn phòng mở lại thì mới nhập tiếp');
  end if;

  st := coalesce(s.app_state, '{}'::jsonb);
  if jsonb_typeof(st -> 'v') is distinct from 'object' then st := jsonb_set(st, '{v}', '{}'::jsonb); end if;
  v_rev := s.field_rev;

  for e in select x from jsonb_array_elements(p_edits) as t(x) loop
    v_cid := e ->> 'cid'; v_k := e ->> 'k';
    v_val := coalesce(e ->> 'val', ''); v_old := coalesce(e ->> 'old', '');
    if v_cid is null or length(v_cid) not between 1 and 64 or v_k is null or v_k !~ '^(v|skip):[A-Za-z0-9_.:\-]{1,200}$'
       or length(v_val) > 4000 then
      errors := errors || jsonb_build_object('cid', v_cid, 'k', v_k, 'message', 'Ô không hợp lệ');
      continue;
    end if;
    -- gửi lại sau khi mất sóng: lần sửa này đã ghi rồi
    if exists (select 1 from public.field_edits f where f.session_id = p_session_id and f.client_id = v_cid) then
      applied := applied || to_jsonb(v_cid);
      continue;
    end if;
    v_kind := split_part(v_k, ':', 1);
    v_name := substr(v_k, length(v_kind) + 2);
    if v_kind = 'v' then
      v_cur := coalesce(st -> 'v' ->> v_name, '');
    else
      v_val := case when v_val in ('', '0', 'false') then '' else '1' end;
      v_old := case when v_old in ('', '0', 'false') then '' else '1' end;
      v_cur := case when (st #> array['cfg', 'skip', v_name]) = 'true'::jsonb then '1' else '' end;
    end if;
    if v_cur = v_val then                      -- hai người nhập cùng số: coi như đã ghi
      applied := applied || to_jsonb(v_cid);
      continue;
    end if;
    if v_cur <> v_old and not coalesce((e ->> 'force')::boolean, false) then
      select coalesce(nullif(u.full_name, ''), u.email), f.created_at into v_by, v_at
        from public.field_edits f left join public.app_users u on u.user_id = f.user_id
       where f.session_id = p_session_id and f.k = v_k order by f.rev desc limit 1;
      conflicts := conflicts || jsonb_build_object('cid', v_cid, 'k', v_k, 'cur', v_cur, 'val', v_val, 'by', v_by, 'at', v_at);
      continue;
    end if;
    v_rev := v_rev + 1;
    if v_kind = 'v' then
      st := case when v_val = '' then st #- array['v', v_name] else jsonb_set(st, array['v', v_name], to_jsonb(v_val)) end;
    else
      if jsonb_typeof(st -> 'cfg') is distinct from 'object' then st := jsonb_set(st, '{cfg}', '{}'::jsonb); end if;
      if jsonb_typeof(st #> '{cfg,skip}') is distinct from 'object' then st := jsonb_set(st, '{cfg,skip}', '{}'::jsonb); end if;
      st := case when v_val = '' then st #- array['cfg', 'skip', v_name] else jsonb_set(st, array['cfg', 'skip', v_name], 'true'::jsonb) end;
    end if;
    insert into public.field_edits (session_id, rev, client_id, k, old_val, new_val, user_id)
    values (p_session_id, v_rev, v_cid, v_k, v_cur, v_val, auth.uid());
    applied := applied || to_jsonb(v_cid);
  end loop;

  if v_rev <> s.field_rev then
    perform set_config('app.field_push', '1', true);
    update public.test_sessions set app_state = st, field_rev = v_rev where id = p_session_id;
    perform set_config('app.field_push', '', true);
  end if;
  return jsonb_build_object('ok', true, 'rev', v_rev, 'applied', applied, 'conflicts', conflicts, 'errors', errors);
end $$;

-- ---------------------------------------------------------------- 7. lấy số mới
-- p_since = số phiên bản máy đang có. 0 / null / cũ hơn lần mở lại → trả cả biên bản (full: true, app_state).
-- Còn lại: { changes: [{ k, val, rev, by, at }] } — giá trị mới nhất của mỗi ô đổi sau p_since.
create or replace function public.field_pull(p_session_id uuid, p_since bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  s public.test_sessions;
  ch jsonb;
begin
  if not public.field_can_access(p_session_id) then
    raise exception 'Không có quyền xem biên bản này' using errcode = '42501';
  end if;
  select * into s from public.test_sessions where id = p_session_id;
  if s.id is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Không thấy biên bản (đã bị xóa?)');
  end if;
  if coalesce(p_since, 0) <= 0 or p_since < s.field_reset_rev or p_since > s.field_rev then
    return jsonb_build_object('ok', true, 'full', true, 'rev', s.field_rev, 'phase', s.field_phase, 'status', s.status,
      'app_state', s.app_state, 'updated_at', s.updated_at);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('k', x.k, 'val', x.new_val, 'rev', x.rev, 'by', x.who, 'at', x.created_at) order by x.rev), '[]'::jsonb)
    into ch
    from (select distinct on (f.k) f.k, f.new_val, f.rev, f.created_at, coalesce(nullif(u.full_name, ''), u.email) as who
            from public.field_edits f left join public.app_users u on u.user_id = f.user_id
           where f.session_id = p_session_id and f.rev > p_since
           order by f.k, f.rev desc) x;
  return jsonb_build_object('ok', true, 'full', false, 'rev', s.field_rev, 'phase', s.field_phase, 'status', s.status, 'changes', ch);
end $$;

-- ---------------------------------------------------------------- 8. danh sách phiếu hiện trường
-- Người hiện trường: biên bản nháp được giao. Văn phòng: p_all = true → mọi biên bản nháp đang ở giai đoạn hiện trường.
create or replace function public.field_my_jobs(p_all boolean default false)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(j order by j ->> 'substation', j ->> 'bay', j ->> 'serial_no'), '[]'::jsonb)
  from (
    select jsonb_build_object(
      'id', t.id, 'equipment_id', e.id, 'class_code', e.class_code, 'serial_no', e.serial_no, 'name', e.name,
      'substation', s.name, 'bay', b.code, 'kind', t.kind, 'test_date', t.test_date, 'report_no', t.report_no,
      'template_code', t.template_code, 'phase', t.field_phase, 'rev', t.field_rev, 'updated_at', t.updated_at,
      'assignees', (select coalesce(jsonb_agg(coalesce(nullif(u.full_name, ''), u.email) order by u.full_name), '[]'::jsonb)
                      from public.field_assignments a join public.app_users u on u.user_id = a.user_id where a.session_id = t.id)) as j
    from public.test_sessions t
    join public.equipment e on e.id = t.equipment_id
    left join public.bays b on b.id = coalesce(t.bay_id, e.bay_id)
    left join public.substations s on s.id = coalesce(b.substation_id, e.substation_id)
    where t.field_phase is not null and t.status = 'draft'
      and public.current_role_name() in ('field', 'editor', 'admin')
      and ((p_all and public.can_edit())
           or exists (select 1 from public.field_assignments a where a.session_id = t.id and a.user_id = auth.uid()))
    limit 500
  ) q;
$$;

-- ---------------------------------------------------------------- 9. đổi giai đoạn
-- 'done': người được giao hoặc văn phòng (từ 'open'). 'open' (bật / mở lại) và null (bỏ giai đoạn hiện trường): chỉ văn phòng.
create or replace function public.field_set_phase(p_session_id uuid, p_phase text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.test_sessions;
begin
  if p_phase is not null and p_phase not in ('open', 'done') then
    return jsonb_build_object('ok', false, 'code', 'BAD_INPUT', 'message', 'Giai đoạn chỉ là open, done hoặc null');
  end if;
  if not public.field_can_access(p_session_id) or (not public.can_edit() and p_phase is distinct from 'done') then
    raise exception 'Không có quyền đổi giai đoạn hiện trường của biên bản này' using errcode = '42501';
  end if;
  select * into s from public.test_sessions where id = p_session_id for update;
  if s.id is null then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Không thấy biên bản (đã bị xóa?)');
  end if;
  if s.status <> 'draft' and p_phase = 'open' then
    return jsonb_build_object('ok', false, 'code', 'FINAL', 'message', 'Biên bản đã chốt: không mở lại nhập hiện trường');
  end if;
  if p_phase = 'done' and s.field_phase is distinct from 'open' then
    return jsonb_build_object('ok', false, 'code', 'BAD_INPUT', 'message', 'Biên bản không ở trạng thái đang nhập hiện trường');
  end if;
  if p_phase = 'open' and s.field_phase is distinct from 'open' then
    -- mở lại: văn phòng có thể đã lưu cả biên bản → máy hiện trường phải tải lại toàn bộ
    update public.test_sessions set field_phase = 'open', field_rev = s.field_rev + 1, field_reset_rev = s.field_rev + 1
     where id = p_session_id;
  else
    update public.test_sessions set field_phase = p_phase where id = p_session_id;
  end if;
  return jsonb_build_object('ok', true, 'phase', p_phase,
    'rev', (select field_rev from public.test_sessions where id = p_session_id));
end $$;

-- ---------------------------------------------------------------- 10. giao người (văn phòng)
-- Thay toàn bộ danh sách người được giao. Chỉ giao cho tài khoản field / editor / admin.
create or replace function public.field_set_assignees(p_session_id uuid, p_users uuid[])
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  bad int;
begin
  if not public.can_edit() then
    raise exception 'Không có quyền giao việc' using errcode = '42501';
  end if;
  if not exists (select 1 from public.test_sessions where id = p_session_id) then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Không thấy biên bản (đã bị xóa?)');
  end if;
  select count(*) into bad from unnest(coalesce(p_users, '{}'::uuid[])) as x(id)
   where public.field_role_of(x.id) not in ('field', 'editor', 'admin');
  if bad > 0 then
    return jsonb_build_object('ok', false, 'code', 'BAD_INPUT', 'message', 'Có người chưa được cấp quyền nhập (cần vai trò hiện trường, nhập liệu hoặc quản trị)');
  end if;
  delete from public.field_assignments where session_id = p_session_id and not (user_id = any (coalesce(p_users, '{}'::uuid[])));
  insert into public.field_assignments (session_id, user_id)
    select p_session_id, x.id from unnest(coalesce(p_users, '{}'::uuid[])) as x(id)
  on conflict do nothing;
  return jsonb_build_object('ok', true, 'n', (select count(*) from public.field_assignments where session_id = p_session_id));
end $$;

-- Vai trò của một người (app_users chỉ cho đọc dòng của mình): dùng khi giao việc
create or replace function public.field_role_of(p_user uuid) returns text
language sql stable security definer set search_path = public as $$
  select case when public.can_edit() then coalesce((select role from public.app_users where user_id = p_user), 'none') else 'none' end;
$$;

-- Người giao được việc (cho văn phòng chọn): tài khoản field / editor / admin
create or replace function public.field_people()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', u.user_id, 'name', coalesce(nullif(u.full_name, ''), u.email), 'email', u.email, 'role', u.role)
                  order by u.role <> 'field', coalesce(nullif(u.full_name, ''), u.email)), '[]'::jsonb)
  from public.app_users u
  where public.can_edit() and u.role in ('field', 'editor', 'admin');
$$;

-- ---------------------------------------------------------------- quyền gọi hàm
revoke execute on function public.field_can_access(uuid) from public, anon;
revoke execute on function public.field_push(uuid, jsonb) from public, anon;
revoke execute on function public.field_pull(uuid, bigint) from public, anon;
revoke execute on function public.field_my_jobs(boolean) from public, anon;
revoke execute on function public.field_set_phase(uuid, text) from public, anon;
revoke execute on function public.field_set_assignees(uuid, uuid[]) from public, anon;
revoke execute on function public.field_role_of(uuid) from public, anon;
revoke execute on function public.field_people() from public, anon;
grant execute on function public.field_can_access(uuid) to authenticated;
grant execute on function public.field_push(uuid, jsonb) to authenticated;
grant execute on function public.field_pull(uuid, bigint) to authenticated;
grant execute on function public.field_my_jobs(boolean) to authenticated;
grant execute on function public.field_set_phase(uuid, text) to authenticated;
grant execute on function public.field_set_assignees(uuid, uuid[]) to authenticated;
grant execute on function public.field_role_of(uuid) to authenticated;
grant execute on function public.field_people() to authenticated;
