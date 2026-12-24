-- Khôi phục từ bản sao lưu JSON (X44). Trang "Sao lưu dữ liệu" (admin) đọc tệp .zip / .json của bản sao lưu (X43) rồi gửi từng đợt dòng
-- của từng bảng vào hàm này. CHỈ THÊM dòng còn thiếu: dòng trùng khóa (đã có trong CSDL) giữ nguyên, không ghi đè, không xóa.
--  - Giữ nguyên id cũ, kể cả cột id tự tăng (overriding system value); sau khi nạp, đẩy bộ đếm id lên quá id lớn nhất.
--  - Tạm tắt trigger của bảng trong lúc nạp (lịch sử vị trí, khóa hiện trường, updated_at…) để dữ liệu giữ đúng như lúc sao lưu.
--    Ràng buộc khóa ngoại vẫn kiểm tra: dòng thiếu dòng cha trả về trong "retry" để trang gửi lại sau.
--  - Cột tham chiếu tài khoản (auth.users) mà tài khoản không còn: cột "on delete set null" để trống; cột bắt buộc → bỏ dòng.
--  - p_dry = true: chỉ đếm (theo khóa chính) số dòng sẽ thêm / đã có, không ghi gì.
-- File chạy lại được nhiều lần.

create or replace function public.backup_restore_rows(p_table text, p_rows jsonb, p_dry boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  allowed constant text[] := array['equipment_classes', 'substations', 'bays', 'equipment', 'equipment_location', 'equipment_groups',
    'equipment_group_members', 'test_sessions', 'measurements', 'test_findings', 'documents', 'field_assignments', 'field_edits',
    'criteria_overrides', 'maker_criteria', 'bushing_k_tables', 'workflow_guides', 'library_docs', 'app_users'];
  reg regclass;
  tcols text[];
  ucols_null text[];
  ucols_req text[];
  pk text[];
  keys text[];
  cols text;
  rows jsonb := '[]'::jsonb;
  r jsonb;
  c text;
  drop_row boolean;
  total int := 0;
  n_nouser int := 0;
  n_nulled int := 0;
  n_ins int := 0;
  n_new int := 0;
  n int;
  retry jsonb := '[]'::jsonb;
  errs jsonb := '{}'::jsonb;
  ins_sql text;
  seq text;
  idc text;
  mx bigint;
begin
  if not public.is_admin() then raise exception 'Chỉ admin' using errcode = '42501'; end if;
  if p_table is null or not (p_table = any (allowed)) then raise exception 'Bảng không được khôi phục: %', p_table using errcode = '22023'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception 'Dữ liệu phải là mảng các dòng' using errcode = '22023'; end if;
  reg := format('public.%I', p_table)::regclass;

  -- cột tự sinh (generated … stored, vd report_no_norm) tự tính lại, không ghi
  select array_agg(attname::text order by attnum) into tcols from pg_attribute where attrelid = reg and attnum > 0 and not attisdropped and attgenerated = '';
  select array_agg(a.attname::text) filter (where k.confdeltype = 'n'), array_agg(a.attname::text) filter (where k.confdeltype <> 'n')
    into ucols_null, ucols_req
    from pg_constraint k join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
   where k.contype = 'f' and k.conrelid = reg and k.confrelid = 'auth.users'::regclass;
  select array_agg(a.attname::text order by array_position(i.indkey::int2[], a.attnum)) into pk
    from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
   where i.indrelid = reg and i.indisprimary;

  -- Cột tài khoản: tài khoản không còn → để trống (set null) hoặc bỏ dòng (bắt buộc)
  for r in select value from jsonb_array_elements(p_rows) loop
    total := total + 1;
    if jsonb_typeof(r) <> 'object' then continue; end if;
    drop_row := false;
    foreach c in array coalesce(ucols_req, '{}') loop
      if r ? c and jsonb_typeof(r -> c) = 'string' and not exists (select 1 from auth.users u where u.id = (r ->> c)::uuid) then drop_row := true; end if;
    end loop;
    if drop_row then n_nouser := n_nouser + 1; continue; end if;
    foreach c in array coalesce(ucols_null, '{}') loop
      if r ? c and jsonb_typeof(r -> c) = 'string' and not exists (select 1 from auth.users u where u.id = (r ->> c)::uuid) then
        r := jsonb_set(r, array[c], 'null'::jsonb); n_nulled := n_nulled + 1;
      end if;
    end loop;
    rows := rows || jsonb_build_array(r);
  end loop;

  -- Chỉ nạp cột có trong cả bản sao lưu và bảng hiện tại (cột mới thêm sau → giá trị mặc định)
  select array_agg(k order by array_position(tcols, k)) into keys
    from (select distinct jsonb_object_keys(value) k from jsonb_array_elements(rows)) s where k = any (tcols);
  if keys is null or jsonb_array_length(rows) = 0 then
    return jsonb_build_object('table', p_table, 'total', total, 'inserted', 0, 'existing', 0, 'nouser', n_nouser, 'nulled', n_nulled, 'retry', '[]'::jsonb, 'errors', '{}'::jsonb);
  end if;
  select string_agg(quote_ident(k), ', ') into cols from unnest(keys) k;

  if p_dry then
    if pk is null then n_new := jsonb_array_length(rows);
    else
      execute format('select count(*) from jsonb_populate_recordset(null::public.%I, $1) r where not exists (select 1 from public.%I t where (%s) = (%s))',
        p_table, p_table, (select string_agg('t.' || quote_ident(k), ', ') from unnest(pk) k), (select string_agg('r.' || quote_ident(k), ', ') from unnest(pk) k))
        into n_new using rows;
    end if;
    return jsonb_build_object('table', p_table, 'total', total, 'inserted', n_new, 'existing', jsonb_array_length(rows) - n_new,
      'nouser', n_nouser, 'nulled', n_nulled, 'retry', '[]'::jsonb, 'errors', '{}'::jsonb, 'dry', true);
  end if;

  ins_sql := format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing',
    p_table, cols, cols, p_table);
  execute format('alter table public.%I disable trigger user', p_table);
  begin
    execute ins_sql using rows;
    get diagnostics n_ins = row_count;
  exception when others then
    -- Một dòng lỗi (thường là thiếu dòng cha) làm hỏng cả đợt → nạp từng dòng, ghi lại dòng lỗi
    n_ins := 0;
    for r in select value from jsonb_array_elements(rows) loop
      begin
        execute ins_sql using jsonb_build_array(r);
        get diagnostics n = row_count;
        n_ins := n_ins + n;
      exception
        when foreign_key_violation then retry := retry || jsonb_build_array(r);
        when others then errs := jsonb_set(errs, array[sqlerrm], to_jsonb(coalesce((errs ->> sqlerrm)::int, 0) + 1));
      end;
    end loop;
  end;
  execute format('alter table public.%I enable trigger user', p_table);

  -- Cột id tự tăng: bộ đếm vượt id lớn nhất để dòng tạo sau không trùng id đã nạp
  for idc in select attname::text from pg_attribute where attrelid = reg and attnum > 0 and not attisdropped and attidentity <> '' loop
    seq := pg_get_serial_sequence(format('public.%I', p_table), idc);
    if seq is not null then
      execute format('select max(%I) from public.%I', idc, p_table) into mx;
      if mx is not null then perform setval(seq, mx, true); end if;
    end if;
  end loop;

  return jsonb_build_object('table', p_table, 'total', total, 'inserted', n_ins,
    'existing', jsonb_array_length(rows) - n_ins - jsonb_array_length(retry) - coalesce((select sum(value::int) from jsonb_each_text(errs)), 0),
    'nouser', n_nouser, 'nulled', n_nulled, 'retry', retry, 'errors', errs);
end $$;
revoke execute on function public.backup_restore_rows(text, jsonb, boolean) from public, anon;
grant execute on function public.backup_restore_rows(text, jsonb, boolean) to authenticated;
