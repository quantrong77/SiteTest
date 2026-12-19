-- Chống trùng biên bản thí nghiệm hiện trường (docs/hieu_chinh_trung.md).
-- Mặc định mỗi thiết bị một biên bản cho một số BB / một ngày: lưu lại thì CẬP NHẬT. Ngoại lệ:
--   - lần thí nghiệm thứ 2+ trong cùng ngày (day_seq > 1) — bắt buộc ghi lý do;
--   - thay thế bản cũ (status 'superseded', superseded_by → bản mới) — không xóa.
-- Không áp dụng cho kind = 'FAT' (số liệu xuất xưởng, luồng importFactory giữ nguyên).
-- App lưu biên bản hiện trường chỉ qua hàm save_session (một giao dịch, khóa theo thiết bị + ngày).
--
-- TRƯỚC KHI CHẠY: dọn các bản đang trùng (supabase/queries/trung_bien_ban.sql liệt kê). Còn trùng thì migration dừng ở bước 0.

-- ---------------------------------------------------------------- 0. dừng nếu còn trùng
do $$
declare n_day int; n_no int;
begin
  select count(*) into n_day from (
    select 1 from public.test_sessions where kind <> 'FAT'
    group by equipment_id, test_date having count(*) > 1) x;
  select count(*) into n_no from (
    select 1 from public.test_sessions
    where kind <> 'FAT' and nullif(upper(regexp_replace(coalesce(report_no, ''), '\s', '', 'g')), '') is not null
    group by equipment_id, upper(regexp_replace(report_no, '\s', '', 'g')) having count(*) > 1) x;
  if n_day > 0 or n_no > 0 then
    raise exception 'Còn % nhóm trùng (thiết bị + ngày) và % nhóm trùng (thiết bị + số BB) — chạy supabase/queries/trung_bien_ban.sql, dọn rồi chạy lại', n_day, n_no;
  end if;
end $$;

-- ---------------------------------------------------------------- 1–3. cột mới
alter table public.test_sessions
  add column report_no_norm text generated always as
    (nullif(upper(regexp_replace(coalesce(report_no, ''), '\s', '', 'g')), '')) stored,
  add column day_seq smallint not null default 1,
  add column same_day_reason text,
  add column superseded_by uuid references public.test_sessions (id) on delete set null,
  add constraint ck_day_seq_pos check (day_seq >= 1),
  add constraint ck_day_seq_reason check (day_seq = 1 or coalesce(trim(same_day_reason), '') <> '');
comment on column public.test_sessions.report_no_norm is 'Số biên bản chuẩn hóa (bỏ khoảng trắng, chữ hoa) — khóa chống trùng';
comment on column public.test_sessions.day_seq is 'Lần thí nghiệm thứ mấy trong ngày của thiết bị (1 = lần chính; > 1 cần same_day_reason)';
comment on column public.test_sessions.superseded_by is 'Bản thay thế bản này (status = superseded) — bản cũ giữ lại, không xóa';

-- trạng thái thêm 'superseded': tìm ràng buộc CHECK trên cột status theo định nghĩa (tên do Postgres tự đặt)
do $$
declare c text;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.test_sessions'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) ~ '\mstatus\M' and pg_get_constraintdef(oid) ~ 'draft' loop
    execute format('alter table public.test_sessions drop constraint %I', c);
  end loop;
end $$;
alter table public.test_sessions add constraint test_sessions_status_check check (status in ('draft', 'final', 'superseded'));

-- ---------------------------------------------------------------- 4. khóa duy nhất (bỏ qua FAT và bản đã thay thế)
-- Một số BB có thể gồm nhiều máy (tổ 3 máy một pha) → khóa luôn gồm equipment_id.
create unique index ux_ts_report on public.test_sessions (equipment_id, report_no_norm)
  where report_no_norm is not null and kind <> 'FAT' and status <> 'superseded';
create unique index ux_ts_day on public.test_sessions (equipment_id, test_date, day_seq)
  where kind <> 'FAT' and status <> 'superseded';

-- ---------------------------------------------------------------- 6. view: xu hướng bỏ bản đã thay thế
drop view if exists public.v_trend_delta;

create or replace view public.v_trend as
select m.id, m.equipment_id, e.serial_no, e.class_code, e.name as equipment_name, e.position,
       ts.id as session_id, ts.kind, ts.test_date, ts.report_no, ts.status as session_status,
       m.item, m.param, m.config, m.phase, m.tap,
       m.value, m.value_text, m.unit, m.temp_c, m.value_norm, m.norm_temp_c,
       coalesce(m.value_norm, m.value) as value_cmp,
       case when m.value_norm is not null then 'norm' else 'raw' end as cmp_basis,
       m.status, m.note,
       ts.baseline_reset
