-- Chủ dự án tự chạy migration này trên Supabase sau khi review.
-- Thư viện mạch nội bộ thiết bị (sơ đồ mạch điều khiển / nhị thứ của máy cắt…): loại tài liệu 'schematic',
-- tra cứu theo hãng, kiểu, cấp điện áp. Editor được thêm / sửa / tải tệp cho loại này; xóa vẫn chỉ Admin.
-- Tệp lưu trong bucket riêng tư 'library', thư mục schematic/<id>/.
alter table public.library_docs drop constraint if exists library_docs_kind_check;
alter table public.library_docs add constraint library_docs_kind_check
  check (kind in ('standard', 'procedure', 'manual', 'schematic'));
alter table public.library_docs add column if not exists manufacturer text;
alter table public.library_docs add column if not exists model text;
alter table public.library_docs add column if not exists voltage_kv numeric;
create index if not exists library_docs_schematic_idx on public.library_docs(manufacturer, voltage_kv) where kind = 'schematic';

drop policy if exists library_docs_schematic_insert on public.library_docs;
create policy library_docs_schematic_insert on public.library_docs for insert to authenticated
  with check (public.can_edit() and kind = 'schematic');
drop policy if exists library_docs_schematic_update on public.library_docs;
create policy library_docs_schematic_update on public.library_docs for update to authenticated
  using (public.can_edit() and kind = 'schematic') with check (public.can_edit() and kind = 'schematic');

drop policy if exists library_schematic_insert on storage.objects;
create policy library_schematic_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'library' and public.can_edit() and name like 'schematic/%');
drop policy if exists library_schematic_update on storage.objects;
create policy library_schematic_update on storage.objects for update to authenticated
  using (bucket_id = 'library' and public.can_edit() and name like 'schematic/%')
  with check (bucket_id = 'library' and public.can_edit() and name like 'schematic/%');
