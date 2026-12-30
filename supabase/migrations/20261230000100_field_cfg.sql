-- =====================================================================================
-- Nhập hiện trường: gửi cả cấu hình thiết bị (cuộn đặt OLTC, phép đo cuộn cao áp, số cuộn nhị thứ…).
-- Trước đây field_push chỉ nhận ô số liệu ('v:…') và hạng mục bỏ ('skip:…'): hiện trường đổi cấu hình thì văn phòng không
-- thấy, số nhập theo cấu hình mới bị ẩn trên biểu mẫu. Chủ dự án duyệt 30/12/2026: hiện trường được đổi cấu hình.
--   - Khóa mới 'cfg:<tên>', giá trị là JSON; ghi vào app_state.cfg[tên]. Xung đột, gửi lại, lịch sử như ô số liệu.
--   - field_pull trả thêm cfg: true để app biết CSDL đã nhận được cấu hình.
-- Chỉ thay nội dung hai hàm; không đổi bảng, không đổi dữ liệu, quyền gọi hàm giữ nguyên. App bản cũ vẫn dùng được.
-- =====================================================================================

create or replace function public.field_push(p_session_id uuid, p_edits jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.test_sessions;
  st jsonb;
  e jsonb;
  v_cid text; v_k text; v_kind text; v_name text; v_cur text; v_old text; v_val text;
  v_rev bigint;
  v_json jsonb;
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
    if v_cid is null or length(v_cid) not between 1 and 64 or v_k is null or v_k !~ '^(v|skip|cfg):[A-Za-z0-9_.:\-]{1,200}$'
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
    elsif v_kind = 'cfg' then
      -- cấu hình thiết bị: giá trị JSON, so theo nội dung (jsonb), không theo chữ
      begin
        if v_name !~ '^[A-Za-z][A-Za-z0-9_]{0,40}$' or v_name = 'skip' or v_name ~ '^(layout|bayId|pick[A-Z].*|eqClaim|eqTempSn)$' then
          raise exception 'khóa cấu hình không nhận';
        end if;
        v_json := case when v_val = '' then null else v_val::jsonb end;
        v_val := coalesce(v_json::text, '');
        v_old := case when v_old = '' then '' else (v_old::jsonb)::text end;
      exception when others then
        errors := errors || jsonb_build_object('cid', v_cid, 'k', v_k, 'message', 'Cấu hình không hợp lệ');
        continue;
      end;
      v_cur := coalesce((st #> array['cfg', v_name])::text, '');
      -- biên bản lưu trước khi có khóa này: app dùng mặc định, CSDL chưa ghi → không coi là người khác đã sửa
      if v_cur = '' then v_old := ''; end if;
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
    elsif v_kind = 'cfg' then
      if jsonb_typeof(st -> 'cfg') is distinct from 'object' then st := jsonb_set(st, '{cfg}', '{}'::jsonb); end if;
      st := case when v_json is null then st #- array['cfg', v_name] else jsonb_set(st, array['cfg', v_name], v_json) end;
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
      'cfg', true, 'app_state', s.app_state, 'updated_at', s.updated_at);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('k', x.k, 'val', x.new_val, 'rev', x.rev, 'by', x.who, 'at', x.created_at) order by x.rev), '[]'::jsonb)
    into ch
    from (select distinct on (f.k) f.k, f.new_val, f.rev, f.created_at, coalesce(nullif(u.full_name, ''), u.email) as who
            from public.field_edits f left join public.app_users u on u.user_id = f.user_id
           where f.session_id = p_session_id and f.rev > p_since
           order by f.k, f.rev desc) x;
  return jsonb_build_object('ok', true, 'full', false, 'rev', s.field_rev, 'phase', s.field_phase, 'status', s.status, 'cfg', true, 'changes', ch);
end $$;