from public.measurements m
join public.test_sessions ts on ts.id = m.session_id
join public.equipment e on e.id = m.equipment_id
where ts.status <> 'superseded';
alter view public.v_trend set (security_invoker = true);

-- như 20261119000100_baseline_sat.sql (mốc: đặt lại sau sửa chữa → FAT → SAT sớm nhất → lần đo sớm nhất)
create view public.v_trend_delta as
with tagged as (
  select t.*,
         coalesce(t.baseline_reset = 'ALL' or (t.baseline_reset = 'INSULATION' and t.item in ('IR', 'WTGD')), false) as is_reset
  from public.v_trend t
  where t.value_cmp is not null
),
base as (
  select distinct on (equipment_id, item, param, config, phase, tap, cmp_basis)
         equipment_id, item, param, config, phase, tap, cmp_basis, value_cmp as base_value, test_date as base_date, kind as base_kind
  from tagged
  order by equipment_id, item, param, config, phase, tap, cmp_basis,
           is_reset desc, (case when is_reset then test_date end) desc nulls last,
           (kind = 'FAT') desc, (kind = 'SAT') desc, test_date
)
select t.*, b.base_value, b.base_date, b.base_kind,
       case when b.base_value is not null and b.base_value <> 0
            then round(((t.value_cmp - b.base_value) / abs(b.base_value) * 100)::numeric, 3) end as change_pct
from public.v_trend t
left join base b using (equipment_id, item, param, config, phase, tap, cmp_basis);
alter view public.v_trend_delta set (security_invoker = true);
grant select on public.v_trend, public.v_trend_delta to authenticated;

-- danh sách: giữ cả bản đã thay thế (app ẩn mặc định, có bộ lọc); thêm cột ở cuối
create or replace view public.v_session_list as
select ts.id, ts.test_date, ts.kind, ts.status, ts.report_no, ts.reason, ts.source, ts.updated_at,
       e.id as equipment_id, e.serial_no, e.name as equipment_name, e.class_code,
       coalesce(ts_s.name, s.name) as substation_name, coalesce(ts_b.code, b.code) as bay_code,
       (select count(*) from public.measurements m where m.session_id = ts.id) as n_values,
       (select count(*) from public.test_findings f where f.session_id = ts.id and f.status = 'fail') as n_fail,
       (ts.app_state is not null) as has_form,
       s.name as current_substation_name, b.code as current_bay_code,
       ts.day_seq, ts.same_day_reason, ts.superseded_by, ts.report_no_norm, ts.source_file
from public.test_sessions ts
join public.equipment e on e.id = ts.equipment_id
left join public.bays b on b.id = e.bay_id
left join public.substations s on s.id = e.substation_id
left join public.bays ts_b on ts_b.id = ts.bay_id
left join public.substations ts_s on ts_s.id = ts_b.substation_id;
alter view public.v_session_list set (security_invoker = true);
grant select on public.v_session_list to authenticated;

-- ---------------------------------------------------------------- B. lưu biên bản hiện trường
-- security invoker: RLS hiện có áp nguyên (chỉ xem → không ghi được). Một giao dịch: lần thí nghiệm + số liệu + đánh giá.
-- p_session: các cột lần thí nghiệm (kind, test_date, report_no, reason, ambient_temp_c, humidity_pct, source, source_file,
--   template_code, conclusion, remark, summary, app_state, baseline_reset, …); khi cập nhật, khóa không gửi thì giữ giá trị cũ.
-- p_mode: 'auto' (mặc định) | 'same_day_new' (lần khác trong ngày, cần p_same_day_reason) | 'supersede' (thay p_supersede_id).
-- Trả về jsonb {ok, code, message, id, action: inserted|updated|superseded, status, day_seq, n, existing}.
-- Mã không ghi: BAD_INPUT, CONFLICT_REPORT_NO, FINAL_EXISTS (chờ p_confirm_final), NEED_REASON, SUPERSEDED, NOT_FOUND, DUPLICATE.
create or replace function public.save_session(
  p_equipment_id uuid,
  p_session jsonb,
  p_measurements jsonb,
  p_findings jsonb,
  p_status text default 'draft',
  p_session_id uuid default null,
  p_mode text default 'auto',
  p_same_day_reason text default null,
  p_supersede_id uuid default null,
  p_confirm_final boolean default false)
