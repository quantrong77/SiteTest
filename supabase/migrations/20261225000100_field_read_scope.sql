-- =====================================================================================
-- Vai trò Hiện trường (field) chỉ đọc số liệu của việc được giao — không còn "xem như viewer".
-- Chủ dự án chốt 25/12/2026:
--   - Thấy biên bản được giao VÀ lịch sử của chính thiết bị đó (xuất xưởng, các lần thí nghiệm trước) để so sánh,
--     đánh giá tại hiện trường. Trạm, ngăn, thiết bị, biên bản khác: không thấy.
--   - Quyền xem còn khi còn trong danh sách giao (field_assignments), kể cả sau "Xong hiện trường";
--     văn phòng bỏ giao thì mất quyền.
--   - Bảng tham chiếu (loại thiết bị, tiêu chí, hệ số K, tiêu chí hãng, thư viện tiêu chuẩn, hướng dẫn quy trình)
--     giữ như cũ: mọi tài khoản đã duyệt đều xem.
-- "Thiết bị của việc được giao" (field_equipment_ids):
--   thiết bị của biên bản được giao + thiết bị có số liệu trong biên bản đó (bộ 3 pha: mỗi pha một máy)
--   + máy cùng tổ / bộ (equipment_group_members, mọi thời điểm)
--   → lên tới máy chính (parent_id) → cả cây: máy chính và thiết bị con (sứ, OLTC, BCT…).
-- Viewer / editor / admin đọc như cũ. Quyền ghi không đổi. Chạy lại an toàn (drop policy if exists).
-- Cần migration 20261222000100_field_sync.sql và 20261223000100_field_files.sql chạy trước.
-- =====================================================================================

-- Đọc toàn bộ: viewer, editor, admin (không gồm none, field)
create or replace function public.reads_all() returns boolean
language sql stable as $$ select public.current_role_name() in ('viewer', 'editor', 'admin') $$;

-- Mã các thiết bị người hiện trường đang đăng nhập được xem (mảng rỗng nếu không phải field hoặc chưa được giao).
-- security definer: đọc field_assignments / equipment / measurements không qua RLS (tránh vòng lặp chính sách).
create or replace function public.field_equipment_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  with recursive
  mine as (
    select t.id, t.equipment_id
      from public.field_assignments a
      join public.test_sessions t on t.id = a.session_id
     where a.user_id = auth.uid() and public.current_role_name() = 'field'
  ),
  base as (
    select equipment_id as id from mine
    union
    select m.equipment_id from public.measurements m where m.session_id in (select id from mine)
  ),
  grp as (
    select id from base
    union
    select g2.equipment_id
      from public.equipment_group_members g1
      join public.equipment_group_members g2 on g2.group_id = g1.group_id
     where g1.equipment_id in (select id from base)
  ),
  up (id, parent_id) as (
    select e.id, e.parent_id from public.equipment e where e.id in (select id from grp)
    union
    select e.id, e.parent_id from public.equipment e join up on e.id = up.parent_id
  ),
  down (id) as (
    select id from up where parent_id is null
    union
    select e.id from public.equipment e join down on e.parent_id = down.id
  )
  select coalesce(array_agg(distinct id), '{}'::uuid[]) from down;
$$;

revoke execute on function public.field_equipment_ids() from public, anon;
grant execute on function public.reads_all() to authenticated;
grant execute on function public.field_equipment_ids() to authenticated;

-- in (select unnest(…)): truy vấn con không phụ thuộc dòng → Postgres tính hàm một lần cho cả câu truy vấn.

-- ---------------------------------------------------------------- thiết bị, biên bản, số liệu
drop policy if exists equipment_read on public.equipment;
create policy equipment_read on public.equipment for select to authenticated
  using (public.reads_all() or id in (select unnest(public.field_equipment_ids())));

drop policy if exists test_sessions_read on public.test_sessions;
create policy test_sessions_read on public.test_sessions for select to authenticated
  using (public.reads_all() or equipment_id in (select unnest(public.field_equipment_ids())));

drop policy if exists measurements_read on public.measurements;
create policy measurements_read on public.measurements for select to authenticated
  using (public.reads_all() or equipment_id in (select unnest(public.field_equipment_ids())));

-- biên bản thấy được (chính sách test_sessions ở trên áp cho truy vấn con)
drop policy if exists test_findings_read on public.test_findings;
create policy test_findings_read on public.test_findings for select to authenticated
  using (public.reads_all() or session_id in (select id from public.test_sessions));

drop policy if exists documents_read on public.documents;
create policy documents_read on public.documents for select to authenticated
  using (public.reads_all()
         or equipment_id in (select unnest(public.field_equipment_ids()))
         or session_id in (select id from public.test_sessions));

-- ---------------------------------------------------------------- vị trí, tổ / bộ
drop policy if exists equipment_location_read on public.equipment_location;
create policy equipment_location_read on public.equipment_location for select to authenticated
  using (public.reads_all() or equipment_id in (select unnest(public.field_equipment_ids())));

drop policy if exists equipment_group_members_read on public.equipment_group_members;
create policy equipment_group_members_read on public.equipment_group_members for select to authenticated
  using (public.reads_all() or equipment_id in (select unnest(public.field_equipment_ids())));

drop policy if exists equipment_groups_read on public.equipment_groups;
create policy equipment_groups_read on public.equipment_groups for select to authenticated
  using (public.reads_all() or id in (select group_id from public.equipment_group_members));

-- ---------------------------------------------------------------- danh mục trạm, ngăn: chỉ nơi thiết bị được xem đang / từng lắp
drop policy if exists bays_read on public.bays;
create policy bays_read on public.bays for select to authenticated
  using (public.reads_all()
         or id in (select bay_id from public.equipment where bay_id is not null)
         or id in (select bay_id from public.equipment_location)
         or id in (select bay_id from public.equipment_groups where bay_id is not null));

drop policy if exists substations_read on public.substations;
create policy substations_read on public.substations for select to authenticated
  using (public.reads_all()
         or id in (select substation_id from public.equipment where substation_id is not null)
         or id in (select substation_id from public.bays));

-- ---------------------------------------------------------------- file BBTN gốc, ảnh, file máy đo (bucket test-documents)
-- field: file có bản ghi documents thấy được, hoặc file trong thư mục field/<biên bản được giao>/ (vừa gửi, chưa kịp
-- ghi documents).
drop policy if exists test_docs_read on storage.objects;
create policy test_docs_read on storage.objects for select to authenticated
  using (bucket_id = 'test-documents'
         and (public.reads_all()
              or name in (select storage_path from public.documents)
              or public.field_can_access(public.field_path_session(name))));
