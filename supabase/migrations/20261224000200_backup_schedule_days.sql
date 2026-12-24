-- Sao lưu tự động (X43): ngoài "hằng ngày", Quản trị chọn được một số ngày trong tháng (1–28) để giảm số lần sao lưu.
-- Thay hàm backup_set_schedule(boolean, int) bằng backup_set_schedule(boolean, int, int[]): p_days null / rỗng = hằng ngày.
-- pg_cron tính giờ UTC (Việt Nam = UTC+7). Giờ Việt Nam trước 07:00 rơi vào ngày UTC hôm trước, nên ngày d (giờ VN) → ngày d−1 (UTC);
-- riêng ngày 1 → các ngày 28–31 (UTC) và lệnh của lịch chỉ gửi yêu cầu sao lưu khi ngày theo giờ Việt Nam nằm trong danh sách đã chọn.
-- Tắt chỉ dừng lịch tự động; nút "Sao lưu ngay" và lịch kiểm tra 5 phút vẫn chạy. File chạy lại được nhiều lần.

drop function if exists public.backup_set_schedule(boolean, int);

create or replace function public.backup_set_schedule(p_enabled boolean, p_hour int default null, p_days int[] default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  jid bigint;
  sched text;
  cmd text;
  ds int[];
  udays int[];
  v jsonb;
begin
  if not public.is_admin() then raise exception 'Chỉ admin' using errcode = '42501'; end if;
  if p_enabled is null then raise exception 'Thiếu lựa chọn bật / tắt' using errcode = '22023'; end if;
  if p_hour is not null and (p_hour < 0 or p_hour > 23) then raise exception 'Giờ sao lưu phải từ 0 đến 23' using errcode = '22023'; end if;
  if p_days is not null and p_hour is null then raise exception 'Chọn ngày thì phải chọn cả giờ sao lưu' using errcode = '22023'; end if;
  if exists (select 1 from unnest(coalesce(p_days, '{}')) d where d is null or d < 1 or d > 28) then
    raise exception 'Ngày sao lưu phải từ 1 đến 28' using errcode = '22023';
  end if;
  if to_regclass('cron.job') is null then
    raise exception 'Chưa bật pg_cron: bật ở Database → Extensions rồi chạy lại migration 20261223000200_backup_runs.sql' using errcode = '55000';
  end if;
  execute 'select jobid from cron.job where jobname = $1' into jid using 'sao-luu-hang-ngay';
  if jid is null then
    raise exception 'Chưa có lịch sao lưu hằng ngày: chạy lại migration 20261223000200_backup_runs.sql' using errcode = '55000';
  end if;

  if p_hour is not null then
    select array_agg(distinct d order by d) into ds from unnest(coalesce(p_days, '{}')) d;
    if ds is null then
      sched := format('0 %s * * *', (p_hour + 17) % 24);   -- hằng ngày: giờ Việt Nam (UTC+7) → UTC
    elsif p_hour >= 7 then
      sched := format('0 %s %s * *', p_hour - 7, array_to_string(ds, ','));
    else
      select array_agg(distinct u order by u) into udays
        from unnest(ds) d cross join lateral unnest(case when d = 1 then array[28, 29, 30, 31] else array[d - 1] end) u;
      sched := format('0 %s %s * *', p_hour + 17, array_to_string(udays, ','));
    end if;
    -- Lệnh gửi yêu cầu sao lưu; có chọn ngày thì chỉ gửi khi hôm nay (giờ Việt Nam) là ngày đã chọn
    cmd := $c$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'backup_project_url') || '/functions/v1/backup',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'x-backup-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'backup_cron_secret')),
      body := '{"action":"start","kind":"auto"}'::jsonb,
      timeout_milliseconds := 10000)$c$
      || case when ds is null then '' else format(E'\n    where extract(day from now() at time zone ''Asia/Ho_Chi_Minh'')::int = any (%L::int[])', ds::text) end;
  end if;
  execute 'select cron.alter_job(job_id := $1, schedule := $2, command := $3, active := $4)' using jid, sched, cmd, p_enabled;
  execute $q$select jsonb_build_object('name', jobname, 'schedule', schedule, 'active', active) from cron.job where jobid = $1$q$ into v using jid;
  return v;
end $$;
revoke execute on function public.backup_set_schedule(boolean, int, int[]) from public, anon;
grant execute on function public.backup_set_schedule(boolean, int, int[]) to authenticated;