returns jsonb language plpgsql security invoker set search_path = public as $$
declare
  v_in jsonb := coalesce(p_session, '{}'::jsonb)
    - array['id', 'equipment_id', 'status', 'day_seq', 'same_day_reason', 'superseded_by', 'report_no_norm', 'created_by', 'created_at', 'updated_at'];
  v_date date;
  v_rno text := nullif(upper(regexp_replace(coalesce(p_session ->> 'report_no', ''), '\s', '', 'g')), '');
  v_status text := coalesce(p_status, 'draft');
  v_mode text := coalesce(p_mode, 'auto');
  v_reason text := nullif(trim(coalesce(p_same_day_reason, '')), '');
  cur public.test_sessions;
  old public.test_sessions;
  r public.test_sessions;
  v_seq smallint := 1;
  v_id uuid;
  v_action text;
  v_final_status text;
  n int;
begin
  if not public.can_edit() then
    raise exception 'Không có quyền ghi dữ liệu' using errcode = '42501';
  end if;
  begin
    v_date := nullif(p_session ->> 'test_date', '')::date;
  exception when others then v_date := null;
  end;
  if p_equipment_id is null or v_date is null then
    return jsonb_build_object('ok', false, 'code', 'BAD_INPUT', 'message', 'Thiếu thiết bị hoặc ngày thí nghiệm');
  end if;
  if coalesce(p_session ->> 'kind', '') = 'FAT' then
    return jsonb_build_object('ok', false, 'code', 'BAD_INPUT', 'message', 'Số liệu xuất xưởng (FAT) không lưu qua save_session');
  end if;
  if v_status not in ('draft', 'final') then
    return jsonb_build_object('ok', false, 'code', 'BAD_INPUT', 'message', 'Trạng thái lưu chỉ là draft hoặc final');
  end if;
  if v_mode not in ('auto', 'same_day_new', 'supersede') then
    return jsonb_build_object('ok', false, 'code', 'BAD_INPUT', 'message', 'Chế độ lưu không hợp lệ: ' || v_mode);
  end if;

  -- bấm đúp / hai máy cùng lưu: tuần tự theo thiết bị + ngày, rồi theo thiết bị + số BB (luôn cùng thứ tự → không khóa chéo)
  perform pg_advisory_xact_lock(hashtextextended('save_session:' || p_equipment_id || ':' || v_date, 0));
  if v_rno is not null then
    perform pg_advisory_xact_lock(hashtextextended('save_session:' || p_equipment_id || ':no:' || v_rno, 0));
  end if;

  -- biên bản đang mở đã lưu → cập nhật đúng bản đó (đã bị xóa thì tìm như auto)
  if p_session_id is not null and v_mode = 'auto' then
    select * into cur from public.test_sessions where id = p_session_id for update;
    if cur.id is not null and cur.status = 'superseded' then
      return jsonb_build_object('ok', false, 'code', 'SUPERSEDED', 'id', cur.id, 'superseded_by', cur.superseded_by,
        'message', 'Biên bản đang mở đã được thay bằng bản khác — mở bản mới để sửa');
    end if;
    if cur.id is not null and cur.kind = 'FAT' then
      return jsonb_build_object('ok', false, 'code', 'BAD_INPUT', 'message', 'Không sửa số liệu xuất xưởng (FAT) qua save_session');
    end if;
  end if;

  if cur.id is null and v_mode = 'auto' then
    if v_rno is not null then
      select * into cur from public.test_sessions
       where equipment_id = p_equipment_id and report_no_norm = v_rno and kind <> 'FAT' and status <> 'superseded'
       for update;
    end if;
    if cur.id is null then
      select * into cur from public.test_sessions
       where equipment_id = p_equipment_id and test_date = v_date and day_seq = 1 and kind <> 'FAT' and status <> 'superseded'
       for update;
      if cur.id is not null and cur.report_no_norm is not null and v_rno is not null and cur.report_no_norm <> v_rno then
        return jsonb_build_object('ok', false, 'code', 'CONFLICT_REPORT_NO',
          'message', 'Đã có biên bản cùng ngày của thiết bị này với số BB khác',
          'report_no', p_session ->> 'report_no',
          'existing', jsonb_build_object('id', cur.id, 'report_no', cur.report_no, 'status', cur.status, 'test_date', cur.test_date,
                                         'day_seq', cur.day_seq, 'updated_at', cur.updated_at, 'source_file', cur.source_file));
      end if;
    end if;
  end if;

  if cur.id is not null and cur.status = 'final' and not coalesce(p_confirm_final, false) then
    return jsonb_build_object('ok', false, 'code', 'FINAL_EXISTS', 'message', 'Biên bản đã chốt — xác nhận trước khi cập nhật',
      'existing', jsonb_build_object('id', cur.id, 'report_no', cur.report_no, 'status', cur.status, 'test_date', cur.test_date,
                                     'day_seq', cur.day_seq, 'updated_at', cur.updated_at, 'source_file', cur.source_file));
  end if;

  begin
    if cur.id is not null then
      -- cập nhật: khóa không gửi giữ giá trị cũ; không có số BB mới thì giữ số BB cũ; bản đã chốt không hạ xuống nháp
      r := jsonb_populate_record(cur, v_in);
      v_final_status := case when cur.status = 'final' then 'final' else v_status end;
      update public.test_sessions t set
        equipment_id = p_equipment_id, kind = r.kind, test_date = v_date,
        report_no = coalesce(nullif(trim(coalesce(r.report_no, '')), ''), cur.report_no),
        reason = r.reason, organization = r.organization, performed_by = r.performed_by,
        ambient_temp_c = r.ambient_temp_c, humidity_pct = r.humidity_pct,
        source = coalesce(r.source, cur.source), source_file = r.source_file, template_code = r.template_code,
        status = v_final_status, conclusion = r.conclusion, remark = r.remark,
        summary = coalesce(r.summary, '{}'::jsonb), app_state = r.app_state,
        baseline_reset = r.baseline_reset, bay_id = r.bay_id
      where t.id = cur.id;
      v_id := cur.id; v_seq := cur.day_seq; v_action := 'updated';
    else
      if v_mode = 'same_day_new' then
        if v_reason is null then
          return jsonb_build_object('ok', false, 'code', 'NEED_REASON', 'message', 'Lần thí nghiệm khác trong ngày cần ghi lý do');
        end if;
        select coalesce(max(day_seq), 0) + 1 into v_seq from public.test_sessions
         where equipment_id = p_equipment_id and test_date = v_date and kind <> 'FAT' and status <> 'superseded';
      elsif v_mode = 'supersede' then
        select * into old from public.test_sessions where id = p_supersede_id for update;
        if old.id is null then
          return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Không tìm thấy biên bản cần thay thế');
        end if;
        if old.status = 'superseded' then
          return jsonb_build_object('ok', false, 'code', 'SUPERSEDED', 'id', old.id, 'superseded_by', old.superseded_by,
            'message', 'Biên bản này đã được thay thế trước đó');
        end if;
        if old.kind = 'FAT' or old.equipment_id <> p_equipment_id then
          return jsonb_build_object('ok', false, 'code', 'BAD_INPUT', 'message', 'Chỉ thay thế được biên bản hiện trường của cùng thiết bị');
        end if;
        v_seq := case when old.test_date = v_date then old.day_seq else 1 end;
        if v_seq > 1 then v_reason := coalesce(v_reason, old.same_day_reason); end if;
        -- bản cũ đổi trạng thái trước để khóa duy nhất nhường chỗ cho bản mới
        update public.test_sessions set status = 'superseded' where id = old.id;
      end if;
      r := jsonb_populate_record(null::public.test_sessions, v_in);
      v_final_status := v_status;
      insert into public.test_sessions (equipment_id, kind, test_date, report_no, reason, organization, performed_by,
          ambient_temp_c, humidity_pct, source, source_file, template_code, status, conclusion, remark, summary, app_state,
          baseline_reset, bay_id, day_seq, same_day_reason)
      values (p_equipment_id, coalesce(r.kind, 'OTHER'), v_date, nullif(trim(coalesce(r.report_no, '')), ''), r.reason, r.organization,
          r.performed_by, r.ambient_temp_c, r.humidity_pct, coalesce(r.source, 'field_app'), r.source_file, r.template_code,
          v_status, r.conclusion, r.remark, coalesce(r.summary, '{}'::jsonb), r.app_state, r.baseline_reset, r.bay_id,
          v_seq, case when v_seq > 1 then v_reason end)
      returning id into v_id;
      if old.id is not null then
        update public.test_sessions set superseded_by = v_id where id = old.id;
        v_action := 'superseded';
      else
        v_action := 'inserted';
      end if;
    end if;
    n := public.replace_session_data(v_id, p_measurements, p_findings);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'DUPLICATE',
      'message', 'Đã có biên bản trùng (cùng thiết bị và số BB, hoặc cùng ngày và lần thí nghiệm) — tải lại danh sách rồi lưu lại');
  end;

  return jsonb_build_object('ok', true, 'id', v_id, 'action', v_action, 'status', v_final_status, 'day_seq', v_seq, 'n', n,
    'superseded_id', old.id);
end $$;

revoke execute on function public.save_session(uuid, jsonb, jsonb, jsonb, text, uuid, text, text, uuid, boolean) from public, anon;
grant execute on function public.save_session(uuid, jsonb, jsonb, jsonb, text, uuid, text, text, uuid, boolean) to authenticated;
