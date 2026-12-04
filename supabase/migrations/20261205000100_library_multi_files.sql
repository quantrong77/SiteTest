-- Chủ dự án tự chạy migration này trên Supabase sau khi review.
-- Thư viện tài liệu: một tài liệu giữ nhiều file (vd hướng dẫn sử dụng máy đo tách nhiều phần, phụ lục riêng).
-- files: mảng [{ path, name, size }] theo thứ tự tải lên; file_path / file_name / size_bytes giữ file đầu để bản app cũ vẫn mở được.
-- Chưa chạy migration: app giữ cách cũ (một file, file mới thay file trước).
alter table public.library_docs add column if not exists files jsonb not null default '[]'::jsonb;
update public.library_docs
  set files = jsonb_build_array(jsonb_build_object('path', file_path, 'name', coalesce(file_name, file_path), 'size', size_bytes))
  where file_path is not null and files = '[]'::jsonb;
