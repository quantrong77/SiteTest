-- Sao lưu tự động CSDL sang Google Drive (X43).
-- Edge Function `backup` (supabase/functions/backup/index.ts) đọc dữ liệu thô mọi bảng, ghi tệp JSON vào Google Drive của chủ dự án,
-- ghi tiến trình vào backup_runs. Trang "Sao lưu dữ liệu" của app (admin) đọc backup_runs.
-- Chỉ Edge Function (khóa service role) ghi backup_runs / backup_settings: không có quyền ghi cho tài khoản đăng nhập.
--
-- TRƯỚC khi chạy file này: bật tiện ích pg_cron và pg_net (Database → Extensions), tạo 2 bí mật trong Vault
-- (hướng dẫn: docs/SAO_LUU_TU_DONG.md). File chạy lại được nhiều lần.

-- ---------------------------------------------------------------- nhật ký các lần sao lưu
create table if not exists public.backup_runs (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('auto', 'manual')),
  status        text not null default 'running' check (status in ('running', 'done', 'error', 'cancelled')),
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  heartbeat_at  timestamptz not null default now(),   -- lần ghi tiến trình gần nhất
  lease_until   timestamptz,                          -- một bước đang chạy giữ đến lúc này (chặn hai bước chạy song song)
  requested_by  uuid references auth.users (id) on delete set null,
  folder_id     text,
  folder_name   text,
  folder_url    text,
  progress      jsonb not null default '{}'::jsonb,   -- { i, tasks: [{ t, rows, bytes, files, done, skipped, last, off }] }
  n_rows        bigint not null default 0,
  n_bytes       bigint not null default 0,
  steps         int not null default 0,
  error         text
);
create index if not exists backup_runs_started_idx on public.backup_runs (started_at desc);
comment on table public.backup_runs is 'Sao lưu tự động sang Google Drive: mỗi lần một dòng (Edge Function backup ghi, admin xem)';

alter table public.backup_runs enable row level security;
drop policy if exists backup_runs_read on public.backup_runs;
create policy backup_runs_read on public.backup_runs for select to authenticated using (public.is_admin());
grant select on public.backup_runs to authenticated;

-- ---------------------------------------------------------------- cài đặt (thư mục gốc trên Drive) — chỉ Edge Function đọc / ghi
create table if not exists public.backup_settings (
  id             int primary key default 1 check (id = 1),
  root_folder_id text,
  updated_at     timestamptz not null default now()
);
alter table public.backup_settings enable row level security;
revoke all on public.backup_settings from anon, authenticated;

-- ---------------------------------------------------------------- lịch chạy: mỗi ngày 2:00 giờ Việt Nam (19:00 UTC) + kiểm tra 5 phút / lần
-- Gọi Edge Function bằng pg_net, kèm bí mật backup_cron_secret (Vault). Lần kiểm tra 5 phút chạy tiếp lần sao lưu bị đứt quãng.
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') or not exists (select 1 from pg_extension where extname = 'pg_net') then
    raise notice 'Chưa bật pg_cron / pg_net: bảng đã tạo, lịch chạy CHƯA tạo. Bật hai tiện ích rồi chạy lại file này.';
    return;
  end if;
  perform cron.unschedule(jobname) from cron.job where jobname in ('sao-luu-hang-ngay', 'sao-luu-kiem-tra');
  perform cron.schedule('sao-luu-hang-ngay', '0 19 * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'backup_project_url') || '/functions/v1/backup',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-backup-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'backup_cron_secret')),
      body := '{"action":"start","kind":"auto"}'::jsonb,
      timeout_milliseconds := 10000)
  $job$);
  perform cron.schedule('sao-luu-kiem-tra', '*/5 * * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'backup_project_url') || '/functions/v1/backup',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-backup-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'backup_cron_secret')),
      body := '{"action":"resume"}'::jsonb,
      timeout_milliseconds := 10000)
    where exists (select 1 from public.backup_runs where status = 'running')
  $job$);
end $$;

-- ---------------------------------------------------------------- trang Sao lưu (admin): lịch chạy đã tạo chưa, bí mật Vault đã có chưa (không trả giá trị)
create or replace function public.backup_setup_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb := jsonb_build_object('cron', false, 'net', false, 'jobs', '[]'::jsonb, 'secret', false, 'url', false);
  jobs jsonb;
begin
  if not public.is_admin() then raise exception 'Chỉ admin' using errcode = '42501'; end if;
  v := v || jsonb_build_object('cron', exists (select 1 from pg_extension where extname = 'pg_cron'), 'net', exists (select 1 from pg_extension where extname = 'pg_net'));
  begin
    v := v || jsonb_build_object('secret', exists (select 1 from vault.secrets where name = 'backup_cron_secret'),
                                 'url', exists (select 1 from vault.secrets where name = 'backup_project_url'));
  exception when others then null;
  end;
  if (v ->> 'cron')::boolean then
    begin
      execute $q$select coalesce(jsonb_agg(jsonb_build_object('name', jobname, 'schedule', schedule, 'active', active)), '[]'::jsonb)
                 from cron.job where jobname like 'sao-luu-%'$q$ into jobs;
      v := v || jsonb_build_object('jobs', jobs);
    exception when others then null;
    end;
  end if;
  return v;
end $$;
revoke execute on function public.backup_setup_status() from public, anon;
grant execute on function public.backup_setup_status() to authenticated;
