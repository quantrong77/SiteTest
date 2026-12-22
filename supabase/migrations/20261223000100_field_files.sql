-- Nhập hiện trường trên app, giai đoạn 4: người hiện trường gửi ảnh / file máy đo của biên bản được giao.
-- File vào bucket test-documents, thư mục field/<mã biên bản>/…; bản ghi trong documents (kind PHOTO / OTHER).
-- Chỉ thêm quyền ghi mới (không sửa, không xóa) khi biên bản còn nháp và đang ở giai đoạn hiện trường 'open'.
-- Quyền của Nhập liệu / Quản trị giữ nguyên. Cần migration 20261222000100_field_sync.sql chạy trước.

-- Mã biên bản trong đường dẫn field/<uuid>/tên-file (không đúng dạng → null)
create or replace function public.field_path_session(p_name text)
returns uuid language sql immutable as $$
  select case when p_name ~ '^field/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]{1,200}$'
              then substr(p_name, 7, 36)::uuid end;
$$;

-- Được gửi file vào biên bản: được giao (hoặc văn phòng), biên bản nháp, đang nhập hiện trường
create or replace function public.field_can_upload(p_session_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_session_id is not null
     and public.field_can_access(p_session_id)
     and exists (select 1 from public.test_sessions t where t.id = p_session_id and t.status = 'draft' and t.field_phase = 'open');
$$;

drop policy if exists field_docs_insert on storage.objects;
create policy field_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'test-documents' and public.field_can_upload(public.field_path_session(name)));

drop policy if exists documents_field_insert on public.documents;
create policy documents_field_insert on public.documents for insert to authenticated
  with check (kind in ('PHOTO', 'OTHER')
              and session_id is not null
              and public.field_path_session(storage_path) = session_id
              and public.field_can_upload(session_id));

revoke all on function public.field_can_upload(uuid) from public, anon;
grant execute on function public.field_path_session(text) to authenticated;
grant execute on function public.field_can_upload(uuid) to authenticated;
